/**
 * 配速带 PaceBand — 领域模型
 *
 * 约定（全项目一致，禁止在别处另立规则）：
 * 1. 缺失值一律用 `null`，绝不用 0 或 -1 占位；0 只表示「确实是 0」。
 * 2. 时间单位：`durationMin` 与区间时间为分钟，`samples[].t` 为自起跑起的秒。
 * 3. 距离单位：公里（km）；速度单位：米/秒（m/s）；配速单位：秒/公里。
 * 4. 日期：`date` 为本地日历日 `YYYY-MM-DD`（跑者认知里的"哪天跑的"），
 *    `startAt` 为完整 ISO 时间戳（用于排序与跨时区说明）。
 * 5. 负荷单位：分钟·负荷点（min·TRIMP unit），仅在模型内部可比，不跨模型比较绝对值。
 */

export type WorkoutType = 'easy' | 'long' | 'tempo' | 'interval' | 'race' | 'other'
export type WorkoutSource = 'fit' | 'gpx' | 'tcx' | 'csv' | 'manual'
export type LoadModel = 'banister' | 'edwards' | 'lucia'
export type Sex = 'M' | 'F'
export type HrMaxSource = 'estimated' | 'manual' | 'measured'

/** 负荷依据：心率 / RPE / 配速估算 / 无法计算 */
export type LoadBasis = 'hr' | 'rpe' | 'pace' | 'none'
/** 负荷可信度：采样心率最高，RPE 次之，按类型兜底最低 */
export type LoadConfidence = 'high' | 'medium' | 'low' | 'none'
/** 估算来源：个人回归 / 阈值配速 / 类型兜底 / 个人 RPE 校准 / RPE 表 */
export type EstimateBasis = 'pace-observed' | 'pace-threshold' | 'pace-type' | 'rpe-personal' | 'rpe-table'

/** 采样点：t 为自起跑起的秒数，缺失字段为 null */
export interface WorkoutSample {
  t: number
  hr: number | null
  /** m/s */
  speed: number | null
  /** 步/分 */
  cadence: number | null
  /** 海拔（米）；GPX 的 <ele> 或 FIT 的 altitude，用于坡度修正 */
  altitude: number | null
}

/** 坡度修正摘要：GAP = grade adjusted pace */
export interface GapSummary {
  /** samples = 逐点海拔；average = 只有总爬升；none = 无坡度信息 */
  method: 'samples' | 'average' | 'none'
  /** 平均坡度百分比（爬升 / 距离） */
  avgGradePct: number | null
  /** 等效平地速度 m/s */
  gapSpeed: number | null
  /** 等效平地配速 秒/公里 */
  gapPace: number | null
  elevationGainM: number | null
}

export interface Workout {
  id: string
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** ISO 起跑时间，缺失为 null */
  startAt: string | null
  type: WorkoutType
  /** 分钟，> 0 */
  durationMin: number
  /** 公里；null = 未知（不做 0 处理） */
  distanceKm: number | null
  /** 次/分；null = 无心率记录 */
  avgHr: number | null
  maxHr: number | null
  /** 采样序列（按 t 升序），无采样为 null */
  samples: WorkoutSample[] | null
  source: WorkoutSource
  /** 是否存在心率数据（与 avgHr 一致性由 validate 保证） */
  hasHr: boolean
  /** 负荷可用的计算依据：心率 / RPE / 配速估算 / 无法计算 */
  loadBasis: LoadBasis
  /** 主观用力程度 CR10（1–10），可空；无心率时优先于配速估算 */
  rpe: number | null
  /** 总爬升（米），可空；有采样海拔时由采样计算 */
  elevationGainM: number | null
  title: string | null
  note: string | null
  /** 导入时间 ISO，用于"最近导入"排序 */
  importedAt: string
}

