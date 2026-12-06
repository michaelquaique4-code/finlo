import { test, expect, openApp, balance, activeScreen } from './fixtures.js';

test('new user: onboarding, account, PIN, welcome, and it is remembered', async ({ page }) => {
  await openApp(page, { onboarded: false });
  await expect(activeScreen(page)).toHaveId('scr-onboard');
  for (let i = 0; i < 3; i++) await page.click('#ob-btn');
  await expect(activeScreen(page)).toHaveId('scr-auth');

  await page.click('#auth-submit');
  await expect(page.locator('#fn-err')).toHaveText('Enter your full name');
  await expect(page.locator('#fn')).toHaveAttribute('aria-invalid', 'true');

  await page.fill('#fn', 'Ama  Owusu');
  await page.fill('#fp', '0241234');
  await page.click('#auth-submit');
  await expect(page.locator('#fp-err')).toContainText('Ghana mobile number');

  await page.fill('#fp', '024 555 1234');
  await page.click('#auth-submit');
  await expect(activeScreen(page)).toHaveId('scr-pin');

  // A PIN that is too easy is refused, a mismatch starts again, a match goes through.
  await page.keyboard.type('1111');
  await expect(page.locator('#toast-msg')).toHaveText('Pick a PIN that is harder to guess');
  await expect(page.locator('#pd0')).not.toHaveClass(/filled/);
  await page.keyboard.type('2580');
  await expect(page.locator('#pin-title')).toHaveText('Confirm your PIN');
  await page.keyboard.type('2581');
  await expect(page.locator('#toast-msg')).toHaveText('Those PINs did not match. Start again.');
  await expect(page.locator('#pin-title')).toHaveText('Create your PIN');
  await expect(page.locator('#pd0')).not.toHaveClass(/filled/);
  await page.keyboard.type('2580');
  await expect(page.locator('#pin-title')).toHaveText('Confirm your PIN');
  await page.keyboard.type('2580');
  await expect(activeScreen(page)).toHaveId('scr-welcome');
  await expect(page.locator('#wlc-name')).toHaveText('Ama!');

  await page.click('[data-action="enter-app"]');
  await expect(activeScreen(page)).toHaveId('scr-home');
  await expect(page.locator('#h-name')).toHaveText('Ama O.');

  await page.reload();
  await expect(activeScreen(page)).toHaveId('scr-home');
  await expect(page.locator('#h-name')).toHaveText('Ama O.');
  await page.click('#nb-profile');
  await expect(page.locator('#p-handle')).toHaveText('@ama.o · +233 24 555 1234');
});

test('send money to a contact, and the balance, history and limits all follow', async ({ page }) => {
  await openApp(page);
  await expect(balance(page)).toHaveText('4,820');
  await page.click('#qs-row [data-arg="c-abena"]');
  await expect(activeScreen(page)).toHaveId('scr-send');
  await expect(page.locator('#send-hdr')).toHaveText('Enter amount');

  for (const k of ['1', '5', '0']) await page.click(`.nk[data-arg="${k}"]`);
  await expect(page.locator('#amt-val')).toHaveText('150');
  await expect(page.locator('#amt-hint')).toHaveText('GHS 4,670.00 left after this');
  await page.fill('#note-inp', 'Lunch');
  await page.click('[data-action="go-confirm"]');
  await expect(page.locator('#conf-amount')).toHaveText('GHS 150.00');
  await expect(page.locator('#conf-note')).toHaveText('Lunch');

  await page.click('#exec-send-btn');
  await expect(page.locator('#send-succ')).toHaveClass(/show/);
  await expect(page.locator('#suc-title')).toHaveText('Sent!');
  await expect(page.locator('#suc-ref')).toHaveText(/^FNL-20261206-[A-Z0-9]{4}$/);
  await page.click('[data-action="finish-send"]');

  await expect(activeScreen(page)).toHaveId('scr-home');
  await expect(balance(page)).toHaveText('4,670');
  await expect(page.locator('#home-tx .txr').first()).toContainText('Sent to Abena Boateng');

  // Today's card limit now counts the transfer: 85 from the seed plus 150.
  await page.click('#fc-main');
  await expect(page.locator('#f-limit-line')).toHaveText('GHS 235 / 5,000');

  await page.reload();
  await expect(balance(page)).toHaveText('4,670');
});

