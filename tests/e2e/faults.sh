#!/usr/bin/env bash
# What a visitor sees when the plugin breaks: the page with YOOtheme's own banner, and one log line for the owner. Each fault
# is thrown at the start of one of the plugin's own functions, in the lab's copy, and undone again, also when the script stops.
#
# Usage: tests/e2e/faults.sh <wordpress|joomla|joomla54>   (after pages.sh, which installs the plugin and the pages)
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
site="$1"
plugin="${folder[$site]}"
url="$(page_url "$site" cb-bar)"

repair() { # puts every changed or hidden file back
    compose exec -T "$site" sh -c "find $plugin -name '*.fault' | while read -r f; do mv \"\$f\" \"\${f%.fault}\"; done"
}
trap repair EXIT
inject() { # <file> <function>
    # shellcheck disable=SC2016 # PHP code
    compose exec -T "$site" php -r '
        [, $file, $function] = $argv;
        $code = preg_replace("/(function {$function}\([^{;]*\{)/", "$1 throw new \\Error(\"injected fault\");", $old = file_get_contents($file), 1, $n);
        $n === 1 || exit(1);
        rename($file, "$file.fault"); file_put_contents($file, $code);' "$plugin/$1" "$2"
}
hide() { compose exec -T "$site" mv "$plugin/$1" "$plugin/$1.fault"; }
page() { curl -s -w '\nstatus=%{http_code}' "$url"; }
# shellcheck disable=SC2329 # called through check
served() { has "$1" status=200 && has "$1" '</html>' && has "$1" 'Host' && has "$1" 'id="consent-banner"' && lacks "$1" 'Fatal error' && lacks "$1" 'injected fault'; }
# Our banner needs both parts; with one missing the browser keeps YOOtheme's (visitor.js proves it).
# shellcheck disable=SC2329
whole() { has "$1" 'data-consent-button="reject" data-popups-close' && has "$1" consentbanner/assets/banner.js; }
# shellcheck disable=SC2329
broken() { ! whole "$1"; }

check "$site healthy: our banner" whole "$(page)"

# file, function, "whole" (our banner still works) or "broken" (YOOtheme's shows)
for fault in 'Buttons html broken' 'Buttons text broken' 'Site locale broken' 'Site policy broken' 'Site addScript broken' 'Texts get broken' 'Language file broken'; do
    read -r file function stays <<<"$fault"
    name="$site fault in $file::$function"
    since="$(now)"
    inject "modules/consentbanner/src/$file.php" "$function" || { check "$name: the function exists" false; continue; }
    sleep 3 # OPcache looks at files again every 2 s
    out="$(page)"
    check "$name: the page is served" served "$out"
    check "$name: $stays" "$stays" "$out"
    sleep 1
    log="$(log_since "$site" "$since")"
    check "$name: the log names it" has "$log" '"event":"failed"'
    check "$name: no fatal error" lacks "$log" 'PHP Fatal'
    repair
done

files=(autoload.php modules/consentbanner/bootstrap.php modules/consentbanner/src/Guard.php)
[[ "$site" != wordpress ]] || files+=(modules/consentbanner-wordpress/bootstrap.php)
for file in "${files[@]}"; do # an update that stopped halfway
    since="$(now)"
    hide "$file"
    sleep 3
    out="$(page)"
    check "$site without $file: the page is served" served "$out"
    check "$site without $file: YOOtheme's banner" broken "$out"
    sleep 1
    check "$site without $file: the log names it" has "$(log_since "$site" "$since")" 'Missing file'
    [[ "$site" != wordpress ]] || check "$site without $file: the owner is told" has "$(wp --user=admin eval 'do_action("admin_notices");')" 'could not start'
    repair
done

# Builder Popups switched off: the element is still in the page's layout, but nothing opens.
popups_off() { if [[ "$site" == wordpress ]]; then wp plugin "$([[ $1 == 1 ]] && echo activate || echo deactivate)" yoolab-builder-popups-for-yootheme-pro >/dev/null; else sql "$site" "UPDATE #__extensions SET enabled = $1 WHERE element = 'popups' AND folder = 'system'"; fi; }
trap 'repair; popups_off 1' EXIT
popups_off 0
out="$(page)"
check "$site without Builder Popups: the page is served" served "$out"
check "$site without Builder Popups: YOOtheme's banner" broken "$out"
if [[ "$site" == wordpress ]]; then
    check "$site without Builder Popups: the owner is told" has "$(wp --user=admin eval 'require_once ABSPATH . "wp-admin/includes/admin.php"; set_current_screen("plugins"); do_action("admin_notices");')" 'needs the plugin Yoolab Builder Popups'
fi
popups_off 1
sleep 3
check "$site repaired: our banner" whole "$(page)"
finish
