# GeoPin Backend API

Production-ready REST API for the GeoPin geospatial addressing platform.

---

## Tech Stack

| Concern | Choice | Reason |
|---|---|---|
| Runtime | Node.js 20 + TypeScript (strict) | Type safety across the whole codebase |
| Framework | Express.js | Mature, minimal, well-understood |
| ORM | Prisma | Type-safe queries, excellent migration tooling |
| Database | PostgreSQL + PostGIS | Geospatial column support for coordinates |
| Cache / Tokens | Redis | Token blacklisting, rate limit counters |
| Auth | JWT (access + refresh) + Google OAuth | Short-lived access tokens, rotate via refresh |
| Validation | Zod | Schema-first, composable, TypeScript-native |
| Logging | Winston | Structured JSON logs, level-based |
| Email | Nodemailer (SMTP or Resend) | Swappable provider via env var |
| Routing API | OSRM or OpenRouteService | Swappable provider via env var |
| Geocoding | Nominatim (OSM) | Free, no key required, swappable |
| Testing | Jest + Supertest | Unit + integration test support |

---

## Project Structure

```
src/
  config/         env.ts          — Zod-validated env vars; crashes on startup if missing
  db/             prisma.ts       — Prisma client singleton
  middleware/     auth.ts         — requireAuth, requireRole
                  errorHandler.ts — AppError class, global error handler
                  rateLimiter.ts  — Auth (10/min) and API (100/min) rate limiters
  routes/         auth.ts         — /api/auth/*
                  addresses.ts    — /api/addresses/*
                  combined.ts     — /api/routes/*, /api/users/*, /api/org/*
                  admin.ts        — /api/admin/*
                  notificationsAndSearch.ts
  services/       authService.ts      — Login, signup, Google SSO, forgot password
                  addressService.ts   — Address CRUD, share, CSV export
                  routeService.ts     — Route simulation and persistence
                  userService.ts      — Profile, org user management, impersonation
                  adminService.ts     — Org management, stats, system settings
                  dataServices.ts     — Audit logs, notifications, search
  types/          index.ts        — All shared TypeScript interfaces (matches API contracts)
  utils/          audit.ts        — Fire-and-forget audit log writer
                  codeGenerator.ts — Unique address code generator with retry
                  csv.ts          — Streaming CSV response helper
                  email.ts        — SMTP / Resend email sender
                  geocoding.ts    — Nominatim reverse geocoding client
                  jwt.ts          — Sign / verify JWT helpers
                  logger.ts       — Winston logger
                  pagination.ts   — parsePagination, paginated helpers
                  routing.ts      — OSRM / ORS route calculator with fallback
  validators/     index.ts        — All Zod request schemas
  tests/          auth.test.ts
                  addresses.test.ts
                  middleware.test.ts
                  userService.test.ts
                  utils.test.ts
  app.ts          — Express app setup (middleware, routes)
  server.ts       — Entry point (DB connect, graceful shutdown)
prisma/
  schema.prisma   — All models
  seed.ts         — Demo data seeder
```

---

## User Roles

| Role | Scope |
|---|---|
| `super_admin` | Full platform access — all orgs, all users, system settings |
| `org_admin` | Manages their own organization — users, addresses, audit logs |
| `end_user` | Creates and manages their own addresses only |

Role is encoded in the JWT and enforced by `requireRole()` middleware on every protected route.

---

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL with PostGIS extension enabled
- Redis

### 1. Clone and install
```bash
git clone <repo>
cd geopin-backend
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env with your values — all required vars are documented there
```

Minimum required vars to get running locally:
```
DATABASE_URL=postgresql://postgres:password@localhost:5432/geopin
JWT_SECRET=<any-string-at-least-32-chars>
JWT_REFRESH_SECRET=<different-string-at-least-32-chars>
FRONTEND_URL=http://localhost:5173
```

### 3. Set up database
```bash
# Create the database first
createdb geopin

# Enable PostGIS (run in psql)
psql geopin -c "CREATE EXTENSION IF NOT EXISTS postgis;"

# Run migrations
npm run prisma:migrate

# Generate Prisma client
npm run prisma:generate

# Seed demo data
npm run prisma:seed
```

### 4. Run in development
```bash
npm run dev
```

API is available at `http://localhost:3000`  
Health check: `GET http://localhost:3000/health`

### 5. Run tests
```bash
npm test
npm run test:coverage
```

---

## Demo Accounts (after seeding)

| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@geopin.app | SuperAdmin123! |
| Org Admin | admin@geopin.app | OrgAdmin123! |
| End User | user@geopin.app | User123! |

---

## API Assumptions

All endpoints are documented in [`API_CONTRACTS.md`](./API_CONTRACTS.md) in the repository root. That file is the source of truth for the backend implementation and was generated directly from the frontend service layer.

Key conventions:
- All list endpoints return `{ data, total, page, pageSize }`
- All errors return `{ code, message, status }`
- All timestamps are ISO 8601 strings
- All authenticated endpoints require `Authorization: Bearer <token>`
- Auth endpoints are rate-limited to 10 req/min per IP
- All other endpoints are rate-limited to 100 req/min per user

---

## Google SSO Setup

1. Create a project at [Google Cloud Console](https://console.cloud.google.com)
2. Enable the Google OAuth2 API
3. Create OAuth 2.0 credentials
4. Add your frontend URL to authorized origins
5. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`

The backend verifies the `id_token` from the frontend against Google's tokeninfo endpoint. No redirect flow is needed — the frontend handles the Google sign-in popup and sends the resulting token to `/api/auth/login/google`.

---

## Routing Provider Setup

**OSRM (default — free, self-hostable):**
```
ROUTING_PROVIDER=osrm
OSRM_BASE_URL=https://router.project-osrm.org  # Public demo server, not for production
```
For production, host your own OSRM instance with an OpenStreetMap extract.

**OpenRouteService:**
```
ROUTING_PROVIDER=openrouteservice
ROUTING_API_KEY=<your-key>  # Free tier available at openrouteservice.org
```

Both providers fall back to a straight-line Haversine calculation if the API call fails.

---

## Scaling Considerations

**Database**
- Add a read replica for analytics/reporting queries (stats endpoints)
- All address lat/lng are stored as `Float` — upgrade to PostGIS `GEOGRAPHY(POINT)` when you need spatial index queries (radius search, bounding box)
- Audit log table is append-only and will grow indefinitely — partition by month in production

**API**
- Replace in-memory rate limiting with Redis-backed store when running multiple instances
- Add a job queue (BullMQ) for: email sending, geocoding requests, and CSV export generation — currently these are synchronous
- Add response caching (Redis) for stats endpoints — they are read-heavy and can tolerate 60s staleness

**Auth**
- Refresh token rotation is not yet implemented — add it before going to production (invalidate old refresh token on use)
- Add device tracking to refresh tokens to support "log out all devices"

**Search**
- Current implementation uses PostgreSQL `ILIKE` — replace with `tsvector`/`tsquery` full-text search for better performance at scale, or Meilisearch for advanced features

**Monitoring**
- Add `prom-client` for Prometheus metrics on route latency and error rates
- Add Sentry or similar for exception tracking in production

---

## Deployment

```bash
# Build
npm run build

# Start production server
NODE_ENV=production node dist/server.ts
```

Set all environment variables from `.env.example` in your hosting environment. Never commit `.env` to version control.

Recommended: Deploy behind a reverse proxy (nginx or Caddy) that handles TLS termination.
