/** 本周侧栏：总负荷、环比、关键指标、近 7 天条、明细弹层 */
import { useState } from 'react'
import { Activity, ArrowRight, CalendarDays, Footprints, HeartPulse, Timer, X } from 'lucide-react'
import type { Analysis } from '../lib/series'
import {
  ACWR_LABEL,
  fmtDayShort,
  fmtHr,
  fmtKm,
  fmtLoad,
  fmtMinutesShort,
  fmtPace,
  fmtPct,
  fmtWeekdayShort,
  MODEL_LABEL,
} from '../lib/format'
import { weekLabel } from '../lib/date'
import { Chip, levelTone } from './primitives'
import { decouplingLabel } from '../lib/decoupling'

export function WeekCard({ analysis, onOpenRecords }: { analysis: Analysis; onOpenRecords: () => void }) {
  const [open, setOpen] = useState(false)
  const { current, last7, decision } = analysis
  const last = last7[last7.length - 1]
  const maxLoad = Math.max(...last7.map((d) => d.load), 1)
  const decoupling = analysis.latestDecoupling
  const latest = analysis.analyses[0]
  const latestPace =
    latest && latest.workout.distanceKm !== null && latest.workout.distanceKm > 0.2
      ? (latest.workout.durationMin * 60) / latest.workout.distanceKm
      : null
  const latestHr = latest?.workout.avgHr ?? null
  const latestLabel = decoupling
    ? '最近解耦'
    : latestPace !== null
      ? '最近配速'
      : latestHr !== null
        ? '最近心率'
        : '本周训练'
  const LatestIcon = decoupling
    ? HeartPulse
    : latestPace !== null
      ? Activity
      : latestHr !== null
        ? HeartPulse
        : Footprints

  return (
    <section className="card card--tight" aria-labelledby="week-title">
      <div className="card__head card__head--tight">
        <h2 className="card__title" id="week-title">
          <CalendarDays aria-hidden />
          本周
        </h2>
        <span className="card__sub">{weekLabel(current.start, current.end)}</span>
        <span className="card__actions">
          {decision.acwr !== null ? (
            <Chip tone={levelTone(decision.level)}>{ACWR_LABEL[decision.level]}</Chip>
          ) : null}
        </span>
      </div>

      <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
        <span className="big-load">{fmtLoad(current.load)}</span>
        <span className="label" style={{ paddingBottom: 6 }}>
          负荷点
        </span>
        <span className="spacer" />
        {current.loadDeltaPct !== null ? (
          <Chip tone={current.loadDeltaPct > 25 ? 'warn' : 'neutral'}>
            {current.loadDeltaPct > 0 ? '+' : ''}
            {current.loadDeltaPct.toFixed(0)}% 较上周同期
          </Chip>
        ) : (
          <Chip>下周起可对比</Chip>
        )}
      </div>

      <div className="stat-grid" style={{ marginTop: 14 }}>
        <div className="stat">
          <div className="stat__head">
            <Footprints aria-hidden />
            本周训练
          </div>
          <div className="stat__value">
            {current.count}
            <span className="stat__unit">次</span>
            <span className="stat__unit" style={{ marginLeft: 2 }}>
              · 质量课 {current.qualityCount}
            </span>
          </div>
        </div>
        <div className="stat">
          <div className="stat__head">
            <Timer aria-hidden />
            时长
          </div>
          <div className="stat__value">
            {Math.round(current.minutes)}
            <span className="stat__unit">min</span>
          </div>
        </div>
        <div className="stat">
          <div className="stat__head">
            <Activity aria-hidden />
            里程
          </div>
          <div className="stat__value">
            {fmtKm(current.distanceKm, 1)}
            <span className="stat__unit">km</span>
          </div>
        </div>
        <div className="stat">
          <div className="stat__head">
            <LatestIcon aria-hidden />
            {latestLabel}
          </div>
          <div
            className="stat__value"
            style={{ color: decoupling && decoupling.decouplingPct > 5 ? 'var(--amber)' : undefined }}
          >
            {decoupling
              ? fmtPct(decoupling.decouplingPct, 1)
              : latestPace !== null
                ? fmtPace(latestPace)
                : latestHr !== null
                  ? fmtHr(latestHr)
                  : current.count}
          </div>
          <div className="wstat__note">
            {decoupling
              ? decouplingLabel(decoupling.decouplingPct)
              : latestPace !== null
                ? `${fmtKm(latest?.workout.distanceKm ?? null, 1)} km`
                : latestHr !== null
                  ? 'bpm'
                  : '次'}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="label">近 7 天负荷</span>
          <span className="spacer" />
          <span className="label mono">{last ? fmtDayShort(last.date) : ''}</span>
        </div>
        <div className="weekstrip">
          {last7.map((d) => {
            const h = d.load > 0 ? Math.max(8, (d.load / maxLoad) * 56) : 0
            return (
              <div
                className={`weekstrip__day ${d.date === last?.date ? 'weekstrip__day--today' : ''} ${
                  d.load <= 0 ? 'weekstrip__day--empty' : ''
                }`}
                key={d.date}
                title={`${d.date} · 负荷 ${Math.round(d.load)} · ${d.count} 次`}
              >
                <div className="weekstrip__bar" style={{ height: h }} />
                <span className="weekstrip__label">{fmtWeekdayShort(d.date)}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card__foot">
        <button type="button" className="link" onClick={() => setOpen(true)}>
          查看 7 天明细
          <ArrowRight aria-hidden />
        </button>
        <span className="spacer" />
        <span style={{ fontSize: 12, color: 'var(--muted-2)' }}>ACWR 用滚动 7 天，与自然周不同</span>
      </div>

      {open ? (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <div className="modal" role="dialog" aria-modal="true" aria-label="近 7 天明细">
            <div className="modal__panel">
              <div className="modal__head">
                <div>
                  <div className="modal__title">近 7 天明细</div>
                  <div className="modal__sub">
                    负荷按 {MODEL_LABEL[analysis.model]} 模型计算；ACWR 取当天收盘值
                  </div>
                </div>
                <span className="spacer" />
                <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="关闭">
                  <X aria-hidden />
                </button>
              </div>
              <div className="modal__body">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">日期</th>
                        <th scope="col">次数</th>
                        <th scope="col">时长</th>
                        <th scope="col">负荷</th>
                        <th scope="col">ACWR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {last7.map((d) => (
                        <tr key={d.date}>
                          <td>
                            <span className="table__date">{fmtDayShort(d.date)}</span>
                            <span className="table__sub">周{fmtWeekdayShort(d.date)}</span>
                          </td>
                          <td className="num">{d.count}</td>
                          <td className="num">{d.minutes > 0 ? fmtMinutesShort(d.minutes) : '—'}</td>
                          <td className="num">{Math.round(d.load)}</td>
                          <td className="num">{d.acwrEwma === null ? '—' : d.acwrEwma.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal__foot">
                <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenRecords}>
                  全部记录
                  <ArrowRight aria-hidden />
                </button>
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setOpen(false)}>
                  关闭
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  )
}

/** 模型切换：三个文字按钮 + 选中下划线 */
export function ModelSwitch({
  value,
  onChange,
  note,
}: {
  value: Analysis['model']
  onChange: (m: Analysis['model']) => void
  note?: boolean
}) {
  const models: { key: Analysis['model']; label: string }[] = [
    { key: 'banister', label: 'Banister' },
    { key: 'edwards', label: 'Edwards' },
    { key: 'lucia', label: 'Lucia' },
  ]
  return (
    <div>
      <div className="model-switch" role="group" aria-label="负荷模型">
        {models.map((m) => (
          <button
            key={m.key}
            type="button"
            className={value === m.key ? 'is-active' : ''}
            aria-pressed={value === m.key}
            onClick={() => onChange(m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>
      {note ? (
        <p className="model-note">三种模型的量纲不同，只比较相对变化。切换后所有曲线与结论同步重算。</p>
      ) : null}
    </div>
  )
}

/** 小徽标：是否含心率 */
export function HrFlag({ hasHr, estimated }: { hasHr: boolean; estimated: boolean }) {
  if (!hasHr) return <Chip tone="warn">无心率 · 估算</Chip>
  if (estimated) return <Chip tone="warn">估算负荷</Chip>
  return <Chip tone="good">心率</Chip>
}
