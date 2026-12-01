# MotionFlow

An After Effects extension for creating easing curves, built with CEP and React.

**Current version: 0.4.3.** You can design curves, apply them to selected keyframes and load the
curve of existing keyframes. Applying is new and still being tested, and After Effects crashed during the first apply
test (cause unknown): use it only in a spare project.
Presets are not built yet.
See [progress](docs/PROGRESS.md).

## Quick start (Windows)

Needs After Effects 18.4 or later, Node.js 22.12 or later, and Git.

    git clone https://github.com/neschal-dev/MotionFlow.git
    cd MotionFlow
    npm install
    npm run build
    npm run install:dev
    reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
    reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f

Restart After Effects and open **Window > Extensions > MotionFlow**.

## Documentation

| Read this | To learn |
|---|---|
| [User guide](docs/USER_GUIDE.md) | Install, update, use the panel, fix problems |
| [How it works](docs/HOW_IT_WORKS.md) | The ideas behind the curve and After Effects easing |
| [Developer guide](docs/DEVELOPER_GUIDE.md) | Code layout, functions with examples, how to change things |
| [Progress](docs/PROGRESS.md) | What is done, what was tested, what is next |
| [Changelog](CHANGELOG.md) | What changed in each version |
| [Architecture](docs/ARCHITECTURE.md) | Design decisions and the planned files |
| [Risks](docs/RISKS.md) | Technical limits and open decisions |
| [Test strategy](docs/TEST_STRATEGY.md) | How correctness is checked |
