/** 单次训练：双轴曲线、分段表、解耦、区间时间与数据来源 */
import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  Footprints,
  Gauge,
  HeartPulse,
  Info,
  Route as RouteIcon,
  Timer,
  Trash2,
  TrendingDown,
  Waves,
  X,
} from 'lucide-react'
import type { Analysis } from '../lib/series'
import type { Route } from '../lib/router'
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import { buildSplits, halfComparison } from '../lib/splits'
import { decoupling, decouplingLabel } from '../lib/decoupling'
import { fmtDayCn, fmtDuration, fmtHr, fmtKm, fmtLoad, fmtPace, fmtWeekday, MODEL_LABEL } from '../lib/format'
import { exportSplitsCsv } from '../lib/export'
import { SplitChart } from '../components/SplitChart'
import { ZoneRows } from '../components/ZoneBar'
import { RpePicker } from '../components/RpePicker'
import { Chip, SourceBadge, TypeLabel } from '../components/primitives'

export function WorkoutPage({
  analysis,
  id,
  navigate,
}: {
  analysis: Analysis
  id: string
  navigate: (r: Route) => void
}) {
  const a = analysis.byId[id]
  const removeWorkouts = useStore((s) => s.removeWorkouts)
  const toast = useUI((s) => s.toast)
  const [confirm, setConfirm] = useState(false)

  const splits = useMemo(() => (a ? buildSplits(a.workout) : null), [a])
  const deco = useMemo(() => (a ? decoupling(a.workout) : null), [a])
  const halves = useMemo(() => (splits ? halfComparison(splits.splits) : null), [splits])

  if (!a) {
    return (
      <div className="page">
        <div className="card">
          <div className="chart-empty">
            <Info aria-hidden />
            <span>找不到这条记录，可能已经被删除。</span>
            <button type="button" className="btn btn--sm" onClick={() => navigate({ name: 'records' })}>
              返回记录
            </button>
          </div>
        </div>
      </div>
    )
  }

  const w = a.workout
  const pace = w.distanceKm && w.distanceKm > 0.2 ? (w.durationMin * 60) / w.distanceKm : null
  const zoneTotal = a.zones ? a.zones.z1 + a.zones.z2 + a.zones.z3 + a.zones.z4 + a.zones.z5 : 0
  const confText =
    a.loadConfidence === 'high'
      ? '高'
      : a.loadConfidence === 'medium'
        ? '中'
        : a.loadConfidence === 'low'
          ? '低'
          : '—'
  const hasGap =
    a.gap !== null &&
    (splits?.splits.some((s) => s.gapPace !== null && s.pace !== null && Math.abs(s.gapPace - s.pace) > 1) ??
      false)

  return (
    <div className="page">
      <button
        type="button"
        className="btn btn--quiet btn--sm"
        onClick={() => navigate({ name: 'records' })}
        style={{ marginBottom: 12 }}
      >
        <ArrowLeft aria-hidden />
        记录
      </button>

      <div className="workout-head">
        <div className="workout-head__main">
          <div className="workout-head__date">
            {fmtDayCn(w.date)} · {fmtWeekday(w.date)}
          </div>
          <h1>
            <TypeLabel type={w.type} />
            <span
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--muted)', fontWeight: 400 }}
            >
              {w.title ?? ''}
            </span>
          </h1>
          <div className="row row--wrap" style={{ marginTop: 10, gap: 8 }}>
            <SourceBadge source={w.source} />
            {w.hasHr ? (
              <Chip tone="good">心率</Chip>
            ) : w.rpe !== null ? (
              <Chip tone="warn">RPE {w.rpe} · 估算</Chip>
            ) : (
              <Chip tone="warn">无心率 · 配速估算</Chip>
            )}
            {a.loadConfidence !== 'none' ? (
              <Chip
                tone={a.loadConfidence === 'high' ? 'good' : a.loadConfidence === 'medium' ? 'cyan' : 'warn'}
              >
                负荷置信 {confText}
              </Chip>
            ) : null}
            {w.samples ? <Chip>{w.samples.length} 个采样点</Chip> : <Chip>无采样</Chip>}
            <Chip tone="cyan">{MODEL_LABEL[analysis.model]}</Chip>
          </div>
        </div>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => {
            if (!splits) {
              toast('没有分段数据可导出', 'warn')
              return
            }
            exportSplitsCsv(w.date, splits.splits, { date: w.date, type: w.type, durationMin: w.durationMin })
            toast('已导出分段 CSV', 'success')
          }}
        >
          <Download aria-hidden />
          分段 CSV
        </button>
        <button type="button" className="btn btn--sm btn--danger" onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden />
          删除
        </button>
      </div>

      <div className="workout-stats">
        <div className="wstat">
          <div className="wstat__label">
            <RouteIcon aria-hidden />
            距离
          </div>
          <div className="wstat__value">
            {fmtKm(w.distanceKm)}
            <small>km</small>
          </div>
          <div className="wstat__note">
            {w.distanceKm === null ? '文件未提供' : `${(w.distanceKm * 1000).toFixed(0)} m`}
            {w.elevationGainM !== null ? ` · 爬升 ${Math.round(w.elevationGainM)} m` : ''}
          </div>
        </div>
        <div className="wstat">
          <div className="wstat__label">
            <Timer aria-hidden />
            时长
          </div>
          <div className="wstat__value">{fmtDuration(w.durationMin)}</div>
          <div className="wstat__note">含热身与放松</div>
        </div>
        <div className="wstat">
          <div className="wstat__label">
            <Gauge aria-hidden />
            平均配速
          </div>
          <div className="wstat__value">{fmtPace(pace)}</div>
          <div className="wstat__note">
            {a.gap?.gapPace !== null &&
            a.gap?.gapPace !== undefined &&
            pace !== null &&
            Math.abs(a.gap.gapPace - pace) > 1
              ? `GAP ${fmtPace(a.gap.gapPace)}`
              : '每公里'}
          </div>
        </div>
        <div className="wstat">
          <div className="wstat__label">
            <HeartPulse aria-hidden />
            平均心率
          </div>
          <div className="wstat__value">
            {fmtHr(w.avgHr)}
            <small>bpm</small>
          </div>
          <div className="wstat__note">最高 {fmtHr(w.maxHr)}</div>
        </div>
        <div className="wstat">
          <div className="wstat__label">
            <Waves aria-hidden />
            负荷
          </div>
          <div className="wstat__value">{fmtLoad(a.load)}</div>
          <div className="wstat__note">
            {a.loadBasis === 'hr' && a.avgPct !== null
              ? `平均 ${(a.avgPct * 100).toFixed(0)}% HRR · 置信${confText}`
              : a.loadBasis === 'rpe' && a.estimatedIntensity !== null
                ? `RPE ${w.rpe} → ${(a.estimatedIntensity * 100).toFixed(0)}% HRR · 置信${confText}`
                : a.loadBasis === 'pace' && a.estimatedIntensity !== null
                  ? `按 ${(a.estimatedIntensity * 100).toFixed(0)}% HRR 估算 · 置信${confText}`
                  : '—'}
          </div>
        </div>
      </div>

      {!w.hasHr ? <RpePicker workout={w} /> : null}

      <div className="layout">
        <div className="span-12">
          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <Gauge aria-hidden />
                配速与心率
              </h2>
              <span className="card__sub">
                {splits?.method === 'samples' ? '按每公里切分 · 采样积分距离' : '按平均配速推算'}
              </span>
              <span className="card__actions">
                {splits?.calibrationPct !== null && splits !== null ? (
                  <Chip tone={Math.abs(splits.calibrationPct) > 3 ? 'warn' : 'neutral'}>
                    距离校准 {splits.calibrationPct > 0 ? '+' : ''}
                    {splits.calibrationPct}%
                  </Chip>
                ) : null}
              </span>
            </div>
            {splits ? (
              <SplitChart splits={splits.splits} method={splits.method} totalKm={splits.totalKm} />
            ) : (
              <div className="chart-empty">没有距离数据，无法生成配速曲线。</div>
            )}
            {halves ? (
              <div className="card__foot">
                <span className="mono">前半 {fmtPace(halves.first)}</span>
                <span className="footer__dot" />
                <span className="mono">后半 {fmtPace(halves.second)}</span>
                <span className="footer__dot" />
                <span>
                  后半程{halves.deltaPct >= 0 ? '慢' : '快'} {Math.abs(halves.deltaPct).toFixed(1)}%
                </span>
              </div>
            ) : null}
          </section>
        </div>

        <div className="span-7">
          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <Footprints aria-hidden />
                分段
              </h2>
              <span className="card__sub">{splits ? `${splits.splits.length} 段` : '无'}</span>
            </div>
            {splits ? (
              <div
                className="table-wrap split-table"
                style={{ maxHeight: 380, overflow: 'auto' }}
                tabIndex={0}
                role="region"
                aria-label="每公里分段表"
              >
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">公里</th>
                      <th scope="col">用时</th>
                      <th scope="col">配速</th>
                      {hasGap ? <th scope="col">GAP</th> : null}
                      {w.hasHr ? <th scope="col">心率</th> : null}
                      <th scope="col">步频</th>
                      <th scope="col">相对</th>
                    </tr>
                  </thead>
                  <tbody>
                    {splits.splits.map((s) => {
                      const avg = splits.splits.reduce((x, y) => x + y.pace, 0) / splits.splits.length
                      const slow = s.pace > avg * 1.02
                      const width = Math.min(100, Math.max(12, (s.pace / avg) * 62))
                      return (
                        <tr key={s.index}>
                          <td className="num">{s.index}</td>
                          <td className="num">{fmtDuration(s.durationSec / 60)}</td>
                          <td className="num">{fmtPace(s.pace)}</td>
                          {hasGap ? <td className="num">{fmtPace(s.gapPace)}</td> : null}
                          {w.hasHr ? (
                            <td className="num">{s.avgHr === null ? '—' : Math.round(s.avgHr)}</td>
                          ) : null}
                          <td className="num">{s.avgCadence === null ? '—' : Math.round(s.avgCadence)}</td>
                          <td>
                            <div className={`split-bar ${slow ? 'split-bar--slow' : ''}`}>
                              <i style={{ width: `${width}%` }} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="chart-empty">没有分段。</div>
            )}
          </section>
        </div>

        <div className="span-5">
          <section className="card" style={{ marginBottom: 16 }}>
            <div className="card__head">
              <h2 className="card__title">
                <TrendingDown aria-hidden />
                有氧解耦
              </h2>
              <span className="card__sub">Pa:HR drift</span>
              {deco?.gradeAdjusted ? <Chip tone="cyan">GAP 修正</Chip> : null}
            </div>
            {deco ? (
              <>
                <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
                  <span
                    className="big-load"
                    style={{ fontSize: 38, color: deco.decouplingPct > 5 ? 'var(--amber)' : 'var(--green)' }}
                  >
                    {deco.decouplingPct.toFixed(1)}%
                  </span>
                  <Chip tone={deco.decouplingPct > 5 ? 'warn' : 'good'}>
                    {decouplingLabel(deco.decouplingPct)}
                  </Chip>
                </div>
                <div className="decouple-grid" style={{ marginTop: 14 }}>
                  <div className="decouple-cell">
                    <div className="decouple-cell__label">前半程 EF</div>
                    <div className="decouple-cell__value">{deco.efFirst.toFixed(4)}</div>
                  </div>
                  <div className="decouple-cell">
                    <div className="decouple-cell__label">后半程 EF</div>
                    <div className="decouple-cell__value">{deco.efSecond.toFixed(4)}</div>
                  </div>
                  <div className="decouple-cell">
                    <div className="decouple-cell__label">心率漂移</div>
                    <div className="decouple-cell__value">
                      {deco.hrDriftPct > 0 ? '+' : ''}
                      {deco.hrDriftPct.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div className="half-bar">
                  <div className="half-bar__half">前半 {fmtPace(1000 / deco.speedFirst)}</div>
                  <div className="half-bar__half">后半 {fmtPace(1000 / deco.speedSecond)}</div>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.7 }}>
                  {deco.gradeAdjusted ? '已用 GAP 速度抵消坡度影响；' : ''}
                  后半程心率{deco.hrDriftPct >= 0 ? '升高' : '降低'} {Math.abs(deco.hrDriftPct).toFixed(1)}
                  %，配速
                  {deco.speedChangePct <= 0 ? '下降' : '提升'} {Math.abs(deco.speedChangePct).toFixed(1)}%，
                  {deco.decouplingPct > 5
                    ? '属于效率下降的典型表现：可能有氧耐力不足、起步偏快或补水不足。'
                    : '前后半程基本稳定，说明当前配速在可控范围内。'}
                </p>
              </>
            ) : (
              <div className="chart-empty" style={{ minHeight: 140 }}>
                <span>
                  不满足计算条件。
                  <br />
                  <span style={{ fontSize: 12 }}>
                    需要：时长 ≥ 40 分钟、类型为轻松/长距离/节奏、前后半程各有 ≥ 8 分钟的心率与速度采样。
                  </span>
                </span>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <Waves aria-hidden />
                区间时间
              </h2>
              <span className="card__sub">{zoneTotal > 0 ? `${Math.round(zoneTotal)} 分钟` : '无'}</span>
            </div>
            {a.zones ? (
              <ZoneRows zones={a.zones} />
            ) : (
              <div className="chart-empty">无心率，无法划分区间。</div>
            )}
            <div className="card__foot">
              <span>
                {a.loadBasis === 'pace' || a.loadBasis === 'rpe' ? '估算区间' : '按采样积分'} · %HRR
              </span>
              <span className="spacer" />
              <span className="mono">{MODEL_LABEL[analysis.model]}</span>
            </div>
          </section>
        </div>
      </div>

      <div className="card card--tight" style={{ marginTop: 16 }}>
        <div className="row row--wrap" style={{ gap: 12, fontSize: 12 }}>
          <CalendarDays width={13} height={13} aria-hidden />
          <span className="muted">导入于 {new Date(w.importedAt).toLocaleString('zh-CN')}</span>
          <span className="footer__dot" />
          <span className="muted">
            起跑{' '}
            {w.startAt
              ? new Date(w.startAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
              : '未记录'}
          </span>
          {a.kcal !== null ? (
            <>
              <span className="footer__dot" />
              <span className="muted">能量约 {a.kcal} kcal（按体重估算，不影响加量建议）</span>
            </>
          ) : null}
          {w.note ? (
            <>
              <span className="footer__dot" />
              <span className="muted">{w.note}</span>
            </>
          ) : null}
        </div>
      </div>

      {confirm ? (
        <>
          <div className="scrim" onClick={() => setConfirm(false)} />
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal__panel" style={{ maxWidth: 420 }}>
              <div className="modal__head">
                <div>
                  <div className="modal__title">删除这条记录？</div>
                  <div className="modal__sub">
                    {fmtDayCn(w.date)} · {fmtKm(w.distanceKm)} km · 删除后所有指标会重算
                  </div>
                </div>
                <span className="spacer" />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setConfirm(false)}
                  aria-label="关闭"
                >
                  <X aria-hidden />
                </button>
              </div>
              <div className="modal__foot">
                <button type="button" className="btn btn--ghost" onClick={() => setConfirm(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => {
                    removeWorkouts([w.id])
                    toast('已删除 1 条记录', 'success')
                    navigate({ name: 'records' })
                  }}
                >
                  <Trash2 aria-hidden />
                  确认删除
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
