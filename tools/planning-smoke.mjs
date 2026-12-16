// npm run build:local puis node tools/planning-smoke.mjs
// Origine éphémère, données fictives, aucune connexion à une API de production.
import express from 'express';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';
const app = express();
app.use(express.static('frontend/dist-local'));
app.get('*', (_, res) => res.sendFile(path.resolve('frontend/dist-local/index.html')));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'chrome' : undefined),
  });
  const page = await browser.newPage({ locale: 'fr-FR' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 250));
  });
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.addInitScript(() =>
    localStorage.setItem('suzanne_active_profile', JSON.stringify({ backend: 'phone', userId: 1 })),
  );
  await page.goto(base + '/dashboard');
  await page.locator('.pilot-figure').waitFor({ timeout: 60000 });
  await page.evaluate(async () => {
    const post = async (path, body) => {
      const r = await fetch('/api/users/1/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error(await r.text());
      return r.json();
    };
    const [account] = await (await fetch('/api/users/1/accounts')).json();
    const [category] = await (await fetch('/api/users/1/categories')).json();
    for (let i = 0; i < 3; i++) {
      const now = new Date();
      const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1)).toISOString().slice(0, 10);
      await post('transactions', {
        type: 'expense',
        account_id: account.id,
        category_id: category.id,
        date,
        amount: 35,
        description: 'ABONNEMENT VELO',
      });
    }
    const loan = await post('accounts', {
      name: 'Auto',
      type: 'loan',
      currency: 'EUR',
      initial_balance: -12000,
      initial_balance_date: '2025-01-01',
    });
    await post('accounts', {
      name: 'Différé',
      type: 'credit',
      currency: 'EUR',
      initial_balance: -210,
      initial_balance_date: '2025-01-01',
    });
    await post('recurring-transactions', {
      type: 'transfer',
      account_id: account.id,
      to_account_id: loan.id,
      amount: 250,
      description: 'Auto',
      frequency: 'monthly',
      day_of_month: 25,
    });
  });
  for (const route of ['dashboard', 'anomalies', 'forecast', 'loans', 'transactions', 'rules']) {
    await page.goto(base + '/' + route);
    await page.locator('.pilot-card').first().waitFor({ timeout: 45000 });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + ' ' + width);
    }
    console.log(route, (await page.locator('.pilot').innerText()).slice(0, 100));
    await page.setViewportSize({ width: 390, height: 844 });
    if (route === 'transactions') await page.locator('.pilot summary').first().click();
    if (route !== 'dashboard') {
      const button =
        route === 'forecast'
          ? page.locator('.pilot button').filter({ hasText: 'Configurer' }).first()
          : page.locator('.pilot button:visible').first();
      await button.click();

      const modal = page.locator('[role="dialog"]').first();
      await modal.waitFor({ timeout: 6000 });
      if (route === 'transactions') {
        await modal.locator('input[name="first"]').fill('Alice');
        await modal.locator('input[name="second"]').fill('Camille');
      }
      if (route === 'rules') await modal.locator('input[name="pattern"]').fill('BOULANGERIE');
      if (route === 'loans') {
        await modal.locator('button.primary').click();
        await modal.locator('.pilot-list').waitFor();
      }
      await modal.locator('button.primary').click();
      await modal.waitFor({state:'hidden',timeout:15000});
      await page.waitForTimeout(500);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
