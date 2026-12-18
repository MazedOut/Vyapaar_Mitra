// OWNER: Jaivin (apps/api). XSS-safe HTML template for the customer's read-only my-khata page.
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

  return `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${shopName} · Mera Khata</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:16px">
  <main style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:20px;box-shadow:0 8px 24px rgba(15,23,42,.08)">
    <div style="font-size:13px;color:#64748b;margin-bottom:4px">Vyapaar Mitra · Read-only Khata</div>
    <h1 style="margin:0 0 12px;font-size:22px">${shopName}</h1>
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;margin-bottom:16px">
      <div style="font-size:14px;color:#166534">${name} ji, aapka baaki</div>
      <div style="font-size:30px;font-weight:700;color:#14532d;margin-top:4px">₹${balanceText}</div>
    </div>
    ${
      upiHref && p.balance > 0
        ? `<a href="${upiHref}" style="display:block;background:#16a34a;color:#fff;text-decoration:none;font-weight:600;padding:14px;text-align:center;border-radius:12px;margin-bottom:18px">UPI se ₹${balanceText} pay karein</a>`
        : ''
    }
    <h2 style="font-size:15px;margin:0 0 6px;color:#334155">Pichhli entries</h2>
    <ul style="list-style:none;padding:0;margin:0">${rows}</ul>
  </main>
</body>
</html>`;
}
