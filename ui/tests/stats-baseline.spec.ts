/**
 * 周卡尺度 / 均线基准（PL031 #15）：6h 只在无历史时兜底；有历史按真实工作均值；
 * 当周峰值 <= 均线时留 15% 顶部余量（周一空周 / 首日不贴顶）。
 */
import { describe, expect, it } from "vitest";

import { WEEK_SCALE_HEADROOM, WEEK_WORK_AVG_BASELINE_MIN, weekScale } from "../src/stats-baseline";

describe("weekScale（PL031 #15）", () => {
  it("无历史：6h 基线 + 顶部余量", () => {
    const scale = weekScale(0, 0, 0);
    expect(scale.hasHistory).toBe(false);
    expect(scale.avgLineMin).toBe(WEEK_WORK_AVG_BASELINE_MIN);
    expect(scale.scaleMax).toBeCloseTo(WEEK_WORK_AVG_BASELINE_MIN * WEEK_SCALE_HEADROOM);
  });

  it("有历史 + 周一空周：均线不贴 100%", () => {
    const scale = weekScale(1, 400, 3);
    expect(scale.hasHistory).toBe(true);
    expect(scale.avgLineMin).toBe(400);
    expect(scale.scaleMax).toBeCloseTo(400 * WEEK_SCALE_HEADROOM);
    expect(scale.avgLineMin / scale.scaleMax).toBeLessThan(1);
  });

  it("有历史 + 本周峰值更高：峰值当分母，均线在下方", () => {
    const scale = weekScale(500, 400, 3);
    expect(scale.scaleMax).toBe(500);
    expect(scale.avgLineMin).toBe(400);
    expect(scale.avgLineMin / scale.scaleMax).toBeLessThan(1);
  });

  it("有历史但工作平均 0：按真实 0，不退回 6h", () => {
    const scale = weekScale(0, 0, 2);
    expect(scale.hasHistory).toBe(true);
    expect(scale.avgLineMin).toBe(0);
    expect(scale.scaleMax).toBe(1);
  });

  it("有历史 + 峰值等于均线：仍留顶部余量", () => {
    const scale = weekScale(360, 360, 1);
    expect(scale.scaleMax).toBeCloseTo(360 * WEEK_SCALE_HEADROOM);
    expect(scale.avgLineMin / scale.scaleMax).toBeLessThan(1);
  });

  it("无历史 + 峰值高于基线：峰值为分母", () => {
    const scale = weekScale(500, 0, 0);
    expect(scale.scaleMax).toBe(500);
    expect(scale.avgLineMin).toBe(WEEK_WORK_AVG_BASELINE_MIN);
  });
});
