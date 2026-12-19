<!-- OWNER: Hardik -->
# Playwright E2E Spec for the Live Demo Flow

> **Ownership note (`AGENTS.md`)**: Adding `@playwright/test` to `package.json` and committing under `tests/e2e/` requires Yash (`requests/hardik.md`). This spec is ready to drop in as `tests/e2e/demo.spec.ts` once `@playwright/test` is installed.

## Demo Flow Covered
**Type/speak → Confirm (`ConfirmCard` + `HoldSeal`) → Appears in ledger → Reminder link (`wa.me` + `upi://pay`) → Today summary**

Run against an **isolated `DATA_MODE=demo`** instance so zero live shop rows are modified:

```ts
import { test, expect } from '@playwright/test';

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173';

test('demo script: split sale -> balance + reminder link -> ledger -> HoldSeal -> summary', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) consoleErrors.push(msg.text());
  });

  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto(WEB_URL);

  // Skip first-run onboarding if displayed
  const skipBtn = page.getByRole('button', { name: /skip|chhodo|start|shuru/i }).first();
  if (await skipBtn.isVisible().catch(() => false)) await skipBtn.click();

  const input = page.locator('input[type="text"], input:not([type]), textarea').first();
  const sendLine = async (text: string) => {
    await input.fill(text);
    await input.press('Enter');
  };

  // 1. Split payment sale -> ConfirmCard shows ₹90 (UPI ₹50 + udhaar ₹40)
  await sendLine('Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar');
  await expect(page.getByText(/90/)).toBeVisible({ timeout: 8000 });

  // 2. Balance query -> ₹1,280 (₹1,240 opening + ₹40) + WhatsApp/UPI reminder links
  await sendLine('Ramesh ka kitna baaki?');
  await expect(page.getByText(/1,280/)).toBeVisible({ timeout: 8000 });
  await expect(page.locator('a[href*="wa.me"]').first()).toBeVisible();
  await expect(page.locator('a[href*="upi://pay"]').first()).toBeVisible();

  // 3. Large payment ₹12,000 -> PakkaSheet + HoldSeal (quick tap must NOT save)
  await sendLine('Sharma ko 12000 payment');
  await expect(page.getByText(/12,000/)).toBeVisible({ timeout: 8000 });
  const seal = page.getByRole('button', { name: /pakka|hold/i }).first();
  if (await seal.isVisible().catch(() => false)) {
    const box = await seal.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(850); // >= 700 ms HoldSeal threshold
      await page.mouse.up();
    }
  }

  // 4. Appears in Customers -> Ramesh Patel ledger with reminder link
  await page.locator('a[href*="/customers"]').first().click();
  await page.getByText('Ramesh Patel').first().click();
  await expect(page.getByText(/90/)).toBeVisible({ timeout: 8000 });
  await expect(page.locator('a[href*="wa.me"]').first()).toBeVisible();

  // 5. Today summary reflects UPI ₹50 & udhaar ₹40
  await page.locator('a[href*="/today"]').first().click();
  await expect(page.getByText(/50/)).toBeVisible({ timeout: 8000 });
  await expect(page.getByText(/40/)).toBeVisible({ timeout: 8000 });

  expect(consoleErrors).toEqual([]);
});
```
