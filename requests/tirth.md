# Change requests from tirth
One line each: file or package, what you need, why. The owner ticks it when done.

- `packages/core/src/ports.ts` + `packages/data`: optional `updateSettings({ shopName, upiId, confirmLimit })` so Settings can persist shop edits instead of showing read-only values in Round 2. *(Deferred to Round 2 by Yash: not needed for the demo; needs a `ports.ts` change plus a migration from Ananya.)*
- `packages/core/src/ports.ts` + `packages/data`: optional `undoById(id)` if we want Undo buttons on older confirmation cards beyond `undoLast()`. *(Deferred to Round 2 by Yash: Ananya's `undo_by_id` RPC exists; Undo now goes through the server's `/api/undo`, which undoes the latest entry safely.)*
