/**
 * 把三种来源的解析结果统一成 Workout（字段定义见 types.ts）
 * 导入前必经 finalizeDraft：清洗采样、补算汇总值、跑一遍 validate。
 */
import type { Athlete, Workout, WorkoutSample, WorkoutSource, WorkoutType } from '../types'
import { dayKey, isDayKey } from '../date'
import { hasBlockingIssue, validateWorkout, LIMITS, type Issue } from '../validate'
import { computeElevationGain } from '../gap'

export interface WorkoutDraft {
  date: string
  startAt: string | null
  type: WorkoutType
  durationMin: number
  distanceKm: number | null
  avgHr: number | null
  maxHr: number | null
  samples: WorkoutSample[] | null
  source: WorkoutSource
  title: string | null
  note: string | null
  warnings: string[]
  /** CR10 主观用力 1–10，可空 */
  rpe: number | null
  /** 总爬升（米），可空；有采样海拔时由 finalizeDraft 计算 */
  elevationGainM: number | null
}

const TYPES: WorkoutType[] = ['easy', 'long', 'tempo', 'interval', 'race', 'other']

export function mapType(raw: string | null | undefined, distanceKm: number | null = null): WorkoutType {
  const s = (raw ?? '').trim().toLowerCase()
  if (!s) return distanceKm !== null && distanceKm >= 16 ? 'long' : 'easy'
  if (/(interval|间歇|repeat|track|vo2)/.test(s)) return 'interval'
  if (/(race|比赛|赛事|竞速|marathon race)/.test(s)) return 'race'
  if (/(tempo|threshold|节奏|乳酸|巡航)/.test(s)) return 'tempo'
  if (/(long|lsd|长距离|耐力跑)/.test(s)) return 'long'
  if (/(easy|jog|recovery|轻松|恢复跑|慢跑)/.test(s)) return 'easy'
  if (/(run|running|跑步|训练|workout|other|其他)/.test(s)) {
    return distanceKm !== null && distanceKm >= 16 ? 'long' : 'easy'
  }
  return 'other'
}

export function isWorkoutType(v: string): v is WorkoutType {
  return (TYPES as string[]).includes(v)
}

let idCounter = 0

export function uid(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  idCounter += 1
  return `w_${Date.now().toString(36)}_${idCounter}`
}

/** 清洗采样：排序、去重、丢弃越界值，时间归零到起跑 */
export function sanitizeSamples(raw: WorkoutSample[] | null, warnings: string[]): WorkoutSample[] | null {
  if (!raw || raw.length === 0) return null
  const clean = raw
    .filter((s) => Number.isFinite(s.t) && s.t >= 0)
    .map((s) => ({
      t: s.t,
      hr: s.hr !== null && Number.isFinite(s.hr) && s.hr >= 20 && s.hr <= 250 ? Math.round(s.hr) : null,
      speed:
        s.speed !== null && Number.isFinite(s.speed) && s.speed >= 0 && s.speed <= 12.5
          ? Math.round(s.speed * 1000) / 1000
          : null,
      cadence:
        s.cadence !== null && Number.isFinite(s.cadence) && s.cadence >= 0 && s.cadence <= 260
          ? Math.round(s.cadence)
          : null,
      altitude:
        s.altitude !== null &&
        Number.isFinite(s.altitude) &&
        s.altitude >= LIMITS.altitude[0] &&
        s.altitude <= LIMITS.altitude[1]
          ? Math.round(s.altitude * 10) / 10
          : null,
    }))
    .sort((a, b) => a.t - b.t)

  const dedup: WorkoutSample[] = []
  for (const s of clean) {
    if (dedup.length > 0 && Math.abs(s.t - dedup[dedup.length - 1]!.t) < 0.5) {
      const prev = dedup[dedup.length - 1]!
      dedup[dedup.length - 1] = {
        t: prev.t,
        hr: prev.hr ?? s.hr,
        speed: prev.speed ?? s.speed,
        cadence: prev.cadence ?? s.cadence,
        altitude: prev.altitude ?? s.altitude,
      }
      continue
    }
    dedup.push(s)
  }
  if (dedup.length < 2) return null
  const offset = dedup[0]!.t
  const normalized = dedup.map((s) => ({ ...s, t: Math.round((s.t - offset) * 10) / 10 }))
  const hrCount = normalized.filter((s) => s.hr !== null).length
  if (hrCount === 0) warnings.push('采样中没有心率字段')
  return normalized
}

function weightedHr(samples: WorkoutSample[]): { avg: number | null; max: number | null } {
  let sum = 0
  let weight = 0
  let max: number | null = null
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!
    if (s.hr === null) continue
    if (max === null || s.hr > max) max = s.hr
    const next = samples[i + 1]
    const dt = next ? Math.min(Math.max(next.t - s.t, 1), 30) : 15
    sum += s.hr * dt
    weight += dt
  }
  return { avg: weight > 0 ? Math.round(sum / weight) : null, max }
}

export function finalizeDraft(
  draft: WorkoutDraft,
  athlete: Athlete,
  id: string = uid(),
): { workout: Workout | null; issues: Issue[] } {
  const warnings = [...draft.warnings]
  const samples = sanitizeSamples(draft.samples, warnings)
  const fromSamples = samples ? weightedHr(samples) : { avg: null, max: null }

  const avgHr = draft.avgHr ?? fromSamples.avg
  const maxHr = draft.maxHr ?? fromSamples.max
  const durationMin =
    draft.durationMin > 0 ? draft.durationMin : samples ? samples[samples.length - 1]!.t / 60 : 0

  const distanceKm =
    draft.distanceKm !== null && Number.isFinite(draft.distanceKm) && draft.distanceKm > 0
      ? Math.round(draft.distanceKm * 100) / 100
      : null

  const date = draft.date
  const elevationGainM =
    draft.elevationGainM !== null
      ? Math.round(draft.elevationGainM * 10) / 10
      : samples
        ? computeElevationGain(samples)
        : null
  const workout: Workout = {
    id,
    date,
    startAt: draft.startAt,
    type: draft.type,
    durationMin: Math.round(durationMin * 100) / 100,
    distanceKm,
    avgHr: avgHr !== null ? Math.round(avgHr) : null,
    maxHr: maxHr !== null ? Math.round(maxHr) : null,
    samples,
    source: draft.source,
    hasHr: avgHr !== null,
    loadBasis:
      avgHr !== null
        ? 'hr'
        : draft.rpe !== null
          ? 'rpe'
          : distanceKm !== null && durationMin > 0
            ? 'pace'
            : 'none',
    rpe: draft.rpe,
    elevationGainM,
    title: draft.title,
    note: warnings.length > 0 ? warnings.join('；') : draft.note,
    importedAt: new Date().toISOString(),
  }

  if (!isDayKey(date)) {
    return { workout: null, issues: [{ field: 'date', level: 'error', message: `无法识别日期「${date}」` }] }
  }

  const issues = validateWorkout(workout, athlete)
  if (hasBlockingIssue(issues)) return { workout: null, issues }
  return { workout, issues }
}

/** 从 ISO 时间戳取本地日历日；无时区偏移的字符串按本地解析 */
export function isoToDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return dayKey(d)
}
