// Can a visitor without a mouse reach, understand and answer the banner? On three pages (seed/layouts.php): a bar, a card in the
// corner and a window. run.sh runs this twice: with the plugin off (mode "without": YOOtheme's own banner shows; the page around it
// is the measure, and what is wrong with that page or that banner is only told), then with it on (mode "with"). With it the page
// must be for the Tab key and for axe-core what it was, and the banner is met with the keyboard alone: its name, where the first
// Tab leads, the order and the visible focus of its buttons, Enter and Space as answers, the settings window and the way back,
// Escape, where the focus is afterwards. Also on a phone and in a window of 320 x 256 (1280 x 1024 at 400 %, WCAG 2.2, 1.4.10).
// browser.sh fills __DATA__; axe-core is node_modules/axe-core/axe.min.js (npm ci).
async first => {
  const { urls, mode, wanted, before } = __DATA__;
  const layouts = { bar: 'Cookie banner: bar', corner: 'Cookie banner: corner', window: 'Cookie banner: window' }; // the dialog's name
  const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 800 }, 'zoom 400 %': { width: 320, height: 256 } };
  const done = [], failed = [], notes = [], seen = {};
  const check = (name, ok, detail = '') => (ok ? done : failed).push(ok ? name : `FAIL ${name}: ${JSON.stringify(detail).slice(0, 1500)}`);
  const browser = first.context().browser();
  // A runner that quietly falls back to Chrome would record a test that never ran.
  const agent = await first.evaluate(() => navigator.userAgent);
  const engine = /Firefox\//.test(agent) ? 'firefox' : /Chrome\//.test(agent) ? 'chrome' : 'webkit';
  check(`runs in ${wanted}`, engine === wanted, agent);
  const LONG = 15000; // for what must happen: the sites are tested side by side, and a busy machine can take seconds
  const until = (page, test, value) => page.waitForFunction(test, value, { timeout: LONG, polling: 20 }).then(() => true, () => false);

  // Nothing has changed for a while, over some frames, and nothing moves any more: then the page is what the visitor gets.
  const rest = page => page.evaluate(limit => new Promise(resolve => {
    const start = performance.now();
    let changed = start, frames = 0;
    const observer = new MutationObserver(() => { changed = performance.now(); frames = 0; });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    requestAnimationFrame(function look(now) {
      if (document.readyState !== 'complete' || document.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))) frames = 0;
      if ((frames++ < 6 || now - changed < 200) && now - start < limit) return void requestAnimationFrame(look);
      observer.disconnect();
      resolve();
    });
  }), LONG);

  async function open(slug, viewport) { // a new visitor
    const context = await browser.newContext({ viewport });
    await context.addInitScript({ path: 'node_modules/axe-core/axe.min.js' }); // not a script element: no policy of the site stops this
    await context.addInitScript(() => { window.labRan = []; });
    const page = await context.newPage();
    const errors = [];
    // WebKit says this on every YOOtheme page when the window changes its size, also without a script of ours.
    page.on('pageerror', error => error.message === 'ResizeObserver loop completed with undelivered notifications.' || errors.push(error.message));
    await page.goto(urls[slug], { waitUntil: 'load' });
    await until(page, mode => document.querySelector(mode === 'with' ? 'dialog[open] [data-consent-button]' : '.tm-consent [data-consent-button]'), mode);
    await rest(page);
    return { context, page, errors };
  }

  // The element that has the focus: what it is, where, how the focus shows on it, and whether anything lies over it.
  const focused = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
    const element = document.activeElement;
    if (!element || element === document.body || element === document.documentElement) return resolve(null);
    const stops = window.labStops ??= [];
    const n = stops.includes(element) ? stops.indexOf(element) : stops.push(element) - 1;
    const style = getComputedStyle(element), box = element.getBoundingClientRect();
    const spot = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    resolve({
      n, tag: element.localName, button: element.dataset.consentButton ?? '', href: element.getAttribute('href') ?? '',
      name: (element.getAttribute('aria-label') || element.textContent || element.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      where: element.closest('dialog') ? 'banner' : element.closest('.tm-consent') ? 'native' : element.closest('.uk-modal') ? 'settings' : 'page',
      ring: [style.outlineStyle, style.outlineWidth, style.outlineColor, style.outlineOffset, style.boxShadow].join(' '),
      shown: box.width > 0 && box.height > 0 && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      free: element.contains(spot),
    });
  }))));
  const what = s => s && `${s.where}: ${s.tag} "${s.name}"${s.button && ` [${s.button}]`}${s.href && ` ${s.href}`}`;
  const tab = async (page, key = 'Tab') => { await page.keyboard.press(key); return focused(page); };

  // Tab until the first element comes again. Between the last and the first the focus may be on the browser's own controls: no element.
  async function round(page) {
    const stops = [];
    for (let i = 0, none = 0; i < 80 && none < 3; i++) {
      const stop = await tab(page);
      if (!stop) { none++; continue; }
      if (stop.n === stops[0]?.n) return { stops, end: '' };
      if (stops.some(s => s.n === stop.n)) return { stops, end: `after ${what(stops.at(-1))} the focus is on ${what(stop)} again` };
      stops.push(stop);
    }
    return { stops, end: stops.length < 78 ? '' : 'no end' };
  }

  // axe-core, every rule. A finding is named by its rule and by the place of its element on the page.
  const audit = page => page.evaluate(async () => {
    const place = element => {
      const steps = [];
      for (let node = element; node.parentElement && node !== document.body; node = node.parentElement) {
        steps.unshift(`${node.localName}:${[...node.parentElement.children].filter(c => c.localName === node.localName).indexOf(node) + 1}`);
      }
      return steps.join(' ');
    };
    const found = await window.axe.run(document, { resultTypes: ['violations'], elementRef: true });
    return {
      rules: found.passes.length + found.violations.length,
      violations: found.violations.flatMap(v => v.nodes.map(node => ({
        rule: v.id, impact: v.impact, at: node.element ? place(node.element) : node.target.join(' '), html: node.html.replace(/\s+/g, ' ').slice(0, 120),
        native: Boolean(node.element?.closest('.tm-consent')),
      }))),
    };
  });
  const state = page => page.evaluate(() => ({
    banner: Boolean(document.querySelector('dialog[open] [data-consent-button]')), modal: Boolean(document.querySelector('dialog:modal')), native: Boolean(document.querySelector('.tm-consent')),
    settings: Boolean(document.querySelector('.uk-modal.uk-open form')), ran: (window.labRan ?? []).join(), saved: document.cookie.includes('yootheme_consent'),
  }));
  const comes = async (page, want) => {
    await until(page, want => {
      const now = { banner: Boolean(document.querySelector('dialog[open] [data-consent-button]')), settings: Boolean(document.querySelector('.uk-modal.uk-open form')), saved: document.cookie.includes('yootheme_consent') };
      return Object.entries(want).every(([name, value]) => now[name] === value);
    }, want);
    await rest(page);
    return state(page);
  };
  // To a button of the banner with the Tab key only.
  const reach = async (page, name) => {
    for (let i = 0; i < 40; i++) {
      const stop = await focused(page);
      if (stop?.where !== 'page' && stop?.button === name) return true;
      await page.keyboard.press('Tab');
    }
    return false;
  };
  // Where the page goes on for the keyboard: the browser's own controls may come first.
  const goesOn = async page => {
    for (let i = 0; i < 3; i++) if ((await tab(page))?.where === 'page') return true;
    return false;
  };

  async function meet(layout, size) {
    const slug = `cb-a11y-${layout}`, id = `${layout} ${size}`, name = `${mode} the plugin, ${layout}, ${size}`;
    const { context, page, errors } = await open(slug, sizes[size]);
    let s = await state(page);

    if (mode === 'without') {
      const { stops, end } = await round(page);
      const found = await audit(page);
      check(`${name}: YOOtheme's banner, nothing of the plugin`, s.native && !s.banner, s);
      check(`${name}: axe looked at the page, and Tab goes round`, found.rules > 0 && stops.length > 0 && !end, end);
      for (const rule of new Set(found.violations.map(v => `${v.rule} (${v.impact})${v.native ? ", YOOtheme's banner" : ''}`))) notes.push(`${name}: axe, ${rule}`);
      if (layout === 'bar') for (const stop of stops.filter(stop => stop.where === 'page' && !stop.free)) notes.push(`${name}: YOOtheme's banner lies over ${what(stop)}`);
      if (layout === 'bar') notes.push(`${name}: YOOtheme's banner is reached after ${stops.findIndex(stop => stop.where === 'native')} other elements`);
      // Where the keyboard is after an answer there: Playwright's WebKit has no controls of its own, and once the element with the
      // focus is gone, Tab does not come back to the page. Not the plugin's doing, so it is the measure too.
      await reach(page, 'reject');
      await page.keyboard.press('Enter');
      await comes(page, { saved: true });
      const on = await goesOn(page);
      if (!on) notes.push(`${name}: after an answer to YOOtheme's banner Tab does not lead back into the page`);
      seen[id] = { goesOn: on, stops: stops.filter(stop => stop.where === 'page').map(({ tag, name, href, ring }) => ({ tag, name, href, ring })), violations: found.violations.filter(v => !v.native).map(({ rule, at }) => ({ rule, at })) };
      await context.close();
      return;
    }
    const was = before?.[id];
    if (!was) return check(`${name}: the run without the plugin left its measure`, false);
    const modal = layout === 'window';

    // What it is.
    const dialog = page.getByRole('dialog', { name: layouts[layout], exact: true });
    check(`${name}: a dialog with a name, ${modal ? 'over the page' : 'beside the page'}`, s.banner && !s.native && s.modal === modal && await dialog.count() === 1, { ...s, label: await page.locator('dialog[open]').getAttribute('aria-label').catch(() => null) });
    const named = await Promise.all([['button', 'Accept'], ['button', 'Reject'], ['button', 'Manage settings'], ['link', 'Privacy policy']].map(async ([role, text]) => [text, await dialog.getByRole(role, { name: text, exact: true }).count()]));
    check(`${name}: two answers, the settings and the policy, each by its role and name`, named.every(([, count]) => count === 1), named);

    // The way in. A window has the focus at once, on its first button. Beside the page the focus stays where it is, and the next
    // Tab leads to the first button; WebKit begins at the top of the page instead, whatever a script did with the focus.
    const start = await focused(page);
    const way = modal ? start : await tab(page);
    check(`${name}: ${modal ? 'the focus is on Accept' : engine === 'webkit' ? 'the focus was left alone, the first Tab leads into the page' : 'the focus was left alone, the first Tab leads to Accept'}`,
      (modal || start === null) && (engine === 'webkit' && !modal ? way?.where === 'page' : way?.button === 'accept'), { start: what(start), way: what(way) });
    await page.reload();
    await until(page, () => document.querySelector('dialog[open] [data-consent-button]'));
    await rest(page);
    const { stops, end } = await round(page);
    const [inside, outside] = [stops.filter(stop => stop.where === 'banner'), stops.filter(stop => stop.where === 'page')];
    const order = inside.map(stop => stop.button || stop.href);
    // A round that begins behind Accept ends with it: the order is a circle.
    const circle = order.slice(order.indexOf('accept')).concat(order.slice(0, Math.max(0, order.indexOf('accept'))));
    check(`${name}: Tab goes through accept, reject, settings and policy, in this order, and nothing holds it`, !end && circle.join() === 'accept,reject,settings,/lab-privacy', { end, stops: stops.map(what) });
    check(`${name}: the focus shows on each of them, and nothing lies over it`, inside.length > 0 && inside.every(stop => stop.shown && stop.free), inside.filter(stop => !stop.shown || !stop.free));
    const top = Math.max(0, outside.findIndex(stop => stop.name === was.stops[0]?.name && stop.href === was.stops[0]?.href));
    const around = outside.slice(top).concat(outside.slice(0, top));
    if (modal) check(`${name}: nothing behind it takes the focus`, outside.length === 0, outside.map(what));
    else {
      check(`${name}: Tab reaches the page's own elements, in the same order as without the plugin`, around.map(stop => stop.name + stop.href).join('|') === was.stops.map(stop => stop.name + stop.href).join('|'), { with: around.map(what), without: was.stops.map(stop => stop.name) });
      // At 400 % the bar or card takes most of the window, and what stands at the very top of the page cannot be scrolled out from
      // under it, as with YOOtheme's own banner. It is told; the banner itself must be free (above), and Escape or an answer ends it.
      const tight = size === 'zoom 400 %';
      for (const stop of tight ? around.filter(stop => !stop.free) : []) notes.push(`${name}: the banner lies over ${what(stop)}`);
      check(`${name}: the focus shows on them as without the plugin${tight ? '' : ', and nothing lies over it'}`, around.every((stop, n) => stop.ring === was.stops[n]?.ring && (tight || stop.free)), around.filter((stop, n) => stop.ring !== was.stops[n]?.ring || !stop.free).map(stop => [what(stop), stop.ring, stop.free]));
    }
    const found = await audit(page);
    const added = found.violations.filter(v => !was.violations.some(w => w.rule === v.rule && w.at === v.at));
    check(`${name}: nothing more for axe than without the plugin`, found.rules > 0 && added.length === 0, added);

    // The settings window and the way back.
    check(`${name}: Tab reaches "Manage settings"`, await reach(page, 'settings'));
    await page.keyboard.press('Enter');
    s = await comes(page, { settings: true, banner: false });
    check(`${name}: Enter opens the settings, nothing is saved`, s.settings && !s.banner && !s.saved, s);
    const within = await round(page);
    check(`${name}: Tab reaches the choices and stays in the settings window`, within.stops.length > 1 && within.stops.every(stop => stop.where === 'settings') && ['input', 'button'].every(tag => within.stops.some(stop => stop.tag === tag)), within.stops.map(what));
    await page.keyboard.press('Escape');
    s = await comes(page, { settings: false, banner: true });
    check(`${name}: Escape leads back to the banner, nothing is saved`, s.banner && !s.settings && !s.saved && !s.ran, s);
    const again = await focused(page);
    const next = again?.where === 'banner' ? again : await tab(page);
    if (engine !== 'webkit' || modal) check(`${name}: and to its buttons, with the focus or the next Tab`, next?.where === 'banner', { again: what(again), next: what(next) });

    // Answers.
    check(`${name}: Tab reaches "Reject"`, await reach(page, 'reject'));
    await page.keyboard.press('Enter');
    s = await comes(page, { saved: true, banner: false });
    check(`${name}: Enter on it is the answer: saved, no script runs, no banner`, s.saved && !s.banner && !s.native && !s.ran, s);
    const on = await goesOn(page);
    if (!on && !was.goesOn) notes.push(`${name}: after an answer Tab does not lead back into the page, as with YOOtheme's own banner`);
    check(`${name}: after it the Tab key goes on in the page${was.goesOn ? '' : ', or not, as with YOOtheme\'s own banner'}`, on || !was.goesOn, what(await focused(page)));
    check(`${name}: no script error`, errors.length === 0, errors);
    await context.close();

    const other = await open(slug, sizes[size]);
    const accepts = await reach(other.page, 'accept');
    await other.page.keyboard.press('Space');
    s = await comes(other.page, { saved: true, banner: false });
    check(`${name}: Tab reaches "Accept", the space bar presses it: saved, the scripts run`, accepts && s.saved && !s.banner && s.ran.includes('statistics'), { accepts, ...s });
    await other.context.close();

    const third = await open(slug, sizes[size]);
    await reach(third.page, 'settings');
    await third.page.keyboard.press('Enter');
    await comes(third.page, { settings: true, banner: false });
    // The box for statistics, then the button that saves.
    let ticked = false;
    for (let i = 0; i < 20 && !ticked; i++) {
      await third.page.keyboard.press('Tab');
      if (ticked = await third.page.evaluate(() => document.activeElement?.matches('input[name="statistics"]') === true)) await third.page.keyboard.press('Space');
    }
    const saves = await reach(third.page, 'save');
    await third.page.keyboard.press('Enter');
    s = await comes(third.page, { saved: true, settings: false });
    check(`${name}: one category chosen in the settings with the keyboard alone: only that script runs, no banner`, ticked && saves && s.saved && s.ran === 'statistics' && !s.banner && !s.native, { ticked, saves, ...s });
    await third.context.close();

    // Escape is the way out without an answer: the question comes back on the next page.
    const fourth = await open(slug, sizes[size]);
    await reach(fourth.page, 'accept');
    await fourth.page.keyboard.press('Escape');
    s = await comes(fourth.page, { banner: false });
    check(`${name}: Escape inside closes it without an answer, and no other banner jumps up`, !s.banner && !s.native && !s.saved && !s.ran, s);
    check(`${name}: after Escape too the Tab key goes on in the page${was.goesOn ? '' : ', or not, as with an answer'}`, await goesOn(fourth.page) || !was.goesOn, what(await focused(fourth.page)));
    await fourth.context.close();
  }

  const queue = Object.keys(layouts).flatMap(layout => Object.keys(sizes).map(size => [layout, size]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; (next = queue.shift());) await meet(...next).catch(error => failed.push(`FAIL ${mode} the plugin, ${next.join(', ')}, cut off: ${error.message.slice(0, 600)}`));
  }));
  return { done, failed, notes, seen };
}