test('amount rules: single transfer cap and balance are checked before review', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-send');
  await page.click('#contacts-rows [data-arg="c-kofi"]');
  for (const k of ['2', '5', '0', '0']) await page.click(`.nk[data-arg="${k}"]`);
  await expect(page.locator('#amt-hint')).toHaveText('A single transfer can be up to GHS 2,000.');
  await expect(page.locator('#amt-hint')).toHaveClass(/bad/);
  await page.click('[data-action="go-confirm"]');
  await expect(page.locator('#send-hdr')).toHaveText('Enter amount');
  await expect(page.locator('#toast')).toHaveClass(/show/);
});

test('search finds contacts by name and number, and sends to a new number', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-send');
  await page.fill('#contact-search', 'yaw');
  await expect(page.locator('#contacts-rows .clist-item')).toHaveCount(1);
  await page.fill('#contact-search', '567 8901');
  await expect(page.locator('#contacts-rows .clist-item')).toHaveText(/Yaw Mensah/);
  await page.fill('#contact-search', '0209998877');
  await expect(page.locator('#no-contacts')).toBeVisible();
  await page.click('[data-action="send-to-new"]');
  await expect(page.locator('#sel-name')).toHaveText('+233 20 999 8877');
});

test('offline transfers are queued and sync when the connection returns', async ({ page, context }) => {
  await openApp(page);
  await context.setOffline(true);
  await expect(page.locator('#appstatus')).toHaveClass(/offline/);
  await expect(page.locator('#home-error')).toBeVisible();

  await page.click('#qs-row [data-arg="c-kofi"]');
  await page.click('.q-amt[data-arg="50"]');
  await page.click('[data-action="go-confirm"]');
  await page.click('#exec-send-btn');
  await expect(page.locator('#suc-title')).toHaveText('Queued');
  await expect(page.locator('#status-text')).toHaveText('Offline · 1 waiting to send');
  await page.click('[data-action="finish-send"]');
  await expect(page.locator('#home-tx .txr').first()).toContainText('Queued');

  await context.setOffline(false);
  await expect(page.locator('#status-text')).toHaveText('Syncing 1 transfer...');
  await expect(page.locator('#status-text')).toHaveText('All changes synced ✓', { timeout: 5000 });
  await expect(page.locator('#home-tx .txr').first()).toContainText('Completed');
  await expect(page.locator('#home-error')).toBeHidden();
});

test('goal top-up can be undone exactly', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-save');
  await page.click('[data-action="open-goal"][data-arg="g-trip"]');
  await expect(page.locator('#gd-title')).toHaveText('Christmas trip');
  await expect(page.locator('#gd-remaining')).toHaveText('GHS 280.00');

  await page.fill('#gd-amt', '500');
  await page.click('#gd-topup');
  await expect(page.locator('#toast-msg')).toHaveText(/Only GHS 280.00 left/);

  await page.fill('#gd-amt', '80');
  await page.click('#gd-topup');
  await expect(page.locator('#undobar')).toHaveClass(/show/);
  await expect(page.locator('#undo-msg')).toHaveText('GHS 80 added to Christmas trip');
  await expect(page.locator('#f-saved')).toHaveText('GHS 2,720');

  await page.click('#undo-btn');
  await expect(page.locator('#f-saved')).toHaveText('GHS 2,640');
  await page.click('#nb-home');
  await expect(balance(page)).toHaveText('4,820');
});

