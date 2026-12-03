/**
 * 表盘分圈纯函数（PATCH015 / issue #1）：圈号必须以**数据日零点**为基准。
 *
 * 旧实现「每段自己那天的零点」会把跨零点后才开始的段判回外圈（hours≈0 ⇒ ring 0），
 * 与 `TimerCard` 里写明的不变量冲突；本模块把基准做成显式入参，杜绝再取错。
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TimerCard from "../components/TimerCard.vue";

import { dayStartMs, splitByRing } from "../src/dial-rings";

/** 会话快照桩（TimerCard 每 100ms 轮询；表盘弧不依赖它，只要不抛错） */
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string): Promise<unknown> =>
    cmd === "session_status"
      ? { state: "running", total_ms: 0, on_duty: true, segment_ms: 0, reminder_fired: false }
      : null,
}));

/** 本地时间构造（与实现同用本地日零点，避免 UTC 偏差把用例跑成假红） */
function at(y: number, mo: number, d: number, h = 0, mi = 0): number {
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}

/** 一天零点 */
const DAY0 = at(2026, 12, 1);

/** 取片段圈号序列 */
const rings = (frags: { ring: number }[]): number[] => frags.map((f) => f.ring);

describe("表盘分圈：数据日零点为基准（PATCH015 / issue #1）", () => {
  it("跨零点后才开始的休息段落在第三圈（24–36），不再回外圈", () => {
    // 工作段 23:50 → 00:10：跨圈切开，内圈尾 + 内内圈头
    const work = splitByRing(DAY0, at(2026, 12, 1, 23, 50), at(2026, 12, 2, 0, 10));
    expect(rings(work)).toEqual([1, 2]);
    expect(work[0]!.a0).toBeCloseTo(355, 6);
    expect(work[0]!.a1).toBeCloseTo(360, 6);
    expect(work[1]!.a0).toBeCloseTo(0, 6);
    expect(work[1]!.a1).toBeCloseTo(5, 6);

    // 休息段 00:10 → 00:40：整段在第三圈内
    const rest = splitByRing(DAY0, at(2026, 12, 2, 0, 10), at(2026, 12, 2, 0, 40));
    expect(rings(rest)).toEqual([2]);
    expect(rest[0]!.a0).toBeCloseTo(5, 6);
    expect(rest[0]!.a1).toBeCloseTo(20, 6);

    // 反证：旧调用方式（每段自己那天零点）对同一段只会得到外圈 —— 锁住 issue #1 的成因
    const legacy = splitByRing(
      dayStartMs(at(2026, 12, 2, 0, 10)),
      at(2026, 12, 2, 0, 10),
      at(2026, 12, 2, 0, 40),
    );
    expect(rings(legacy)).toEqual([0]);
  });

  it("跨 12:00 的单段切成外圈尾 + 内圈头", () => {
    const frags = splitByRing(DAY0, at(2026, 12, 1, 11, 50), at(2026, 12, 1, 12, 10));
    expect(rings(frags)).toEqual([0, 1]);
    expect(frags[0]!.a0).toBeCloseTo(355, 6);
    expect(frags[0]!.a1).toBeCloseTo(360, 6);
    expect(frags[1]!.a0).toBeCloseTo(0, 6);
    expect(frags[1]!.a1).toBeCloseTo(5, 6);
  });

  it("跨零点同一班的底轨：改前改后逐片段一致（现状本就正确，只作回归）", () => {
    const t0 = at(2026, 12, 1, 23, 10);
    const t1 = at(2026, 12, 2, 2, 0);
    const fixed = splitByRing(DAY0, t0, t1);
    // 旧口径：基准 = 段起点那天的零点（此例与 DAY0 同为 12-01 ⇒ 结果必须完全相同）
    const legacy = splitByRing(dayStartMs(t0), t0, t1);
    expect(rings(fixed)).toEqual([1, 2]);
    expect(fixed).toEqual(legacy);
  });

  it("超过 36h 的部分不再画（既有兜底不回归）", () => {
    const t0 = DAY0 + 35 * 3_600_000;
    const t1 = DAY0 + 37 * 3_600_000;
    const frags = splitByRing(DAY0, t0, t1);
    expect(rings(frags)).toEqual([2]);
    expect(frags[0]!.a0).toBeCloseTo(330, 6);
    expect(frags[0]!.a1).toBeCloseTo(360, 6);
  });

  it("不跨零点时与旧口径逐片段一致", () => {
    const t0 = at(2026, 12, 1, 9, 0);
    const t1 = at(2026, 12, 1, 11, 0);
    const fixed = splitByRing(DAY0, t0, t1);
    expect(rings(fixed)).toEqual([0]);
    expect(fixed[0]!.a0).toBeCloseTo(270, 6);
    expect(fixed[0]!.a1).toBeCloseTo(330, 6);
    expect(fixed).toEqual(splitByRing(dayStartMs(t0), t0, t1));
  });
});

describe("表盘组件接线（PATCH015）：基准必须由数据日零点传入", () => {
  const CLOCK_IN = at(2026, 11, 30, 23, 13);
  const WORK1_END = at(2026, 12, 1, 0, 10);
  const REST_END = at(2026, 12, 1, 0, 40);
  const NOW = at(2026, 12, 1, 3, 0);
  const sec = (ms: number): number => Math.floor(ms / 1000);
  /** FIX011.23（C5）：组件实例提到作用域级、统一在 afterEach 卸载——断言失败时也不残留实例 */
  let wrapper: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    // 固定"此刻"= 03:00（表盘按 secTs 裁剪到 now，必须可控才能断言弧）
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("跨零点班的休息弧落在第三圈（A54），外圈（A72）不出现", async () => {
    wrapper = mount(TimerCard, {
      attachTo: document.body,
      props: {
        day: {
          duty_started_at: sec(CLOCK_IN),
          duty_ended_at: null,
          duty_secs: sec(NOW - CLOCK_IN),
          work_secs: sec(WORK1_END - CLOCK_IN) + sec(NOW - REST_END),
          rest_secs: sec(REST_END - WORK1_END),
          blocks: [
            { start: sec(CLOCK_IN), end: sec(WORK1_END), kind: "work" as const },
            { start: sec(WORK1_END), end: sec(REST_END), kind: "rest" as const },
            { start: sec(REST_END), end: sec(NOW), kind: "work" as const },
          ],
          budget_hours: 8,
          used_secs: sec(NOW - CLOCK_IN),
          remaining_secs: 8 * 3600,
          shift_start: sec(CLOCK_IN),
          can_overtime: true,
          cap_reached: false,
        },
        thresholdMin: 50,
        autoOutHours: 8,
      },
    });
    await flushPromises();

    const paths = [...document.querySelectorAll(".dial-arc, .dial-track")];
    const has = (cls: string, r: number): number =>
      paths.filter(
        (p) =>
          p.classList.contains(cls) && new RegExp(`A${r} ${r}`).test(p.getAttribute("d") ?? ""),
      ).length;

    expect(has("work", 54), "跨零点后的工作弧应在第三圈").toBeGreaterThan(0);
    expect(has("rest", 54), "次日 00:10–00:40 的休息弧应在第三圈").toBeGreaterThan(0);
    // 该夹具整段都在内圈/内内圈 ⇒ 外圈 72 一个弧都不该有（旧实现会让次日段落这里）
    expect(has("work", 72) + has("rest", 72), "外圈不应出现弧").toBe(0);
  });
});
