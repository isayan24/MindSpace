# MindSpace

A private, manually organized personal workspace and research browser. Save links, notes, images, videos, files, and whiteboard sketches inside nested workspaces and folders — without losing the context behind why you kept them.

- **Website:** [usemind.space](https://usemind.space)
- **Web App:** [app.usemind.space](https://app.usemind.space)
- **Desktop Downloads:** [GitHub Releases](https://github.com/isayan24/MindSpace/releases) (Windows & Linux)

## Monorepo Structure

```text
apps/
├── api/       # Fastify 5 REST API (Prisma/PostgreSQL, Redis, S3, Better Auth)
├── web/       # React 19 + TanStack Start web app (also used as desktop renderer)
├── desktop/   # Electron 34 desktop client (SQLite offline-first store, sync worker, built-in browser)
   

packages/
├── db/             # Prisma schema & client
├── shared/         # Shared types, permissions, and error codes
├── validation/     # Shared Zod schemas
├── eslint-config/  # Shared ESLint config
└── tsconfig/       # Shared TypeScript configs
```

## Desktop App

MindSpace Desktop wraps the web application inside a native Electron shell for **Windows (x64)** and **Linux (x64)** (macOS coming soon), adding:

- Offline-first local SQLite storage (`better-sqlite3`, WAL mode)
- Transactional outbox engine with background cloud sync
- Local media caching via `saveme-media://`
- Embedded multi-tab research browser scoped to your workspaces and folders
- Context isolation (`contextIsolation: true`, `nodeIntegration: false`) and system-browser OAuth

Official installers (`.exe`, `.AppImage`, `.pacman`) are built on GitHub-hosted runners via [`.github/workflows/desktop-release.yml`](.github/workflows/desktop-release.yml) whenever a `v*` tag is pushed.

### Code Signing Policy

Free code signing is intended to be provided by [SignPath.io](https://about.signpath.io/), with a certificate by [SignPath Foundation](https://signpath.org/) (current builds may show an *Unknown publisher* prompt on Windows until signing is enabled).

- **Committers, reviewers, and approvers:** [Sayan (@isayan24)](https://github.com/isayan24)

## Local Development

### Requirements

- **Node.js:** >= 20 (22 recommended for desktop builds)
- **pnpm:** 10.27.0
- PostgreSQL, Redis, and S3-compatible storage (for running `apps/api`)

### Setup

```sh
pnpm install
cp .env.example .env
```

Fill in your database, Redis, auth, and storage variables in `.env`, then run the apps you need:

```sh
# Web + API
pnpm dev

# Individual apps
pnpm web:dev
pnpm --filter @mindspace/api dev
pnpm desktop:dev
pnpm admin:dev
```

### Build & Checks

```sh
pnpm build
pnpm check-types
pnpm test
```

### Desktop Packaging

```sh
# Linux (AppImage + pacman; requires libarchive-tools / bsdtar)
pnpm desktop:package:linux

# Windows (NSIS installer, run on Windows)
pnpm --filter @mindspace/desktop run build
pnpm --filter @mindspace/desktop run rebuild
pnpm --filter @mindspace/desktop exec electron-builder --win nsis --publish never
```

## License

Released under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0`).
