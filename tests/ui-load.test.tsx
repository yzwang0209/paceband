// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LoadPage } from '../src/pages/Load'
import { buildAnalysis } from '../src/lib/series'
import { createDemoWorkouts } from '../src/lib/demo'
import { DEFAULT_ATHLETE } from '../src/lib/store'

const ASOF = '2026-12-08'
const demos = createDemoWorkouts(ASOF, DEFAULT_ATHLETE)

afterEach(cleanup)

function tableOf(container: HTMLElement) {
  return container.querySelector('table') as HTMLTableElement
}

describe('负荷页三模型判定', () => {
  it('只有一条旧记录时，三种模型都显示数据不足', () => {
    const analysis = buildAnalysis([{ ...demos[0]!, date: '2026-09-15', id: 'old' }], DEFAULT_ATHLETE, 'banister', ASOF)
    const { container } = render(<LoadPage analysis={analysis} />)

    expect(screen.getByText('数据不足，不给结论')).toBeTruthy()
    expect(screen.queryByText('结论一致')).toBeNull()

    const rows = within(tableOf(container)).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell')
      expect(cells[2]!.textContent).toBe('—')
      expect(cells[3]!.textContent).toBe('数据不足')
    }
    expect(container.textContent).toContain('不等于「该加量」')
  })

  it('基线足够时给出正常 ACWR 与判定', () => {
    const analysis = buildAnalysis(demos, DEFAULT_ATHLETE, 'banister', ASOF)
    const { container } = render(<LoadPage analysis={analysis} />)

    expect(container.textContent).not.toContain('数据不足，不给结论')
    const rows = within(tableOf(container)).getAllByRole('row').slice(1)
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell')
      expect(cells[2]!.textContent).not.toBe('—')
      expect(['加量', '维持', '减量']).toContain(cells[3]!.textContent)
    }
  })
})
