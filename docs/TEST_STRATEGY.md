# Test strategy

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest (`npm test`) | Bridge, host commands with a fake AE (`tests/unit/fakeAe.js`), all of `core/`, ES3 syntax of ExtendScript files |
| API probe | `tests/ae/probe-temporal-ease.jsx` | Whether real AE matches the conversion model and how setters behave |
| Integration, reading | `tests/ae/read-selection-test.jsx` (M3) | Build a temporary comp, select keys, compare the host's reply with After Effects, clean up |
| Integration, applying | `tests/ae/apply-steps-test.jsx` (M4) | Apply with the real host code at 10 to 500 keys, one restore after a forced failure, a log of every step. Other cases are in the manual checklist |
| Manual | `tests/ae/milestone-N.md` | Docking, reload, undo, real projects |

## Milestone 4 acceptance
Undo is checked by hand: the script does not press it.

- Sampled values match the curve within 0.1% of the segment's change (or path length).
- Times, values, spatial data, roving, and unselected keys identical to the snapshot.
- One Undo restores everything.
- Matrix: 1D, 2D, 3D, spatial straight and curved, separated dimensions, negative change, zero change, overshoot, adjacent segments, first and last keys, Hold and Linear neighbours, stretched and reversed layers, short (1 frame) and long segments, 1,000+ keys.

A passing unit test never counts as proof of After Effects behaviour.

## Rules for After Effects test scripts
- Start no other programs (`system.callSystem` opens a command window on Windows).
- Run only in an empty project, and ask before each larger workload.
- Write each step to a log before running it, so a crash shows where.