export interface Athlete {
  age: number
  sex: Sex
  weightKg: number | null
  hrMax: number
  hrMaxSource: HrMaxSource
  hrRest: number
  model: LoadModel
  /** 阈值配速（秒/公里），约能坚持 1 小时的配速；无心率且无个人回归时的锚点 */
  thresholdPaceSecPerKm: number | null
}

/** 心率区间（储备心率法 Karvonen）：zone 1..5 对应 50–60% … 90–100% HRR */
export interface ZoneDef {
  zone: 1 | 2 | 3 | 4 | 5
  loPct: number
  hiPct: number
  loHr: number
  hiHr: number
}

/** 五区时间（分钟），索引 0..4 对应 Z1..Z5；Z0（<50% HRR）单独记录，不计入 Edwards */
export interface ZoneMinutes {
  z0: number
  z1: number
  z2: number
  z3: number
  z4: number
  z5: number
}

/** 三区聚合：低（Z1+Z2）/ 中（Z3）/ 高（Z4+Z5） */
export interface ZoneTriple {
  low: number
  mid: number
  high: number
}

export interface WorkoutAnalysis {
  workout: Workout
  load: number | null
  loadBasis: LoadBasis
  /** 负荷可信度，决策与界面据此决定是否给结论 */
  loadConfidence: LoadConfidence
  zones: ZoneMinutes | null
  /** 三区聚合时间（分钟） */
  triple: ZoneTriple | null
  /** 时间加权平均强度（%HRR）；无有效心率且无估算时为 null */
  avgPct: number | null
  /** 无心率时采用的估算强度（%HRR），有实测心率时为 null */
  estimatedIntensity: number | null
  /** 估算依据：个人配速回归 / 类型兜底 / 个人 RPE 校准 / RPE 表 */
  estimateBasis: EstimateBasis | null
  /** 坡度修正摘要；无海拔且无总爬升时为 null */
  gap: GapSummary | null
  /** 能量消耗估算（kcal），仅用于展示，不参与负荷与 ACWR */
  kcal: number | null
}

export interface DailyPoint {
  date: string
  /** 当天负荷合计 */
  load: number
  /** 当天训练分钟 */
  minutes: number
  distanceKm: number
  count: number
  /** 当天中"估算负荷"的占比 0..1 */
  estimatedShare: number
  z0: number
  z1: number
  z2: number
  z3: number
  z4: number
  z5: number
  /** 截至当天的 7 天急性负荷 */
  acute: number
  /** 截至当天的 28 天慢性负荷（日均 × 7） */
  chronic: number
  acwrEwma: number | null
  acwrRolling: number | null
  /** bootstrap 95% 区间；样本不足为 null */
  band: [number, number] | null
}

export interface WeekPoint {
  /** 周一 YYYY-MM-DD */
  start: string
  /** 周日 */
  end: string
  load: number
  minutes: number
  distanceKm: number
  count: number
  /** 该周末端的 ACWR（无则 null） */
  acwr: number | null
  /** 用于颜色分档 */
  level: AcwrLevel
  isCurrent: boolean
}

export type AcwrLevel = 'low' | 'optimal' | 'high' | 'danger' | 'unknown'

export interface WeeklySummary {
  start: string
  end: string
  load: number
  minutes: number
  distanceKm: number
  count: number
  qualityCount: number
  monotony: number | null
  strain: number | null
  /** 与上周同期相比的变化率，上周无数据为 null */
  loadDeltaPct: number | null
}

export interface Decision {
  verdict: 'increase' | 'hold' | 'reduce' | 'insufficient'
  /** 页面大动词 */
  verb: string
  /** 一句话理由 */
  reason: string
  /** 三条依据 */
  evidence: { icon: string; text: string; tone: 'neutral' | 'good' | 'warn' | 'risk' }[]
  /** 可执行建议 */
  action: string | null
  level: AcwrLevel
  acwr: number | null
  /** 置信度提示：基线不足等 */
  caveat: string | null
}
