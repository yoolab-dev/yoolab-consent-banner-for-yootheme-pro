#!/usr/bin/env bash
# Upgrade test on the lab's sites, the way a site owner does it:
#   1. the published release FROM is installed and shows its banner on a page; the zip in dist/ is refused while the CMS says it
#      is older than the minimum;
#   2. the zip in dist/ is installed over it: still active, layouts and settings untouched, the new script on the page;
#   3. a made-up later version is offered by the update file and installed by the CMS's own updater, and a
#      package that does not match its checksum is refused.
# GitHub is played by files on the site itself: WordPress through a must-use plugin that answers for
# github.com, Joomla through the update address in its database. Not covered: GitHub's own redirects.
#
# Usage: bin/build.sh all <version> && VERSION=<version> tests/e2e/upgrade.sh ["<site> <site>..."|all]   (all: wordpress joomla joomla54)
#   FROM=0.1.0 (default) · needs gh to download that release · LANE, BUILT: as for run.sh
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
sites="${1:-all}"
[[ "$sites" != all ]] || sites="wordpress joomla joomla54"
version="${VERSION:-0.0.0-dev}"
from="${FROM:-0.1.0}"
later=9.9.9
repo="yoolab-dev/$slug"
work="$(mktemp -d)"
fake=wp-content/mu-plugins/consentbanner-github.php
# shellcheck disable=SC2329 # called by the trap
cleanup() {
    for site in $sites; do older "$site" 0 || true; done
    compose exec -T wordpress sh -c "rm -rf release-test $fake" || true
    for site in joomla joomla54; do compose exec -T "$site" rm -rf release-test || true; done
    rm -rf "${work:?}"
}
trap cleanup EXIT

[[ -n "${BUILT:-}${VERSION:-}" ]] || "$root/bin/build.sh" all "$version" >/dev/null
gh release download "v$from" --repo "$repo" --dir "$work/from" >/dev/null
(cd "$work/from" && sha256sum --quiet -c SHA256SUMS)
DIST="$work/later" "$root/bin/build.sh" all "$later" >/dev/null

