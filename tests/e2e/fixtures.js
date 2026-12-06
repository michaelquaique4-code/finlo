import { test as base, expect } from '@playwright/test';

/** Sunday 6 December 2026, 09:41 in Accra. The seed is built relative to this. */
export const NOW = new Date('2026-12-06T09:41:00Z');

/** The rates provider's reply in tests: published at midnight UTC on 6 December. */
export const RATES_BODY = {
  result: 'success', base_code: 'GHS', time_last_update_unix: Date.UTC(2026, 11, 6) / 1000,
  rates: { GHS: 1, USD: 0.08, GBP: 0.063, EUR: 0.074, NGN: 120, CAD: 0.11, ZAR: 1.45 }
};

export const test = base.extend({
  /**
   * How the rates request is answered: a body to return, or 'fail' for the provider's
   * error reply (an aborted request would log a console error). Never the real network.
   */
  rates: [RATES_BODY, { option: true }],
  /** Fails the test on any console error or uncaught exception. */
  page: async ({ page, rates }, use) => {
    await page.route('https://open.er-api.com/**', route =>
      route.fulfill({ json: rates === 'fail' ? { result: 'error', 'error-type': 'unavailable' } : rates }));
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.clock.setFixedTime(NOW);
    await use(page);
    expect(errors, 'console errors').toEqual([]);
  }
});

/** Open the app. By default as an existing, signed-in user on Home with the skeleton finished. */
export async function openApp(page, { onboarded = true } = {}) {
  await page.goto('/?debug');
  if (onboarded) {
    await page.evaluate(() => {
      window.__finlo.run(window.__finlo.mutations.completeOnboarding);
      window.__finlo.navTo('home');
    });
    await expect(page.locator('#scr-home .sk-wrap')).toHaveCount(0);
  }
}

export const balance = page => page.locator('#f-bal');
export const activeScreen = page => page.locator('.scr.active');

export { expect };
