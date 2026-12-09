/**
 * 导入引导：用「你用什么记录」的决策树替代格式清单
 *
 * 设计取舍：
 * - 品牌导出路径随 App 版本变化，所以只写已确认的（Garmin Connect 网页版、Strava 网页版），
 *   其余标「待实测」并给方向，绝不编步骤；找不到入口一律落到「手工记一笔」。
 * - Keep / Nike 这类没有文件导出的 App 受众很大，单独给一条路径和「照抄哪 4 个数字」的清单，
 *   而不是让用户在格式说明里找不到自己。
 */
import {
  ArrowRight,
  CheckCircle2,
  CircleSlash,
  ClipboardList,
  FileDown,
  Info,
  Smartphone,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  Watch,
  type LucideIcon,
} from 'lucide-react'
import type { GuidePath } from '../lib/ui'
import { Chip } from './primitives'

type Tone = 'good' | 'warn' | 'low' | 'cyan'

interface Leaf {
  path: GuidePath
  label: string
  badge?: { text: string; tone: Tone }
}

interface Root {
  icon: LucideIcon
  label: string
  /** 品牌提示只做 title，不占布局：放在节点里会把行高撑成三行，树就散了 */
  hint: string
  leaves: Leaf[]
}

export const GUIDE_ROOTS: Root[] = [
  {
    icon: Watch,
    label: '手表',
    hint: 'Garmin / Coros / 华为 / Apple Watch',
    leaves: [{ path: 'watch', label: '厂商网页版导出 FIT / TCX', badge: { text: '首选', tone: 'good' } }],
  },
  {
    icon: Smartphone,
    label: '手机 App',
    hint: 'Strava / 悦跑圈 / Keep / Nike',
    leaves: [
      {
        path: 'app-web',
        label: '有网页版（Strava / 悦跑圈）→ 导出 GPX',
        badge: { text: '次选', tone: 'cyan' },
      },
      {
        path: 'app-manual',
        label: '没有导出（Keep / Nike）→ 手工记一笔',
        badge: { text: '兜底', tone: 'warn' },
      },
    ],
  },
  {
    icon: CircleSlash,
    label: '没有记录',
    hint: '刚下载，还没有任何数据',
    leaves: [{ path: 'none', label: '先看示例，再决定', badge: { text: '30 秒', tone: 'low' } }],
  },
]

/** 迷你树里的叶子文案：根节点已写了「手表 / 手机 App」，这里不再重复主语 */
export const GUIDE_SHORT: Record<GuidePath, string> = {
  watch: '厂商网页版导出 FIT / TCX',
  'app-web': '有网页版 → 导出 GPX',
  'app-manual': '没有导出 → 手工记一笔',
  none: '先看示例，再决定',
}

interface Detail {
  title: string
  lead: string
  steps: string[]
  brands?: { text: string; state: 'ok' | 'todo' | 'none' }[]
  note?: string
  warn?: string
  cta: { label: string; icon: LucideIcon; action: 'files' | 'manual' | 'demo' }
}

