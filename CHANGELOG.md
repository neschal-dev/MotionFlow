# Changelog

## 0.4.1
- First and last keyframes of a property get the hourglass icon: their unused Linear side
  becomes Bezier. The motion is unchanged.

## 0.4.0
- **Apply** writes the curve to selected keyframes in one undo step, checks the result and
  restores the old settings if it differs.
- Review step for skipped segments, property limits and Hold segments.
- **Edit curve** on the Keyframes tab loads existing easing and compares it with After Effects.
- Motion path length calculation, so Position can be eased.
- After Effects apply test and checklist.

## 0.3.0
- Keyframes tab: lists selected keyframes by property and segment, with interpolation type,
  speed and influence.
- Explains why a property or segment cannot be eased.
- New host command `readSelection`; reading never changes the project.
- After Effects test script and checklist for reading.

## 0.2.0
- Interactive curve editor: draggable handles, keyboard control, number fields, reset.
- Curve math and validation in `core/`.
- Warnings for curves After Effects cannot apply.
- Composition information moved to a bottom status bar.
- User guide, developer guide, how-it-works and progress documents.

## 0.1.0
- CEP extension foundation, React panel, bridge to ExtendScript.
- Architecture, risk and test documents; After Effects API probe.
