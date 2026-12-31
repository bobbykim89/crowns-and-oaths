# Crowns and Oaths

A grand strategy game set in a fictional world, where factions build economies, make and break oaths,
and fight for the crowns of a divided continent. It is a desktop app for Windows, Mac and Linux
built with TypeScript, PixiJS, React and Electron. The design documents live in [docs/design/](docs/design/README.md).

## Prerequisites

- Node 24 (see `.nvmrc`)
- pnpm 11 (pinned in `package.json` under `packageManager`)

## Commands

| Command                | What it does                                                                 |
| ---------------------- | ---------------------------------------------------------------------------- |
| `pnpm install`         | Install dependencies                                                         |
| `pnpm dev`             | Run the app with hot reload                                                  |
| `pnpm test`            | Run the unit tests                                                           |
| `pnpm lint`            | Run ESLint                                                                   |
| `pnpm build:e2e`       | Build the app for the end-to-end tests (adds a test-only camera hook)        |
| `pnpm test:e2e`        | Run the end-to-end tests (run `pnpm build:e2e` first)                        |
| `pnpm test:e2e:hidden` | The same on a virtual screen, with no windows on yours (Linux, needs `xvfb`) |
| `pnpm package:linux`   | Build the Linux AppImage into `dist/`                                        |

## Packaging

`pnpm package:linux`, `pnpm package:win` and `pnpm package:mac` build into `dist/`, named
`crowns-and-oaths-<version>-<os>-<arch>.<ext>`. On Linux the arch reads `x86_64`, for example
`dist/crowns-and-oaths-0.1.0-linux-x86_64.AppImage`. CI builds all three on pushes to `master`.

AppImages need the FUSE 2 library. If launching fails with `dlopen(): error loading libfuse.so.2`, either
install it (`sudo apt install libfuse2t64` on Ubuntu 24.04 and later) or run the AppImage with
`--appimage-extract-and-run`.

The Windows build is a portable `.exe` and the Mac build is an unsigned `.zip`, so Windows SmartScreen and
macOS Gatekeeper will warn on first launch.
