/** 记录：筛选、搜索、批量删除、手工添加、导出 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Plus, Search, Trash2, X } from 'lucide-react'
import type { Analysis } from '../lib/series'
import type { Route, ZoneKey } from '../lib/router'
import type { WorkoutAnalysis, WorkoutType } from '../lib/types'
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import { TYPE_LABEL, fmtDuration, fmtHr, fmtKm, fmtLoad, fmtPace, fmtWeekdayShort } from '../lib/format'
import { downloadFile, toCsv } from '../lib/export'
import { WorkoutTable } from '../components/WorkoutTable'
import { ManualEntry } from '../components/ManualEntry'
import { EmptyState } from '../components/EmptyState'
import { Chip, SourceBadge, TypeLabel } from '../components/primitives'
import { Check } from 'lucide-react'

const TYPES: WorkoutType[] = ['easy', 'long', 'tempo', 'interval', 'race', 'other']
const ZONE_LABEL: Record<ZoneKey, string> = { low: '低强度', mid: '中等强度', high: '高强度' }
/** 一页 20 条：49 条记录不再一次性铺 6500px，也避免移动端滚动到失去上下文 */
const PAGE_SIZE = 20

/** 以该次训练占比最大的三区作为「主导强度」 */
function dominantZone(a: WorkoutAnalysis): ZoneKey | null {
  const t = a.triple
  if (!t) return null
  if (t.low + t.mid + t.high <= 0.01) return null
  if (t.low >= t.mid && t.low >= t.high) return 'low'
  if (t.mid >= t.high) return 'mid'
  return 'high'
}

