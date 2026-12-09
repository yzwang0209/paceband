/**
 * 单次训练曲线：上「配速」下「心率」双面板，共享横轴与半程分界线。
 *
 * 为什么不用叠加双轴：跑步时配速与心率高度相关，两条线会贴在一起，
 * 叠加后既看不清配速变化，也看不出心率漂移。上下分面板各有独立刻度，
 * 读数更准，也更符合「先看配速、再看心率」的分析顺序。
 */
import { useMemo, useRef, useState } from 'react'
import type { Split } from '../lib/splits'
import { fmtPace } from '../lib/format'
import { useMeasure } from '../lib/useMeasure'

const PAD = { l: 50, r: 44, t: 18, b: 32 }
const GAP = 26

function nicePaceTicks(lo: number, hi: number): number[] {
  const range = hi - lo
  const step = range <= 15 ? 5 : range <= 40 ? 10 : range <= 80 ? 15 : 20
  const start = Math.ceil(lo / step) * step
  const out: number[] = []
  for (let v = start; v <= hi + 0.001; v += step) out.push(v)
  return out.slice(0, 5)
}

function niceHrTicks(lo: number, hi: number): number[] {
  const range = hi - lo
  const step = range <= 25 ? 5 : range <= 60 ? 10 : 20
  const start = Math.ceil(lo / step) * step
  const out: number[] = []
  for (let v = start; v <= hi + 0.001; v += step) out.push(v)
  return out.slice(0, 5)
}

