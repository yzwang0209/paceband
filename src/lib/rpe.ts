/**
 * RPE（主观用力程度）与 sRPE
 *
 * 用途：没有心率时的兜底。比「按训练类型猜一个固定 %HRR」可靠，因为它把坡度、体重、
 * 天气、睡眠和疲劳都通过主观感受吸收了。
 *
 * 口径：
 * - 输入用 CR10（1–10），不是 Borg 6–20。
 * - 负荷仍走 TRIMP：先把 RPE 映射成 %HRR，再按所选模型计算，保证与心率记录同一量纲。
 *   直接把 sRPE（RPE × 分钟）混进 ACWR 会因量纲不同而失真，所以 sRPE 只作为展示值。
 * - 有 ≥4 条「同时有心率和 RPE」的记录时，用个人线性回归替代通用表；否则用表，并标低置信。
 */
import type { Athlete, EstimateBasis, Workout } from './types'
import { clamp, linreg } from './math'
import { hrPct } from './zones'

/** CR10 → %HRR 的通用映射；仅作兜底，个人校准优先 */
const RPE_PCT: readonly number[] = [0, 0.4, 0.45, 0.5, 0.55, 0.62, 0.68, 0.75, 0.82, 0.89, 0.95]

export const RPE_MIN = 1
export const RPE_MAX = 10

export function rpeToPct(rpe: number): number {
  const r = clamp(Math.round(rpe), RPE_MIN, RPE_MAX)
  return RPE_PCT[r]!
}

export function rpeLabel(rpe: number | null): string {
  if (rpe === null) return '未填'
  if (rpe <= 2) return '很轻松'
  if (rpe <= 4) return '轻松'
  if (rpe <= 6) return '有点累'
  if (rpe <= 8) return '很累'
  return '极限'
}

/** sRPE（session RPE）= RPE × 分钟，单位 AU；只用于展示，不直接进 ACWR */
export function srpe(rpe: number, durationMin: number): number {
  return Math.round(rpe * durationMin)
}

export interface RpeModel {
  a: number
  b: number
  r2: number
  n: number
}

/**
 * 用同时有 RPE 与平均心率的训练拟合 RPE → %HRR。
 * 样本 <4、斜率不为正或 R² <0.25 时不采用。
 */
export function buildRpeModel(workouts: Workout[], athlete: Athlete): RpeModel | null {
  const xs: number[] = []
  const ys: number[] = []
  for (const w of workouts) {
    if (w.rpe === null || !Number.isInteger(w.rpe)) continue
    if (!w.hasHr || w.avgHr === null) continue
    if (w.durationMin < 5) continue
    xs.push(w.rpe)
    ys.push(clamp(hrPct(w.avgHr, athlete), 0.3, 1.15))
  }
  if (xs.length < 4) return null
  const fit = linreg(xs, ys)
  if (!fit || fit.b <= 0.02 || fit.r2 < 0.25) return null
  return { a: fit.a, b: fit.b, r2: fit.r2, n: xs.length }
}

/** RPE → %HRR；有个人模型时优先，否则用通用表 */
export function estimatePctFromRpe(
  rpe: number,
  model: RpeModel | null,
): { pct: number; basis: Extract<EstimateBasis, 'rpe-personal' | 'rpe-table'> } {
  if (model) {
    return { pct: clamp(model.a + model.b * rpe, 0.35, 1.05), basis: 'rpe-personal' }
  }
  return { pct: rpeToPct(rpe), basis: 'rpe-table' }
}
