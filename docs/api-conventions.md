# API Conventions & Multi-Client Contract

This API serves both a **React Web Admin Portal** and a **Flutter Mobile App**. Consistency and backward compatibility are treated as first-class constraints.

---

## 1. Versioning & Routing

- **IAM Service (`apps/iam`, port `3001`):**
  - `GET /docs` & `GET /openapi.json` — Interactive Swagger UI and OpenAPI 3.1 specification.
  - `GET /.well-known/jwks.json` — Public RS256 signing keys for offline JWT verification.
  - `/iam/v1/applications`, `/iam/v1/me/organizations?appId=...`, `POST /iam/v1/tokens/exchange`, `/iam/v1/access/check`.
- **Business API (`apps/api`, port `3000`, `APP_ID=app-tasks`):**
  - `GET /docs` & `GET /openapi.json` — Interactive Swagger UI and OpenAPI 3.1 specification (schemas generated directly from Zod via `z.toJSONSchema`).
  - Infrastructure endpoints live unversioned under `/health/live` and `/health/ready`.
  - All product endpoints are versioned under `/api/v1/...`.
  - User-level endpoints live under `/api/v1/me/...`.
  - Tenant-scoped endpoints accept `Authorization: Bearer <scopedJwt>` (verified locally via `apps/iam`'s JWKS with `aud === APP_ID`) alongside `X-Org-Id: <organizationId>`.

---

## 2. Standard Success Envelope

Every JSON success response (`200`, `201`) follows:

```json
{
  "data": { "...": "..." },
  "meta": {
    "requestId": "c1f8c3c2-90b2-4e0e-8bb5-28e3d97f4c9a"
  }
}
```

List endpoints include cursor pagination metadata:

```json
{
  "data": [ { "id": "..." } ],
  "meta": {
    "requestId": "c1f8c3c2-90b2-4e0e-8bb5-28e3d97f4c9a",
    "nextCursor": "eyJpZCI6IjEyMyIsImNyZWF0ZWRBdCI6IjIwMjYtMDEtMDFUMDA6MDA6MDAuMDAwWiJ9",
    "hasMore": true
  }
}
```

Deletes return `204 No Content` with an empty body.

---

## 3. Uniform Error Format (RFC 7807 Problem Details)

All `4xx` and `5xx` responses use `Content-Type: application/problem+json`:

```json
{
  "type": "https://api.example.com/problems/validation_error",
  "title": "Validation Failed",
  "status": 400,
  "detail": "Request validation failed.",
  "code": "VALIDATION_ERROR",
  "instance": "/api/v1/tasks",
  "requestId": "c1f8c3c2-90b2-4e0e-8bb5-28e3d97f4c9a",
  "errors": [
    {
      "field": "title",
      "message": "Title is required",
      "code": "too_small"
    }
  ]
}
```

### Status Code Policy

| Status | Code | When to Use |
| :--- | :--- | :--- |
| `400` | `BAD_REQUEST` / `VALIDATION_ERROR` | Invalid JSON, Zod validation errors, invalid cursor, cross-tenant FK reference |
| `401` | `UNAUTHORIZED` | Missing, malformed, expired, or wrong-`appId` authentication credentials |
| `403` | `FORBIDDEN` | User lacks active `(orgId, appId)` membership, `X-Org-Id` mismatches JWT `orgId`, or lacks RBAC permission |
| `404` | `NOT_FOUND` | Unknown route, missing resource, **or resource belongs to another tenant** |
| `409` | `CONFLICT` | Optimistic locking version mismatch, duplicate unique key (`P2002`), illegal state transition |
| `503` | `SERVICE_UNAVAILABLE` | `/health/ready` dependency probe failed |

---

## 4. Cursor-Based Pagination

Use `cursor` + `limit` (default `20`, max `100`) ordered by `(createdAt DESC, id DESC)`.
Avoid `offset` pagination on live lists so infinite scroll in Flutter never duplicates or skips rows when items are inserted.

---

## 5. Optimistic Locking

Mutable records like `Task` include a `version` integer (`@default(1)`).
Clients must send the last read `version` on `PATCH`:
- If `current.version === input.version`, update succeeds and increments `version` by `1`.
- Otherwise, the API returns `409 Conflict` so concurrent edits never silently overwrite each other.

---

## 6. Backward Compatibility Rules (Flutter Safety)

Mobile users upgrade slowly compared to web deployments:
- **Safe:** Adding new endpoints, adding optional fields to responses, adding optional request parameters.
- **Breaking (Avoid in `/api/v1`):** Removing or renaming response fields, changing field data types, making previously optional request fields required, or altering the RFC 7807 error structure.
