/**
 * 负荷页「按模型判定」的共享门槛。
 *
 * 三种模型各自算 ACWR，但数据是否够用是同一个问题：
 * 只有日历跨度、近 7 天没有负荷时，任何模型都会把 ACWR 算成 0，
 * 这不是「该加量」的证据。所以判定必须和首页共用同一组门槛，
 * 不能只在 Today 里挡一次。
 */
import { MIN_OBSERVED_DAYS } from './decide'

export interface CoverageGate {
  observedDays: number
  recent7Load: number
}

export type ModelVerdict = '加量' | '维持' | '减量' | '数据不足'

/** 近 7 天有负荷，且有记录的天数达到建基线的最低要求 */
export function coverageReady(c: CoverageGate): boolean {
  return c.recent7Load > 0.01 && c.observedDays >= MIN_OBSERVED_DAYS
}

/** 与 decide() 的阈值保持一致：>1.5 减量，>1.3 维持，<0.8 加量，其余维持 */
export function modelVerdict(acwr: number | null, ready: boolean): ModelVerdict {
  if (!ready || acwr === null || !Number.isFinite(acwr)) return '数据不足'
  if (acwr > 1.5) return '减量'
  if (acwr > 1.3) return '维持'
  if (acwr < 0.8) return '加量'
  return '维持'
}
