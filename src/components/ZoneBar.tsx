/** 三段强度堆叠条 + 极化指数 */
import type { ZoneKey } from '../lib/router'
import type { ZoneMinutes, ZoneTriple } from '../lib/types'
import { fmtMinutesShort } from '../lib/format'
import { piLabel, triplePct } from '../lib/zones'

const COLORS = {
  low: 'var(--zone-low)',
  mid: 'var(--zone-mid)',
  high: 'var(--zone-high)',
}

export function ZoneStrip({ triple, onSelect }: { triple: ZoneTriple; onSelect?: (zone: ZoneKey) => void }) {
  const pct = triplePct(triple)
  const total = triple.low + triple.mid + triple.high
  if (total <= 0.01) {
    return (
      <div className="chart-empty" style={{ minHeight: 80 }}>
        本周还没有带心率的训练，无法切分强度。
      </div>
    )
  }
  const label = `低强度 ${pct.low.toFixed(0)}%，中等 ${pct.mid.toFixed(0)}%，高强度 ${pct.high.toFixed(0)}%`
  const segments = (['low', 'mid', 'high'] as const).map((k) => ({
    key: k,
    name: k === 'low' ? '低强度' : k === 'mid' ? '中等强度' : '高强度',
    pct: pct[k],
    color: COLORS[k],
  }))

  return (
    <>
      <div className="zonestrip" role={onSelect ? 'group' : 'img'} aria-label={label}>
        {segments.map((s) =>
          onSelect ? (
            <button
              type="button"
              key={s.key}
              className="zonestrip__seg"
              style={{ width: `${Math.max(s.pct, 0.6)}%`, background: s.color }}
              title={`${s.name} ${s.pct.toFixed(1)}% · 点击查看该强度的训练`}
              aria-label={`${s.name} ${s.pct.toFixed(0)}%`}
              onClick={() => onSelect(s.key)}
            />
          ) : (
            <span
              key={s.key}
              className="zonestrip__seg"
              style={{ width: `${Math.max(s.pct, 0.6)}%`, background: s.color }}
              title={`${s.name} ${s.pct.toFixed(1)}%`}
            />
          ),
        )}
      </div>
      <div className="row" style={{ justifyContent: 'space-between', fontSize: 12 }}>
        <span className="legend__item">
          <i className="dot" style={{ background: COLORS.low }} /> 低 {pct.low.toFixed(0)}%
        </span>
        <span className="legend__item">
          <i className="dot" style={{ background: COLORS.mid }} /> 中 {pct.mid.toFixed(0)}%
        </span>
        <span className="legend__item">
          <i className="dot" style={{ background: COLORS.high }} /> 高 {pct.high.toFixed(0)}%
        </span>
      </div>
    </>
  )
}

export function ZoneRows({ zones }: { zones: ZoneMinutes }) {
  const total = zones.z1 + zones.z2 + zones.z3 + zones.z4 + zones.z5
  const rows: { key: string; label: string; color: string; minutes: number }[] = [
    { key: 'z1', label: 'Z1 · 轻松', color: 'var(--zone-1)', minutes: zones.z1 },
    { key: 'z2', label: 'Z2 · 有氧', color: 'var(--zone-2)', minutes: zones.z2 },
    { key: 'z3', label: 'Z3 · 稳态', color: 'var(--zone-3)', minutes: zones.z3 },
    { key: 'z4', label: 'Z4 · 阈值', color: 'var(--zone-4)', minutes: zones.z4 },
    { key: 'z5', label: 'Z5 · 无氧', color: 'var(--zone-5)', minutes: zones.z5 },
  ]

  const pctText = (minutes: number): string => {
    if (total <= 0) return '—'
    const pct = (minutes / total) * 100
    if (minutes <= 0) return '0%'
    if (pct < 1) return '<1%'
    return `${pct.toFixed(0)}%`
  }
  return (
    <>
      {rows.map((r) => (
        <div className="zone-row" key={r.key}>
          <span className="zone-row__name">
            <i style={{ background: r.color }} />
            {r.label}
          </span>
          <span className="zone-row__time">{fmtMinutesShort(r.minutes)}</span>
          <span className="zone-row__pct">{pctText(r.minutes)}</span>
        </div>
      ))}
    </>
  )
}

export function PiNote({ pi }: { pi: number | null }) {
  return (
    <div className="pi-note">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M3 17 8 9l4 5 4-8 5 11" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>
        极化指数 <strong>{pi === null ? '—' : pi.toFixed(0)}</strong> · {piLabel(pi)}
        <br />
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>
          PI = (低强度% + 高强度%) − 中等强度%；&gt;20 两极化，−20…20 金字塔，&lt;−20 中等强度过多。
        </span>
      </span>
    </div>
  )
}
