# 架构

## 一句话

单页应用，所有计算在浏览器内完成：文件 → 解析（Worker）→ 统一 Workout → 一次派生计算 → 界面只读结果。

```
┌────────────┐   拖拽/选择    ┌──────────────────────┐
│  FIT/GPX   │ ─────────────▶ │ parse/index.ts       │
│  TCX/CSV   │                │  ├─ FIT → Worker     │
└────────────┘                │  ├─ CSV → Worker     │
                              │  ├─ GPX → DOMParser  │
                              │  └─ TCX → DOMParser  │
                              └──────────┬───────────┘
                                         │ WorkoutDraft[]
                              ┌──────────▼───────────┐
                              │ normalize + validate │  字段校验、缺失值 null 化
                              └──────────┬───────────┘
                                         │ Workout[]
                              ┌──────────▼───────────┐
                              │ Zustand + IndexedDB  │  本机持久化
                              └──────────┬───────────┘
                                         │
                              ┌──────────▼───────────┐
                              │ series.buildAnalysis │  负荷/区间/ACWR/解耦/预测/决策
                              └──────────┬───────────┘
                                         │ Analysis（只读）
                              ┌──────────▼───────────┐
                              │ pages / components   │  手写 SVG 图表
                              └──────────────────────┘
```

## 目录职责

| 路径                     | 职责                             | 不允许做的事               |
| ------------------------ | -------------------------------- | -------------------------- |
| `lib/parse/*`            | 把四种格式变成 `WorkoutDraft`    | 不写 store，不算负荷       |
| `lib/parse/normalize.ts` | 清洗采样、补算汇总、统一字段     | 不做展示格式化             |
| `lib/validate.ts`        | 全部范围与一致性规则             | 不依赖 React               |
| `lib/load.ts`            | 三种 TRIMP、强度估算、负荷置信度 | 不做区间展示聚合           |
| `lib/gap.ts`             | 海拔平滑、爬升、GAP 速度         | 不读 store，不决定 UI      |
| `lib/rpe.ts`             | RPE 表、个人 RPE→%HRR 校准、sRPE | 不直接算 TRIMP             |
| `lib/energy.ts`          | ACSM 能量估算                    | 不参与 ACWR                |
| `lib/zones.ts`           | 区间定义、区间时间、PI           | 不读 store                 |
| `lib/acwr.ts`            | EWMA / rolling / bootstrap       | 不决定 UI 颜色             |
| `lib/series.ts`          | 唯一派生入口，产出 `Analysis`    | 不直接改 store             |
| `lib/store.ts`           | 记录与运动员参数                 | 不存派生结果（避免脏数据） |
| `components/*`           | 展示与交互                       | 不重复实现算法             |
| `pages/*`                | 组合组件                         | 不各自计算指标             |

**硬约束：所有派生指标只由 `buildAnalysis()` 产出。** 界面组件里出现的任何数字都必须来自 `Analysis`，否则不同页面会给出不一致的结论。

## 解析：为什么 GPX / TCX 不在 Worker

- FIT 是二进制且单文件可达数 MB，`fit-file-parser` 解析 3000 条记录会占用主线程，必须放 Worker。
- CSV 可能上千行、编码不统一（UTF-8 / GBK），一并放 Worker，主线程只处理结果。
- GPX / TCX 依赖 `DOMParser`（Worker 中不可用），且文件本身是文本、结构简单，放主线程。
- GPX 只有在没有设备 `totalDistance` 时才读取 `lat/lon` 做内存距离兜底；坐标不写入 Workout、不上传。TCX 同理。

Worker 协议：

```ts
// 主线程 → Worker
{ id: number, kind: 'fit' | 'csv', name: string, buffer: ArrayBuffer }
// Worker → 主线程
{ id, ok: true, drafts: WorkoutDraft[], errors: string[] }
{ id, ok: false, error: string }
```

每个文件独立 id，单个失败不影响其余文件；`ArrayBuffer` 以 transferable 传递，避免拷贝。

## 派生计算流水线

```ts
buildAnalysis(workouts, athlete, model, asOf):
  1. 按日期升序 → analyzeAll()：为每条训练算区间时间、加权强度、负荷
  2. 构建逐日序列（含休息日，负荷 0）→ acwrSeries()
  3. 周聚合（周一起）→ 当前周、上周同期、近 12 周
  4. 近 7 天：区间合计 → 三区百分比 → PI、单调性、应变
  5. 解耦（逐次）→ 最近一次长距离
  6. Riegel 预测
  7. decide() 生成结论
```

关键设计：

- **日序列含休息日**：ACWR 的分母是 28 个自然日，不能只统计有训练的日子。
- **bootstrap 只算最近 140 天**：多年数据时避免 1000 次重采样拖慢首屏；更早的日期不画区间带。
- **`useAnalysis()` 用 `useMemo`** 依赖 `workouts / athlete / model / asOf`，切页不重算。
- **模型对比复用区间时间**：`loadForModel()` 只换加权方式，不重新解析采样。

## 状态与持久化

- `useStore`（Zustand + persist）保存 `athlete / workouts / isDemo`，写入 IndexedDB（`paceband` 库，`kv` 表）。
- 浏览器不支持 IndexedDB 时退回 `localStorage`，再不行退到内存（仅当前会话）。
- 不持久化任何派生结果：模型切换、参数修改后全部重算，避免缓存不一致。
- `isDemo` 由记录内容推导：只要还有 `note` 含「示例数据」的记录，就继续提示，避免真实数据与示例混用而不自知。

## 失败处理

| 场景               | 行为                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| 文件格式不支持     | 逐文件报错，不阻断其他文件                                                                        |
| FIT 损坏 / 无会话  | 返回 `errors`，导入面板列出                                                                       |
| 日期无法解析       | 该行标红，不能勾选导入                                                                            |
| 无心率且无距离     | 允许入库，但 `loadBasis = 'none'`，只计次数与时长                                                 |
| 心率超过设定 HRmax | 警告而非拦截（可能是参数设置错误）                                                                |
| 重复记录           | 同日期 + 开始时间差 ≤ 20 分钟（两边都有 startAt 时）+ 时长差 ≤ 1 分钟 + 距离差 ≤ 0.15 km 自动跳过 |

## 可访问性与响应式

- 图表均为 `role="img"` + `aria-label`，并可切换为数据表
- ACWR 图聚焦后 ←/→ 移动读数，Esc 关闭浮层
- 语义色永远配文字（合理 / 偏高 / 高风险），不单靠颜色
- 断点：1200 / 860 / 520；移动端表格改卡片，触控目标 ≥ 44px

## 测试

- `vitest` 覆盖纯函数：TRIMP、区间积分、ACWR（含除零与全零窗口）、bootstrap 可复现、解耦、分段、Riegel、CSV/TCX/GPX 解析、字段校验、跨年周；本地真机导出文件作为夹具回归（夹具不纳入仓库，缺失时自动跳过）。
- 示例数据生成后跑一遍 `buildAnalysis`，断言负荷可算、ACWR 在合理范围、决策有明确动词。
- 解析与导入流程用 Playwright 手工回归（见 README 的示例文件）。

## 部署

Vite `base: './'`，产物为纯静态文件；`.github/workflows/deploy.yml` 在 push `main` 时构建并发布到 GitHub Pages。无服务端依赖。
