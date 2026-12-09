/**
 * 全局状态：运动员参数 + 训练记录（IndexedDB 持久化，不上传）
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Athlete, LoadModel, Workout } from './types'
import { stateStorage, STORAGE_KEY } from './idb'
import { createDemoWorkouts, DEMO_NOTE } from './demo'
import { todayKey } from './date'
import { clamp } from './math'
import { isDuplicate } from './duplicates'

export const DEFAULT_ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: null,
  hrMax: 188,
  hrMaxSource: 'estimated',
  hrRest: 52,
  model: 'banister',
  thresholdPaceSecPerKm: null,
}

interface StoreState {
  athlete: Athlete
  workouts: Workout[]
  isDemo: boolean
  hasHydrated: boolean
  addWorkouts: (list: Workout[]) => { added: number; duplicates: number; replacedDemo: number }
  updateWorkout: (id: string, patch: Partial<Workout>) => void
  removeWorkouts: (ids: string[]) => number
  removeDemoWorkouts: () => number
  clearAll: () => void
  loadDemo: () => number
  updateAthlete: (patch: Partial<Athlete>) => void
  setModel: (model: LoadModel) => void
  setHydrated: (v: boolean) => void
}

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      athlete: DEFAULT_ATHLETE,
      workouts: [],
      isDemo: false,
      hasHydrated: false,

      addWorkouts: (list) => {
        const existing = get().workouts
        const demos = existing.filter(isDemoNote)
        // 导入真实记录时，示例数据自动退出，避免「示例 + 真实」混算出误导性结论。
        // 判重也只和真实记录比较：同一次活动的示例记录不应阻止真实文件入库。
        const realExisting = demos.length > 0 ? existing.filter((w) => !isDemoNote(w)) : existing
        const accepted: Workout[] = []
        let duplicates = 0
        for (const w of list) {
          if (realExisting.some((e) => isDuplicate(e, w)) || accepted.some((e) => isDuplicate(e, w))) {
            duplicates++
            continue
          }
          accepted.push(w)
        }
        const replacedDemo = accepted.length > 0 ? demos.length : 0
        if (accepted.length > 0) {
          const merged = [...realExisting, ...accepted].sort((a, b) => a.date.localeCompare(b.date))
          set({ workouts: merged, isDemo: merged.some(isDemoNote) })
        }
        return { added: accepted.length, duplicates, replacedDemo }
      },

      updateWorkout: (id, patch) => {
        const next = get().workouts.map((w) => {
          if (w.id !== id) return w
          const merged = { ...w, ...patch }
          if (patch.rpe !== undefined) {
            merged.loadBasis = merged.hasHr
              ? 'hr'
              : patch.rpe !== null
                ? 'rpe'
                : merged.distanceKm !== null && merged.durationMin > 0
                  ? 'pace'
                  : 'none'
          }
          return merged
        })
        set({ workouts: next })
      },

      removeWorkouts: (ids) => {
        const setIds = new Set(ids)
        const before = get().workouts.length
        const next = get().workouts.filter((w) => !setIds.has(w.id))
        set({ workouts: next })
        return before - next.length
      },

      removeDemoWorkouts: () => {
        const before = get().workouts.length
        const next = get().workouts.filter((w) => !isDemoNote(w))
        set({ workouts: next, isDemo: false })
        return before - next.length
      },

      clearAll: () => set({ workouts: [], isDemo: false }),

      loadDemo: () => {
        // 已有真实记录时不覆盖，避免「载入示例」变成清空真实数据
        if (get().workouts.some((w) => !isDemoNote(w))) return 0
        const demos = createDemoWorkouts(todayKey(), get().athlete)
        set({ workouts: demos, isDemo: true })
        return demos.length
      },

      updateAthlete: (patch) => {
        const cur = get().athlete
        const next: Athlete = { ...cur, ...patch }
        if (patch.age !== undefined && cur.hrMaxSource === 'estimated' && patch.hrMax === undefined) {
          next.hrMax = clamp(220 - patch.age, 100, 230)
        }
        if (patch.hrMax !== undefined) next.hrMaxSource = 'manual'
        set({ athlete: next })
      },

      setModel: (model) => set({ athlete: { ...get().athlete, model } }),
      setHydrated: (v) => set({ hasHydrated: v }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => stateStorage),
      partialize: (s) => ({ athlete: s.athlete, workouts: s.workouts, isDemo: s.isDemo }),
      /**
       * v1 → v2：新增 RPE、总爬升、采样海拔。
       * 旧记录补 null，避免界面出现 undefined；新字段一律可空，不做猜测性填充。
       */
      migrate: (persisted, version) => {
        const state = persisted as {
          workouts?: (Partial<Workout> & Record<string, unknown>)[]
          athlete?: Athlete
        }
        if (version < 2) {
          state.workouts = (state.workouts ?? []).map((w) => ({
            ...w,
            rpe: w.rpe ?? null,
            elevationGainM: w.elevationGainM ?? null,
            samples: Array.isArray(w.samples)
              ? w.samples.map((s) => ({ ...s, altitude: s.altitude ?? null }))
              : null,
          }))
          if (state.athlete) {
            state.athlete = {
              ...state.athlete,
              thresholdPaceSecPerKm: state.athlete.thresholdPaceSecPerKm ?? null,
            }
          }
        }
        return state as never
      },
      onRehydrateStorage: () => (state, error) => {
        if (state) state.setHydrated(true)
        else if (error) setTimeout(() => useStore.setState({ hasHydrated: true }), 0)
      },
    },
  ),
)

export function isDemoNote(w: Workout): boolean {
  return (w.note ?? '').includes('示例数据') || (w.note ?? '').includes(DEMO_NOTE)
}
