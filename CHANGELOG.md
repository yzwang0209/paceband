# Changelog

## 1.2.1 — 2026-12-08

### Fixed

- **Demo data lifecycle**: importing real workouts now removes demo records automatically; the banner action only removes demo records and never deletes real ones. Loading the demo is blocked when real records already exist.
- **ACWR cold start**: chronic load is now divided by the actual observed window length (`days / 7`) before day 28; a 21-day constant load returns 1.00 instead of 1.33.
- **Baseline checks**: calendar span alone no longer unlocks ACWR. At least 8 observed training days and non-zero load in the last 7 days are required; otherwise the app returns “本周无训练” or “记录天数不足”.
- **Decoupling copy**: “long run” wording is only used when the decoupling actually comes from a long run; easy/tempo decoupling gets its own label and action.
- **Decision consistency**: normal ACWR range with no quality session now returns “结构调整 / 总量不变” instead of “小幅加量 +5%”, matching the documented rule.
- **Accessibility**: focus trap and focus restore for import dialog and settings drawer; background inert; zone strip no longer nests buttons inside `role="img"`; scrollable tables are keyboard-focusable; import button accessible name matches visible text; chip contrast raised; visible keyboard focus ring.
- **Mobile layout**: section headings no longer break mid-word at 390px; prediction stat values do not overflow; record metadata keeps “km” with its value; small label size raised to 12px.

### Engineering

- Added Vitest coverage thresholds for pure logic and parsers.
- Added Playwright E2E tests for demo/real isolation, import dialog focus trap, and 390px overflow.
- Added CI for coverage and E2E, plus issue and pull-request templates.

## 1.2.0 — 2026-12-07

- First-run session insight, one-tap RPE, baseline progress, estimated zone degradation.
- TCX import, GPX `totalDistance` support, cross-format duplicate detection.
- Manual fixture tests and data catalog.

## 1.1.0

- Initial public release: FIT/GPX/CSV import, three TRIMP models, ACWR, GAP, decoupling, records and settings.
