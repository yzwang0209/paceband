/**
 * 负荷计算：三种 TRIMP 模型 + 无心率时的强度估算
 *
 * 口径（与 docs/models.md 一致）：
 * 1. Banister：TRIMP = 时长(min) × ΔHR × k × e^(c·ΔHR)，ΔHR 为储备心率百分比。
 *    男 k=0.64 c=1.92；女 k=0.86 c=1.67。
 * 2. Edwards：Σ(第 i 区分钟 × i)，i=1..5；Z0 不计权。
 * 3. Lucia：低区×1 + 中区×2 + 高区×3（三区聚合见 zones.ts）。
 *
 * 三者量纲不同。界面只比「相对变化」与「同一模型内的周环比」，不跨模型比绝对值。
 *
 * 无心率时的优先级：
 *   RPE（主观用力，含坡度/体重/天气）> 个人「GAP 速度 → %HRR」回归 > 按类型兜底。
 *   前两者标 medium / low 置信，按类型兜底标 low；估算占比过高时决策层不再给加量/减量。
 *
 * 心率缺口处理：采样未覆盖的分钟按该次训练的加权平均强度补入对应区间，
 * 保证三个模型使用同一「总时长」口径；反之若采样跨度超过记录时长（含暂停），
 * 按比例压缩到记录时长。
 */

import type {
  Athlete,
  EstimateBasis,
  LoadBasis,
  LoadConfidence,
  LoadModel,
  Workout,
  WorkoutAnalysis,
  ZoneMinutes,
  ZoneTriple,
} from './types'
import { clamp, linreg } from './math'
import {
  addZoneMinutes,
  hrPct,
  toTriple,
  TYPE_INTENSITY,
  zoneMinutesConstant,
  zoneMinutesFromSamples,
  zoneOfPct,
} from './zones'
import { gapSummary } from './gap'
import { estimateKcal } from './energy'
import { buildRpeModel, estimatePctFromRpe, type RpeModel } from './rpe'

export interface PaceModel {
  a: number
  b: number
  r2: number
  n: number
}

export interface LoadContext {
  athlete: Athlete
  /** 由本运动员已有心率记录拟合的「GAP 速度 → %HRR」线性模型 */
  paceModel: PaceModel | null
  /** 由同时有 RPE 与心率的记录拟合的 RPE → %HRR 模型 */
  rpeModel: RpeModel | null
  /** 阈值配速（秒/公里）；没有个人回归时的第二锚点 */
  thresholdPaceSecPerKm: number | null
}

/**
 * 用历史数据拟合 GAP 配速→强度：只用心率完整、距离有效的训练。
 * 样本 < 6、斜率不为正或 R² < 0.2 时不采用（数据太乱），改用按类型的保守估计。
 */
export function buildLoadContext(workouts: Workout[], athlete: Athlete): LoadContext {
  const xs: number[] = []
  const ys: number[] = []
  for (const w of workouts) {
    if (!w.hasHr || w.avgHr === null) continue
    if (w.distanceKm === null || w.distanceKm < 0.5) continue
    if (w.durationMin < 8) continue
    const rawSpeed = (w.distanceKm * 1000) / (w.durationMin * 60)
    const speed = gapSummary(w)?.gapSpeed ?? rawSpeed
    if (speed < 1.2 || speed > 8) continue
    xs.push(speed)
    ys.push(clamp(hrPct(w.avgHr, athlete), 0.3, 1.15))
  }
  const fit = xs.length >= 6 ? linreg(xs, ys) : null
  const paceModel =
    fit && fit.b > 0.02 && fit.r2 >= 0.2 ? { a: fit.a, b: fit.b, r2: fit.r2, n: xs.length } : null
  return {
    athlete,
    paceModel,
    rpeModel: buildRpeModel(workouts, athlete),
    thresholdPaceSecPerKm: athlete.thresholdPaceSecPerKm,
  }
}

export function estimateIntensity(
  w: Workout,
  ctx: LoadContext,
): { pct: number; basis: Extract<EstimateBasis, 'pace-observed' | 'pace-threshold' | 'pace-type'> } {
  const fallback = TYPE_INTENSITY[w.type] ?? 0.65
  if (ctx.paceModel && w.distanceKm !== null && w.distanceKm > 0.3 && w.durationMin > 0) {
    const rawSpeed = (w.distanceKm * 1000) / (w.durationMin * 60)
    const speed = gapSummary(w)?.gapSpeed ?? rawSpeed
    const pct = ctx.paceModel.a + ctx.paceModel.b * speed
    return { pct: clamp(pct, 0.45, 1.05), basis: 'pace-observed' }
  }
  if (
    typeof ctx.thresholdPaceSecPerKm === 'number' &&
    Number.isFinite(ctx.thresholdPaceSecPerKm) &&
    ctx.thresholdPaceSecPerKm > 0 &&
    w.distanceKm !== null &&
    w.distanceKm > 0.3 &&
    w.durationMin > 0
  ) {
    const rawSpeed = (w.distanceKm * 1000) / (w.durationMin * 60)
    const speed = gapSummary(w)?.gapSpeed ?? rawSpeed
    const thresholdSpeed = 1000 / ctx.thresholdPaceSecPerKm
    // 阈值配速约对应 85% HRR；强度随速度线性变化，截断在 45%–105%
    return { pct: clamp(0.85 * (speed / thresholdSpeed), 0.45, 1.05), basis: 'pace-threshold' }
  }
  return { pct: fallback, basis: 'pace-type' }
}

function scaleZones(z: ZoneMinutes, factor: number): void {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return
  z.z0 *= factor
  z.z1 *= factor
  z.z2 *= factor
  z.z3 *= factor
  z.z4 *= factor
  z.z5 *= factor
}

