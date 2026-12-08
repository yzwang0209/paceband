/** 成绩预测：Riegel 1.06 与保守指数 1.10 并列，避免只给一个漂亮数字 */
import { Info, Timer, TrendingUp, Trophy } from 'lucide-react'
import type { Analysis } from '../lib/series'
import { fmtDayShort, fmtDuration, fmtPace } from '../lib/format'
import { equivalentTime } from '../lib/predict'
import { Chip } from './primitives'

export function PredictionCard({ analysis }: { analysis: Analysis }) {
  const p = analysis.prediction

  return (
    <section className="card" aria-labelledby="predict-title">
      <div className="card__head">
        <h2 className="card__title" id="predict-title">
          <Trophy aria-hidden />
          成绩预测
        </h2>
        <span className="card__sub">Riegel</span>
        <span className="card__actions">
          <Chip tone="warn">粗略估计</Chip>
        </span>
      </div>

      {p === null ? (
        <div className="chart-empty" style={{ minHeight: 150 }}>
          <Timer aria-hidden />
          <span>
            需要一次 5–10 km 的尽力跑作基准。
            <br />
            <span style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
              有基准后会用 T₂ = T₁ × (D₂/D₁)^1.06 推算半马与全马。
            </span>
          </span>
        </div>
      ) : (
        <>
          <div className="row" style={{ alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span className="label">基准</span>
            <span className="mono" style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
              {fmtDayShort(p.baseDate)} · {p.baseDistanceKm.toFixed(2)} km · {fmtDuration(p.baseDurationMin)}
            </span>
            <span className="spacer" />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              等效 5K {fmtDuration(p.equivalent5kSec / 60)}
            </span>
          </div>

          <div className="stat-grid" style={{ marginTop: 12 }}>
            <div className="stat">
              <div className="stat__head">
                <TrendingUp aria-hidden />
                半程马拉松
              </div>
              <div className="stat__value">
                {fmtDuration(p.halfSec / 60)}
                <span className="stat__unit">{fmtPace(p.halfPaceSec)}/km</span>
              </div>
            </div>
            <div className="stat">
              <div className="stat__head">
                <TrendingUp aria-hidden />
                马拉松
              </div>
              <div className="stat__value">
                {fmtDuration(p.fullSec / 60)}
                <span className="stat__unit">{fmtPace(p.fullPaceSec)}/km</span>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="row">
              <span className="label">指数敏感度（半马）</span>
              <span className="spacer" />
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>
                指数越小，预测越乐观
              </span>
            </div>
            <div className="sens">
              <div className="sens__track" />
              <span className="sens__dot sens__dot--cyan" />
              <span className="sens__dot sens__dot--orange" />
            </div>
            <div className="sens__labels">
              <div>
                <span className="sens__key">1.10</span>
                <strong>{fmtDuration(p.halfConservativeSec / 60)}</strong>
                <small>保守</small>
              </div>
              <div className="right">
                <span className="sens__key">1.06</span>
                <strong>{fmtDuration(p.halfSec / 60)}</strong>
                <small>Riegel</small>
              </div>
            </div>
            <p className="field__hint" style={{ marginTop: 10 }}>
              耐力基础不足时 1.06 会偏乐观；两条之间的区间比单个数字更值得参考。
            </p>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="label" style={{ marginBottom: 4 }}>
              各距离对照
            </div>
            <table className="predict-table">
              <thead>
                <tr>
                  <th scope="col">距离</th>
                  <th scope="col">Riegel 1.06</th>
                  <th scope="col">保守 1.10</th>
                  <th scope="col">配速</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: '5K', km: 5 },
                  { label: '10K', km: 10 },
                  { label: '半马', km: 21.0975 },
                  { label: '全马', km: 42.195 },
                ].map((row) => {
                  const fast = equivalentTime(p.equivalent5kSec, 5, row.km, 1.06)
                  const slow = equivalentTime(p.equivalent5kSec, 5, row.km, 1.1)
                  return (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td>
                        <strong>{fmtDuration(fast / 60)}</strong>
                      </td>
                      <td>{fmtDuration(slow / 60)}</td>
                      <td>{fmtPace(fast / row.km)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="card__foot" style={{ marginTop: 12 }}>
            <Info width={13} height={13} aria-hidden />
            <span>
              当前慢性负荷 {Math.round(analysis.days[analysis.days.length - 1]?.chronic ?? 0)} 点/周；
              预测假设你已具备与目标距离匹配的耐力，不构成比赛目标。
            </span>
          </div>
        </>
      )}
    </section>
  )
}
