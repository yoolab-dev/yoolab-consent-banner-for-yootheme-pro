// Playwright steps for browser.sh, which replaces __DATA__. Meets the banner as a visitor: every answer, every way out, every fault.
// The parts run at the same time, each as a visitor of its own (a new context). What must happen is waited for; that nothing else
// happens is seen in the page, over a time in which every frame is looked at.
async first => {
  const { urls } = __DATA__;
  const done = [];
  const failed = [];
  const errors = [];
  const twice = [];
  const LONG = 15000; // for what must happen: the sites are tested side by side, and a busy machine can take seconds
  // WebKit says this on every YOOtheme page when the window changes its size, also without a script of ours.
  const notOurs = 'ResizeObserver loop completed with undelivered notifications.';
  const check = (name, ok, detail = '') => (ok ? done : failed).push(ok ? name : `FAIL ${name}: ${JSON.stringify(detail)}`);
  const browser = first.context().browser();

  // A banner counts only when the visitor can see it. Every frame of every page is watched for both at once.
  const watch = () => {
    if (!location.protocol.startsWith('http')) return; // about:blank
    const visible = element => {
      const box = element?.getBoundingClientRect();
      return Boolean(box?.width && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth);
    };
    const lab = { twice: 0, opened: 0, since: 0, frames: 0, last: '' };
    lab.ours = () => visible(document.querySelector('dialog[data-popups-dialog="popups-cookies"][open] [data-consent-button="reject"]'));
    lab.native = () => visible(document.querySelector('.tm-consent [data-consent-button="reject"]'));
    lab.state = () => ({
      ours: lab.ours(), offer: document.querySelector('dialog[data-popups-dialog="popups-offer"]')?.open === true, native: lab.native(), twice: lab.twice, opened: lab.opened, copies: document.querySelectorAll('.tm-consent').length,
      settings: Boolean(document.querySelector('.uk-modal.uk-open form')), ran: (window.labRan ?? []).join(), saved: document.cookie.includes('yootheme_consent'),
    });
    const look = now => {
      lab.twice += lab.ours() && lab.native() ? 1 : 0;
      const state = JSON.stringify(lab.state());
      if (state !== lab.last || document.readyState !== 'complete') Object.assign(lab, { last: state, since: now, frames: 0 });
      else lab.frames++;
      lab.quiet = now - lab.since >= 400 && lab.frames >= 12; // nothing changed for that long, and it was looked at
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    document.addEventListener('popups:open', event => { lab.opened += event.detail.key === 'popups-cookies' ? 1 : 0; });
    window.lab = lab;
  };

  async function visitor() {
    const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    const page = await context.newPage();
    page.on('pageerror', error => error.message === notOurs || errors.push(`${page.url()} ${error.message}`));
    await page.addInitScript(watch);
    // The state after what the visitor did: first what must come, then until nothing changes any more.
    const settle = async (want = {}) => {
      await page.waitForFunction(want => window.lab && Object.entries(want).every(([name, value]) => lab.state()[name] === value), want, { timeout: LONG, polling: 20 }).catch(() => {}); // the check that follows says what is missing
      await page.evaluate(() => { Object.assign(lab, { quiet: false, last: '' }); });
      await page.waitForFunction(() => lab.quiet, null, { timeout: LONG, polling: 20 }).catch(() => failed.push(`FAIL ${page.url()}: the page does not come to rest`));
      const s = await page.evaluate(() => lab.state());
      if (s.twice || s.copies > 1) twice.push(`${page.url()} ${s.twice} frames, ${s.copies} of YOOtheme's`);
      return s;
    };
    // The page's own time: our script gives a popup three seconds to come in, and this ends after that.
    const wait = ms => page.evaluate(ms => new Promise(resolve => setTimeout(resolve, ms)), ms);
    const visit = async (slug, want) => {
      if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      await context.clearCookies();
      await page.goto(urls[slug]);
      return settle(want);
    };
    const reload = async want => { await page.reload(); return settle(want); };
    const press = async (name, want) => { await page.click(`dialog[open] [data-consent-button="${name}"]`, { timeout: LONG }); return settle(want); };
    // The visitor's page with something changed on its way from the server.
    const rewrite = change => page.route(url => [urls['cb-window'], urls['cb-bar'], urls['cb-own']].includes(url.href), async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: change(await response.text()) });
    });
    const unroute = () => page.unrouteAll({ behavior: 'wait' });
    const large = () => page.setViewportSize({ width: 1500, height: 1000 });
    const small = () => page.setViewportSize({ width: 800, height: 900 });
    const tryTo = locator => locator.click({ timeout: LONG }).catch(() => {}); // a banner that is not there: the check that follows says so
    return { context, page, settle, wait, visit, reload, press, rewrite, unroute, large, small, tryTo };
  }
  // Ours is there but nobody can see it, or it goes away without an answer: YOOtheme's banner takes over, one at any time.
  const only = (name, which, s) => check(`${name}: ${which === 'none' ? 'no banner' : `only ${which === 'ours' ? 'ours' : "YOOtheme's banner"}`}, nothing saved or run`,
    s.ours === (which === 'ours') && s.native === (which === 'native') && !s.saved && !s.ran, s);
  const [ours, native, none] = [{ ours: true, native: false }, { ours: false, native: true }, { ours: false, native: false }];

  const parts = [];
  const part = (name, steps) => parts.push([name, steps]);

  for (const slug of ['cb-bar', 'cb-corner', 'cb-window', 'cb-own']) {
    part(slug, async ({ page, settle, visit, reload, press }) => {
      let s = await visit(slug, ours);
      check(`${slug}: ours opens, not YOOtheme's; nothing runs; the offer waits`, s.ours && !s.native && !s.offer && !s.ran && !s.saved, s);
      s = await press('reject', { ours: false, saved: true, offer: true });
      check(`${slug}: reject is saved, nothing runs, the offer may open`, !s.ours && s.saved && !s.ran && s.offer, s);
      s = await reload();
      check(`${slug}: rejected: no banner and no script on the next page`, !s.ours && !s.native && !s.ran, s);
      await visit(slug, ours);
      s = await press('accept', { ours: false, saved: true });
      check(`${slug}: accept is saved and runs the scripts`, !s.ours && s.saved && s.ran.includes('statistics') && s.ran.includes('marketing'), s);
      s = await reload();
      check(`${slug}: accepted: scripts run on the next page, no banner`, !s.ours && !s.native && s.ran.includes('statistics'), s);

      await visit(slug, ours);
      s = await press('settings', { settings: true, ours: false });
      check(`${slug}: the settings window opens and the offer waits`, s.settings && !s.ours && !s.offer && !s.saved, s);
      await page.keyboard.press('Escape');
      s = await settle({ ...ours, settings: false });
      check(`${slug}: settings closed without a choice: the banner is back`, s.ours && !s.settings && !s.saved, s);
      await press('settings', { settings: true, ours: false });
      await page.locator('.uk-modal.uk-open input[name="statistics"]').first().check();
      await page.click('.uk-modal.uk-open [data-consent-button="save"]');
      s = await settle({ saved: true, ran: 'statistics' });
      check(`${slug}: one category chosen: only that script runs`, s.saved && s.ran === 'statistics' && !s.ours, s);
    });
  }

  part('keyboard', async ({ page, settle, visit, reload }) => {
    await visit('cb-window', ours);
    await page.keyboard.press('Escape');
    let s = await settle(none);
    check('Escape is no answer: nothing saved, nothing runs, the offer waits', !s.ours && !s.saved && !s.ran && !s.offer, s);
    s = await reload(ours);
    check('after Escape the banner is back on the next page', s.ours, s);

    await visit('cb-window', ours);
    const reached = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      reached.push(await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.activeElement?.dataset?.consentButton ?? null))))));
    }
    check('keyboard: accept, reject and settings can be reached', ['accept', 'reject', 'settings'].every(name => reached.includes(name)), reached);
    await page.locator('dialog[open] [data-consent-button="reject"]').focus();
    await page.keyboard.press('Enter');
    s = await settle({ saved: true, ours: false });
    check('keyboard: Enter answers', s.saved && !s.ours && !s.ran, s);
  });

  part("YOOtheme's banner, links and clicks", async ({ page, settle, visit, press }) => {
    let s;
    for (const slug of ['cb-hidden', 'cb-outside', 'cb-none']) {
      s = await visit(slug, native);
      check(`${slug}: YOOtheme's own banner shows`, s.native && !s.ours, s);
      await page.click('.tm-consent [data-consent-button="accept"]');
      s = await settle({ saved: true, native: false });
      check(`${slug}: YOOtheme's own accept works`, s.saved && s.ran.includes('statistics'), s);
    }

    await visit('cb-bar', ours);
    await press('reject', { ours: false, saved: true, offer: true });
    await page.keyboard.press('Escape');
    await settle({ offer: false });
    await page.evaluate(() => document.querySelector('a.prefs').click());
    s = await settle({ settings: true });
    check('a link to #consent-settings opens the settings later', s.settings, s);

    await visit('cb-bar', ours);
    await page.evaluate(() => { document.querySelector('dialog[open] [data-consent-button="reject"]').innerHTML = '<span id="inner">No</span>'; });
    await page.click('#inner');
    s = await settle({ saved: true, ours: false });
    check('a click on something inside the button counts too', s.saved && !s.ours && !s.ran, s);
  });

  for (const [slug, why] of [['cb-hide-bar', 'a class hides the bar'], ['cb-hide-window', 'a class hides the window'], ['cb-hide-buttons', 'the buttons are hidden on this screen'], ['cb-veto', 'site code stops the popup']]) {
    part(why, async ({ page, settle, wait, visit, large, small, tryTo }) => {
      only(why, 'native', await visit(slug, native));
      await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
      await settle({ settings: true });
      await page.keyboard.press('Escape');
      await settle({ settings: false, ...native });
      await wait(3500);
      let s = await settle(native);
      only(`${why}, settings closed without a choice`, 'native', s);
      check(`${why}: no loop`, s.opened <= 2, s);
      await tryTo(page.locator('.tm-consent [data-consent-button="accept"]'));
      s = await settle({ saved: true, ...none });
      check(`${why}: YOOtheme's accept is saved and runs the scripts`, s.saved && s.ran.includes('statistics') && !s.ours && !s.native, s);
      await visit(slug, native);
      await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
      await settle({ settings: true });
      await tryTo(page.locator('.uk-modal.uk-open [data-consent-button="save"]'));
      s = await settle({ saved: true, ...none });
      check(`${why}: a choice saved in the settings window ends it`, s.saved && !s.ours && !s.native && !s.ran, s);
      if (slug === 'cb-veto') return;

      await small();
      only(`${slug} on a small screen`, 'ours', await visit(slug, ours));
      await large();
      only(`${slug}, then the window gets large`, 'native', await settle(native));
      await small();
      s = await settle();
      check(`${slug}, small again: one banner, nothing saved or run`, s.ours !== s.native && !s.saved && !s.ran, s);
      await tryTo(page.locator('[data-consent-button="reject"]').filter({ visible: true }).first());
      s = await settle({ saved: true, ...none });
      check(`${slug}: the one that is left answers`, s.saved && !s.ours && !s.native && !s.ran, s);
    });
  }

  const style = css => html => html.replace('</head>', () => `<style>${css}</style></head>`);
  for (const slug of ['cb-bar', 'cb-window']) {
    part(`${slug} goes without an answer`, async ({ page, settle, visit, rewrite, unroute, tryTo }) => {
      for (const [why, css] of [['a style makes the popup transparent', '.popups-dialog { opacity: 0 !important; animation: none !important }'], ['a style moves the popup out of the window', '.popups-dialog { translate: 0 200vh }']]) {
        await rewrite(style(css));
        only(`${slug}, ${why}`, 'native', await visit(slug, native));
        await unroute();
      }
      for (const [why, code] of [
        ['site code removes the popup', () => document.querySelector('dialog[data-popups-dialog="popups-cookies"]').remove()],
        ['site code removes the popup and its template', () => document.querySelectorAll('[data-popups-dialog="popups-cookies"], template[data-popups="popups-cookies"]').forEach(e => e.remove())],
        ['site code closes the popup', () => window.BuilderPopups.close('cookies')],
      ]) {
        await visit(slug, ours);
        await page.evaluate(code);
        only(`${slug}, ${why}`, 'native', await settle(native));
        await tryTo(page.locator('.tm-consent [data-consent-button="settings"]'));
        await settle({ settings: true });
        await page.keyboard.press('Escape');
        await settle({ settings: false });
        await page.waitForFunction(() => lab.ours() || lab.native(), null, { timeout: LONG, polling: 20 }).catch(() => {});
        const s = await settle();
        check(`${slug}, ${why}, settings closed without a choice: one banner, nothing saved or run`, s.ours !== s.native && !s.saved && !s.ran, s);
      }
    });
  }

  part('timer, swap, closed by the visitor', async ({ page, settle, wait, visit, large, small, tryTo }) => {
    await visit('cb-timer', ours);
    only('our popup closes by its own timer', 'native', await settle(native));
    await visit('cb-swap', ours);
    await tryTo(page.locator('dialog[open] a.swap'));
    const s = await settle({ offer: true, ours: false });
    check('a link in our popup opens another one: ours goes, nothing saved or run', s.offer && !s.ours && !s.saved && !s.ran, s);
    await page.keyboard.press('Escape');
    only('and when that one is closed', 'native', await settle({ ...native, offer: false }));

    // The visitor's own way out stays one: no second banner jumps up.
    for (const [name, slug, leave] of [
      ['Escape', 'cb-window', () => page.keyboard.press('Escape')],
      ['the close button', 'cb-own', () => page.click('dialog[open] .popups-dialog__close')],
    ]) {
      await visit(slug, ours);
      await leave();
      await settle(none);
      await wait(3500);
      await small();
      only(`closed with ${name}`, 'none', await settle(none));
      await large();
    }
  });

  part('a busy browser', async ({ page, wait, settle, visit }) => {
    // It draws nothing for five seconds: the opening animation stays at its start, transparent. Set back again and again here.
    await page.addInitScript(() => {
      document.addEventListener('popups:open', event => {
        if (event.detail.key !== 'popups-cookies') return;
        const hold = setInterval(() => document.querySelector('dialog[data-popups-dialog="popups-cookies"]').getAnimations().forEach(animation => { animation.currentTime = 0; }), 10);
        setTimeout(() => { clearInterval(hold); window.labDraws = true; }, 5000);
      });
    });
    await visit('cb-bar');
    await page.waitForFunction(() => window.labDraws, null, { timeout: LONG }).catch(() => {});
    await wait(3500);
    only('a browser that draws nothing for five seconds', 'ours', await settle(ours));
  });

  part('background tab, settings by a link, another popup first', async ({ page, settle, wait, visit, rewrite, unroute, tryTo }) => {
    // A tab opened in the background: the browser does not play the opening animation there, so the popup stays transparent.
    await rewrite(html => html.replace('</head>', '<style id="lab-still">.popups-dialog[open] { animation-play-state: paused !important }</style></head>')
      .replace('<head>', () => "<head><script>Object.defineProperty(document, 'hidden', { configurable: true, get: () => !window.labLooks })</script>"));
    await visit('cb-bar');
    await wait(3500);
    check('in a background tab our banner waits for the visitor', await page.evaluate(() => document.querySelector('dialog[data-popups-dialog="popups-cookies"]')?.open === true && !lab.native()));
    await page.evaluate(() => {
      window.labLooks = true;
      document.getElementById('lab-still').remove();
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(3500);
    only('in a background tab, once the visitor looks', 'ours', await settle(ours));
    await unroute();

    // YOOtheme's settings window opened by a link of the page while the bar is up.
    await visit('cb-bar', ours);
    await page.evaluate(() => document.querySelector('a.prefs').click());
    await settle({ settings: true });
    await page.keyboard.press('Escape');
    only('settings opened by a link and closed without a choice', 'ours', await settle({ ...ours, settings: false }));
    await page.evaluate(() => document.querySelector('a.prefs').click());
    await settle({ settings: true });
    await tryTo(page.locator('.uk-modal.uk-open [data-consent-button="save"]'));
    let s = await settle({ saved: true, ...none });
    check('settings opened by a link and saved: the question is answered, the bar goes', s.saved && !s.ours && !s.native && !s.ran, s);

    // Another popup is up first (a link to it from a newsletter): ours waits its turn.
    await visit('cb-window', ours);
    await page.goto('about:blank');
    await page.goto(`${urls['cb-window']}#popups-offer`);
    s = await settle({ offer: true });
    check('another popup is open: ours waits', s.offer && !s.ours && !s.saved && !s.ran, s);
    await page.keyboard.press('Escape');
    only('then it is our turn', 'ours', await settle(ours));
  });

  // Keyboard focus never lies fully behind an open bar or card (WCAG 2.2, 2.4.11), and the page does not move for it.
  const walk = async (page, key) => {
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
  const room = page => page.evaluate(() => {
    const [root, body, dialog] = [getComputedStyle(document.documentElement), getComputedStyle(document.body), document.querySelector('dialog[open]')];
    return { root: [root.scrollPaddingTop, root.scrollPaddingBottom].join(), body: [body.paddingTop, body.paddingBottom].join(), height: dialog?.offsetHeight ?? 0, top: root.scrollPaddingTop, bottom: root.scrollPaddingBottom };
  });
  const places = page => page.evaluate(() => [...document.querySelectorAll('main h1, .tm-header, .tm-header-mobile, main, footer')].map(e => Math.round(e.getBoundingClientRect().top)).join());
  for (const slug of ['cb-long', 'cb-long-top', 'cb-long-corner']) {
    part(`${slug}, room`, async ({ page, settle, visit, reload, press, large }) => {
      for (const [name, width, height] of [['desktop', 1500, 1000], ['phone', 390, 844]]) {
        await page.setViewportSize({ width, height });
        await visit(slug, ours);
        const down = await walk(page, 'Tab');
        check(`${slug}, ${name}: no link behind the banner on the way down`, down.stops > 60 && down.behind.length === 0, down);
        const up = await walk(page, 'Shift+Tab');
        check(`${slug}, ${name}: nor on the way up`, up.stops > 60 && up.behind.length === 0, up);
      }
      await large(); // the bar gets lower: the room follows
      await settle(ours);
      let r = await room(page);
      const side = slug === 'cb-long-top' ? 'top' : 'bottom';
      check(`${slug}: the room follows the height`, Math.abs(parseFloat(r[side].replace(/^max\(.*, /, '')) - r.height) <= 21, r);
      await page.evaluate(() => scrollTo(0, 0));
      await press('reject', { ours: false, saved: true });
      r = await room(page);
      await reload();
      const never = await room(page);
      check(`${slug}: answered: the page is as if there had been no banner`, r.root === never.root && r.body === never.body && r.height === 0, { r, never });
    });
  }
  part('the banner moves nothing', async ({ page, settle, visit, press }) => {
    for (const slug of ['cb-long', 'cb-long-top', 'cb-long-corner', 'cb-bar']) { // the last one is short: its footer is in view
      await visit(slug, ours);
      const before = await places(page);
      const shift = await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('layout-shift') ? new Promise(resolve => {
        new PerformanceObserver(list => resolve(list.getEntries().reduce((sum, entry) => sum + entry.value, 0))).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve(0), 500);
      }) : 0);
      await press('reject', { ours: false, saved: true });
      await page.keyboard.press('Escape');
      await settle({ offer: false });
      const after = await places(page);
      check(`${slug}: the banner moves nothing the visitor sees`, before === after && shift < 0.001, { before, after, shift });
    }
  });

  part('policy page and faults', async ({ context, page, settle, visit, rewrite, unroute }) => {
    // The page a visitor goes to from the banner: the address of the policy is this page.
    await rewrite(html => html.replaceAll('/lab-privacy', '#'));
    let s = await visit('cb-window', native);
    check('on the policy page a window steps aside for YOOtheme\'s banner', s.native && !s.ours, s);
    s = await visit('cb-bar', ours);
    check('on the policy page a bar stays', s.ours && !s.native, s);
    await unroute();

    await page.route(/consentbanner\/assets\/banner\.js/, route => route.abort());
    s = await visit('cb-bar', native);
    check('our script does not load: YOOtheme\'s banner', s.native && !s.ours, s);
    await unroute();
    await page.route(/popups[^/]*\/(?!.*consentbanner).*\.js/, route => route.abort());
    s = await visit('cb-bar', native);
    check('Builder Popups\' script does not load: YOOtheme\'s banner', s.native && !s.ours, s);
    await page.click('.tm-consent [data-consent-button="reject"]');
    s = await settle({ saved: true, native: false });
    check('and it answers', s.saved && !s.native && !s.ran, s);
    await page.addInitScript(() => { // the Consent Manager's layout "section at the top"
      if (!sessionStorage.getItem('lab-top')) return;
      document.addEventListener('readystatechange', () => { window.yootheme.consent.banner_layout = 'section-top'; }, { once: true });
    });
    await context.clearCookies();
    await page.evaluate(() => sessionStorage.setItem('lab-top', '1'));
    await page.reload();
    await settle(native);
    check('given back at the top when YOOtheme places it there', await page.evaluate(() => document.body.firstElementChild.matches('.tm-consent') || document.body.firstElementChild.querySelector('.tm-consent') !== null));
  });

  const ourScript = /<script[^>]*consentbanner\/assets\/banner\.js[^>]*><\/script>/;
  for (const [name, change] of [
    ['deferred', html => html.replace(ourScript, tag => tag.replace('<script', '<script defer'))],
    ['last in the page', html => { const [tag] = html.match(ourScript) ?? ['']; return html.replace(tag, '').replace(/<\/body>/, () => `${tag}</body>`); }],
    ['loaded a second late', html => html.replace(ourScript, tag => `<script>addEventListener('load', () => setTimeout(() => { const s = document.createElement('script'); s.src = ${JSON.stringify(tag.match(/src="([^"]+)"/)[1]).replace(/</g, '\\u003C')}; document.body.append(s); }, 1000))</script>`)],
  ]) {
    part(`our script ${name}`, async ({ page, settle, wait, visit, press, rewrite }) => {
      const late = async slug => {
        await visit(slug);
        if (name === 'loaded a second late') await wait(1500);
        return settle(ours);
      };
      await rewrite(change);
      let s = await late('cb-bar');
      check(`our script ${name} by an optimizer: one banner, ours`, s.ours && !s.native && !s.ran, s);
      s = await press('accept', { saved: true, ...none });
      check(`our script ${name}: accept works`, s.saved && s.ran.includes('statistics') && !s.ours && !s.native, s);
      s = await late('cb-own'); // opens by itself, maybe before our script is there
      check(`our script ${name}, a popup with a trigger of its own: one banner, ours`, s.ours && !s.native && !s.ran, s);
    });
  }

  // Six at a time: more only wait for each other, on the server and in the browser.
  const queue = [...parts];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let next; (next = queue.shift());) {
      const [name, steps] = next;
      const own = await visitor();
      await steps(own).catch(error => failed.push(`FAIL ${name}, cut off: ${error.message.slice(0, 600)}`));
      await own.context.close();
    }
  }));
  check('never two banners at once', twice.length === 0, twice);
  check('no JavaScript errors', errors.length === 0, errors);
  if (failed.length) throw new Error(failed.join('\n'));
  await first.goto(urls['cb-bar']); // for the screenshot
  return done;
}
