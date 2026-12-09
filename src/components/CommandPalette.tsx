/** ⌘K 搜索：跳记录、打开单次、常用动作 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Activity, CornerDownLeft, FileSearch, Info, Search, Settings2, UploadCloud } from 'lucide-react'
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import type { Route } from '../lib/router'
import { TYPE_LABEL, fmtDayShort, fmtKm } from '../lib/format'

interface Item {
  id: string
  label: string
  meta: string
  icon: 'workout' | 'action'
  run: () => void
}

export function CommandPalette({
  open,
  onClose,
  navigate,
}: {
  open: boolean
  onClose: () => void
  navigate: (r: Route) => void
}) {
  const workouts = useStore((s) => s.workouts)
  const openImport = useUI((s) => s.openImport)
  const openSettings = useUI((s) => s.openSettings)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      const t = setTimeout(() => inputRef.current?.focus(), 20)
      return () => clearTimeout(t)
    }
    return undefined
  }, [open])

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase()
    const actions: Item[] = [
      {
        id: 'a-import',
        label: '导入跑步记录',
        meta: 'FIT / GPX / TCX / CSV',
        icon: 'action',
        run: () => {
          onClose()
          openImport()
        },
      },
      {
        id: 'a-load',
        label: '打开负荷分析',
        meta: '12 周',
        icon: 'action',
        run: () => {
          onClose()
          navigate({ name: 'load' })
        },
      },
      {
        id: 'a-records',
        label: '全部记录',
        meta: '列表与筛选',
        icon: 'action',
        run: () => {
          onClose()
          navigate({ name: 'records' })
        },
      },
      {
        id: 'a-settings',
        label: '运动员参数设置',
        meta: '心率区间',
        icon: 'action',
        run: () => {
          onClose()
          openSettings()
        },
      },
      {
        id: 'a-about',
        label: '方法与局限说明',
        meta: '模型 / 隐私 / 免责',
        icon: 'action',
        run: () => {
          onClose()
          navigate({ name: 'about' })
        },
      },
    ]
    if (!q) return actions

    const matches = workouts
      .filter((w) => {
        const hay =
          `${w.date} ${TYPE_LABEL[w.type]} ${w.type} ${w.distanceKm ?? ''} ${w.note ?? ''}`.toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 8)
      .map<Item>((w) => ({
        id: w.id,
        label: `${fmtDayShort(w.date)} · ${TYPE_LABEL[w.type]} · ${fmtKm(w.distanceKm)} km`,
        meta: `负荷 ${w.durationMin}′`,
        icon: 'workout',
        run: () => {
          onClose()
          navigate({ name: 'workout', id: w.id })
        },
      }))
    return [...matches, ...actions.filter((a) => a.label.toLowerCase().includes(q))]
  }, [query, workouts, navigate, onClose, openImport, openSettings])

  useEffect(() => {
    setActive(0)
  }, [query])

  if (!open) return null

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((v) => Math.min(items.length - 1, v + 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((v) => Math.max(0, v - 1))
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      items[active]?.run()
    }
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label="搜索">
        <div className="palette" onKeyDown={onKey}>
          <div className="palette__input">
            <Search aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索训练（日期、类型、距离）或动作…"
              aria-label="搜索"
            />
            <button type="button" className="kbd" onClick={onClose}>
              ESC
            </button>
          </div>
          <div className="palette__list">
            {items.length === 0 ? (
              <div className="palette__item" style={{ color: 'var(--muted)' }}>
                <FileSearch aria-hidden />
                没有匹配的记录
              </div>
            ) : (
              items.map((item, i) => {
                const Icon =
                  item.icon === 'workout'
                    ? Activity
                    : item.id === 'a-import'
                      ? UploadCloud
                      : item.id === 'a-settings'
                        ? Settings2
                        : Info
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`palette__item ${i === active ? 'is-active' : ''}`}
                    onMouseEnter={() => setActive(i)}
                    onClick={item.run}
                  >
                    <Icon aria-hidden />
                    {item.label}
                    <span className="palette__meta">{item.meta}</span>
                  </button>
                )
              })
            )}
          </div>
          <div className="palette__hint">
            <span>↑↓ 选择</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <CornerDownLeft width={11} height={11} aria-hidden /> 打开
            </span>
            <span>ESC 关闭</span>
          </div>
        </div>
      </div>
    </>
  )
}
