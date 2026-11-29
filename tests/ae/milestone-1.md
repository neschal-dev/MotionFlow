# Milestone 1 checks in After Effects

| # | Step | Expected |
|---|---|---|
| 1 | Window > Extensions > MotionFlow | Panel opens, status "Connected", correct AE version |
| 2 | Dock the panel, resize it narrow and wide | Docks; no clipped controls or horizontal scroll |
| 3 | Close all compositions, press Refresh | "No active composition" message |
| 4 | Open a comp, click its timeline, press Refresh | Name, size and frame rate match |
| 5 | Select 2 layers, press Refresh | Selected layers: 2 |
| 6 | Rename the comp to `Test "quotes" \ é`, Refresh | Name shown exactly |
| 7 | Close and reopen the panel, then restart AE | Reconnects both times |
| 8 | Run `probe-temporal-ease.jsx` | Copy the whole report |

If the panel is blank, open http://localhost:8088 in Chrome and send the console errors.
