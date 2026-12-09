/**
 * FIT 解析（Web Worker 内执行）
 *
 * 字段来源与优先级（docs/data-format.md）：
 * - 时长：session.total_timer_time（秒）> total_elapsed_time > 采样时间跨度
 * - 距离：session.total_distance（米）> 最后一个 record 的 distance > 速度积分（此处不做，交给分段）
 * - 心率：session.avg_heart_rate / max_heart_rate > 采样时间加权均值
 * - 只取 timestamp / heart_rate / speed / cadence，坐标一律丢弃
 */
import FitParser from 'fit-file-parser'
import type { ParsedFit } from 'fit-file-parser'
import type { WorkoutDraft } from './normalize'
import { mapType } from './normalize'
import { dayKey } from '../date'
import type { WorkoutSample } from '../types'

export interface FitParseResult {
  drafts: WorkoutDraft[]
  errors: string[]
}

/** fit-file-parser 只导出 ParsedFit，这里按用到的字段声明最小结构 */
interface RecordLike {
  timestamp?: Date
  heart_rate?: number
  cadence?: number
  distance?: number
  speed?: number
  enhanced_speed?: number
  altitude?: number
  enhanced_altitude?: number
}

interface SessionLike {
  start_time?: Date
  sport?: string | number
  total_elapsed_time?: number
  total_timer_time?: number
  total_distance?: number
  total_ascent?: number
  avg_heart_rate?: number
  max_heart_rate?: number
}

function sportName(session: SessionLike | undefined): string {
  const s = session?.sport
  if (typeof s === 'string') return s
  if (s === 1) return 'running'
  if (s === 2) return 'cycling'
  if (s === 5) return 'swimming'
  return ''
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

export async function parseFit(buffer: ArrayBuffer): Promise<FitParseResult> {
  const parser = new FitParser({
    force: true,
    mode: 'list',
    speedUnit: 'm/s',
    lengthUnit: 'm',
    elapsedRecordField: true,
  })

  let data: ParsedFit
  try {
    data = await parser.parseAsync(buffer)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { drafts: [], errors: [`FIT 解析失败：${msg}`] }
  }

  const sessions = (data.sessions ?? []) as SessionLike[]
  const session = sessions[0]
  const records = (data.records ?? []) as RecordLike[]
  const warnings: string[] = []

  if (sessions.length > 1) warnings.push('文件包含多次运动会话，只导入第一段')

  // 采样
  let samples: WorkoutSample[] | null = null
  let firstRecordTime: Date | null = null
  let lastRecordTime: Date | null = null
  if (records.length >= 2) {
    const base = records[0]?.timestamp
    firstRecordTime = base ?? null
    const built: WorkoutSample[] = []
    for (const r of records) {
      if (!r.timestamp) continue
      const t = (r.timestamp.getTime() - (firstRecordTime ?? r.timestamp).getTime()) / 1000
      if (firstRecordTime === null) firstRecordTime = r.timestamp
      lastRecordTime = r.timestamp
      const speed = r.speed ?? r.enhanced_speed
      const altitude = r.altitude ?? r.enhanced_altitude
      built.push({
        t: Math.round(t * 10) / 10,
        hr: typeof r.heart_rate === 'number' ? Math.round(r.heart_rate) : null,
        speed:
          typeof speed === 'number' && speed >= 0 && speed <= 12.5 ? Math.round(speed * 1000) / 1000 : null,
        cadence: typeof r.cadence === 'number' ? Math.round(r.cadence) : null,
        altitude:
          typeof altitude === 'number' && altitude >= -500 && altitude <= 9000
            ? Math.round(altitude * 10) / 10
            : null,
      })
    }
    if (built.length >= 2) samples = built
    const hrN = built.filter((s) => s.hr !== null).length
    const altN = built.filter((s) => s.altitude !== null).length
    if (hrN === 0) warnings.push('FIT 中没有心率字段（可能未佩戴心率带）')
    if (altN === 0 && typeof session?.total_ascent !== 'number') {
      warnings.push('FIT 中没有海拔字段，无法做坡度修正')
    }
  } else if (records.length === 1) {
    warnings.push('FIT 只有 1 个采样点，无法生成分段')
  }

  const startTime: Date | null = session?.start_time ?? firstRecordTime ?? null
  const date = startTime ? dayKey(startTime) : ''

  const spanSec =
    firstRecordTime && lastRecordTime ? (lastRecordTime.getTime() - firstRecordTime.getTime()) / 1000 : 0

  const durationSec =
    typeof session?.total_timer_time === 'number' && session.total_timer_time > 0
      ? session.total_timer_time
      : typeof session?.total_elapsed_time === 'number' && session.total_elapsed_time > 0
        ? session.total_elapsed_time
        : spanSec

  const lastDistance = records.length > 0 ? records[records.length - 1]?.distance : undefined
  const distanceM =
    typeof session?.total_distance === 'number' && session.total_distance > 0
      ? session.total_distance
      : typeof lastDistance === 'number' && lastDistance > 0
        ? lastDistance
        : null

  const hrFromSamples = samples ? weightedHr(samples) : { avg: null, max: null }
  const avgHr =
    typeof session?.avg_heart_rate === 'number' && session.avg_heart_rate > 0
      ? Math.round(session.avg_heart_rate)
      : hrFromSamples.avg
  const maxHr =
    typeof session?.max_heart_rate === 'number' && session.max_heart_rate > 0
      ? Math.round(session.max_heart_rate)
      : hrFromSamples.max

  if (durationSec < 60) {
    return { drafts: [], errors: ['FIT 记录时长不足 1 分钟，可能不是完整运动会话'] }
  }

  const sport = sportName(session)
  if (sport && sport !== 'running' && sport !== 'generic') {
    warnings.push(`运动类型为 ${sport}，已按「其他」导入`)
  }

  const draft: WorkoutDraft = {
    date,
    startAt: startTime ? startTime.toISOString() : null,
    type: sport === 'running' ? mapType('running') : sport ? 'other' : mapType('running'),
    durationMin: Math.round((durationSec / 60) * 100) / 100,
    distanceKm: distanceM !== null ? Math.round((distanceM / 1000) * 100) / 100 : null,
    avgHr,
    maxHr,
    samples,
    source: 'fit',
    title: null,
    note: null,
    warnings,
    rpe: null,
    elevationGainM:
      typeof session?.total_ascent === 'number' && session.total_ascent >= 0 ? session.total_ascent : null,
  }

  return { drafts: [draft], errors: [] }
}
