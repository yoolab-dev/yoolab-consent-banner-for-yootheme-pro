// Playwright steps for browser.sh, which replaces __DATA__. Builds a banner from a starting layout, as an editor would.
async page => {
  const { login, editor, publicUrl } = __DATA__;
  const done = [];
  const errors = [];
  // Not ours: WebKit says the first on every YOOtheme page when the window changes its size. The second comes from the editor's own
  // UIkit when it measures an element of the preview while the preview loads again; this plugin has no script in the editor.
  const notOurs = error => error.message === 'ResizeObserver loop completed with undelivered notifications.'
    || (error.message.includes('defaultView') && /(themes|templates)\/yootheme\//.test(error.stack) && !/yoolab|consentbanner|popups/.test(error.stack));
  const note = error => notOurs(error) || errors.push(`${error.message} ${(error.stack ?? '').slice(0, 400)}`);
  page.on('pageerror', note);
  const check = (name, ok, detail = '') => {
    if (!ok) throw new Error(`FAIL ${name}: ${JSON.stringify(detail)}`);
    done.push(name);
  };
  // The builder lays a link over the label of each element, so Playwright's own click calls the label covered.
  // Where an element is once it stands still: the panels slide in, and a click on the way hits another one.
  const still = async locator => {
    await locator.waitFor();
    let box = null;
    for (let same = 0, tries = 0; same < 4 && tries < 200; tries++) {
      await page.waitForTimeout(50);
      const now = await locator.boundingBox().catch(() => null);
      same = now && box && ['x', 'y', 'width', 'height'].every(side => now[side] === box[side]) ? same + 1 : 0;
      box = now;
    }
    return box;
  };
  const press = async locator => {
    const box = await still(locator);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const builder = async () => {
    await page.goto(editor);
    await page.getByRole('link', { name: 'Pages', exact: true }).click();
    await page.getByRole('button', { name: 'Builder', exact: true }).click();
    await page.getByText('Html', { exact: true }).last().waitFor();
  };
  const preview = page.frameLocator('iframe').last();
  const picker = page.locator('.uk-modal.uk-open');
  const addElement = async () => {
    for (let i = 0; i < 5 && !await picker.isVisible(); i++) {
      const box = await page.getByText('Html', { exact: true }).last().boundingBox();
      await page.mouse.move(box.x, box.y);
      await page.mouse.move(box.x + 5, box.y + 5);
      await page.getByRole('link', { name: 'Add Element', exact: true }).last().click({ timeout: 5000 }).catch(() => {});
      await picker.waitFor({ timeout: 3000 }).catch(() => {});
    }
  };

  // A new site greets the first visit to the editor with a "What's New" window.
  const news = page.getByText("What's New in YOOtheme Pro");
  await page.addLocatorHandler(news, async () => {
    await page.keyboard.press('Escape');
    await news.waitFor({ state: 'hidden' });
  });

  await page.goto(login.url);
  // WordPress puts the focus into the name field 200 ms after it printed the form. In Firefox and WebKit a focus that moves
  // between the two steps of a fill sends the password into the name field. So the form must hold what was typed.
  const [name, word] = ['admin', 'yootheme-local-123'];
  let typed = false;
  for (let attempt = 0; attempt < 5 && !typed; attempt++) {
    await page.waitForTimeout(300);
    await page.locator(login.user).fill(name);
    await page.locator(login.password).fill(word);
    typed = await page.locator(login.user).inputValue() === name && await page.locator(login.password).inputValue() === word;
  }
  if (!typed) throw new Error('FAIL the login form does not hold what was typed');
  await page.locator(login.submit).click();
  await page.locator(login.submit).waitFor({ state: 'detached' });
  await page.waitForLoadState('load');

  await builder();
  await addElement();
  const icon = picker.getByRole('img', { name: 'Consent Buttons', exact: true });
  // Asked in the page: on a busy machine Playwright's WebKit sometimes calls this icon hidden for good while it is on the screen.
  await icon.waitFor({ state: 'attached' });
  const look = () => icon.evaluate(e => new Promise(resolve => {
    e.scrollIntoView({ block: 'center' });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const box = e.getBoundingClientRect();
      const spot = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      resolve({ seen: box.width > 0 && spot !== null && spot.closest('.uk-card') === e.closest('.uk-card'), colours: [e, ...e.querySelectorAll('*')].map(part => getComputedStyle(part).stroke) });
    }));
  }));
  let shown = await look();
  for (let tries = 0; tries < 50 && !shown.seen; tries++) {
    await page.waitForTimeout(100); // the window comes in
    shown = await look();
  }
  check('the element is in the picker with its icon', shown.seen && shown.colours.includes('rgb(79, 91, 240)'), shown);
  await picker.getByText('My Presets').last().click();
  await picker.getByText('Cookie banner: window').last().waitFor();
  const names = (await picker.locator('tr, li').filter({ hasText: 'Cookie banner: ' }).allTextContents()).map(t => t.trim());
  check('three starting layouts', names.length === 3, names);
  await still(picker.getByText('Cookie banner: window').last());
  await picker.getByText('Cookie banner: window').last().click();
  await picker.waitFor({ state: 'hidden' });
  await preview.locator('[data-consent-button="accept"]').first().waitFor();
  check('the preview shows it', await preview.locator('[data-consent-button]').count() === 3);
  check('no hint: it is in a popup and the Consent Manager is on', await preview.getByText(/works only inside|is off/).count() === 0);

  check('nothing is stored before saving', !(await (await page.request.get(publicUrl)).text()).includes('el-accept'));

  // Into the popup, to our element.
  const inPanel = text => page.getByText(text, { exact: true }).filter({ visible: true }).last();
  await press(inPanel('Cookie banner: window'));
  await press(inPanel('Consent Buttons'));
  const accept = page.locator('input[type=text]:visible, input:not([type]):visible').first();
  await still(accept);
  const labels = await page.getByRole('heading').filter({ visible: true }).allTextContents();
  check('its settings', ['Accept button', 'Reject button'].every(l => labels.some(t => t.trim().toLowerCase() === l.toLowerCase())), labels);
  await inPanel('Settings').click();
  const selects = page.locator('select:visible');
  await still(selects.first());
  const nameless = [];
  for (const name of ['Accept button style', 'Reject button style', 'Settings button style', 'Size', 'Arrangement']) {
    if (await page.getByRole('combobox', { name, exact: true }).count() !== 1) nameless.push(name);
  }
  check('a screen reader gets the name of each of its lists', nameless.length === 0, nameless);
  await inPanel('Content').click();
  await still(accept);
  await accept.fill('Yes & <b>please</b>');
  await preview.getByText('Yes & <b>please</b>', { exact: true }).waitFor();
  check('live preview of a text, escaped', true);
  const save = page.getByText(/^Save( Layout)?$/).filter({ visible: true }).first();
  await save.click();
  await save.waitFor({ state: 'hidden' });

  const visitor = await page.context().browser().newContext();
  const site = await visitor.newPage();
  site.on('pageerror', note);
  await site.goto(publicUrl);
  const banner = site.locator('dialog[open][aria-label="Cookie banner: window"]');
  await banner.waitFor();
  check('visitors get the saved banner', await banner.locator('[data-consent-button="accept"]').textContent() === 'Yes & <b>please</b>' && await site.locator('.tm-consent').count() === 0);
  await banner.locator('[data-consent-button="reject"]').click();
  await banner.waitFor({ state: 'hidden' });
  check('and it answers', (await visitor.cookies()).some(cookie => cookie.name.includes('yootheme_consent')));
  await visitor.close();

  await builder();
  await preview.getByText('Yes & <b>please</b>', { exact: true }).waitFor();
  check('it is there after a reload of the editor', true);
  check('no JavaScript errors', errors.length === 0, errors);
  return done;
}
