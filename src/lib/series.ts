/**
 * 派生指标总装：`buildAnalysis(workouts, athlete, model)` 一次算出界面需要的全部结果。
 * 界面只读结果，不在组件里重复计算 —— 保证所有页面看到的是同一组数字。
 */
import type {
  Athlete,
  DailyPoint,
  Decision,
  LoadModel,
  WeekPoint,
  WeeklySummary,
  Workout,
  WorkoutAnalysis,
  ZoneMinutes,
  ZoneTriple,
} from './types'
import { acwrSeries, deltaPct, acwrLevel, MIN_DAYS_FOR_ACWR } from './acwr'
import { addZones, emptyZones, polarizationIndex, toTriple, zoneTotal5 } from './zones'
import { analyzeAll, loadForModel } from './load'
import { decoupling, type DecouplingResult } from './decoupling'
import { predict, type Prediction } from './predict'
import { decide } from './decide'
import { clamp, mean, sd } from './math'
import { addDays, daysBetween, rangeDays, startOfWeek, todayKey, weekRange } from './date'

export const QUALITY_TYPES = new Set(['tempo', 'interval', 'race'])

export interface Analysis {
  model: LoadModel
  athlete: Athlete
  asOf: string
  /** 按期日倒序 */
  workouts: Workout[]
  analyses: WorkoutAnalysis[]
  byId: Record<string, WorkoutAnalysis>
  days: DailyPoint[]
  dayByDate: Record<string, DailyPoint>
  weeks: WeekPoint[]
  current: WeeklySummary
  last7: DailyPoint[]
  zone7: ZoneMinutes
  triple7: ZoneTriple
  pi7: number | null
  monotony: number | null
  strain: number | null
  monotonyUndefined: boolean
  decouplings: DecouplingResult[]
  latestDecoupling: DecouplingResult | null
  prediction: Prediction | null
  decision: Decision
  coverage: {
    /** 从第一条记录到 asOf 的日历跨度 */
    historyDays: number
    /** 真正有训练记录的天数；日历跨度很大但只有 1 天记录时，不能用它当基线 */
    observedDays: number
    /** 近 7 天实际负荷；为 0 时不推断「该加量」 */
    recent7Load: number
    /** 配速 + RPE 估算负荷占比（展示用） */
    estimatedShare: number
    /** 仅配速估算占比（决策门槛用：这部分最弱） */
    paceShare: number
    /** 仅 RPE 估算占比 */
    rpeShare: number
    /** 近 7 天负荷中心率记录贡献的占比；用于判断强度分布是否为估算 */
    zoneHrShare: number
    /** 近 7 天负荷中 RPE 记录贡献的占比；用于区分「RPE 估算」与「配速兜底」 */
    rpeZoneShare: number
    hrWorkoutShare: number
    loadWorkouts: number
  }
  modelWeeks: Record<LoadModel, number[]>
  totals: { load: number; minutes: number; distanceKm: number; count: number }
  hasData: boolean
  hasHrData: boolean
}

const EMPTY_TOTALS = { load: 0, minutes: 0, distanceKm: 0, count: 0 }

function sortWorkouts(ws: Workout[]): Workout[] {
  return [...ws].sort((a, b) =>
    a.date === b.date ? (a.startAt ?? '').localeCompare(b.startAt ?? '') : a.date.localeCompare(b.date),
  )
}

