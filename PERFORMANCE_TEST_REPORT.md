# Performance Test Report

## Observed Measurements
- **Jest Full Backend Suite (43 tests):** 11.635 s total; Supertest API security endpoints responded in 9–176 ms per request.
- **Playwright E2E Suite (Desktop & Mobile Chrome):** 29.2 s across 6 browser tests with 0 failed network requests on static/client routes.
- **Vite Production Build:** 30.47 s (`dist/assets/index-D7m3rtRv.js`: 885.74 kB, gzip 232.39 kB).

## Recommendations & Limitations
- Large-dataset MySQL query latency benchmarks (10,000+ rows) could not be measured because `DB_PASSWORD` is not configured in `backend/.env`.
- Frontend bundle size can be further reduced via route-level `React.lazy()` code splitting if desired.
