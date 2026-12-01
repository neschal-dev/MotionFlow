# Milestone 4 checks in After Effects

**This version changes keyframes. Test in a new, spare project, not in real work.**

Restart After Effects after updating and check that MotionFlow is version 0.4.3
(the number is hidden when the panel is very narrow).

> **The first test script (`apply-test.jsx`, up to 0.4.2) crashed or froze After Effects** and
> opened many command windows. It has been removed. The cause is not known yet.

## 1. Step test
1. Save your work. Choose **File > New > New Project**.
2. Turn on **Edit > Preferences > Scripting & Expressions >
   Allow Scripts to Write Files and Access Network**.
3. **File > Scripts > Run Script File** > `tests/ae/apply-steps-test.jsx`.
4. Answer **Yes** to continue to each larger step (10, 50, 100, 250, 500 keyframes).

Send back `motionflow-apply-log.txt` from the Desktop, **also if After Effects crashes or
freezes**: the last line shows where. Send it before running the test again, which replaces it.

It opens no command windows and does not need Node.js. It tests applying to Linear Rotation
keys with one curve, and restoring them after a forced failure.

## 2. Panel checks
Start these only after the step test passes. A success message after Apply also means the host
compared the motion in After Effects with the curve.

| # | Do | Expected |
|---|---|---|
| 1 | Select 2 Rotation keys, press **Apply** | "Applied to 1 segment"; **Animation > Keyframe Velocity** shows speed 0, influence 33% |
| 2 | **Edit > Undo** once, then Redo | One undo restores everything; the menu says "MotionFlow: Apply curve" |
| 3 | Position, 3 keys on a curved path, Apply | Path shape and key times unchanged; the speed follows the curve |
| 4 | Y1 = 1.56, select Position keys only, Apply | "No selected segment can be eased"; nothing changes |
| 5 | The same with Position and Rotation keys | A review; **Cancel** changes nothing; confirming changes Rotation only |
| 6 | 4 keys, select only keys 2 and 3, Apply | Only the motion between 2 and 3 changes |
| 7 | At a review, deselect the keys, then confirm | Refused: "selection changed" |
| 8 | X1 = 0 | Apply is greyed out |
| 9 | A Hold segment | Review says it will become Bezier |
| 10 | Opacity 0 to 100 with Y1 = 1.56 | Review warns about the property's limit |
| 11 | Keyframes tab > **Edit curve** on a segment you applied | The same four numbers return; "Matches After Effects" |
| 12 | Press F9 on 2 keys, then **Edit curve** | About 0.3333, 0, 0.6667, 1 |
| 13 | Scale with different easing on X and Y, **Edit curve** | Separate X and Y buttons |
| 14 | Apply to about 500 keys from the panel | Succeeds; note the seconds |
| 15 | Keys on a property with an active expression | Listed as unchanged |
| 16 | After any Apply | The same keyframes are still selected |
| 17 | New property with 2 keys, Apply | Both show the hourglass icon |
| 18 | 3 linear keys, select only 1 and 2, Apply | Both show the hourglass; motion from key 2 to key 3 is as before |
| 19 | Layer with **Time Stretch** 200%, apply to 2 keys | Succeeds |
| 20 | Position with **Separate Dimensions**, apply to X Position keys with Y1 = 1.56 | Succeeds |
| 21 | Position with a roving key, select all keys, Apply | Segments beside the roving key are listed as unchanged |
