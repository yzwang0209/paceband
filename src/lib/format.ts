/** 展示层格式化：只做显示，不参与计算 */

export function fmtLoad(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—'
  return Math.round(v).toString()
}

export function fmtNumber(v: number | null, digits = 0): string {
  if (v === null || !Number.isFinite(v)) return '—'
  return v.toFixed(digits)
}

export function fmtPct(v: number | null, digits = 0, signed = false): string {
  if (v === null || !Number.isFinite(v)) return '—'
  const s = `${v.toFixed(digits)}%`
  return signed && v > 0 ? `+${s}` : s
}

/** 秒/公里 → 5'42"；null → — */
export function fmtPace(secPerKm: number | null): string {
  if (secPerKm === null || !Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '—'
  const s = Math.round(secPerKm)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}'${r.toString().padStart(2, '0')}"`
}

/** 秒/公里 → 5:42（输入框用，不带引号） */
export function fmtPaceInput(secPerKm: number | null): string {
  if (secPerKm === null || !Number.isFinite(secPerKm) || secPerKm <= 0) return ''
  const s = Math.round(secPerKm)
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`
}

/** 5:42 / 5'42" / 342 → 秒/公里；无法识别返回 null */
export function parsePaceInput(raw: string): number | null {
  const s = raw
    .trim()
    .replace(/["'”’]/g, ':')
    .replace(/:+$/, '')
  if (!s) return null
  const m = s.match(/^(\d{1,2}):(\d{1,2})$/)
  if (m) {
    const mm = Number(m[1])
    const ss = Number(m[2])
    if (ss >= 60) return null
    const sec = mm * 60 + ss
    return sec >= 60 && sec <= 3600 ? sec : null
  }
  const n = Number(s)
  if (Number.isFinite(n) && n >= 60 && n <= 3600) return Math.round(n)
  return null
}

/** m/s → 秒/公里 */
export function speedToPace(speed: number | null): number | null {
  if (speed === null || !Number.isFinite(speed) || speed <= 0.2) return null
  return 1000 / speed
}

/** 分钟 → 42:10 / 1:02:33 */
export function fmtDuration(min: number | null): string {
  if (min === null || !Number.isFinite(min) || min < 0) return '—'
  const total = Math.round(min * 60)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** 分钟 → 1h12 / 48min */
export function fmtMinutesShort(min: number | null): string {
  if (min === null || !Number.isFinite(min)) return '—'
  if (min >= 60) {
    const h = Math.floor(min / 60)
    const m = Math.round(min % 60)
    return m === 0 ? `${h}h` : `${h}h${m.toString().padStart(2, '0')}`
  }
  return `${Math.round(min)}min`
}

export function fmtKm(v: number | null, digits = 2): string {
  if (v === null || !Number.isFinite(v)) return '—'
  return v.toFixed(digits)
}

export function fmtHr(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—'
  return Math.round(v).toString()
}

/** 'YYYY-MM-DD' → 11/17 */
export function fmtDayShort(day: string): string {
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`
}

/** 'YYYY-MM-DD' → 11月17日 */
export function fmtDayCn(day: string): string {
  return `${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日`
}

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function fmtWeekday(day: string): string {
  const d = new Date(`${day}T00:00:00`)
  return WEEKDAY[d.getDay()] ?? ''
}

export function fmtWeekdayShort(day: string): string {
  const d = new Date(`${day}T00:00:00`)
  return ['日', '一', '二', '三', '四', '五', '六'][d.getDay()] ?? ''
}

export const TYPE_LABEL: Record<string, string> = {
  easy: '轻松跑',
  long: '长距离',
  tempo: '节奏跑',
  interval: '间歇',
  race: '比赛',
  other: '其他',
}

export const SOURCE_LABEL: Record<string, string> = {
  fit: 'FIT',
  gpx: 'GPX',
  tcx: 'TCX',
  csv: 'CSV',
  manual: '手工',
}

export const MODEL_LABEL: Record<string, string> = {
  banister: 'Banister',
  edwards: 'Edwards',
  lucia: 'Lucia',
}

export const MODEL_NOTE: Record<string, string> = {
  banister: '心率储备的指数加权，最贴近生理刺激；对高强度更敏感。',
  edwards: '按 5 个心率区间停留时间加权，直观、对区间划分敏感。',
  lucia: '按 3 个强度区加权，最粗；适合快速判断结构而非总量。',
}

export const ACWR_LABEL: Record<string, string> = {
  low: '偏低',
  optimal: '合理',
  high: '偏高',
  danger: '高风险',
  unknown: '基线不足',
}
