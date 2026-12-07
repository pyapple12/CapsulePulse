/**
 * 切日刷新失败不得把上一日数据挂在新日期下（FIX011.16）。
 *
 * 回归背景：`refresh()` 失败时旧实现保留 `day` / `week`（上一 offset 的对象），而日期标签、
 * 图谱轴、明细标题已按新 offset 渲染 ⇒ 数据与日期错配。
 *
 * 断言面：在岗今日渲染出段条/周柱 ⇒ 切到"查询必失败"的昨日 ⇒ 两处都必须清空，标签回落
 * 「休假日」（而不是拿着今日数据标「已下班」）。
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StatsView from "../components/StatsView.vue";

const state = vi.hoisted(() => {
  const nowSec = Math.floor(Date.now() / 1000);
  const dayNow = {
    duty_started_at: nowSec - 3_600,
    duty_ended_at: null as number | null,
    duty_secs: 3_600,
    work_secs: 2_400,
    rest_secs: 1_200,
    blocks: [
      { start: nowSec - 3_600, end: nowSec - 1_200, kind: "work" },
      { start: nowSec - 1_200, end: nowSec, kind: "rest" },
    ],
    budget_hours: 8,
    used_secs: 3_600,
    remaining_secs: 25_200,
    shift_start: nowSec - 3_600,
    can_overtime: true,
    cap_reached: false,
  };
  return {
    dayNow,
    week: Array.from({ length: 7 }, (_, i) => ({
      date: `01-0${i + 1}`,
      weekday: i + 1,
      work_secs: (i + 1) * 600,
      duty_secs: (i + 1) * 900,
    })),
    failOffset: -1,
  };
});

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: { offset?: number }): Promise<unknown> => {
    const offset = args?.offset ?? 0;
    if (cmd === "day_detail") {
      if (offset === state.failOffset) throw new Error("day_detail 注入失败");
      return offset === 0 ? structuredClone(state.dayNow) : null;
    }
    if (cmd === "week_detail") {
      if (offset === state.failOffset) throw new Error("week_detail 注入失败");
      return structuredClone(state.week);
    }
    if (cmd === "workday_total") {
      return {
        duty_secs: 3_600,
        work_secs: 2_400,
        rest_secs: 1_200,
        days: 1,
        history_days: 1,
        history_duty_secs: 3_600,
        history_work_secs: 2_400,
        history_rest_secs: 1_200,
        first_offset: -1,
      };
    }
    return null;
  },
}));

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

describe("切日刷新失败清旧数据（FIX011.16）", () => {
  let wrapper: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    stubCanvas();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    delete (SVGElement.prototype as { clientWidth?: number }).clientWidth;
    delete (SVGElement.prototype as { clientHeight?: number }).clientHeight;
    document.body.innerHTML = "";
  });

  it("翻到查询失败的昨日 ⇒ 图谱/周卡清空、标签回落休假日", async () => {
    wrapper = mount(StatsView, {
      attachTo: document.body,
      props: { refreshKey: 0, dataDayOffset: 0, open: true },
    });
    await flushAll();

    expect(document.querySelector("#graphBars")!.children.length, "今日应有段条").toBeGreaterThan(
      0,
    );
    expect(document.querySelector("#wcBars")!.children.length, "周卡应有柱").toBeGreaterThan(0);

    // 翻到昨日：day_detail / week_detail 均注入失败
    const arrows = wrapper.findAll(".daynav button.arrow");
    expect(arrows.length, "应存在前后日箭头").toBe(2);
    await arrows[0]!.trigger("click");
    await flushAll();

    expect(document.querySelector("#graphBars")!.children.length, "图谱不得残留今日段条").toBe(0);
    expect(document.querySelector("#wcBars")!.children.length, "周卡不得残留旧柱").toBe(0);
    expect(
      document.querySelector(".daynav .day")?.textContent ?? "",
      "标签应回落休假日（而不是拿今日数据标已下班）",
    ).toContain("休假日");
  });
});
