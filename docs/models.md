# 三种训练负荷模型

三个模型回答同一个问题：**这次训练给身体多大刺激？** 区别在于「如何给强度加权」。三者量纲不同，界面只比较同一模型内的相对变化，不跨模型比较绝对值。

## 1. Banister TRIMP

Banister 等人（1975）提出的经典模型，假设负荷随心率储备呈指数增长：

```
ΔHR = (avgHR − HRrest) / (HRmax − HRrest)
TRIMP = t × ΔHR × k × e^(c·ΔHR)
```

| 性别 | k | c |
|---|---|---|
| 男 | 0.64 | 1.92 |
| 女 | 0.86 | 1.67 |

实现细节：

- `t` 为该次训练总时长（分钟）；`ΔHR` 为**时间加权**平均强度，由采样积分得到，而不是简单算术平均。
- 若只有 session 平均心率、没有采样，则整段按平均心率计算。
- 心率采样缺口按该次加权平均强度补齐，保证与 Edwards/Lucia 使用同一时长口径。
- 采样跨度超过记录时长（含暂停）时按比例压缩。

**特点**：指数项会放大高强度训练，适合比较「轻松跑 vs 节奏跑」的刺激差异；对 HRmax/HRrest 的准确性非常敏感。

## 2. Edwards TRIMP

Edwards（1993）按心率区间停留时间加权：

```
TRIMP = Σ (minutesInZone_i × i),  i = 1..5
```

区间定义见 `metrics.md`（Karvonen 五区）。Z0（<50% HRR）不计权。

**特点**：直观、可解释，用户能指着区间说「我在这待了 40 分钟」；对区间边界划分敏感。

## 3. Lucia TRIMP

Lucia 等人（2003）用三个强度区（对应通气阈）加权：

```
TRIMP = Z1×1 + Z2×2 + Z3×3
```

**三区映射**：本工具没有通气阈数据，因此沿用展示用的三区聚合：

| Lucia 区 | 五区来源 | 近似强度 |
|---|---|---|
| Z1 | Z1 + Z2 | ≤ 70% HRR（≤ 约 80% HRmax） |
| Z2 | Z3 + Z4 | 70–90% HRR |
| Z3 | Z5 | > 90% HRR |

这是一次**明确的近似**：Lucia 原文以血乳酸/通气阈为界，本实现用储备心率百分比替代，论文与界面均需注明。

**特点**：最粗，适合看训练结构（低/中/高比例），不适合精细比较。

## 无心率记录的处理

优先级从高到低：

1. **RPE（1–10）**：主观用力。有 ≥4 对「RPE + 心率」时用个人线性回归 `%HRR = a + b × RPE`；否则用通用表。置信度 low（个人校准后 medium）。
2. **个人 GAP 配速回归**：用本人历史记录拟合 `%HRR = a + b × GAP 速度`（样本 ≥ 6、斜率 > 0、R² ≥ 0.2 才采用）。置信度 medium。
3. **阈值配速**：设置里填「约能坚持 1 小时的配速」后，`%HRR ≈ 0.85 × GAP 速度 / 阈值速度`，截断在 45%–105%。置信度 medium。
4. **按类型兜底**：以上都没有时取保守值。置信度 low。

| 类型 | %HRR |
|---|---|
| 轻松跑 | 0.62 |
| 长距离 | 0.66 |
| 节奏跑 | 0.82 |
| 间歇 | 0.90 |
| 比赛 | 0.93 |
| 其他 | 0.65 |

5. 既无心率、又无 RPE、又无距离 → **不计算负荷**，只计次数与时长，不进入 ACWR 分子。

### 估算占比与决策门槛

- 单次置信度：`high`（采样心率覆盖 ≥70% 时长）、`medium`（平均心率 / 个人 RPE 或配速回归）、`low`（RPE 表 / 类型兜底）、`none`。
- 近 28 天**配速估算**负荷占比 > **50%** 时，首页不给「加量 / 维持 / 减量」，改为「数据不足」，并说明补心率或 RPE。
- RPE 估算占比高只加 caveat，不压结论：RPE 比「按类型猜」可靠，若用户每次都填，仍应给出方向。
- 配速 + RPE 合计占比 >20% 时给 caveat；是否给结论只看配速占比（RPE 更可靠，不压结论）。

这是刻意的：ACWR 的分子分母都混入近似值时，比值可能被放大，也可能被掩盖。

## RPE 与 sRPE

输入用 CR10（1–10），不是 Borg 6–20。通用映射：

| RPE | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| %HRR | 40 | 45 | 50 | 55 | 62 | 68 | 75 | 82 | 89 | 95 |

