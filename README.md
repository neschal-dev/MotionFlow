# MotionFlow

After Effects CEP extension for easing curves. Current state: **Milestone 1** (foundation).

## Requirements
- After Effects 18.4 or later
- Node.js 22.12 or later

## Setup (Windows)

    npm install
    npm test
    npm run build
    npm run install:dev

Allow unsigned extensions (development only). Run the line matching your CEP version; running both is fine.
After Effects 25.0 and later uses CEP 12.

    reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
    reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f

Restart After Effects, then open **Window > Extensions > MotionFlow**.

macOS uses `defaults write com.adobe.CSXS.12 PlayerDebugMode 1`.

To turn debug mode off later, set the value to 0.

## Development
`npm run watch` rebuilds on change. Close and reopen the panel to load the new build.

## Documents
- `docs/ARCHITECTURE.md`
- `docs/RISKS.md`
- `docs/TEST_STRATEGY.md`
- `tests/ae/milestone-1.md`
