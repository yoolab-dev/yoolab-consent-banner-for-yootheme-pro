# Changelog

All notable changes to this project are documented here. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Brazilian Portuguese, Spanish and German everywhere in the administration.** The notices on WordPress's plugins screen, the
  description in the list of plugins and, on Joomla, the description and the installer's messages are now in the administrator's
  language. The element's settings and the texts for visitors already were.

### Fixed

- The hints that lead to *Settings > Consent Manager* name the panel as YOOtheme Pro shows it in Portuguese, Spanish and German.

## [0.1.1] - 2027-01-01

Tested with YOOtheme Pro 5.0.60 and Yoolab Builder Popups 0.10.3, 0.11.0 and 0.11.1 on WordPress 7.2, Joomla 6.2.2 and Joomla 5.4.12.

### Changed

- **WordPress 7.2 is now required**, the latest version today (it was 6.7). On Joomla the minimum stays the latest patch of each line
  that Joomla maintains, 5.4.12 or 6.2.2. A site on an older version keeps the plugin it has and gets no more updates, security
  fixes included, until it updates its CMS.
- The code is now checked against WordPress's and Joomla's own code, on both Joomla lines, and for functions they have deprecated.
  Nothing changes on your site.
- Development: `composer mutate` puts some 450 small faults into the core and the update notice, one at a time, and fails when the
  unit tests notice fewer than 95 % of them. The browser tests answer the banner with the keyboard alone and look at it with
  axe-core, in Chrome, Firefox and WebKit, on five sites, two of them on the newest PHP. Nothing changes on your site.
- Development: the browsers and the upgrade test can run at the same time, each on its own copy of the lab (`LANE=<n>`).
- YOOtheme's banner also shows when our popup closes without the visitor's doing: by its own timer, by site code or for another
  popup. Before, the question was gone until the next page. Escape and a close button still close it for that page.

### Security

- **Visitors could be left without a cookie banner.** When a class or a style hid our popup on their screen (`uk-hidden@m` for
  example), or site code stopped or removed it, neither our banner nor YOOtheme's showed. With the Consent Manager set to *Opt-out*, the
  scripts then ran and nothing on the page asked. The plugin now looks whether visitors can see the banner, also after the window changes its size,
  and shows YOOtheme's own if not. With *Opt-in*, scripts stayed blocked all along.

### Fixed

- **Keyboard:** links reached with the Tab key could lie behind the banner, out of sight. The page now keeps room for a bar or a
  corner card while it is up, and moves nothing the visitor is looking at.
- **Keyboard:** on a page with a bar or a corner card, the first Tab in Chrome and Firefox skipped *Accept* and led to *Reject*; the
  visitor had to go back or through the whole page to reach it. It now leads to *Accept*, then *Reject*, *Manage settings* and the
  policy.
- **Screen readers in the builder:** the lists of the Consent Buttons element (button styles, size, arrangement) had no name.
- The bar stayed on the page after the visitor had answered in YOOtheme's settings window, opened by a link of the page.

## [0.1.0] - 2026-12-30

First release, for WordPress and Joomla. Tested with YOOtheme Pro 5.0.60 and Yoolab Builder Popups 0.10.3 on WordPress 7.2,
Joomla 6.2.2 and Joomla 5.4.12.

### Added

- **Consent Buttons** element: Accept, Reject, Manage settings and a link to the privacy policy. A popup of Yoolab Builder
  Popups that contains it becomes the site's cookie banner, in place of YOOtheme Pro's.
- YOOtheme Pro's Consent Manager stays in charge: same categories, same settings window, same stored choice.
- Three starting layouts in YOOtheme's library, under *My Presets*: a bar, a corner card and a window.
- Texts for visitors in English, German, Spanish, French and Brazilian Portuguese, in the language of the page. Editor labels
  in the same languages.
- YOOtheme's own banner shows whenever ours cannot: no popup on the page, Builder Popups missing, or a fault.
- Notice of new versions in both CMSs.
