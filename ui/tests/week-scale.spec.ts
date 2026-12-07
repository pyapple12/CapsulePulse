/**
 * 周卡尺度签名（FIX011.15）：**总日均变化**必须触发柱重建。
 *
 * 回归背景：柱高由 `scaleMax = max(当周峰值, 总日均, 1)` 决定，而均线位置每次都按新尺度写；
 * 旧签名只含「查看周 + 逐柱总高」⇒ 只改总日均时柱不重建、均线却移动 ⇒ 尺度错配。
 *
 * 断言面 = `#wcBars` 的 innerHTML：尺度真变时必须不同（旧实现完全相同）。
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StatsView from "../components/StatsView.vue";

/** 可写夹具：只改 `total`（当周柱值不变） */
const state = vi.hoisted(() => {
  const baseWeek = Array.from({ length: 7 }, (_, i) => ({
    date: `01-0${i + 1}`,
    weekday: i + 1,
    work_secs: (i + 1) * 600,
    duty_secs: (i + 1) * 900,
  }));
  return {
    total: {
      duty_secs: 3_600,
      work_secs: 3_000,
      rest_secs: 600,
      days: 1,
      history_days: 1,
      history_duty_secs: 3_600,
      history_work_secs: 3_000,
      history_rest_secs: 600,
      first_offset: -7,
    },
    baseWeek,
    week: structuredClone(baseWeek),
  };
});

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string): Promise<unknown> => {
    if (cmd === "day_detail") return null;
    if (cmd === "week_detail") return structuredClone(state.week);
    if (cmd === "workday_total") return structuredClone(state.total);
    return null;
  },
}));

/** 画布尺寸桩（jsdom 无布局） */
function stubCanvas(): void {
  Object.defineProperty(SVGElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 320,
  });
  Object.defineProperty(SVGElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 96,
  });
}

async function flushAll(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

describe("周卡尺度签名（FIX011.15）", () => {
  let wrapper: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    state.total = {
      duty_secs: 3_600,
      work_secs: 3_000,
      rest_secs: 600,
      days: 1,
      history_days: 1,
      history_duty_secs: 3_600,
      history_work_secs: 3_000,
      history_rest_secs: 600,
      first_offset: -7,
    };
    state.week = structuredClone(state.baseWeek);
    stubCanvas();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    delete (SVGElement.prototype as { clientWidth?: number }).clientWidth;
    delete (SVGElement.prototype as { clientHeight?: number }).clientHeight;
    document.body.innerHTML = "";
  });

  it("只改总日均（当周柱值不变）也必须重建柱", async () => {
    wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();

    const bars = document.querySelector("#wcBars");
    expect(bars, "模板应含 #wcBars").not.toBeNull();
    expect(bars!.children.length, "周卡应已画出七根柱").toBeGreaterThan(0);
    const before = bars!.innerHTML;

    // 只把历史日均工作翻倍（3000 → 9000 秒 ⇒ 50 → 150 分钟，超过当周峰值 105 ⇒ 尺度改变）
    state.total = { ...state.total, history_work_secs: 9_000 };
    await wrapper.setProps({ refreshKey: 1 });
    await flushAll();

    expect(bars!.innerHTML, "尺度变化必须重建柱（高度随 scaleMax 变）").not.toBe(before);
  });

  it("总高不变、work/rest 拆分变化也必须重建柱（PL031 #16）", async () => {
    wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();

    const bars = document.querySelector("#wcBars");
    expect(bars).not.toBeNull();
    const before = bars!.innerHTML;

    // 第一天 5s 休息转入工作：work +5s、duty 不变 ⇒ 总高不变，work/rest 堆叠变化
    state.week = state.week.map((d, i) => (i === 0 ? { ...d, work_secs: d.work_secs + 5 } : d));
    await wrapper.setProps({ refreshKey: 1 });
    await flushAll();

    expect(bars!.innerHTML, "拆分变化必须重建柱，不能只看总高").not.toBe(before);
  });

  it("无历史时日均显示 —（PL031 #15）", async () => {
    state.total = {
      duty_secs: 3_600,
      work_secs: 3_000,
      rest_secs: 600,
      days: 0,
      history_days: 0,
      history_duty_secs: 0,
      history_work_secs: 0,
      history_rest_secs: 0,
      first_offset: -7,
    };
    wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();
    expect(document.querySelector(".wc-num")?.textContent?.trim()).toBe("—");
  });

  it("周卡星期标签取后端 weekday（FIX011.23 C4）", async () => {
    // 顺序故意打乱：旧实现按下标取标签 ⇒ 会显示「一二三四五六日」，与 weekday 不符
    const shuffled = [3, 1, 7, 2, 5, 4, 6];
    state.week = state.baseWeek.map((d, i) => ({
      ...d,
      date: `99-0${i + 1}`, // 避免与"今"（MM-DD）碰撞
      weekday: shuffled[i]!,
      work_secs: 0,
      duty_secs: 0,
    }));

    wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();

    const labels = [...document.querySelectorAll(".wc-days span")].map((s) => s.textContent);
    expect(labels, "标签应跟随 weekday 字段而非数组下标").toEqual([
      "三",
      "一",
      "日",
      "二",
      "五",
      "四",
      "六",
    ]);
  });
});
