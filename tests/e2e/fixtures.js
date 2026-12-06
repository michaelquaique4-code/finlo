import { test as base, expect } from '@playwright/test';

/** Sunday 6 December 2026, 09:41 in Accra. The seed is built relative to this. */
export const NOW = new Date('2026-12-06T09:41:00Z');

export const test = base.extend({
  /** Fails the test on any console error or uncaught exception. */
  page: async ({ page }, use) => {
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
