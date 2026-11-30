# Milestone 3 checks in After Effects

Restart After Effects after updating. MotionFlow only reads in this milestone.

## 1. Automatic test
**File > Scripts > Run Script File** > `tests/ae/read-selection-test.jsx`.
Expected: `ALL PASSED`. Copy the whole report.

## 2. Panel checks
For each: select in the timeline, open the **Keyframes** tab, press **Read selection**.

| # | Select | Expected |
|---|---|---|
| 1 | Nothing | "No keyframes selected" |
| 2 | 2 new (linear) Position keyframes | 1 segment with correct times and frame count; Out and In show Linear |
| 3 | The same, after Easy Ease (F9) | Bezier; one "Path" ease per side, speed 0, influence 33.33% |
| 4 | 3 Scale keyframes | 2 segments; ease listed for each dimension |
| 5 | Keyframes 1 and 3 only | "not neighbours" |
| 6 | One keyframe | "at least two" |
| 7 | Keyframes on a property with an expression | "Has an expression" |
| 8 | Keyframes on two layers at once | Both properties listed |
| 9 | Color keyframes | "Color is not supported yet" |
| 10 | No composition open | "No active composition" message |
| 11 | Many keyframes (about 500) | Finishes; note how long it takes |
| 12 | Any of the above, then check Edit menu | Reading added no undo step |

Compare one segment with **Animation > Keyframe Velocity** in After Effects.
