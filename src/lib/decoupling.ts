/**
 * 有氧解耦（Aerobic decoupling / Pa:HR drift）
 *
 * 仅对「时长 ≥ 40 分钟、类型为轻松/长距离/节奏、采样覆盖充分」的训练计算：
 *   EF = 半程平均速度(m/s) ÷ 半程平均心率(bpm)
 *   decoupling = (EF_first − EF_second) / EF_first × 100%
 *
 * 坡度修正：有海拔时用 GAP 速度代替原始速度。否则爬坡段速度下降会被误判为
 * 「后半程效率下降」——这是路线起伏时最常见的假阳性。
 *
 * 正值代表后半程「同样的心率跑得更慢」（或同样配速心率更高），即效率下降。
 * >5% 提示有氧耐力、配速控制或补水问题；不做伤病推断。
 */
import type { Workout, WorkoutSample } from './types'
import { buildGapSamples, type GapSample } from './gap'

export const DECOUPLING_MIN_MINUTES = 40
export const DECOUPLING_MIN_HALF_MINUTES = 8
const TYPES = new Set(['easy', 'long', 'tempo'])

export interface DecouplingResult {
  workoutId: string
  date: string
  durationMin: number
  distanceKm: number | null
  /** %，正值为后半程效率下降 */
  decouplingPct: number
  efFirst: number
  efSecond: number
  speedFirst: number
  speedSecond: number
  hrFirst: number
  hrSecond: number
  speedChangePct: number
  hrDriftPct: number
  halfMinutes: number
  /** 是否使用了 GAP 速度（有海拔且坡度覆盖足够） */
  gradeAdjusted: boolean
}

interface HalfStats {
  speed: number
  hr: number
  seconds: number
  gradeAdjusted: boolean
}

function halfStats(
  samples: WorkoutSample[],
  gapSeries: GapSample[],
  fromSec: number,
  toSec: number,
  useGap: boolean,
): HalfStats | null {
  let speedW = 0
  let speedN = 0
  let hrW = 0
  let hrN = 0
  let speedSum = 0
  let hrSum = 0
  let gradeAdjusted = false

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!
    const b = samples[i + 1]!
    const rawDt = b.t - a.t
    if (!Number.isFinite(rawDt) || rawDt <= 0) continue
    const mid = (a.t + b.t) / 2
    if (mid < fromSec || mid >= toSec) continue
    const dt = Math.min(rawDt, 30)

    const gap = gapSeries[i + 1]
    const gapSpeed = useGap ? gap?.gapSpeed : null
    if (gapSpeed !== null && gapSpeed !== undefined && Number.isFinite(gapSpeed) && gapSpeed > 0.2) {
      speedSum += gapSpeed * dt
      speedW += dt
      speedN += dt
      if (gap?.grade !== null) gradeAdjusted = true
    } else {
      const sp = [a.speed, b.speed].filter((x): x is number => x !== null && Number.isFinite(x) && x > 0.2)
      if (sp.length > 0) {
        const v = sp.length === 2 ? (sp[0]! + sp[1]!) / 2 : sp[0]!
        speedSum += v * dt
        speedW += dt
        speedN += dt
      }
    }

    const hrs = [a.hr, b.hr].filter((x): x is number => x !== null && Number.isFinite(x) && x > 0)
    if (hrs.length > 0) {
      const h = hrs.length === 2 ? (hrs[0]! + hrs[1]!) / 2 : hrs[0]!
      hrSum += h * dt
      hrW += dt
      hrN += dt
    }
  }

  if (speedW < 60 || hrW < 60) return null
  const seconds = Math.min(speedN, hrN)
  return {
    speed: speedSum / speedW,
    hr: hrSum / hrW,
    seconds,
    gradeAdjusted,
  }
}

export function decoupling(w: Workout): DecouplingResult | null {
  if (!TYPES.has(w.type)) return null
  if (w.durationMin < DECOUPLING_MIN_MINUTES) return null
  if (!w.hasHr || !w.samples || w.samples.length < 20) return null

  const totalSec = w.durationMin * 60
  const mid = totalSec / 2
  const gapSeries = buildGapSamples(w.samples)

  // 只有坡度覆盖足够时才整体切换到 GAP，避免「半段修正、半段原始」的混合口径
  let totalTime = 0
  let gradeTime = 0
  for (let i = 1; i < w.samples.length; i++) {
    const dt = w.samples[i]!.t - w.samples[i - 1]!.t
    if (!Number.isFinite(dt) || dt <= 0) continue
    totalTime += dt
    if (gapSeries[i]?.grade !== null && gapSeries[i]?.grade !== undefined) gradeTime += dt
  }
  const useGap = totalTime > 0 && gradeTime / totalTime >= 0.3

  const first = halfStats(w.samples, gapSeries, 0, mid, useGap)
  const second = halfStats(w.samples, gapSeries, mid, totalSec + 1, useGap)
  if (!first || !second) return null
  if (first.seconds < DECOUPLING_MIN_HALF_MINUTES * 60 || second.seconds < DECOUPLING_MIN_HALF_MINUTES * 60) {
    return null
  }
  if (first.hr <= 0 || second.hr <= 0) return null

  const efFirst = first.speed / first.hr
  const efSecond = second.speed / second.hr
  if (efFirst <= 0) return null

  return {
    workoutId: w.id,
    date: w.date,
    durationMin: w.durationMin,
    distanceKm: w.distanceKm,
    decouplingPct: Math.round(((efFirst - efSecond) / efFirst) * 1000) / 10,
    efFirst,
    efSecond,
    speedFirst: first.speed,
    speedSecond: second.speed,
    hrFirst: first.hr,
    hrSecond: second.hr,
    speedChangePct: Math.round(((second.speed - first.speed) / first.speed) * 1000) / 10,
    hrDriftPct: Math.round(((second.hr - first.hr) / first.hr) * 1000) / 10,
    halfMinutes: w.durationMin / 2,
    gradeAdjusted: useGap && (first.gradeAdjusted || second.gradeAdjusted),
  }
}

export function decouplingLabel(v: number | null): string {
  if (v === null) return '样本不足'
  if (v <= 3) return '稳定'
  if (v <= 5) return '轻度漂移'
  return '明显漂移'
}