export function buildAnalysis(
  workoutsInput: Workout[],
  athlete: Athlete,
  model: LoadModel,
  asOf: string = todayKey(),
): Analysis {
  const sortedAsc = sortWorkouts(workoutsInput)
  const { analyses } = analyzeAll(sortedAsc, athlete, model)
  const byId: Record<string, WorkoutAnalysis> = {}
  for (const a of analyses) byId[a.workout.id] = a

  const sortedDesc = [...sortedAsc].reverse()

  if (sortedAsc.length === 0) {
    return emptyAnalysis(athlete, model, asOf)
  }

  const firstDay = sortedAsc[0]!.date
  const lastDay = sortedAsc[sortedAsc.length - 1]!.date
  const endDay = lastDay > asOf ? lastDay : asOf
  // 上限两年，避免异常日期把日序列拉爆
  const startDay = Math.max(daysBetween(firstDay, endDay), 0) > 730 ? addDays(endDay, -730) : firstDay

  // 日聚合
  const dayMap = new Map<string, DailyPoint>()
  for (const day of rangeDays(startDay, endDay)) {
    dayMap.set(day, {
      date: day,
      load: 0,
      minutes: 0,
      distanceKm: 0,
      count: 0,
      estimatedShare: 0,
      z0: 0,
      z1: 0,
      z2: 0,
      z3: 0,
      z4: 0,
      z5: 0,
      acute: 0,
      chronic: 0,
      acwrEwma: null,
      acwrRolling: null,
      band: null,
    })
  }

  for (const a of analyses) {
    const day = dayMap.get(a.workout.date)
    if (!day) continue
    const load = a.load ?? 0
    day.load += load
    day.minutes += a.workout.durationMin
    day.distanceKm += a.workout.distanceKm ?? 0
    day.count += 1
    day.estimatedShare += a.loadBasis !== 'hr' && load > 0 ? load : 0
    if (a.zones) {
      day.z0 += a.zones.z0
      day.z1 += a.zones.z1
      day.z2 += a.zones.z2
      day.z3 += a.zones.z3
      day.z4 += a.zones.z4
      day.z5 += a.zones.z5
    }
  }

  const dayList = rangeDays(startDay, endDay).map((d) => dayMap.get(d)!)
  const loads = dayList.map((d) => Math.round(d.load * 10) / 10)
  const series = acwrSeries(loads)

  dayList.forEach((d, i) => {
    d.acute = Math.round(series.acute[i]! * 10) / 10
    d.chronic = Math.round(series.chronic[i]! * 10) / 10
    d.acwrEwma = series.ewma[i] ?? null
    d.acwrRolling = series.rolling[i] ?? null
    d.band = series.band[i] ?? null
    d.estimatedShare = d.load > 0.01 ? clamp(d.estimatedShare / d.load, 0, 1) : 0
    d.load = Math.round(d.load * 10) / 10
    d.minutes = Math.round(d.minutes * 10) / 10
    d.distanceKm = Math.round(d.distanceKm * 100) / 100
  })

  const dayByDate: Record<string, DailyPoint> = {}
  for (const d of dayList) dayByDate[d.date] = d

  // 周聚合（全部周，图表取最后 12 周）
  const weeks: WeekPoint[] = []
  let cursor = startOfWeek(startDay)
  const lastWeekStart = startOfWeek(endDay)
  while (cursor <= lastWeekStart) {
    const { end } = weekRange(cursor)
    let load = 0
    let minutes = 0
    let distanceKm = 0
    let count = 0
    for (let i = 0; i < 7; i++) {
      const d = dayMap.get(addDays(cursor, i))
      if (!d) continue
      load += d.load
      minutes += d.minutes
      distanceKm += d.distanceKm
      count += d.count
    }
    const endInRange = end <= endDay ? end : endDay
    const acwr = dayMap.get(endInRange)?.acwrEwma ?? null
    weeks.push({
      start: cursor,
      end,
      load: Math.round(load * 10) / 10,
      minutes: Math.round(minutes),
      distanceKm: Math.round(distanceKm * 100) / 100,
      count,
      acwr,
      level: acwrLevel(acwr),
      isCurrent: cursor === lastWeekStart,
    })
    cursor = addDays(cursor, 7)
  }

  // 本周（周一至今天）与上周同期
  const curStart = lastWeekStart
  const weekDays = rangeDays(curStart, endDay)
  const curLoad = weekDays.reduce((sum, d) => sum + (dayMap.get(d)?.load ?? 0), 0)
  const curMinutes = weekDays.reduce((sum, d) => sum + (dayMap.get(d)?.minutes ?? 0), 0)
  const curDistance = weekDays.reduce((sum, d) => sum + (dayMap.get(d)?.distanceKm ?? 0), 0)
  const curCount = weekDays.reduce((sum, d) => sum + (dayMap.get(d)?.count ?? 0), 0)
  const prevDays = weekDays.map((d) => addDays(d, -7))
  const prevLoad = prevDays.reduce((sum, d) => sum + (dayMap.get(d)?.load ?? 0), 0)

  const last7 = dayList.slice(-7)
  const last7Loads = last7.map((d) => d.load)
  let monotony: number | null = null
  let monotonyUndefined = false
  if (last7.length === 7 && last7Loads.reduce((a, b) => a + b, 0) > 0.01) {
    const s = sd(last7Loads)
    if (s === null || s < 1e-9) monotonyUndefined = true
    else monotony = Math.round((mean(last7Loads) / s) * 100) / 100
  }
  const strain = monotony !== null ? Math.round(mean(last7Loads) * 7 * monotony) : null

  let zone7 = emptyZones()
  for (const d of last7) {
    zone7 = addZones(zone7, { z0: d.z0, z1: d.z1, z2: d.z2, z3: d.z3, z4: d.z4, z5: d.z5 })
  }
  const triple7 = toTriple(zone7)
  const pi7 = polarizationIndex(triple7)

  // 决策用「近 7 天」质量课；周卡片用「本周」质量课，两个口径分开，避免同屏数字打架
  const qualityCount = analyses.filter(
    (a) => QUALITY_TYPES.has(a.workout.type) && daysBetween(a.workout.date, endDay) <= 6,
  ).length
  const weekQualityCount = analyses.filter(
    (a) => QUALITY_TYPES.has(a.workout.type) && a.workout.date >= curStart && a.workout.date <= endDay,
  ).length

  const decouplings = analyses
    .map((a) => decoupling(a.workout))
    .filter((x): x is DecouplingResult => x !== null)
    .sort((a, b) => b.date.localeCompare(a.date))

  // 决策优先参考最近一次长距离（结构最接近「耐力是否够用」这个问题）
  const latestLong = decouplings.find(
    (d) => analyses.find((a) => a.workout.id === d.workoutId)?.workout.type === 'long',
  )

  // 估算负荷占比：近 28 天
  const last28 = dayList.slice(-28)
  const load28 = last28.reduce((s, d) => s + d.load, 0)
  let pace28 = 0
  let rpe28 = 0
  for (const a of analyses) {
    if (a.load === null || a.load <= 0) continue
    const diff = daysBetween(a.workout.date, endDay)
    if (diff < 0 || diff > 27) continue
    if (a.loadBasis === 'pace') pace28 += a.load
    else if (a.loadBasis === 'rpe') rpe28 += a.load
  }
  const paceShare = load28 > 0.01 ? pace28 / load28 : 0
  const rpeShare = load28 > 0.01 ? rpe28 / load28 : 0
  const estimatedShare = paceShare + rpeShare

  let hr7Load = 0
  let rpe7Load = 0
  for (const a of analyses) {
    if (a.load === null || a.load <= 0) continue
    const diff = daysBetween(a.workout.date, endDay)
    if (diff < 0 || diff > 6) continue
    if (a.loadBasis === 'hr') hr7Load += a.load
    else if (a.loadBasis === 'rpe') rpe7Load += a.load
  }
  const load7 = last7.reduce((s, d) => s + d.load, 0)
  const zoneHrShare = load7 > 0.01 ? hr7Load / load7 : 0
  const rpeZoneShare = load7 > 0.01 ? rpe7Load / load7 : 0

  const historyDays = dayList.length
  const observedDays = dayList.filter((d) => d.count > 0).length
  const recent7Load = last7.reduce((s, d) => s + d.load, 0)
  const currentAcwr = dayList[dayList.length - 1]?.acwrEwma ?? null

  const decision = decide({
    acwr: currentAcwr,
    historyDays,
    observedDays,
    recent7Load,
    monotony,
    decouplingPct: (latestLong ?? decouplings[0])?.decouplingPct ?? null,
    decouplingIsLong: latestLong !== null,
    triple: triple7,
    qualityCount,
    estimatedShare,
    paceShare,
    hasData: true,
    hasHrData: analyses.some((a) => a.workout.hasHr),
  })

  // 三模型周负荷（用于负荷页对比）
  const modelWeeks: Record<LoadModel, number[]> = { banister: [], edwards: [], lucia: [] }
  const weekIndex = new Map(weeks.map((w, i) => [w.start, i]))
  for (const key of ['banister', 'edwards', 'lucia'] as LoadModel[]) {
    const totals = new Array<number>(weeks.length).fill(0)
    for (const a of analyses) {
      const ws = startOfWeek(a.workout.date)
      const idx = weekIndex.get(ws)
      if (idx === undefined) continue
      totals[idx] += loadForModel(a, key, athlete) ?? 0
    }
    modelWeeks[key] = totals.map((v) => Math.round(v * 10) / 10)
  }

  const totals = sortedAsc.reduce(
    (acc, w, i) => {
      acc.load += analyses[i]?.load ?? 0
      acc.minutes += w.durationMin
      acc.distanceKm += w.distanceKm ?? 0
      acc.count += 1
      return acc
    },
    { ...EMPTY_TOTALS },
  )

  return {
    model,
    athlete,
    asOf: endDay,
    workouts: sortedDesc,
    analyses: [...analyses].reverse(),
    byId,
    days: dayList,
    dayByDate,
    weeks,
    current: {
      start: curStart,
      end: endDay,
      load: Math.round(curLoad * 10) / 10,
      minutes: Math.round(curMinutes),
      distanceKm: Math.round(curDistance * 100) / 100,
      count: curCount,
      qualityCount: weekQualityCount,
      monotony,
      strain,
      loadDeltaPct: deltaPct(curLoad, prevLoad),
    },
    last7,
    zone7,
    triple7,
    pi7,
    monotony,
    strain,
    monotonyUndefined,
    decouplings,
    latestDecoupling: latestLong ?? decouplings[0] ?? null,
    prediction: predict(sortedAsc),
    decision,
    coverage: {
      historyDays,
      observedDays,
      recent7Load,
      estimatedShare,
      paceShare,
      rpeShare,
      zoneHrShare,
      rpeZoneShare,
      hrWorkoutShare:
        sortedAsc.length > 0 ? analyses.filter((a) => a.workout.hasHr).length / sortedAsc.length : 0,
      loadWorkouts: analyses.filter((a) => a.load !== null).length,
    },
    modelWeeks,
    totals: {
      load: Math.round(totals.load * 10) / 10,
      minutes: Math.round(totals.minutes),
      distanceKm: Math.round(totals.distanceKm * 100) / 100,
      count: totals.count,
    },
    hasData: true,
    hasHrData: analyses.some((a) => a.workout.hasHr),
  }
}

