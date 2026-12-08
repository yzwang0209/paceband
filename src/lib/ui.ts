/** 临时 UI 状态（不持久化）：导入面板、设置、搜索、提示 */
import { create } from 'zustand'
import type { WorkoutDraft } from './parse/normalize'

export type ToastTone = 'info' | 'success' | 'warn' | 'error'

/** 导入面板的三个页签 */
export type ImportTab = 'guide' | 'files' | 'manual'

/** 决策树上的四条路径 */
export type GuidePath = 'watch' | 'app-web' | 'app-manual' | 'none'

export interface ToastItem {
  id: number
  text: string
  tone: ToastTone
}

interface UIState {
  settingsOpen: boolean
  importOpen: boolean
  importTab: ImportTab
  guidePath: GuidePath
  searchOpen: boolean
  review: { drafts: WorkoutDraft[]; failures: { file: string; message: string }[] } | null
  toasts: ToastItem[]
  openSettings: () => void
  closeSettings: () => void
  /** 打开导入面板；可指定落在哪个页签、决策树选中哪条路径 */
  openImport: (tab?: ImportTab, path?: GuidePath) => void
  setImportTab: (tab: ImportTab) => void
  setGuidePath: (path: GuidePath) => void
  closeImport: () => void
  setSearch: (v: boolean) => void
  setReview: (review: UIState['review']) => void
  toast: (text: string, tone?: ToastTone) => void
  dismiss: (id: number) => void
}

let toastId = 1

export const useUI = create<UIState>((set) => ({
  settingsOpen: false,
  importOpen: false,
  importTab: 'guide',
  guidePath: 'watch',
  searchOpen: false,
  review: null,
  toasts: [],
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  openImport: (tab = 'guide', path = 'watch') => set({ importOpen: true, importTab: tab, guidePath: path }),
  setImportTab: (tab) => set({ importTab: tab }),
  setGuidePath: (path) => set({ guidePath: path }),
  closeImport: () => set({ importOpen: false }),
  setSearch: (v) => set({ searchOpen: v }),
  setReview: (review) => set({ review }),
  toast: (text, tone = 'info') => {
    const id = toastId++
    set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }))
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, 4200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
