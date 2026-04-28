# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
npm run dev           # Hot-reload dev server (ts-node-dev, transpile-only)
npm run build         # Compile TypeScript to dist/
npm run start         # Run compiled production server

# Testing
npm test              # Run all tests (serial, --runInBand)
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report (thresholds: 60% branches, 70% functions/lines/statements)

# Run a single test file
npx jest src/tests/auth.test.ts --runInBand

# Prisma
npm run prisma:generate   # Regenerate Prisma client after schema changes
npm run prisma:migrate    # Apply migrations in dev
npm run prisma:studio     # Open Prisma Studio GUI
npm run prisma:seed       # Seed the database

# Linting
npm run lint          # ESLint on TypeScript files
```

## Architecture

This is a multi-tenant geospatial addressing REST API built with **Express + TypeScript + Prisma + PostgreSQL (PostGIS)**.

**Request flow:** Route handler → Zod validation → Service layer → Prisma ORM → PostgreSQL. Redis handles rate limiting counters and JWT token blacklisting.

### Layer structure (`src/`)

| Layer | Path | Role |
|---|---|---|
| Entry | `server.ts` | Env validation, DB connect, graceful shutdown |
| App | `app.ts` | Middleware stack, route mounting, error handling |
| Routes | `routes/` | Thin handlers — parse request, call service, return response |
| Services | `services/` | All business logic lives here |
| Middleware | `middleware/` | Auth (`requireAuth`, `requireRole`, `requireSameUserOrAdmin`), rate limiting, error handler |
| Utils | `utils/` | JWT, logger, audit, email, geocoding, routing, pagination, CSV |
| Validators | `validators/index.ts` | All Zod request schemas in one file |
| Config | `config/env.ts` | Zod-validated env — crashes at startup if invalid |
| DB | `db/prisma.ts` | Prisma singleton with slow-query logging (>100ms in dev) |

### Multi-tenancy

Organizations own users and addresses. Every data query must be filtered by `orgId`. Roles: `super_admin > org_admin > end_user`.

### Authentication

Two-token JWT system: short-lived access tokens (15m) + long-lived refresh tokens (7d, stored in DB). JWT payload: `{ userId, role, orgId, type }`. Google OAuth: frontend sends `id_token`, backend verifies via Google API. `requireAuth` attaches `req.user` from the validated access token.

### Error handling

Custom `AppError(message, status, code)` for all intentional errors. The global error handler in `middleware/errorHandler.ts` converts:
- `ZodError` → 422 with field-level errors
- Prisma P2002 (unique constraint) → 409
- Prisma P2025 (not found) → 404
- Everything else → 500 in production

Response format is always `{ code, message, status }`.

### Audit logging

`utils/audit.ts` writes to the `AuditLog` table **fire-and-forget** (never awaited). The table uses non-FK references (`userId`, `orgId` as plain strings) so audit entries survive user/org deletion. Never add `await` to audit calls — failures are logged but never propagate.

### Pluggable external services

Routing provider (`ROUTING_PROVIDER=osrm|openrouteservice`) and email provider (`EMAIL_PROVIDER=smtp|resend`) are swapped via env vars. Geocoding uses Nominatim by default. If routing fails, `utils/routing.ts` falls back to Haversine distance.

### Key Prisma models

- **Organization** — multi-tenant root; owns users and addresses
- **User** — soft-deleted (`deletedAt`), anonymizable (`anonymizedAt` for GDPR)
- **Address** — core entity with lat/lng + unique `code`; hard-deleted
- **Route** — stored route simulation result; `coordinates` is a JSON `[lng, lat][]` array
- **AuditLog** — append-only, non-FK references, never updated or deleted
- **RefreshToken** — cascade-deleted with user

### Pagination

All list endpoints use `utils/pagination.ts` helpers and return `{ data, total, page, pageSize }`.
