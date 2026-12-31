// Playwright steps for browser.sh, which replaces __DATA__. Meets the banner as a visitor: every answer, every way out, every fault.
async page => {
  const { urls } = __DATA__;
  const done = [];
  const failed = [];
  const errors = [];
  // WebKit says this on every YOOtheme page when the window changes its size, also without a script of ours.
  const notOurs = 'ResizeObserver loop completed with undelivered notifications.';
  page.on('pageerror', error => error.message === notOurs || errors.push(`${page.url()} ${error.message}`));
  const check = (name, ok, detail = '') => (ok ? done : failed).push(ok ? name : `FAIL ${name}: ${JSON.stringify(detail)}`);
  const settle = (ms = 700) => page.waitForTimeout(ms);
  // A banner counts only when the visitor can see it. Every frame of every page is watched for both at once.
  await page.addInitScript(() => {
    const visible = element => {
      const box = element?.getBoundingClientRect();
      return Boolean(box?.width && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth);
    };
    const lab = { twice: 0, opened: 0 };
    lab.ours = () => visible(document.querySelector('dialog[data-popups-dialog="popups-cookies"][open] [data-consent-button="reject"]'));
    lab.native = () => visible(document.querySelector('.tm-consent [data-consent-button="reject"]'));
    const look = () => { lab.twice += lab.ours() && lab.native() ? 1 : 0; requestAnimationFrame(look); };
    requestAnimationFrame(look);
    document.addEventListener('popups:open', event => { lab.opened += event.detail.key === 'popups-cookies' ? 1 : 0; });
    window.lab = lab;
  });
  const twice = [];
  const state = async () => {
    const s = await page.evaluate(() => ({
      ours: lab.ours(), offer: document.querySelector('dialog[data-popups-dialog="popups-offer"]')?.open === true, native: lab.native(), twice: lab.twice, opened: lab.opened, copies: document.querySelectorAll('.tm-consent').length,
      settings: Boolean(document.querySelector('.uk-modal.uk-open form')), ran: (window.labRan ?? []).join(), saved: document.cookie.includes('yootheme_consent'),
    }));
    if (s.twice || s.copies > 1) twice.push(`${page.url()} ${s.twice} frames, ${s.copies} of YOOtheme's`);
    return s;
  };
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

  // The visitor's page with something changed on its way from the server.
  const rewrite = change => page.route(url => [urls['cb-window'], urls['cb-bar'], urls['cb-own']].includes(url.href), async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: change(await response.text()) });
  });
  const unroute = () => page.unrouteAll({ behavior: 'wait' });

  // Ours is there but nobody can see it, or it goes away without an answer: YOOtheme's banner takes over, one at any time.
  const only = (name, which, s) => check(`${name}: ${which === 'none' ? 'no banner' : `only ${which === 'ours' ? 'ours' : "YOOtheme's banner"}`}, nothing saved or run`,
    s.ours === (which === 'ours') && s.native === (which === 'native') && !s.saved && !s.ran, s);
  const tryTo = locator => locator.click({ timeout: 3000 }).catch(() => {}); // a banner that is not there: the check that follows says so
  const large = () => page.setViewportSize({ width: 1500, height: 1000 });
  const small = () => page.setViewportSize({ width: 800, height: 900 });
  for (const [slug, why] of [['cb-hide-bar', 'a class hides the bar'], ['cb-hide-window', 'a class hides the window'], ['cb-hide-buttons', 'the buttons are hidden on this screen'], ['cb-veto', 'site code stops the popup']]) {
    only(why, 'native', await visit(slug));
    await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
    await settle();
    await page.keyboard.press('Escape');
    await settle(3500);
    s = await state();
    only(`${why}, settings closed without a choice`, 'native', s);
    check(`${why}: no loop`, s.opened <= 2, s);
    await tryTo(page.locator('.tm-consent [data-consent-button="accept"]'));
    await settle();
    s = await state();
    check(`${why}: YOOtheme's accept is saved and runs the scripts`, s.saved && s.ran.includes('statistics') && !s.ours && !s.native, s);
    await visit(slug);
    await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
    await settle();
    await tryTo(page.locator('.uk-modal.uk-open [data-consent-button="save"]'));
    await settle();
    s = await state();
    check(`${why}: a choice saved in the settings window ends it`, s.saved && !s.ours && !s.native && !s.ran, s);
  }
  for (const slug of ['cb-hide-bar', 'cb-hide-window', 'cb-hide-buttons']) {
    await small();
    only(`${slug} on a small screen`, 'ours', await visit(slug));
    await large();
    await settle();
    only(`${slug}, then the window gets large`, 'native', await state());
    await small();
    await settle();
    s = await state();
    check(`${slug}, small again: one banner, nothing saved or run`, s.ours !== s.native && !s.saved && !s.ran, s);
    await tryTo(page.locator('[data-consent-button="reject"]').filter({ visible: true }).first());
    await settle();
    s = await state();
    check(`${slug}: the one that is left answers`, s.saved && !s.ours && !s.native && !s.ran, s);
    await large();
  }
  const style = css => html => html.replace('</head>', () => `<style>${css}</style></head>`);
  for (const [why, css] of [['a style makes the popup transparent', '.popups-dialog { opacity: 0 !important; animation: none !important }'], ['a style moves the popup out of the window', '.popups-dialog { translate: 0 200vh }']]) {
    await rewrite(style(css));
    for (const slug of ['cb-bar', 'cb-window']) {
      await visit(slug);
      await settle(3500);
      only(`${slug}, ${why}`, 'native', await state());
    }
    await unroute();
  }
  for (const [why, code] of [
    ['site code removes the popup', () => document.querySelector('dialog[data-popups-dialog="popups-cookies"]').remove()],
    ['site code removes the popup and its template', () => document.querySelectorAll('[data-popups-dialog="popups-cookies"], template[data-popups="popups-cookies"]').forEach(e => e.remove())],
    ['site code closes the popup', () => window.BuilderPopups.close('cookies')],
  ]) {
    for (const slug of ['cb-bar', 'cb-window']) {
      await visit(slug);
      await page.evaluate(code);
      await settle();
      only(`${slug}, ${why}`, 'native', await state());
      await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
      await settle();
      await page.keyboard.press('Escape');
      await settle();
      s = await state();
      check(`${slug}, ${why}, settings closed without a choice: one banner, nothing saved or run`, s.ours !== s.native && !s.saved && !s.ran, s);
    }
  }

  await visit('cb-timer');
  await settle(2500);
  only('our popup closes by its own timer', 'native', await state());
  await visit('cb-swap');
  await tryTo(page.locator('dialog[open] a.swap'));
  await settle();
  s = await state();
  check('a link in our popup opens another one: ours goes, nothing saved or run', s.offer && !s.ours && !s.saved && !s.ran, s);
  await page.keyboard.press('Escape');
  await settle();
  only('and when that one is closed', 'native', await state());

  // The visitor's own way out stays one: no second banner jumps up.
  for (const [name, slug, leave] of [
    ['Escape', 'cb-window', () => page.keyboard.press('Escape')],
    ['the close button', 'cb-own', () => page.click('dialog[open] .popups-dialog__close')],
  ]) {
    await visit(slug);
    await leave();
    await settle(3500);
    await small();
    await settle();
    only(`closed with ${name}`, 'none', await state());
    await large();
  }

  // A tab opened in the background: the browser does not play the opening animation there, so the popup stays transparent.
  await rewrite(html => html.replace('</head>', '<style id="lab-still">.popups-dialog[open] { animation-play-state: paused !important }</style></head>')
    .replace('<head>', () => "<head><script>Object.defineProperty(document, 'hidden', { configurable: true, get: () => !window.labLooks })</script>"));
  await visit('cb-bar');
  await settle(3500);
  check('in a background tab our banner waits for the visitor', await page.evaluate(() => document.querySelector('dialog[data-popups-dialog="popups-cookies"]')?.open === true && !lab.native()));
  await page.evaluate(() => {
    window.labLooks = true;
    document.getElementById('lab-still').remove();
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await settle(3500);
  only('in a background tab, once the visitor looks', 'ours', await state());
  await unroute();

  // YOOtheme's settings window opened by a link of the page while the bar is up.
  await visit('cb-bar');
  await page.evaluate(() => document.querySelector('a.prefs').click());
  await settle();
  await page.keyboard.press('Escape');
  await settle();
  only('settings opened by a link and closed without a choice', 'ours', await state());
  await page.evaluate(() => document.querySelector('a.prefs').click());
  await settle();
  await tryTo(page.locator('.uk-modal.uk-open [data-consent-button="save"]'));
  await settle();
  s = await state();
  check('settings opened by a link and saved: the question is answered, the bar goes', s.saved && !s.ours && !s.native && !s.ran, s);

  // Another popup is up first (a link to it from a newsletter): ours waits its turn.
  await visit('cb-window');
  await page.goto('about:blank');
  await page.goto(`${urls['cb-window']}#popups-offer`);
  await settle();
  s = await state();
  check('another popup is open: ours waits', s.offer && !s.ours && !s.saved && !s.ran, s);
  await page.keyboard.press('Escape');
  await settle();
  only('then it is our turn', 'ours', await state());

  // Keyboard focus never lies fully behind an open bar or card (WCAG 2.2, 2.4.11), and the page does not move for it.
  const walk = async key => {
    const behind = [];
    let stops = 0;
    for (let i = 0; i < 75; i++) {
      await page.keyboard.press(key);
      const stop = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
        const [element, dialog] = [document.activeElement, document.querySelector('dialog[open]')];
        if (!element || element === document.body || !dialog || dialog.contains(element)) return resolve(null);
        const [a, b] = [element.getBoundingClientRect(), dialog.getBoundingClientRect()];
        const inside = a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= b.left - 1 && a.right <= b.right + 1;
        const onTop = element.contains(document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)); // YOOtheme's skip link lies above the bar
        resolve({ name: `${element.tagName} ${element.textContent.trim().slice(0, 30)}`, behind: inside && !onTop });
      }))));
      stops += stop ? 1 : 0;
      if (stop?.behind) behind.push(stop.name);
    }
    return { stops, behind };
  };
  const room = () => page.evaluate(() => {
    const [root, body, dialog] = [getComputedStyle(document.documentElement), getComputedStyle(document.body), document.querySelector('dialog[open]')];
    return { root: [root.scrollPaddingTop, root.scrollPaddingBottom].join(), body: [body.paddingTop, body.paddingBottom].join(), height: dialog?.offsetHeight ?? 0, top: root.scrollPaddingTop, bottom: root.scrollPaddingBottom };
  });
  const places = () => page.evaluate(() => [...document.querySelectorAll('main h1, .tm-header, .tm-header-mobile, main, footer')].map(e => Math.round(e.getBoundingClientRect().top)).join());
  for (const slug of ['cb-long', 'cb-long-top', 'cb-long-corner']) {
    for (const [name, width, height] of [['desktop', 1500, 1000], ['phone', 390, 844]]) {
      await page.setViewportSize({ width, height });
      await visit(slug);
      const down = await walk('Tab');
      check(`${slug}, ${name}: no link behind the banner on the way down`, down.stops > 60 && down.behind.length === 0, down);
      const up = await walk('Shift+Tab');
      check(`${slug}, ${name}: nor on the way up`, up.stops > 60 && up.behind.length === 0, up);
    }
    await large(); // the bar gets lower: the room follows
    await settle();
    let r = await room();
    const side = slug === 'cb-long-top' ? 'top' : 'bottom';
    check(`${slug}: the room follows the height`, Math.abs(parseFloat(r[side].replace(/^max\(.*, /, '')) - r.height) <= 21, r);
    await page.evaluate(() => scrollTo(0, 0));
    await press('reject');
    r = await room();
    await reload();
    const never = await room();
    check(`${slug}: answered: the page is as if there had been no banner`, r.root === never.root && r.body === never.body && r.height === 0, { r, never });
  }
  for (const slug of ['cb-long', 'cb-long-top', 'cb-long-corner', 'cb-bar']) { // the last one is short: its footer is in view
    await visit(slug);
    const before = await places();
    const shift = await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('layout-shift') ? new Promise(resolve => {
      new PerformanceObserver(list => resolve(list.getEntries().reduce((sum, entry) => sum + entry.value, 0))).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => resolve(0), 500);
    }) : 0);
    await press('reject');
    await page.keyboard.press('Escape');
    check(`${slug}: the banner moves nothing the visitor sees`, before === await places() && shift < 0.001, { before, after: await places(), shift });
  }

  // The page a visitor goes to from the banner: the address of the policy is this page.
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
    await visit('cb-own'); // opens by itself, maybe before our script is there
    await settle(1500);
    s = await state();
    check(`our script ${name}, a popup with a trigger of its own: one banner, ours`, s.ours && !s.native && !s.ran, s);
    await unroute();
  }

  check('never two banners at once', twice.length === 0, twice);
  check('no JavaScript errors', errors.length === 0, errors);
  await visit('cb-bar'); // for the screenshot
  if (failed.length) throw new Error(failed.join('\n'));
  return done;
}
