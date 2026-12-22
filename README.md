# CorridorAI — Grounded AI Road Trip Planner

CorridorAI is a full-stack road trip planner built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, Cloud SQL (PostgreSQL), Firebase Authentication, Google Maps Platform (`@vis.gl/react-google-maps` + Places API New / Routes API v2 adapter), and the Gemini Interactions API (`@google/genai`).

## Architecture Overview

- **Frontend (`src/`)**: React 19 SPA with History API routing covering `/`, `/login`, `/signup`, `/forgot-password`, `/dashboard`, `/trips/:id/planner`, `/trips/:id/manage`, `/trips/:id/summary`, `/live/:token`, and `/settings`.
- **Backend (`server.ts`)**: Express server hosting Vite in development and static assets in production, with Zod-validated REST APIs under `/api/*`, server-side ownership checks on every trip mutation, and atomic user sync into PostgreSQL.
- **Database (`src/db/schema.ts`)**: Normalized PostgreSQL schema managed with Drizzle ORM:
  - `users` (profile, default vehicle, range buffer, dietary tags, units, currency, pacing)
  - `trips` (corridor metadata, status, budget, powertrain specs, driver names, summary notes)
  - `trip_collaborators` (owner / editor / viewer invites)
  - `trip_days` (day start time, sunset time, segment-level dietary & mood tags)
  - `stops` (coordinates, elevation, ETA, open hours, verification flags, lock state, detour cost)
  - `route_legs` (distance, grade-adjusted duration, elevation gain/loss, fuel/kWh cost, range warnings)
  - `trip_versions` (human-readable diffs + JSON snapshots supporting one-click rollback)
  - `expenses` (estimated vs. actual receipts by category: fuel, food, lodging, tolls, activities)
  - `live_shares` (unguessable tokens for read-only `/live/:token` briefs)

## Grounding & Verification Logic (`src/lib/maps-adapter.ts`)

1. **Verification Guardrails**: Every stop exposes explicit checks for `Places Verified`, `Hours Match Arrival Window`, `Route Checked`, and `Unverified Flag` (prompt-drafted stops begin flagged until verified).
2. **Detour Cost Calculator**: Computes net extra distance (`mi`/`km`), drive duration (`min`), and vehicle-specific fuel or EV kWh cost relative to the direct leg between neighboring stops before inserting a candidate.
3. **Daylight / Sunset Window Solver**: Flags scenic stops whose ETA lands within 15 minutes of (or past) local dusk and offers one-click reordering ahead of dusk while keeping locked lodging fixed.
4. **Elevation & Range Buffer Warnings**: Applies a climb energy penalty (`+4.5%` per `1,000 ft` gain) against the vehicle's usable range reserve (default `18%` buffer) to warn before steep grades or long service gaps.
5. **Disruption Re-Planner**: Supports `Running 90 mins late`, `Stop closed`, and `Road block` modes that recompute remaining flexible stops and record a restorable version snapshot while preserving locked reservations.

## Key Engineering Trade-offs

- **Auth Strategy**: Supports real Google Sign-In via Firebase Auth (verified server-side via `firebase-admin` `verifyIdToken`) alongside a signed, server-verified, in-memory **Demo Traveler** token (`POST /api/auth/demo`) so reviewers can test full PostgreSQL persistence with one click without storing tokens in `localStorage`.
- **Map Resilience**: Uses `@vis.gl/react-google-maps` with `AdvancedMarker`, `mapId="DEMO_MAP_ID"`, and `Route.computeRoutes()` when a valid `VITE_GOOGLE_MAPS_API_KEY` is active, and gracefully falls back to an interactive SVG corridor schematic when offline or quota-limited.
- **Data Provenance**: Server-side Places API (New) and Gemini calls run through clean adapter layers that clearly distinguish live API results from labeled sample corridor candidates when external keys or quotas are unavailable.

## Environment Configuration

See `.env.example` for the full list of variables:
- `VITE_GOOGLE_MAPS_API_KEY`: Browser key for Maps JavaScript API, Advanced Markers, and Routes library (restrict to HTTP referrers and enabled APIs).
- `GOOGLE_MAPS_SERVER_API_KEY`: Optional server-side key for Places API (New) REST search proxy.
- `GEMINI_API_KEY`: Server-side key for `@google/genai` Interactions API prompt drafting.
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Cloud SQL PostgreSQL connection parameters.
- `SESSION_SECRET`: Optional HMAC signing secret for Demo Traveler bearer tokens (uses a random in-memory secret if omitted).

## Local Scripts

- `npm run dev` — Starts Express + Vite middleware on port `3000`.
- `npm run build` — Produces the production client bundle in `dist/`.
- `npm run start` — Runs the production Express server (`tsx server.ts`).
- `npm run lint` — Runs TypeScript typechecking (`tsc --noEmit`).
