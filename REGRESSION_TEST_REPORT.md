# Regression Test Report

- **Command:** `npm run test:regression` (or `cd backend && npm run test:regression`)
- **Suite:** `backend/tests/regression/bug-fixes.test.js`
- **Result:** 2/2 passed
  - `BUG-03`: Verified `errorHandler` maps `ER_DUP_ENTRY` (409), `ER_NO_REFERENCED_ROW_2` (400), and `ER_BAD_NULL_ERROR` (400) without leaking SQL internals.
  - `BUG-02 & BUG-04`: Verified `requirePermission` blocks view-only staff from `orders.manage`, `payments.manage`, `products.manage`, and `purchases.manage` (403).
- **Full Suite Re-run:** All 43/43 Jest tests and 6/6 Playwright E2E tests passed after all fixes.
