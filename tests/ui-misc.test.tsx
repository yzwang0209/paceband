// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AboutPage } from '../src/pages/About'
import { RpePicker } from '../src/components/RpePicker'
import { SettingsDrawer } from '../src/components/SettingsDrawer'
import { DEFAULT_ATHLETE, useStore } from '../src/lib/store'
import { useUI } from '../src/lib/ui'
import type { Workout } from '../src/lib/types'

const workout: Workout = {
  id: 'rpe-1',
  date: '2026-12-08',
  startAt: '2026-12-08T07:00:00.000Z',
  type: 'easy',
  durationMin: 40,
  distanceKm: 6.7,
  avgHr: null,
  maxHr: null,
  samples: null,
  source: 'manual',
  hasHr: false,
  loadBasis: 'pace',
  rpe: null,
  elevationGainM: null,
  title: null,
  note: null,
  importedAt: '2026-12-08T08:00:00.000Z',
}

beforeEach(() => {
  useStore.setState({ workouts: [workout], athlete: DEFAULT_ATHLETE, isDemo: false, hasHydrated: true })
  useUI.setState({ toasts: [] })
})

afterEach(cleanup)

describe('关于页', () => {
  it('说明方法与局限，并显示版本号', () => {
    const { container } = render(<AboutPage version="1.2.3" />)
    const text = container.textContent ?? ''
    expect(text).toContain('方法与局限')
    expect(text).toContain('1.2.3')
    expect(text).toContain('不构成医疗建议')
  })
})

describe('RPE 选择器', () => {
  it('点选 RPE 后写入记录并提示重算', () => {
    const onSelect = vi.fn()
    render(<RpePicker workout={workout} onSelect={onSelect} />)

    fireEvent.click(screen.getByRole('button', { name: /^RPE 7/ }))

    expect(useStore.getState().workouts[0]!.rpe).toBe(7)
    expect(onSelect).toHaveBeenCalled()
    expect(useUI.getState().toasts.at(-1)?.text).toContain('已记录 RPE 7')
  })

  it('已选中的 RPE 会标记为按下状态', () => {
    useStore.setState({ workouts: [{ ...workout, rpe: 5 }] })
    render(<RpePicker workout={{ ...workout, rpe: 5 }} />)
    expect(screen.getByRole('button', { name: /^RPE 5/ }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('设置抽屉', () => {
  it('修改年龄并保存后写入运动员参数', () => {
    const { container } = render(<SettingsDrawer open onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: /运动员参数/ })).toBeTruthy()

    fireEvent.change(container.querySelector('#age') as HTMLInputElement, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: /保存并重算/ }))

    expect(useStore.getState().athlete.age).toBe(40)
    expect(useUI.getState().toasts.at(-1)?.text).toContain('已保存')
  })

  it('未打开时不渲染', () => {
    const { container } = render(<SettingsDrawer open={false} onClose={() => {}} />)
    expect(container.innerHTML).toBe('')
  })
})
