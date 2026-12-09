/** 首次进入 / 清空后的空态：导入引导（决策树）+ 示例入口 + 处理流程 */
import {
  ArrowRight,
  Download,
  FolderOpen,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import { useUI } from '../lib/ui'
import { useStore } from '../lib/store'
import { Chip, TrackArt } from './primitives'
import { GuideMini } from './ImportGuide'
import { useNavigate } from '../lib/useNavigate'

const STEPS = [
  {
    icon: UploadCloud,
    title: '导入',
    text: '手表导 FIT / TCX，手机 App 导 GPX，Keep / Nike 手工记一笔。',
  },
  {
    icon: HeartPulse,
    title: '合成负荷',
    text: '用心率储备与时长算 TRIMP，再滚出 7 天急性与 28 天慢性负荷。',
  },
  {
    icon: ShieldCheck,
    title: '给一个动词',
    text: '加量 / 维持 / 减量，附三条依据；不做诊断，也不生成训练计划。',
  },
]

export function EmptyState({ compact = false }: { compact?: boolean }) {
  const openImport = useUI((s) => s.openImport)
  const toast = useUI((s) => s.toast)
  const loadDemo = useStore((s) => s.loadDemo)
  const navigate = useNavigate()

  return (
    <section className="card" style={{ padding: compact ? '24px' : '32px' }}>
      <div className="empty">
        <TrackArt className="empty__art" />
        <div className="empty__title">导入你的跑步记录</div>
        <p className="empty__text">
          手表、手机 App 的记录都能导。不知道选哪种文件？按你记录的方式点一条——里面写了从哪导出、导出哪一个。
          数据只存在这台设备，不需要账号。
        </p>
        <div className="empty__actions">
          <button type="button" className="btn btn--primary" onClick={() => openImport('guide')}>
            <UploadCloud aria-hidden />
            导入我的跑步记录
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const n = loadDemo()
              if (n === 0) return
              toast(`已载入 ${n} 条示例数据（合成，仅用于演示）`, 'info')
              navigate({ name: 'today' })
            }}
          >
            <Sparkles aria-hidden />
            先看示例（30 秒）
          </button>
        </div>

        <div className="guide-mini-wrap">
          <div className="guide-mini__q">
            <span className="label">你平时怎么记录？</span>
            <span>点一条，直接看对应做法</span>
          </div>
          <GuideMini onPick={(p) => openImport('guide', p)} />
        </div>
      </div>

      <div className="pipeline">
        {STEPS.map((s, i) => (
          <div className="pipeline__item" key={s.title}>
            <span className="pipeline__n">0{i + 1}</span>
            <s.icon aria-hidden />
            <div className="pipeline__text">
              <strong>{s.title}</strong>
              <span>{s.text}</span>
            </div>
            {i < STEPS.length - 1 ? <ArrowRight className="pipeline__arrow" aria-hidden /> : null}
          </div>
        ))}
      </div>

      <div className="card__foot" style={{ marginTop: 16 }}>
        <Download width={13} height={13} aria-hidden />
        <span>示例文件是合成的，用来演示三种格式；真实分析请导入自己的记录。</span>
        <span className="spacer" />
        <a className="link" href="./samples/watch-original.fit" download>
          <FolderOpen aria-hidden /> 手表 FIT
        </a>
        <a className="link" href="./samples/route-only.gpx" download>
          <FolderOpen aria-hidden /> 只有轨迹 GPX
        </a>
        <a className="link" href="./samples/week-4-runs.csv" download>
          <FolderOpen aria-hidden /> 一周 CSV
        </a>
        <Chip tone="warn">合成示例</Chip>
      </div>
    </section>
  )
}
