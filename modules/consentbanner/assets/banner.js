// Shows a popup of Yoolab Builder Popups as the cookie banner. YOOtheme's Consent Manager stays in charge: it stores the
// choice and releases the blocked scripts. If anything here fails, visitors get YOOtheme's own banner.
//
// The rule: until the visitor answers, or closes our popup, exactly one of the two banners can be seen.
//
// YOOtheme's side is undocumented (consent.js, 5.0.60): window.yootheme.consent, <template id="consent-banner">, the event
// yootheme:consent.change. Run tests/e2e/run.sh on every YOOtheme update.

/**
 * @typedef {{type?: string, banner_layout?: string, state?: {invalidConsent?: boolean}, element?: Element | null, hasConsent?: (name: string) => boolean}} Consent
 * @typedef {{open: (key: string) => boolean}} PopupsApi
 */

(() => {
  const site = /** @type {{yootheme?: {consent?: Consent}, BuilderPopups?: PopupsApi | Array<(api: PopupsApi) => void>, BuilderPopupsConsent?: object}} */ (
    /** @type {unknown} */ (window)
  );
  const consent = () => site.yootheme?.consent;
  /** No type: the Consent Manager is off, or another tool does its work. */
  const undecided = () => Boolean(consent()?.type) && consent()?.state?.invalidConsent === true;

  /** @param {ParentNode} root */
  const hasButtons = (root) => Boolean(root.querySelector('[data-consent-button="accept"]') && root.querySelector('[data-consent-button="reject"]'));

  /** A window covers the page, so on the privacy policy itself it would hide what the visitor wants to read. @param {DocumentFragment} content */
  const hidesPolicy = (content) => {
    const link = /** @type {HTMLAnchorElement | null} */ (content.querySelector('[data-consentbanner-policy]'));
    if (!link || !content.querySelector('.popups-dialog--modal, .popups-dialog--fullscreen')) return false;
    const to = new URL(link.getAttribute('href') ?? '', document.baseURI);
    return to.origin === location.origin && to.pathname === location.pathname && to.search === location.search;
  };

  /** @returns {string | undefined} the key of the popup that is the banner */
  const findBanner = () => {
    const templates = /** @type {NodeListOf<HTMLTemplateElement>} */ (document.querySelectorAll('template[data-popups]'));
    return [...templates].find((template) => hasButtons(template.content) && !hidesPolicy(template.content))?.dataset.popups;
  };

  /** @type {string | undefined} */
  let key;
  /** @type {HTMLTemplateElement | null} */
  let native = null;

  /** Our popup while it is open. @type {HTMLDialogElement | null} */
  let dialog = null;
  /** It had time to come in: from now on its opacity and place count too, before that they belong to the animation. */
  let arrived = false;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** Our popup was open but nobody could see it: YOOtheme's banner has the job for the rest of this page view. */
  let gaveUp = false;
  /** The visitor moves through the page with the Tab key. */
  let keyboard = false;
  /** The page's own styles while we make room for a bar. @type {Map<string, {element: HTMLElement, inline: string, value: string}>} */
  const changed = new Map();

  /** YOOtheme's banner, for when ours cannot show. Its buttons need only consent.js. */
  const giveBack = () => {
    const element = native?.content.firstElementChild?.cloneNode(true);
    if (!undecided() || !(element instanceof Element) || consent()?.element?.isConnected) return;
    console.warn(`Yoolab Consent Banner: the popup "${key}" did not open, closed by itself or cannot be seen. YOOtheme's banner shows instead.`);
    Object.assign(consent() ?? {}, { element });
    document.body[consent()?.banner_layout === 'section-top' ? 'prepend' : 'append'](element); // where consent.js puts it
  };

  /** @param {Element} element @param {boolean} [opacity] */
  const shown = (element, opacity = false) =>
    typeof element.checkVisibility === 'function' // Safari has it since 17.4
      ? element.checkVisibility({ checkVisibilityCSS: true, checkOpacity: opacity })
      : element.getClientRects().length > 0;

  /** Can the visitor see the popup and both answers? A class for some screen sizes may hide either. @param {HTMLDialogElement} popup */
  const seen = (popup) => {
    const answers = ['accept', 'reject'].every((name) => [...popup.querySelectorAll(`[data-consent-button="${name}"]`)].some((button) => shown(button)));
    if (!answers || !arrived) return answers;
    const { top, right, bottom, left } = popup.getBoundingClientRect();
    return shown(popup, true) && bottom > 0 && right > 0 && top < innerHeight && left < innerWidth;
  };

  /** @param {HTMLElement} element @param {string} property @param {(own: string) => string} value */
  const change = (element, property, value) => {
    const own = changed.get(property) ?? { element, inline: element.style.getPropertyValue(property), value: getComputedStyle(element).getPropertyValue(property) };
    changed.set(property, own);
    element.style.setProperty(property, value(own.value));
  };

  /**
   * A bar or a card lies over the page. Without room for it, the Tab key leads to links nobody can see behind it (WCAG 2.2,
   * 2.4.11). The browser keeps the focus out of the scroll padding; the padding of the body lets the end of the page
   * scroll out from under the bar. The latter would move what the visitor is looking at when the bar is at the top or the
   * end of the page is in view: there it waits for the Tab key.
   */
  const makeRoom = () => {
    if (!dialog || dialog.matches(':modal')) return; // the focus cannot leave a window
    const page = document.documentElement;
    const { top, bottom } = dialog.getBoundingClientRect();
    const side = top < innerHeight - bottom ? 'top' : 'bottom';
    const room = `${dialog.offsetHeight + (parseFloat(getComputedStyle(dialog)[side]) || 0)}px`;
    change(page, `scroll-padding-${side}`, (own) => `max(${own === 'auto' ? '0px' : own}, ${room})`);
    if (keyboard || changed.has(`padding-${side}`) || (side === 'bottom' && scrollY + innerHeight < page.scrollHeight - 1)) {
      change(document.body, `padding-${side}`, (own) => `calc(${own} + ${room})`);
    }
  };

  const watcher = new ResizeObserver(() => requestAnimationFrame(check)); // its size, a class that hides it, its removal

  /** The browser has not drawn it yet: a busy machine shows no frame for seconds, and the popup stands still, transparent. */
  const comingIn = () => dialog?.getAnimations().some((animation) => animation.playState === 'running' && Number(animation.currentTime) < 3000) === true;

  const waitForArrival = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (document.hidden) return; // no animation runs in a background tab; "visibilitychange" starts again
      if (comingIn()) return waitForArrival();
      arrived = true;
      check();
    }, 3000);
  };

  const takeRoomBack = () => {
    for (const [property, { element, inline }] of changed) element.style.setProperty(property, inline);
    changed.clear();
  };

  /** The popup is gone. */
  const forget = () => {
    dialog = null;
    watcher.disconnect();
    clearTimeout(timer);
    takeRoomBack();
  };

  /** Our popup is open. Is it a banner the visitor can see? */
  function check() {
    if (!dialog || (dialog.isConnected && !dialog.open)) return; // just closed: "popups:close" tells why
    if (seen(dialog)) {
      consent()?.element?.remove();
      return makeRoom();
    }
    takeRoomBack();
    if (!undecided()) return;
    const unseen = dialog;
    gaveUp = true;
    forget();
    unseen.close(); // or both banners would show once the reason is gone, a larger window for example
    giveBack();
  }

  /**
   * A bar or a card leaves the focus where it was: nowhere, on a page that just loaded. Builder Popups takes it back from the
   * popup's first button for that, and browsers go on from there: the first Tab skipped that button, Accept, and led to Reject.
   * From the dialog itself the next Tab leads to its first button.
   * @param {HTMLDialogElement} popup
   */
  const startBeforeFirst = (popup) => {
    if (popup.matches(':modal') || document.activeElement !== document.body) return;
    popup.focus({ preventScroll: true });
    popup.blur();
  };

  const watch = () => {
    const popup = /** @type {HTMLDialogElement | null} */ (document.querySelector(`dialog[data-popups-dialog="${CSS.escape(key ?? '')}"][open]`));
    if (!popup || popup === dialog) return;
    forget();
    dialog = popup;
    arrived = false;
    startBeforeFirst(popup);
    waitForArrival();
    watcher.observe(popup);
    check();
  };

  const show = () => {
    const api = site.BuilderPopups;
    if (!key || !undecided() || !api || Array.isArray(api)) return;
    if (gaveUp) return giveBack();
    try {
      api.open(key);
    } catch {
      // Builder Popups failed: the lines below see that nothing opened.
    }
    // "true" from open() only means accepted: site code may have stopped it, a class may hide it, another popup may be up first.
    watch();
    if (!dialog) giveBack();
  };

  const start = () => {
    key = findBanner();
    if (!key || !consent()?.type) return;

    native = document.querySelector('template#consent-banner');
    native?.removeAttribute('id'); // consent.js looks for it when it starts
    // Builder Popups holds back its other automatic popups while this says so.
    site.BuilderPopupsConsent ??= {
      hasConsent: (/** @type {string} */ name) => consent()?.hasConsent?.(name) === true,
      bannerVisible: undecided,
      pending: () => !consent()?.state,
    };

    // On Joomla consent.js comes after Builder Popups, so its own listener runs after this one and forgets a banner given back before it.
    const later = () => queueMicrotask(show);
    const ready = () => (consent()?.state ? show() : document.addEventListener('yootheme:consent.init', later, { once: true }));
    if (Array.isArray((site.BuilderPopups ??= []))) site.BuilderPopups.push(ready);
    else ready();
    addEventListener('load', () => setTimeout(() => Array.isArray(site.BuilderPopups) && giveBack()), { once: true });

    // Whatever "Opens" says in the editor: this popup opens when a choice is missing, or by a click.
    document.addEventListener('popups:beforeopen', (event) => {
      const { key: popup, trigger } = /** @type {CustomEvent<{key: string, trigger: string}>} */ (event).detail;
      if (popup === key && !['api', 'click', 'link'].includes(trigger)) event.preventDefault();
    });

    document.addEventListener('popups:open', (event) => {
      if (/** @type {CustomEvent<{key: string}>} */ (event).detail.key === key) watch();
    });
    document.addEventListener('popups:close', (event) => {
      const { key: popup, reason } = /** @type {CustomEvent<{key: string, reason: string}>} */ (event).detail;
      if (popup !== key) return;
      forget();
      // These three are the visitor's doing, and closing is allowed. After anything else the question is still open.
      if (!['button', 'escape', 'backdrop'].includes(reason)) giveBack();
    });
    addEventListener('resize', check);
    document.addEventListener('visibilitychange', () => dialog && !arrived && waitForArrival());
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Tab' || keyboard) return;
        keyboard = true;
        if (dialog?.open) makeRoom();
      },
      true,
    );

    document.addEventListener('yootheme:consent.change', () =>
      setTimeout(() => {
        if (!undecided()) dialog?.close(); // answered in YOOtheme's settings window, opened by a link while our bar was up
        document.dispatchEvent(new Event('popups:consent-change'));
      }),
    );

    // YOOtheme's settings window closed without a choice (UIkit's event): the question is still open.
    document.addEventListener('hidden', (event) => {
      if (event.target instanceof Element && event.target.matches('.uk-modal') && event.target.querySelector('[data-consent-button]')) show();
    });

    // consent.js looks at the clicked element only: a click on an icon inside the button would close the popup and save nothing.
    document.addEventListener(
      'click',
      (event) => {
        const button = event.target instanceof Element ? event.target.closest('[data-popups-dialog] [data-consent-button]') : null;
        if (!(button instanceof HTMLElement) || button === event.target) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        button.click();
      },
      true,
    );
  };

  // "interactive" comes after the page is read and before any module or deferred script runs.
  if (document.readyState === 'loading') document.addEventListener('readystatechange', start, { once: true });
  else start();
})();