const DETAIL: Record<GuidePath, Detail> = {
  watch: {
    title: '用手表记录：从厂商网页版导出 FIT / TCX',
    lead: 'FIT 与 TCX 都是手表的原始格式，含逐秒心率、步频、配速与海拔，导入后能算有氧解耦和分段配速。FIT 优先，找不到就选 TCX。',
    steps: [
      '电脑浏览器打开 connect.garmin.com，登录你同步手表用的账号',
      '左侧「活动」→ 点开要导入的那次跑步',
      '右上角「⋯」→「导出到 FIT」；没有 FIT 时选 TCX',
    ],
    brands: [
      { text: 'Garmin Connect', state: 'ok' },
      { text: 'Coros', state: 'todo' },
      { text: '华为运动健康', state: 'todo' },
      { text: 'Apple Watch', state: 'todo' },
    ],
    note: 'Coros / 华为 / 小米：在网页版或云端找「导出」；手机 App 里的「分享」多半只给图片或链接。Apple Watch 的健康 App 不直接导出 FIT，需要第三方工具（如 HealthFit）转出，或用手工记一笔。',
    cta: { label: '选择 FIT / TCX 文件', icon: UploadCloud, action: 'files' },
  },
  'app-web': {
    title: '手机 App（有网页版）：导出 GPX / TCX',
    lead: 'GPX 是轨迹文件，通常不含心率；有 TCX 时优先 TCX，它一般带距离与时间。原记录如果有心率带，导出时优先找 FIT。',
    steps: ['电脑打开 strava.com，登录后进入「我的活动」', '打开要导入的那次跑步', '右侧「⋯」→「导出 GPX」'],
    brands: [
      { text: 'Strava', state: 'ok' },
      { text: '悦跑圈', state: 'todo' },
      { text: '咕咚', state: 'todo' },
    ],
    note: '悦跑圈 / 咕咚 / 华为运动健康：先在 App 内找「分享 / 导出」；如果只能分享图片或链接，就用手工记一笔。GPX 没有心率时，导入后按配速估算强度。',
    cta: { label: '选择 GPX 文件', icon: UploadCloud, action: 'files' },
  },
  'app-manual': {
    title: 'Keep / Nike 这类没有文件导出：手工记一笔',
    lead: 'Keep、Nike Run Club 目前不提供可解析的训练文件——分享出来的是图片或链接，不是数据。这不是文件坏了。',
    steps: [
      '打开 Keep 的跑步详情页，照抄三个数字：日期、时长、距离',
      '配了手环或心率带的话，再抄第四个数字：平均心率；没有就留空',
      '点「手工记一笔」，30 秒填完，负荷照算',
    ],
    brands: [
      { text: 'Keep', state: 'none' },
      { text: 'Nike Run Club', state: 'none' },
    ],
    note: '如果你同时用手表或 Apple 健康记录，优先从那边导出：心率更全，还能算有氧解耦。',
    cta: { label: '手工记一笔', icon: ClipboardList, action: 'manual' },
  },
  none: {
    title: '还没有记录：先看示例',
    lead: '载入 12 周合成数据，30 秒看完整个分析流程，再决定要不要导入自己的记录。',
    steps: [
      '点下面的按钮载入示例',
      '看「今日」的结论与 ACWR 曲线',
      '顶栏「清除示例」可随时清空，不会和你的数据混在一起',
    ],
    note: '示例数据只存在这台设备的浏览器里，不上传、也不需要账号。',
    cta: { label: '载入示例数据（12 周）', icon: Sparkles, action: 'demo' },
  },
}

const FORMATS = [
  { ext: 'FIT', text: '手表原始记录，含心率、步频与海拔', tone: 'good' as const },
  { ext: 'TCX', text: '手表/手机 XML，含距离与轨迹点', tone: 'good' as const },
  { ext: 'GPX', text: '轨迹文件，可能没有心率', tone: 'cyan' as const },
  { ext: 'CSV', text: '表格，一行一次训练', tone: 'warn' as const },
]

