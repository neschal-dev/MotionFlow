# Progress

Update this file whenever a milestone changes or something is tested.

| Milestone | Content | Status |
|---|---|---|
| 1 | CEP foundation and communication | **Done**, confirmed in After Effects 2026-11-29 |
| 2 | Curve engine and editor | **Built**, waiting for After Effects test |
| 3 | Detect and read keyframes | Not started |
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

## Open decisions
- Bounce preset (needed before Milestone 5); options in [risks](RISKS.md).

## Next
1. Run [the Milestone 2 checklist](../tests/ae/milestone-2.md).
2. Milestone 3: detect and read selected keyframes.
