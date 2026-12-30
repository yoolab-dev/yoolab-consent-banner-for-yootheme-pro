#!/usr/bin/env bash
# The banner under other settings and beside other plugins: opt-out, Consent Manager off, site-wide popups, a German site,
# Polylang, page caches and script optimizers. Installs those plugins from the CMS's own directory (needs the network) and removes them again.
#
# Usage: tests/e2e/variants.sh <wordpress|joomla|joomla54> [variant...]   (after pages.sh)
# shellcheck disable=SC2016,SC2329 # PHP code; functions called by the trap
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
site="$1"
shift
wanted=" $* "

variant() { # <name> <page> <ours|native|none> <scripts run without an answer: true|false> [texts as JSON]
    local out
    if out="$("$here/browser.sh" --steps variant "$site" "$(jq -cn --arg url "$(page_url "$site" "$2")" --arg banner "$3" --argjson ran "$4" --argjson texts "${5:-[]}" '{url: $url, expect: {banner: $banner, ran: $ran}, texts: $texts}')" 2>&1)"; then
        passed=$((passed + 1))
        echo "ok   $site $1: ${out##*: }"
    else
        failed=1
        printf 'FAIL %s %s\n%s\n' "$site" "$1" "$out"
    fi
}
want() { [[ "$wanted" == "  " || "$wanted" == *" $1 "* ]]; }
trap 'cleanup || true; seed "$site"' EXIT
cleanup() { :; }

if want modes; then
    seed "$site" optout
    variant "opt-out" cb-bar ours true
    seed "$site" none
    variant "Consent Manager off" cb-bar none true
    seed "$site" optin 1
    variant "site-wide popups, on a page without a popup" cb-none ours false
    seed "$site"
fi

german='["Akzeptieren", "Ablehnen", "Einstellungen verwalten", "Datenschutzerklärung"]'
if want language; then
    if [[ "$site" == wordpress ]]; then
        cleanup() { wp site switch-language en_US >/dev/null; }
        wp language core install de_DE >/dev/null
        wp site switch-language de_DE >/dev/null
    else
        # Joomla's German pack by name only: English files under the German code.
        cleanup() { sql "$site" "UPDATE #__extensions SET params = JSON_SET(params, '$.site', 'en-GB') WHERE element = 'com_languages'"; }
        compose exec -T "$site" sh -c 'rm -rf language/de-DE; cp -r language/en-GB language/de-DE; sed -i "s/en-GB/de-DE/g; s/English (en-GB)/German/" language/de-DE/*.xml; chown -R www-data: language/de-DE'
        sql "$site" "DELETE FROM #__extensions WHERE type = 'language' AND element = 'de-DE'; INSERT INTO #__extensions (package_id, name, type, element, folder, client_id, enabled, access, protected, locked, manifest_cache, params, custom_data, ordering, state) VALUES (0, 'German', 'language', 'de-DE', '', 0, 1, 1, 0, 0, '{}', '{}', '', 0, 0); UPDATE #__extensions SET params = JSON_SET(params, '$.site', 'de-DE') WHERE element = 'com_languages'"
    fi
    seed "$site" optin 0 de_DE
    variant "German site, starting layout" cb-bar ours false "$german"
    cleanup
    cleanup() { :; }
    seed "$site"
fi

if [[ "$site" == wordpress ]] && want polylang; then # an English and a German page on one site, the same popup on both
    cleanup() { wp plugin deactivate polylang >/dev/null; wp plugin delete polylang >/dev/null; wp eval 'foreach (get_terms(["hide_empty" => false]) as $t) { if (in_array($t->taxonomy, ["language", "term_language", "post_translations", "term_translations"], true)) { wp_delete_term($t->term_id, $t->taxonomy); } } delete_option("polylang");' >/dev/null 2>&1 || true; }
    wp language core install de_DE >/dev/null
    wp plugin install polylang --activate >/dev/null
    wp eval 'foreach ([["English", "en", "en_US"], ["Deutsch", "de", "de_DE"]] as [$name, $slug, $locale]) { PLL()->model->add_language(["name" => $name, "slug" => $slug, "locale" => $locale, "rtl" => 0, "term_group" => 0]); }' >/dev/null
    wp eval 'foreach (["cb-corner" => "en", "cb-window" => "de"] as $page => $language) { pll_set_post_language(get_page_by_path($page)->ID, $language); }' >/dev/null
    variant "Polylang, English page" cb-corner ours false '["Accept", "Reject", "Manage settings"]'
    variant "Polylang, German page" cb-window ours false "$german"
    cleanup
    cleanup() { :; }
    seed "$site"
fi

if want caches; then
    if [[ "$site" == wordpress ]]; then
        beside() { # <plugin> <setup, PHP>
            want "$1" || [[ "$wanted" == "  " || "$wanted" == *" caches "* ]] || return 0
            wp plugin install "$1" --activate >/dev/null
            [[ -z "${2:-}" ]] || wp eval "$2" >/dev/null
            variant "$1 $(wp plugin get "$1" --field=version)" cb-bar ours false
            wp plugin deactivate "$1" >/dev/null
            wp plugin delete "$1" >/dev/null
            compose exec -T "$site" sh -c 'rm -rf wp-content/cache wp-content/litespeed wp-content/advanced-cache.php wp-content/object-cache.php; sed -i "/WP_CACHE/d" wp-config.php'
        }
        cleanup() { compose exec -T "$site" sh -c 'rm -rf wp-content/cache wp-content/litespeed wp-content/advanced-cache.php; sed -i "/WP_CACHE/d" wp-config.php'; }
        # Both delay the inline script with the Consent Manager's settings unless told not to, and then YOOtheme's own banner is
        # gone too, with or without this plugin (README, "Good to know"). Hence the exclusion.
        beside autoptimize 'foreach (["autoptimize_js" => "on", "autoptimize_js_aggregate" => "on", "autoptimize_js_include_inline" => "on", "autoptimize_js_exclude" => "yootheme.consent", "autoptimize_js_defer_inline" => "on", "autoptimize_html" => "on"] as $k => $v) { update_option($k, $v); }'
        beside flying-scripts 'update_option("flying_scripts_include_list", ["consentbanner"]); update_option("flying_scripts_timeout", 5);'
        beside async-javascript 'update_option("aj_enabled", 1); update_option("aj_method", "defer"); update_option("aj_exclusions", "");'
        beside cache-enabler ''
        beside litespeed-cache 'foreach (["optm-js_min" => 1, "optm-js_comb" => 0, "optm-js_defer" => 2, "optm-js_defer_exc" => json_encode(["yootheme.consent"])] as $k => $v) { update_option("litespeed.conf.$k", $v); }'
    else
        cleanup() { sql "$site" "UPDATE #__extensions SET enabled = 0 WHERE type = 'plugin' AND element = 'cache' AND folder = 'system'"; }
        sql "$site" "UPDATE #__extensions SET enabled = 1 WHERE type = 'plugin' AND element = 'cache' AND folder = 'system'"
        variant "Joomla's page cache" cb-bar ours false
        cleanup
    fi
    cleanup() { :; }
fi
finish
