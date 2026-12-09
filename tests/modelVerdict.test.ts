import { describe, expect, it } from 'vitest'
import { coverageGate, coverageReady, modelVerdict } from '../src/lib/modelVerdict'

describe('负荷页模型判定', () => {
  it('近 7 天没有负荷时，任何 ACWR 都不给判定', () => {
    const ready = coverageReady({ observedDays: 1, recent7Load: 0 })
    expect(ready).toBe(false)
    expect(modelVerdict(0, ready)).toBe('数据不足')
    expect(modelVerdict(1.02, ready)).toBe('数据不足')
    expect(modelVerdict(null, ready)).toBe('数据不足')
  })

  it('有记录天数不足 8 天时同样不给判定', () => {
    const ready = coverageReady({ observedDays: 7, recent7Load: 120 })
    expect(ready).toBe(false)
    expect(modelVerdict(0.7, ready)).toBe('数据不足')
  })

  it('配速估算占比过半时不给判定，即使天数和近期负荷都够', () => {
    const gate = coverageGate({ observedDays: 8, recent7Load: 180, paceShare: 1 })
    expect(gate.ready).toBe(false)
    expect(gate.reason).toBe('estimated')
    expect(modelVerdict(1.02, gate.ready)).toBe('数据不足')
  })

  it('配速估算占比在阈值内仍可判定', () => {
    expect(coverageGate({ observedDays: 8, recent7Load: 180, paceShare: 0.4 }).ready).toBe(true)
    expect(coverageGate({ observedDays: 8, recent7Load: 180, paceShare: 0.5 }).ready).toBe(true)
  })

  it('门槛顺序与首页一致：先看近期负荷，再看记录天数，最后看估算占比', () => {
    expect(coverageGate({ observedDays: 0, recent7Load: 0, paceShare: 1 }).reason).toBe('no-recent')
    expect(coverageGate({ observedDays: 3, recent7Load: 100, paceShare: 1 }).reason).toBe('few-days')
  })

  it('门槛满足后沿用与首页一致的阈值', () => {
    const ready = coverageReady({ observedDays: 12, recent7Load: 180 })
    expect(ready).toBe(true)
    expect(modelVerdict(0.62, ready)).toBe('加量')
    expect(modelVerdict(0.8, ready)).toBe('维持')
    expect(modelVerdict(1.3, ready)).toBe('维持')
    expect(modelVerdict(1.4, ready)).toBe('维持')
    expect(modelVerdict(1.6, ready)).toBe('减量')
  })
})
