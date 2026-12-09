/** 负荷：12 周柱状、单调性/应变、三模型对比、周表与导出 */
import { useMemo } from 'react'
import { Activity, BarChart3, Download, Gauge, Info, Layers, Table2, Waves } from 'lucide-react'
import type { Analysis } from '../lib/series'
import type { LoadModel } from '../lib/types'
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import { acwrLevel, acwrSeries } from '../lib/acwr'
import { coverageGate, modelVerdict } from '../lib/modelVerdict'
import { loadForModel } from '../lib/load'
import { pearson } from '../lib/math'
import { ACWR_LABEL, fmtDayShort, fmtDuration, fmtLoad, MODEL_LABEL, MODEL_NOTE } from '../lib/format'
import { weekLabel } from '../lib/date'
import { exportWeeklyCsv } from '../lib/export'
import { LoadBars } from '../components/LoadBars'
import { ModelSwitch } from '../components/WeekCard'
import { Sparkline } from '../components/Sparkline'
import { Chip, SectionHead, Stat, levelTone } from '../components/primitives'
import { EmptyState } from '../components/EmptyState'

const MODELS: LoadModel[] = ['banister', 'edwards', 'lucia']

export function LoadPage({ analysis }: { analysis: Analysis }) {
  const setModel = useStore((s) => s.setModel)
  const athlete = useStore((s) => s.athlete)
  const toast = useUI((s) => s.toast)

  const modelStats = useMemo(() => {
    const index = new Map(analysis.days.map((d, i) => [d.date, i]))
    return MODELS.map((m) => {
      const loads = analysis.days.map(() => 0)
      for (const a of analysis.analyses) {
        const l = loadForModel(a, m, athlete)
        if (l === null) continue
        const i = index.get(a.workout.date)
        if (i !== undefined) loads[i] = (loads[i] ?? 0) + l
      }
      const series = acwrSeries(loads, 0)
      const acwr = series.ewma[series.ewma.length - 1] ?? null
      return {
        model: m,
        acwr,
        total: loads.reduce((s, v) => s + v, 0),
        weekly: analysis.modelWeeks[m],
      }
    })
  }, [analysis, athlete])

  const baseline = modelStats[0]
  // 与首页共用同一组数据充分性门槛：无近期负荷、记录天数不足、或配速估算占比过半，都不给结论
  const gate = coverageGate(analysis.coverage)
  const ready = gate.ready
  // 估算占比过高时仍展示 ACWR 数字，但只作参考（与首页一致）
  const showAcwr = ready || gate.reason === 'estimated'
  const pacePct = Math.round(analysis.coverage.paceShare * 100)
  const acwrRef = analysis.decision.acwr
  const rows = modelStats.map((s) => ({
    ...s,
    r: s.model === 'banister' ? 1 : (pearson(s.weekly, baseline?.weekly ?? []) ?? null),
    verdict: modelVerdict(s.acwr, ready),
  }))

  const verdicts = new Set(rows.map((r) => r.verdict))
  const last = analysis.days[analysis.days.length - 1]
  const prevWeek = analysis.weeks[analysis.weeks.length - 2]

  if (!analysis.hasData) {
    return (
      <div className="page">
        <div className="section-head">
          <h1 className="section-head__title" style={{ fontFamily: 'var(--font-display)', fontSize: 24 }}>
            <BarChart3 aria-hidden />
            负荷
          </h1>
        </div>
        <EmptyState />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="records-head">
        <div>
          <h1>负荷</h1>
          <p className="records-head__meta">
            最近 12 周 · {MODEL_LABEL[analysis.model]} 模型 · 慢性负荷 {fmtLoad(last?.chronic ?? null)} 点/周
          </p>
        </div>
        <span className="spacer" />
        <ModelSwitch value={analysis.model} onChange={setModel} />
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => {
            exportWeeklyCsv(analysis)
            toast('已导出周报表 CSV（含 BOM，可直接用 Excel 打开）', 'success')
          }}
        >
          <Download aria-hidden />
          导出 CSV
        </button>
      </div>

      <div className="layout">
        <div className="span-3">
          <div className="card card--tight">
            <Stat
              icon={Gauge}
              label="本周负荷"
              large
              value={fmtLoad(analysis.current.load)}
              unit="点"
              delta={
                analysis.current.loadDeltaPct === null
                  ? undefined
                  : {
                      text: `${analysis.current.loadDeltaPct > 0 ? '+' : ''}${analysis.current.loadDeltaPct.toFixed(0)}%`,
                      dir: analysis.current.loadDeltaPct >= 0 ? 'up' : 'down',
                    }
              }
              hint="与上周同期比较（同一周几）"
            />
          </div>
        </div>
        <div className="span-3">
          <div className="card card--tight">
            <Stat
              icon={Activity}
              label="慢性负荷"
              large
              value={fmtLoad(last?.chronic ?? null)}
              unit="点/周"
              hint="28 天日均 × 7，ACWR 的分母"
            />
          </div>
        </div>
        <div className="span-3">
          <div className="card card--tight">
            <Stat
              icon={Waves}
              label="单调性 · 近 7 天"
              large
              value={analysis.monotony === null ? '—' : analysis.monotony.toFixed(2)}
              hint={
                analysis.monotony === null
                  ? analysis.monotonyUndefined
                    ? '7 天负荷完全一致，单调性无定义'
                    : '需要完整 7 天数据'
                  : analysis.monotony > 2
                    ? '> 2.0：每天强度接近，缺休息日'
                    : '负荷起伏正常'
              }
            />
          </div>
        </div>
        <div className="span-3">
          <div className="card card--tight">
            <Stat
              icon={Layers}
              label="应变 · 近 7 天"
              large
              value={analysis.strain === null ? '—' : Math.round(analysis.strain).toString()}
              hint="周总负荷 × 单调性；越高说明又累又单调"
            />
          </div>
        </div>

        <div className="span-12">
          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <BarChart3 aria-hidden />
                12 周负荷
              </h2>
              <span className="card__sub">柱高按周汇总；顶部红条表示该周 ACWR &gt; 1.5</span>
              <span className="card__actions">
                <Chip tone="cyan">{MODEL_LABEL[analysis.model]}</Chip>
              </span>
            </div>
            <LoadBars key={analysis.model} weeks={analysis.weeks.slice(-12)} height={260} />
            <div className="card__foot">
              <span>当前周 {weekLabel(analysis.current.start, analysis.current.end)} 标为橙色</span>
              <span className="footer__dot" />
              <span>
                上周 {prevWeek ? fmtLoad(prevWeek.load) : '—'} 点
                {analysis.current.loadDeltaPct !== null
                  ? ` · 较上周同期 ${analysis.current.loadDeltaPct > 0 ? '+' : ''}${analysis.current.loadDeltaPct.toFixed(0)}%`
                  : ''}
              </span>
            </div>
          </section>
        </div>

        <div className="span-12">
          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <Layers aria-hidden />
                三种模型，同一份数据
              </h2>
              <span className="card__sub">量纲不同，只比较形状与相关性</span>
              <span className="card__actions">
                {!ready ? (
                  <Chip tone="warn">
                    {gate.reason === 'estimated' ? `估算 ${pacePct}%，不给结论` : '数据不足，不给结论'}
                  </Chip>
                ) : verdicts.size > 1 ? (
                  <Chip tone="warn">结论对模型敏感</Chip>
                ) : (
                  <Chip tone="good">结论一致</Chip>
                )}
              </span>
            </div>

            <div className="table-wrap" tabIndex={0} role="region" aria-label="三模型对比表">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">模型</th>
                    <th scope="col">12 周总量</th>
                    <th scope="col">当前 ACWR</th>
                    <th scope="col">判定</th>
                    <th scope="col">与 Banister 相关 r</th>
                    <th scope="col">周负荷形状</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.model}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          {MODEL_LABEL[r.model]}
                          {r.model === analysis.model ? <Chip tone="cyan">当前</Chip> : null}
                        </span>
                        <span className="table__sub">{MODEL_NOTE[r.model]}</span>
                      </td>
                      <td className="num">{Math.round(r.total)}</td>
                      <td className="num">{!showAcwr || r.acwr === null ? '—' : r.acwr.toFixed(2)}</td>
                      <td>
                        <Chip tone={r.verdict === '数据不足' ? 'warn' : levelTone(acwrLevel(r.acwr))}>
                          {r.verdict}
                        </Chip>
                      </td>
                      <td className="num">
                        {!ready || r.model === 'banister' || r.r === null ? '—' : r.r.toFixed(3)}
                      </td>
                      <td>
                        <Sparkline
                          values={r.weekly.slice(-12)}
                          color={r.model === analysis.model ? 'var(--orange)' : 'var(--cyan)'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card__foot">
              <Info width={13} height={13} aria-hidden />
              <span>
                {!ready
                  ? gate.reason === 'estimated'
                    ? `配速估算负荷占 ${pacePct}%，超过一半；ACWR ${acwrRef === null ? '—' : acwrRef.toFixed(2)} 仅作参考，补 RPE 或心率后再看结论。`
                    : gate.reason === 'no-recent'
                      ? `近 7 天负荷为 ${Math.round(analysis.coverage.recent7Load)}，有记录 ${analysis.coverage.observedDays} 天；ACWR 会趋近 0，但这不等于「该加量」。先确认是计划休息还是缺记录。`
                      : `日历跨度 ${analysis.coverage.historyDays} 天，有记录 ${analysis.coverage.observedDays} 天；至少 8 天有记录才建立基线。`
                  : verdicts.size > 1
                    ? '当前负荷处在临界区：换一种加权方式就会改变结论，说明「加不加量」本身没有唯一答案，应结合体感与睡眠。'
                    : '三种模型给出同一个方向，说明当前负荷状态不依赖算法选择。'}
              </span>
            </div>
          </section>
        </div>

        <div className="span-12">
          <section className="card">
            <div className="card__head">
              <h2 className="card__title">
                <Table2 aria-hidden />
                周汇总
              </h2>
              <span className="card__sub">按周一到周日；ACWR 取该周末端值</span>
            </div>
            <div
              className="table-wrap"
              style={{ maxHeight: 420, overflow: 'auto' }}
              tabIndex={0}
              role="region"
              aria-label="周汇总表"
            >
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">周</th>
                    <th scope="col">负荷</th>
                    <th scope="col">时长</th>
                    <th scope="col">里程</th>
                    <th scope="col">次数</th>
                    <th scope="col">ACWR</th>
                    <th scope="col">等级</th>
                  </tr>
                </thead>
                <tbody>
                  {[...analysis.weeks].reverse().map((w) => (
                    <tr key={w.start}>
                      <td>
                        <span className="table__date">
                          {fmtDayShort(w.start)} – {fmtDayShort(w.end)}
                        </span>
                        {w.isCurrent ? <span className="table__sub">本周进行中</span> : null}
                      </td>
                      <td className="num">{fmtLoad(w.load)}</td>
                      <td className="num">{fmtDuration(w.minutes)}</td>
                      <td className="num">{w.distanceKm.toFixed(1)}</td>
                      <td className="num">{w.count}</td>
                      <td className="num">{w.acwr === null ? '—' : w.acwr.toFixed(2)}</td>
                      <td>
                        <Chip tone={levelTone(w.level)}>{ACWR_LABEL[w.level]}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <SectionHead icon={Info} title="口径说明" note="写论文时可直接引用" />
      <div className="layout">
        <div className="span-6">
          <div className="card card--tight">
            <h3 className="card__title" style={{ marginBottom: 8 }}>
              负荷
            </h3>
            <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.75 }}>
              Banister 用指数项放大高强度；Edwards 按 5 个区间停留时间 × 区间序号求和； Lucia 把三区分别按
              1/2/3 加权。三者共用同一份区间时间，只有 Banister 需要平均强度。
            </p>
          </div>
        </div>
        <div className="span-6">
          <div className="card card--tight">
            <h3 className="card__title" style={{ marginBottom: 8 }}>
              ACWR
            </h3>
            <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.75 }}>
              EWMA 用 α=2/(N+1) 逐日递推；rolling 为 7 天和 ÷（28 天和 ÷ 4）。 置信带对 28 天窗口做 1000 次
              bootstrap（固定随机种子，可复现），只反映慢性负荷的抽样不确定性。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
