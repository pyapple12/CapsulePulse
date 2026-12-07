/**
 * 周卡尺度与均线基准（PL031 #15）。
 *
 * 定案：6h 基线只用于「无历史」；有历史时按真实工作均值，工作为 0 就显示 0。
 * 尺度分母在「当周峰值 <= 均线」时留 15% 顶部余量，避免周一空周 / 首日均线贴顶 100%；
 * 当周峰值更高时仍以峰值为分母（柱顶格，线在下方）。
 */

/** 周卡无历史时的日均工作基线（6h）。 */
export const WEEK_WORK_AVG_BASELINE_MIN = 360;
/** 均线作为尺度最高参考时预留的顶部比例（15%）。 */
export const WEEK_SCALE_HEADROOM = 1.15;

export interface WeekScale {
  /** 柱高分母（分钟）。 */
  scaleMax: number;
  /** 均线位置（分钟；无历史时为 6h 基线）。 */
  avgLineMin: number;
  /** 是否有已封口历史日（决定数字显示 `—` 还是真实值）。 */
  hasHistory: boolean;
}

/** 计算周卡尺度 / 均线；`historyDays` 是已封口历史日天数（不含今天与未闭合日）。 */
export function weekScale(
  weekPeakMin: number,
  historyAvgWorkMin: number,
  historyDays: number,
): WeekScale {
  const hasHistory = historyDays > 0;
  const avgLineMin = hasHistory ? historyAvgWorkMin : WEEK_WORK_AVG_BASELINE_MIN;
  const scaleMax = Math.max(
    1,
    weekPeakMin > avgLineMin ? weekPeakMin : avgLineMin * WEEK_SCALE_HEADROOM,
  );
  return { scaleMax, avgLineMin, hasHistory };
}
