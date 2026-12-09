/**
 * 决策规则（首页那一句话）
 *
 * 主判据（与方案 6.7 一致）：
 *   ACWR > 1.5            → 减量
 *   1.3 < ACWR ≤ 1.5      → 维持（不加量）
 *   ACWR < 0.8            → 可加量
 *   0.8 ≤ ACWR ≤ 1.3      → 维持；若结构失衡（中等强度过多）或完全没有质量课，则给结构建议
 *
 * 叠加修正：单调性 > 2.0 → 插入休息日；解耦 > 5% → 降低长距离配速；
 *          中强度占比 > 85% 且无质量课 → 加入一次节奏跑。
 *
 * 数据不足（< 21 天或没有可用负荷）时不猜结论，直接说明缺什么。
 */
import type { Decision, ZoneTriple } from './types'
import { acwrLevel, acwrRange, MIN_DAYS_FOR_ACWR } from './acwr'
import { tripleTotal } from './zones'

export interface DecisionInput {
  acwr: number | null
  /** 从第一条记录到今天的日历跨度 */
  historyDays: number
  /** 真正有训练记录的天数 */
  observedDays: number
  /** 近 7 天实际负荷；0 表示没有近期训练 */
  recent7Load: number
  monotony: number | null
  decouplingPct: number | null
  /** decouplingPct 是否来自长距离；false 时不能用「长距离」文案 */
  decouplingIsLong: boolean
  triple: ZoneTriple | null
  qualityCount: number
  estimatedShare: number
  /** 仅配速估算占比；缺省时退回 estimatedShare（兼容旧调用） */
  paceShare?: number
  hasData: boolean
  hasHrData: boolean
}

const pct = (v: number): string => `${v.toFixed(1)}%`

/** 估算负荷占比超过这个阈值时，不再给加量/减量结论 */
export const MAX_ESTIMATED_SHARE = 0.5
/** 日历跨度够了还不够，至少要有这么多天真的练过 */
export const MIN_OBSERVED_DAYS = 8

