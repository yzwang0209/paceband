import { describe, expect, it } from 'vitest'
import { acwrLevel, acwrSeries, bootstrapBand, deltaPct } from '../src/lib/acwr'

const flat = (n: number, v: number): number[] => new Array(n).fill(v)

describe('ACWR rolling', () => {
  it('28 天恒定负荷时比值为 1', () => {
    const s = acwrSeries(flat(35, 100), 0)
    expect(s.rolling[34]).toBeCloseTo(1, 6)
    expect(s.ewma[34]).toBeCloseTo(1, 6)
  })

  it('最后一周翻倍时 rolling 明显大于 1', () => {
    const loads = [...flat(28, 100), ...flat(7, 200)]
    const s = acwrSeries(loads, 0)
    expect(s.rolling[34]!).toBeGreaterThan(1.4)
  })

  it('样本不足 21 天不给比值', () => {
    const s = acwrSeries(flat(10, 100), 0)
    expect(s.rolling[9]).toBeNull()
    expect(s.ewma[9]).toBeNull()
  })

  it('全休息（负荷 0）时不产生除零比值', () => {
    const s = acwrSeries(flat(40, 0), 0)
    expect(s.rolling[39]).toBeNull()
    expect(s.ewma[39]).toBeNull()
  })

  it('21 天恒定负荷时 rolling 也应为 1（不能按 28 天分母压低 chronic）', () => {
    const s = acwrSeries(flat(21, 100), 0)
    expect(s.chronic[20]).toBeCloseTo(700, 6)
    expect(s.rolling[20]).toBeCloseTo(1, 6)
  })

  it('acute / chronic 的口径是 7 天和 28 天均值', () => {
    const s = acwrSeries(flat(28, 50), 0)
    expect(s.acute[27]).toBe(350)
    expect(s.chronic[27]).toBe(350)
  })
})

describe('bootstrap 置信带', () => {
  it('区间包含中心值且左右有序', () => {
    const window = [
      0, 40, 60, 0, 120, 80, 0, 30, 0, 90, 50, 0, 40, 110, 0, 20, 70, 0, 60, 30, 0, 80, 40, 0, 50, 0, 100, 30,
    ]
    const band = bootstrapBand(window, 300, 400)
    expect(band).not.toBeNull()
    expect(band![0]).toBeLessThan(band![1])
    expect(band![0]).toBeGreaterThan(0.2)
    expect(band![1]).toBeLessThan(6)
    expect(band![0]).toBeLessThan(300 / (window.reduce((a, b) => a + b, 0) / 4))
    expect(band![1]).toBeGreaterThan(300 / (window.reduce((a, b) => a + b, 0) / 4))
  })

  it('窗口全为 0 时返回 null，不伪造区间', () => {
    expect(bootstrapBand(flat(28, 0), 100, 200)).toBeNull()
  })

  it('同一种子结果可复现', () => {
    const w = [10, 20, 30, 0, 5, 60, 0, 40]
    expect(bootstrapBand(w, 120, 300)).toEqual(bootstrapBand(w, 120, 300))
  })
})

describe('分级与环比', () => {
  it('阈值边界正确', () => {
    expect(acwrLevel(null)).toBe('unknown')
    expect(acwrLevel(0.79)).toBe('low')
    expect(acwrLevel(0.8)).toBe('optimal')
    expect(acwrLevel(1.3)).toBe('optimal')
    expect(acwrLevel(1.31)).toBe('high')
    expect(acwrLevel(1.5)).toBe('high')
    expect(acwrLevel(1.51)).toBe('danger')
  })

  it('上周为 0 时不给百分比', () => {
    expect(deltaPct(300, 0)).toBeNull()
    expect(deltaPct(300, 200)).toBeCloseTo(50, 6)
  })
})
