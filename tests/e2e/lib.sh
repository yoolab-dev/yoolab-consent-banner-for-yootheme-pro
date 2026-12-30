# shellcheck shell=bash disable=SC2034,SC2016
# Shared by the scripts of this folder. Start the lab first: tests/e2e/lab/setup.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
slug=yoolab-consent-banner-for-yootheme-pro
declare -A base=([wordpress]=http://localhost:8990 [joomla]=http://localhost:8991 [joomla54]=http://localhost:8992)
declare -A database=([wordpress]=wordpress [joomla]=joomla6 [joomla54]=joomla54)
declare -A folder=([wordpress]="wp-content/plugins/$slug" [joomla]=plugins/system/consentbanner [joomla54]=plugins/system/consentbanner)
failed=0
passed=0

compose() { "$here/lab/compose.sh" "$@"; }
wp() { compose run --rm -T wp-cli wp "$@" 2>/dev/null; }
prefix() { if [[ "$1" == wordpress ]]; then echo wp_; else compose exec -T "$1" php -r 'include "configuration.php"; echo (new JConfig)->dbprefix;'; fi; }
sql() { # <site> [statement]: the statement, or stdin; #__ is the site's prefix
    local statement="${2-}"
    [[ $# -gt 1 ]] || statement="$(cat)"
    compose exec -T db mariadb -uroot -plab-local "${database[$1]}" -N <<<"${statement//#__/$(prefix "$1")}"
}
check() { # <name> <command...>: one line per check
    local name="$1"
    shift
    if "$@"; then passed=$((passed + 1)); else echo "FAIL $name"; failed=1; fi
}
has() { [[ "$1" == *"$2"* ]]; }
lacks() { [[ "$1" != *"$2"* ]]; }
finish() { echo "checks: $passed passed, $([[ $failed == 0 ]] && echo "none failed" || echo "with failures")"; exit "$failed"; }

popups_version="${POPUPS_VERSION:-0.10.3}" # another version: put its zips into lab/packages first
popups_zip() { # <wordpress|joomla>: the released Builder Popups, in lab/packages (ignored by git)
    local name="yoolab-builder-popups-for-yootheme-pro-$1-$popups_version.zip"
    local file="$here/lab/packages/$name"
    if [[ ! -f "$file" ]]; then
        mkdir -p "$here/lab/packages"
        curl -fsSL -o "$file" "https://github.com/yoolab-dev/yoolab-builder-popups-for-yootheme-pro/releases/download/v$popups_version/$name"
    fi
    echo "$file"
}
seed() { # <site> [optin|optout|none] [site-wide popups: 0|1] [locale]: writes dist/e2e-<site>.json, {page: address}
    local type="${2:-optin}" sitewide="${3:-0}"
    if [[ "$1" == wordpress ]]; then
        wp eval-file /e2e/seed/wordpress.php "$type" "$sitewide" >"$root/dist/e2e-$1.json"
    else
        compose exec -T "$1" rm -rf tmp/seed
        compose cp "$here/seed" "$1:/var/www/html/tmp/seed" >/dev/null 2>&1
        compose exec -T "$1" php tmp/seed/joomla.php "$type" "$sitewide" "${4:-en_GB}" | jq --arg base "${base[$1]}" 'map_values($base + .)' >"$root/dist/e2e-$1.json"
        compose exec -T -u www-data "$1" php cli/joomla.php cache:clean -n >/dev/null
    fi
    jq -e length "$root/dist/e2e-$1.json" >/dev/null
}
page_url() { jq -r --arg name "$2" '.[$name]' "$root/dist/e2e-$1.json"; } # <site> <page>
install_zip() { # <site> <zip on this machine>, through the CMS's own installer
    if [[ "$1" == wordpress ]]; then
        compose cp "$2" wordpress:/var/www/html/consentbanner-test.zip >/dev/null 2>&1
        wp plugin install /var/www/html/consentbanner-test.zip --force --activate >/dev/null
        compose exec -T wordpress rm -f consentbanner-test.zip
    else
        compose cp "$2" "$1:/var/www/html/tmp/plugin.zip" >/dev/null 2>&1
        compose exec -T "$1" chown -R www-data: tmp
        compose exec -T -u www-data "$1" php cli/joomla.php extension:install --path=tmp/plugin.zip -n >/dev/null
    fi
}
log_since() { compose logs --since "$2" "$1" 2>&1; } # <site> <time>: the web server's and PHP's log
now() { date -u +%FT%TZ; }
