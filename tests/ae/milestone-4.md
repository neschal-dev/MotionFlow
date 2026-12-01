# Milestone 4 checks in After Effects

**This version changes keyframes. Test in a new, spare project, not in real work.**

Restart After Effects after updating and check that MotionFlow is version 0.4.2
(the number is hidden when the panel is very narrow).

## 1. Automatic test
1. Turn on **Edit > Preferences > Scripting & Expressions >
   Allow Scripts to Write Files and Access Network**.
2. **File > Scripts > Run Script File** > `tests/ae/apply-test.jsx`.
3. Expected: `ALL PASSED`. Copy the whole report, including the `INFO` lines.

It builds a temporary composition and removes it. It needs Node.js and takes a little while.
Command windows may flash while it runs.

## 2. Panel checks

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
