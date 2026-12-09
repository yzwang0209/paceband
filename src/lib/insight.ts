/**
 * 单次训练解读：首页在基线不足时，先把「这次练了什么」说清楚。
 *
 * 设计原则：只做描述（距离/时长/配速/强度依据/配速稳定性），不做处方（该加量还是减量）。
 * 处方需要 21 天 ACWR 基线；单次数据给不了，硬给就是假精确。
 */
import type { Analysis } from './series'
import type { WorkoutAnalysis } from './types'
import { TYPE_LABEL } from './format'
import { buildSplits, halfComparison } from './splits'
import { MIN_DAYS_FOR_ACWR } from './acwr'

export interface SessionInsight {
  latest: WorkoutAnalysis
  /** 「24 分钟轻松跑」 */
  headline: string
  /** 强度依据 + 数据质量，一句话 */
  detail: string
  /** 前后半程配速，无法判断时为 null */
  pacing: string | null
  needsRpe: boolean
  needsDistance: boolean
  unlock: {
    /** 有训练记录的天数 */
    days: number
    to7: number
    to21: number
    to28: number
  }
}

export function buildSessionInsight(analysis: Analysis): SessionInsight | null {
  // analysis.analyses 按日期倒序（最新在前），与 WorkoutTable 的「按日期倒序」一致
  const latest = analysis.analyses[0]
  if (!latest) return null
  const w = latest.workout
  const typeLabel = TYPE_LABEL[w.type] ?? '训练'
  const headline = `${Math.round(w.durationMin)} 分钟${typeLabel}`

  let detail: string
  if (latest.loadBasis === 'hr' && latest.avgPct !== null) {
    detail = `平均 ${Math.round(latest.avgPct * 100)}% HRR，负荷按心率计算。`
    if (latest.triple) {
      const { low, mid, high } = latest.triple
      const max = Math.max(low, mid, high)
      const zone = max === low ? '低强度' : max === mid ? '中强度' : '高强度'
      detail += `以${zone}为主。`
    }
  } else if (latest.loadBasis === 'rpe' && latest.estimatedIntensity !== null) {
    detail = `按 RPE ${w.rpe} 估算 ${Math.round(latest.estimatedIntensity * 100)}% HRR。`
    if (!w.hasHr) detail += '没有心率，强度是估算的。'
  } else if (latest.loadBasis === 'pace' && latest.estimatedIntensity !== null) {
    detail = `按配速估算 ${Math.round(latest.estimatedIntensity * 100)}% HRR${latest.gap ? '（GAP 已修正）' : ''}。`
    if (!w.hasHr) detail += '没有心率，强度是估算的。'
  } else {
    detail = '没有可用负荷；补距离或 RPE 后可计算。'
  }

  let pacing: string | null = null
  if (w.distanceKm !== null) {
    const splits = buildSplits(w)
    if (splits && splits.method === 'samples' && splits.splits.length >= 2) {
      const halves = halfComparison(splits.splits)
      if (halves) {
        if (Math.abs(halves.deltaPct) < 1.5) pacing = '前后半程配速基本稳定。'
        else
          pacing = `后半程比前半程${halves.deltaPct > 0 ? '慢' : '快'} ${Math.abs(halves.deltaPct).toFixed(1)}%。`
      }
    }
  }

  // 「已记录 N 天」必须是有记录的天数，不是日历跨度：
  // 一条 85 天前的记录不应显示「已记录 85 天」并把里程碑全部点亮。
  const days = analysis.coverage.observedDays
  return {
    latest,
    headline,
    detail,
    pacing,
    needsRpe: !w.hasHr && w.rpe === null,
    needsDistance: w.distanceKm === null,
    unlock: {
      days,
      to7: Math.max(0, 7 - days),
      to21: Math.max(0, MIN_DAYS_FOR_ACWR - days),
      to28: Math.max(0, 28 - days),
    },
  }
}
