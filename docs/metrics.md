# 指标定义

本文件是数字口径的唯一来源。界面文案、论文与答辩都以这里为准。

## 1. 心率区间（Karvonen / 储备心率法）

```
HRR = HRmax − HRrest
区间边界 = HRrest + HRR × 百分比
```

| 区间 | %HRR | 含义 |
|---|---|---|
| Z0 | < 50% | 热身、恢复（单独统计，不计入 Edwards） |
| Z1 | 50–60% | 轻松 |
| Z2 | 60–70% | 有氧 |
| Z3 | 70–80% | 稳态 |
| Z4 | 80–90% | 阈值 |
| Z5 | 90–100% | 无氧 |

展示用**三区聚合**（同时作为 Lucia 的三区）：

```
低 = Z1 + Z2   （≤70% HRR）
中 = Z3        （70–80%）
高 = Z4 + Z5   （>80%）
```

区间时间由采样积分：相邻采样间隔超过 60 秒按 60 秒计（避免 GPS 丢点把数分钟塞进一个区间）；心率取两端均值，仅一端有效时用该端。

## 2. ACWR（急性/慢性负荷比）

```
acute   = Σ load(最近 7 天)
chronic = Σ load(最近 28 天) / 4          // 7 天等效
ACWR_rolling = acute / chronic

EWMA_7(t)  = α7  × load_t + (1 − α7)  × EWMA_7(t−1)    α7  = 2/8
EWMA_28(t) = α28 × load_t + (1 − α28) × EWMA_28(t−1)   α28 = 2/29
ACWR_ewma  = EWMA_7 / EWMA_28
```

- 逐日序列包含**休息日（负荷 0）**，否则分母口径错误。
- 初始值：EWMA 以第一天的负荷播种。
- 主曲线用 EWMA（对最近负荷更敏感），浅色虚线为 rolling 对照。

### 分级

| 区间 | 判定 |
|---|---|
| < 0.8 | 偏低 |
| 0.8 – 1.3 | 合理 |
| 1.3 – 1.5 | 偏高 |
| > 1.5 | 高风险 |

### 置信带

- 对 28 天窗口做**有放回重采样**（1000 次），每次用重采样后的窗口重新计算 chronic*，并保持 acute 不变，得到 `acute / chronic*` 的分布。
- 取 2.5% 与 97.5% 分位。
- 随机数用固定种子 `mulberry32(20261117)`，同一数据每次得到同一区间，便于回归测试。
- **只反映慢性负荷的抽样不确定性**，不包含 acute 的测量误差，也不包含模型误差。
- 样本 < 28 天不画带；为控制性能，只计算最近 140 天。

### 样本门槛

| 条件 | 行为 |
|---|---|
| 历史 < 21 天 | 不显示比值；首页先给「本次训练」解读与 1/7/21/28 天解锁进度 |
| 21 ≤ 历史 < 28 天 | 显示比值，但标注「EWMA-28 仍在预热」 |
| 28 天窗口负荷全为 0 | 比值为 null，绝不返回 ∞ 或 NaN |

### 与文献的差异

ACWR 本身存在争议（滚动窗口的自相关、比例指标的统计问题等）。本工具的处理方式是：

1. 同时给出 EWMA 与 rolling，让算法差异可见；
2. 给出 bootstrap 区间，而不是一条确定的线；
3. 样本不足时明确拒绝给结论。

## 3. 单调性与应变（Foster）

```
monotony = mean(7 天负荷) / sd(7 天负荷)     // 样本标准差 n−1
strain   = 7 天总负荷 × monotony
```

- 需要完整 7 天数据；不足 7 天返回 null。
- `sd = 0`（每天负荷完全一致）时单调性数学上无定义，返回 null 并在界面说明，不用一个巨大的数字冒充。
- monotony > 2.0 提示「每天强度接近，缺休息日」。

## 4. 强度分布与极化指数（自定义）

```
PI = (低强度% + 高强度%) − 中等强度%
```

范围 −100…+100。

| PI | 解释 |
|---|---|
| > 20 | 两极化明显（多数很容易 + 少量很难） |
| −20…20 | 金字塔 |
| < −20 | 中等强度过多（灰色地带） |

**PI 是本项目的自定义指标，不是文献标准**（文献中的 polarization index 定义不同）。论文中必须明确说明这一点，避免冒充既有指标。

## 5. 有氧解耦（Pa:HR drift）

```
EF_first  = 前半程平均 GAP 速度(m/s) ÷ 前半程平均心率(bpm)
EF_second = 后半程平均 GAP 速度 ÷ 后半程平均心率
decoupling = (EF_first − EF_second) / EF_first × 100%
```

- 有海拔时用 GAP 速度代替原始速度，避免爬坡段被误判为效率下降；无海拔时退回原始速度。
- 以时间中点划分前后半程，不是按采样点数量。
- 仅对：时长 ≥ 40 分钟、类型为轻松/长距离/节奏、前后半程各有 ≥ 8 分钟有效心率与速度采样的训练计算。
- 间歇课不参与（结构本身会造成假漂移）。
- 正值表示后半程效率下降；> 5% 提示有氧耐力、配速控制或补水问题，**不做伤病推断**。
- 同时输出心率漂移 % 与配速变化 %，用于解释解耦的来源。

