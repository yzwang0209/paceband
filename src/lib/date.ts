/**
 * 日期工具：全部以「本地日历日」的 YYYY-MM-DD 为唯一键。
 * 不用 Date 的 ISO 字符串，避免 UTC 偏移把 23:30 的夜跑算到第二天。
 */

const pad = (n: number): string => n.toString().padStart(2, '0')

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseDay(day: string): Date {
  const y = Number(day.slice(0, 4))
  const m = Number(day.slice(5, 7))
  const d = Number(day.slice(8, 10))
  return new Date(y, m - 1, d, 0, 0, 0, 0)
}

export function isDayKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = parseDay(s)
  return !Number.isNaN(d.getTime()) && dayKey(d) === s
}

export function todayKey(now: Date = new Date()): string {
  return dayKey(now)
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

/** 周一为一周起点（ISO 8601） */
export function startOfWeek(day: string): string {
  const d = parseDay(day)
  const dow = d.getDay() // 0=周日
  const diff = dow === 0 ? -6 : 1 - dow
  d.setDate(d.getDate() + diff)
  return dayKey(d)
}

export function weekRange(day: string): { start: string; end: string } {
  const start = startOfWeek(day)
  return { start, end: addDays(start, 6) }
}

export function daysBetween(from: string, to: string): number {
  const a = parseDay(from).getTime()
  const b = parseDay(to).getTime()
  return Math.round((b - a) / 86400000)
}

export function rangeDays(start: string, end: string): string[] {
  const out: string[] = []
  const n = daysBetween(start, end)
  for (let i = 0; i <= n; i++) out.push(addDays(start, i))
  return out
}

export function weekdayIndex(day: string): number {
  const d = parseDay(day)
  return (d.getDay() + 6) % 7 // 周一 = 0
}

/** 周标签：11/17 – 11/23 */
export function weekLabel(start: string, end: string): string {
  const f = (s: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`
  return `${f(start)} – ${f(end)}`
}

export function monthLabel(day: string): string {
  return `${Number(day.slice(5, 7))}月`
}

export function addMonths(day: string, n: number): string {
  const d = parseDay(day)
  d.setMonth(d.getMonth() + n)
  return dayKey(d)
}

export function isValidDateString(s: string | null | undefined): s is string {
  if (!s) return false
  const t = Date.parse(s)
  return Number.isFinite(t)
}