test('create a goal with a date and see the auto-save plan', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-save');
  await page.click('.add-goal-btn');
  await page.click('[data-action="create-goal"]');
  await expect(page.locator('#ng-hint')).toHaveText('Give your goal a name');
  await page.fill('#ng-name', 'New laptop');
  await page.fill('#ng-target', '1200');
  await page.fill('#ng-date', '2027-03-06');
  await page.click('.freq-btn[data-arg="monthly"]');
  await expect(page.locator('#ng-hint')).toHaveText('Finlo will save GHS 400 every month to reach it by 6 Mar 2027.');
  await page.click('[data-action="create-goal"]');
  await expect(page.locator('#goals-list .goal-card')).toHaveCount(4);
  await expect(page.locator('#goals-list .goal-card').last()).toContainText('New laptop');
  await expect(page.locator('#goals-list .goal-card').last()).toContainText('GHS 400 / month');
});

test('locked savings: preview, lock, and it shows as active', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-save');
  await page.click('#svtab-locked');
  await page.click('.lock-cta[data-arg="90"]');
  await page.fill('#lock-amt', '1000');
  await expect(page.locator('#lock-interest')).toHaveText('+ GHS 29.59');
  await expect(page.locator('#lock-total')).toHaveText('GHS 1,029.59');
  await page.click('[data-action="start-lock"]');
  await expect(page.locator('#lock-active .lock-live')).toHaveCount(1);
  await expect(page.locator('#lock-active')).toContainText('Matures 6 Mar 2027');
  await expect(page.locator('#f-saved')).toHaveText('GHS 3,640');
});

test('pay a bill: validation, token, notification', async ({ page }) => {
  await openApp(page);
  await page.click('[aria-label="Pay bills"]');
  await page.click('.bill-item[data-arg="ecg"]');
  await expect(page.locator('#bill-acct-lbl')).toHaveText('Meter number');
  await page.click('[data-action="pay-bill"]');
  await expect(page.locator('#bill-acct')).toHaveAttribute('aria-invalid', 'true');
  await page.fill('#bill-acct', '0123456789');
  await page.click('.q-amt[data-action="bill-amount"][data-arg="100"]');
  await page.click('[data-action="pay-bill"]');
  await expect(page.locator('#toast-msg')).toHaveText(/^ECG Prepaid paid · GHS 100.00. Token \d{4}-\d{4}-\d{4}$/);
  await expect(page.locator('#bills-recent .txr').first()).toContainText('Token sent');

  await page.click('#scr-bills [data-action="go-back"]');
  await expect(page.locator('#nbadge')).toBeVisible();
  await page.click('#notif-btn');
  await expect(page.locator('#notif-list .notif-item').first()).toContainText('Bill paid successfully');
  await page.click('#mark-read-btn');
  await expect(page.locator('#notif-list .notif-item.unread')).toHaveCount(0);
  await expect(page.locator('#mark-read-btn')).toBeDisabled();
});

test('insights recompute for each period and drill into a category', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-insights');
  await expect(page.locator('#donut-total')).toHaveText('GHS 1,715');
  await page.click('.period-pill[data-arg="week"]');
  await expect(page.locator('#donut-total')).toHaveText('GHS 856');
  await expect(page.locator('#f-mc-title')).toHaveText('vs. previous 7 days');
  await page.click('.period-pill[data-arg="month"]');
  await page.click('#cat-list [data-arg="Shopping"]');
  await expect(page.locator('#cat-d-amt')).toHaveText('GHS 440');
  await expect(page.locator('#cat-tx-list .txr')).toHaveCount(3);
});

test('history filters, pages and exports a statement', async ({ page }) => {
  await openApp(page);
  await page.click('[data-action="go"][data-arg="txhistory"] >> nth=0');
  await expect(page.locator('#tx-rows .txr')).toHaveCount(22);
  await page.click('.filter-chip[data-arg="bills"]');
  await expect(page.locator('#tx-rows .txr')).toHaveCount(5);
  await expect(page.locator('.filter-chip[data-arg="bills"]')).toHaveAttribute('aria-pressed', 'true');
  const download = page.waitForEvent('download');
  await page.click('[data-action="export-statement"]');
  const file = await download;
  expect(file.suggestedFilename()).toBe('finlo-statement-2026-12-06.csv');
});

