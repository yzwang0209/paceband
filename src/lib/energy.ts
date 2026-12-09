/**
 * 能量消耗估算（ACSM 代谢方程）
 *
 * 只用于展示，不参与 TRIMP、ACWR 或任何「该不该加量」的判断。
 * 原因：ACWR 是比值，体重作为常数会在分子分母里约掉；把体重硬塞进负荷只会制造「体重越大越该减量」的假象。
 *
 * 方程（VO2，ml/kg/min；v 为 m/min，G 为坡度小数）：
 *   跑步（v ≥ 120）：VO2 = 3.5 + 0.2v + 0.9vG
 *   步行（v < 120）：VO2 = 3.5 + 0.1v + 1.8vG
 *   能量：kcal = VO2 × 体重(kg) / 1000 × 5 × 分钟
 */
import type { Athlete, Workout } from './types'
import { clamp } from './math'
import { buildGapSamples } from './gap'

export interface EnergyResult {
  kcal: number
  method: 'samples' | 'average'
  /** 估算采用的平均坡度（%），无坡度信息为 null */
  gradePct: number | null
}

export function vo2ForSpeed(speedMps: number, grade: number): number {
  const v = Math.max(0, speedMps) * 60
  const g = clamp(grade, -0.35, 0.35)
  const vo2 = v < 120 ? 3.5 + 0.1 * v + 1.8 * v * g : 3.5 + 0.2 * v + 0.9 * v * g
  return Math.max(3.5, vo2)
}

function kcalFromVo2(vo2: number, weightKg: number, minutes: number): number {
  return (vo2 * weightKg * 5 * minutes) / 1000
}

export function estimateKcal(w: Workout, athlete: Athlete): EnergyResult | null {
  const weight = athlete.weightKg
  if (weight === null || !Number.isFinite(weight) || weight <= 0) return null

  if (w.samples && w.samples.length >= 2) {
    const gap = buildGapSamples(w.samples)
    let kcal = 0
    let seconds = 0
    let gradeWeighted = 0
    let gradeSeconds = 0

    for (let i = 1; i < w.samples.length; i++) {
      const dt = w.samples[i]!.t - w.samples[i - 1]!.t
      if (!Number.isFinite(dt) || dt <= 0) continue
      const s = gap[i]!
      if (s.speed === null || !Number.isFinite(s.speed) || s.speed <= 0.2) continue
      const step = Math.min(dt, 60)
      const grade = s.grade ?? 0
      kcal += kcalFromVo2(vo2ForSpeed(s.speed, grade), weight, step / 60)
      seconds += step
      if (s.grade !== null) {
        gradeWeighted += s.grade * step
        gradeSeconds += step
      }
    }

    if (seconds >= 60) {
      return {
        kcal: Math.round(clamp(kcal, 0, 5000)),
        method: 'samples',
        gradePct: gradeSeconds > 0 ? Math.round((gradeWeighted / gradeSeconds) * 1000) / 10 : null,
      }
    }
  }

  if (w.distanceKm !== null && w.distanceKm > 0.2 && w.durationMin > 0) {
    const speed = (w.distanceKm * 1000) / (w.durationMin * 60)
    const grade =
      w.elevationGainM !== null && w.distanceKm > 0
        ? clamp(w.elevationGainM / (w.distanceKm * 1000), -0.35, 0.35)
        : 0
    const kcal = kcalFromVo2(vo2ForSpeed(speed, grade), weight, w.durationMin)
    return {
      kcal: Math.round(clamp(kcal, 0, 5000)),
      method: 'average',
      gradePct: w.elevationGainM !== null ? Math.round(grade * 1000) / 10 : null,
    }
  }

  return null
}
