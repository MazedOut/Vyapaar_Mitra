<!-- OWNER: Hardik -->
# Vyapaar Mitra Test & Demo Data

- `test-sentences.json`: **120 multilingual parser scenarios** — 102 baseline + 18 mumbled/partial/STT-noise/outlier scenarios (`VM-103`–`VM-120`).
  - The parser test loader automatically executes the **106 active rows** with top-level `intent`.
  - **14 strict failures** have `expectedIntent` and `l1Status: "fail"`; they are retained without weakening expected results.
- `demo-sentences.json`: three ordered live demo lines.
- `e2e-test-cases.json`: **52 structured QA scenarios** — original 40 (`TC-01`–`TC-40`), 8 isolated API probes (`TC-41`–`TC-48`), and 4 audit regression/P1 scenarios (`TC-49`–`TC-52` from `BUGS.md`).
- `test-results.md`: full latest parser evaluation, language/category breakdown, and exact defects.
- `../docs/pitch/qa-regression-runbook.md`: commands to reproduce all parser cases, including misses, plus API checks.

## Latest run — 19 Dec 2026 (verified on `49b4e39`)

| Scope | Result |
| --- | --- |
| Existing 72 parser cases | 68/72 (94.4%) strict |
| New 30 parser cases | 23/30 (76.7%) strict |
| All 102 parser cases | **91/102 (89.2%) strict** |
| Automated `npm test` (this machine) | **208/208 core + 26/26 API = 234/234 pass** (parser median 0.18 ms) |
| New isolated API scenarios (`TC-41`–`TC-48`) | 5/8 passed; 3 unsafe-write regressions |
| `BUGS.md` P0 audit cases (`TC-49`–`TC-51`) | 3/3 pass via `apps/api/tests/integration.test.ts` |
| All 120 parser cases (incl. 18 mumbled/STT/outlier) | **106/120 (88.3%) strict** |
| Safety / learning / bill OCR / throttle / summary stress | **20/22 passed** (gaps: `S-04` outlier rule, `B-06` bill total mismatch) |
| Headless Chrome demo E2E (`DATA_MODE=demo`) | **4/4 pass**, 0 console/page errors |
| Live service / phone validation | Not performed in this QA session |

An active green test suite excludes the known failing rows by design; do not present it as 100% product accuracy. Read `requests/hardik.md` for ownership and priorities.
