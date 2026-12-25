# Security Test Report

## Verified Security Controls
- **Authentication:** All 17 protected ERP REST endpoints reject unauthenticated requests with `401`. Malformed and expired JWTs are rejected with `401`.
- **RBAC & Permission Enforcement:** Backend `requirePermission` blocks view-only staff from `POST/PUT/DELETE` operations with `403`.
- **Rate Limiting:** `authLimiter` (60 req / 15 min on `/api/auth`) and `apiLimiter` (600 req / 15 min on `/api`) active with standard `RateLimit-*` headers verified via Supertest.
- **SQL Injection & Error Leakage:** All queries use parameterized placeholders (`?`), and `errorHandler.js` maps MySQL constraint errors cleanly without exposing internal schema details.
- **File Uploads:** `upload.js` restricts product images to `image/jpeg`, `image/png`, `image/webp` with a 3 MB limit.

## Environment Limitation
- Live password hashing/login verification against `MySQL80` could not execute because `DB_PASSWORD` in `backend/.env` is empty.
