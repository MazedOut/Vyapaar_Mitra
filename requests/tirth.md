# Change requests from tirth
One line each: file or package, what you need, why. The owner ticks it when done.

- `packages/core/src/ports.ts` + `packages/data`: optional `updateSettings({ shopName, upiId, confirmLimit })` so Settings can persist shop edits instead of showing read-only values in Round 2.
- `packages/core/src/ports.ts` + `packages/data`: optional `undoById(id)` if we want Undo buttons on older confirmation cards beyond `undoLast()`.
