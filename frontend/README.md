# EthioConnect — Frontend

React + TypeScript + Tailwind CSS frontend, built with Vite.

## Status

Phase A — Foundation (A5). The page at `/` is a connectivity check only:
it calls `GET /api/health` on the backend and shows a status badge.

## Requirements

- Node.js 20+
- Backend running at `http://localhost:4000` (see `../backend`)

## Setup

    cd frontend
    npm install
    cp .env.example .env.local   # optional; defaults to /api

## Run (dev)

    npm run dev

Open http://localhost:5173. The Vite dev server proxies `/api/*` to the backend
at http://localhost:4000, so no CORS setup is needed in development.

## Build (production)

    npm run build

Output is in `dist/`. Preview a production build with:

    npm run preview

## Environment variables

- `VITE_API_BASE_URL` — base path for API calls. Default `/api` (dev proxy).
  In production, set it to the deployed backend URL.

Only variables prefixed with `VITE_` are exposed to browser code.

## Layout

    src/
      main.tsx     React entry
      App.tsx      Health-check page
      index.css    Tailwind entry
      vite-env.d.ts  Typed env vars