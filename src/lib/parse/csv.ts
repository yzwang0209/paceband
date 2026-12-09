/**
 * CSV 导入：兼容 Strava / Garmin Connect 导出列名与中文手工表
 *
 * 解析规则（docs/data-format.md 有完整表格）：
 * - 分隔符自动识别（逗号 / 分号 / 制表符）
 * - 时长："1:02:33"、"42:10"、"3725"（秒）、"62 min"、"1小时2分"
 * - 距离："10.24"、"10240"（>500 视为米）、"10.2 km"、"6.2 mi"
 * - 日期："2026-11-17"、"2026/11/17"、"11/17/2026"、"Nov 17, 2026 7:12 AM"
 * 无法解析的行不静默丢弃，逐行报错（最多 8 条）。
 */
import type { WorkoutDraft } from './normalize'
import { isoToDay, mapType } from './normalize'
import { dayKey } from '../date'

export interface CsvParseResult {
  drafts: WorkoutDraft[]
  errors: string[]
  warnings: string[]
}

type Field = 'date' | 'type' | 'duration' | 'distance' | 'avgHr' | 'maxHr' | 'name' | 'rpe' | 'elevation'

const ALIASES: Record<Field, string[]> = {
  date: [
    'date',
    'activitydate',
    'starttime',
    'startdatetime',
    'startdate',
    '日期',
    '开始时间',
    '起跑时间',
    '运动日期',
    '时间',
  ],
  type: ['type', 'activitytype', 'sporttype', '运动类型', '类型', '活动类型', '运动'],
  duration: [
    'elapsedtime',
    'movingtime',
    'duration',
    'totaltime',
    'time',
    '时长',
    '用时',
    '运动时长',
    '总时长',
    '训练时长',
  ],
  distance: ['distance', 'totaldistance', '距离', '里程', '总距离'],
  avgHr: ['averageheartrate', 'avghr', 'avgheartrate', 'averagehr', '平均心率', '心率', '平均心率bpm'],
  maxHr: ['maxheartrate', 'maxhr', 'maximumheartrate', '最大心率'],
  name: ['name', 'title', 'activityname', '名称', '标题'],
  rpe: ['rpe', 'sessionrpe', 'perceivedexertion', 'exertion', '自觉强度', '主观强度', '用力程度', 'rpe评分'],
  elevation: [
    'elevationgain',
    'totalascent',
    'ascent',
    'elevation',
    '爬升',
    '累计爬升',
    '爬升高度',
    '总爬升',
    '海拔上升',
  ],
}

const clean = (s: string): string =>
  s
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-()（）[\]:：/·.]/g, '')
    .replace(/bpm|次分|公里|千米/g, '')

export function detectDelimiter(header: string): string {
  const candidates = [',', ';', '\t']
  let best = ','
  let bestCount = -1
  for (const c of candidates) {
    const count = header.split(c).length
    if (count > bestCount) {
      bestCount = count
      best = c
    }
  }
  return best
}

export function splitCsvLine(line: string, delim: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (quote) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else quote = false
      } else cur += ch
    } else if (ch === '"') {
      quote = true
    } else if (ch === delim) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

