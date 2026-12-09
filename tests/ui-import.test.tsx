// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImportDialog } from '../src/components/ImportDialog'
import { useStore, DEFAULT_ATHLETE } from '../src/lib/store'
import { useUI } from '../src/lib/ui'

beforeEach(() => {
  useStore.setState({ workouts: [], isDemo: false, hasHydrated: true, athlete: DEFAULT_ATHLETE })
  useUI.setState({ importTab: 'guide', guidePath: 'watch', importOpen: true, toasts: [] })
})

afterEach(cleanup)

function renderDialog() {
  const onClose = vi.fn()
  const view = render(<ImportDialog open onClose={onClose} initialFiles={null} />)
  return { view, onClose }
}

describe('导入弹窗', () => {
  it('默认展示导出引导，三种方式都能切换', () => {
    const { view } = renderDialog()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(view.container.textContent).toContain('导入跑步记录')
    expect(view.container.textContent).toContain('按你记录的方式选一条路')

    fireEvent.click(screen.getByRole('tab', { name: /拖入文件/ }))
    expect(view.container.textContent).toContain('FIT / GPX / TCX / CSV 都在本地解析')

    fireEvent.click(screen.getByRole('tab', { name: /手工记一笔/ }))
    expect(view.container.textContent).toContain('没有文件也能记')
  })

  it('关闭按钮触发 onClose', () => {
    const { onClose } = renderDialog()
    fireEvent.click(screen.getAllByRole('button', { name: '关闭' })[0]!)
    expect(onClose).toHaveBeenCalled()
  })
})
