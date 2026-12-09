/**
 * 重复记录判定：同一活动从 GPX / TCX / FIT 各导一次时，只保留一条。
 *
 * 规则：日期相同 + 时长差 ≤1 分钟 + 距离差 ≤0.15 km（或都无距离）。
 * 若两条记录都有 startAt，还要满足开始时间差 ≤20 分钟：
 * 同一天早上和傍晚各跑一次 8 km / 45 min 是合法双练，不能因为时长距离相同就被吞掉。
 * 只要有一边缺 startAt，就退回宽松规则（宁可少收，也不把同一次活动导入两次）。
 */
import type { Workout } from './types'

/** 同一次活动被不同 App 导出时，开始时间通常只差几秒到几分钟 */
export const START_AT_TOLERANCE_MIN = 20

function startMs(w: Workout): number | null {
  if (!w.startAt) return null
  const t = Date.parse(w.startAt)
  return Number.isFinite(t) ? t : null
}

export function isDuplicate(a: Workout, b: Workout): boolean {
  if (a.date !== b.date) return false
  const ta = startMs(a)
  const tb = startMs(b)
  if (ta !== null && tb !== null && Math.abs(ta - tb) > START_AT_TOLERANCE_MIN * 60_000) return false
  if (Math.abs(a.durationMin - b.durationMin) > 1) return false
  if (a.distanceKm === null && b.distanceKm === null) return true
  if (a.distanceKm === null || b.distanceKm === null) return false
  return Math.abs(a.distanceKm - b.distanceKm) <= 0.15
}