installed() { # <site>: version as the CMS sees it, and whether it is on
    if [[ "$1" == wordpress ]]; then
        echo "$(wp plugin get "$slug" --field=version) $(wp plugin get "$slug" --field=status)"
    else
        sql "$1" "SELECT CONCAT(JSON_UNQUOTE(JSON_EXTRACT(manifest_cache, '\$.version')), IF(enabled = 1, ' active', ' inactive')) FROM #__extensions WHERE element = 'consentbanner' AND folder = 'system'"
    fi
}
# One patch below the minimum of each Joomla line, and what the installer must ask for there.
declare -A below=([joomla]=6.2.1 [joomla54]=5.4.11) needed=([joomla]=6.2.2 [joomla54]=5.4.12)
older() { # <site> <1|0>: the CMS says it runs a version below the plugin's minimum, or its own again
    local file=wp-includes/version.php edit="s/^\\\$wp_version = .*/\\\$wp_version = '7.1.9';/" major minor patch
    if [[ "$1" != wordpress ]]; then
        IFS=. read -r major minor patch <<<"${below[$1]}"
        file=libraries/src/Version.php edit="s/MAJOR_VERSION = .*;/MAJOR_VERSION = $major;/; s/MINOR_VERSION = .*;/MINOR_VERSION = $minor;/; s/PATCH_VERSION = .*;/PATCH_VERSION = $patch;/"
    fi
    if [[ "$2" == 1 ]]; then
        compose exec -T "$1" sh -c "cp -p $file /tmp/consentbanner-version && sed -i \"$edit\" $file"
    else
        compose exec -T "$1" sh -c "[ ! -f /tmp/consentbanner-version ] || { cp -p /tmp/consentbanner-version $file && rm /tmp/consentbanner-version; }"
    fi
    sleep 3 # OPcache looks at files again every 2 s
}
kept() { # <site>: a fingerprint of every saved page and of YOOtheme's settings, the Consent Manager's among them
    if [[ "$1" == wordpress ]]; then
        sql "$1" "SELECT COUNT(*), SUM(CRC32(post_content)) FROM #__posts WHERE post_status != 'auto-draft'; SELECT CRC32(option_value) FROM #__options WHERE option_name = 'theme_mods_yootheme'"
    else
        sql "$1" "SELECT COUNT(*), SUM(CRC32(\`fulltext\`)), SUM(CRC32(introtext)) FROM #__content; SELECT CRC32(params) FROM #__template_styles WHERE template = 'yootheme' AND home = '1'"
    fi
}
# shellcheck disable=SC2329 # called through check
works() { # <site>: the page has our buttons, our script and YOOtheme's banner as the way back
    local html
    html="$(curl -s "$(page_url "$1" cb-bar)")"
    has "$html" 'data-consent-button="reject" data-popups-close' && has "$html" consentbanner/assets/banner.js && has "$html" 'id="consent-banner"'
}
script() { # <site>: fingerprint of the script at the address the page gives
    local address
    address="$(curl -s "$(page_url "$1" cb-bar)" | grep -oE 'src="[^"]*consentbanner/assets/banner\.js[^"]*"' | cut -d'"' -f2)"
    [[ "$address" == http* ]] || address="${base[$1]}$address"
    curl -s "$address" | md5sum | cut -d' ' -f1
}
publish() { # <site>: puts the later release where the site will look for it
    compose exec -T "$1" rm -rf release-test
    compose cp "$work/later" "$1:/var/www/html/release-test" >/dev/null 2>&1
    compose exec -T "$1" chown -R www-data: release-test
}
joomla_update() { # <site>: Extensions → Update, as an administrator; prints the page's messages
    local admin="${base[$1]}/administrator/index.php" cookies="$work/$1.cookies" id
    token() { grep -oE 'name="[0-9a-f]{32}"' | head -1 | cut -d'"' -f2; }
    [[ -s "$cookies" ]] || curl -s -L -o /dev/null -b "$cookies" -c "$cookies" --data-urlencode username=admin --data-urlencode passwd=yootheme-local-123 \
        -d option=com_login -d task=login -d "$(curl -s -c "$cookies" "$admin" | token)=1" "$admin"
    compose exec -T -u www-data "$1" php cli/joomla.php update:extensions:check -n >/dev/null
    id="$(sql "$1" "SELECT update_id FROM #__updates WHERE element = 'consentbanner' AND version = '$later'")"
    [[ -n "$id" ]] || { echo "no update offered"; return; }
    curl -s -L -b "$cookies" -c "$cookies" -d option=com_installer -d task=update.update -d "cid[]=$id" \
        -d "$(curl -s -b "$cookies" -c "$cookies" "$admin?option=com_installer&view=update" | token)=1" "$admin?option=com_installer&view=update"
}

new_script="$(md5sum "$root/modules/consentbanner/assets/banner.js" | cut -d' ' -f1)"
for site in $sites; do
    kind="$(kind "$site")"
    # A clean start: uninstalled, so nothing of an earlier run counts as kept.
    if [[ "$site" == wordpress ]]; then
        wp plugin is-installed "$slug" && wp plugin uninstall "$slug" --deactivate >/dev/null
    else
        id="$(sql "$site" "SELECT extension_id FROM #__extensions WHERE element = 'consentbanner' AND folder = 'system'")"
        [[ -z "$id" ]] || compose exec -T -u www-data "$site" php cli/joomla.php extension:remove "$id" -n >/dev/null
    fi
    install_zip "$site" "$(popups_zip "$site")"
    install_zip "$site" "$work/from/$slug-$kind-$from.zip"
    seed "$site"
    sleep 3 # OPcache
    check "$site $from installed" [ "$(installed "$site")" = "$from active" ]
    check "$site $from: the banner is on the page" works "$site"
    check "$site $from: with its own script" [ "$(script "$site")" != "$new_script" ]
    before="$(kept "$site")"

    # Refused below the minimum, accepted right after on the site's real version: same zip, same installer.
    older "$site" 1
    if [[ "$site" == wordpress ]]; then
        install_zip "$site" "$root/dist/$slug-$kind-$version.zip" || true
    else
        compose cp "$root/dist/$slug-$kind-$version.zip" "$site:/var/www/html/tmp/plugin.zip" >/dev/null 2>&1
        said="$(compose exec -T -u www-data "$site" php cli/joomla.php extension:install --path=tmp/plugin.zip -n 2>&1 | tr -s '[:space:]' ' ' || true)" # the Joomla CLI breaks its lines
        check "$site on ${below[$site]}: the installer says what is needed (${said:0:300})" has "$said" "${needed[$site]}"
    fi
    older "$site" 0
    check "$site below the minimum: $version is refused, $from stays" [ "$(installed "$site")" = "$from active" ]

    since="$(log_mark "$site")"
    [[ "$site" != wordpress ]] || compose exec -T wordpress sh -c ': >wp-content/debug.log'
    install_zip "$site" "$root/dist/$slug-$kind-$version.zip"
    sleep 3
    check "$site $version installed over it, still on" [ "$(installed "$site")" = "$version active" ]
    check "$site layouts and settings untouched" [ "$(kept "$site")" = "$before" ]
    check "$site the banner is on the page" works "$site"
    check "$site with the new script" [ "$(script "$site")" = "$new_script" ]

    publish "$site"
    if [[ "$site" == wordpress ]]; then
        compose exec -T wordpress sh -c "mkdir -p wp-content/mu-plugins && cat >$fake" <<'PHP'