export function RecordsPage({
  analysis,
  navigate,
  zone,
}: {
  analysis: Analysis
  navigate: (r: Route) => void
  zone?: ZoneKey
}) {
  const removeWorkouts = useStore((s) => s.removeWorkouts)
  const toast = useUI((s) => s.toast)

  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | WorkoutType>('all')
  const [range, setRange] = useState<'all' | '30' | '90'>('all')
  const [hr, setHr] = useState<'all' | 'hr' | 'nohr'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [zoneFilter, setZoneFilter] = useState<'all' | ZoneKey>(zone ?? 'all')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setZoneFilter(zone ?? 'all')
  }, [zone])

  // 筛选条件一变就回到第一页，避免停在一个已不存在的页码上
  useEffect(() => {
    setPage(1)
  }, [query, type, range, hr, zoneFilter])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return analysis.analyses.filter((a) => {
      const w = a.workout
      if (type !== 'all' && w.type !== type) return false
      if (zoneFilter !== 'all' && dominantZone(a) !== zoneFilter) return false
      if (hr === 'hr' && !w.hasHr) return false
      if (hr === 'nohr' && w.hasHr) return false
      if (range !== 'all') {
        const days = Number(range)
        const diff = (Date.now() - new Date(`${w.date}T00:00:00`).getTime()) / 86400000
        if (diff > days) return false
      }
      if (q) {
        const hay =
          `${w.date} ${TYPE_LABEL[w.type]} ${w.type} ${w.distanceKm ?? ''} ${w.note ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [analysis.analyses, query, type, range, hr, zoneFilter])

  const filteredLoad = filtered.reduce((s, a) => s + (a.load ?? 0), 0)
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selectedIds = [...selected]

  const exportRecords = () => {
    const rows: (string | number | null)[][] = [
      [
        'date',
        'type',
        'distance_km',
        'duration_min',
        'avg_pace',
        'avg_hr',
        'max_hr',
        'load',
        'source',
        'basis',
        'note',
      ],
    ]
    for (const a of filtered) {
      const w = a.workout
      rows.push([
        w.date,
        w.type,
        w.distanceKm === null ? '' : w.distanceKm.toFixed(2),
        w.durationMin.toFixed(2),
        w.distanceKm ? fmtPace((w.durationMin * 60) / w.distanceKm) : '',
        w.avgHr ?? '',
        w.maxHr ?? '',
        a.load === null ? '' : Math.round(a.load),
        w.source,
        a.loadBasis,
        w.note ?? '',
      ])
    }
    downloadFile(`paceband-records-${analysis.asOf}.csv`, toCsv(rows))
    toast(`已导出 ${filtered.length} 条记录`, 'success')
  }

  if (!analysis.hasData) {
    return (
      <div className="page">
        <div className="section-head">
          <h1 className="section-head__title" style={{ fontFamily: 'var(--font-display)', fontSize: 24 }}>
            记录
          </h1>
        </div>
        <EmptyState />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="records-head">
        <div>
          <h1>记录</h1>
          <p className="records-head__meta">
            {analysis.workouts.length} 次训练 · 累计 {Math.round(analysis.totals.distanceKm)} km ·{' '}
            {fmtDuration(analysis.totals.minutes)} · 总负荷 {fmtLoad(analysis.totals.load)}
            {filtered.length !== analysis.workouts.length ? ` · 当前筛选 ${filtered.length} 条` : ''}
          </p>
        </div>
        <span className="spacer" />
        <button type="button" className="btn btn--sm" onClick={() => setManualOpen(true)}>
          <Plus aria-hidden />
          手工添加
        </button>
        <button type="button" className="btn btn--sm" onClick={exportRecords}>
          <Download aria-hidden />
          导出
        </button>
      </div>

      <section className="card records-card">
        <div className="toolbar">
          <div className="search">
            <Search aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索日期、类型或备注…"
              aria-label="搜索记录"
            />
          </div>
          <select
            className="select"
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
            aria-label="按类型筛选"
          >
            <option value="all">全部类型</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={range}
            onChange={(e) => setRange(e.target.value as typeof range)}
            aria-label="按时间范围筛选"
          >
            <option value="all">全部时间</option>
            <option value="30">最近 30 天</option>
            <option value="90">最近 90 天</option>
          </select>
          <select
            className="select"
            value={hr}
            onChange={(e) => setHr(e.target.value as typeof hr)}
            aria-label="按心率筛选"
          >
            <option value="all">心率：全部</option>
            <option value="hr">仅含心率</option>
            <option value="nohr">仅无心率</option>
          </select>
          {zoneFilter !== 'all' ? (
            <Chip tone="cyan">
              强度：{ZONE_LABEL[zoneFilter]}
              <button
                type="button"
                onClick={() => setZoneFilter('all')}
                aria-label="清除强度筛选"
                style={{ marginLeft: 4, color: 'inherit', lineHeight: 1 }}
              >
                ×
              </button>
            </Chip>
          ) : null}
          <span className="spacer" />
          <span className="field__hint">
            {filtered.length} 条 · 负荷 {fmtLoad(filteredLoad)}
          </span>
        </div>

        <WorkoutTable
          analyses={pageItems}
          selectable
          selected={selected}
          onToggle={(id) =>
            setSelected((prev) => {
              const next = new Set(prev)
              if (next.has(id)) next.delete(id)
              else next.add(id)
              return next
            })
          }
          onToggleAll={() =>
            setSelected((prev) => {
              const allOnPage = pageItems.every((a) => prev.has(a.workout.id))
              const next = new Set(prev)
              for (const a of pageItems) {
                if (allOnPage) next.delete(a.workout.id)
                else next.add(a.workout.id)
              }
              return next
            })
          }
          onOpen={(id) => navigate({ name: 'workout', id })}
        />

        <div className="record-cards">
          {pageItems.map((a) => {
            const w = a.workout
            const pace = w.distanceKm && w.distanceKm > 0.2 ? (w.durationMin * 60) / w.distanceKm : null
            return (
              <div
                className="record-card"
                key={w.id}
                onClick={() => navigate({ name: 'workout', id: w.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') navigate({ name: 'workout', id: w.id })
                }}
              >
                <div className="record-card__top">
                  <span className="record-card__date">
                    {w.date.slice(5).replace('-', '/')} 周{fmtWeekdayShort(w.date)}
                  </span>
                  <TypeLabel type={w.type} />
                  <SourceBadge source={w.source} />
                </div>
                <div className="record-card__load">
                  {fmtLoad(a.load)}
                  <small>LOAD</small>
                </div>
                <div className="record-card__stats">
                  <span>{fmtKm(w.distanceKm)} km</span>
                  <span>{fmtDuration(w.durationMin)}</span>
                  <span>{fmtPace(pace)}</span>
                  <span>
                    {w.hasHr ? `${fmtHr(w.avgHr)} bpm` : w.rpe !== null ? `RPE ${w.rpe}` : '无心率'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        {filtered.length === 0 ? <div className="chart-empty">没有符合筛选条件的记录。</div> : null}

        <div className="records-card__foot">
          {selected.size > 0 ? (
            <>
              <span className="mono">已选 {selected.size} 条</span>
              <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirm(true)}>
                <Trash2 aria-hidden />
                删除所选
              </button>
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => setSelected(new Set())}>
                取消选择
              </button>
              <span className="spacer" />
            </>
          ) : null}
          <span>批量删除需二次确认；删除后所有指标立即重算</span>
          <span className="spacer" />
          <span className="mono">共 {filtered.length} 条</span>
          {pageCount > 1 ? (
            <span className="pager">
              <button
                type="button"
                className="pager__btn"
                aria-label="上一页"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft aria-hidden />
              </button>
              <span className="mono pager__label">
                {currentPage} / {pageCount}
              </span>
              <button
                type="button"
                className="pager__btn"
                aria-label="下一页"
                disabled={currentPage === pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                <ChevronRight aria-hidden />
              </button>
            </span>
          ) : null}
        </div>
      </section>

      <ManualEntry open={manualOpen} onClose={() => setManualOpen(false)} />

      {confirm ? (
        <>
          <div className="scrim" onClick={() => setConfirm(false)} />
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="del-title">
            <div className="modal__panel" style={{ maxWidth: 440 }}>
              <div className="modal__head">
                <div>
                  <div className="modal__title" id="del-title">
                    删除 {selected.size} 条记录？
                  </div>
                  <div className="modal__sub">不可撤销；删除后 ACWR、强度分布与决策都会重算。</div>
                </div>
                <span className="spacer" />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setConfirm(false)}
                  aria-label="关闭"
                >
                  <X aria-hidden />
                </button>
              </div>
              <div className="modal__body" style={{ maxHeight: 220, overflow: 'auto' }}>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {selectedIds.slice(0, 12).map((id) => {
                    const a = analysis.byId[id]
                    if (!a) return null
                    return (
                      <li key={id} className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {a.workout.date} · {TYPE_LABEL[a.workout.type]} · {fmtKm(a.workout.distanceKm)} km
                      </li>
                    )
                  })}
                  {selectedIds.length > 12 ? (
                    <li className="mono" style={{ fontSize: 12 }}>
                      …等 {selectedIds.length} 条
                    </li>
                  ) : null}
                </ul>
              </div>
              <div className="modal__foot">
                <button type="button" className="btn btn--ghost" onClick={() => setConfirm(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => {
                    const n = removeWorkouts(selectedIds)
                    setSelected(new Set())
                    setConfirm(false)
                    toast(`已删除 ${n} 条记录`, 'success')
                  }}
                >
                  <Check aria-hidden />
                  确认删除
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      <div className="row row--wrap" style={{ marginTop: 16, gap: 8 }}>
        <Chip>共 {analysis.workouts.length} 条</Chip>
        <Chip tone="cyan">来源：FIT {analysis.workouts.filter((w) => w.source === 'fit').length}</Chip>
        <Chip tone="cyan">GPX {analysis.workouts.filter((w) => w.source === 'gpx').length}</Chip>
        <Chip tone="cyan">CSV {analysis.workouts.filter((w) => w.source === 'csv').length}</Chip>
        <Chip tone="cyan">手工 {analysis.workouts.filter((w) => w.source === 'manual').length}</Chip>
      </div>
    </div>
  )
}
