// OWNER: Yash (packages/core). Others: read-only.
// npx tsx src/demo.ts "Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"
import { understand, demoMemory, cardText, confirmQuestion } from './index';
const lines = process.argv.slice(2).length ? process.argv.slice(2) : [
  'Ramesh ko 2 kilo cheeni udhaar', 'रमेश को दो किलो चीनी उधार', 'Ramesh ko 2 kilo cheeni, 50 UPI baaki cash',
  'Suresh ne 300 diye, 200 UPI baaki cash', 'Sharma ko 15000 payment', 'Ramesh ka kitna baaki?', 'Cheeni aaj se 46 kilo',
  'Maggi khatam', 'Ramesh ko reminder bhejo', 'Last wala galat tha', 'Diwali pe kya extra rakhu?',
  'Sharma se 50 kilo cheeni aayi 2200', 'Sharma se 20 kilo cheeni aur 10 lays blue mangwao', 'Aaj kitna bika?',
];
for (const l of lines) {
  const t = performance.now();
  const e = understand(l, demoMemory);
  const ms = (performance.now() - t).toFixed(1);
  console.log(`\n> ${l}   [${e.normalized}]\n  ${e.action.intent} · ${e.route} · conf ${e.confidence.toFixed(2)} · ${ms} ms\n  ${cardText(e)}${e.needsConfirm ? '\n  ⚠ ' + confirmQuestion(e) : ''}`);
}