<?php
add_filter('pre_http_request', function ($reply, $args, $url) {
    if (!str_starts_with($url, 'https://github.com/yoolab-dev/yoolab-consent-banner-for-yootheme-pro/releases/')) {
        return $reply;
    }
    $file = ABSPATH . 'release-test/' . basename($url);
    if (!empty($args['stream'])) {
        copy($file, $args['filename']);
    }
    return ['headers' => [], 'body' => empty($args['stream']) ? file_get_contents($file) : '', 'response' => ['code' => is_file($file) ? 200 : 404, 'message' => ''], 'cookies' => [], 'filename' => $args['filename']];
}, 10, 3);
PHP
        wp transient delete update_plugins --network >/dev/null
        check "$site offers $later" [ "$(wp plugin list --name="$slug" --field=update_version)" = "$later" ]
        # shellcheck disable=SC2016 # PHP code
        row="$(wp --user=admin eval 'require_once ABSPATH . "wp-admin/includes/admin.php"; set_current_screen("plugins"); $file = "yoolab-consent-banner-for-yootheme-pro/yoolab-consent-banner-for-yootheme-pro.php"; wp_plugin_update_row($file, get_plugins()[$file]);')"
        check "$site shows the notice on the plugins screen" has "$row" 'There is a new version of Yoolab Consent Banner'
        compose exec -T wordpress sh -c "echo changed >> release-test/$slug-wordpress-$later.zip"
        docker exec "$lab-wp-cli-1" wp plugin update "$slug" >"$work/out.txt" 2>&1 || true
        check "$site refuses a zip that does not match" has "$(cat "$work/out.txt")" 'does not match the checksum'
        check "$site keeps $version then" [ "$(installed "$site")" = "$version active" ]
        publish "$site"
        wp plugin update "$slug" >/dev/null || true
    else
        # Only the addresses change; the file is the one a release would carry.
        compose exec -T "$site" sed -i "s|https://github.com/$repo/releases/download/v$later/|http://localhost/release-test/|" release-test/consentbanner-joomla-update.xml
        check "$site update address registered" [ "$(sql "$site" "SELECT COUNT(*) FROM #__update_sites WHERE location LIKE 'https://github.com/$repo/%/consentbanner-joomla-update.xml' AND enabled = 1")" = 1 ]
        sql "$site" "UPDATE #__update_sites SET location = 'http://localhost/release-test/consentbanner-joomla-update.xml' WHERE location LIKE '%consentbanner-joomla-update.xml'"
        compose exec -T "$site" sh -c "echo changed >> release-test/$slug-joomla-$later.zip"
        joomla_update "$site" >"$work/out.txt"
        check "$site refuses a zip that does not match" [ "$(installed "$site")" = "$version active" ]
        check "$site had offered $later" lacks "$(cat "$work/out.txt")" 'no update offered'
        compose cp "$work/later/$slug-joomla-$later.zip" "$site:/var/www/html/release-test/" >/dev/null 2>&1
        joomla_update "$site" >"$work/out.txt"
    fi
    sleep 3
    check "$site updated to $later by the CMS, still on" [ "$(installed "$site")" = "$later active" ]
    check "$site layouts and settings untouched by the update" [ "$(kept "$site")" = "$before" ]
    check "$site the banner is on the page after the update" works "$site"
    # A "failed" event is the plugin's own; the rest is PHP's.
    errors="$(log_since "$site" "$since" | grep -E 'PHP (Fatal|Warning|Parse|Deprecated|Notice)|"event":"failed"' | grep -i consentbanner || true)"
    check "$site no PHP errors from the plugin ${errors:0:600}" [ -z "$errors" ]
done
finish upgrade
