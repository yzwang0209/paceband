/**
 * 重复记录判定：同一活动从 GPX / TCX / FIT 各导一次时，只保留一条。
 *
 * 规则刻意宽松：日期相同 + 时长差 ≤1 分钟 + 距离差 ≤0.15 km（或都无距离）。
 * 不比较文件名/来源，因为不同 App 对同一次活动的命名完全不同。
 */
import type { Workout } from './types'

export function isDuplicate(a: Workout, b: Workout): boolean {
  if (a.date !== b.date) return false
  if (Math.abs(a.durationMin - b.durationMin) > 1) return false
  if (a.distanceKm === null && b.distanceKm === null) return true
  if (a.distanceKm === null || b.distanceKm === null) return false
  return Math.abs(a.distanceKm - b.distanceKm) <= 0.15
}