- 个人校准：≥4 对「RPE + 平均心率」，线性回归，要求斜率 > 0、R² ≥ 0.25；预测截断在 35%–105% HRR。
- `sRPE = RPE × 分钟`，单位 AU，仅作展示。负荷仍先映射成 %HRR 再走 TRIMP，保证与心率记录同一量纲；直接把 sRPE 混进 ACWR 会因量纲不同而失真。
- RPE 是主观值，会受情绪、睡眠、天气影响；它的价值是「把坡度、体重、疲劳都吸收进来」，不是精确测量。

## 阈值配速（可选锚点）

设置里可填「约能坚持 1 小时的配速」（阈值配速）。没有个人配速回归时：

```
%HRR ≈ 0.85 × GAP 速度 / 阈值速度
```

- 阈值配速约对应 85% HRR；轻松跑约为阈值速度的 0.75–0.8，对应 64%–68% HRR。
- 截断在 45%–105%；置信度 medium，仍标注「估算」。
- 这是线性近似，不是实验室阈值测试；它的作用是给「没有心率、也没有历史回归」的人一个比「按类型猜」更贴近个人的起点。

## 坡度修正（GAP）

同样配速，上坡与平路的生理代价不同。GAP（grade adjusted pace）把速度换算成「等效平地速度」：

```
GAP 速度 = 原始速度 × Cr(坡度) / Cr(0)
Cr(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6   // Minetti 2002
Cr(0) = 3.6 J/(kg·m)
```

实现细节：

- 海拔先做 3 点中值平滑，抑制 GPS 抖动；总爬升用原始值 + 0.5 m 迟滞，避免平滑抹平小山头。
- 坡度按相邻采样点的水平距离计算；距离 <5 m 或间隔 <2 s 的段不算坡度。
- GAP 系数限制在 0.55–1.75，避免噪声放大。
- 逐点海拔覆盖 ≥30% 采样时长 → `method = samples`；只有总爬升 → `method = average`（平均坡度 = 爬升 / 距离）；两者都没有 → `null`。
- 用在三处：无心率配速估算、分段表 GAP 列、有氧解耦的 EF 计算。

局限：GPS 海拔噪声、气压漂移、风向都会影响结果；只有总爬升时只能做平均坡度修正，不能还原每段起伏。

## 能量消耗（只展示）

ACSM 代谢方程（VO2，ml/kg/min；v 为 m/min，G 为坡度小数）：

```
跑步（v ≥ 120）：VO2 = 3.5 + 0.2v + 0.9vG
步行（v < 120）：VO2 = 3.5 + 0.1v + 1.8vG
kcal = VO2 × 体重(kg) / 1000 × 5 × 分钟
```

- 有采样时逐段积分；没有采样时按平均速度与平均坡度算一次。
- **不进入 TRIMP、ACWR 或加量判断**。原因：ACWR 是比值，体重作为常数会在分子分母里约掉；把体重硬塞进负荷只会制造「体重越大越该减量」的假象。
- 体重为空时不显示能量。

## 为什么保留三个模型

如果只给一个数字，用户会把它当真理。三种模型并列的价值是：

- 结论一致 → 当前负荷状态不依赖算法选择；
- 结论不一致 → 说明处在临界区，应结合体感、睡眠与静息心率判断。

负荷页的「三种模型，同一份数据」表格会给出每个模型当前的 ACWR、判定，以及周负荷与 Banister 的 Pearson 相关系数。

## 局限

- Banister 的性别系数来自群体研究，个体差异大；本工具只用性别区分，未按训练水平调整。
- Edwards 与 Lucia 对采样频率敏感：10 秒一个点与 1 秒一个点会得到略有差异的区间时间。
- 光学心率在间歇课上有 5–15 秒延迟，会低估高强度区间时间。
- 三种模型都只反映「心血管刺激」，不包含机械负荷（冲击、肌肉损伤）。

## 参考文献

- Banister EW, Calvert TW, Savage MV, Bach A. A systems model of training for athletic performance. *Aust J Sports Med*. 1975.
- Edwards S. High performance training and racing. In: *The Heart Rate Monitor Book*. 1993.
- Lucia A, Hoyos J, Santalla A, Earnest C, Chicharro JL. Tour de France versus Vuelta a España: which is harder? *Med Sci Sports Exerc*. 2003.
- Impellizzeri FM, Rampinini E, Coutts AJ, Sassi A, Marcora SM. Use of RPE-based training load in soccer. *Med Sci Sports Exerc*. 2004.
- Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring exercise training. *J Strength Cond Res*. 2001.
- Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and running at extreme uphill and downhill slopes. *J Appl Physiol*. 2002.
- American College of Sports Medicine. *ACSM's Guidelines for Exercise Testing and Prescription*. 11th ed. 2018.
