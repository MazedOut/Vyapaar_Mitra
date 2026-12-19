<!-- OWNER: Hardik -->
# Vyapaar Mitra Test & Demo Data

- `test-sentences.json`: **102 multilingual parser scenarios** — 46 Hinglish, 25 Hindi, 31 Gujarati. Includes 30 newly authored synthetic edge cases (VM-73–VM-102), not recorded speech samples. Expected action fields are derived from demoMemory and the SRS.
  - The parser test loader automatically executes the **91 active rows** with top-level `intent`.
  - 11 strict failures have `expectedIntent` and `l1Status: "fail"`; they are retained without weakening expected results and are covered by the strict evaluation in the runbook.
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
| Live service / phone validation | Not performed in this QA session |

An active green test suite excludes the known failing rows by design; do not present it as 100% product accuracy. Read `requests/hardik.md` for ownership and priorities.
