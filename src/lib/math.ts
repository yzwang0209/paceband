/** 数值与统计工具：全部纯函数，便于单测 */

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

export const mean = (xs: number[]): number => (xs.length === 0 ? 0 : sum(xs) / xs.length)

/** 样本标准差（n−1）。长度 < 2 时无定义，返回 null —— 不要用 0 冒充 */
export function sd(xs: number[]): number | null {
  if (xs.length < 2) return null
  const m = mean(xs)
  const v = sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1)
  return Math.sqrt(v)
}

export function quantile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return Number.NaN
  if (sortedAsc.length === 1) return sortedAsc[0]!
  const pos = (sortedAsc.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  const w = pos - lo
  return sortedAsc[lo]! * (1 - w) + sortedAsc[hi]! * w
}

/** 线性回归 y = a + b·x；样本不足或退化返回 null */
export function linreg(xs: number[], ys: number[]): { a: number; b: number; r2: number } | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return null
  const mx = mean(xs.slice(0, n))
  const my = mean(ys.slice(0, n))
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx
    const dy = ys[i]! - my
    sxx += dx * dx
    sxy += dx * dy
    syy += dy * dy
  }
  if (sxx < 1e-9 || syy < 1e-9) return null
  const b = sxy / sxx
  const a = my - b * mx
  const r2 = (sxy * sxy) / (sxx * syy)
  return { a, b, r2 }
}

export function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return null
  const mx = mean(xs.slice(0, n))
  const my = mean(ys.slice(0, n))
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx
    const dy = ys[i]! - my
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  if (sxx < 1e-9 || syy < 1e-9) return null
  return sxy / Math.sqrt(sxx * syy)
}

/** 确定性随机数（mulberry32）：bootstrap 结果可复现，便于回归测试 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 百分比字符串的数值，保留一位小数，不用 toFixed 的银行家舍入噪声 */
export const round1 = (v: number): number => Math.round(v * 10) / 10
