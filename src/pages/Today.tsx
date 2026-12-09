/** 今日：一个动词 + 证据，不做仪表盘堆叠 */
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Gauge,
  HeartPulse,
  Layers,
  ListFilter,
  Waves,
} from 'lucide-react'
import type { Analysis } from '../lib/series'
import type { Route } from '../lib/router'
import { ACWR_LABEL, fmtDayShort, fmtLoad, MODEL_LABEL } from '../lib/format'
import { addDays, weekLabel } from '../lib/date'
import { acwrRange, MIN_DAYS_FOR_ACWR } from '../lib/acwr'
import { useUI } from '../lib/ui'
import { DecisionCard } from '../components/DecisionCard'
import { SessionInsightCard } from '../components/SessionInsightCard'
import { WeekCard } from '../components/WeekCard'
import { AcwrChart } from '../components/AcwrChart'
import { ZoneStrip, ZoneRows, PiNote } from '../components/ZoneBar'
import { WorkoutTable } from '../components/WorkoutTable'
import { PredictionCard } from '../components/PredictionCard'
import { EmptyState } from '../components/EmptyState'
import { Chip, SectionHead, levelTone } from '../components/primitives'

export function TodayPage({
  analysis,
  navigate,
  isDemo,
}: {
  analysis: Analysis
  navigate: (r: Route) => void
  isDemo: boolean
}) {
  const openImport = useUI((s) => s.openImport)

  if (!analysis.hasData) {
    return (
      <div className="page">
        <div className="records-head">
          <div>
            <h1>今日</h1>
            <p className="records-head__meta">手表、手机 App、手工都能导 · 文件不离开浏览器</p>
          </div>
        </div>
        <EmptyState />
      </div>
    )
  }

  const last = analysis.days[analysis.days.length - 1]
  const current = analysis.current
  const week = weekLabel(current.start, current.end)
  const early = analysis.coverage.historyDays < MIN_DAYS_FOR_ACWR
  const zoneHrShare = analysis.coverage.zoneHrShare
  const estimatedZones = zoneHrShare < 0.8
  const zoneLabel = zoneHrShare < 0.5 ? '估算区间' : '部分估算'
  const countByDate = new Map(analysis.days.map((d) => [d.date, d.count]))
  const coverageDays = Array.from({ length: 28 }, (_, i) => addDays(analysis.asOf, i - 27))
  const coveredDays = coverageDays.filter((d) => (countByDate.get(d) ?? 0) > 0).length

  return (
    <div className="page">
      <div className="layout">
        <div className="span-hero">
          {early ? (
            <SessionInsightCard analysis={analysis} navigate={navigate} />
          ) : (
            <DecisionCard
              decision={analysis.decision}
              model={analysis.model}
              weekLabel={week}
              historyDays={analysis.coverage.historyDays}
              observedDays={analysis.coverage.observedDays}
              isDemo={isDemo}
            />
          )}
        </div>
        <div className="span-side">
          <WeekCard analysis={analysis} onOpenRecords={() => navigate({ name: 'records' })} />
        </div>

        <div className="span-chart">
          {early ? (
            <section className="card card--unlock" aria-labelledby="unlock-title">
              <div className="card__head">
                <h2 className="card__title" id="unlock-title">
                  <Waves aria-hidden />
                  基线进度
                </h2>
                <span className="card__sub">ACWR 需要 21 天</span>
                <span className="card__actions">
                  <Chip tone="warn">待解锁</Chip>
                </span>
              </div>

              <div className="coverage-grid" aria-hidden>
                {coverageDays.map((d) => {
                  const on = (countByDate.get(d) ?? 0) > 0
                  return (
                    <span
                      key={d}
                      className={`coverage-cell ${on ? 'is-on' : ''} ${d === analysis.asOf ? 'is-today' : ''}`}
                      title={`${d} · ${on ? '有记录' : '无记录'}`}
                    />
                  )
                })}
              </div>

              <p className="field__hint" style={{ marginTop: 10 }}>
                {coveredDays < 8
                  ? `近 28 天只有 ${coveredDays} 天记录；先补到每周 2–3 次，再等基线。`
                  : `近 28 天有 ${coveredDays} 天记录；再记录 ${Math.max(0, MIN_DAYS_FOR_ACWR - analysis.coverage.observedDays)} 天（有训练）就能算急性/慢性比。`}
              </p>

              <div className="card__foot">
                <span>先看单次，再等基线</span>
                <span className="spacer" />
                <button type="button" className="link" onClick={() => openImport('files')}>
                  导入历史数据
                </button>
              </div>
            </section>
          ) : (
            <section className="card" aria-labelledby="acwr-title">
              <div className="card__head">
                <h2 className="card__title" id="acwr-title">
                  <Waves aria-hidden />
                  急性 / 慢性负荷比
                </h2>
                <span className="card__sub">滚动 7 / 28 天 · 阴影为 95% 区间</span>
                <span className="card__actions">
                  <Chip tone={levelTone(analysis.decision.level)}>{ACWR_LABEL[analysis.decision.level]}</Chip>
                </span>
              </div>

              <AcwrChart key={analysis.model} days={analysis.days} />

              <div className="card__foot">
                <span className="mono">7 天 {fmtLoad(last?.acute ?? null)}</span>
                <span className="footer__dot" />
                <span className="mono">28 天日均×7 {fmtLoad(last?.chronic ?? null)}</span>
                <span className="footer__dot" />
                <span>合理区间 {acwrRange('optimal')}</span>
                {analysis.coverage.paceShare > 0.5 ? (
                  <>
                    <span className="footer__dot" />
                    <span>配速估算 {Math.round(analysis.coverage.paceShare * 100)}%，比值仅供参考</span>
                  </>
                ) : null}
                <span className="spacer" />
                <button type="button" className="link" onClick={() => navigate({ name: 'load' })}>
                  负荷与模型
                  <ArrowRight aria-hidden />
                </button>
              </div>
            </section>
          )}
        </div>

        <div className="span-zones">
          <section className="card" aria-labelledby="zones-title">
            <div className="card__head">
              <h2 className="card__title" id="zones-title">
                <Layers aria-hidden />
                强度分布
              </h2>
              <span className="card__sub">近 7 天</span>
              <span className="card__actions">
                {estimatedZones ? <Chip tone="warn">{zoneLabel}</Chip> : null}
              </span>
            </div>

            <ZoneStrip triple={analysis.triple7} onSelect={(zone) => navigate({ name: 'records', zone })} />
            <div style={{ marginTop: 10 }}>
              <ZoneRows zones={analysis.zone7} />
            </div>
            {estimatedZones ? (
              <p className="field__hint" style={{ marginTop: 8 }}>
                {zoneHrShare >= 0.5
                  ? '部分区间来自 RPE / 配速估算；补心率后可看完整实测分布。'
                  : analysis.coverage.rpeZoneShare > 0.5
                    ? '区间按 RPE 估算；补心率后可看实测分布与极化指数。'
                    : '无心率记录按配速估算强度；补一个 RPE 或导入带心率的文件后，区间与极化指数才有意义。'}
              </p>
            ) : (
              <PiNote pi={analysis.pi7} />
            )}
            <div className="card__foot">
              <span>低 = Z1+Z2 · 中 = Z3 · 高 = Z4+Z5（%HRR）</span>
            </div>
          </section>
        </div>

        <div className="span-7">
          <section className="card" aria-labelledby="recent-title">
            <div className="card__head">
              <h2 className="card__title" id="recent-title">
                <Activity aria-hidden />
                最近训练
              </h2>
              <span className="card__sub">按日期倒序</span>
              <span className="card__actions">
                <button type="button" className="link" onClick={() => navigate({ name: 'records' })}>
                  全部 {analysis.workouts.length} 条
                  <ArrowRight aria-hidden />
                </button>
              </span>
            </div>
            <WorkoutTable
              analyses={analysis.analyses.slice(0, 6)}
              compact
              onOpen={(id) => navigate({ name: 'workout', id })}
            />
            <div className="record-cards">
              {analysis.analyses.slice(0, 6).map((a) => (
                <button
                  type="button"
                  key={a.workout.id}
                  className="record-card"
                  onClick={() => navigate({ name: 'workout', id: a.workout.id })}
                  style={{ textAlign: 'left' }}
                >
                  <span className="record-card__top">
                    <span className="record-card__date">{fmtDayShort(a.workout.date)}</span>
                    <Chip>
                      {a.workout.type === 'easy'
                        ? '轻松跑'
                        : a.workout.type === 'long'
                          ? '长距离'
                          : a.workout.type === 'tempo'
                            ? '节奏跑'
                            : a.workout.type === 'interval'
                              ? '间歇'
                              : a.workout.type === 'race'
                                ? '比赛'
                                : '其他'}
                    </Chip>
                  </span>
                  <span className="record-card__load">
                    {fmtLoad(a.load)}
                    <small>LOAD</small>
                  </span>
                  <span className="record-card__stats">
                    <span>
                      {a.workout.distanceKm === null ? '—' : `${a.workout.distanceKm.toFixed(2)} km`}
                    </span>
                    <span>{Math.round(a.workout.durationMin)} min</span>
                    <span>{a.workout.avgHr === null ? '无心率' : `${Math.round(a.workout.avgHr)} bpm`}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="card__foot">
              <CalendarDays width={13} height={13} aria-hidden />
              <span>
                训练 {analysis.totals.count} 次 · 累计 {Math.round(analysis.totals.distanceKm)} km
              </span>
              <span className="spacer" />
              <span className="mono">{MODEL_LABEL[analysis.model]}</span>
            </div>
          </section>
        </div>

        <div className="span-5">
          <PredictionCard analysis={analysis} />
        </div>
      </div>

      <SectionHead
        icon={BarChart3}
        title="为什么是这个结论"
        note="三条依据分别回答：练得够不够、歇得够不够、结构对不对"
        action={
          <button type="button" className="link" onClick={() => navigate({ name: 'about' })}>
            方法与局限
            <ArrowRight aria-hidden />
          </button>
        }
      />

      <div className="layout">
        <div className="span-4">
          <div className="card card--tight">
            <div className="stat__head" style={{ marginBottom: 8 }}>
              <Gauge aria-hidden />
              01 负荷是否超速
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
              同样 10 公里，慢跑和节奏跑对身体的刺激差一倍。ACWR 把最近 7 天与 28 天放在同一个尺度上，
              回答「最近是不是加得太快」。
            </p>
            <div className="card__foot" style={{ marginTop: 10 }}>
              <span className="mono">急性 {fmtLoad(last?.acute ?? null)}</span>
              <span className="footer__dot" />
              <span className="mono">慢性 {fmtLoad(last?.chronic ?? null)}</span>
            </div>
          </div>
        </div>
        <div className="span-4">
          <div className="card card--tight">
            <div className="stat__head" style={{ marginBottom: 8 }}>
              <HeartPulse aria-hidden />
              02 是不是每天都一样
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
              单调性 = 7 天负荷均值 ÷ 标准差。高于 2.0 说明每天刺激接近，缺休息日； 应变把「总量 ×
              单调性」合成一个数。
            </p>
            <div className="card__foot" style={{ marginTop: 10 }}>
              <span className="mono">
                单调性 {analysis.monotony === null ? '—' : analysis.monotony.toFixed(2)}
              </span>
              <span className="footer__dot" />
              <span className="mono">
                应变 {analysis.strain === null ? '—' : Math.round(analysis.strain)}
              </span>
            </div>
          </div>
        </div>
        <div className="span-4">
          <div className="card card--tight">
            <div className="stat__head" style={{ marginBottom: 8 }}>
              <ListFilter aria-hidden />
              03 结构对不对
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
              强度分布与有氧解耦回答「练得对不对称」：全是中等强度会卡在灰色地带；
              长距离后半程掉速说明耐力或配速控制还有空间。
            </p>
            <div className="card__foot" style={{ marginTop: 10 }}>
              <span className="mono">PI {analysis.pi7 === null ? '—' : analysis.pi7.toFixed(0)}</span>
              <span className="footer__dot" />
              <span className="mono">
                解耦{' '}
                {analysis.latestDecoupling ? `${analysis.latestDecoupling.decouplingPct.toFixed(1)}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
