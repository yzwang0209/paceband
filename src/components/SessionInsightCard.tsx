/** 基线不足时的首页主卡：先把「这次练了什么」说清楚，再告诉用户还差什么 */
import { useState } from 'react'
import { Activity, ArrowRight, CalendarDays, Gauge, Route as RouteIcon, Timer } from 'lucide-react'
import type { Analysis } from '../lib/series'
import type { Route } from '../lib/router'
import { buildSessionInsight } from '../lib/insight'
import { MIN_DAYS_FOR_ACWR } from '../lib/acwr'
import { fmtDayCn, fmtDuration, fmtKm, fmtLoad, fmtPace, fmtWeekday, MODEL_LABEL } from '../lib/format'
import { rpeLabel } from '../lib/rpe'
import { useUI } from '../lib/ui'
import { SourceBadge, TypeLabel } from './primitives'
import { RpePicker } from './RpePicker'

export function SessionInsightCard({
  analysis,
  navigate,
}: {
  analysis: Analysis
  navigate: (r: Route) => void
}) {
  const insight = buildSessionInsight(analysis)
  const openImport = useUI((s) => s.openImport)
  const [editingRpe, setEditingRpe] = useState(false)
  if (!insight) return null

  const a = insight.latest
  const w = a.workout
  const pace = w.distanceKm !== null && w.distanceKm > 0.2 ? (w.durationMin * 60) / w.distanceKm : null
  const progress = Math.min(100, (insight.unlock.days / 28) * 100)

  const milestone = (label: string, target: number, remaining: number) => {
    const done = remaining === 0
    return (
      <div className={`unlock__row ${done ? 'is-done' : ''}`} key={label}>
        <span className={`unlock__dot ${done ? 'unlock__dot--done' : ''}`} />
        <span className="unlock__label">{label}</span>
        <span className="spacer" />
        <span className="unlock__meta">{done ? '已解锁' : `还差 ${remaining} 天`}</span>
        <span className="unlock__target">{target} 天</span>
      </div>
    )
  }

  return (
    <section className="card session-card" aria-labelledby="session-title">
      <div className="card__head">
        <h2 className="card__title" id="session-title">
          <Activity aria-hidden />
          本次训练
        </h2>
        <span className="card__sub">
          {fmtDayCn(w.date)} · {fmtWeekday(w.date)}
        </span>
        <span className="card__actions">
          <SourceBadge source={w.source} />
          <TypeLabel type={w.type} />
        </span>
      </div>

      <div className="session-stats">
        <div className="session-stat">
          <div className="session-stat__label">
            <RouteIcon aria-hidden />
            距离
          </div>
          <div className="session-stat__value">
            {fmtKm(w.distanceKm)}
            <small>km</small>
          </div>
          <div className="session-stat__note">
            {w.elevationGainM !== null ? `爬升 ${Math.round(w.elevationGainM)} m` : '无爬升数据'}
          </div>
        </div>
        <div className="session-stat">
          <div className="session-stat__label">
            <Timer aria-hidden />
            时长
          </div>
          <div className="session-stat__value">{fmtDuration(w.durationMin)}</div>
          <div className="session-stat__note">含热身与放松</div>
        </div>
        <div className="session-stat">
          <div className="session-stat__label">
            <Gauge aria-hidden />
            平均配速
          </div>
          <div className="session-stat__value">{fmtPace(pace)}</div>
          <div className="session-stat__note">
            {a.gap?.gapPace != null && pace !== null && Math.abs(a.gap.gapPace - pace) > 1
              ? `GAP ${fmtPace(a.gap.gapPace)}`
              : '每公里'}
          </div>
        </div>
        <div className="session-stat">
          <div className="session-stat__label">
            <CalendarDays aria-hidden />
            负荷
          </div>
          <div className="session-stat__value">{fmtLoad(a.load)}</div>
          <div className="session-stat__note">
            {a.loadBasis === 'hr'
              ? '心率计算'
              : a.loadBasis === 'rpe'
                ? 'RPE 估算'
                : a.loadBasis === 'pace'
                  ? '配速估算'
                  : '不可用'}
          </div>
        </div>
      </div>

      <p className="session-read">
        <strong>{insight.headline}。</strong>
        {insight.detail}
      </p>
      {insight.pacing ? <p className="session-pacing">{insight.pacing}</p> : null}
      {insight.needsDistance ? <p className="session-pacing">这条记录没有距离，无法算配速与分段。</p> : null}

      {insight.needsRpe || editingRpe ? (
        <RpePicker workout={w} onSelect={() => setEditingRpe(false)} />
      ) : null}
      {!w.hasHr && w.rpe !== null && !editingRpe ? (
        <p className="session-pacing">
          RPE {w.rpe}（{rpeLabel(w.rpe)}）·{' '}
          <button type="button" className="link" onClick={() => setEditingRpe(true)}>
            修改
          </button>
        </p>
      ) : null}

      <div className="unlock">
        <div className="unlock__head">
          <span className="label">数据解锁</span>
          <span className="unlock__meta">已记录 {insight.unlock.days} 天 · 慢性负荷窗口 28 天</span>
        </div>
        <div className="unlock__bar" aria-hidden>
          <i style={{ width: `${progress}%` }} />
        </div>
        <div className="unlock__rows">
          {milestone('单次解读', 1, 0)}
          {milestone('近 7 天趋势', 7, insight.unlock.to7)}
          {milestone('ACWR 决策', 21, insight.unlock.to21)}
          {milestone('置信带与单调性', 28, insight.unlock.to28)}
        </div>
      </div>

      <div className="card__foot">
        <span className="mono">{MODEL_LABEL[analysis.model]} 模型</span>
        <span className="footer__dot" />
        <span>{analysis.coverage.historyDays < MIN_DAYS_FOR_ACWR ? '先看单次，再等基线' : '基线已足'}</span>
        <span className="spacer" />
        <button type="button" className="link" onClick={() => openImport('files')}>
          导入历史数据
        </button>
        <button type="button" className="link" onClick={() => navigate({ name: 'workout', id: w.id })}>
          查看本次分析
          <ArrowRight aria-hidden />
        </button>
      </div>
    </section>
  )
}
