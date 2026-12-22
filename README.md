# Riichi mahjong

A lightweight riichi mahjong game (Mahjong Soul rules) for me and my friends,
built step by step as a learning project.

## Getting started

```sh
nvm use          # switch to the Node version in .nvmrc
npm install      # download the tools listed in package.json
npm test         # run the tests, and re-run them whenever a file changes
```

## What each file does

| File | What it's for |
| --- | --- |
| `package.json` | The project's ID card: its name, the tools it needs (`devDependencies`), and short commands (`scripts`) like `npm test`. |
| `package-lock.json` | The exact version of every tool that got installed, so every machine gets the same ones. Never edited by hand. |
| `tsconfig.json` | Settings for TypeScript: how strict to be, and which folder (`src`) to check. |
| `.nvmrc` | Which Node version this project uses, read by `nvm use`. |
| `.gitignore` | Files Git should never save, like `node_modules/` (downloaded tools, easy to re-download). |
| `.vscode/extensions.json` | Suggests the Vitest extension, which shows tests in VS Code's sidebar. |
| `src/` | The code. Each `thing.ts` gets a `thing.test.ts` next to it. |

## Commands

- `npm test`: run the tests in watch mode (stop with Ctrl+C).
- `npm run test:once`: run the tests once and exit.
- `npm run typecheck`: ask TypeScript to check every file for type errors.
- `npm run deal`: deal a random round and print the four hands (add `-- 42` to pick the seed).
- `npm run play`: watch four random bots play a round (add `-- 42` to pick the seed).
