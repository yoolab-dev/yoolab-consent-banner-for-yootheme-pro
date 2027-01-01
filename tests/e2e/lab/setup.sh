#!/usr/bin/env bash
# Starts the e2e lab and installs YOOtheme Pro on its five sites. Safe to run again.
# Needs unzip and yootheme_{wp,j}_<version>.zip, see compose.sh.
#
# Usage: [YOOTHEME_VERSION=5.0.60] [LANE=<n>] tests/e2e/lab/setup.sh   (LANE: a copy, see compose.sh)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

export YOOTHEME_VERSION="${YOOTHEME_VERSION:-5.0.60}"
packages="$(./compose.sh zips)"
host="$([[ -n "${LANE:-}" ]] && echo "127.0.0.$((LANE + 1))" || echo localhost)"
for cms in wp j; do
    if [[ ! -f "$packages/yootheme_${cms}_$YOOTHEME_VERSION.zip" ]]; then
        echo "lab: missing $packages/yootheme_${cms}_$YOOTHEME_VERSION.zip" >&2
        exit 2
    fi
done

wait_for() { # <url>
    for _ in $(seq 60); do
        [[ "$(curl -sL -o /dev/null -w '%{http_code}' "$1")" == 200 ]] && return
        sleep 2
    done
    echo "lab: $1 does not answer" >&2
    exit 2
}

# YOOtheme shows its news once per site, in a window over the whole customizer, and the suite that opens the customizer first
# on a new site loses its clicks to it. One start of the customizer here, as the administrator, and the news count as seen.
open_once() { # <site> <file with the administrator's cookies> <address of the customizer>
    local page
    page="$(curl -s -w '\nstatus=%{http_code}' -b "$2" "$3")"
    rm -f "$2"
    [[ "$page" == *$'\nstatus=200' ]] || { echo "lab: $1: the customizer does not open (${page##*$'\n'}), so its news are still to come" >&2; return 1; }
    [[ "$page" == *'yootheme.styler = {"update":false,'* ]] || { echo "lab: $1: YOOtheme would compile its style in the first browser, see compiled()" >&2; return 1; }
}

# A browser that opens the customizer on a new site also compiles the style and writes the theme's CSS. run.sh has visitors on the
# site at that moment: one got half of the old file and half of the new, and a banner that a class should hide stayed. The CSS
# that YOOtheme ships counts as compiled once it has the name of the style and, without WooCommerce, none of the shop's rules.
compiled() { # <site> <zip of YOOtheme> <its folder css> <the theme's folder on the site> <number of the style>
    local direction
    for direction in '' .rtl; do
        unzip -p "$packages/$2" "$3/theme$direction.css" | sed 's/\.woocommerce/.no-shop/g' | ./compose.sh exec -T -u www-data "$1" sh -c 'cat >"$1"' sh "$4/css/theme.$5$direction.css"
    done
}

wordpress() { # <service> <port> <its wp-cli>
    wp() { ./compose.sh exec -T "$cli" wp "$@" 2>/dev/null; }
    local cli="$3" jar
    wait_for "http://$host:$2/wp-login.php"
    wp core is-installed || wp core install --url="http://$host:$2" --title="Consent Banner Lab" \
        --admin_user=admin --admin_password=yootheme-local-123 --admin_email=admin@example.test --skip-email
    wp theme install /pkg/yootheme_wp.zip --force --activate >/dev/null
    compiled "$1" "yootheme_wp_$YOOTHEME_VERSION.zip" yootheme/css wp-content/themes/yootheme 1
    jar="$(mktemp)"
    curl -s -o /dev/null -c "$jar" -b 'wordpress_test_cookie=WP%20Cookie%20check' -d 'log=admin&pwd=yootheme-local-123&testcookie=1' "http://$host:$2/wp-login.php"
    open_once "$1" "$jar" "http://$host:$2/wp-admin/admin-ajax.php?action=yootheme&yootheme=customizer"
    echo "lab: $1 WordPress $(wp core version), YOOtheme $(wp theme get yootheme --field=version), PHP $(./compose.sh exec -T "$1" php -r 'echo PHP_VERSION;')"
}

joomla() { # <service> <port> <database>
    local prefix style jar admin="http://$host:$2/administrator/index.php"
    sql() { ./compose.sh exec -T db mariadb -uroot -plab-local "$1" -N -e "$2"; }
    wait_for "http://$host:$2/administrator/index.php"
    prefix="$(./compose.sh exec -T "$1" php -r 'include "configuration.php"; echo (new JConfig)->dbprefix;')"
    # The Joomla 6 CLI refuses packages outside the site root.
    ./compose.sh cp "$packages/yootheme_j_$YOOTHEME_VERSION.zip" "$1:/var/www/html/tmp/yootheme_j.zip" 2>/dev/null
    ./compose.sh exec -T "$1" chown www-data:www-data tmp/yootheme_j.zip
    ./compose.sh exec -T -u www-data "$1" php cli/joomla.php extension:install --path=tmp/yootheme_j.zip -n >/dev/null
    ./compose.sh exec -T "$1" rm -f tmp/yootheme_j.zip
    sql "$3" "UPDATE ${prefix}template_styles SET home = IF(template = 'yootheme', '1', '0') WHERE client_id = 0"
    style="$(sql "$3" "SELECT id FROM ${prefix}template_styles WHERE template = 'yootheme' AND home = '1'")"
    compiled "$1" "yootheme_j_$YOOTHEME_VERSION.zip" packages/tpl_template/css templates/yootheme "$style"
    jar="$(mktemp)"
    curl -s -L -o /dev/null -b "$jar" -c "$jar" --data-urlencode username=admin --data-urlencode passwd=yootheme-local-123 -d option=com_login -d task=login \
        -d "$(curl -s -c "$jar" "$admin" | grep -oE 'name="[0-9a-f]{32}"' | head -1 | cut -d'"' -f2)=1" "$admin"
    open_once "$1" "$jar" "$admin?option=com_ajax&templateStyle=$style&p=customizer&format=html"
    echo "lab: $1 $(./compose.sh exec -T -u www-data "$1" php cli/joomla.php --version -n | tr -d '\n'), YOOtheme style $style, PHP $(./compose.sh exec -T "$1" php -r 'echo PHP_VERSION;')"
}

mkdir -p ../../../dist # or Docker creates it for the mount, owned by root, and no build can write into it
./compose.sh up -d --build --wait db >/dev/null 2>&1
./compose.sh exec -T db mariadb -uroot -plab-local -e 'CREATE DATABASE IF NOT EXISTS wordpress86' # Joomla's image makes its own
./compose.sh up -d --build --wait wordpress wp-cli joomla joomla54 wordpress-php86 wp-cli-php86 joomla-php85 >/dev/null 2>&1
pids=()
wordpress wordpress 8990 wp-cli & pids+=($!)
wordpress wordpress-php86 8993 wp-cli-php86 & pids+=($!)
joomla joomla 8991 joomla6 & pids+=($!)
joomla joomla54 8992 joomla54 & pids+=($!)
joomla joomla-php85 8994 joomla85 & pids+=($!)
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit "$failed"
