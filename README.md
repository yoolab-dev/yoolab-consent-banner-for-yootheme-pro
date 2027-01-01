# Yoolab Consent Banner for YOOtheme Pro

Design your cookie banner in YOOtheme Pro's builder, like any other content. An add-on of
[Yoolab Builder Popups](https://github.com/yoolab-dev/yoolab-builder-popups-for-yootheme-pro) for WordPress and Joomla, open
source (MIT).

**Website:** [yoolab.dev/plugins/consent-banner](https://yoolab.dev/plugins/consent-banner/) · **Guide:** [yoolab.dev/docs/consent-banner](https://yoolab.dev/docs/consent-banner/)

YOOtheme Pro already has a good Consent Manager: it blocks scripts until the visitor agrees and remembers the choice. This
plugin keeps all of that and changes one thing, what the banner looks like.

**Status:** early (0.x), tested on real sites. Install the zip for your CMS from the
[latest release](https://github.com/yoolab-dev/yoolab-consent-banner-for-yootheme-pro/releases/latest).

YOOtheme and YOOtheme Pro are trademarks of YOOtheme GmbH. This project is not affiliated with them; it only
uses YOOtheme Pro's extension points and ships no YOOtheme code.

Changes: [`CHANGELOG.md`](CHANGELOG.md).

## Requirements

| | Minimum |
|---|---|
| YOOtheme Pro | 5.0.60 (older 5.0.x have critical security flaws) |
| Yoolab Builder Popups | 0.10.3 |
| WordPress | 7.2 |
| Joomla | 5.4.12 or 6.2.2, the latest patch of your line |
| PHP | 8.4 |

WordPress and Joomla: each release needs the versions that were the latest when it came out, on Joomla the latest patch of every
line Joomla still maintains. A site on an older one keeps the plugin it has and gets no updates until the CMS is updated.

On Joomla, enable the plugin after installing (System → Plugins → "System - Yoolab Consent Banner for YOOtheme Pro").
Without Builder Popups or YOOtheme Pro it does nothing.

## How to use it

1. In YOOtheme Pro, open **Settings → Consent Manager**, choose *Opt-in* or *Opt-out*, and add your scripts and the address
   of your privacy policy, as you would without this plugin.
2. Open the page Builder Popups uses for **site-wide popups** (or any page, for a banner on that page only).
3. Add a popup from the library: **My Presets → Cookie banner: bar**, **corner** or **window**. Then change it as you like. Or put
   the **Consent Buttons** element (group "Yoolab") into a popup of your own.

That is all: a popup with the Consent Buttons element *is* the banner. It opens when the visitor has not chosen yet,
whatever the popup's own trigger says.

| Visitor | What happens |
|---|---|
| Accept | YOOtheme saves the choice and runs the scripts |
| Reject | YOOtheme saves the choice; the scripts stay blocked |
| Manage settings | YOOtheme's window with the categories opens. Closed without a choice, the banner comes back |

To let visitors change their mind later, link to `#consent-settings` in the footer, as usual with YOOtheme Pro.

## Good to know

- **Reject is always there**, with the same style as Accept in the starting layouts. In the EU, refusing must be as easy as
  accepting. This plugin is a tool, not legal advice.
- **Button texts left empty** appear in the language of the page: English, German, Spanish, French or Portuguese. Fill them in to use your own. The
  title and the sentence of a starting layout are ordinary content, in the site's language when you add it.
- **Escape or a close button is not an answer.** The popup closes, nothing is saved, and the banner is back on the next page. The
  starting layouts have no close button.
- **Popups wait.** While the choice is missing, other automatic popups of Builder Popups stay closed.
- **On the privacy policy page** a window would cover what the visitor wants to read. There YOOtheme's own banner shows instead.
  Bars and corner cards stay.
- **If visitors cannot see ours**, they get YOOtheme's own banner: no such popup on the page, a popup outside its dates or audience, a
  class or a style that hides it on their screen (`uk-hidden@m` for example), site code that stops, closes or removes it, a plugin
  missing, or a fault. After a fault the PHP error log has a line with `"event":"failed"`; the browser's console names a popup that
  opened and could not be seen.
- **Keyboard.** A window has the focus when it opens. A bar or a card leaves the focus where it was; in Chrome and Firefox the next Tab
  leads to its first button. Safari starts at the top of the page, and the banner comes after the page's last link.
- **Room for the banner.** While a bar or a corner card is up, the page keeps room for it, so a link reached with the Tab key does not
  end up behind it. Choose a bar at the bottom when your site header stays at the top of the window: a bar at the top covers it.
- **Script optimizers** may combine files, but must not delay one inline script: the one that holds the Consent Manager's settings.
  With it delayed, YOOtheme Pro shows no banner at all, with or without this plugin. If yours disappears, add
  `yootheme.consent` to the optimizer's exclusions. Tested that way with LiteSpeed Cache and Autoptimize.
- **Uninstalling** leaves nothing in the database but the elements in your layouts, and YOOtheme's banner returns.

## Updates

New releases show up where the CMS lists updates. For that, the site asks this repository on GitHub for a small file with
the newest version. GitHub sees the server's IP address, as with any request; on WordPress the site's address is not sent.
The downloaded zip must match the checksum in that file. WordPress in a network (multisite): activate the plugin for the
network, or the network admin sees no notice.

## Development

```bash
composer install && npm ci  # npm: the type checker and axe-core for the browser tests, nothing of it is shipped
composer check              # pint, PHPStan level 10 (PHP 8.4, both Joomla lines), TypeScript check of the script, Pest
composer mutate             # do the unit tests notice a wrong core? About ten seconds, see below
bin/build.sh all 0.0.0-dev  # dist/: both zips, their update files, SBOMs and SHA256SUMS
tests/e2e/lab/setup.sh      # five sites with YOOtheme Pro (needs its zips): WordPress, Joomla 6 and 5.4, both CMSs on the newest PHP
tests/e2e/run.sh            # visitors, the editor, the keyboard, faults, other settings and plugins, on all five
```

`modules/consentbanner` is the whole plugin; `consentbanner-wordpress` adds WordPress's privacy page, a notice and the update
check. Joomla needs no module of its own. `build/` holds the entry files. How to run the checks against real sites:
[`tests/e2e/README.md`](tests/e2e/README.md).

**Mutation testing.** `composer mutate` changes the core and the update notice one detail at a time (`>` becomes `>=`, a call is
removed) and runs the unit tests against each of some 450 changes. The score is the share the tests noticed: 95 % today, and a run
below the minimum in `tests/mutation/settings` fails. When it falls, a change came without a test that would notice it going wrong;
the run names each change that got through. How to read it, and which ones are known to stay:
[`tests/mutation/README.md`](tests/mutation/README.md). It runs before every push of plugin code, and CI runs it in its own job.

**The part to watch:** YOOtheme does not document the browser side of its Consent Manager. `assets/banner.js` lists what it
relies on; run `tests/e2e/run.sh` on every YOOtheme update.

## Licence

MIT, see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
