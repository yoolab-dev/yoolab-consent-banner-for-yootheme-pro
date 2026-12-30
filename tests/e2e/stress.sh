#!/usr/bin/env bash
# Load on a page with the banner, with the plugin off and on in turns: requests must not fail, and the
# page must not get much slower. First checks that switching the plugin really adds and removes the buttons.
# The load itself comes from stress.sh of the yootheme-plugin-repo skill (needs vegeta); STRESS is its path.
#
# Usage: tests/e2e/stress.sh <wordpress|joomla|joomla54>   (after run.sh or pages.sh, which installs the plugin and the pages)
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
site="${1:-}"
[[ -n "$site" && -n "${base[$site]:-}" ]] || { echo "stress: wordpress, joomla or joomla54" >&2; exit 2; }
stress="${STRESS:-$HOME/.claude/skills/yootheme-plugin-repo/scripts/stress.sh}"
[[ -x "$stress" ]] || { echo "stress: $stress not found; set STRESS" >&2; exit 2; }

if [[ "${2:-}" =~ ^(0|1)$ ]]; then # off or on: called by the load script between its rounds
    if [[ "$site" == wordpress ]]; then
        wp plugin "$([[ $2 == 1 ]] && echo activate || echo deactivate)" "$slug" >/dev/null
    else
        sql "$site" "UPDATE #__extensions SET enabled = $2 WHERE element = 'consentbanner' AND folder = 'system'"
        compose exec -T -u www-data "$site" php cli/joomla.php cache:clean -n >/dev/null
    fi
    exit
fi

self="$(printf '%q' "$here/stress.sh")"
trap '"$here/stress.sh" "$site" 1' EXIT # never leave the site without the plugin
url="$(page_url "$site" cb-bar)"
for state in 0 1; do
    "$here/stress.sh" "$site" "$state"
    sleep 3 # OPcache
    if [[ $state == 0 ]]; then check "$site plugin off: no buttons" lacks "$(curl -s "$url")" el-accept
    else check "$site plugin on: buttons" has "$(curl -s "$url")" el-accept; fi
done
[[ $failed == 0 ]] || finish
"$stress" --container "$(compose ps -q "$site")" --url "$url" --off "$self $site 0" --on "$self $site 1"
