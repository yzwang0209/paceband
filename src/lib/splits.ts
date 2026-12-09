/**
 * 分段（每公里）与前后半程对比
 *
 * 距离优先用采样速度积分（m/s × dt）得到；若采样无速度，则按平均配速均分，
 * 并在界面标注「按平均配速推算」，绝不把推算值当实测展示。
 */
import type { Workout, WorkoutSample } from './types'
import { buildGapSamples, gapSummary, type GapSample } from './gap'

export interface Split {
  index: number
  /** 本段距离（最后一公里可能不足 1） */
  km: number
  durationSec: number
  /** 秒/公里 */
  pace: number
  /** 等效平地配速（秒/公里）；无坡度信息为 null */
  gapPace: number | null
  avgHr: number | null
  avgCadence: number | null
}

export interface SplitsResult {
  splits: Split[]
  method: 'samples' | 'average'
  totalKm: number
  /** 采样积分距离与记录距离的相对偏差（%），仅 samples 方法有 */
  calibrationPct: number | null
}

interface TimelinePoint {
  t: number
  d: number
}

function buildTimeline(samples: WorkoutSample[]): TimelinePoint[] {
  const pts: TimelinePoint[] = [{ t: samples[0]!.t, d: 0 }]
  let dist = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!
    const b = samples[i + 1]!
    const dt = b.t - a.t
    if (!Number.isFinite(dt) || dt <= 0) continue
    const v = [a.speed, b.speed].filter((x): x is number => x !== null && Number.isFinite(x) && x > 0.2)
    if (v.length === 0) {
      pts.push({ t: b.t, d: dist })
      continue
    }
    const speed = v.length === 2 ? (v[0]! + v[1]!) / 2 : v[0]!
    dist += speed * dt
    pts.push({ t: b.t, d: dist })
  }
  return pts
}

/** 在时间轴上找累计距离达到 target 的时刻（线性插值） */
function timeAtDistance(pts: TimelinePoint[], target: number): number | null {
  if (pts.length < 2) return null
  if (target <= 0) return pts[0]!.t
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!
    const cur = pts[i]!
    if (cur.d >= target) {
      const span = cur.d - prev.d
      if (span <= 0) return cur.t
      const w = (target - prev.d) / span
      return prev.t + (cur.t - prev.t) * w
    }
  }
  return null
}

function statsBetween(
  samples: WorkoutSample[],
  gapSeries: GapSample[],
  fromT: number,
  toT: number,
): { hr: number | null; cadence: number | null; gapSpeed: number | null } {
  let hrSum = 0
  let hrW = 0
  let cadSum = 0
  let cadW = 0
  let gapSum = 0
  let gapW = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!
    const b = samples[i + 1]!
    const dt = Math.min(Math.max(b.t - a.t, 0), 30)
    if (dt <= 0) continue
    const mid = (a.t + b.t) / 2
    if (mid < fromT || mid >= toT) continue
    const hrs = [a.hr, b.hr].filter((x): x is number => x !== null && x > 0)
    if (hrs.length > 0) {
      hrSum += (hrs.length === 2 ? (hrs[0]! + hrs[1]!) / 2 : hrs[0]!) * dt
      hrW += dt
    }
    const cads = [a.cadence, b.cadence].filter((x): x is number => x !== null && x > 0)
    if (cads.length > 0) {
      cadSum += (cads.length === 2 ? (cads[0]! + cads[1]!) / 2 : cads[0]!) * dt
      cadW += dt
    }
    const gapSpeed = gapSeries[i + 1]?.gapSpeed
    if (gapSpeed !== null && gapSpeed !== undefined && Number.isFinite(gapSpeed) && gapSpeed > 0.2) {
      gapSum += gapSpeed * dt
      gapW += dt
    }
  }
  return {
    hr: hrW > 0 ? hrSum / hrW : null,
    cadence: cadW > 0 ? cadSum / cadW : null,
    gapSpeed: gapW > 0 ? gapSum / gapW : null,
  }
}