/** 解析日期，返回本地日历日与（若有）ISO 起跑时间 */
export function parseDateCell(raw: string): { day: string; startAt: string | null } | null {
  const s = raw.trim().replace(/^"|"$/g, '')
  if (!s) return null

  // 2026-11-17 / 2026/11/17 / 2026年11月17日，可带时间
  const ymd = s.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (ymd) {
    const [, y, m, d, hh, mm, ss] = ymd
    const date = new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh ?? 0),
      Number(mm ?? 0),
      Number(ss ?? 0),
    )
    if (!Number.isNaN(date.getTime())) {
      return { day: dayKey(date), startAt: hh !== undefined ? date.toISOString() : null }
    }
  }

  // 11/17/2026（美式）或 17/11/2026（欧式）
  const mdy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (mdy) {
    const a = Number(mdy[1])
    const b = Number(mdy[2])
    const y = Number(mdy[3])
    const month = a > 12 ? b : a
    const day = a > 12 ? a : b
    const date = new Date(y, month - 1, day, Number(mdy[4] ?? 0), Number(mdy[5] ?? 0), Number(mdy[6] ?? 0))
    if (!Number.isNaN(date.getTime())) {
      return { day: dayKey(date), startAt: mdy[4] !== undefined ? date.toISOString() : null }
    }
  }

  // Nov 17, 2026, 7:12:33 AM
  const mon = s.match(
    /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i,
  )
  if (mon) {
    const m = MONTHS[mon[1]!.toLowerCase()]
    if (m) {
      let hour = Number(mon[4] ?? 0)
      const ampm = mon[7]?.toUpperCase()
      if (ampm === 'PM' && hour < 12) hour += 12
      if (ampm === 'AM' && hour === 12) hour = 0
      const date = new Date(
        Number(mon[3]),
        m - 1,
        Number(mon[2]),
        hour,
        Number(mon[5] ?? 0),
        Number(mon[6] ?? 0),
      )
      if (!Number.isNaN(date.getTime())) {
        return { day: dayKey(date), startAt: mon[4] !== undefined ? date.toISOString() : null }
      }
    }
  }

  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) {
    return { day: dayKey(parsed), startAt: isoToDay(s) ? parsed.toISOString() : null }
  }
  return null
}

/** 时长 → 分钟 */
export function parseDurationMin(raw: string, header = ''): number | null {
  const s = raw.trim().toLowerCase().replace(/^"|"$/g, '')
  if (!s) return null

  const hms = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/)
  if (hms) {
    const a = Number(hms[1])
    const b = Number(hms[2])
    const c = hms[3] !== undefined ? Number(hms[3]) : null
    const seconds = c === null ? a * 60 + b : a * 3600 + b * 60 + c
    return seconds / 60
  }

  const cn = s.match(
    /(?:(\d+(?:\.\d+)?)\s*(?:h|小时|時))?\s*(?:(\d+(?:\.\d+)?)\s*(?:m|min|分钟|分))?\s*(?:(\d+(?:\.\d+)?)\s*(?:s|sec|秒))?/,
  )
  if (cn && (cn[1] || cn[2] || cn[3])) {
    const h = Number(cn[1] ?? 0)
    const m = Number(cn[2] ?? 0)
    const sec = Number(cn[3] ?? 0)
    return h * 60 + m + sec / 60
  }

  const num = Number(s.replace(/[^\d.]/g, ''))
  if (!Number.isFinite(num) || num <= 0) return null
  const looksMinutes = /分钟|分|min/.test(s) || /时长|minute/i.test(header)
  if (looksMinutes) return num
  return num > 300 ? num / 60 : num
}

/** 距离 → 公里 */
export function parseDistanceKm(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/^"|"$/g, '')
  if (!s) return null
  const num = Number(s.replace(/[^\d.,]/g, '').replace(',', '.'))
  if (!Number.isFinite(num) || num <= 0) return null
  if (/mi|英里/.test(s)) return Math.round(num * 1.60934 * 100) / 100
  if (/km|公里|千米/.test(s)) return num
  if (/\bm\b|米/.test(s)) return num / 1000
  return num > 500 ? num / 1000 : num
}

function parseHr(raw: string): number | null {
  const s = raw.trim().replace(/[^\d.]/g, '')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 20 && n <= 250 ? Math.round(n) : null
}

function parseRpe(raw: string): number | null {
  const s = raw.trim().replace(/[^\d.]/g, '')
  if (!s) return null
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  const r = Math.round(n)
  return r >= 1 && r <= 10 ? r : null
}

