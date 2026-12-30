// Playwright steps for browser.sh, which replaces __DATA__. Meets the banner as a visitor: every answer, every way out, every fault.
async page => {
  const { urls } = __DATA__;
  const done = [];
  const failed = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (name, ok, detail = '') => (ok ? done : failed).push(ok ? name : `FAIL ${name}: ${JSON.stringify(detail)}`);
  const settle = (ms = 700) => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => {
    const open = key => document.querySelector(`dialog[data-popups-dialog="popups-${key}"]`)?.open === true;
    return {
      ours: open('cookies'), offer: open('offer'), native: Boolean(document.querySelector('.tm-consent')?.getClientRects().length),
      settings: Boolean(document.querySelector('.uk-modal.uk-open form')), ran: (window.labRan ?? []).join(), saved: document.cookie.includes('yootheme_consent'),
    };
  });
  const visit = async slug => {
    await page.context().clearCookies();
    await page.goto(urls[slug]);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.context().clearCookies();
    await page.goto(urls[slug]);
    await settle();
    return state();
  };
  const reload = async () => { await page.reload(); await settle(); return state(); };
  const press = async name => { await page.click(`dialog[open] [data-consent-button="${name}"]`); await settle(); return state(); };
  let s;

  for (const slug of ['cb-bar', 'cb-corner', 'cb-window', 'cb-own']) {
    s = await visit(slug);
    check(`${slug}: ours opens, not YOOtheme's; nothing runs; the offer waits`, s.ours && !s.native && !s.offer && !s.ran && !s.saved, s);
    s = await press('reject');
    check(`${slug}: reject is saved, nothing runs, the offer may open`, !s.ours && s.saved && !s.ran && s.offer, s);
    s = await reload();
    check(`${slug}: rejected: no banner and no script on the next page`, !s.ours && !s.native && !s.ran, s);
    await visit(slug);
    s = await press('accept');
    check(`${slug}: accept is saved and runs the scripts`, !s.ours && s.saved && s.ran.includes('statistics') && s.ran.includes('marketing'), s);
    s = await reload();
    check(`${slug}: accepted: scripts run on the next page, no banner`, !s.ours && !s.native && s.ran.includes('statistics'), s);

    await visit(slug);
    s = await press('settings');
    check(`${slug}: the settings window opens and the offer waits`, s.settings && !s.ours && !s.offer && !s.saved, s);
    await page.keyboard.press('Escape');
    await settle();
    s = await state();
    check(`${slug}: settings closed without a choice: the banner is back`, s.ours && !s.settings && !s.saved, s);
    await press('settings');
    await page.locator('.uk-modal.uk-open input[name="statistics"]').first().check();
    await page.click('.uk-modal.uk-open [data-consent-button="save"]');
    await settle();
    s = await state();
    check(`${slug}: one category chosen: only that script runs`, s.saved && s.ran === 'statistics' && !s.ours, s);
  }

  await visit('cb-window');
  await page.keyboard.press('Escape');
  await settle();
  s = await state();
  check('Escape is no answer: nothing saved, nothing runs, the offer waits', !s.ours && !s.saved && !s.ran && !s.offer, s);
  s = await reload();
  check('after Escape the banner is back on the next page', s.ours, s);

  await visit('cb-window');
  const reached = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    reached.push(await page.evaluate(() => document.activeElement?.dataset?.consentButton ?? null));
  }
  check('keyboard: accept, reject and settings can be reached', ['accept', 'reject', 'settings'].every(name => reached.includes(name)), reached);
  await page.locator('dialog[open] [data-consent-button="reject"]').focus();
  await page.keyboard.press('Enter');
  await settle();
  s = await state();
  check('keyboard: Enter answers', s.saved && !s.ours && !s.ran, s);

  for (const slug of ['cb-hidden', 'cb-outside', 'cb-none']) {
    s = await visit(slug);
    check(`${slug}: YOOtheme's own banner shows`, s.native && !s.ours, s);
    await page.click('.tm-consent [data-consent-button="accept"]');
    await settle();
    s = await state();
    check(`${slug}: YOOtheme's own accept works`, s.saved && s.ran.includes('statistics'), s);
  }

  await visit('cb-bar');
  await press('reject');
  await page.keyboard.press('Escape');
  await settle();
  await page.evaluate(() => document.querySelector('a.prefs').click());
  await settle();
  s = await state();
  check('a link to #consent-settings opens the settings later', s.settings, s);

  await visit('cb-bar');
  await page.evaluate(() => { document.querySelector('dialog[open] [data-consent-button="reject"]').innerHTML = '<span id="inner">No</span>'; });
  await page.click('#inner');
  await settle();
  s = await state();
  check('a click on something inside the button counts too', s.saved && !s.ours && !s.ran, s);

  // The page a visitor goes to from the banner: the address of the policy is this page.
  const rewrite = change => page.route(url => url.href === urls['cb-window'] || url.href === urls['cb-bar'], async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: change(await response.text()) });
  });
  const unroute = () => page.unrouteAll({ behavior: 'wait' });
  await rewrite(html => html.replaceAll('/lab-privacy', '#'));
  s = await visit('cb-window');
  check('on the policy page a window steps aside for YOOtheme\'s banner', s.native && !s.ours, s);
  s = await visit('cb-bar');
  check('on the policy page a bar stays', s.ours && !s.native, s);
  await unroute();

  // Faults and optimizers.
  await page.route(/consentbanner\/assets\/banner\.js/, route => route.abort());
  s = await visit('cb-bar');
  check('our script does not load: YOOtheme\'s banner', s.native && !s.ours, s);
  await unroute();
  await page.route(/popups[^/]*\/(?!.*consentbanner).*\.js/, route => route.abort());
  s = await visit('cb-bar');
  check('Builder Popups\' script does not load: YOOtheme\'s banner', s.native && !s.ours, s);
  await page.click('.tm-consent [data-consent-button="reject"]');
  await settle();
  s = await state();
  check('and it answers', s.saved && !s.native && !s.ran, s);
  await page.addInitScript(() => { // the Consent Manager's layout "section at the top"
    if (!sessionStorage.getItem('lab-top')) return;
    document.addEventListener('readystatechange', () => { window.yootheme.consent.banner_layout = 'section-top'; }, { once: true });
  });
  await page.context().clearCookies();
  await page.evaluate(() => sessionStorage.setItem('lab-top', '1'));
  await page.reload();
  await settle();
  check('given back at the top when YOOtheme places it there', await page.evaluate(() => document.body.firstElementChild.matches('.tm-consent') || document.body.firstElementChild.querySelector('.tm-consent') !== null));
  await page.evaluate(() => sessionStorage.clear());
  await unroute();
  const ourScript = /<script[^>]*consentbanner\/assets\/banner\.js[^>]*><\/script>/;
  for (const [name, change] of [
    ['deferred', html => html.replace(ourScript, tag => tag.replace('<script', '<script defer'))],
    ['last in the page', html => { const [tag] = html.match(ourScript) ?? ['']; return html.replace(tag, '').replace(/<\/body>/, () => `${tag}</body>`); }],
    ['loaded a second late', html => html.replace(ourScript, tag => `<script>addEventListener('load', () => setTimeout(() => { const s = document.createElement('script'); s.src = ${JSON.stringify(tag.match(/src="([^"]+)"/)[1]).replace(/</g, '\\u003C')}; document.body.append(s); }, 1000))</script>`)],
  ]) {
    await rewrite(change);
    await visit('cb-bar');
    await settle(1500);
    s = await state();
    check(`our script ${name} by an optimizer: one banner, ours`, s.ours && !s.native && !s.ran, s);
    s = await press('accept');
    check(`our script ${name}: accept works`, s.saved && s.ran.includes('statistics') && !s.ours && !s.native, s);
    await unroute();
  }

  check('no JavaScript errors', errors.length === 0, errors);
  await visit('cb-bar'); // for the screenshot
  if (failed.length) throw new Error(failed.join('\n'));
  return done;
}
