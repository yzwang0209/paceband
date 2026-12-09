/**
 * 急性/慢性负荷比（ACWR）
 *
 * - rolling：acute = 近 7 天负荷和；chronic = 近 28 天负荷和 ÷ 4（即日均 × 7）
 * - EWMA：α7 = 2/8，α28 = 2/29，逐日递推；主曲线用 EWMA，rolling 作对照
 * - 置信带：对 28 天窗口做有放回 bootstrap（1000 次），取 acute / chronic* 的 2.5%–97.5% 分位。
 *   只反映「慢性负荷抽样不确定性」，不包含 acute 本身的测量误差 —— 这一点在 docs/metrics.md 中写清楚。
 * - 样本门槛：≥21 天显示比值（EWMA-28 仍在预热，界面标注）；≥28 天才画置信带。
 *
 * 随机数使用固定种子（mulberry32），同一数据每次得到同一区间，便于回归测试。
 */
import type { AcwrLevel } from './types'
import { mulberry32, quantile } from './math'

export const ALPHA_7 = 2 / (7 + 1)
export const ALPHA_28 = 2 / (28 + 1)
export const MIN_DAYS_FOR_ACWR = 21
export const MIN_DAYS_FOR_BAND = 28
export const BOOTSTRAP_ITERS = 1000
export const BAND_SEED = 20261117
/** 只为最近这么多天计算置信带，避免多年数据拖慢界面 */
export const BAND_MAX_DAYS = 140

export interface AcwrSeries {
  acute: number[]
  chronic: number[]
  rolling: (number | null)[]
  ewma7: number[]
  ewma28: number[]
  ewma: (number | null)[]
  band: ([number, number] | null)[]
}

export function acwrLevel(v: number | null): AcwrLevel {
  if (v === null || !Number.isFinite(v)) return 'unknown'
  if (v < 0.8) return 'low'
  if (v <= 1.3) return 'optimal'
  if (v <= 1.5) return 'high'
  return 'danger'
}

export function acwrRange(level: AcwrLevel): string {
  switch (level) {
    case 'low':
      return '< 0.8'
    case 'optimal':
      return '0.8 – 1.3'
    case 'high':
      return '1.3 – 1.5'
    case 'danger':
      return '> 1.5'
    default:
      return '—'
  }
}

/**
 * @param loads 逐日负荷，索引 0 为最早一天，最后一项为今天
 * @param bootstrapIters 0 表示不算置信带（测试或性能敏感场景）
 */
export function acwrSeries(loads: number[], bootstrapIters = BOOTSTRAP_ITERS): AcwrSeries {
  const n = loads.length
  const acute = new Array<number>(n).fill(0)
  const chronic = new Array<number>(n).fill(0)
  const rolling = new Array<number | null>(n).fill(null)
  const ewma7 = new Array<number>(n).fill(0)
  const ewma28 = new Array<number>(n).fill(0)
  const ewma = new Array<number | null>(n).fill(null)
  const band = new Array<[number, number] | null>(n).fill(null)

  let sum7 = 0
  let sum28 = 0
  const prefix = new Array<number>(n + 1).fill(0)
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i]! + loads[i]!

  for (let i = 0; i < n; i++) {
    const from7 = Math.max(0, i - 6)
    const from28 = Math.max(0, i - 27)
    sum7 = prefix[i + 1]! - prefix[from7]!
    sum28 = prefix[i + 1]! - prefix[from28]!
    acute[i] = sum7
    const days = i + 1
    // 未满 28 天时按实际窗口天数折算成 7 天等效，否则 21 天会被 28 天分母压低慢性负荷
    const chronicDenom = Math.max(1, Math.min(days, 28)) / 7
    chronic[i] = sum28 / chronicDenom

    const prev7 = i > 0 ? ewma7[i - 1]! : loads[0]!
    const prev28 = i > 0 ? ewma28[i - 1]! : loads[0]!
    ewma7[i] = ALPHA_7 * loads[i]! + (1 - ALPHA_7) * prev7
    ewma28[i] = ALPHA_28 * loads[i]! + (1 - ALPHA_28) * prev28

    if (days >= MIN_DAYS_FOR_ACWR) {
      rolling[i] = chronic[i]! > 0.01 ? sum7 / chronic[i]! : null
      ewma[i] = ewma28[i]! > 0.01 ? ewma7[i]! / ewma28[i]! : null
    }
  }

  if (bootstrapIters > 0) {
    const bandFrom = Math.max(MIN_DAYS_FOR_BAND - 1, n - BAND_MAX_DAYS)
    for (let i = bandFrom; i < n; i++) {
      if (i + 1 < MIN_DAYS_FOR_BAND) continue
      const window = loads.slice(Math.max(0, i - 27), i + 1)
      if (window.length < MIN_DAYS_FOR_BAND) continue
      band[i] = bootstrapBand(window, acute[i]!, bootstrapIters)
    }
  }

  return { acute, chronic, rolling, ewma7, ewma28, ewma, band }
}

/**
 * 28 天窗口有放回重采样，返回比值区间。
 * 窗口总和为 0（长期休息）时返回 null，不伪造区间。
 */
export function bootstrapBand(
  window: number[],
  acuteLoad: number,
  iters = BOOTSTRAP_ITERS,
): [number, number] | null {
  const n = window.length
  if (n === 0) return null
  const total = window.reduce((a, b) => a + b, 0)
  if (total <= 0.01) return null
  const rand = mulberry32(BAND_SEED)
  const ratios: number[] = []
  for (let b = 0; b < iters; b++) {
    let s = 0
    for (let k = 0; k < n; k++) {
      const idx = Math.floor(rand() * n)
      s += window[idx] ?? 0
    }
    const chronicB = s / 4 // 28 天样本 → 7 天等效
    if (chronicB > 0.01) ratios.push(acuteLoad / chronicB)
  }
  if (ratios.length < 50) return null
  ratios.sort((a, b) => a - b)
  return [quantile(ratios, 0.025), quantile(ratios, 0.975)]
}

/** 环比：本期 / 上期 − 1；上期为 0 时返回 null（不能给出“+∞%”） */
export function deltaPct(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0.01) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}
