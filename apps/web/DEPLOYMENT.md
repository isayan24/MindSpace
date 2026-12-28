# Vercel Deployment Guide for Second Brain Web

This guide provides step-by-step instructions for deploying the `@mindspace/web` frontend application to [Vercel](https://vercel.com).

---

## 1. Architecture Overview

- **Framework**: TanStack Start (`@tanstack/react-start`) with Vite 8 + React 19 + Tailwind CSS v4.
- **Server Engine**: [Nitro](https://nitro.build) (`nitro/vite`), which compiles the server-side rendering (SSR), streaming, and route handlers into Vercel Serverless Functions (`.vercel/output`).
- **Monorepo Structure**: Turborepo + pnpm workspaces. The web client depends on workspace packages (`@mindspace/shared`, `@mindspace/validation`, `@mindspace/tsconfig`).
- **Backend API**: The frontend talks to the Fastify API (`apps/api`) via Ky HTTP client.

---

## 2. Deploying via Vercel Dashboard (Recommended)

### Step 1: Import the Repository
1. Log in to [Vercel](https://vercel.com).
2. Click **Add New... > Project**.
3. Import your Git repository (`SecondBrain`).

### Step 2: Configure Project Settings
In the **Configure Project** screen, configure the following settings:

| Setting | Value | Notes |
| :--- | :--- | :--- |
| **Framework Preset** | `TanStack Start` | Auto-detected from `apps/web/vercel.json`. If prompted, keep as `TanStack Start` or `Other`. |
| **Root Directory** | `apps/web` | **Critical**: Click **Edit** next to Root Directory and select `apps/web`. Vercel will still discover `pnpm-workspace.yaml` and install root workspace dependencies. |
| **Build Command** | `pnpm build` | Or leave default. Turborepo handles package filtering automatically. |
| **Output Directory** | *(Leave blank/default)* | Nitro automatically emits to `.vercel/output` (Vercel Build Output API v3). |
| **Install Command** | `pnpm install` | Or leave default. |

### Step 3: Configure Environment Variables
Under **Environment Variables**, add:

| Name | Example Value | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `https://api.yourdomain.com` | **Required**: The public URL of your deployed Fastify API backend (e.g. Render, Railway, Fly.io, ECS). |

> [!IMPORTANT]
> Do NOT use `localhost:4000` in production. Make sure `VITE_API_URL` uses `https://`.

### Step 4: Click Deploy
Click **Deploy**. Vercel will install dependencies, build the client bundle and Nitro SSR server, and deploy both to Vercel's global CDN and serverless compute network.

---

## 3. Backend Alignment (CORS & Auth Cookies)

After your Vercel deployment completes, you will receive your live domain (e.g., `https://save-me.vercel.app` or a custom domain).

Ensure the Fastify API (`apps/api`) environment variables are updated:

1. **`CORS_ORIGIN`**: Add your Vercel domain to the comma-separated list:
   ```env
   CORS_ORIGIN="http://localhost:3000,https://save-me.vercel.app"
   ```
2. **`BETTER_AUTH_URL`**: Your API base URL (e.g., `https://api.yourdomain.com`).
3. **Google OAuth**: If using Google Sign-In, add your Vercel domain callback to Google Cloud Console:
   - Authorized Javascript origins: `https://save-me.vercel.app`
   - Authorized redirect URIs: `https://api.yourdomain.com/api/auth/callback/google`

---

## 4. Deploying via Vercel CLI (Alternative)

If you prefer deploying from your local terminal:

```bash
# 1. Install Vercel CLI if not already installed
npm i -g vercel

# 2. Deploy from the web directory
cd apps/web
vercel

# 3. For production release:
vercel --prod
```

---

## 5. Local Verification Commands

You can verify the production build locally at any time:

```bash
# Standard production build:
pnpm --filter @mindspace/web build

# Simulate Vercel Build Output API generation locally:
NITRO_PRESET=vercel pnpm --filter @mindspace/web build

# Verify turbo task execution from root:
pnpm build:web
```
