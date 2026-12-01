# Crowns and Oaths

A grand strategy game set in a fictional world, where factions build economies, make and break oaths,
and fight for the crowns of a divided continent. It is a desktop app for Windows, Mac and Linux
built with TypeScript, PixiJS, React and Electron. The design documents live in [docs/](docs/README.md).

## Prerequisites

- Node 24 (see `.nvmrc`)
- pnpm 11 (pinned in `package.json` under `packageManager`)

## Commands

| Command              | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `pnpm install`       | Install dependencies                                                    |
| `pnpm dev`           | Run the app with hot reload                                             |
| `pnpm test`          | Run the unit tests                                                      |
| `pnpm lint`          | Run ESLint                                                              |
| `pnpm test:e2e`      | Run the end-to-end tests against the built app (run `pnpm build` first) |
| `pnpm package:linux` | Build the Linux AppImage into `dist/`                                   |
