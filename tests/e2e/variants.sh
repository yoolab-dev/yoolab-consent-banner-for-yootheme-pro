#!/usr/bin/env bash
# The banner under other settings and beside other plugins: opt-out, Consent Manager off, site-wide popups, a German site,
# a Joomla site in five languages, Polylang, page caches and script optimizers. Installs those plugins from the CMS's own directory (needs the network) and removes them again.
#
# Usage: tests/e2e/variants.sh <site> [variant...]   (after pages.sh)
# shellcheck disable=SC2016,SC2329 # PHP code; functions called by the trap
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
site="$1"
shift
wanted=" $* "

variant() { # <name> <page or address> <ours|native|none> <scripts run without an answer: true|false> [texts as JSON] [language of the page] [address that must know the answer too]
    # Several run at the same time, each in its own browser, until "answers": before the site changes.
    local address="$2" number="${#names[@]}"
    [[ "$address" == http* ]] || address="$(page_url "$site" "$2")"
    names+=("$1")
    "$here/browser.sh" "$site" variant "$(jq -cn --arg url "$address" --arg lang "${6:-}" --arg elsewhere "${7:-}" --arg banner "$3" --argjson ran "$4" --argjson texts "${5:-[]}" '{url: $url, expect: {banner: $banner, ran: $ran}, texts: $texts, lang: $lang, elsewhere: $elsewhere}')" >"$work/$number" 2>&1 &
    jobs[number]=$!
}
answers() { # waits for them and tells what they found
    local number out
    for number in "${!names[@]}"; do
        if wait "${jobs[$number]}"; then
            passed=$((passed + 1))
            out="$(tail -n 1 "$work/$number")"
            echo "PASS $site ${names[$number]}: ${out##*: }"
        else
            failed=1
            printf 'FAIL %s %s\n%s\n' "$site" "${names[$number]}" "$(cat "$work/$number")"
        fi
    done
    names=() jobs=()
}
names=() jobs=()
work="$(mktemp -d)"
want() { [[ "$wanted" == "  " || "$wanted" == *" $1 "* ]]; }
trap '[[ ${#jobs[@]} == 0 ]] || kill "${jobs[@]}" 2>/dev/null || true; cleanup || true; seed "$site"; rm -rf "${work:?}"' EXIT
cleanup() { :; }

if want modes; then
    seed "$site" optout
    variant "opt-out" cb-bar ours true
    # The scripts already run here, so a visitor without a banner has no way to say no.
    variant "opt-out, a class hides our bar" cb-hide-bar native true
    variant "opt-out, a class hides our window" cb-hide-window native true
    variant "opt-out, site code stops our popup" cb-veto native true
    answers
    seed "$site" none
    variant "Consent Manager off" cb-bar none true
    answers
    seed "$site" optin 1
    variant "site-wide popups, on a page without a popup" cb-none ours false
    answers
    seed "$site"
fi

german='["Akzeptieren", "Ablehnen", "Einstellungen verwalten", "Datenschutzerklärung"]'
if want language; then
    if [[ "$site" == wordpress* ]]; then
        cleanup() { wp site switch-language en_US >/dev/null; }
        wp language core install de_DE >/dev/null
        wp site switch-language de_DE >/dev/null
    else
        # Joomla's German pack by name only: English files under the German code.
        cleanup() { sql "$site" "UPDATE #__extensions SET params = JSON_SET(params, '$.site', 'en-GB') WHERE element = 'com_languages'"; }
        docker exec "$lab-$site-1" sh -c 'rm -rf language/de-DE; cp -r language/en-GB language/de-DE; sed -i "s/en-GB/de-DE/g; s/English (en-GB)/German/" language/de-DE/*.xml; chown -R www-data: language/de-DE'
        sql "$site" "DELETE FROM #__extensions WHERE type = 'language' AND element = 'de-DE'; INSERT INTO #__extensions (package_id, name, type, element, folder, client_id, enabled, access, protected, locked, manifest_cache, params, custom_data, ordering, state) VALUES (0, 'German', 'language', 'de-DE', '', 0, 1, 1, 0, 0, '{}', '{}', '', 0, 0); UPDATE #__extensions SET params = JSON_SET(params, '$.site', 'de-DE') WHERE element = 'com_languages'"
    fi
    seed "$site" optin 0 de_DE
    variant "German site, starting layout" cb-bar ours false "$german"
    answers
    cleanup
    cleanup() { :; }
    seed "$site"
fi