export function SplitChart({
  splits,
  method,
  totalKm,
}: {
  splits: Split[]
  method: 'samples' | 'average'
  totalKm: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useMeasure(ref)
  const [hover, setHover] = useState<number | null>(null)

  const w = Math.max(width || 680, 320)
  const height = w < 460 ? 250 : 300
  const innerW = w - PAD.l - PAD.r
  const innerH = height - PAD.t - PAD.b
  const paceH = Math.round(innerH * 0.55)
  const hrTop = PAD.t + paceH + GAP
  const hrH = innerH - paceH - GAP
  const paceBottom = PAD.t + paceH

  const stats = useMemo(() => {
    const paces = splits.map((s) => s.pace)
    const hrs = splits.map((s) => s.avgHr).filter((x): x is number => x !== null)
    const pMin = Math.min(...paces)
    const pMax = Math.max(...paces)
    const pad = Math.max(6, (pMax - pMin) * 0.2)
    const hMin = hrs.length > 0 ? Math.min(...hrs) : 120
    const hMax = hrs.length > 0 ? Math.max(...hrs) : 180
    return {
      pLo: pMin - pad,
      pHi: pMax + pad,
      hLo: hMin - Math.max(4, (hMax - hMin) * 0.18),
      hHi: hMax + Math.max(4, (hMax - hMin) * 0.18),
      hasHr: hrs.length > 0,
    }
  }, [splits])

  let acc = 0
  const points = splits.map((s) => {
    const mid = acc + s.km / 2
    acc += s.km
    return { ...s, mid }
  })
  const total = Math.max(totalKm, acc)

  const x = (km: number) => PAD.l + (km / total) * innerW
  const yPace = (p: number) => PAD.t + ((p - stats.pLo) / Math.max(1, stats.pHi - stats.pLo)) * paceH
  const yHr = (h: number) => hrTop + (1 - (h - stats.hLo) / Math.max(1, stats.hHi - stats.hLo)) * hrH

  const pacePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.mid).toFixed(1)} ${yPace(p.pace).toFixed(1)}`)
    .join('')
  const hrPts = points.filter((p) => p.avgHr !== null)
  const hrPath = hrPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.mid).toFixed(1)} ${yHr(p.avgHr!).toFixed(1)}`)
    .join('')
  const hrArea =
    hrPts.length > 1
      ? `${hrPath}L${x(hrPts[hrPts.length - 1]!.mid).toFixed(1)} ${hrTop + hrH}L${x(hrPts[0]!.mid).toFixed(1)} ${hrTop + hrH}Z`
      : ''
  const paceArea =
    points.length > 1
      ? `${pacePath}L${x(points[points.length - 1]!.mid).toFixed(1)} ${paceBottom}L${x(points[0]!.mid).toFixed(1)} ${paceBottom}Z`
      : ''

  const paceTicks = nicePaceTicks(stats.pLo, stats.pHi)
  const hrTicks = niceHrTicks(stats.hLo, stats.hHi)
  const halfKm = total / 2
  const hovered = hover !== null ? points[hover] : null

  const kmStep = total <= 5 ? 1 : total <= 12 ? 2 : total <= 26 ? 5 : 10
  const kmTicks: number[] = []
  for (let km = 0; km <= total + 0.001; km += kmStep) kmTicks.push(km)

  if (splits.length === 0) {
    return <div className="chart-empty">这次训练没有可用于分段的距离数据。</div>
  }

  return (
    <div className="chart" ref={ref}>
      <svg
        viewBox={`0 0 ${w} ${height}`}
        height={height}
        role="img"
        aria-label="每公里配速与心率，上下分面板"
      >
        <defs>
          <linearGradient id="paceArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--cyan)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--cyan)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hrArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--orange)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--orange)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* 面板标签 */}
        <g fontFamily="var(--font-mono)" fontSize="12" letterSpacing="0.1em">
          <text x={PAD.l} y={PAD.t - 5} fill="var(--muted-2)">
            PACE / 配速
          </text>
          {stats.hasHr ? (
            <text x={PAD.l} y={hrTop - 5} fill="var(--muted-2)">
              HR / 心率
            </text>
          ) : null}
        </g>

        {/* 配速面板 */}
        {paceTicks.map((p) => (
          <g key={`p${p}`}>
            <line
              x1={PAD.l}
              x2={w - PAD.r}
              y1={yPace(p)}
              y2={yPace(p)}
              stroke="var(--line)"
              strokeDasharray="1 4"
            />
            <text
              x={PAD.l - 7}
              y={yPace(p) + 3.5}
              textAnchor="end"
              fill="var(--muted-2)"
              fontSize="12"
              fontFamily="var(--font-mono)"
            >
              {fmtPace(p)}
            </text>
          </g>
        ))}
        {paceArea ? <path d={paceArea} fill="url(#paceArea)" /> : null}
        <path d={pacePath} fill="none" stroke="var(--cyan)" strokeWidth="1.8" strokeLinejoin="round" />

        {/* 心率为空时提示 */}
        {!stats.hasHr ? (
          <text x={w / 2} y={hrTop + hrH / 2} textAnchor="middle" fill="var(--muted-2)" fontSize="12">
            这次记录没有心率采样
          </text>
        ) : (
          <>
            {hrTicks.map((h) => (
              <g key={`h${h}`}>
                <line
                  x1={PAD.l}
                  x2={w - PAD.r}
                  y1={yHr(h)}
                  y2={yHr(h)}
                  stroke="var(--line)"
                  strokeDasharray="1 4"
                />
                <text
                  x={w - PAD.r + 7}
                  y={yHr(h) + 3.5}
                  fill="var(--orange)"
                  opacity="0.75"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                >
                  {Math.round(h)}
                </text>
              </g>
            ))}
            {hrArea ? <path d={hrArea} fill="url(#hrArea)" /> : null}
            <path d={hrPath} fill="none" stroke="var(--orange)" strokeWidth="1.6" strokeLinejoin="round" />
          </>
        )}

        {/* 半程分界 */}
        <line
          x1={x(halfKm)}
          x2={x(halfKm)}
          y1={PAD.t}
          y2={PAD.t + innerH}
          stroke="var(--ink)"
          strokeWidth="1"
          strokeDasharray="3 5"
          opacity="0.26"
        />
        <text
          x={x(halfKm) - 5}
          y={PAD.t + 9}
          textAnchor="end"
          fill="var(--muted)"
          fontSize="12"
          fontFamily="var(--font-mono)"
        >
          半程
        </text>

        {/* 横轴 */}
        <line x1={PAD.l} x2={w - PAD.r} y1={PAD.t + innerH} y2={PAD.t + innerH} stroke="var(--line-strong)" />
        {kmTicks.map((km) => (
          <g key={km}>
            <line
              x1={x(km)}
              x2={x(km)}
              y1={PAD.t + innerH}
              y2={PAD.t + innerH + 4}
              stroke="var(--line-strong)"
            />
            <text
              x={x(km)}
              y={PAD.t + innerH + 16}
              textAnchor="middle"
              fill="var(--muted-2)"
              fontSize="12"
              fontFamily="var(--font-mono)"
            >
              {km}
            </text>
          </g>
        ))}

        {hover !== null && hovered ? (
          <line
            x1={x(hovered.mid)}
            x2={x(hovered.mid)}
            y1={PAD.t}
            y2={PAD.t + innerH}
            stroke="var(--ink)"
            strokeWidth="1"
            opacity="0.28"
          />
        ) : null}

        <rect
          x={PAD.l}
          y={PAD.t}
          width={innerW}
          height={innerH}
          fill="transparent"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
            setHover(Math.min(points.length - 1, Math.floor(ratio * points.length)))
          }}
          onMouseLeave={() => setHover(null)}
          onTouchStart={(e) => {
            const touch = e.touches[0]
            if (!touch) return
            const rect = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width))
            setHover(Math.min(points.length - 1, Math.floor(ratio * points.length)))
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0]
            if (!touch) return
            const rect = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width))
            setHover(Math.min(points.length - 1, Math.floor(ratio * points.length)))
          }}
          style={{ touchAction: 'pan-y' }}
        />
      </svg>

      {hovered ? (
        <div
          className="chart__tip"
          style={{ left: `${(x(hovered.mid) / w) * 100}%`, top: Math.max(yPace(hovered.pace), 30) }}
        >
          <div className="chart__tip-title">第 {hovered.index} 公里</div>
          <div className="chart__tip-row">
            <span>配速</span>
            <strong>{fmtPace(hovered.pace)}</strong>
          </div>
          {hovered.avgHr !== null ? (
            <div className="chart__tip-row">
              <span>心率</span>
              <strong>{Math.round(hovered.avgHr)} bpm</strong>
            </div>
          ) : null}
          {hovered.avgCadence !== null ? (
            <div className="chart__tip-row">
              <span>步频</span>
              <strong>{Math.round(hovered.avgCadence)}</strong>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 12 }}>
        <div className="legend">
          <span className="legend__item">
            <span className="legend__swatch" /> 配速（越高越快）
          </span>
          {stats.hasHr ? (
            <span className="legend__item">
              <span className="legend__swatch" style={{ background: 'var(--orange)' }} /> 心率
            </span>
          ) : null}
        </div>
        {method === 'average' ? <span className="chart-flag">按平均配速均分 · 无采样数据</span> : null}
      </div>
    </div>
  )
}
