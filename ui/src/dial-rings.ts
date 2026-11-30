/**
 * 表盘分圈纯函数（PATCH015 / issue #1）：圈号必须以**数据日零点**为基准。
 *
 * 设计理由：数据日 = 上班打卡日（跨零点不切分），所以"次日 00:xx 开始的段"在语义上属于
 * 第三圈（24–36h）。若按"每一段自己那天的零点"取基准，跨零点后 hours 会从 25 跌回 1 ⇒
 * 段被画回外圈（00–12）。此前该取法曾同时写在注释"禁止这样做"与实现里，本模块把基准做成
 * **显式入参**，调用方（表盘）统一传数据日零点，不可能再取错。
 *
 * 单一职责：只做"时间区间 → 圈号 + 圈内角度"的纯算术，不碰 DOM / 不碰 Vue；半径与绘制
 * （`DIAL_RINGS` / `polar` / `arcPath`）留在组件。
 */

/** 一圈的时长（毫秒）：12 小时 */
export const RING_MS = 12 * 3_600_000;

/** 圈数：外圈 00–12 / 内圈 12–24 / 内内圈 24–36（次日 AM） */
export const RING_COUNT = 3;

/** 分圈片段：`ring` = 圈号（0/1/2），`a0`/`a1` = 圈内起止角（12 点 = 0°、顺时针） */
export interface RingFrag {
  ring: number;
  a0: number;
  a1: number;
}

/**
 * 本地当天零点（毫秒）：取 `ts` 所在本机时区的日历日 00:00。
 * @param ts 时间戳（毫秒）
 * @returns 该日本地零点的时间戳（毫秒）
 */
export function dayStartMs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * 时间戳 → (圈号, 圈内角度)：`hours = ts − day0`（跨零点即 > 24），圈号夹在 `0..RING_COUNT-1`。
 * @param day0 基准零点（毫秒）——**必须是数据日零点**，不是 `ts` 自己那天的零点
 * @param ts 时间戳（毫秒）
 * @returns 圈号与圈内角度（12 点 = 0°、顺时针；`hours` 超过 36 时角度的圈号夹到末圈）
 */
export function ringPos(day0: number, ts: number): { ring: number; angle: number } {
  const hours = (ts - day0) / 3_600_000;
  const ring = Math.min(RING_COUNT - 1, Math.max(0, Math.floor(hours / 12)));
  return { ring, angle: ((hours - ring * 12) / 12) * 360 };
}

/**
 * 把 `[t0, t1)` 按 12h 圈边界切成若干片段（跨 12:00 / 跨零点逐圈画）。
 * @param day0 基准零点（毫秒）——数据日零点，由调用方传入
 * @param t0 区间起点（毫秒，含）
 * @param t1 区间终点（毫秒，不含）
 * @returns 片段列表（圈号递增）；超出第三圈（36h）的部分不产出，且必以前进为退出条件
 */
export function splitByRing(day0: number, t0: number, t1: number): RingFrag[] {
  const out: RingFrag[] = [];
  let cur = t0;
  while (cur < t1) {
    const { ring, angle } = ringPos(day0, cur);
    const ringStart = day0 + ring * RING_MS;
    const end = Math.min(t1, ringStart + RING_MS);
    if (end <= cur) {
      break; // 兜底：不前进即停（超出第三圈 36h 的区间不再画，绝不原地打转）
    }
    out.push({ ring, a0: angle, a1: ((end - ringStart) / RING_MS) * 360 });
    cur = end;
  }
  return out;
}
