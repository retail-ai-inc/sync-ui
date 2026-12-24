# Sync UI

[![Latest release](https://img.shields.io/github/v/release/retail-ai-inc/sync-ui)](https://github.com/retail-ai-inc/sync-ui/releases/latest) ![React 18](https://img.shields.io/badge/React-18-20232a?logo=react) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white) ![Ant Design](https://img.shields.io/badge/Ant_Design-1677ff?logo=antdesign&logoColor=white)

Sync UI is the web console for [Sync](https://github.com/retail-ai-inc/sync). Use it to configure database replication and schedule backups. The Sync server runs the jobs, so you can close the browser after saving a task.

- **Replication** — Test source and destination connections, map tables or collections, and monitor task status.
- **Backups** — Choose fields, filter records, and set an export schedule.
- **Administration** — Manage sign-in, replication settings, and Slack notifications.

## How it works

```mermaid
flowchart TD
    UI["Sync UI in the browser"] -->|"/api/*"| API["Sync HTTP API"]
    API --> Jobs["Sync workers and scheduler"]
    Source["Source database"] --> Jobs
    Jobs -->|Replication| Target["Target database"]
    Jobs -->|Backup| GCS["Cloud Storage"]
```

The console uses React 18, TypeScript, Umi Max and Ant Design. For a local setup, run the [Sync backend](https://github.com/retail-ai-inc/sync#readme) alongside the UI. The browser regression suite uses simulated API responses and runs independently.

## Run locally

Use Node.js 22 and Yarn Classic 1.22 for development and release builds. The root package declares Node.js 18.12 or newer. The optional browser tests require Node.js 20 or newer.

```bash
yarn install --frozen-lockfile
yarn start:dev
```

Installation runs `max setup` to generate Umi's runtime and TypeScript declarations. Run `yarn postinstall` to regenerate them if necessary. When application dependencies change, update and commit `yarn.lock` alongside `package.json`.

In development the proxy sends `/api/*` to `http://localhost:8080` by default. Override the target with the variable for the selected script. Choose a trusted backend because requests can carry sign-in credentials and connection settings.

| Script                            | Environment variable |
| --------------------------------- | -------------------- |
| `npm start` / `npm run start:dev` | `SYNC_UI_DEV_API`    |
| `npm run start:test`              | `SYNC_UI_TEST_API`   |
| `npm run start:pre`               | `SYNC_UI_PRE_API`    |

```bash
SYNC_UI_DEV_API=http://127.0.0.1:8080 npm run start:dev
```

## Check changes

```bash
npm run lint         # Check ESLint, Prettier and TypeScript
npm test             # Run Jest
npm run lint:fix     # Apply ESLint fixes
npm run prettier     # Format files
```

## Build and preview

```bash
npm run build        # Write production assets to ./dist
npm run preview      # Build and preview locally on port 8000
```

Build in a separate checkout if you need to keep an existing `dist/`. The production host must serve the application at `/`, fall back to `index.html` for client routes and forward `/api/` to Sync. Development proxy variables do not configure the production host. The build writes the unpacked files only.

## Chromium regression tests

Run these commands from the repository root after installing the application dependencies. The locked browser dependency is separate so local development and unit tests do not require a browser download.

```bash
npm --prefix tests/browser ci
./tests/browser/node_modules/.bin/playwright-core install --only-shell chromium
npm run build
npm run test:browser
```

On a fresh Linux CI runner, provision the Chromium system libraries in the image or include `--with-deps` in the install command if the runner permits system package installation. Cache the browser by the operating system and `tests/browser/package-lock.json`. Each scenario starts with an isolated browser context. The test fixture intercepts API calls, blocks external traffic and checks for unexpected requests and page errors.

To reuse a build from another directory, skip the local build step and supply its absolute path.

```bash
SYNC_UI_DIST=/path/to/dist npm run test:browser
```

## Release

The [release workflow](.github/workflows/release.yml) runs ESLint, Prettier, TypeScript and Jest on pull requests, then builds the console and runs the Chromium suite against that build. Pushing a version tag publishes `dist.zip` and `dist.zip.sha256` to GitHub Releases. For example, after verifying the intended commit and choosing an unused version, run the following commands.

```bash
git tag v1.2.0
git push origin v1.2.0
```

The archive contains a top-level `dist/` directory. Verify the download with `sha256sum -c dist.zip.sha256` before extracting it. Branch updates alone do not publish a release or change the UI served by an existing Sync deployment.

## Service definitions

The Sync services in `src/services/ant-design-pro/` are maintained by hand. The optional `npm run openapi` command uses starter schemas and can overwrite service files. Review its configuration and output in a separate checkout before using it.

See [verification and release notes](docs/verification.md) for integration checks and staging prerequisites.
