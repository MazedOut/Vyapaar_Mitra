// OWNER: Jaivin (apps/api). Offline "mitra" advice used when Gemini is not configured or does not answer.
// Grounded only in the shop's own data plus a few well-known kirana seasons; never invents numbers.
import type { AdviceContext } from './prompts';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

const SEASONS: { re: RegExp; tip: string }[] = [
  { re: /diwali|divali|dipawali|deepawali|dhanteras|दिवाली|દિવાળી/i, tip: 'Diwali pe cheeni, tel, ghee, maida, besan, dry fruits, mithai ka saman, diye aur pooja saman zyada rakho. Gift packs (biscuit, namkeen) bhi achhe chalte hain.' },
  { re: /holi|होली|હોળી/i, tip: 'Holi pe gulal/rang, pichkari, cold drinks, namkeen aur mithai ka saman zyada rakho.' },
  { re: /garmi|summer|गर्मी|ગરમી/i, tip: 'Garmi me cold drinks, chaas/lassi, ice cream, glucose, nimbu aur ORS zyada rakho.' },
  { re: /shaadi|wedding|शादी|લગ્ન/i, tip: 'Shaadi season me tel, cheeni, chawal, dal aur masale bulk (bori/peti) me rakho; regular grahakon ko advance order lo.' },
  { re: /navratri|नवरात्रि|નવરાત્રી/i, tip: 'Navratri me sabudana, singhara atta, rajgira, mungfali aur vrat ka namak zyada rakho.' },
];

export function offlineAdvice(question: string, ctx?: AdviceContext): string {
  const parts: string[] = [];
  const season = SEASONS.find(s => s.re.test(question));
  if (season) parts.push(`Bhai, ${season.tip}`);

  const dues = (ctx?.topDues ?? []).filter(d => d.type === 'customer' && d.balance > 0).slice(0, 2);
  if (dues.length) {
    parts.push(`Udhaar bhi yaad rakho: ${dues.map(d => `${d.name} ${inr(d.balance)}`).join(', ')} baaki hai; tyohar se pehle reminder bhej do.`);
  }
  if (ctx?.reorderList?.length) {
    parts.push(`Reorder list me hai: ${ctx.reorderList.slice(0, 4).join(', ')}.`);
  }
  if (!parts.length) {
    parts.push('Bhai, abhi AI salah offline hai. Entry, udhaar, balance aur reminder sab chal raha hai; salah ke liye thodi der me phir puchhna.');
  } else {
    parts.push('(Offline salah: AI abhi on nahi hai; poori salah ke liye thodi der me phir puchh lena.)');
  }
  return parts.join('\n');
}
