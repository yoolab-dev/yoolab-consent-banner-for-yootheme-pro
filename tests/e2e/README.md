# Checks against real sites

They need YOOtheme Pro (commercial), so they run on a developer's machine only, never in CI.

```bash
bin/build.sh all 0.0.0-dev
tests/e2e/lab/setup.sh     # WordPress :8990, Joomla :8991 (PHP 8.4), YOOtheme Pro from ../yootheme/
tests/e2e/run.sh           # everything below except the stress test; BROWSER=firefox or webkit for another browser
```

Every run **replaces the pages named `cb-…`** and YOOtheme's Consent Manager settings of the lab sites.

| Script | What it does |
|---|---|
| `pages.sh <site> [version]` | Installs Builder Popups 0.11.0 (downloaded once from its release) and the package, creates the pages of `seed/` and looks at their HTML |
| `browser.sh <site> visitor` | A visitor: every answer on the three starting layouts and an own popup, the settings window, Escape, keyboard focus under a bar or a card, the policy page, YOOtheme's banner whenever ours cannot be seen (a class, a style, site code, a resized window), a background tab, scripts that fail or load late |
| `browser.sh <site> editor` | An editor: the element picker, a starting layout, a text, saving, and the result as a visitor sees it |
| `faults.sh <site>` | Makes one function of the plugin fail at a time, hides a file, or switches Builder Popups off, and expects YOOtheme's own banner and one log line |
| `variants.sh <site> [variant…]` | Opt-out (also with our banner hidden), Consent Manager off, site-wide popups, German, Polylang, page caches and script optimizers (installed from WordPress.org and removed again) |
| `upgrade.sh [site]` | Installs the published 0.1.0, updates it with the package in `dist/`, then by each CMS's own updater. An older CMS is refused, layouts and settings stay. Needs `gh` |
| `stress.sh <site>` | A page with the banner under load, with the plugin off and on in turns. Needs `stress.sh` of the `yootheme-plugin-repo` skill |

`<site>` is `wordpress` or `joomla`. The browser scripts use `playwright-cli` in a session of their own.

**Gap to a real site:** no HTTPS, no CDN, no WPML (commercial), no real phone or screen reader, demo content only.

Stop the lab with `./compose.sh stop` in `tests/e2e/lab`; `./compose.sh down -v` deletes its sites.
