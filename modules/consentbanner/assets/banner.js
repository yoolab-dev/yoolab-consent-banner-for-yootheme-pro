// Shows a popup of Yoolab Builder Popups as the cookie banner. YOOtheme's Consent Manager stays in charge: it stores the
// choice and releases the blocked scripts. If anything here fails, visitors get YOOtheme's own banner.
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

  /** YOOtheme's banner, for when ours cannot show. Its buttons need only consent.js. */
  const giveBack = () => {
    const element = native?.content.firstElementChild?.cloneNode(true);
    if (!undecided() || !(element instanceof Element) || consent()?.element?.isConnected) return;
    Object.assign(consent() ?? {}, { element });
    document.body[consent()?.banner_layout === 'section-top' ? 'prepend' : 'append'](element); // where consent.js puts it
  };

  const show = () => {
    const api = site.BuilderPopups;
    if (!key || !undecided() || !api || Array.isArray(api)) return;
    if (!api.open(key)) return giveBack(); // outside its dates, for example
    consent()?.element?.remove(); // an optimizer ran consent.js before us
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

    const ready = () => (consent()?.state ? show() : document.addEventListener('yootheme:consent.init', show, { once: true }));
    if (Array.isArray((site.BuilderPopups ??= []))) site.BuilderPopups.push(ready);
    else ready();
    addEventListener('load', () => setTimeout(() => Array.isArray(site.BuilderPopups) && giveBack()), { once: true });

    // Whatever "Opens" says in the editor: this popup opens when a choice is missing, or by a click.
    document.addEventListener('popups:beforeopen', (event) => {
      const { key: popup, trigger } = /** @type {CustomEvent<{key: string, trigger: string}>} */ (event).detail;
      if (popup === key && !['api', 'click', 'link'].includes(trigger)) event.preventDefault();
    });

    document.addEventListener('yootheme:consent.change', () => setTimeout(() => document.dispatchEvent(new Event('popups:consent-change'))));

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
