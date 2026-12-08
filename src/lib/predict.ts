/**
 * 成绩预测（Riegel）
 *   T2 = T1 × (D2 / D1)^1.06
 *
 * 基准：从本人记录中挑「等效 5K 最快」的一次 4.5–10.6 km 训练（5K/10K 区间）。
 * 同时给出指数 1.10 的保守预测：耐力基础不足时 Riegel 会高估，把两条一起摆出来
 * 比只给一个漂亮数字诚实。
 */
import type { Workout } from './types'

const RIEGEL = 1.06
const CONSERVATIVE = 1.10
const HALF_KM = 21.0975
const FULL_KM = 42.195

export interface Prediction {
  baseWorkoutId: string
  baseDate: string
  baseDistanceKm: number
  baseDurationMin: number
  /** 等效 5K 用时（秒） */
  equivalent5kSec: number
  halfSec: number
  fullSec: number
  halfConservativeSec: number
  fullConservativeSec: number
  halfPaceSec: number
  fullPaceSec: number
}

export function equivalentTime(durationSec: number, fromKm: number, toKm: number, exponent = RIEGEL): number {
  if (fromKm <= 0 || durationSec <= 0) return Number.NaN
  return durationSec * Math.pow(toKm / fromKm, exponent)
}

export function predict(workouts: Workout[]): Prediction | null {
  let best: { w: Workout; t5: number } | null = null
  for (const w of workouts) {
    if (w.distanceKm === null || w.durationMin <= 0) continue
    if (w.distanceKm < 4.5 || w.distanceKm > 10.6) continue
    const t5 = equivalentTime(w.durationMin * 60, w.distanceKm, 5)
    if (!Number.isFinite(t5)) continue
    const pace = t5 / 5
    if (pace < 150 || pace > 600) continue // 2'30"–10'00"/km 之外的记录不当作基准
    if (best === null || t5 < best.t5) best = { w, t5 }
  }
  if (best === null) return null

  const half = equivalentTime(best.t5, 5, HALF_KM, RIEGEL)
  const full = equivalentTime(best.t5, 5, FULL_KM, RIEGEL)
  const halfC = equivalentTime(best.t5, 5, HALF_KM, CONSERVATIVE)
  const fullC = equivalentTime(best.t5, 5, FULL_KM, CONSERVATIVE)

  return {
    baseWorkoutId: best.w.id,
    baseDate: best.w.date,
    baseDistanceKm: best.w.distanceKm!,
    baseDurationMin: best.w.durationMin,
    equivalent5kSec: Math.round(best.t5),
    halfSec: Math.round(half),
    fullSec: Math.round(full),
    halfConservativeSec: Math.round(halfC),
    fullConservativeSec: Math.round(fullC),
    halfPaceSec: half / HALF_KM,
    fullPaceSec: full / FULL_KM,
  }
}
