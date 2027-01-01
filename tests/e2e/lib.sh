# shellcheck shell=bash disable=SC2034,SC2016
# Shared by the scripts of this folder. Start the lab first: tests/e2e/lab/setup.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
slug=yoolab-consent-banner-for-yootheme-pro
lab="consentbanner-hardening-lab${LANE:+-$LANE}" # the containers are named after it; LANE: a copy, see lab/compose.sh
host="$([[ -n "${LANE:-}" ]] && echo "127.0.0.$((LANE + 1))" || echo localhost)"
all_sites="wordpress joomla joomla54 wordpress-php86 joomla-php85"
# A name that starts with "wordpress" is a WordPress site, any other a Joomla site. The last two run the newest PHP.
declare -A base=([wordpress]="http://$host:8990" [joomla]="http://$host:8991" [joomla54]="http://$host:8992"
    [wordpress-php86]="http://$host:8993" [joomla-php85]="http://$host:8994")
declare -A database=([wordpress]=wordpress [joomla]=joomla6 [joomla54]=joomla54 [wordpress-php86]=wordpress86 [joomla-php85]=joomla85)
failed=0
passed=0

compose() { "$here/lab/compose.sh" "$@"; }
kind() { if [[ "$1" == wordpress* ]]; then echo wordpress; else echo joomla; fi; } # <site>: the package it takes
folder() { if [[ "$1" == wordpress* ]]; then echo "wp-content/plugins/$slug"; else echo plugins/system/consentbanner; fi; } # <site>: the plugin's own
wp() { wp_on "${site:-wordpress}" "$@"; } # on the site the script works on
wp_on() { docker exec -i "$lab-wp-cli${1#wordpress}-1" wp "${@:2}" 2>/dev/null; } # <site> <arguments>; wp-cli stays on: a new container per command takes a second
prefix() { if [[ "$1" == wordpress* ]]; then echo wp_; else docker exec "$lab-$1-1" php -r 'include "configuration.php"; echo (new JConfig)->dbprefix;'; fi; }
sql() { # <site> [statement]: the statement, or stdin; #__ is the site's prefix
    local statement="${2-}"
    [[ $# -gt 1 ]] || statement="$(cat)"
    docker exec -i "$lab-db-1" mariadb -uroot -plab-local "${database[$1]}" -N <<<"${statement//#__/$(prefix "$1")}"
}
check() { # <name> <command...>: one line per check
    local name="$1"
    shift
    if "$@"; then passed=$((passed + 1)); echo "PASS $name"; else echo "FAIL $name"; failed=1; fi
}
has() { [[ "$1" == *"$2"* ]]; }
lacks() { [[ "$1" != *"$2"* ]]; }
finish() { echo "${1:-checks}: $passed passed, $([[ $failed == 0 ]] && echo "none failed" || echo "with failures")"; exit "$failed"; }

popups_version="${POPUPS_VERSION:-0.11.1}" # another version, a local build for example: put its zips into lab/packages first
popups_zip() { # <site>: the released Builder Popups, in lab/packages (ignored by git)
    local name file
    name="yoolab-builder-popups-for-yootheme-pro-$(kind "$1")-$popups_version.zip"
    file="$here/lab/packages/$name"
    fetch "$file" "https://github.com/yoolab-dev/yoolab-builder-popups-for-yootheme-pro/releases/download/v$popups_version/$name"
    echo "$file"
}
fetch() { # <file> <address> [sha256]: once, also when two sites ask at the same time
    [[ ! -f "$1" ]] || return 0
    mkdir -p "$(dirname "$1")"
    local part
    part="$(mktemp "$1.XXXXXX")"
    curl -fsSL -o "$part" "$2" || { rm -f "$part"; return 1; }
    [[ -z "${3:-}" ]] || sha256sum -c --quiet <<<"$3  $part" || { rm -f "$part"; return 1; }
    chmod 644 "$part" # mktemp makes it private, and the web server in the container has to read it
    mv "$part" "$1"
}
addresses() { echo "$root/dist/e2e-$1${LANE:+-$LANE}.json"; } # <site>: the file {page: address} that seed writes; the copies of the lab share dist/
seed() { # <site> [optin|optout|none] [site-wide popups: 0|1] [locale]: creates the pages and writes their addresses
    local type="${2:-optin}" sitewide="${3:-0}" file
    file="$(addresses "$1")"
    if [[ "$1" == wordpress* ]]; then
        wp_on "$1" eval-file /e2e/seed/wordpress.php "$type" "$sitewide" >"$file"
    else
        docker exec "$lab-$1-1" rm -rf tmp/seed
        docker cp -q "$here/seed" "$lab-$1-1:/var/www/html/tmp/seed"
        docker exec "$lab-$1-1" php tmp/seed/joomla.php "$type" "$sitewide" "${4:-en_GB}" | jq --arg base "${base[$1]}" 'map_values($base + .)' >"$file"
        clean_cache "$1"
    fi
    jq -e length "$file" >/dev/null
}
clean_cache() { # <joomla site>. Then one request: Joomla writes its language cache again, and a request that reads a half-written file of it gets an error page, with or without the plugin
    docker exec -u www-data "$lab-$1-1" php cli/joomla.php cache:clean -n >/dev/null
    curl -sL -o /dev/null "${base[$1]}/"
}
page_url() { jq -r --arg name "$2" '.[$name]' "$(addresses "$1")"; } # <site> <page>
install_zip() { # <site> <zip on this machine>, through the CMS's own installer
    if [[ "$1" == wordpress* ]]; then
        docker cp -q "$2" "$lab-$1-1:/var/www/html/consentbanner-test.zip"
        wp_on "$1" plugin install /var/www/html/consentbanner-test.zip --force --activate >/dev/null
        docker exec "$lab-$1-1" rm -f consentbanner-test.zip
    else
        docker cp -q "$2" "$lab-$1-1:/var/www/html/tmp/plugin.zip"
        docker exec "$lab-$1-1" chown -R www-data: tmp
        docker exec -u www-data "$lab-$1-1" php cli/joomla.php extension:install --path=tmp/plugin.zip -n >/dev/null
    fi
}
switch() { # <site> <on|off> [element]: this plugin, or Builder Popups with "popups"
    local name="${3:-consentbanner}"
    if [[ "$1" == wordpress* ]]; then
        [[ "$name" == consentbanner ]] && name="$slug" || name=yoolab-builder-popups-for-yootheme-pro
        wp_on "$1" plugin "$([[ $2 == on ]] && echo activate || echo deactivate)" "$name" >/dev/null
    else
        sql "$1" "UPDATE #__extensions SET enabled = $([[ $2 == on ]] && echo 1 || echo 0) WHERE element = '$name' AND folder = 'system'"
        docker exec "$lab-$1-1" rm -rf cache/com_plugins cache/_system administrator/cache/com_plugins administrator/cache/_system
    fi
}
runs() { # <site>: the versions under test, for the record of a run
    if [[ "$1" == wordpress* ]]; then
        echo "$1: WordPress $(wp_on "$1" core version), YOOtheme Pro $(wp_on "$1" theme get yootheme --field=version), Builder Popups $(wp_on "$1" plugin get yoolab-builder-popups-for-yootheme-pro --field=version), PHP $(docker exec "$lab-$1-1" php -r 'echo PHP_VERSION;')"
    else
        # shellcheck disable=SC2016 # PHP code
        docker exec "$lab-$1-1" php -r 'define("_JEXEC", 1); require "libraries/src/Version.php";
            echo $argv[1], ": Joomla ", (new Joomla\CMS\Version())->getShortVersion(), ", YOOtheme Pro ", simplexml_load_file("templates/yootheme/templateDetails.xml")->version,
                ", Builder Popups ", simplexml_load_file("plugins/system/popups/popups.xml")->version, ", PHP ", PHP_VERSION, "\n";' "$1"
    fi
}
log_mark() { # <site>: writes a line of its own into the site's log, and prints it
    local line="e2e-$EPOCHSECONDS-$RANDOM$RANDOM$RANDOM"
    # shellcheck disable=SC2016 # sh expands it
    docker exec "$lab-$1-1" sh -c 'echo "$1" >/proc/1/fd/2' sh "$line"
    echo "$line"
}
log_since() { # <site> <that line>: what the web server and PHP logged after it. Docker collects the output with a delay: a second line, written now, shows that nothing is missing
    local end from="${2#e2e-}" text
    end="$(log_mark "$1")"
    for _ in $(seq 200); do
        if text="$(docker logs --since "${from%%-*}" "$lab-$1-1" 2>&1 | awk -v from="$2" -v to="$end" \
            'index($0, to) { end = 1 } start && !end { print } index($0, from) { start = 1 } END { exit !(start && end) }')"; then
            echo "$text"
            [[ "$1" != wordpress* ]] || docker exec "$lab-$1-1" sh -c 'cat wp-content/debug.log 2>/dev/null || true' # a file of its own: empty it first
            return
        fi
        sleep 0.05
    done
    echo "FAIL $1: the log does not show the lines written into it" >&2
    return 1
}
silent() { # <site> <when> <a line of log_mark> [kinds]: since then PHP reported nothing about this plugin (its files, its name).
    # Counted: every kind, or only those named. What PHP says about other code is printed as a note. Only the sites on the
    # newest PHP report everything; the others keep their images' list, without notices and deprecations.
    local said ours kinds="${4:-Deprecated|Notice|Warning|Fatal error|Parse error|Recoverable fatal error}"
    said="$(log_since "$1" "$3" | { grep -oE 'PHP (Deprecated|Notice|Warning|Fatal error|Parse error|Recoverable fatal error):.*' || true; } | sed -E 's/, referer: .*//' | sort | uniq -c | sort -rn)"
    ours="$({ grep -iE 'consent-?banner' || true; } <<<"$said" | { grep -E "PHP ($kinds):" || true; })"
    { grep -viE 'consent-?banner' || true; } <<<"$said" | sed -E "/^\$/d; s/^ *([0-9]+) /note $1 $2, PHP about other code, \\1 times: /"
    check "$1 $2: PHP reports nothing about the plugin" [ -z "$ours" ]
    [[ -z "$ours" ]] || sed -E 's/^ *([0-9]+) /    \1 times: /' <<<"$ours"
}
look_at_files() { # <site> <always|usual>: PHP looks at changed files every 2 s; a script that changes them all the time lets it look at every request.
    # Everything else runs with that default, as real sites do: it counts in the load test and in an update.
    # shellcheck disable=SC2016 # sh expands it
    docker exec "$lab-$1-1" sh -c '
        old="$(cat /proc/1/task/1/children)" ini=/usr/local/etc/php/conf.d/zz-e2e.ini
        if [ "$1" = always ]; then echo opcache.revalidate_freq=0 >"$ini"; else rm -f "$ini"; fi
        apache2ctl graceful 2>/dev/null
        for process in $old; do # done when the last process with the old setting is gone
            n=0
            while [ -d "/proc/$process" ] && [ "$n" -lt 200 ]; do n=$((n + 1)); sleep 0.05; done
        done' sh "$2"
}
side_by_side() { # <script> <sites...>: one job per site, each with its own container, database and browser; the output comes site by site
    local script="$1" out site status=0
    local -A jobs=()
    shift
    out="$(mktemp -d)"
    # Cut off: stops every process of each job, then waits until the site is cleaned up.
    trap 'kill -- "${jobs[@]/#/-}" 2>/dev/null; while kill -0 -- "${jobs[@]/#/-}" 2>/dev/null; do sleep 0.2; done; exit 1' INT TERM
    for site in "$@"; do
        setsid "$script" "$site" </dev/null >"$out/$site" 2>&1 &
        jobs[$site]=$!
    done
    for site in "$@"; do
        wait "${jobs[$site]}" || status=1
        cat "$out/$site"
    done
    rm -rf "${out:?}"
    return "$status"
}
