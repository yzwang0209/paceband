/** 12 周负荷柱：当前周橙色，其余青色 40%，超过 1.5 的周顶部加红条 */
import { useMemo, useRef, useState } from 'react'
import type { WeekPoint } from '../lib/types'
import { fmtDayShort, fmtLoad } from '../lib/format'
import { useMeasure } from '../lib/useMeasure'

const PAD = { l: 46, r: 12, t: 16, b: 32 }
const HEIGHT = 240

export function LoadBars({ weeks, height = HEIGHT }: { weeks: WeekPoint[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useMeasure(ref)
  const [hover, setHover] = useState<number | null>(null)

  const max = useMemo(() => {
    const m = Math.max(...weeks.map((w) => w.load), 100)
    return Math.ceil((m * 1.12) / 50) * 50
  }, [weeks])

  const w = Math.max(width || 680, 300)
  const innerW = w - PAD.l - PAD.r
  const innerH = height - PAD.t - PAD.b
  const slot = innerW / Math.max(weeks.length, 1)
  const barW = Math.min(26, Math.max(8, slot * 0.42))

  const y = (v: number) => PAD.t + innerH - (Math.min(v, max) / max) * innerH

  const ticks = useMemo(() => {
    const step = max <= 200 ? 50 : max <= 600 ? 100 : 200
    const out: number[] = []
    for (let v = 0; v <= max; v += step) out.push(v)
    return out
  }, [max])

  const hovered = hover !== null ? weeks[hover] : null
  const showEvery = slot < 34 ? 2 : 1

  if (weeks.length === 0) {
    return <div className="chart-empty">还没有按周汇总的数据。</div>
  }

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${w} ${height}`} height={height} role="img" aria-label="最近 12 周训练负荷柱状图">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="1 4" />
            <text
              x={PAD.l - 8}
              y={y(v) + 3.5}
              textAnchor="end"
              fill="var(--muted-2)"
              fontSize="12"
              fontFamily="var(--font-mono)"
            >
              {v}
            </text>
          </g>
        ))}

        {weeks.map((wk, i) => {
          const cx = PAD.l + slot * i + slot / 2
          const top = y(wk.load)
          const h = PAD.t + innerH - top
          const isCurrent = wk.isCurrent
          const danger = wk.acwr !== null && wk.acwr > 1.5
          return (
            <g
              key={wk.start}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={innerH} fill="transparent" />
              <rect
                x={cx - barW / 2}
                y={top}
                width={barW}
                height={Math.max(1, h)}
                fill={isCurrent ? 'var(--orange)' : 'var(--cyan)'}
                opacity={isCurrent ? 0.9 : hover === i ? 0.72 : 0.4}
                rx="1.5"
              />
              {isCurrent ? (
                <line
                  x1={cx - barW / 2}
                  x2={cx + barW / 2}
                  y1={top}
                  y2={top}
                  stroke="var(--orange)"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity="0.9"
                />
              ) : null}
              {danger ? (
                <rect x={cx - barW / 2} y={top - 2} width={barW} height="2" fill="var(--red)" rx="1" />
              ) : null}
              {i % showEvery === 0 ? (
                <text
                  x={cx}
                  y={PAD.t + innerH + 16}
                  textAnchor="middle"
                  fill={isCurrent ? 'var(--ink-soft)' : 'var(--muted-2)'}
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                >
                  {fmtDayShort(wk.start)}
                </text>
              ) : null}
            </g>
          )
        })}

        <line x1={PAD.l} x2={w - PAD.r} y1={PAD.t + innerH} y2={PAD.t + innerH} stroke="var(--line-strong)" />
      </svg>

      {hovered ? (
        <div
          className="chart__tip"
          style={{
            left: `${((PAD.l + slot * hover! + slot / 2) / w) * 100}%`,
            top: Math.max(y(hovered.load), 30),
          }}
        >
          <div className="chart__tip-title">
            {fmtDayShort(hovered.start)} – {fmtDayShort(hovered.end)}
            {hovered.isCurrent ? ' · 本周' : ''}
          </div>
          <div className="chart__tip-row">
            <span>负荷</span>
            <strong>{fmtLoad(hovered.load)}</strong>
          </div>
          <div className="chart__tip-row">
            <span>训练</span>
            <strong>{hovered.count} 次</strong>
          </div>
          <div className="chart__tip-row">
            <span>ACWR</span>
            <strong>{hovered.acwr === null ? '—' : hovered.acwr.toFixed(2)}</strong>
          </div>
        </div>
      ) : null}
    </div>
  )
}
