# How it works

## The parts

    You
     |
    Panel (React, runs in a Chromium page inside After Effects)
     |   uses core/  = curve math, plain JavaScript
     |
    Bridge (client/services/afterEffectsBridge.js)
     |   sends a text command with CSInterface.evalScript
     |
    Host (host/*.jsx, ExtendScript, runs inside After Effects)
     |
    Your composition

The panel cannot touch After Effects directly. It asks the host, and the host answers with JSON text.

There are four commands. `getHostInfo`, `readSelection` and `sampleValues` only read.
`applyPlan` is the only one that changes the project. The curve editor works entirely in the panel.

## One request, step by step

1. First use: the bridge asks After Effects to load `host/main.jsx`.
2. The bridge sends `$.global.MotionFlow.dispatch("getHostInfo",{})`.
3. The host runs the command and returns `{"ok":true,"data":{...}}`.
4. On a problem it returns `{"ok":false,"error":{"code":"...","message":"..."}}`.
5. The panel shows the data or the error. It never shows invented or stale data as current.

## Reading the selection

    Read selection button
      -> host/selection.jsx finds selected properties and their selected keyframes
      -> host/keyframes.jsx copies the data of each keyframe
      -> JSON snapshot goes back to the panel
      -> core/keyframes.js decides which segments can be eased, and why others cannot
      -> KeyframePanel shows the result

The host copies facts. The rules live in `core/`, where they can be tested without After Effects.
Each property in the snapshot records its layer and path, so that Apply can find it again and
check that nothing changed before writing.

## Applying a curve

    Apply button
      -> readSelection            fresh snapshot
      -> core/applyPlan.js        ease for every key, expected motion, what is left out
      -> (review, if needed)
      -> host/apply.jsx
           1. check every planned key is unchanged and still selected
           2. remember all keys of those properties
           3. begin one undo step and write
           4. read all keys back and sample the motion
           5. on any difference: restore, and report

Step 4 compares After Effects' own `valueAtTime` with points calculated from your curve.
So a case where our model is wrong is detected instead of silently producing different motion.
It checks five points in each segment, with a tolerance of 0.1% of the change.

Writing one side of a key needs care: After Effects sets both sides at once and makes them
Bezier. MotionFlow therefore passes the old ease for the other side and then restores its
interpolation type.

A Linear side is the exception: so that eased keys show the usual hourglass, it is written as the
Bezier that draws the same thing (average speed, influence 100/6). To do this the host also reads
the unselected neighbouring keys. It samples that motion before writing and compares afterwards.

## Loading an existing curve

`core/inspect.js` reverses the formulas below. A Linear side is a handle on the diagonal
(x = y = 1/6 from its keyframe). The result is then compared with `valueAtTime`.

## The curve

A cubic Bezier has four points. The ends are fixed at `(0,0)` and `(1,1)`.
You move the two middle points, `(x1,y1)` and `(x2,y2)`.

The curve is drawn using a helper number `t` that goes from 0 to 1. `t` is **not** time.
To ask "where is the animation halfway through the time?", we:

1. find the `t` whose X equals 0.5 (`solveTForX`), then
2. read Y at that `t` (`progressAtTime`).

X1 and X2 stay between 0 and 1 so that time never runs backwards.

The graph draws the curve as one SVG Bezier path. Stretching a Bezier's control points to screen
pixels gives exactly the same curve, so nothing is approximated by straight line pieces.

## After Effects easing

After Effects does not store `x1, y1, x2, y2`. Each side of a keyframe has:

- **influence**: how far the handle reaches in time, 0.1 to 100 percent
- **speed**: value change per second at the keyframe

For two keyframes `dt` seconds apart whose values differ by `dv`:

    outInfluence = 100 * x1
    outSpeed     = (dv / dt) * y1 / x1
    inInfluence  = 100 * (1 - x2)
    inSpeed      = (dv / dt) * (1 - y2) / (1 - x2)

Example: a rotation from 0 to 360 degrees over 2 seconds (`dv/dt = 180`) with the default curve
`0.33, 0, 0.67, 1` gives influence 33 and speed 0 on both sides.

This was checked in After Effects 27.0; see [progress](PROGRESS.md).
For dimensions such as Scale, each has its own `dv`. For Position, `dv` is the length of the
motion path, calculated in `core/arcLength.js`.
