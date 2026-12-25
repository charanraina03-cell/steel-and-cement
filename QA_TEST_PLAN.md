# QA Test Plan — Steel & Cement Distributor Management System

## 1. Scope & Architecture
- **Frontend:** React 18 + Vite + Tailwind CSS + Recharts + Lucide React (`frontend/`)
- **Backend:** Node.js + Express.js + JWT + `bcryptjs` + `multer` (`backend/`)
- **Database:** MySQL 8.0 (`steel_cement_dms`)

## 2. Test Levels & Frameworks
| Level | Framework | Location | Command |
|---|---|---|---|
| Unit Tests | Jest | `backend/tests/unit/` | `npm run test:unit` |
| API & Security Integration | Jest + Supertest | `backend/tests/api/` | `npm run test:api` |
| Regression Suite | Jest | `backend/tests/regression/` | `npm run test:regression` |
| End-to-End & Responsive UI | Playwright (Desktop & Mobile Chrome) | `frontend/e2e/` | `npm run test:e2e` |

## 3. Environment & Blocker Note
- **Live MySQL Execution:** Blocked by missing `DB_PASSWORD` in `backend/.env` (`Access denied for user 'root'@'localhost' (using password: NO)`). Unit, API security/validation, regression, production build, and unauthenticated/portal E2E tests executed and passed.
