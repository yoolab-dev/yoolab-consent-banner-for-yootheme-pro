# Checks against real sites

They need YOOtheme Pro (commercial), so they run on a developer's machine only, never in CI.

```bash
npm ci                     # axe-core
tests/e2e/lab/setup.sh     # five sites, YOOtheme Pro from ../yootheme/
tests/e2e/run.sh           # everything below except the upgrade and the load test; BROWSER=firefox or webkit for another browser
tests/e2e/run.sh joomla54  # one site
```

| Site | Address | CMS | PHP |
|---|---|---|---|
| `wordpress` | localhost:8990 | WordPress, latest | 8.4 |
| `joomla` | localhost:8991 | Joomla 6, latest patch | 8.4 |
| `joomla54` | localhost:8992 | Joomla 5.4, latest patch | 8.4 |
| `wordpress-php86` | localhost:8993 | WordPress, latest | 8.6 |
| `joomla-php85` | localhost:8994 | Joomla 6, latest patch | 8.5, the newest its image has |

`LANE=<1 to 9>` before `setup.sh` and `run.sh` works on a **copy of the whole lab** with its own sites, on 127.0.0.2, 127.0.0.3, … with the
same ports. Two suites at the same time need a copy each, and `BUILT=1` after one `bin/build.sh all 0.0.0-dev`, because they share `dist/`:

```bash
LANE=1 tests/e2e/lab/setup.sh && LANE=1 BUILT=1 tests/e2e/run.sh   # about 3 GB of memory for each copy
LANE=1 tests/e2e/lab/compose.sh stop                               # down -v removes the copy
```

The sites are tested at the same time. Every run **replaces the pages named `cb-…`** and YOOtheme's Consent Manager settings of
these sites.

| Script | What it does |
|---|---|
| `pages.sh <site> [version]` | Installs Builder Popups 0.11.1 (downloaded once from its release; `POPUPS_VERSION` for another) and the package, creates the pages of `seed/` and looks at their HTML |
| `browser.sh <site> visitor` | A visitor: every answer on the three starting layouts and an own popup, the settings window, Escape, keyboard focus under a bar or a card, the policy page, YOOtheme's banner whenever ours cannot be seen (a class, a style, site code, a resized window), a background tab, scripts that fail or load late |
| `browser.sh <site> editor` | An editor: the element picker, a starting layout, a text, saving, and the result as a visitor sees it |
| `browser.sh <site> a11y <without\|with> <file>` | The banner with the keyboard alone and axe-core: a bar, a card and a window, on a desktop, a phone and at 400 % zoom. First with the plugin off, as the measure, then with it on |
| `faults.sh <site>` | Makes one function of the plugin fail at a time, hides a file, or switches Builder Popups off, and expects YOOtheme's own banner and one log line |
| `variants.sh <site> [variant…]` | Opt-out (also with our banner hidden), Consent Manager off, site-wide popups, German, five languages on one Joomla site, Polylang, page caches and script optimizers (installed from WordPress.org and removed again) |
| `upgrade.sh [sites]` | Installs the published 0.1.0, updates it with the package in `dist/`, then by each CMS's own updater. An older CMS is refused, layouts and settings stay. Needs `gh` |
| `works.py <site> <prepare\|address>` | Two pages with the banner for a load test, and their addresses. For `load-lanes.sh` of the `yootheme-plugin-repo` skill |
| `stress.sh <site>` | A page with the banner under load, with the plugin off and on in turns. Needs `stress.sh` of the `yootheme-plugin-repo` skill |

The browser scripts use `playwright-cli` in sessions of their own, without a window. PHP must report nothing about the plugin
during a run; on the two sites with the newest PHP that includes deprecations and notices.

**How they wait.** What must happen is waited for, up to 15 seconds. That something does *not* happen is seen in the page: every frame
is looked at until nothing has changed for a while. Longer waits are left only where the plugin itself counts three seconds.

**A run can be void.** Chrome drops requests (`net::ERR_NETWORK_CHANGED`) whenever a Docker container starts or stops on this machine.
Such a run proves nothing and is made again, up to three times. No other failure is repeated.

**Gap to a real site:** no HTTPS, no CDN, no WPML (commercial), no real phone or screen reader, demo content only.

Stop the lab with `./compose.sh stop` in `tests/e2e/lab`; `./compose.sh down -v` deletes its sites.
