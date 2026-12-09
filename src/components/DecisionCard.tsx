/** 首页大结论：一个动词 + 一句理由 + 三条依据 + 一个可执行建议 */
import { AlertTriangle, Info } from 'lucide-react'
import type { Decision, LoadModel } from '../lib/types'
import { ACWR_LABEL, MODEL_LABEL } from '../lib/format'
import { Chip, EVIDENCE_ICON, levelTone, PulseDeco } from './primitives'

const TONE_CLASS: Record<string, string> = {
  optimal: 'decision--good',
  high: 'decision--warn',
  danger: 'decision--risk',
  low: 'decision--neutral',
  unknown: 'decision--muted',
}

export function DecisionCard({
  decision,
  model,
  weekLabel,
  historyDays,
  observedDays,
  isDemo,
}: {
  decision: Decision
  model: LoadModel
  weekLabel: string
  historyDays: number
  observedDays: number
  isDemo: boolean
}) {
  const tone =
    decision.verdict === 'insufficient'
      ? 'decision--muted'
      : (TONE_CLASS[decision.level] ?? 'decision--neutral')
  return (
    <section className={`card decision ${tone}`} aria-labelledby="decision-verb">
      <PulseDeco className="decision__deco" />
      <div className="decision__top">
        <span className="label">本周决策</span>
        <Chip>{weekLabel}</Chip>
        {isDemo ? <Chip tone="warn">示例</Chip> : null}
        <span className="spacer" />
        <span className="label">
          {observedDays < historyDays
            ? `记录 ${observedDays} 天 · 跨度 ${historyDays} 天`
            : `基线 ${historyDays} 天`}
        </span>
      </div>

      <h1 className="decision__verb" id="decision-verb">
        <small>结论</small>
        {decision.verb}
      </h1>

      {decision.acwr !== null && decision.verdict !== 'insufficient' ? (
        <div className="decision__metric">
          <span className="decision__acwr">{decision.acwr.toFixed(2)}</span>
          <span className="decision__metric-label">急性/慢性负荷比（EWMA）</span>
          <Chip tone={levelTone(decision.level)}>{ACWR_LABEL[decision.level]}</Chip>
        </div>
      ) : null}

      <p className="decision__reason">{decision.reason}</p>

      <ul className="evidence">
        {decision.evidence.map((e, i) => {
          const Icon = EVIDENCE_ICON[e.icon] ?? Info
          return (
            <li className={`evidence__item evidence__item--${e.tone}`} key={i}>
              <Icon className="evidence__icon" aria-hidden />
              <span>{e.text}</span>
            </li>
          )
        })}
      </ul>

      {decision.action ? (
        <div className="decision__action">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 12h15M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{decision.action}</span>
        </div>
      ) : null}

      {decision.caveat ? (
        <p className="decision__caveat">
          <Info aria-hidden />
          <span>{decision.caveat}</span>
        </p>
      ) : null}

      <div className="decision__foot">
        <span className="mono">{MODEL_LABEL[model]} 模型</span>
        <span className="footer__dot" />
        <span>EWMA α7=2/8 · α28=2/29</span>
        <span className="spacer" />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AlertTriangle aria-hidden width={11} height={11} />
          仅作训练参考，不构成医疗建议
        </span>
      </div>
    </section>
  )
}
