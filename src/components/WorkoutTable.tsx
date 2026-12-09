/** 训练记录表格：今日页的紧凑版与记录页的完整版共用 */
import type { WorkoutAnalysis } from '../lib/types'
import { fmtDuration, fmtHr, fmtKm, fmtLoad, fmtPace, fmtWeekdayShort } from '../lib/format'
import { ArrowUpRight, Check } from 'lucide-react'
import { SourceBadge, TypeLabel } from './primitives'

export function WorkoutTable({
  analyses,
  compact = false,
  selectable = false,
  selected,
  onToggle,
  onToggleAll,
  onOpen,
}: {
  analyses: WorkoutAnalysis[]
  compact?: boolean
  selectable?: boolean
  selected?: Set<string>
  onToggle?: (id: string) => void
  onToggleAll?: () => void
  onOpen: (id: string) => void
}) {
  const allSelected = selectable && analyses.length > 0 && analyses.every((a) => selected?.has(a.workout.id))

  return (
    <div className="table-wrap table-wrap--desktop">
      <table className="table">
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" className="col-check">
                <button
                  type="button"
                  className={`checkbox ${allSelected ? 'is-checked' : ''}`}
                  aria-label="全选"
                  aria-pressed={allSelected}
                  onClick={onToggleAll}
                >
                  <Check aria-hidden />
                </button>
              </th>
            ) : null}
            <th scope="col" className="col-date">
              日期
            </th>
            <th scope="col" className="col-type">
              类型
            </th>
            <th scope="col">距离</th>
            <th scope="col">时长</th>
            {compact ? null : <th scope="col">配速</th>}
            {compact ? null : <th scope="col">心率</th>}
            <th scope="col">负荷</th>
            <th scope="col">来源</th>
            {compact ? (
              <th scope="col">
                <span className="sr-only">打开</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {analyses.map((a) => {
            const w = a.workout
            const pace = w.distanceKm && w.distanceKm > 0.2 ? (w.durationMin * 60) / w.distanceKm : null
            return (
              <tr
                key={w.id}
                className={`row-link ${selected?.has(w.id) ? 'is-selected' : ''}`}
                onClick={() => onOpen(w.id)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onOpen(w.id)
                  }
                }}
              >
                {selectable ? (
                  <td className="col-check" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={`checkbox ${selected?.has(w.id) ? 'is-checked' : ''}`}
                      aria-label={`选择 ${w.date} 的记录`}
                      aria-pressed={selected?.has(w.id) ?? false}
                      onClick={() => onToggle?.(w.id)}
                    >
                      <Check aria-hidden />
                    </button>
                  </td>
                ) : null}
                <td className="col-date">
                  <span className="table__date">{w.date.slice(5).replace('-', '/')}</span>
                  <span className="table__sub">周{fmtWeekdayShort(w.date)}</span>
                </td>
                <td className="col-type">
                  <TypeLabel type={w.type} />
                </td>
                <td className="num">{fmtKm(w.distanceKm)}</td>
                <td className="num">{fmtDuration(w.durationMin)}</td>
                {compact ? null : <td className="num">{fmtPace(pace)}</td>}
                {compact ? null : (
                  <td className="num">
                    {fmtHr(w.avgHr)}
                    {!w.hasHr ? (
                      <span className="table__sub">{w.rpe !== null ? `RPE ${w.rpe}` : '估算'}</span>
                    ) : null}
                  </td>
                )}
                <td className="num">{fmtLoad(a.load)}</td>
                <td>
                  <SourceBadge source={w.source} />
                </td>
                {compact ? (
                  <td>
                    <ArrowUpRight width={13} height={13} aria-hidden />
                  </td>
                ) : null}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
