/** CSV 导出：加 UTF-8 BOM，Excel 直接双击打开不乱码 */
import type { Analysis } from './series'
import type { Split } from './splits'
import { fmtDayShort, fmtDuration, fmtPace } from './format'

function esc(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')
}

export function downloadFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** 周报表：周负荷、ACWR、单调性需要的原料都在里面 */
export function exportWeeklyCsv(analysis: Analysis): void {
  const rows: (string | number | null)[][] = [
    [
      'week_start',
      'week_end',
      'load',
      'minutes',
      'distance_km',
      'sessions',
      'acwr_ewma',
      'acwr_rolling',
      'level',
      'model',
    ],
  ]
  for (const w of analysis.weeks) {
    const day = analysis.dayByDate[w.end > analysis.asOf ? analysis.asOf : w.end]
    rows.push([
      w.start,
      w.end,
      Math.round(w.load),
      Math.round(w.minutes),
      w.distanceKm.toFixed(2),
      w.count,
      w.acwr === null ? '' : w.acwr.toFixed(3),
      day?.acwrRolling == null ? '' : day.acwrRolling.toFixed(3),
      w.level,
      analysis.model,
    ])
  }
  downloadFile(`paceband-weekly-${analysis.asOf}.csv`, toCsv(rows))
}

/** 单次分段表 */
export function exportSplitsCsv(
  name: string,
  splits: Split[],
  meta: { date: string; type: string; durationMin: number },
): void {
  const rows: (string | number | null)[][] = [
    [
      'date',
      'type',
      'total_min',
      'split',
      'km',
      'duration',
      'pace_per_km',
      'gap_pace_per_km',
      'avg_hr',
      'cadence',
    ],
  ]
  for (const s of splits) {
    rows.push([
      meta.date,
      meta.type,
      meta.durationMin.toFixed(2),
      s.index,
      s.km.toFixed(2),
      fmtDuration(s.durationSec / 60),
      fmtPace(s.pace),
      s.gapPace === null ? '' : fmtPace(s.gapPace),
      s.avgHr === null ? '' : Math.round(s.avgHr),
      s.avgCadence === null ? '' : Math.round(s.avgCadence),
    ])
  }
  downloadFile(`paceband-splits-${name || meta.date}.csv`, toCsv(rows))
}

export function weekFilename(day: string): string {
  return fmtDayShort(day).replace('/', '')
}
