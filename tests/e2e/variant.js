// Playwright steps for variants.sh, which replaces __DATA__: {url, expect, texts, lang, elsewhere}. One page, one state, one answer.
async page => {
  const { url, expect, texts = [], lang, elsewhere } = __DATA__;
  const done = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (name, ok, detail = '') => {
    if (!ok) throw new Error(`FAIL ${name}: ${JSON.stringify(detail)}`);
    done.push(name);
  };
  const state = async () => {
    await page.waitForTimeout(2500); // delayed scripts included
    return page.evaluate(() => ({
      banner: Object.entries({ ours: 'dialog[open] [data-consent-button="reject"]', native: '.tm-consent [data-consent-button="reject"]' })
        .filter(([, button]) => document.querySelector(button)?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })).map(([name]) => name).join(' and ') || 'none',
      text: document.querySelector('dialog[open]')?.innerText.toLowerCase() ?? '',
      ran: (window.labRan ?? []).includes('statistics'),
      saved: document.cookie.includes('yootheme_consent'),
    }));
  };
  const wake = () => page.mouse.move(200, 200).then(() => page.mouse.wheel(0, 50)); // optimizers that wait for the visitor
  for (const visit of ['first visit', 'from the cache']) {
    await page.context().clearCookies();
    await page.goto(url);
    await wake();
    let s = await state();
    check(`${visit}: banner ${expect.banner}, scripts ${expect.ran ? 'run' : 'wait'}`, s.banner === expect.banner && s.ran === expect.ran, s);
    check(`${visit}: texts`, texts.every(text => s.text.includes(text.toLowerCase())), s.text);
    if (lang) check(`${visit}: the page is in ${lang}`, (await page.evaluate(() => document.documentElement.lang)).toLowerCase() === lang.toLowerCase());
    if (expect.banner === 'none') continue;
    for (const answer of ['reject', 'accept']) {
      await page.context().clearCookies();
      await page.goto(url);
      await wake();
      await page.click(`${expect.banner === 'ours' ? 'dialog[open]' : '.tm-consent'} [data-consent-button="${answer}"]`);
      s = await state();
      check(`${visit}: ${answer} is saved`, s.saved && s.banner === 'none', s);
      await page.goto(url);
      await wake();
      s = await state();
      check(`${visit}: after ${answer} no banner, scripts ${answer === 'accept' ? 'run' : 'wait'}`, s.banner === 'none' && s.ran === (answer === 'accept'), s);
      if (!elsewhere) continue;
      await page.goto(elsewhere);
      await wake();
      s = await state();
      check(`${visit}: ${answer} counts in the other language`, s.banner === 'none' && s.ran === (answer === 'accept'), s);
    }
  }
  check('no JavaScript errors', errors.length === 0, errors);
  return done;
}
