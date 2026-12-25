# Root Cause Analysis

1. **BUG-01 (Order Validation & Duplicate Line Over-Reservation):** JavaScript comparisons `NaN <= 0` and `available < NaN` both evaluate to `false`, allowing non-numeric values into SQL. Per-line stock checks without summing `product_id` quantities allowed splitting 100 units across two 60-unit lines. Fixed using `Number.isFinite` and a `Map` (`qtyByProduct`).
2. **BUG-02 (Missing Write Permissions & Duplicate Payment References):** Router-level `requirePermission('payments.view')` allowed `POST /` for read-only users, and no uniqueness check existed on `reference_number` for digital payments. Fixed by adding `requirePermission('payments.manage')` and transactional duplicate `reference_number` detection.
3. **BUG-03 (SQL Error Leakage):** `errorHandler.js` only handled `ER_DUP_ENTRY`, letting `ER_NO_REFERENCED_ROW_2` and `ER_BAD_NULL_ERROR` fall through as HTTP 500. Fixed by mapping known MySQL error codes to HTTP 400/409.
4. **BUG-04 (Role Mismatch on Products/Purchases):** Legacy `authorize('admin', 'manager')` excluded `inventory_staff` and lacked `Number.isFinite` validation. Fixed by migrating to `requirePermission(...)` and strict numeric checks.