export function ImportGuide({
  path,
  onPath,
  onFiles,
  onManual,
  onDemo,
}: {
  path: GuidePath
  onPath: (p: GuidePath) => void
  onFiles: () => void
  onManual: () => void
  onDemo: () => void
}) {
  const detail = DETAIL[path]
  const DetailIcon = detail.cta.icon

  const runCta = () => {
    if (detail.cta.action === 'files') onFiles()
    else if (detail.cta.action === 'manual') onManual()
    else onDemo()
  }

  return (
    <div className="guide">
      <div className="guide__tree">
        <div className="guide__q">
          <span className="label">你平时怎么记录？</span>
          <span className="guide__q-note">选一条，右边给出对应做法</span>
        </div>

        <div className="tree" role="group" aria-label="按记录方式选择导入路径">
          {GUIDE_ROOTS.map((root) => {
            const active = root.leaves.some((l) => l.path === path)
            const RootIcon = root.icon
            return (
              <div
                className={`tree__row ${root.leaves.length > 1 ? 'tree__row--branch' : ''}`}
                key={root.label}
              >
                <button
                  type="button"
                  className={`tree__node ${active ? 'is-active' : ''}`}
                  onClick={() => onPath(root.leaves[0]!.path)}
                  aria-pressed={active}
                  title={root.hint}
                >
                  <RootIcon aria-hidden />
                  <strong>{root.label}</strong>
                </button>

                <div className={`tree__leafs ${root.leaves.length > 1 ? 'tree__leafs--branch' : ''}`}>
                  {root.leaves.map((leaf) => {
                    const isActive = leaf.path === path
                    return (
                      <button
                        type="button"
                        key={leaf.path}
                        className={`tree__leaf ${isActive ? 'is-active' : ''}`}
                        onClick={() => onPath(leaf.path)}
                        aria-pressed={isActive}
                      >
                        <span className="tree__leaf-text">{leaf.label}</span>
                        {leaf.badge ? <Chip tone={leaf.badge.tone}>{leaf.badge.text}</Chip> : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        <p className="guide__version">菜单路径以 2026-11 版本为准；找不到对应入口，就直接用手工记一笔。</p>
      </div>

      <div className="guide__detail" aria-live="polite">
        <div className="guide__detail-head">
          <h3>{detail.title}</h3>
          <p>{detail.lead}</p>
        </div>

        <ol className="guide__steps">
          {detail.steps.map((step, i) => (
            <li key={i}>
              <span className="guide__step-n">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        {detail.brands ? (
          <div className="guide__brands">
            <span className="label">品牌</span>
            {detail.brands.map((b) => (
              <span className={`guide__brand guide__brand--${b.state}`} key={b.text}>
                {b.text}
                <em>{b.state === 'ok' ? '已验证导出' : b.state === 'none' ? '无文件导出' : '待实测'}</em>
              </span>
            ))}
          </div>
        ) : null}

        {detail.note ? (
          <p className="guide__note">
            <Info aria-hidden />
            <span>{detail.note}</span>
          </p>
        ) : null}

        {detail.warn ? (
          <p className="guide__warn">
            <TriangleAlert aria-hidden />
            <span>{detail.warn}</span>
          </p>
        ) : null}

        <div className="guide__actions">
          <button type="button" className="btn btn--primary" onClick={runCta}>
            <DetailIcon aria-hidden />
            {detail.cta.label}
          </button>
          <span className="guide__actions-hint">
            <CheckCircle2 aria-hidden />
            文件在本机解析，不上传
          </span>
        </div>
      </div>

      <div className="guide__formats">
        <span className="label">四种格式</span>
        {FORMATS.map((f) => (
          <span className="guide__format" key={f.ext}>
            <Chip tone={f.tone}>{f.ext}</Chip>
            <span>{f.text}</span>
          </span>
        ))}
        <button type="button" className="guide__formats-note" onClick={() => onPath('app-manual')}>
          <FileDown aria-hidden />
          找不到导出按钮？直接用「手工记一笔」
        </button>
      </div>
    </div>
  )
}

/** 空态用的极简决策树：复用同一套树形样式，点了带着路径打开导入面板 */
export function GuideMini({ onPick }: { onPick: (p: GuidePath) => void }) {
  return (
    <div className="tree tree--mini" role="group" aria-label="按记录方式选择导入路径">
      {GUIDE_ROOTS.map((root) => {
        const RootIcon = root.icon
        return (
          <div className={`tree__row ${root.leaves.length > 1 ? 'tree__row--branch' : ''}`} key={root.label}>
            <button type="button" className="tree__node" onClick={() => onPick(root.leaves[0]!.path)}>
              <RootIcon aria-hidden />
              <strong>{root.label}</strong>
            </button>
            <div className={`tree__leafs ${root.leaves.length > 1 ? 'tree__leafs--branch' : ''}`}>
              {root.leaves.map((leaf) => (
                <button
                  type="button"
                  className="tree__leaf tree__leaf--mini"
                  key={leaf.path}
                  onClick={() => onPick(leaf.path)}
                >
                  <span className="tree__leaf-text">{GUIDE_SHORT[leaf.path]}</span>
                  <ArrowRight aria-hidden />
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