export function buildSplits(w: Workout): SplitsResult | null {
  if (w.distanceKm === null || w.distanceKm <= 0.2) return null
  const gapInfo = gapSummary(w)

  if (!w.samples || w.samples.length < 10) {
    // 无采样：按平均配速均分
    const pace = (w.durationMin * 60) / w.distanceKm
    const gapPace = gapInfo?.gapPace ?? null
    const count = Math.max(1, Math.floor(w.distanceKm))
    const splits: Split[] = []
    for (let i = 0; i < count; i++) {
      const isLast = i === count - 1
      const km = isLast && w.distanceKm - count > 0.05 ? w.distanceKm - count + 1 : 1
      splits.push({
        index: i + 1,
        km,
        durationSec: pace * km,
        pace,
        gapPace,
        avgHr: w.avgHr,
        avgCadence: null,
      })
    }
    return { splits, method: 'average', totalKm: w.distanceKm, calibrationPct: null }
  }

  const pts = buildTimeline(w.samples)
  const integrated = pts[pts.length - 1]?.d ?? 0
  if (integrated < 100) {
    return buildSplits({ ...w, samples: null })
  }
  const gapSeries = buildGapSamples(w.samples)
  const calibration = ((integrated / 1000 - w.distanceKm) / w.distanceKm) * 100
  const scale = Math.abs(calibration) <= 20 ? (w.distanceKm * 1000) / integrated : 1

  const total = integrated * scale
  const splits: Split[] = []
  let prevT = pts[0]!.t
  let prevD = 0
  const fullKm = Math.floor(total / 1000)
  for (let i = 0; i < fullKm; i++) {
    const targetStart = i * 1000
    const targetEnd = (i + 1) * 1000
    const tStart = timeAtDistance(pts, targetStart / scale) ?? prevT
    const tEnd = timeAtDistance(pts, targetEnd / scale) ?? prevT
    const durationSec = Math.max(1, tEnd - tStart)
    const stats = statsBetween(w.samples, gapSeries, tStart, tEnd)
    splits.push({
      index: i + 1,
      km: 1,
      durationSec,
      pace: durationSec / 1,
      gapPace:
        gapInfo?.method === 'samples' && stats.gapSpeed !== null
          ? 1000 / stats.gapSpeed
          : (gapInfo?.gapPace ?? null),
      avgHr: stats.hr,
      avgCadence: stats.cadence,
    })
    prevT = tEnd
    prevD = targetEnd
  }
  // 尾段
  const rest = total - prevD
  if (rest > 50) {
    const tEnd = pts[pts.length - 1]!.t
    const durationSec = Math.max(1, tEnd - prevT)
    const stats = statsBetween(w.samples, gapSeries, prevT, tEnd + 1)
    splits.push({
      index: splits.length + 1,
      km: rest / 1000,
      durationSec,
      pace: durationSec / (rest / 1000),
      gapPace:
        gapInfo?.method === 'samples' && stats.gapSpeed !== null
          ? 1000 / stats.gapSpeed
          : (gapInfo?.gapPace ?? null),
      avgHr: stats.hr,
      avgCadence: stats.cadence,
    })
  }

  return {
    splits,
    method: 'samples',
    totalKm: total / 1000,
    calibrationPct: Math.round(calibration * 10) / 10,
  }
}

/** 前后半程对比（按分段时间加权），用于无采样时的粗略展示 */
export function halfComparison(splits: Split[]): { first: number; second: number; deltaPct: number } | null {
  if (splits.length < 2) return null
  const totalSec = splits.reduce((a, s) => a + s.durationSec, 0)
  let acc = 0
  let firstSec = 0
  let secondSec = 0
  let firstKm = 0
  let secondKm = 0
  for (const s of splits) {
    if (acc + s.durationSec / 2 < totalSec / 2) {
      firstSec += s.durationSec
      firstKm += s.km
    } else {
      secondSec += s.durationSec
      secondKm += s.km
    }
    acc += s.durationSec
  }
  if (firstKm <= 0 || secondKm <= 0) return null
  const first = firstSec / firstKm
  const second = secondSec / secondKm
  return { first, second, deltaPct: Math.round(((second - first) / first) * 1000) / 10 }
}
