# Test Cases — Steel & Cement Distributor Management System

| ID | Module | Scenario | Expected Result | Status |
|---|---|---|---|---|
| TC-01 | GST Engine | Steel 18% & Cement 28% line tax calculation | Exact taxable, GST, and total rounded to 2 decimals | Passed (Unit) |
| TC-02 | GST Engine | Intra-state CGST/SGST 50/50 split & Inter-state IGST | CGST+SGST equals total GST; IGST=100% when state differs | Passed (Unit) |
| TC-03 | Inventory | Stock In, Reserve, Sale Dispatch, Adjustment | Accurate stock & movement log; rejects negative/over-reserved stock | Passed (Unit) |
| TC-04 | RBAC | Role authorization & permission enforcement | `super_admin`/`admin` allowed; missing permission returns 403 | Passed (Unit) |
| TC-05 | API Security | Unauthenticated access to 17 protected endpoints | All return HTTP 401 JSON | Passed (Supertest) |
| TC-06 | API Security | Malformed & expired JWT tokens | Rejected with HTTP 401 | Passed (Supertest) |
| TC-07 | API Validation | Empty login & short register password | Rejected with HTTP 400 | Passed (Supertest) |
| TC-08 | E2E UI | Login page render, quick-fill buttons, `/admin` redirect | Renders cleanly on Desktop & Mobile Chrome; 0 console errors | Passed (Playwright) |
| TC-09 | E2E UI | Customer Portal `/portal` & `/portal/cart` | Loads without blank screen on Desktop & Mobile Chrome | Passed (Playwright) |
| TC-10 | DB E2E | Live Workflows 1–5 (Purchase, Sale, Credit, Return, Staff) | Full MySQL transaction persistence | Blocked (`DB_PASSWORD` empty in `backend/.env`) |
