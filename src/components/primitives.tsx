/** 共享的小组件：图标映射、标签、区块标题、统计块、空态插画 */
import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Cpu,
  FileSpreadsheet,
  FileText,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Info,
  Layers,
  MapPin,
  Route,
  ShieldCheck,
  Sparkles,
  Timer,
  Trophy,
  Upload,
  Waves,
  Zap,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { AcwrLevel, WorkoutSource, WorkoutType } from '../lib/types'
import { SOURCE_LABEL, TYPE_LABEL } from '../lib/format'

export type Tone = 'neutral' | 'good' | 'warn' | 'risk' | 'low' | 'cyan'

export const EVIDENCE_ICON: Record<string, LucideIcon> = {
  gauge: Gauge,
  wave: Waves,
  activity: Activity,
  layers: Layers,
  upload: Upload,
  shield: ShieldCheck,
  calendar: CalendarDays,
  heart: HeartPulse,
}

export function toneClass(tone: Tone): string {
  if (tone === 'good') return 'chip--good'
  if (tone === 'warn') return 'chip--warn'
  if (tone === 'risk') return 'chip--risk'
  if (tone === 'low') return 'chip--low'
  if (tone === 'cyan') return 'chip--cyan'
  return ''
}

export function Chip({
  children,
  tone = 'neutral',
  icon: Icon,
}: {
  children: ReactNode
  tone?: Tone
  icon?: LucideIcon
}) {
  return (
    <span className={`chip ${toneClass(tone)}`}>
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </span>
  )
}

export function levelTone(level: AcwrLevel): Tone {
  switch (level) {
    case 'optimal':
      return 'good'
    case 'high':
      return 'warn'
    case 'danger':
      return 'risk'
    case 'low':
      return 'low'
    default:
      return 'neutral'
  }
}

export function SectionHead({
  icon: Icon,
  title,
  note,
  action,
}: {
  icon: LucideIcon
  title: string
  note?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="section-head">
      <h2 className="section-head__title">
        <Icon aria-hidden />
        {title}
      </h2>
      {note ? <span className="section-head__note">{note}</span> : null}
      <span className="section-head__line" />
      {action}
    </div>
  )
}

export function Stat({
  icon: Icon,
  label,
  value,
  unit,
  delta,
  hint,
  wide,
  large,
}: {
  icon?: LucideIcon
  label: string
  value: ReactNode
  unit?: string
  delta?: { text: string; dir: 'up' | 'down' | 'flat' }
  hint?: string
  wide?: boolean
  large?: boolean
}) {
  return (
    <div className={`stat ${wide ? 'stat--wide' : ''}`}>
      <div className="stat__head">
        {Icon ? <Icon aria-hidden /> : null}
        <span>{label}</span>
      </div>
      <div className={`stat__value ${large ? 'stat__value--lg' : ''}`}>
        {value}
        {unit ? <span className="stat__unit">{unit}</span> : null}
        {delta ? (
          <span className={`stat__delta stat__delta--${delta.dir === 'down' ? 'down' : 'up'}`}>
            {delta.text}
          </span>
        ) : null}
      </div>
      {hint ? <div className="wstat__note">{hint}</div> : null}
    </div>
  )
}

const TYPE_ICON: Record<WorkoutType, LucideIcon> = {
  easy: Footprints,
  long: Route,
  tempo: Zap,
  interval: Flame,
  race: Trophy,
  other: Activity,
}

export function TypeLabel({ type, showIcon = true }: { type: WorkoutType; showIcon?: boolean }) {
  const Icon = TYPE_ICON[type]
  return (
    <span className="table__type">
      {showIcon ? <Icon className={`type-icon--${type}`} aria-hidden /> : null}
      {TYPE_LABEL[type] ?? type}
    </span>
  )
}

const SOURCE_ICON: Record<WorkoutSource, LucideIcon> = {
  fit: Cpu,
  gpx: MapPin,
  tcx: Route,
  csv: FileSpreadsheet,
  manual: FileText,
}

export function SourceBadge({ source }: { source: WorkoutSource }) {
  const Icon = SOURCE_ICON[source]
  return (
    <span className="badge-source" title={`来源：${SOURCE_LABEL[source]}`}>
      <Icon aria-hidden />
      {SOURCE_LABEL[source]}
    </span>
  )
}

/** 空态插画：跑道弧线 + 配速点，纯手写 SVG */
export function TrackArt({ className = 'empty__art' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 280 140" fill="none" aria-hidden>
      <defs>
        <linearGradient id="trackFade" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="currentColor" stopOpacity="0.55" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <g stroke="url(#trackFade)" strokeLinecap="round">
        <path d="M26 108c0-36 51-62 114-62s114 26 114 62" strokeWidth="1.8" />
        <path d="M48 114c0-28 41-48 92-48s92 20 92 48" strokeWidth="1.3" opacity="0.6" />
        <path d="M70 120c0-20 31-34 70-34s70 14 70 34" strokeWidth="1.1" opacity="0.32" />
      </g>
      <path d="M26 108h228" stroke="currentColor" strokeOpacity="0.28" strokeDasharray="2 6" />
      <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2">
        <path d="M26 108v7M83 108v7M140 108v7M197 108v7M254 108v7" />
      </g>
      <circle cx="186" cy="78" r="5.5" fill="currentColor" />
      <circle cx="186" cy="78" r="12" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx="186" cy="78" r="19" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.2" />
      <g stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round">
        <path d="M56 62v-10M70 56v-10M84 51v-10" />
      </g>
      <circle cx="56" cy="68" r="2.2" fill="currentColor" opacity="0.6" />
    </svg>
  )
}

/** 图表空态 */
export function ChartEmpty({ text }: { text: string }) {
  return (
    <div className="chart-empty">
      <Info aria-hidden />
      <span>{text}</span>
    </div>
  )
}

/** 顶部装饰：跑道弧线（用于卡片角落） */
export function LaneDeco({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 300 140" fill="none" aria-hidden preserveAspectRatio="none">
      <path
        d="M2 120C60 60 120 26 190 18c40-5 70 2 108 18"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.7"
      />
      <path
        d="M2 132C66 76 124 44 194 36c38-4 68 2 104 16"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.4"
      />
      <path d="M120 8v16M152 4v16M184 3v16M216 5v16" stroke="currentColor" strokeWidth="1" opacity="0.35" />
    </svg>
  )
}

/** 卡片角的「示波器」装饰线 */
export function PulseDeco({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 300 130" fill="none" aria-hidden preserveAspectRatio="none">
      <path
        d="M0 92h58l12-22 10 44 12-64 12 82 14-52 10 22 12-12h60l14-18 10 36 12-48 12 62 12-40h100"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** 免责声明条（所有训练建议旁必须可见） */
export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`decision__caveat ${compact ? '' : ''}`} style={{ marginTop: 0 }}>
      <AlertTriangle aria-hidden />
      <span>
        仅用于训练负荷参考，不构成医疗建议，也不能替代教练。若出现胸痛、眩晕或持续疲劳，请停止训练并就医。
      </span>
    </p>
  )
}

export function ArrowLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="link" onClick={onClick}>
      {children}
      <ArrowRight aria-hidden />
    </button>
  )
}

export const SPARK_ICON = Sparkles
export const TIMER_ICON = Timer
