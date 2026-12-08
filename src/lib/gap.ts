/**
 * 坡度修正（GAP, grade adjusted pace）与爬升计算
 *
 * 为什么需要：
 * - 同样 6'00"/km，上坡和平路的生理代价完全不同；无心率时用原始配速估算会系统性低估爬坡。
 * - 有氧解耦用 EF = 速度 / 心率，爬坡段速度下降会被误判为「后半程效率下降」。
 *
 * 口径：
 * - 能耗曲线用 Minetti et al. (2002) 的跑步代价多项式，平地 Cr=3.6 J/(kg·m)。
 * - GAP 速度 = 原始速度 × Cr(坡度) / Cr(0)，即「同样的代谢代价，在平地能跑多快」。
 * - 海拔先做 3 点中值平滑，坡度按相邻采样点的水平距离计算；距离 <5 m 或间隔 <2 s 的段不计算坡度。
 * - 只有总爬升、没有逐点海拔时，用「爬升 / 距离」的平均坡度做一次粗略修正，并标记 method='average'。
 *
 * 这不是精密测量：GPS 海拔噪声、气压漂移、风向都会影响结果，所以界面必须标注「坡度修正」而不是「实测」。
 */
import type { GapSummary, Workout, WorkoutSample } from './types'
import { clamp } from './math'

const FLAT_CR = 3.6
const MIN_SEGMENT_M = 5
const MIN_SEGMENT_SEC = 2
const MIN_SAMPLE_COVERAGE = 0.3

/** Minetti 跑步能耗曲线；i 为 rise/run，超出 ±45% 截断 */
export function minettiCr(grade: number): number {
  const i = clamp(grade, -0.45, 0.45)
  return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + FLAT_CR
}

/** GAP 系数：等效平地速度 = 原始速度 × factor；限制在 0.55–1.75，避免噪声放大 */
export function gapFactor(grade: number): number {
  return clamp(minettiCr(grade) / FLAT_CR, 0.55, 1.75)
}

/** 3 点中值平滑，抑制 GPS 海拔抖动；缺点保持 null */
export function smoothAltitudes(samples: WorkoutSample[]): (number | null)[] {
  const raw = samples.map((s) => (s.altitude !== null && Number.isFinite(s.altitude) ? s.altitude : null))
  const out = raw.slice()
  for (let i = 1; i < raw.length - 1; i++) {
    const vals = [raw[i - 1], raw[i], raw[i + 1]]
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b)
    out[i] = vals.length > 0 ? vals[Math.floor(vals.length / 2)]! : null
  }
  return out
}

/**
 * 累计爬升：只累加超过 0.5 m 的上升段，下降时重置基准，过滤海拔抖动。
 * 这里刻意不用中值平滑——3 点中值会把孤立的小山头抹平；总爬升用原始值 + 迟滞更稳。
 * 没有至少两个有效海拔点时返回 null；全平返回 0。
 */
export function computeElevationGain(samples: WorkoutSample[]): number | null {
  if (samples.length < 2) return null
  let gain = 0
  let last: number | null = null
  let valid = 0
  for (let i = 0; i < samples.length; i++) {
    const raw = samples[i]!.altitude
    if (raw === null || !Number.isFinite(raw)) continue
    valid++
    if (last === null) {
      last = raw
      continue
    }
    const d = raw - last
    if (d > 0.5) {
      gain += d
      last = raw
    } else if (d < -0.5) {
      last = raw
    }
  }
  if (valid < 2) return null
  return Math.round(gain * 10) / 10
}

export interface GapSample {
  t: number
  /** 原始速度 */
  speed: number | null
  /** 等效平地速度；无坡度信息时等于原始速度 */
  gapSpeed: number | null
  /** 该段坡度（小数），无海拔或段太短时为 null */
  grade: number | null
}

/**
 * 逐段计算 GAP。索引 i 代表「i-1 → i」这一段；i=0 没有前一段，gapSpeed 为 null。
 * 没有海拔的段按平地处理（gapSpeed = speed），但 grade 保持 null，供覆盖率判断。
 */
export function buildGapSamples(samples: WorkoutSample[]): GapSample[] {
  const alts = smoothAltitudes(samples)
  const out: GapSample[] = samples.map((s) => ({ t: s.t, speed: s.speed, gapSpeed: null, grade: null }))

  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!
    const b = samples[i]!
    const dt = b.t - a.t
    if (!Number.isFinite(dt) || dt <= 0) continue

    const speeds = [a.speed, b.speed].filter((v): v is number => v !== null && Number.isFinite(v) && v > 0.2)
    if (speeds.length === 0) continue
    const speed = speeds.length === 2 ? (speeds[0]! + speeds[1]!) / 2 : speeds[0]!

    const altA = alts[i - 1]
    const altB = alts[i]
    if (altA === null || altB === null) {
      out[i]!.gapSpeed = speed
      continue
    }
    const dist = speed * dt
    if (dist < MIN_SEGMENT_M || dt < MIN_SEGMENT_SEC) {
      out[i]!.gapSpeed = speed
      continue
    }
    const grade = clamp((altB - altA) / dist, -0.35, 0.35)
    out[i]!.grade = grade
    out[i]!.gapSpeed = speed * gapFactor(grade)
  }

  return out
}

/**
 * 整次训练的坡度摘要。
 * - samples：逐点海拔覆盖 ≥30% 的采样时长
 * - average：只有总爬升与距离
 * - null：两者都没有
 */
export function gapSummary(w: Workout): GapSummary | null {
  const hasAltitude = w.elevationGainM !== null || (w.samples?.some((s) => s.altitude !== null) ?? false)
  if (!hasAltitude) return null

  const gain = w.elevationGainM ?? (w.samples ? computeElevationGain(w.samples) : null)

  if (w.samples && w.samples.length >= 2) {
    const series = buildGapSamples(w.samples)
    let speedWeighted = 0
    let speedTime = 0
    let gradeWeighted = 0
    let gradeTime = 0
    let totalTime = 0

    for (let i = 1; i < series.length; i++) {
      const dt = w.samples[i]!.t - w.samples[i - 1]!.t
      if (!Number.isFinite(dt) || dt <= 0) continue
      totalTime += dt
      const s = series[i]!
      if (s.gapSpeed !== null) {
        speedWeighted += s.gapSpeed * dt
        speedTime += dt
      }
      if (s.grade !== null) {
        gradeWeighted += s.grade * dt
        gradeTime += dt
      }
    }

    if (speedTime > 0 && totalTime > 0 && gradeTime / totalTime >= MIN_SAMPLE_COVERAGE) {
      const gapSpeed = speedWeighted / speedTime
      return {
        method: 'samples',
        avgGradePct: gradeTime > 0 ? Math.round((gradeWeighted / gradeTime) * 1000) / 10 : null,
        gapSpeed: Math.round(gapSpeed * 1000) / 1000,
        gapPace: Math.round((1000 / gapSpeed) * 10) / 10,
        elevationGainM: gain,
      }
    }
  }

  if (gain !== null && w.distanceKm !== null && w.distanceKm > 0.2 && w.durationMin > 0) {
    const speed = (w.distanceKm * 1000) / (w.durationMin * 60)
    const grade = clamp(gain / (w.distanceKm * 1000), -0.35, 0.35)
    const gapSpeed = speed * gapFactor(grade)
    return {
      method: 'average',
      avgGradePct: Math.round(grade * 1000) / 10,
      gapSpeed: Math.round(gapSpeed * 1000) / 1000,
      gapPace: Math.round((1000 / gapSpeed) * 10) / 10,
      elevationGainM: gain,
    }
  }

  return null
}
