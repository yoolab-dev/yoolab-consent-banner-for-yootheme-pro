# Security policy

Please report vulnerabilities **privately**, never in a public issue.

- Use the repository's private vulnerability reporting: "Security" tab, then "Report a vulnerability".
- No GitHub account? Write to security@yoolab.dev.
- Include the affected version, the CMS (WordPress / Joomla), the YOOtheme Pro version, and the
  steps to reproduce.

You will get an acknowledgement within 7 days. Fixes are released as patch versions and credited
unless you ask otherwise.

## Supported versions

Only the latest release gets security fixes.

## Scope notes

- **Consent:** YOOtheme Pro's Consent Manager stores the visitor's choice and releases the blocked scripts; this plugin only
  shows the buttons. A blocked script that runs without a yes because of this plugin, a "no" that is saved as a "yes", or a
  page where neither our banner nor YOOtheme's shows is a vulnerability: please report it.
- **Input:** the plugin reads nothing from visitors. Texts and styles come from the page layout, which only people who may
  edit it in YOOtheme Pro can set. Texts are escaped, styles come from an allow-list.
- **Privacy policy link:** the address set in the Consent Manager, else WordPress's own privacy page. It is escaped, and a
  popup never opens an address by itself.
- **Surface:** no routes, no forms, no cookies of its own, nothing stored; the only outbound request is WordPress's update
  check. The starting layouts are added to the answer of YOOtheme's library route, after YOOtheme has checked the user's rights.
- **Updates:** version, checksum and zip all come from this repository's releases over HTTPS. The checksum catches a
  damaged or swapped file, not a takeover of the repository itself. On WordPress the update file can only name a version:
  the plugin builds the download address, and it always points here.
- **Faults:** errors are caught at every entry point and logged as one line (`"event":"failed"`). Visitors then get YOOtheme's
  own banner; the error's text is never printed.
