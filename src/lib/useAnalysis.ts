import { useMemo } from 'react'
import { buildAnalysis, type Analysis } from './series'
import { useStore } from './store'
import { todayKey } from './date'

/** 全站唯一的派生指标入口：workouts / athlete / model 变化时才重算 */
export function useAnalysis(asOf: string = todayKey()): Analysis {
  const workouts = useStore((s) => s.workouts)
  const athlete = useStore((s) => s.athlete)
  return useMemo(() => buildAnalysis(workouts, athlete, athlete.model, asOf), [workouts, athlete, asOf])
}