/** 爬升 → 米；支持 m / 米 / km / ft */
function parseMeters(raw: string): number | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null
  const n = Number(s.replace(/[^\d.,-]/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  if (/ft|英尺/.test(s)) return Math.round(n * 0.3048)
  if (/km|公里|千米/.test(s)) return Math.round(n * 1000)
  return Math.round(n)
}

function mapHeaders(headers: string[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {}
  const normalized = headers.map(clean)
  const order: Field[] = [
    'date',
    'duration',
    'distance',
    'avgHr',
    'maxHr',
    'rpe',
    'elevation',
    'type',
    'name',
  ]
  for (const field of order) {
    const idx = normalized.findIndex((h, i) => {
      if (Object.values(map).includes(i)) return false
      return (
        ALIASES[field].includes(h) || ALIASES[field].some((a) => h.startsWith(a) && h.length <= a.length + 12)
      )
    })
    if (idx >= 0) map[field] = idx
  }
  return map
}

export function parseCsv(text: string): CsvParseResult {
  const drafts: WorkoutDraft[] = []
  const errors: string[] = []
  const warnings: string[] = []
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)
  if (lines.length < 2) {
    return { drafts, errors: ['CSV 至少需要表头 + 1 行数据'], warnings }
  }

  const delim = detectDelimiter(lines[0]!)
  const headers = splitCsvLine(lines[0]!, delim)
  const map = mapHeaders(headers)

  if (map.date === undefined || map.duration === undefined) {
    return {
      drafts,
      errors: [
        `未识别到日期或时长列。当前表头：${headers.slice(0, 6).join(' / ')}${headers.length > 6 ? ' …' : ''}。` +
          '需要包含 date（日期）与 duration（时长）两列。',
      ],
      warnings,
    }
  }

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]!, delim)
    const lineNo = i + 1
    if (cells.every((c) => c === '')) continue
    if (/^(total|合计|总计)/i.test(cells[0] ?? '')) continue

    const dateCell = cells[map.date] ?? ''
    const parsedDate = parseDateCell(dateCell)
    if (!parsedDate) {
      if (errors.length < 8) errors.push(`第 ${lineNo} 行：无法识别日期「${dateCell}」`)
      continue
    }
    const durCell = cells[map.duration] ?? ''
    const durationMin = parseDurationMin(durCell, headers[map.duration] ?? '')
    if (durationMin === null || durationMin < 1) {
      if (errors.length < 8) errors.push(`第 ${lineNo} 行：无法识别时长「${durCell}」`)
      continue
    }

    const distanceKm = map.distance !== undefined ? parseDistanceKm(cells[map.distance] ?? '') : null
    const avgHr = map.avgHr !== undefined ? parseHr(cells[map.avgHr] ?? '') : null
    const maxHr = map.maxHr !== undefined ? parseHr(cells[map.maxHr] ?? '') : null
    const rpe = map.rpe !== undefined ? parseRpe(cells[map.rpe] ?? '') : null
    const elevationGainM = map.elevation !== undefined ? parseMeters(cells[map.elevation] ?? '') : null
    const rawType = map.type !== undefined ? (cells[map.type] ?? '') : ''
    const name = map.name !== undefined ? (cells[map.name] ?? '').trim() || null : null

    const warn: string[] = []
    if (avgHr === null)
      warn.push(rpe === null ? '无心率且无 RPE，负荷将按配速估算' : '无心率，负荷按 RPE 估算')
    if (distanceKm === null) warn.push('无距离，只能统计时长')

    drafts.push({
      date: parsedDate.day,
      startAt: parsedDate.startAt,
      type: mapType(rawType, distanceKm),
      durationMin,
      distanceKm,
      avgHr,
      maxHr,
      samples: null,
      source: 'csv',
      title: name,
      note: null,
      warnings: warn,
      rpe,
      elevationGainM,
    })
  }

  if (drafts.length === 0 && errors.length === 0) errors.push('没有解析到任何有效行')
  return { drafts, errors, warnings }
}