if [[ "$site" != wordpress* ]] && want languages; then # one site in five languages at once: Joomla's own packs, its Language Filter, a home page per language
    cleanup() {
        sql "$site" "UPDATE #__extensions SET enabled = 0 WHERE type = 'plugin' AND folder = 'system' AND element IN ('languagefilter', 'cache'); DELETE FROM #__menu WHERE menutype = 'cb-languages'; UPDATE #__content SET language = '*' WHERE alias LIKE 'cb-%'"
        clean_cache "$site"
    }
    seed "$site" # the pages of an older run may lack one
    major=6
    [[ "$site" != joomla54 ]] || major=5
    for tag in de-DE pt-BR it-IT ar-AA; do
        [[ -z "$(sql "$site" "SELECT 1 FROM #__extensions WHERE type = 'package' AND element = 'pkg_$tag'")" ]] || continue
        pack="$here/lab/packages/$major-$tag.zip"
        if [[ ! -f "$pack" ]]; then
            read -r address sum < <(curl -fsSL "https://update.joomla.org/language/details$major/${tag}_details.xml" | python3 -Ic 'import sys, xml.etree.ElementTree as E
number = lambda u: [int(n) for n in u.findtext("version").split(".")]
u = max((u for u in E.fromstring(sys.stdin.read()).iter("update") if u.findtext("version").replace(".", "").isdigit()), key=number) # no betas
print(u.findtext("downloads/downloadurl"), u.findtext("sha256") or "-")')
            fetch "$pack" "$address" "${sum/#-/}"
        fi
        install_zip "$site" "$pack"
    done
    sql "$site" "UPDATE #__languages SET published = 1; UPDATE #__extensions SET enabled = 1 WHERE type = 'plugin' AND folder = 'system' AND element = 'languagefilter'; DELETE FROM #__menu WHERE menutype = 'cb-languages'"
    order=1000
    for language in $(sql "$site" "SELECT lang_code FROM #__languages"); do
        order=$((order + 2))
        sql "$site" "INSERT INTO #__menu (menutype, title, alias, note, path, link, type, published, parent_id, level, component_id, browserNav, access, img, template_style_id, params, lft, rgt, home, language, client_id) SELECT 'cb-languages', '$language', 'home-${language,,}', '', 'home-${language,,}', link, type, 1, 1, 1, component_id, 0, 1, '', 0, '{}', $order, $((order + 1)), 1, '$language', 0 FROM #__menu WHERE home = 1 AND language = '*' AND client_id = 0"
    done
    in_language() { local address; address="$(page_url "$site" "$2")"; echo "${address/index.php/index.php/$(sql "$site" "SELECT sef FROM #__languages WHERE lang_code = '$1'")/}"; } # <tag> <page>
    portuguese='["Aceitar", "Recusar", "Gerenciar configurações"]'
    english='["Accept", "Reject"]'
    all_languages() { # <name> <page> <banner in Italian and Arabic> [more German texts]
        local tag texts banner elsewhere
        for tag in en-GB de-DE pt-BR it-IT ar-AA; do
            banner=ours
            case "$tag" in de-DE) texts="${4:-$german}" ;; pt-BR) texts="$portuguese" ;; it-IT | ar-AA) texts="$english" banner="$3" ;; *) texts="$english" ;; esac
            [[ "$banner" == ours ]] || texts='[]'
            elsewhere="$(in_language "$([[ "$tag" == de-DE ]] && echo pt-BR || echo de-DE)" "$2")"
            variant "$1, $tag" "$(in_language "$tag" "$2")" "$banner" false "$texts" "$tag" "$elsewhere"
        done
        answers
    }
    all_languages "one banner in the page" cb-own-language ours
    sql "$site" "UPDATE #__content SET language = 'de-DE' WHERE alias = 'cb-window'"
    variant "an article in German only" "$(in_language de-DE cb-window)" ours false '["Akzeptieren", "Ablehnen"]' de-DE "$(in_language pt-BR cb-none)"
    answers
    seed "$site" optin languages
    all_languages "one site-wide banner per language" cb-none native '["Cookies auf Deutsch", "Akzeptieren", "Ablehnen"]'
    sql "$site" "UPDATE #__extensions SET enabled = 1 WHERE type = 'plugin' AND element = 'cache' AND folder = 'system'"
    all_languages "one per language, Joomla's page cache" cb-none native '["Cookies auf Deutsch", "Akzeptieren", "Ablehnen"]'
    cleanup
    cleanup() { :; }
    seed "$site"
fi

if [[ "$site" == wordpress* ]] && want polylang; then # an English and a German page on one site, the same popup on both
    cleanup() { wp plugin deactivate polylang >/dev/null; wp plugin delete polylang >/dev/null; wp eval 'foreach (get_terms(["hide_empty" => false]) as $t) { if (in_array($t->taxonomy, ["language", "term_language", "post_translations", "term_translations"], true)) { wp_delete_term($t->term_id, $t->taxonomy); } } delete_option("polylang");' >/dev/null 2>&1 || true; }
    wp language core install de_DE >/dev/null
    wp plugin install polylang --activate >/dev/null
    wp eval 'delete_transient("pll_activation_redirect");' # or it ends the next command of wp-cli, to show its wizard
    wp eval 'foreach ([["English", "en", "en_US"], ["Deutsch", "de", "de_DE"]] as [$name, $slug, $locale]) { PLL()->model->add_language(["name" => $name, "slug" => $slug, "locale" => $locale, "rtl" => 0, "term_group" => 0]); }' >/dev/null
    wp eval 'foreach (["cb-corner" => "en", "cb-window" => "de"] as $page => $language) { pll_set_post_language(get_page_by_path($page)->ID, $language); }' >/dev/null
    variant "Polylang, English page" cb-corner ours false '["Accept", "Reject", "Manage settings"]'
    variant "Polylang, German page" cb-window ours false "$german"
    answers
    cleanup
    cleanup() { :; }
    seed "$site"
fi

if want caches; then
    if [[ "$site" == wordpress* ]]; then
        beside() { # <plugin> <setup, PHP>
            want "$1" || [[ "$wanted" == "  " || "$wanted" == *" caches "* ]] || return 0
            wp plugin install "$1" --activate >/dev/null
            [[ -z "${2:-}" ]] || wp eval "$2" >/dev/null
            variant "$1 $(wp plugin get "$1" --field=version)" cb-bar ours false
            answers
            wp plugin deactivate "$1" >/dev/null
            wp plugin delete "$1" >/dev/null
            docker exec "$lab-$site-1" sh -c 'rm -rf wp-content/cache wp-content/litespeed wp-content/advanced-cache.php wp-content/object-cache.php; sed -i "/WP_CACHE/d" wp-config.php'
        }
        cleanup() { docker exec "$lab-$site-1" sh -c 'rm -rf wp-content/cache wp-content/litespeed wp-content/advanced-cache.php; sed -i "/WP_CACHE/d" wp-config.php'; }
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
        answers
        cleanup
    fi
    cleanup() { :; }
fi
finish "$site variants"
