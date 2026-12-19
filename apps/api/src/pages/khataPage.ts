// OWNER: Jaivin (apps/api). XSS-safe HTML template for the customer's read-only my-khata page.
import { qrSvg } from './qrSvg';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeUpiHref(upi: string): string {
  return upi.startsWith('upi://pay?') ? escapeHtml(upi) : '';
}

function extractUpiId(upi: string): string {
  if (!upi.startsWith('upi://pay?')) return '';
  try {
    return new URL(upi).searchParams.get('pa') ?? '';
  } catch {
    return '';
  }
}

export function khataPage(p: {
  shopName: string;
  name: string;
  balance: number;
  entries: { at: string; text: string }[];
  upi: string;
  token: string;
}) {
  const shopName = escapeHtml(p.shopName);
  const name = escapeHtml(p.name);
  const balanceText = escapeHtml(p.balance.toLocaleString('en-IN'));
  const upiHref = safeUpiHref(p.upi);
  const upiId = escapeHtml(extractUpiId(p.upi));
  let qrMarkup = '';
  if (upiHref && p.balance > 0) {
    try {
      qrMarkup = qrSvg(p.upi, 200, 4);
    } catch {
      qrMarkup = '';
    }
  }
  const rows = p.entries.length
    ? p.entries
        .map(
          e =>
            `<li style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #e5e7eb">` +
            `<span style="color:#6b7280;font-size:13px">${escapeHtml(e.at)}</span>` +
            `<span style="font-size:14px;text-align:right">${escapeHtml(e.text)}</span></li>`,
        )
        .join('')
    : '<li style="padding:12px 0;color:#6b7280">Abhi koi recent entry nahi hai.</li>';

  const paySection =
    upiHref && p.balance > 0
      ? `<details id="upi-pay" style="margin-bottom:18px">` +
        `<summary style="list-style:none;cursor:pointer;display:block;background:#16a34a;color:#fff;font-weight:600;padding:14px;text-align:center;border-radius:12px">UPI se ₹${balanceText} pay karein</summary>` +
        `<div style="margin-top:12px;border:1px solid #e2e8f0;border-radius:14px;padding:16px;text-align:center;background:#f8fafc">` +
        `<div style="font-size:13px;font-weight:600;color:#334155;margin-bottom:10px">Scan karke pay karein</div>` +
        (qrMarkup
          ? `<div style="display:inline-block;background:#fff;padding:10px;border-radius:12px;border:1px solid #e2e8f0;line-height:0">${qrMarkup}</div>`
          : '') +
        `<div style="font-size:18px;font-weight:700;color:#0f172a;margin-top:10px">₹${balanceText}</div>` +
        (upiId
          ? `<div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:6px;flex-wrap:wrap">` +
            `<code id="upi-id" style="font-size:13px;color:#334155;background:#fff;border:1px solid #e2e8f0;padding:5px 10px;border-radius:8px">${upiId}</code>` +
            `<button type="button" id="copy-upi" style="font:inherit;font-size:13px;font-weight:600;padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer">Copy</button>` +
            `</div>`
          : '') +
        `<a href="${upiHref}" style="display:block;margin-top:12px;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px;border-radius:10px">UPI app me kholein</a>` +
        `</div></details>`
      : '';

  const copyScript =
    upiId && p.balance > 0
      ? `<script>(function(){var b=document.getElementById('copy-upi'),el=document.getElementById('upi-id');if(!b||!el)return;b.addEventListener('click',function(){var v=el.textContent||'';function done(){b.textContent='Copied!';setTimeout(function(){b.textContent='Copy';},1800);}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(done,fallback);}else{fallback();}function fallback(){var t=document.createElement('textarea');t.value=v;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{document.execCommand('copy');done();}catch(e){}t.remove();}});})();</script>`
      : '';

  return `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${shopName} · Mera Khata</title>
  <style>#upi-pay summary::-webkit-details-marker{display:none}#upi-pay summary::marker{content:""}#upi-pay[open] summary{background:#15803d}</style>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:16px">
  <main style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:20px;box-shadow:0 8px 24px rgba(15,23,42,.08)">
    <div style="font-size:13px;color:#64748b;margin-bottom:4px">Vyapaar Mitra · Read-only Khata</div>
    <h1 style="margin:0 0 12px;font-size:22px">${shopName}</h1>
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;margin-bottom:16px">
      <div style="font-size:14px;color:#166534">${name} ji, aapka baaki</div>
      <div style="font-size:30px;font-weight:700;color:#14532d;margin-top:4px">₹${balanceText}</div>
    </div>
    ${paySection}
    <h2 style="font-size:15px;margin:0 0 6px;color:#334155">Pichhli entries</h2>
    <ul style="list-style:none;padding:0;margin:0">${rows}</ul>
  </main>
  ${copyScript}
</body>
</html>`;
}