/** Banister TRIMP，pct 为储备心率百分比（0..1.2） */
export function trimpBanister(durationMin: number, pct: number, sex: 'M' | 'F'): number {
  const d = clamp(pct, 0, 1.2)
  const k = sex === 'M' ? 0.64 : 0.86
  const c = sex === 'M' ? 1.92 : 1.67
  return durationMin * d * k * Math.exp(c * d)
}

export function loadFromZones(
  durationMin: number,
  avgPct: number,
  zones: ZoneMinutes,
  model: LoadModel,
  sex: 'M' | 'F',
): number {
  if (model === 'edwards') {
    return zones.z1 * 1 + zones.z2 * 2 + zones.z3 * 3 + zones.z4 * 4 + zones.z5 * 5
  }
  if (model === 'lucia') {
    return (zones.z1 + zones.z2) * 1 + (zones.z3 + zones.z4) * 2 + zones.z5 * 3
  }
  return trimpBanister(durationMin, avgPct, sex)
}

/** 单个训练的完整分析：负荷 + 区间时间 + 加权强度 + 坡度 + 能量 */
export function analyzeWorkout(w: Workout, ctx: LoadContext, model: LoadModel): WorkoutAnalysis {
  const { athlete } = ctx
  const gap = gapSummary(w)
  const kcal = estimateKcal(w, athlete)?.kcal ?? null

  const empty = (basis: LoadBasis): WorkoutAnalysis => ({
    workout: w,
    load: null,
    loadBasis: basis,
    loadConfidence: 'none',
    zones: null,
    triple: null,
    avgPct: null,
    estimatedIntensity: null,
    estimateBasis: null,
    gap,
    kcal,
  })

  let zones: ZoneMinutes | null = null
  let avgPct: number | null = null
  let basis: LoadBasis = 'hr'
  let confidence: LoadConfidence = 'medium'
  let estimatedIntensity: number | null = null
  let estimateBasis: EstimateBasis | null = null
  let coveredMin: number | null = null

  if (w.hasHr) {
    if (w.samples && w.samples.length >= 2) {
      const res = zoneMinutesFromSamples(w, athlete)
      if (res.coveredMin >= 0.5 && res.avgPct !== null) {
        zones = res.zones
        avgPct = res.avgPct
        coveredMin = res.coveredMin
        confidence = res.coveredMin >= w.durationMin * 0.7 ? 'high' : 'medium'
      }
    }
    if (zones === null && w.avgHr !== null) {
      avgPct = clamp(hrPct(w.avgHr, athlete), 0, 1.2)
      zones = zoneMinutesConstant(w.durationMin, avgPct)
      coveredMin = w.durationMin
      confidence = 'medium'
    }
    if (zones === null || avgPct === null) return empty('none')

    const covered = zones.z0 + zones.z1 + zones.z2 + zones.z3 + zones.z4 + zones.z5
    const gapMin = w.durationMin - covered
    if (gapMin > 0.5) {
      addZoneMinutes(zones, zoneOfPct(avgPct), gapMin)
    } else if (gapMin < -0.5 && covered > 0) {
      scaleZones(zones, w.durationMin / covered)
    }
  } else if (w.rpe !== null) {
    const est = estimatePctFromRpe(w.rpe, ctx.rpeModel)
    avgPct = est.pct
    zones = zoneMinutesConstant(w.durationMin, est.pct)
    basis = 'rpe'
    estimatedIntensity = est.pct
    estimateBasis = est.basis
    coveredMin = w.durationMin
    confidence = est.basis === 'rpe-personal' ? 'medium' : 'low'
  } else if (w.distanceKm !== null && w.distanceKm > 0.3 && w.durationMin > 0) {
    const est = estimateIntensity(w, ctx)
    avgPct = est.pct
    zones = zoneMinutesConstant(w.durationMin, est.pct)
    basis = 'pace'
    estimatedIntensity = est.pct
    estimateBasis = est.basis
    coveredMin = w.durationMin
    confidence = est.basis === 'pace-type' ? 'low' : 'medium'
  } else {
    return empty('none')
  }

  if (coveredMin !== null && coveredMin < 5 && basis === 'hr') {
    // 心率覆盖不足 5 分钟，无法代表整堂课；退回到平均心率口径
    if (w.avgHr === null) return empty('none')
    avgPct = clamp(hrPct(w.avgHr, athlete), 0, 1.2)
    zones = zoneMinutesConstant(w.durationMin, avgPct)
    confidence = 'medium'
  }

  const triple: ZoneTriple = toTriple(zones)
  const load = loadFromZones(w.durationMin, avgPct, zones, model, athlete.sex)

  return {
    workout: w,
    load: Number.isFinite(load) ? Math.round(load * 10) / 10 : null,
    loadBasis: basis,
    loadConfidence: confidence,
    zones,
    triple,
    avgPct,
    estimatedIntensity,
    estimateBasis,
    gap,
    kcal,
  }
}

export function analyzeAll(
  workouts: Workout[],
  athlete: Athlete,
  model: LoadModel,
): { analyses: WorkoutAnalysis[]; context: LoadContext } {
  const context = buildLoadContext(workouts, athlete)
  const analyses = workouts.map((w) => analyzeWorkout(w, context, model))
  return { analyses, context }
}

/** 复用已算好的区间时间，换算到另一个模型（用于三模型对比，不重复解析采样） */
export function loadForModel(a: WorkoutAnalysis, model: LoadModel, athlete: Athlete): number | null {
  if (a.zones === null || a.avgPct === null) return null
  const load = loadFromZones(a.workout.durationMin, a.avgPct, a.zones, model, athlete.sex)
  return Number.isFinite(load) ? Math.round(load * 10) / 10 : null
}
