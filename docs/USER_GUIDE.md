# User guide

## What works today (version 0.3.0)

| Feature | Status |
|---|---|
| Dockable panel inside After Effects | Works |
| Shows the active composition and number of selected layers | Works |
| Design a curve by dragging or typing | Works |
| List selected keyframes with their interpolation, speed and influence | New, being tested |
| Show existing easing as a curve in the editor | Not yet (Milestone 4) |
| Apply a curve to keyframes | Not yet (Milestone 4) |
| Save presets | Not yet (Milestone 5) |

MotionFlow does not change your project in this version.

## Install (Windows)

You need After Effects 18.4 or later, [Node.js](https://nodejs.org) 22.12 or later, and [Git](https://git-scm.com).

1. In PowerShell:

       git clone https://github.com/neschal-dev/MotionFlow.git
       cd MotionFlow
       npm install
       npm run build
       npm run install:dev

2. Allow unsigned extensions (needed while MotionFlow is in development):

       reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
       reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f

   This lets After Effects load any unsigned extension. Set the value to `0` to turn it off.

3. Restart After Effects. Open **Window > Extensions > MotionFlow** and dock it where you like.

`install:dev` creates a link from `%APPDATA%\Adobe\CEP\extensions\MotionFlow` to the
`dist\MotionFlow` folder of your project. The project can stay on any drive.

macOS (not yet tested): same commands, but replace step 2 with
`defaults write com.adobe.CSXS.12 PlayerDebugMode 1` (use `11` for CEP 11).

## Update

    git pull
    npm install
    npm run build

Then restart After Effects. Run `npm run install:dev` again only if you moved the project folder.

## Using the curve editor

The graph shows how an animation moves between two keyframes.

- **Left to right** is time, from the first keyframe to the second.
- **Bottom to top** is progress: `0` is the first value, `1` is the second.
- A steep part means fast movement. A flat part means slow movement.
- The dashed diagonal is linear (constant speed), for comparison.

### Change the curve

| Action | Result |
|---|---|
| Drag a round handle | Shapes the curve; numbers update live (3 decimals) |
| Click a handle, then arrow keys | Move by 0.01 |
| Shift + arrow | Move by 0.1 |
| Alt + arrow | Move by 0.001 |
| Type in X1, Y1, X2, Y2, then Enter or click away | Sets that exact value |
| Up or Down arrow in a number field | Step the value (Shift and Alt work too) |
| Escape in a number field | Cancel typing |
| Reset | Back to `0.33, 0, 0.67, 1` |

- X1 and X2 must be between **0 and 1**.
- Y1 and Y2 can be between **-10 and 10**. Values outside 0 to 1 create overshoot.
- While dragging, a handle stops at the edge of the graph. Release, and the graph zooms out so you can drag further.
- Use a dot for decimals (`0.25`).

The line `cubic-bezier(...)` can be selected and copied.
The curve returns to the default when the panel is closed.

### Warnings

| Warning | Meaning |
|---|---|
| X1 must be at least 0.001 and X2 at most 0.999 | After Effects has no equivalent for this curve |
| Overshoot will not work on Position | Motion-path properties cannot go backwards or past the end. Right-click Position > Separate Dimensions, then ease X and Y |

## Reading keyframes

1. In After Effects, select keyframes in the timeline.
2. In MotionFlow, open the **Keyframes** tab and press **Read selection**.

The list does not follow your selection by itself. Press **Read selection** again after any change.
Reading never changes the project and adds no undo step.

A **segment** is the motion between two neighbouring keyframes that are both selected.
Selecting keys 1, 2 and 3 gives two segments: 1 to 2 and 2 to 3.

For each segment you see:

| Shown | Meaning |
|---|---|
| Times and frames | Where the segment starts and ends, and its length |
| Out | The side leaving the first keyframe |
| In | The side arriving at the second keyframe |
| Linear, Bezier, Hold | Interpolation type of that side |
| speed | Change of the value per second at the keyframe |
| influence | How far the ease reaches, in percent |
| Value, X, Y, Z | One ease per dimension (for example Scale) |
| Path | One ease for movement along a motion path (for example Position) |

Speed and influence are listed for Bezier sides only. They are the numbers in
**Animation > Keyframe Velocity**.

### Skipped items

Yellow text explains why something cannot be eased.

| Message | What to do |
|---|---|
| Select at least two neighbouring keyframes | Select the keyframe next to it too |
| Keyframes are not neighbours | Select the keyframes between them |
| Has an expression | Disable the expression |
| Dimensions are separated | Select keyframes on the X, Y or Z property |
| Uses a roving keyframe | Turn off **Rove Across Time** if you want to ease it |
| Not supported yet (color, mask path, text and others) | Nothing to do in this version |
| Could not be read | Report the whole message |

## Bottom bar

Green dot: connected. It shows the composition, size, frame rate and selected layers.
It updates when you click into the panel or press **Refresh**.
Red dot: hover over the message to see the error code.

## Problems

| Problem | What to do |
|---|---|
| MotionFlow is not in the Extensions menu | Run both `reg add` commands, restart After Effects, run `npm run install:dev` |
| Panel is blank | With the panel open, visit `http://localhost:8088` in Chrome and copy the console errors |
| "Open this panel inside After Effects" | You opened the page in a normal browser |
| "After Effects did not respond" | Close any open dialog in After Effects, then press Refresh |
| "No active composition" although one is open | Click the composition's timeline, then read again |
| Stopped working after moving the folder | Run `npm run build` and `npm run install:dev` in the new location |
| Old version still showing | Run `npm run build`, then restart After Effects |
