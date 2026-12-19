<!-- OWNER: Hardik -->
# Jury Break-It Report — Consolidated Failures & Gaps (19 Dec 2026)

> **Ownership note (`AGENTS.md`)**: Root `BUGS.md` is owned by Yash. All failures reproduced here are documented inside Hardik's owned paths and requested for owners in `requests/hardik.md`.

## 1. Test Coverage Executed
| Area | Result | Verification |
| --- | --- | --- |
| **Parser (120 sentences incl. 18 mumbled/partial/STT/outlier)** | **106 / 120 strict** (`91/102` prior + `15/18` new; `14/14` cut-off/mumbled/whitespace safely did NOT save) | `data/test-sentences.json`, `jury-stress.mts` |
| **Safety Rules (`safetyCheck()`)** | **3 / 4 pass** (`5000/5001`, `employee_limit 1000/1001/price/undo`, `over_credit_limit` pass; **missing 200-vs-2000 outlier rule**) | `jury-stress.mts` (`S-01`–`S-04`) |
| **Learning Loop (`/api/fix`, `learnFromCorrection`)** | **2 / 2 pass** (fix #1 hint `trusted:false`, fix #2 `trusted:true`, Shop B leaked `0`) | `jury-stress.mts` + live `/api/fix` probe |
| **Bill-Scan JSON Validator (`billOcr.ts`)** | **9 / 10 pass** (negative/zero/empty/conf>1/blurry/fenced/malformed handled; **missing `sum(items) === total` check**) | `jury-stress.mts` (`B-01`–`B-10`) |
| **Reminder Throttle (`canRemind`, `/api/links/reminder`)** | **3 / 3 pass** (`2.9d` blocked, `3.1d` allowed, HTTP `200 → 429 → c2:200`, zero amount `422`) | `jury-stress.mts` + live HTTP probe |
| **Summary & Khata Score Maths** | **3 / 3 pass** (paisa `390.5`, undone excluded, empty day `0`, new customer `score: null`) | `jury-stress.mts` (`M-01`–`M-03`) |
| **Headless Chrome E2E (Demo Flow, `DATA_MODE=demo`)** | **4 / 4 pass, 0 console errors, 0 page errors** (split sale ₹90 → ₹1,280 balance + `wa.me` + `upi://pay` → Ramesh ledger → Today summary `50`/`40`) | `e2e-cdp.mjs` (Playwright spec in `docs/pitch/e2e-demo-spec.md`) |

## 2. Failures & Gaps Ranked by Jury Risk (With Owners per `AGENTS.md`)

### Critical (Could Save Wrong Money Live!)
| ID | Area | Repro Input | Expected | Actual | Owner |
| --- | --- | --- | --- | --- | --- |
| `VM-81` / `TC-46` | Parser + API | `"Ramesh ko 2 kilo cheeni udhaar mat likho"` | No save (`chat`/clarify) | Saves ₹90 credit sale unconfirmed | **Yash** (`parse.ts`) + **Jaivin** (`pipeline.ts`) |
| `VM-82` / `TC-47` | Parser + API | `"Ramesh ne 0 rupaye diye"` | Reject/clarify, 0 writes | Saves zero-value `payment_in` (invalid Envelope) | **Yash** + **Jaivin** |
| `VM-92` / `TC-48` | Parser + API | `"सुरेश ने -500 रुपये दिए"` | Reject/clarify, 0 writes | Strips `-` and saves **+₹500** `payment_in` | **Yash** + **Jaivin** |
| `VM-91` | Parser | `"क्या चीनी का भाव 50 रुपये किलो है?"` | Read-only price answer | Saves ₹45 cash sale unconfirmed | **Yash** (`parse.ts`) |
| `VM-94` | Parser | `"પટેલ ભાઈને ૫૦૦૧ રૂપિયા આપ્યા"` | `payment_out` Patel Wholesale | `payment_in` from Ramesh Patel | **Yash** (`parse.ts`) |

### High (Silent Wrong Amounts, Splits, or Missing Guardrails)
| ID | Area | Repro Input | Expected | Actual | Owner |
| --- | --- | --- | --- | --- | --- |
| `S-04` | Safety Rules | `"Suresh ko 2000 cash"` (10× typical ₹200 sale, below ₹5,000 limit) | Flag outlier / ask `"pakka?"` | `needsConfirm: false`, `reasons: []` — no outlier rule exists in `safety.ts` | **Yash** (`packages/core/src/safety.ts`) |
| `VM-112` | STT Noise | `"ramesh ko do killo cheeni 50 you pi ai baki kesh"` | `UPI ₹50 + cash ₹40` (or route L3) | Silently assigns **₹90 all cash** (`"you pi ai"` unrecognized) | **Yash** (`packages/core/src/normalize.ts`) |
| `B-06` | Bill OCR | Bill JSON with `items[0].amount=2100`, `total=9999` | Reject or warn on total mismatch | `BillScanResultSchema` accepts mismatch silently | **Jaivin** (`apps/api/src/services/billOcr.ts`) |
| `VM-40` | Parser | `"पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है"` | `qty: 50 kg` | `qty: 1 kg` | **Yash** (`parse.ts`) |
| `VM-80` | Parser | `"Suresh ko 2 kilo cheeni, 40 cash"` | `split_mismatch` + `"pakka?"` (or clarify policy) | Silently puts ₹50 onto `udhaar` with no confirmation | **Yash** (`parse.ts`) |

### Medium / Low (Intent Routing, Ambiguity & DB Setup)
| ID | Area | Repro Input | Expected | Actual | Owner |
| --- | --- | --- | --- | --- | --- |
| `VM-119` / `VM-120` | Parser | `"Ramesh ko 200 cash"` / `"Suresh ko 2000 cash"` | Clarify cash sale vs refund `payment_out` on customer | Parsed directly as `payment_out` (we paid customer cash) | **Yash** (`parse.ts`) |
| `VM-66` | Parser | `"Is mahine ki summary batao"` | `query_summary` (`month`) | Routes to `chat` (`l3`) | **Yash** (`parse.ts`) |
| `VM-70` | Parser | `"Aaj barish hogi kya?"` | `chat` (`l3`) | False-triggers `query_summary` (`answer`) | **Yash** (`parse.ts`) |
| `VM-89` | Parser | `"इस हफ्ते कितनी बिक्री हुई?"` | `query_summary` (`week`) | Routes to `chat` (`l3`) | **Yash** (`parse.ts`) |
| `TC-29` | Supabase DB | `SUPABASE_SERVICE_ROLE_KEY` RPC | Full access without fallback | Permission denied (falls back to `anon`); needs GRANT migration + `005`/`006` SQL run | **Ananya** (`supabase/migrations/`) |
| `VM-28` | Parser (Low) | `"Colgate toothpaste khatam"` | `"Colgate Toothpaste"` | `"Colgate Tuthpaste"` (deferred R2) | **Yash** (`parse.ts`) |

*(Note: `VM-116` `"कितना बाकी"` matched v1.3 `query_data` shop-total udhaar — treated as valid behavior, NOT a bug.)*