export function decide(input: DecisionInput): Decision {
  const {
    acwr,
    historyDays,
    observedDays,
    recent7Load,
    monotony,
    decouplingPct,
    triple,
    qualityCount,
    estimatedShare,
  } = input
  const level = acwrLevel(acwr)

  if (!input.hasData) {
    return {
      verdict: 'insufficient',
      verb: '还没有数据',
      reason: '导入一次跑步记录，才能算出负荷与急性/慢性比。',
      evidence: [
        { icon: 'upload', text: '支持 FIT / GPX / TCX / CSV，文件只在本地解析', tone: 'neutral' },
        { icon: 'shield', text: '不上传、不注册，数据存在这台设备上', tone: 'neutral' },
      ],
      action: '先导入最近 4 周的训练；只想看看效果，可以载入示例数据。',
      level: 'unknown',
      acwr: null,
      caveat: null,
    }
  }

  if (recent7Load <= 0.01) {
    return {
      verdict: 'insufficient',
      verb: '本周无训练',
      reason: '近 7 天没有训练记录，无法判断是计划休息、缺记录还是伤病；先确认原因，再谈加量。',
      evidence: [
        { icon: 'calendar', text: `日历跨度 ${historyDays} 天，其中 ${observedDays} 天有记录`, tone: 'warn' },
        {
          icon: 'activity',
          text: '没有近期负荷，任何 ACWR 都会趋近 0；这不是“可以加量”的证据',
          tone: 'warn',
        },
      ],
      action: '如果是计划休息，保持；如果只是缺记录，先补最近 7 天的训练，再让工具判断。',
      level: 'unknown',
      acwr: null,
      caveat: null,
    }
  }

  if (observedDays < MIN_OBSERVED_DAYS) {
    return {
      verdict: 'insufficient',
      verb: '记录天数不足',
      reason: `日历跨度 ${historyDays} 天，但只有 ${observedDays} 天有训练记录；至少需要 ${MIN_OBSERVED_DAYS} 天有记录，才能建立可靠的慢性负荷基线。`,
      evidence: [
        { icon: 'calendar', text: `有记录 ${observedDays} 天；建议每周 2–3 次，连续 4 周`, tone: 'warn' },
        { icon: 'activity', text: '只有日历跨度、没有足够训练日，无法区分“休息”与“缺数据”', tone: 'neutral' },
      ],
      action: '继续记录，或导入更早的历史；不需要为了凑天数补假数据。',
      level: 'unknown',
      acwr: null,
      caveat: null,
    }
  }

  if (acwr === null) {
    const need = Math.max(0, MIN_DAYS_FOR_ACWR - historyDays)
    const paceEstimate = input.paceShare ?? estimatedShare
    const hasPaceEstimate = paceEstimate > 0.01
    const hasRpeEstimate = !hasPaceEstimate && estimatedShare > 0.01
    return {
      verdict: 'insufficient',
      verb: '基线不足',
      reason: `目前只有 ${historyDays} 天记录，至少需要 ${MIN_DAYS_FOR_ACWR} 天才能算急性/慢性比。`,
      evidence: [
        {
          icon: 'calendar',
          text: `历史 ${historyDays} 天${need > 0 ? `，还差 ${need} 天` : ''}；慢性负荷需要 28 天窗口`,
          tone: 'warn',
        },
        {
          icon: 'heart',
          text: input.hasHrData
            ? '已有心率记录，负荷按 TRIMP 计算'
            : hasPaceEstimate
              ? '本次负荷按配速估算；补 RPE 可提高可信度'
              : hasRpeEstimate
                ? '本次负荷按 RPE 估算；补心率可更准'
                : '没有可用负荷；请补距离或 RPE',
          tone: input.hasHrData ? 'good' : 'warn',
        },
      ],
      action: '继续记录，或先载入 12 周示例数据看完整分析长什么样。',
      level: 'unknown',
      acwr: null,
      caveat: '不足 21 天时任何 ACWR 结论都不可靠，因此不显示数值。',
    }
  }

  // 配速估算占比过高时，ACWR 的分子分母都混入了最弱的一类近似值；此时给「加量/减量」是假精确
  const weakShare = input.paceShare ?? estimatedShare
  if (weakShare > MAX_ESTIMATED_SHARE) {
    const weakPct = Math.round(weakShare * 100)
    return {
      verdict: 'insufficient',
      verb: '数据不足',
      reason: `${weakPct}% 的负荷来自配速估算（缺心率且没有 RPE），这个比例下不适合给加量或减量建议。`,
      evidence: [
        {
          icon: 'heart',
          text: `配速估算负荷占比 ${weakPct}%，超过一半；补 RPE 或心率后再看`,
          tone: 'warn',
        },
        {
          icon: 'gauge',
          text: `当前比值 ${acwr.toFixed(2)}，仅作参考，不作为结论`,
          tone: 'neutral',
        },
      ],
      action: '给缺心率的训练补一个 RPE（1–10），或导入带心率的文件；把配速估算占比降到 50% 以下再看结论。',
      level,
      acwr,
      caveat: '配速估算会同时进入急性与慢性窗口，比值可能被放大，也可能被掩盖。',
    }
  }

  const totalZone = triple ? tripleTotal(triple) : 0
  const midShare = triple && totalZone > 0 ? (triple.mid / totalZone) * 100 : null
  const highShare = triple && totalZone > 0 ? (triple.high / totalZone) * 100 : null
  const lowShare = triple && totalZone > 0 ? (triple.low / totalZone) * 100 : null

  const evidence: Decision['evidence'] = []
  const caveats: string[] = []

  evidence.push({
    icon: 'gauge',
    text: `急性/慢性比 ${acwr.toFixed(2)}，落在「${level === 'optimal' ? '合理' : level === 'low' ? '偏低' : level === 'high' ? '偏高' : '高风险'}」区间（合理 ${acwrRange('optimal')}）`,
    tone: level === 'optimal' ? 'good' : level === 'low' ? 'warn' : level === 'high' ? 'warn' : 'risk',
  })

  if (monotony !== null) {
    evidence.push({
      icon: 'wave',
      text: `近 7 天负荷单调性 ${monotony.toFixed(2)}${monotony > 2 ? '，每天强度太接近，缺休息日' : '，负荷起伏正常'}`,
      tone: monotony > 2 ? 'warn' : 'neutral',
    })
  } else {
    evidence.push({
      icon: 'wave',
      text: '近 7 天负荷完全一致或不足 7 天，单调性无定义',
      tone: 'neutral',
    })
  }

  if (decouplingPct !== null) {
    evidence.push({
      icon: 'activity',
      text: `${input.decouplingIsLong ? '最近一次长距离' : '最近一次有氧解耦（非长距离）'} ${pct(decouplingPct)}${decouplingPct > 5 ? '，后半程效率下降明显' : '，前后半程稳定'}`,
      tone: decouplingPct > 5 ? 'warn' : 'good',
    })
  } else if (midShare !== null && highShare !== null && lowShare !== null) {
    evidence.push({
      icon: 'layers',
      text: `近 7 天强度分布 低 ${lowShare.toFixed(0)}% / 中 ${midShare.toFixed(0)}% / 高 ${highShare.toFixed(0)}%`,
      tone: midShare > 60 ? 'warn' : 'neutral',
    })
  }

  const extras: string[] = []
  if (monotony !== null && monotony > 2) extras.push('本周插入 1 天完全休息')
  if (decouplingPct !== null && decouplingPct > 5) {
    extras.push(
      input.decouplingIsLong ? '长距离配速下调 5–10 秒/公里' : '后半程掉速明显，下一次长距离先控制前段配速',
    )
  }
  if (midShare !== null && midShare > 85 && qualityCount === 0) {
    extras.push('加入一次 20 分钟节奏跑（不加总量）')
  }

  let verdict: Decision['verdict']
  let verb: string
  let reason: string
  let action: string

  if (acwr > 1.5) {
    verdict = 'reduce'
    verb = '减量'
    reason = `急性负荷是慢性负荷的 ${acwr.toFixed(2)} 倍，超出生理适应速度，本周不要再加量。`
    action = '本周总量减少 20%–30%，强度课换成轻松跑，至少 2 天完全休息。'
  } else if (acwr > 1.3) {
    verdict = 'hold'
    verb = '维持'
    reason = `比值 ${acwr.toFixed(2)} 已进入偏高区间，现在加量会把风险推到 1.5 以上。`
    action = '不加量：总量保持不变，保证 1 天完全休息，质量课不超过 1 次。'
  } else if (acwr < 0.8) {
    verdict = 'increase'
    verb = '加量'
    reason = `比值 ${acwr.toFixed(2)} 偏低，最近的刺激不足以推动适应，可以小幅加量。`
    action = '下周总量 +10%，只增加 Z2 有氧时长，不加强度、不加速度课。'
  } else if (midShare !== null && midShare > 35) {
    verdict = 'hold'
    verb = '维持'
    reason = `负荷总量合理（${acwr.toFixed(2)}），但中等强度占 ${midShare.toFixed(0)}%，容易卡在「灰色地带」。`
    action = '总量不变：把一次中等强度跑改成轻松跑，另一次加入 20 分钟节奏跑，拉开强弱。'
  } else if (qualityCount === 0) {
    // 合理区间内缺质量课，优先调结构而不是加总量；与 docs/metrics.md §7 保持一致
    verdict = 'hold'
    verb = '结构调整'
    reason = `负荷比 ${acwr.toFixed(2)} 在合理区间，但近 7 天没有质量课，刺激偏单一。`
    action = '总量不变：把一次轻松跑换成 20 分钟节奏跑，或加 6×1 分钟短间歇；其他照旧。'
  } else {
    verdict = 'hold'
    verb = '维持'
    reason = `负荷比 ${acwr.toFixed(2)} 在合理区间，强度结构也没有明显失衡，维持当前节奏。`
    action = '按本周结构再练一周；若想加量，下周从 +5% 开始。'
  }

  if (extras.length > 0) action = `${action} ${extras.join('；')}。`

  if (historyDays < 28) caveats.push(`基线仅 ${historyDays} 天，EWMA-28 仍在预热，结论仅作参考`)
  if (estimatedShare > 0.2) {
    caveats.push(`${Math.round(estimatedShare * 100)}% 的负荷由配速/RPE 估算，精确度低于心率记录`)
  }

  return {
    verdict,
    verb,
    reason,
    evidence: evidence.slice(0, 3),
    action,
    level,
    acwr,
    caveat: caveats.length > 0 ? caveats.join('；') + '。' : null,
  }
}