## 6. 成绩预测（Riegel）

```
T2 = T1 × (D2 / D1)^1.06
```

- 基准：本人记录中 4.5–10.6 km、等效 5K 最快的一次（等效 5K 用同一公式反推）。
- 等效配速需在 2'30"–10'00"/km 之间，否则不采信。
- 同时给出指数 1.10 的保守预测：耐力基础不足时 Riegel 偏乐观。
- 明确标注「粗略估计」，不作为比赛目标。

## 7. 决策规则

```
if ACWR > 1.5        → 减量
else if ACWR > 1.3   → 维持（不加量）
else if ACWR < 0.8   → 加量
else                 → 维持；结构失衡时给结构调整
```

叠加修正：

| 条件 | 建议 |
|---|---|
| 单调性 > 2.0 | 本周插入 1 天完全休息 |
| 解耦 > 5% | 长距离配速下调 5–10 秒/公里 |
| 中强度 > 85% 且无质量课 | 加入一次 20 分钟节奏跑（不加总量） |

输出包含：一个动词、一句理由、三条依据、一条可执行建议、必要的置信度提示（基线不足 / 估算占比高）。

**估算占比门槛**：近 28 天**配速估算**负荷占比 > 50% 时，不给加量/维持/减量，改为「数据不足」；RPE 占比高只加 caveat，不压结论。配速 + RPE 合计占比 >20% 时给 caveat。

## 8. 缺失值与边界

| 情况 | 处理 |
|---|---|
| 无心率、有 RPE | 按 RPE → %HRR 估算，标 low（个人校准后 medium） |
| 无心率、无 RPE、有配速 | 按 GAP 配速估算，标 low（个人回归后 medium） |
| 无心率、无 RPE、无距离 | 不计算负荷，不计入 ACWR |
| 有海拔 | 配速估算、分段与解耦使用 GAP 速度 |
| 只有总爬升 | 按平均坡度做一次粗略 GAP 修正，标 `average` |
| 心率区间无覆盖 | 该次只按平均心率整段归区 |
| 时长为 0 | 导入时拦截（至少 1 分钟） |
| 未来日期 | 导入时拦截 |
| 跨年周 | 以周一为起点，按日历日连续计算 |

## 9. GAP、RPE 与能量

### 9.1 GAP（grade adjusted pace）

```
GAP 速度 = 原始速度 × Cr(坡度) / Cr(0)
Cr(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6   // Minetti 2002
Cr(0) = 3.6 J/(kg·m)
```

- 海拔 3 点中值平滑；坡度按相邻点水平距离计算，段长 <5 m 或间隔 <2 s 不计。
- GAP 系数限制 0.55–1.75。
- 覆盖 ≥30% 采样时长 → `samples`；只有总爬升 → `average`；都没有 → `null`。
- 用途：无心率配速估算、分段表 GAP 列、有氧解耦 EF。

### 9.2 RPE 与 sRPE

```
sRPE = RPE(1–10) × 时长(分钟)      // AU，仅展示
```

- 负荷仍先映射为 %HRR 再走 TRIMP，避免与 TRIMP 量纲混用。
- 通用表：40/45/50/55/62/68/75/82/89/95（RPE 1–10）。
- 个人校准：≥4 对「RPE + 平均心率」，线性回归，R² ≥ 0.25。

### 9.3 能量消耗

```
跑步：VO2 = 3.5 + 0.2v + 0.9vG      // v ≥ 120 m/min
步行：VO2 = 3.5 + 0.1v + 1.8vG      // v < 120 m/min
kcal = VO2 × 体重(kg) / 1000 × 5 × 分钟
```

- 只展示，不进入 TRIMP / ACWR / 决策。
- **体重不变性**：设体重 w 为常数，所有负荷乘 w，则
  `ACWR = Σ7(wL) / [Σ28(wL)/4] = Σ7L / [Σ28L/4]`，w 约掉；单调性（均值/标准差）同理。
  所以体重不影响「该不该加量」，只影响绝对负荷与 kcal。坡度不是常数，逐次变化，才会改变 ACWR。

## 参考文献

- Gabbett TJ. The training—injury prevention paradox: should athletes be training smarter and harder? *British Journal of Sports Medicine*. 2016;50(5):273–280.
- Impellizzeri FM, Tenan MS, Kempton T, Novak A, Coutts AJ. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. *International Journal of Sports Physiology and Performance*. 2020;15(6):907–913.
- Williams S, West S, Cross MJ, Stokes KA. Better way to determine the acute:chronic workload ratio? *British Journal of Sports Medicine*. 2017;51(3):209–210.
- Riegel PS. Athletic records and human endurance. *American Scientist*. 1981;69(3):285–290.
- Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and running at extreme uphill and downhill slopes. *Journal of Applied Physiology*. 2002;93(3):1039–1046.
