/**
 * ACWR 带状图：EWMA 主曲线 + rolling 虚线对照 + bootstrap 95% 区间
 * 手写 SVG，支持 hover / 键盘方向键 / 数据表开关
 *
 * 视觉约定：语义区间用极低透明度铺底，置信带用中性色（不用青色，否则会与「合理」绿混成脏色）。
 */
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from 'react'
import type { DailyPoint } from '../lib/types'
import { acwrLevel } from '../lib/acwr'
import { fmtDayShort, fmtWeekday } from '../lib/format'
import { useMeasure } from '../lib/useMeasure'

const PAD = { l: 44, r: 14, t: 16, b: 32 }

interface Props {
  days: DailyPoint[]
  /** 显示最近多少天 */
  windowDays?: number
}

interface Pt {
  x: number
  y: number
}

function buildPath(points: (Pt | null)[]): string {
  let d = ''
  let pen = false
  for (const p of points) {
    if (!p) {
      pen = false
      continue
    }
    d += `${pen ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    pen = true
  }
  return d
}

export function AcwrChart({ days, windowDays = 84 }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const width = useMeasure(wrapRef)
  const [hover, setHover] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)

  const data = useMemo(() => {
    const win = days.slice(-windowDays)
    // 前 21 天没有比值：把这段裁掉，避免图表左侧出现一大片空白
    const firstValid = win.findIndex((d) => d.acwrEwma !== null)
    return firstValid > 0 ? win.slice(firstValid) : win
  }, [days, windowDays])

  const maxVal = useMemo(() => {
    let m = 1.6
    for (const d of data) {
      if (d.acwrEwma && d.acwrEwma > m) m = d.acwrEwma
      if (d.band && d.band[1] > m) m = d.band[1]
      if (d.acwrRolling && d.acwrRolling > m) m = d.acwrRolling
    }
    return Math.min(3, Math.ceil(m * 2) / 2)
  }, [data])

  const w = Math.max(width || 680, 320)
  const height = w < 460 ? 230 : w < 780 ? 268 : 300
  const innerW = w - PAD.l - PAD.r
  const innerH = height - PAD.t - PAD.b
  const n = Math.max(data.length, 1)

  const x = (i: number) => PAD.l + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW)
  const y = (v: number) => PAD.t + innerH - (Math.max(0, Math.min(v, maxVal)) / maxVal) * innerH

  const hasAcwr = data.some((d) => d.acwrEwma !== null)
  const lastIdx = (() => {
    for (let i = data.length - 1; i >= 0; i--) if (data[i]!.acwrEwma !== null) return i
    return -1
  })()

  const ewmaPts = data.map((d, i) => (d.acwrEwma === null ? null : { x: x(i), y: y(d.acwrEwma) }))
  const rollingPts = data.map((d, i) => (d.acwrRolling === null ? null : { x: x(i), y: y(d.acwrRolling) }))

  const bands = useMemo(() => {
    const segs: { area: string; top: string; bottom: string }[] = []
    let start = -1
    const flush = (end: number) => {
      if (start < 0 || end < start) return
      const top: string[] = []
      const bottom: string[] = []
      for (let i = start; i <= end; i++) {
        const b = data[i]?.band
        if (!b) continue
        top.push(`${x(i).toFixed(1)} ${y(b[1]).toFixed(1)}`)
        bottom.push(`${x(i).toFixed(1)} ${y(b[0]).toFixed(1)}`)
      }
      if (top.length > 1) {
        const topPath = `M${top.join('L')}`
        const bottomPath = `M${[...bottom].reverse().join('L')}`
        segs.push({
          area: `${topPath}L${[...bottom].reverse().join('L')}Z`,
          top: topPath,
          bottom: bottomPath,
        })
      }
      start = -1
    }
    for (let i = 0; i < data.length; i++) {
      if (data[i]!.band) {
        if (start < 0) start = i
      } else flush(i - 1)
    }
    flush(data.length - 1)
    return segs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, w, height, maxVal])

  const yTicks = useMemo(() => {
    const step = maxVal <= 1.6 ? 0.4 : 0.5
    const out: number[] = []
    for (let v = 0; v <= maxVal + 1e-9; v += step) out.push(Math.round(v * 10) / 10)
    return out
  }, [maxVal])

  const xTicks = useMemo(() => {
    const raw: { i: number; label: string; major: boolean }[] = []
    if (data.length === 0) return raw
    const compact = w < 460
    const sparse = w < 760
    let lastMonth = ''
    let weekIndex = -1
    data.forEach((d, i) => {
      const date = new Date(`${d.date}T00:00:00`)
      const monday = date.getDay() === 1
      if (monday) weekIndex++
      const month = d.date.slice(0, 7)
      const monthChanged = month !== lastMonth
      if (compact) {
        if (monthChanged) raw.push({ i, label: `${Number(month.slice(5))}月`, major: true })
        lastMonth = month
        return
      }
      if (monday && (!sparse || weekIndex % 2 === 0))
        raw.push({ i, label: fmtDayShort(d.date), major: monthChanged })
      lastMonth = month
    })
    const minGap = compact ? 44 : 30
    const step = innerW / Math.max(1, data.length - 1)
    const out: typeof raw = []
    for (const t of raw) {
      const prev = out[out.length - 1]
      if (prev && (t.i - prev.i) * step < minGap) continue
      out.push(t)
    }
    return out
  }, [data, w, innerW])

  const hovered = hover !== null ? data[hover] : null
  const tipLeft = hover !== null ? (x(hover) / w) * 100 : 0
  const tipTop = hovered?.acwrEwma ? y(hovered.acwrEwma) : PAD.t

  const pickAt = (clientX: number, rect: DOMRect) => {
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    setHover(Math.round(ratio * (n - 1)))
  }

  const onMove = (event: MouseEvent<SVGRectElement>) => {
    pickAt(event.clientX, event.currentTarget.getBoundingClientRect())
  }

  const onTouch = (event: TouchEvent<SVGRectElement>) => {
    const touch = event.touches[0]
    if (!touch) return
    pickAt(touch.clientX, event.currentTarget.getBoundingClientRect())
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasAcwr) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const cur = hover ?? lastIdx
      const next = Math.max(0, Math.min(data.length - 1, cur + (event.key === 'ArrowRight' ? 1 : -1)))
      setHover(next)
    }
    if (event.key === 'Escape') setHover(null)
  }

  if (!hasAcwr) {
    return (
      <div className="chart">
        <div className="chart-empty" style={{ minHeight: 180 }}>
          <span>还没有足够的历史（至少 21 天）来计算急性/慢性负荷比。</span>
        </div>
      </div>
    )
  }

  const level = lastIdx >= 0 ? acwrLevel(data[lastIdx]!.acwrEwma) : 'unknown'

  return (
    <div className="chart" ref={wrapRef}>
      <div
        tabIndex={0}
        role="img"
        aria-label={`急性慢性负荷比曲线，最近 ${data.length} 天，当前 ${
          lastIdx >= 0 ? (data[lastIdx]!.acwrEwma ?? 0).toFixed(2) : '无'
        }，区间 ${level}`}
        onKeyDown={onKey}
        style={{ outlineOffset: 4 }}
      >
        <svg viewBox={`0 0 ${w} ${height}`} height={height} aria-hidden>
          {/* 语义区间底：极低透明度，避免压过数据 */}
          <rect
            x={PAD.l}
            y={y(0.8)}
            width={innerW}
            height={Math.max(0, y(0) - y(0.8))}
            fill="var(--zone-low)"
            opacity="0.1"
          />
          <rect
            x={PAD.l}
            y={y(1.3)}
            width={innerW}
            height={Math.max(0, y(0.8) - y(1.3))}
            fill="var(--green)"
            opacity="0.11"
          />
          <rect
            x={PAD.l}
            y={y(1.5)}
            width={innerW}
            height={Math.max(0, y(1.3) - y(1.5))}
            fill="var(--amber)"
            opacity="0.13"
          />
          <rect
            x={PAD.l}
            y={PAD.t}
            width={innerW}
            height={Math.max(0, y(1.5) - PAD.t)}
            fill="var(--red)"
            opacity="0.1"
          />

          <g strokeDasharray="4 4" strokeWidth="1">
            <line x1={PAD.l} x2={w - PAD.r} y1={y(0.8)} y2={y(0.8)} stroke="var(--green)" opacity="0.32" />
            <line x1={PAD.l} x2={w - PAD.r} y1={y(1.3)} y2={y(1.3)} stroke="var(--amber)" opacity="0.35" />
            <line x1={PAD.l} x2={w - PAD.r} y1={y(1.5)} y2={y(1.5)} stroke="var(--red)" opacity="0.4" />
          </g>

          {/* 网格与刻度 */}
          {yTicks.map((v) => (
            <g key={v}>
              <line
                x1={PAD.l}
                x2={w - PAD.r}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--line)"
                strokeWidth="1"
                strokeDasharray={v === 1 ? '0' : '1 4'}
              />
              <text
                x={PAD.l - 8}
                y={y(v) + 3.5}
                textAnchor="end"
                fill="var(--muted-2)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                {v.toFixed(1)}
              </text>
            </g>
          ))}

          {/* 95% 置信带：中性色 + 虚线边缘 */}
          {bands.map((b, i) => (
            <g key={i}>
              <path d={b.area} fill="rgba(232,238,244,0.028)" />
              <path
                d={b.top}
                fill="none"
                stroke="rgba(232,238,244,0.3)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <path
                d={b.bottom}
                fill="none"
                stroke="rgba(232,238,244,0.22)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
            </g>
          ))}

          {/* rolling 对照 */}
          <path
            d={buildPath(rollingPts)}
            fill="none"
            stroke="var(--muted)"
            strokeWidth="1.2"
            strokeDasharray="3 4"
            opacity="0.55"
          />

          {/* EWMA 主曲线 */}
          <path
            d={buildPath(ewmaPts)}
            fill="none"
            stroke="var(--cyan)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{ filter: 'drop-shadow(0 0 5px rgba(88,199,224,.28))' }}
          />

          {/* 当前点 */}
          {lastIdx >= 0 ? (
            <>
              <circle
                cx={x(lastIdx)}
                cy={y(data[lastIdx]!.acwrEwma!)}
                r="8"
                fill="none"
                stroke="var(--cyan)"
                strokeWidth="1"
                opacity="0.35"
              />
              <circle cx={x(lastIdx)} cy={y(data[lastIdx]!.acwrEwma!)} r="3.6" fill="var(--cyan)" />
            </>
          ) : null}

          {/* X 轴 */}
          <line
            x1={PAD.l}
            x2={w - PAD.r}
            y1={PAD.t + innerH}
            y2={PAD.t + innerH}
            stroke="var(--line-strong)"
          />
          {xTicks.map((t) => {
            const anchor = t.i === 0 ? 'start' : t.i === data.length - 1 ? 'end' : 'middle'
            return (
              <g key={t.i}>
                <line
                  x1={x(t.i)}
                  x2={x(t.i)}
                  y1={PAD.t + innerH}
                  y2={PAD.t + innerH + 4}
                  stroke="var(--line-strong)"
                />
                <text
                  x={x(t.i)}
                  y={PAD.t + innerH + 17}
                  textAnchor={anchor}
                  fill={t.major ? 'var(--ink-soft)' : 'var(--muted-2)'}
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                  letterSpacing="0.04em"
                >
                  {t.label}
                </text>
              </g>
            )
          })}

          {/* hover 竖线 */}
          {hover !== null && hovered ? (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.t}
              y2={PAD.t + innerH}
              stroke="var(--ink)"
              strokeWidth="1"
              opacity="0.32"
            />
          ) : null}

          <rect
            x={PAD.l}
            y={PAD.t}
            width={innerW}
            height={innerH}
            fill="transparent"
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
            onTouchStart={onTouch}
            onTouchMove={onTouch}
            style={{ touchAction: 'pan-y' }}
          />
        </svg>
      </div>

      {hovered ? (
        <div className="chart__tip" style={{ left: `${tipLeft}%`, top: Math.max(tipTop, 26) }}>
          <div className="chart__tip-title">
            {fmtDayShort(hovered.date)} · {fmtWeekday(hovered.date)}
          </div>
          <div className="chart__tip-row">
            <span>负荷</span>
            <strong>{hovered.load.toFixed(0)}</strong>
          </div>
          <div className="chart__tip-row">
            <span>ACWR</span>
            <strong>{hovered.acwrEwma === null ? '—' : hovered.acwrEwma.toFixed(2)}</strong>
          </div>
          <div className="chart__tip-row">
            <span>rolling</span>
            <strong>{hovered.acwrRolling === null ? '—' : hovered.acwrRolling.toFixed(2)}</strong>
          </div>
          {hovered.band ? (
            <div className="chart__tip-row">
              <span>95% 区间</span>
              <strong>
                {hovered.band[0].toFixed(2)}–{hovered.band[1].toFixed(2)}
              </strong>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="row" style={{ marginTop: 6 }}>
        <div className="legend">
          <span className="legend__item">
            <span className="legend__swatch" /> EWMA 主曲线
          </span>
          <span className="legend__item">
            <span className="legend__swatch legend__swatch--dash" /> rolling 对照
          </span>
          <span className="legend__item">
            <span className="legend__swatch legend__swatch--band" /> 95% 置信带
          </span>
        </div>
        <span className="spacer" />
        <button type="button" className="btn btn--quiet btn--sm" onClick={() => setShowTable((v) => !v)}>
          {showTable ? '收起数据表' : '数据表'}
        </button>
      </div>

      <div className="row row--wrap" style={{ marginTop: 8, gap: '6px 14px' }}>
        <span className="label">区间</span>
        <span className="legend__item">
          <span className="legend__swatch legend__swatch--low" /> 偏低 &lt; 0.8
        </span>
        <span className="legend__item">
          <span className="legend__swatch legend__swatch--good" /> 合理 0.8 – 1.3
        </span>
        <span className="legend__item">
          <span className="legend__swatch legend__swatch--warn" /> 偏高 1.3 – 1.5
        </span>
        <span className="legend__item">
          <span className="legend__swatch legend__swatch--risk" /> 高风险 &gt; 1.5
        </span>
      </div>

      {showTable ? (
        <div className="data-table">
          <table>
            <caption className="sr-only">急性慢性负荷比逐日数据</caption>
            <thead>
              <tr>
                <th scope="col">日期</th>
                <th scope="col">负荷</th>
                <th scope="col">ACWR</th>
                <th scope="col">rolling</th>
                <th scope="col">区间下</th>
                <th scope="col">区间上</th>
              </tr>
            </thead>
            <tbody>
              {data.slice(-28).map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  <td>{d.load.toFixed(0)}</td>
                  <td>{d.acwrEwma === null ? '—' : d.acwrEwma.toFixed(2)}</td>
                  <td>{d.acwrRolling === null ? '—' : d.acwrRolling.toFixed(2)}</td>
                  <td>{d.band ? d.band[0].toFixed(2) : '—'}</td>
                  <td>{d.band ? d.band[1].toFixed(2) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
