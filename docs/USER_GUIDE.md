# User guide

## What works today (version 0.4.3)

| Feature | Status |
|---|---|
| Dockable panel inside After Effects | Works |
| Shows the active composition and number of selected layers | Works |
| Design a curve by dragging or typing | Works |
| List selected keyframes with their interpolation, speed and influence | Works |
| Apply a curve to selected keyframes | New, being tested |
| Load the curve of existing keyframes into the editor | New, being tested |
| Save presets | Not yet (Milestone 5) |

MotionFlow changes your project only when you press **Apply**.
While Apply is being tested, use a spare project.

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

## Applying a curve

1. In After Effects, select two or more neighbouring keyframes. You can select several properties.
2. In MotionFlow, shape the curve on the **Curve** tab.
3. Press **Apply**.

One **Edit > Undo** reverts the whole Apply.

### What Apply changes

| Changed | Never changed |
|---|---|
| Ease leaving the first key of each segment | Keyframe times and values |
| Ease arriving at the second key | Motion path shape (spatial tangents) |
| Eased keys become Bezier on both sides | Roving settings |
| Temporal continuity and auto Bezier are turned off on eased keys | Motion outside your selection, and all other keys |

Continuity has to be off, because it would also change the side that should stay as it was.

### Keyframe icons after Apply

Every keyframe you ease shows the **hourglass** by default, however many you select.

If an eased key also has a Linear side leading to a segment you did not select, MotionFlow
rewrites that side as a Bezier that draws the same motion. It then checks that the motion there
has not changed.

| Exception | Icon |
|---|---|
| The other side is Hold or auto Bezier | That side keeps its type |
| The other side is Linear and next to a roving keyframe | Arrow shape: the side stays Linear |
| A selected key whose segments were all skipped | Unchanged |

Do not press F9 (Easy Ease) after Apply: it replaces your curve.

### Review before applying

If something needs your attention, MotionFlow shows it first and changes nothing yet:

| Shown | Meaning |
|---|---|
| These will be left unchanged | Parts of your selection that cannot be eased, with the reason |
| Check these | The curve goes past a property limit (such as Opacity 100), so the value may stop there |
| Hold segment will become Bezier | The jump becomes a smooth change |

Press **Apply to N segments** or **Cancel**. Changing the curve also cancels the review.

### Safety

Before writing, MotionFlow checks that the keyframes are unchanged and still selected.
After writing, it reads every keyframe of those properties again and samples the motion.
If anything differs from the plan, it puts the old settings back and tells you.
If it says some keyframes **could not be restored**, choose **Edit > Undo** immediately.

### Curves that cannot be applied

| Case | Why |
|---|---|
| X1 below 0.001 or X2 above 0.999 | After Effects has no equivalent |
| Overshoot or reversal on Position and other motion paths | A path cannot be passed or reversed this way. Separate Dimensions, then apply to X and Y |
| Roving keyframes | Easing would move them in time |
| Color, mask path, text and similar | Not supported yet |
| Properties with only Hold keyframes (such as checkboxes) | They cannot be eased |
| Properties with an active expression | Disable the expression first |

## Loading the curve of existing keyframes

On the **Keyframes** tab, press **Read selection**, then **Edit curve** on a segment.
The curve opens in the editor and MotionFlow compares it with After Effects:

- **Matches After Effects**: the curve describes the motion.
- **Approximate**: it differs by the percentage shown.

If the axes of a property (such as Scale X and Y) are eased differently, choose one.
No curve exists for Hold segments, roving keys, or values that do not change.

## Reading keyframes

1. In After Effects, select keyframes in the timeline.
2. In MotionFlow, open the **Keyframes** tab and press **Read selection**.

The list does not follow your selection by itself. Press **Read selection** again after any change.
Reading never changes the project and adds no undo step. The list is cleared after an Apply.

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
| "The keyframes or their selection changed" | Do not edit between reading and applying; press the button again |
| "The motion would not match the curve" | Nothing was changed. Report the whole message and describe the property |
| "After Effects has not answered yet" | Wait, then check the timeline before applying again |
| Stopped working after moving the folder | Run `npm run build` and `npm run install:dev` in the new location |
| Old version still showing | Run `npm run build`, then restart After Effects |
