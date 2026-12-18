// OWNER: Jaivin (apps/api). HTML for the customer's read-only khata page.
export function khataPage(p: { shopName: string; name: string; balance: number; entries: { at: string; text: string }[]; upi: string; token: string }) {
  return `<!doctype html><html lang="hi"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${p.shopName}</title>
<body style="font-family:sans-serif;max-width:420px;margin:auto;padding:16px">
<h2>${p.shopName}</h2><p>${p.name} ji, aapka baaki: <b>₹${p.balance.toLocaleString('en-IN')}</b></p>
${p.upi ? `<a href="${p.upi}" style="display:block;background:#16a34a;color:#fff;padding:12px;text-align:center;border-radius:8px">UPI se pay karein</a>` : ''}
<ul>${p.entries.map(e => `<li>${e.at}: ${e.text}</li>`).join('')}</ul></body></html>`;
}
