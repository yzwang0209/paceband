/**
 * 负荷页「按模型判定」的共享门槛。
 *
 * 三种模型各自算 ACWR，但数据是否够用是同一个问题：
 * 只有日历跨度、近 7 天没有负荷时，任何模型都会把 ACWR 算成 0，
 * 这不是「该加量」的证据。所以判定必须和首页共用同一组门槛，
 * 不能只在 Today 里挡一次。
 */
import { MAX_ESTIMATED_SHARE, MIN_OBSERVED_DAYS } from './decide'

export interface CoverageGate {
  observedDays: number
  recent7Load: number
  /** 仅配速估算的负荷占比；与首页 decide() 使用同一阈值 */
  paceShare?: number
}

export type GateReason = 'ok' | 'no-recent' | 'few-days' | 'estimated'

export interface Gate {
  ready: boolean
  reason: GateReason
}

export type ModelVerdict = '加量' | '维持' | '减量' | '数据不足'

/**
 * 与 decide() 完全同序的门槛：近期负荷 → 记录天数 → 配速估算占比。
 * 负荷页不能再只看前两项，否则 100% 配速估算的数据会在这里被判成「加量」。
 */
export function coverageGate(c: CoverageGate): Gate {
  if (c.recent7Load <= 0.01) return { ready: false, reason: 'no-recent' }
  if (c.observedDays < MIN_OBSERVED_DAYS) return { ready: false, reason: 'few-days' }
  if (c.paceShare !== undefined && c.paceShare > MAX_ESTIMATED_SHARE)
    return { ready: false, reason: 'estimated' }
  return { ready: true, reason: 'ok' }
}

export function coverageReady(c: CoverageGate): boolean {
  return coverageGate(c).ready
}

/** 与 decide() 的阈值保持一致：>1.5 减量，>1.3 维持，<0.8 加量，其余维持 */
export function modelVerdict(acwr: number | null, ready: boolean): ModelVerdict {
  if (!ready || acwr === null || !Number.isFinite(acwr)) return '数据不足'
  if (acwr > 1.5) return '减量'
  if (acwr > 1.3) return '维持'
  if (acwr < 0.8) return '加量'
  return '维持'
}
