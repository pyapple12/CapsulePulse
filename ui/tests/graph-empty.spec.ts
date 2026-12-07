/**
 * 图谱空态必须清掉"在岗蓝条层"（FIX011.3）。
 *
 * 回归背景：PATCH006.3 把图谱填色拆成 `#graphDuty`（在岗/预计带）与 `#graphBars`
 * （工作/休息/灰）两个独立 `<g>`；旧 `renderGraphEmpty` 只清后者 ⇒「在岗今天 → 翻到
 * 无记录日」时空图上残留上一日的蓝条。
 *
 * 断言面 = `#graphDuty` 子节点数：在岗日 > 0、空态 = 0。
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StatsView from "../components/StatsView.vue";
import type { DaySummary } from "../types";

/** 可写夹具：在岗日 → 无记录日（测试中途切换） */
const state = vi.hoisted(() => {
  const nowSec = Math.floor(Date.now() / 1000);
  const onDuty: DaySummary = {
    duty_started_at: nowSec - 3_600,
    duty_ended_at: null as number | null,
    duty_secs: 3_600,
    work_secs: 3_600,
    rest_secs: 0,
    blocks: [{ start: nowSec - 3_600, end: nowSec, kind: "work" }],
    budget_hours: 8,
    used_secs: 3_600,
    // 剩余 > 0 ⇒ 轴末在未来、在岗尾巴会被画出来（不在岗则没有这条尾巴）
    remaining_secs: 25_200,
    shift_start: nowSec - 3_600,
    can_overtime: true,
    cap_reached: false,
  };
  const empty: DaySummary = {
    ...onDuty,
    duty_started_at: null,
    duty_secs: 0,
    work_secs: 0,
    rest_secs: 0,
    blocks: [],
    shift_start: null,
  };
  const week = Array.from({ length: 7 }, (_, i) => ({
    date: `01-0${i + 1}`,
    weekday: i + 1,
    work_secs: 0,
    duty_secs: 0,
  }));
  return { day: structuredClone(onDuty), onDuty: structuredClone(onDuty), empty, week };
});

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string): Promise<unknown> => {
    if (cmd === "day_detail") return structuredClone(state.day);
    if (cmd === "week_detail") return structuredClone(state.week);
    if (cmd === "workday_total") {
      return {
        duty_secs: 0,
        work_secs: 0,
        rest_secs: 0,
        days: 1,
        history_days: 1,
        history_duty_secs: 0,
        history_work_secs: 0,
        history_rest_secs: 0,
        first_offset: -1,
      };
    }
    return null;
  },
}));

/** 画布宽桩（jsdom 无布局；不打桩则图谱整块不渲染） */
function setCanvasWidth(w: number): void {
  Object.defineProperty(SVGElement.prototype, "clientWidth", {
    configurable: true,
    get: () => w,
  });
}

/** 等微任务 + 渲染落地 */
async function flushAll(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

describe("图谱空态清层（FIX011.3）", () => {
  beforeEach(() => {
    state.day = structuredClone(state.onDuty);
    setCanvasWidth(320);
  });

  afterEach(() => {
    delete (SVGElement.prototype as { clientWidth?: number }).clientWidth;
    document.body.innerHTML = "";
  });

  it("在岗日画出在岗蓝条；切到无记录日后该层被清空", async () => {
    const wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();

    const duty = document.querySelector("#graphDuty");
    expect(duty, "模板应含 #graphDuty").not.toBeNull();
    expect(duty!.children.length, "在岗日应画出在岗蓝条").toBeGreaterThan(0);

    state.day = structuredClone(state.empty);
    await wrapper.setProps({ refreshKey: 1 });
    await flushAll();

    expect(duty!.children.length, "空态不得残留上一日的蓝条").toBe(0);
    expect(document.querySelector("#graphBars")!.children.length, "段条层同为空").toBe(0);
    wrapper.unmount();
  });
});
