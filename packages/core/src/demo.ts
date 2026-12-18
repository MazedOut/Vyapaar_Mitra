// OWNER: Yash (packages/core). Others: read-only.
// npm run demo -w @vyapaar/core                    -> the 7 PM demo list
// npx tsx src/demo.ts "Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"
import { understand, demoMemory, cardText, cardTime, confirmQuestion } from './index';
const lines = process.argv.slice(2).length ? process.argv.slice(2) : [
  'Ramesh ko 2 kilo cheeni udhaar', 'रमेश को दो किलो चीनी उधार', 'રમેશ ને 2 કિલો ખાંડ ઉધાર',
  'Ramesh ko 2 kilo cheeni, 50 UPI baaki cash', 'Suresh ne 300 diye, 200 UPI baaki cash', 'રમેશભાઈ એ 500 આપ્યા',
  'Sharma ko 15000 payment', 'Sharma ne 2000 aapya', 'Sharma se 2 bori cheeni aayi', 'Sharma se 50 kilo cheeni aayi 2200',
  'Ramesh ka kitna baaki?', 'રમેશ ના કેટલા બાકી છે?', 'Cheeni aaj se 46 kilo', 'Maggi khatam', 'Surf excel khatam',
  'Ramesh ko reminder bhejo', 'Last wala galat tha', 'Diwali pe kya extra rakhu?',
  'Sharma se 20 kilo cheeni aur 10 lays blue mangwao', 'Aaj kitna bika?',
];
for (const l of lines) {
  const t = performance.now();
  const e = understand(l, demoMemory);
  const ms = (performance.now() - t).toFixed(1);
  console.log(`\n> ${l}   [${e.normalized}]\n  ${e.action.intent} · ${e.route} · conf ${e.confidence.toFixed(2)} · ${ms} ms · ${cardTime(e)}\n  ${cardText(e)}${e.needsConfirm ? '\n  ⚠ ' + confirmQuestion(e) : ''}`);
}
