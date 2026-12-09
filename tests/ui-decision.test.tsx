// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DecisionCard } from '../src/components/DecisionCard'
import type { Decision } from '../src/lib/types'

afterEach(cleanup)

function decision(patch: Partial<Decision> = {}): Decision {
  return {
    verdict: 'increase',
    verb: '加量',
    reason: '负荷比 0.72 低于合理区间，最近 7 天偏轻。',
    evidence: [
      { icon: 'activity', text: '7 天负荷 420 点', tone: 'neutral' },
      { icon: 'calendar', text: '连续 3 周训练量接近', tone: 'good' },
      { icon: 'shield', text: '没有连续高强度日', tone: 'good' },
    ],
    action: '总量 +10%，只加 Z2 时长；下周安排一次节奏跑。',
    level: 'low',
    acwr: 0.72,
    caveat: null,
    ...patch,
  }
}

describe('首页决策卡', () => {
  it('给出动词、ACWR、三条依据与可执行建议', () => {
    render(
      <DecisionCard
        decision={decision()}
        model="banister"
        weekLabel="12/08–12/14"
        historyDays={35}
        observedDays={35}
        isDemo={false}
      />,
    )

    expect(screen.getByRole('heading', { name: /加量/ })).toBeTruthy()
    expect(screen.getByText('0.72')).toBeTruthy()
    expect(screen.getByText('偏低')).toBeTruthy()
    expect(screen.getByText('7 天负荷 420 点')).toBeTruthy()
    expect(screen.getByText(/总量 \+10%/)).toBeTruthy()
    expect(screen.getByText('基线 35 天')).toBeTruthy()
    expect(screen.queryByText('示例')).toBeNull()
  })

  it('数据不足时不显示 ACWR 数字，只说明记录天数', () => {
    render(
      <DecisionCard
        decision={decision({
          verdict: 'insufficient',
          verb: '本周无训练',
          reason: '近 7 天没有训练记录。',
          evidence: [{ icon: 'calendar', text: '有记录 1 天', tone: 'warn' }],
          action: '先确认是计划休息还是缺记录。',
          level: 'unknown',
          acwr: null,
        })}
        model="banister"
        weekLabel="12/08–12/14"
        historyDays={27}
        observedDays={1}
        isDemo
      />,
    )

    expect(screen.getByRole('heading', { name: /本周无训练/ })).toBeTruthy()
    expect(screen.queryByText(/急性\/慢性负荷比/)).toBeNull()
    expect(screen.getByText('记录 1 天 · 跨度 27 天')).toBeTruthy()
    expect(screen.getByText('示例')).toBeTruthy()
  })
})