function emptyAnalysis(athlete: Athlete, model: LoadModel, asOf: string): Analysis {
  const zeroZones = emptyZones()
  return {
    model,
    athlete,
    asOf,
    workouts: [],
    analyses: [],
    byId: {},
    days: [],
    dayByDate: {},
    weeks: [],
    current: {
      start: startOfWeek(asOf),
      end: asOf,
      ...EMPTY_TOTALS,
      qualityCount: 0,
      monotony: null,
      strain: null,
      loadDeltaPct: null,
    },
    last7: [],
    zone7: zeroZones,
    triple7: toTriple(zeroZones),
    pi7: null,
    monotony: null,
    strain: null,
    monotonyUndefined: false,
    decouplings: [],
    latestDecoupling: null,
    prediction: null,
    decision: decide({
      acwr: null,
      historyDays: 0,
      observedDays: 0,
      recent7Load: 0,
      monotony: null,
      decouplingPct: null,
      decouplingIsLong: false,
      triple: null,
      qualityCount: 0,
      estimatedShare: 0,
      hasData: false,
      hasHrData: false,
    }),
    coverage: {
      historyDays: 0,
      observedDays: 0,
      recent7Load: 0,
      estimatedShare: 0,
      paceShare: 0,
      rpeShare: 0,
      zoneHrShare: 0,
      rpeZoneShare: 0,
      hrWorkoutShare: 0,
      loadWorkouts: 0,
    },
    modelWeeks: { banister: [], edwards: [], lucia: [] },
    totals: { ...EMPTY_TOTALS },
    hasData: false,
    hasHrData: false,
  }
}

/** 供负荷页：近 12 周 */
export function lastWeeks(a: Analysis, n = 12): WeekPoint[] {
  return a.weeks.slice(-n)
}

/** 近 N 天（不足则全部） */
export function lastDays(a: Analysis, n: number): DailyPoint[] {
  return a.days.slice(-n)
}

/** 训练总时长里的区间占比（分钟） */
export function zoneShare(z: ZoneMinutes): {
  z0: number
  z1: number
  z2: number
  z3: number
  z4: number
  z5: number
} {
  const total = z.z0 + zoneTotal5(z)
  if (total <= 0.01) return { z0: 0, z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 }
  return {
    z0: (z.z0 / total) * 100,
    z1: (z.z1 / total) * 100,
    z2: (z.z2 / total) * 100,
    z3: (z.z3 / total) * 100,
    z4: (z.z4 / total) * 100,
    z5: (z.z5 / total) * 100,
  }
}

export { MIN_DAYS_FOR_ACWR }
