# Progress

Update this file whenever a milestone changes or something is tested.

| Milestone | Content | Status |
|---|---|---|
| 1 | CEP foundation and communication | **Done**, confirmed in After Effects 2026-11-29 |
| 2 | Curve engine and editor | **Done**, confirmed in After Effects 2026-11-30 |
| 3 | Detect and read keyframes | **Done**, confirmed in After Effects 2026-11-30 |
| 4 | Apply easing | Not started |
| 5 | Preset library | Not started |
| 6 | Quality and polish | Not started |

## Test record

### 2026-11-29: Milestone 1
Windows, After Effects 27.0x78. Panel loads and docks, shows composition details, updates on
Refresh, handles no composition, and reconnects after a restart.

### 2026-11-29: API probe (`tests/ae/probe-temporal-ease.jsx`), After Effects 27.0x78

| Test | Result | Largest error (limit 0.1%) |
|---|---|---|
| Rotation, increasing and decreasing, 4 curves | Pass | 0.0000% |
| Scale, 4 curves | Pass | 0.0000% |
| Position, straight path, 3 curves | Pass | 0.0015% |
| Position, curved path, 3 curves | Pass | 0.0011% |

Observed behaviour:
- A Position speed of -500 read back as 0, without an error.
- `setTemporalEaseAtKey` on a Linear key made both sides Bezier.
- Restoring the incoming side to Linear kept the outgoing speed and influence.

Not yet tested: roving keys, stretched or reversed layers, separated dimensions, movement in Z,
color, mask paths, temporal continuity, very short segments.

### 2026-11-30: Milestone 2
After Effects 27.0, panel version 0.2.0. The curve editor behaviour listed in the user guide
(dragging, arrow keys, number fields, Escape, Reset, limits) works as expected.

### 2026-11-30: Milestone 3 script test (`tests/ae/read-selection-test.jsx`), After Effects 27.0x78
All 24 checks passed. Reading matched After Effects for: ease speed and influence; Linear, Bezier
and Hold types; Scale; spatial Position with tangents and a roving key; separated dimensions;
expression and color detection; two properties; partial and empty selection; keys unchanged.

### 2026-11-30: Milestone 3 panel checks, After Effects 27.0x78
All [panel checks](../tests/ae/milestone-3.md) passed. A selection with 1,799 segments (a
30 second, 60 fps composition) was read successfully; the time taken was not measured.

## Open decisions
- Bounce preset (needed before Milestone 5); options in [risks](RISKS.md).

## Next
1. Milestone 4: apply easing.