test('card: freeze, unfreeze, report lost with a stated consequence', async ({ page }) => {
  await openApp(page);
  await page.click('#fc-main');
  await page.click('#freeze-act');
  await expect(page.locator('#card-status')).toContainText('Frozen');
  await expect(page.locator('#freeze-act')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#freeze-act');
  await expect(page.locator('#card-status')).toBeHidden();

  await page.click('#report-act');
  await expect(page.locator('#cd-confirm')).toHaveText('Block card and order replacement');
  await page.click('#cd-confirm');
  await expect(page.locator('#card-status')).toContainText('Blocked');
  await expect(page.locator('#freeze-act')).toHaveAttribute('aria-disabled', 'true');
});

test('keyboard: Enter opens a row, Escape closes the sheet and returns focus', async ({ page }) => {
  await openApp(page);
  const row = page.locator('#home-tx .txr').first();
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sh-tx')).toHaveClass(/live/);
  await expect(page.locator('#tx-d-name')).toHaveText('Shoprite Ghana');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sh-tx')).toHaveAttribute('aria-hidden', 'true');
  await expect(row).toBeFocused();

  // Escape on a sub-screen goes back.
  await page.click('#notif-btn');
  await page.keyboard.press('Escape');
  await expect(activeScreen(page)).toHaveId('scr-home');
});

test('sign out asks first, then returns to onboarding', async ({ page }) => {
  await openApp(page);
  await page.click('#nb-profile');
  await page.click('[data-action="confirm-sign-out"]');
  await expect(page.locator('#cd-title')).toHaveText('Sign out of Finlo?');
  await page.click('#cd-confirm');
  await expect(activeScreen(page)).toHaveId('scr-onboard');
  await page.reload();
  await expect(activeScreen(page)).toHaveId('scr-onboard');
});

test('every screen and sheet renders without errors', async ({ page }) => {
  await openApp(page);
  const screens = ['onboard', 'auth', 'pin', 'welcome', 'home', 'send', 'save', 'insights', 'profile', 'notif', 'forex', 'bills', 'card', 'request', 'txhistory'];
  for (const s of screens) {
    await page.evaluate(id => window.__finlo.go(id), s);
    await expect(activeScreen(page)).toHaveId('scr-' + s);
  }
  const sheets = [['tx', 's01'], ['addmoney'], ['more'], ['split'], ['newgoal'], ['goal', 'g-iphone'], ['lock'], ['bill', 'ecg'], ['carddet'], ['qr'], ['budget'], ['limits'], ['fxcur'], ['cat', 'Transfers']];
  for (const [s, arg] of sheets) {
    expect(await page.evaluate(([id, a]) => window.__finlo.openSheet(id, a), [s, arg]), s).toBe(true);
    await expect(page.locator('#sh-' + s)).toHaveClass(/live/);
    await page.evaluate(id => window.__finlo.closeSheet(id), s);
    await expect(page.locator('#sh-' + s)).toHaveAttribute('aria-hidden', 'true');
  }
});

test('fills the screen on a phone @phone', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('.stage-tabs')).toBeHidden();
  const box = await page.locator('#phone').boundingBox();
  const vp = page.viewportSize();
  expect(Math.round(box.width)).toBe(vp.width);
  expect(Math.round(box.height)).toBe(vp.height);
  await expect(page.locator('#bnav')).toBeVisible();
});

test.describe('exchange rates', () => {
  test('live rates are used and dated', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => window.__finlo.go('forex'));
    await expect(page.locator('#fx-rate-note')).toHaveText('1 GHS = 0.08 USD · Updated 9h ago');
    await expect(page.locator('#fx-result')).toHaveText('$80.00');
    await expect(page.locator('#fx-badge')).toBeHidden();
  });

  test.describe('when they cannot be fetched', () => {
    test.use({ rates: 'fail' });
    test('the sample rates are labelled as samples', async ({ page }) => {
      await openApp(page);
      await page.evaluate(() => window.__finlo.go('forex'));
      await expect(page.locator('#fx-rate-note')).toHaveText('1 GHS = 0.0835 USD · Sample rate. Live rates load when you are online.');
      await expect(page.locator('#fx-result')).toHaveText('$83.50');
    });
  });
});
