#!/usr/bin/env bash
# Everything against real sites: installs the built packages on the lab's sites, looks at their pages (pages.sh), then uses them
# in a browser as a visitor and as an editor (browser.sh, both at the same time), then with the keyboard and axe-core on one page
# with the plugin off and with it on. In Chrome also what does not depend on the browser: the plugin's own faults (faults.sh),
# other settings and other plugins (variants.sh). PHP must report nothing about the plugin meanwhile; on the two sites with the
# newest PHP that includes deprecations and notices. Start the lab first: tests/e2e/lab/setup.sh
#
# Usage: [BROWSER=chrome|firefox|webkit] tests/e2e/run.sh [all|"<site> <site>..."]   (several sites: at the same time)
#   Sites: wordpress joomla joomla54 wordpress-php86 joomla-php85 (all: these five)
# PLAYWRIGHT_CLI must drive that browser; for Firefox and WebKit "gate.sh record" sets it.
# LANE=<n>: on a copy of the lab (lab/compose.sh), so that several browsers can run at the same time.
# BUILT=1: dist/ holds the build already; needed then, because they share it. VERSION=0.1.0 does the same with the zips of that version.
# POPUPS_VERSION=0.10.3 tests beside another version of Builder Popups (its zips in lab/packages, or a published one).
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
sites="${1:-all}"
[[ "$sites" != all ]] || sites="$all_sites"
browser="${BROWSER:-chrome}"
if [[ "$browser" != chrome && -z "${PLAYWRIGHT_CLI:-}" ]]; then
    echo "run: BROWSER=$browser needs PLAYWRIGHT_CLI, or this would test Chrome again" >&2
    exit 2
fi
[[ -n "${BUILT:-}${VERSION:-}" ]] || "$root/bin/build.sh" all 0.0.0-dev >/dev/null
export VERSION="${VERSION:-0.0.0-dev}"
if [[ "$sites" == *" "* ]]; then
    # shellcheck disable=SC2086 # one word per site
    side_by_side "$here/run.sh" $sites
    exit
fi
site="$sites"
[[ -n "${base[$site]:-}" ]] || { echo "run: unknown site '$site' (one of: $all_sites)" >&2; exit 2; }
work="$(mktemp -d)"
off= # set while the plugin is off
trap '[[ -z "$off" ]] || switch "$site" on; rm -rf "${work:?}"' EXIT

since="$(log_mark "$site")"
"$here/pages.sh" "$site" "$VERSION" || failed=1
echo "== $browser $site"
# Each has its own browser; the page the editor saves is in no other check.
"$here/browser.sh" "$site" visitor >"$work/visitor" 2>&1 &
job=$!
editor=0
"$here/browser.sh" "$site" editor >"$work/editor" 2>&1 || editor=$?
wait "$job" || failed=1
for _ in 1 2; do # void (browser.sh says when): from a page without a banner again
    [[ $editor == 75 ]] || break
    seed "$site"
    editor=0
    "$here/browser.sh" "$site" editor >>"$work/editor" 2>&1 || editor=$?
done
[[ $editor == 0 ]] || failed=1
cat "$work/visitor" "$work/editor"
# The page with the plugin off is the measure: what is wrong there is the theme's or the content's.
for mode in without with; do
    off=1
    switch "$site" "$([[ $mode == with ]] && echo on || echo off)"
    [[ $mode == without ]] || off=
    [[ "$site" == wordpress* ]] || clean_cache "$site"
    "$here/browser.sh" "$site" a11y "$mode" "$work/seen" || failed=1
    [[ -s "$work/seen" ]] || { echo "FAIL $site: no measure from the page without the plugin"; failed=1; break; }
done
if [[ -n "$off" ]]; then switch "$site" on; off=; fi
silent "$site" "in the browser" "$since"
if [[ "$browser" == chrome ]]; then
    "$here/faults.sh" "$site" || failed=1
    "$here/variants.sh" "$site" || failed=1
fi
exit "$failed"
