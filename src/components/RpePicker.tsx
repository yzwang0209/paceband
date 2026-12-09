/** 一键 RPE：无心率记录的最低成本补录方式 */
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import { rpeLabel } from '../lib/rpe'
import type { Workout } from '../lib/types'

export function RpePicker({ workout, onSelect }: { workout: Workout; onSelect?: () => void }) {
  const updateWorkout = useStore((s) => s.updateWorkout)
  const toast = useUI((s) => s.toast)
  const current = workout.rpe

  return (
    <div className="rpe-picker">
      <div className="rpe-picker__head">
        <span className="rpe-picker__q">这次有多累？</span>
        <span className="rpe-picker__hint">1 很轻松 · 5 有点累 · 10 极限</span>
      </div>
      <div className="rpe-picker__scale" role="group" aria-label="主观用力程度 RPE">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            className={`rpe-picker__btn ${current === n ? 'is-active' : ''}`}
            aria-pressed={current === n}
            aria-label={`RPE ${n}，${rpeLabel(n)}`}
            title={`${n} · ${rpeLabel(n)}`}
            onClick={() => {
              updateWorkout(workout.id, { rpe: n })
              toast(`已记录 RPE ${n}（${rpeLabel(n)}），负荷已重算`, 'success')
              onSelect?.()
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="rpe-picker__note">
        没有心率时，RPE 比按训练类型猜更可靠；填一次，负荷会改用 RPE 估算。有心率记录时还能用于个人校准。
      </p>
    </div>
  )
}
