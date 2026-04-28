# GeoPin API Reference

All endpoints are prefixed with `/api`. The base URL for local development is `http://localhost:3000`.

---

## Table of Contents

- [Common Conventions](#common-conventions)
- [Authentication](#authentication)
- [Addresses](#addresses)
- [Routes](#routes)
- [Users](#users)
- [Organizations](#organizations)
- [Notifications](#notifications)
- [Search](#search)
- [Admin — Users & Stats](#admin--users--stats)
- [Admin — Organizations](#admin--organizations)
- [Admin — System Settings](#admin--system-settings)
- [Admin — Audit Logs](#admin--audit-logs)

---

## Common Conventions

### Authentication Header

Protected endpoints require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <access_token>
```

### Roles

| Role | Description |
|------|-------------|
| `end_user` | Regular user, scoped to their own data |
| `org_admin` | Admin of a specific organization |
| `super_admin` | Platform-wide admin |

### Pagination

Paginated endpoints accept `page` and `limit` as query params and return:

```json
{
  "data": [...],
  "total": 120,
  "page": 1,
  "pageSize": 20
}
```

`page` defaults to `1`. `limit` defaults to `20`.

### Error Response

All errors return the same shape:

```json
{
  "code": "NOT_FOUND",
  "message": "Address not found"
}
```

Validation errors (`422`) include field-level details:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": [
    { "path": "email", "message": "Invalid email" }
  ]
}
```

### Common Error Codes

| HTTP | Code | Meaning |
|------|------|---------|
| 400 | `VALIDATION_ERROR` | Request body/query failed schema validation |
| 401 | `TOKEN_MISSING` | No `Authorization` header provided |
| 401 | `TOKEN_INVALID` | Token is malformed or wrong type |
| 401 | `TOKEN_EXPIRED` | Token has expired |
| 403 | `FORBIDDEN` | Authenticated but insufficient permissions |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Unique constraint violation |
| 429 | `TOO_MANY_REQUESTS` | Rate limit exceeded |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

### Rate Limiting

- **Auth endpoints** — 10 requests / 60 seconds per IP
- **All other API endpoints** — 100 requests / 60 seconds per user (falls back to IP)

---

## Authentication

Base path: `/api/auth`

---

### POST /api/auth/login

Password-based login.

**Auth**: None  
**Rate limited**: Yes

#### Request Body

```json
{
  "email": "user@example.com",
  "password": "Password123!"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `email` | string | Yes | Valid email |
| `password` | string | Yes | Non-empty |

#### Response `200`

```json
{
  "token": "<jwt_access_token>",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "fullName": "Jane Doe",
    "role": "end_user",
    "orgId": "uuid",
    "orgName": "Acme Ltd",
    "avatarUrl": null,
    "status": "active",
    "addressCount": 5,
    "lastActive": "2024-01-15T10:30:00.000Z",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 401 | `INVALID_CREDENTIALS` | Email not found or wrong password |
| 403 | `ACCOUNT_SUSPENDED` | Account has been suspended |

---

### POST /api/auth/signup

Register a new user and create their organization.

**Auth**: None  
**Rate limited**: Yes

#### Request Body

```json
{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "Password123!",
  "orgName": "Acme Ltd"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `fullName` | string | Yes | 2–100 chars |
| `email` | string | Yes | Valid email |
| `password` | string | Yes | 8–72 chars |
| `orgName` | string | Yes | 2–100 chars |

#### Response `201`

Same shape as [POST /api/auth/login](#post-apiauthlogin) — returns `{ token, user }`.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 409 | `EMAIL_EXISTS` | Email is already registered |

---

### POST /api/auth/login/google

Google OAuth login (user must already have an account).

**Auth**: None  
**Rate limited**: Yes

#### Request Body

```json
{
  "googleToken": "<google_id_token>"
}
```

#### Response `200`

Same shape as [POST /api/auth/login](#post-apiauthlogin).

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 401 | `INVALID_GOOGLE_TOKEN` | Token could not be verified with Google |
| 404 | `USER_NOT_FOUND` | No account exists for this Google email |
| 403 | `ACCOUNT_SUSPENDED` | Account has been suspended |
| 503 | `SSO_DISABLED` | Google SSO is disabled by platform settings |

---

### POST /api/auth/signup/google

Register a new account using a Google ID token.

**Auth**: None  
**Rate limited**: Yes

#### Request Body

```json
{
  "googleToken": "<google_id_token>"
}
```

#### Response `201`

Same shape as [POST /api/auth/login](#post-apiauthlogin).

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 401 | `INVALID_GOOGLE_TOKEN` | Token could not be verified |
| 409 | `EMAIL_EXISTS` | Google email is already registered |
| 503 | `SSO_DISABLED` | Google SSO is disabled |
| 503 | `SIGNUPS_DISABLED` | New signups are disabled by platform settings |

---

### POST /api/auth/forgot-password

Request a password reset link via email.

**Auth**: None  
**Rate limited**: Yes

#### Request Body

```json
{
  "email": "jane@example.com"
}
```

#### Response `200`

```json
{
  "message": "If that email exists, a reset link has been sent."
}
```

> Always returns `200` regardless of whether the email exists (security measure).

---

### POST /api/auth/logout

Invalidate the current access token.

**Auth**: Required

#### Response `204`

No body.

---

### GET /api/auth/me

Get the currently authenticated user's profile.

**Auth**: Required

#### Response `200`

```json
{
  "id": "uuid",
  "email": "jane@example.com",
  "fullName": "Jane Doe",
  "role": "end_user",
  "orgId": "uuid",
  "orgName": "Acme Ltd",
  "avatarUrl": null,
  "status": "active",
  "addressCount": 5,
  "lastActive": "2024-01-15T10:30:00.000Z",
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

---

## Addresses

Base path: `/api/addresses`

---

### GET /api/addresses

List addresses. Scope is automatically applied based on the caller's role:
- `end_user` — only their own addresses
- `org_admin` — all addresses within their organization
- `super_admin` — all addresses on the platform

**Auth**: Required

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number (default: `1`) |
| `limit` | string | No | Items per page (default: `20`) |
| `search` | string | No | Search by name or code (case-insensitive) |
| `category` | string | No | Filter by category: `home` \| `office` \| `delivery_point` \| `other` |
| `userId` | uuid | No | Filter by owner (admins only) |
| `dateFrom` | ISO date string | No | Filter created on or after this date |
| `dateTo` | ISO date string | No | Filter created on or before this date |

#### Response `200`

```json
{
  "data": [
    {
      "id": "uuid",
      "code": "RW-KGL-0042",
      "name": "Home",
      "category": "home",
      "description": "My house near the market",
      "lat": -1.9441,
      "lng": 30.0619,
      "region": "Kigali",
      "reverseGeocodedAddress": "KG 123 St, Kigali, Rwanda",
      "userId": "uuid",
      "userName": "Jane Doe",
      "orgId": "uuid",
      "isPublic": false,
      "createdAt": "2024-01-10T08:00:00.000Z",
      "updatedAt": "2024-01-10T08:00:00.000Z"
    }
  ],
  "total": 42,
  "page": 1,
  "pageSize": 20
}
```

---

### GET /api/addresses/export/csv

Export addresses as a CSV file. Accepts the same filters as [GET /api/addresses](#get-apiaddresses). Returns up to 10,000 rows.

**Auth**: Required

#### Query Params

Same as [GET /api/addresses](#get-apiaddresses).

#### Response `200`

`Content-Type: text/csv`  
`Content-Disposition: attachment; filename="addresses.csv"`

Columns: `id`, `code`, `name`, `category`, `description`, `lat`, `lng`, `region`, `reverseGeocodedAddress`, `isPublic`, `userId`, `userName`, `createdAt`

---

### GET /api/addresses/code/:code

Fetch a public address by its share code. No authentication required.

**Auth**: None

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `code` | string | The address share code (e.g. `RW-KGL-0042`) |

#### Response `200`

Single [Address](#get-apiaddresses) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Code not found or address is not public |

---

### GET /api/addresses/:id

Get a single address by ID.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Address ID |

#### Response `200`

Single [Address](#get-apiaddresses) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | End-user accessing another user's address, or org-admin accessing another org's address |
| 404 | `NOT_FOUND` | Address does not exist |

---

### POST /api/addresses

Create a new address. The address code is auto-generated using the organization's prefix. Coordinates are automatically reverse-geocoded.

**Auth**: Required

#### Request Body

```json
{
  "name": "Home",
  "category": "home",
  "description": "Near the big market",
  "lat": -1.9441,
  "lng": 30.0619,
  "isPublic": false
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `name` | string | Yes | 1–100 chars |
| `category` | string | Yes | `home` \| `office` \| `delivery_point` \| `other` |
| `description` | string | No | Max 500 chars, defaults to `""` |
| `lat` | number | Yes | -90 to 90 |
| `lng` | number | Yes | -180 to 180 |
| `isPublic` | boolean | No | Defaults to `false` |

#### Response `201`

Single [Address](#get-apiaddresses) object.

---

### PUT /api/addresses/:id

Update an address. Only the owner (or an org/super admin) can update.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Address ID |

#### Request Body

All fields are optional.

```json
{
  "name": "New Name",
  "category": "office",
  "description": "Updated description",
  "isPublic": true
}
```

| Field | Type | Rules |
|-------|------|-------|
| `name` | string | 1–100 chars |
| `category` | string | `home` \| `office` \| `delivery_point` \| `other` |
| `description` | string | Max 500 chars |
| `isPublic` | boolean | — |

#### Response `200`

Updated [Address](#get-apiaddresses) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Not the owner or an admin |
| 404 | `NOT_FOUND` | Address does not exist |

---

### DELETE /api/addresses/:id

Delete an address.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Address ID |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Not the owner or an admin |
| 404 | `NOT_FOUND` | Address does not exist |

---

### POST /api/addresses/:id/share

Make an address public and return a shareable URL and code.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Address ID |

#### Response `200`

```json
{
  "shareUrl": "http://localhost:5173/share/RW-KGL-0042",
  "code": "RW-KGL-0042"
}
```

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Address does not exist |

---

## Routes

Base path: `/api/routes`

> **Routing architecture:** Route calculation (directions, geometry, distance, ETA) is handled entirely on the frontend using the **Mapbox Directions API** with your public `pk.*` token. Once the frontend has a route result, it sends the computed data to `POST /api/routes` to persist it. The backend only stores and retrieves routes — it does not calculate them.

---

### POST /api/routes

Save a route calculated by the frontend (via Mapbox Directions).

**Auth**: Required

#### Request Body

```json
{
  "name": "Office commute",
  "originLat": -1.9441,
  "originLng": 30.0619,
  "originName": "Home",
  "destinationId": "uuid",
  "destinationName": "Office",
  "coordinates": [[-1.9441, 30.0619], [-1.9500, 30.0700]],
  "distanceKm": 2.4,
  "estimatedMinutes": 8,
  "qualityScore": 85
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `name` | string | No | Max 100 chars, defaults to `""` |
| `originLat` | number | Yes | — |
| `originLng` | number | Yes | — |
| `originName` | string | Yes | — |
| `destinationId` | uuid | Yes | Must be an existing address ID |
| `destinationName` | string | Yes | — |
| `coordinates` | `[number, number][]` | Yes | Array of `[lng, lat]` pairs (GeoJSON order from Mapbox) |
| `distanceKm` | number | Yes | — |
| `estimatedMinutes` | integer | Yes | — |
| `qualityScore` | integer | Yes | 0–100 |

#### Response `201`

```json
{
  "id": "uuid",
  "name": "Office commute",
  "originLat": -1.9441,
  "originLng": 30.0619,
  "originName": "Home",
  "destinationId": "uuid",
  "destinationName": "Office",
  "coordinates": [[-1.9441, 30.0619], [-1.9500, 30.0700]],
  "distanceKm": 2.4,
  "estimatedMinutes": 8,
  "qualityScore": 85,
  "userId": "uuid",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

---

### GET /api/routes

List the current user's saved routes.

**Auth**: Required

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |

#### Response `200`

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Office commute",
      "originLat": -1.9441,
      "originLng": 30.0619,
      "originName": "Home",
      "destinationId": "uuid",
      "destinationName": "Office",
      "coordinates": [[-1.9441, 30.0619]],
      "distanceKm": 2.4,
      "estimatedMinutes": 8,
      "qualityScore": 85,
      "userId": "uuid",
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "total": 3,
  "page": 1,
  "pageSize": 20
}
```

---

### GET /api/routes/:id

Get a single saved route.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Route ID |

#### Response `200`

Single Route object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Route belongs to another user |
| 404 | `NOT_FOUND` | Route does not exist |

---

### DELETE /api/routes/:id

Delete a saved route.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Route ID |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Route belongs to another user |
| 404 | `NOT_FOUND` | Route does not exist |

---

## Users

Base path: `/api/users`

---

### GET /api/users/profile/:userId

Get a user's public profile.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | Target user ID |

#### Response `200`

[User](#get-apiauthme) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | User does not exist |

---

### PUT /api/users/profile/:userId

Update a user's profile. Users can update their own profile; org admins and super admins can update any profile in their scope.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | Target user ID |

#### Request Body

All fields are optional.

```json
{
  "fullName": "Jane Smith",
  "email": "jane.smith@example.com",
  "avatarUrl": "https://example.com/avatar.png"
}
```

| Field | Type | Rules |
|-------|------|-------|
| `fullName` | string | 2–100 chars |
| `email` | string | Valid email |
| `avatarUrl` | string \| null | Valid URL or `null` |

#### Response `200`

Updated [User](#get-apiauthme) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Attempting to edit another user without admin rights |
| 404 | `NOT_FOUND` | User does not exist |

---

### POST /api/users/:userId/change-password

Change a user's password.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | Target user ID |

#### Request Body

```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewPass456!"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `currentPassword` | string | Yes | Non-empty |
| `newPassword` | string | Yes | 8–72 chars |

#### Response `200`

```json
{
  "message": "Password updated successfully"
}
```

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 401 | `INVALID_CREDENTIALS` | Current password is wrong |
| 404 | `NOT_FOUND` | User does not exist |

---

### DELETE /api/users/:userId

Delete a user account. Users can delete their own account; admins can delete any user in their scope.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | Target user ID |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Insufficient permissions |
| 404 | `NOT_FOUND` | User does not exist |

---

### POST /api/users/:userId/role

Change a user's role or status. Requires admin privileges.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | Target user ID |

#### Request Body

At least one field required.

```json
{
  "role": "org_admin",
  "status": "suspended"
}
```

| Field | Type | Rules |
|-------|------|-------|
| `role` | string | `super_admin` \| `org_admin` \| `end_user` |
| `status` | string | `active` \| `suspended` |

#### Response `200`

Updated [User](#get-apiauthme) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Insufficient permissions |
| 404 | `NOT_FOUND` | User does not exist |

---

### POST /api/users/:userId/impersonate

Generate an access token for another user (super admin only). Creates an audit log entry.

**Auth**: Required — `super_admin` only

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | User to impersonate |

#### Response `200`

```json
{
  "token": "<impersonation_jwt_access_token>",
  "user": { ... }
}
```

Same shape as [POST /api/auth/login](#post-apiauthlogin).

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 403 | `FORBIDDEN` | Not a super admin |
| 404 | `NOT_FOUND` | Target user does not exist |

---

## Organizations

Base path: `/api/org`

All endpoints require `org_admin` or `super_admin` role. An `org_admin` is restricted to their own organization.

---

### GET /api/org/:orgId/users

List members of an organization.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |
| `search` | string | No | Search by name or email |
| `role` | string | No | `super_admin` \| `org_admin` \| `end_user` |
| `status` | string | No | `active` \| `suspended` |

#### Response `200`

```json
{
  "data": [
    {
      "id": "uuid",
      "email": "member@example.com",
      "fullName": "John Member",
      "role": "end_user",
      "orgId": "uuid",
      "orgName": "Acme Ltd",
      "avatarUrl": null,
      "status": "active",
      "addressCount": 12,
      "lastActive": "2024-01-15T10:30:00.000Z",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "total": 8,
  "page": 1,
  "pageSize": 20
}
```

---

### POST /api/org/:orgId/users/invite

Invite a new user to the organization by email. Sends an invite email.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Request Body

```json
{
  "email": "newmember@example.com",
  "role": "end_user"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `email` | string | Yes | Valid email |
| `role` | string | Yes | `org_admin` \| `end_user` |

#### Response `201`

[User](#get-apiauthme) object for the newly invited user.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 409 | `CONFLICT` | Email is already a member |

---

### DELETE /api/org/users/:userId

Remove a user from the organization.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `userId` | uuid | User to remove |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | User does not exist |

---

### GET /api/org/:orgId/users/export/csv

Export organization members as a CSV file.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `200`

`Content-Type: text/csv`  
`Content-Disposition: attachment; filename="users.csv"`

Columns: `id`, `email`, `fullName`, `role`, `status`, `addressCount`, `lastActive`, `createdAt`

---

### GET /api/org/:orgId/settings

Get organization settings.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `200`

```json
{
  "name": "Acme Ltd",
  "logoUrl": "https://example.com/logo.png",
  "primaryRegion": "RW",
  "addressCodePrefix": "RW-KGL"
}
```

---

### PUT /api/org/:orgId/settings

Update organization settings.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Request Body

All fields are optional.

```json
{
  "name": "Acme Corp",
  "logoUrl": "https://example.com/new-logo.png",
  "primaryRegion": "KE",
  "addressCodePrefix": "KE-NBI"
}
```

| Field | Type | Rules |
|-------|------|-------|
| `name` | string | 2–100 chars |
| `logoUrl` | string \| null | Valid URL or `null` |
| `primaryRegion` | string | — |
| `addressCodePrefix` | string | Format: `XX-XXX` or `XX-XXXX` (e.g. `RW-KGL`) |

#### Response `200`

Updated [OrgSettings](#get-apiorgorgsettings) object.

---

### GET /api/org/:orgId/audit

Get the audit log for a specific organization.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |
| `userId` | string | No | Filter by actor user ID |
| `action` | string | No | Filter by action type (see [AuditAction](#audit-actions)) |
| `dateFrom` | ISO date string | No | Start of date range |
| `dateTo` | ISO date string | No | End of date range |

#### Response `200`

```json
{
  "data": [
    {
      "id": "uuid",
      "timestamp": "2024-01-15T10:30:00.000Z",
      "userId": "uuid",
      "userName": "Jane Doe",
      "action": "ADDRESS_CREATED",
      "resourceType": "Address",
      "resourceId": "uuid",
      "resourceName": "Home",
      "ipAddress": "197.157.0.1",
      "orgId": "uuid",
      "orgName": "Acme Ltd",
      "details": ""
    }
  ],
  "total": 150,
  "page": 1,
  "pageSize": 20
}
```

#### Audit Actions

`ADDRESS_CREATED` · `ADDRESS_UPDATED` · `ADDRESS_DELETED` · `USER_INVITED` · `USER_SUSPENDED` · `ROLE_CHANGED` · `LOGIN` · `LOGIN_FAILED` · `ROUTE_SIMULATED` · `ORG_CREATED` · `ORG_SUSPENDED` · `ORG_DELETED` · `USER_DELETED` · `SETTINGS_UPDATED` · `USER_IMPERSONATED`

---

## Notifications

Base path: `/api/notifications`

---

### GET /api/notifications

Get all notifications for the current user.

**Auth**: Required

#### Response `200`

```json
[
  {
    "id": "uuid",
    "type": "address_shared",
    "title": "Address shared with you",
    "message": "Jane shared 'Home' with you.",
    "isRead": false,
    "createdAt": "2024-01-15T10:30:00.000Z"
  }
]
```

Notification types: `address_shared` · `org_invite` · `admin_action` · `system`

---

### GET /api/notifications/unread/count

Get the count of unread notifications.

**Auth**: Required

#### Response `200`

```json
{
  "count": 3
}
```

---

### PATCH /api/notifications/:id/read

Mark a single notification as read.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Notification ID |

#### Response `200`

Updated Notification object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Notification does not exist or belongs to another user |

---

### POST /api/notifications/read-all

Mark all notifications as read.

**Auth**: Required

#### Response `204`

No body.

---

### DELETE /api/notifications/:id

Delete a notification.

**Auth**: Required

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `id` | uuid | Notification ID |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Notification does not exist or belongs to another user |

---

## Search

Base path: `/api/search`

---

### GET /api/search

Global search across addresses, users, and routes. Results are scoped to the caller's role (same visibility rules as individual endpoints).

**Auth**: Required

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `q` | string | Yes | Search query, minimum 2 characters |

#### Response `200`

```json
[
  {
    "type": "address",
    "id": "uuid",
    "title": "Home",
    "subtitle": "RW-KGL-0042 · Kigali"
  },
  {
    "type": "user",
    "id": "uuid",
    "title": "Jane Doe",
    "subtitle": "jane@example.com"
  },
  {
    "type": "route",
    "id": "uuid",
    "title": "Office commute",
    "subtitle": "2.4 km · 8 min"
  }
]
```

Result types: `address` · `user` · `route`

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 422 | `VALIDATION_ERROR` | Query `q` is less than 2 characters |

---

## Admin — Users & Stats

Base path: `/api/admin`

All admin endpoints require authentication. Role requirements are noted per endpoint.

---

### GET /api/admin/users

List all users on the platform.

**Auth**: Required — `super_admin` only

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |
| `search` | string | No | Search by name or email |

#### Response `200`

Paginated list of [User](#get-apiauthme) objects.

---

### GET /api/admin/org/:orgId/stats

Get dashboard statistics for a specific organization.

**Auth**: Required — `org_admin` or `super_admin`

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `200`

```json
{
  "totalUsers": 24,
  "totalAddresses": 312,
  "addressesThisMonth": 45,
  "activeRoutes": 8,
  "addressesOverTime": [
    { "date": "2024-01-01", "count": 10 }
  ],
  "userActivityHeatmap": [
    { "day": "Monday", "hour": 9, "count": 5 }
  ],
  "topUsers": [
    { "userId": "uuid", "userName": "Jane Doe", "addressCount": 42 }
  ]
}
```

---

### GET /api/admin/platform/stats

Get platform-wide dashboard statistics.

**Auth**: Required — `super_admin` only

#### Response `200`

```json
{
  "totalOrganizations": 12,
  "totalUsers": 340,
  "totalAddresses": 8500,
  "loginsToday": 67,
  "orgGrowth": [
    { "date": "2024-01-01", "count": 1 }
  ],
  "addressCreation": [
    { "date": "2024-01-01", "count": 20 }
  ]
}
```

---

## Admin — Organizations

Base path: `/api/admin/organizations`

All endpoints require `super_admin`.

---

### GET /api/admin/organizations

List all organizations.

**Auth**: Required — `super_admin` only

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |
| `search` | string | No | Search by name |

#### Response `200`

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Acme Ltd",
      "logoUrl": null,
      "ownerId": "uuid",
      "ownerName": "Jane Doe",
      "primaryRegion": "RW",
      "addressCodePrefix": "RW-KGL",
      "userCount": 24,
      "addressCount": 312,
      "status": "active",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "total": 12,
  "page": 1,
  "pageSize": 20
}
```

---

### GET /api/admin/organizations/:orgId

Get a single organization by ID.

**Auth**: Required — `super_admin` only

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `200`

Single [Organization](#get-apiadminorganizations) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Organization does not exist |

---

### POST /api/admin/organizations

Create a new organization and its first admin user.

**Auth**: Required — `super_admin` only

#### Request Body

```json
{
  "name": "New Corp",
  "primaryRegion": "KE",
  "ownerEmail": "owner@newcorp.com",
  "ownerName": "John Owner"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `name` | string | Yes | 2–100 chars |
| `primaryRegion` | string | Yes | 2–10 chars (e.g. `RW`, `KE`) |
| `ownerEmail` | string | Yes | Valid email |
| `ownerName` | string | Yes | 2–100 chars |

#### Response `201`

[Organization](#get-apiadminorganizations) object.

---

### POST /api/admin/organizations/:orgId/suspend

Suspend an organization and all its users.

**Auth**: Required — `super_admin` only

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `200`

Updated [Organization](#get-apiadminorganizations) object.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Organization does not exist |

---

### DELETE /api/admin/organizations/:orgId

Permanently delete an organization and all associated data.

**Auth**: Required — `super_admin` only

#### URL Params

| Param | Type | Description |
|-------|------|-------------|
| `orgId` | uuid | Organization ID |

#### Response `204`

No body.

#### Errors

| Status | Code | Reason |
|--------|------|--------|
| 404 | `NOT_FOUND` | Organization does not exist |

---

## Admin — System Settings

---

### GET /api/admin/system/settings

Get global platform settings.

**Auth**: Required — `super_admin` only

#### Response `200`

```json
{
  "maintenanceMode": false,
  "newSignupsEnabled": true,
  "googleSsoEnabled": true,
  "addressCodeFormat": "XX-XXX-0000"
}
```

---

### PUT /api/admin/system/settings

Update global platform settings.

**Auth**: Required — `super_admin` only

#### Request Body

All fields are optional.

```json
{
  "maintenanceMode": false,
  "newSignupsEnabled": true,
  "googleSsoEnabled": false,
  "addressCodeFormat": "XX-XXX-0000"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `maintenanceMode` | boolean | Puts the platform in maintenance mode |
| `newSignupsEnabled` | boolean | Allows/blocks new registrations |
| `googleSsoEnabled` | boolean | Enables/disables Google OAuth |
| `addressCodeFormat` | string | Template string for address code generation |

#### Response `200`

Updated [SystemSettings](#get-apiadminsystemsettings) object.

---

## Admin — Audit Logs

---

### GET /api/admin/audit

Get the global platform-wide audit log.

**Auth**: Required — `super_admin` only

#### Query Params

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | string | No | Page number |
| `limit` | string | No | Items per page |
| `userId` | string | No | Filter by actor |
| `action` | string | No | Filter by action type |
| `orgId` | string | No | Filter by organization |
| `dateFrom` | ISO date string | No | Start of date range |
| `dateTo` | ISO date string | No | End of date range |

#### Response `200`

Paginated list of [AuditLogEntry](#get-apiorgorgsettings) objects. See [GET /api/org/:orgId/audit](#get-apiorgorgidudit) for the entry shape and list of audit actions.
