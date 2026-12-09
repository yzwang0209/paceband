/**
 * 心率区间与强度分布
 *
 * 区间定义（储备心率法 Karvonen，与 docs/metrics.md 一致）：
 *   Z1 50–60% HRR · Z2 60–70% · Z3 70–80% · Z4 80–90% · Z5 90–100%
 *   Z0 < 50%（热身/恢复，不计入 Edwards 加权，但单独统计）
 *
 * 展示用的三区聚合（同时作为 Lucia 的三区）：
 *   低 = Z1+Z2（≤70% HRR）· 中 = Z3（70–80%）· 高 = Z4+Z5（>80%）
 * 极化指数 PI = (低% + 高%) − 中%。
 */
import type { Athlete, ZoneDef, ZoneMinutes, ZoneTriple, Workout } from './types'
import { clamp } from './math'

export const ZONE_PCT: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0.6],
  [0.6, 0.7],
  [0.7, 0.8],
  [0.8, 0.9],
  [0.9, 1.0],
]

export const ZONE_HINT = [
  '热身 / 恢复（<50% 储备）',
  'Z1 轻松（50–60%）',
  'Z2 有氧（60–70%）',
  'Z3 稳态（70–80%）',
  'Z4 阈值（80–90%）',
  'Z5 无氧（>90%）',
]

/** 按类型给出的估算强度（%HRR），仅在既无心率又无法回归时兜底 */
export const TYPE_INTENSITY: Record<string, number> = {
  easy: 0.62,
  long: 0.66,
  tempo: 0.82,
  interval: 0.9,
  race: 0.93,
  other: 0.65,
}

export function zoneDefs(athlete: Athlete): ZoneDef[] {
  const hrr = athlete.hrMax - athlete.hrRest
  return ZONE_PCT.map(([lo, hi], i) => ({
    zone: (i + 1) as ZoneDef['zone'],
    loPct: lo,
    hiPct: hi,
    loHr: athlete.hrRest + hrr * lo,
    hiHr: athlete.hrRest + hrr * hi,
  }))
}

/** 心率 → 储备心率百分比；hrMax=hrRest 时返回 0，避免除零 */
export function hrPct(hr: number, athlete: Athlete): number {
  const hrr = athlete.hrMax - athlete.hrRest
  if (hrr <= 0) return 0
  return (hr - athlete.hrRest) / hrr
}

/** %HRR → 0..5（0 = 低于 Z1） */
export function zoneOfPct(pct: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(pct) || pct < 0.5) return 0
  if (pct < 0.6) return 1
  if (pct < 0.7) return 2
  if (pct < 0.8) return 3
  if (pct < 0.9) return 4
  return 5
}

export function zoneOfHr(hr: number, athlete: Athlete): 0 | 1 | 2 | 3 | 4 | 5 {
  return zoneOfPct(hrPct(hr, athlete))
}

export const emptyZones = (): ZoneMinutes => ({ z0: 0, z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 })

export function addZones(a: ZoneMinutes, b: ZoneMinutes): ZoneMinutes {
  return {
    z0: a.z0 + b.z0,
    z1: a.z1 + b.z1,
    z2: a.z2 + b.z2,
    z3: a.z3 + b.z3,
    z4: a.z4 + b.z4,
    z5: a.z5 + b.z5,
  }
}

export function addZoneMinutes(z: ZoneMinutes, zone: 0 | 1 | 2 | 3 | 4 | 5, minutes: number): void {
  if (!Number.isFinite(minutes) || minutes <= 0) return
  if (zone === 0) z.z0 += minutes
  else if (zone === 1) z.z1 += minutes
  else if (zone === 2) z.z2 += minutes
  else if (zone === 3) z.z3 += minutes
  else if (zone === 4) z.z4 += minutes
  else z.z5 += minutes
}

/** 五区合计（不含 Z0） */
export function zoneTotal5(z: ZoneMinutes): number {
  return z.z1 + z.z2 + z.z3 + z.z4 + z.z5
}

/**
 * 由采样序列积分得到区间停留时间。
 * - 相邻采样间隔 dt 超过 60s 时按 60s 计，避免 GPS/心率丢点把几分钟全塞进一个区间；
 * - 心率取两端均值，缺一端时用另一端（最多外推一个间隔）；
 * - 该函数只返回「有心率覆盖」的时间，未覆盖部分由 load.ts 按平均强度补齐。
 */
export function zoneMinutesFromSamples(
  w: Workout,
  athlete: Athlete,
): { zones: ZoneMinutes; coveredMin: number; avgPct: number | null } {
  const zones = emptyZones()
  const samples = w.samples ?? []
  let coveredSec = 0
  let pctWeighted = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!
    const b = samples[i + 1]!
    const rawDt = b.t - a.t
    if (!Number.isFinite(rawDt) || rawDt <= 0) continue
    const dt = Math.min(rawDt, 60)
    const hrCandidates = [a.hr, b.hr].filter((x): x is number => x !== null && Number.isFinite(x))
    if (hrCandidates.length === 0) continue
    const hr = hrCandidates.length === 2 ? (hrCandidates[0]! + hrCandidates[1]!) / 2 : hrCandidates[0]!
    const pct = hrPct(hr, athlete)
    addZoneMinutes(zones, zoneOfPct(pct), dt / 60)
    coveredSec += dt
    pctWeighted += pct * dt
  }
  return {
    zones,
    coveredMin: coveredSec / 60,
    avgPct: coveredSec > 0 ? pctWeighted / coveredSec : null,
  }
}

/** 恒定强度下把整段时长放入对应区间（用于仅有平均心率的记录） */
export function zoneMinutesConstant(minutes: number, pct: number): ZoneMinutes {
  const zones = emptyZones()
  addZoneMinutes(zones, zoneOfPct(pct), minutes)
  return zones
}

export function toTriple(z: ZoneMinutes): ZoneTriple {
  return { low: z.z1 + z.z2, mid: z.z3, high: z.z4 + z.z5 }
}

export function tripleTotal(t: ZoneTriple): number {
  return t.low + t.mid + t.high
}

/** 极化指数 PI = (低% + 高%) − 中%，范围 −100…+100；无有效时间返回 null */
export function polarizationIndex(t: ZoneTriple): number | null {
  const total = tripleTotal(t)
  if (total <= 0.01) return null
  const low = (t.low / total) * 100
  const mid = (t.mid / total) * 100
  const high = (t.high / total) * 100
  return clamp(Math.round((low + high - mid) * 10) / 10, -100, 100)
}

export function piLabel(pi: number | null): string {
  if (pi === null) return '样本不足'
  if (pi > 20) return '两极化明显'
  if (pi >= -20) return '金字塔结构'
  return '中等强度偏多'
}

export function triplePct(t: ZoneTriple): { low: number; mid: number; high: number } {
  const total = tripleTotal(t)
  if (total <= 0.01) return { low: 0, mid: 0, high: 0 }
  return {
    low: (t.low / total) * 100,
    mid: (t.mid / total) * 100,
    high: (t.high / total) * 100,
  }
}
