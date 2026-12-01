# Technical risks

## 1. Curve to temporal ease

For a segment with duration `dt` and value change `dv`, and a curve `(x1, y1, x2, y2)`:

    outInfluence = 100 * x1
    outSpeed     = (dv / dt) * y1 / x1
    inInfluence  = 100 * (1 - x2)
    inSpeed      = (dv / dt) * (1 - y2) / (1 - x2)

Derivation: this assumes AE draws the value graph as a cubic Bezier whose handles have time length `influence * dt` and slope `speed`. Under that model the conversion is exact algebra. **Confirmed in After Effects 27.0** for rotation, scale and Position (see `PROGRESS.md`). Re-run `tests/ae/probe-temporal-ease.jsx` on other versions.

Inverse (inspection):

    x1 = outInfluence / 100        y1 = outSpeed * x1 * dt / dv
    x2 = 1 - inInfluence / 100     y2 = 1 - inSpeed * (1 - x2) * dt / dv

## 2. Limits that cannot be engineered away

| Case | Consequence | Behaviour |
|---|---|---|
| Influence range is 0.1 to 100 | `x1 < 0.001` or `x2 > 0.999` has no equivalent | Reject with message; no silent clamping |
| Property with a minimum or maximum (Opacity) | Overshoot may stop at the limit | Warn in the review before writing; whether After Effects clamps is reported by the apply test |
| Property that only allows Hold keys (checkbox, menu) | Cannot be eased | Skip with a reason |
| Multidimensional, not spatial (Scale) | One ease per dimension | Compute each from its own `dv`; exact under the model |
| Dimension with `dv = 0` | Speed 0, stays flat | Report if the existing ease moves it (not a normalized curve) |
| Spatial (Position) | One speed along the path; `dv` is arc length | Compute arc length from the spatial tangents; verify against AE |
| Spatial with `y1` or `y2` outside 0..1 | Would need reversing or passing the path end | Unsupported: AE 27.0 silently turns a negative speed into 0, so reject before writing. Offer Separate Dimensions, never do it automatically |
| Roving keys | AE derives their time from speed | Refuse segments touching a roving key |
| Color, mask path, text and custom values | Speed units unverified | Unsupported until calibrated by a probe |
| Expressions | Output differs from keyframes | Refuse with message |
| Hold segment, when inspecting | No Bezier curve exists | Say so |
| Linear side, when inspecting | Defined by type, not ease numbers | Handle point on the diagonal; say it is linear |
| Equal start and end values, when inspecting | Cannot normalize | Say it cannot be reconstructed |
| Dimensions with different curves | No single curve | Show per dimension |
| **Bounce** | A single cubic Bezier cannot bounce | See decision below |

## 3. API side effects
- Confirmed: `setTemporalEaseAtKey` changes both sides of a Linear key to Bezier. Restoring the other side kept the written ease.

Handled in code, to be confirmed by `tests/ae/apply-steps-test.jsx` and the Milestone 4 checklist:
- Temporal continuity or auto-Bezier can couple both sides. They must be turned off on written keys, which is a visible, necessary flag change.
- Spatial tangents and flags must be identical before and after.
- Layer time stretch, reversed layers and time remap may affect `dt`. Test each.
- AE's arc-length precision on strongly curved paths.

**Open: crash.** After Effects crashed or froze during the first apply test, at or after its
500-key scenario. Cause unknown; see [progress](PROGRESS.md).

## 4. Product risks
- **CEP end of life:** Adobe plans to disable CEP by default in December 2028 and begin removing it from new After Effects versions in December 2029. `core/` and most React code can move to UXP; `host/` and the bridge cannot.
- **Signing:** release needs a signed ZXP; `.debug` and debug mode are development only.
- **Name:** check trademarks for "MotionFlow" before selling (Sony uses "Motionflow" for TVs; other creative tools use similar names).
- **Originality:** compete with Flow using our own design, icons and presets. Do not copy its assets or preset files.
- **CSInterface.js licence:** Adobe's file header applies; review before distribution.

## Decision needed before Milestone 5: Bounce
- **A. Leave Bounce out** of version 1 (recommended: keeps "never change keys" absolute).
- **B. Add keyframes** between the selected pair, as a clearly labelled opt-in preset type.
- **C. Expression-based** bounce, also opt-in.
