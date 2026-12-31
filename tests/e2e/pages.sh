#!/usr/bin/env bash
# Installs Builder Popups and the built plugin on one site, creates the pages of the checks and looks at the HTML.
#
# Usage: tests/e2e/pages.sh <wordpress|joomla> [version]   (default version: 0.0.0-dev, from dist/)
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
site="$1"
install_zip "$site" "$(popups_zip "$site")"
install_zip "$site" "$root/dist/$slug-$site-${2:-0.0.0-dev}.zip"
seed "$site"
for name in $(jq -r 'keys[]' "$root/dist/e2e-$site.json"); do
    html="$(curl -s -w '\nstatus=%{http_code}' "$(page_url "$site" "$name")")"
    check "$site $name: answers 200" has "$html" status=200
    check "$site $name: YOOtheme's own banner is in the page, as the way back" has "$html" 'id="consent-banner"'
    check "$site $name: blocked scripts stay out of the page" lacks "$html" "<script>window.labRan"
    if [[ "$name" =~ ^cb-(bar|corner|window|own|veto|timer|swap|hide-.*|long.*)$ ]]; then
        check "$site $name: accept, reject and the script" has "$(grep -c 'data-consent-button="\(accept\|reject\)" data-popups-close' <<<"$html")-$(grep -c 'consentbanner/assets/banner.js' <<<"$html")" 1-1
    fi
done
check "$site: buttons outside a popup print nothing" lacks "$(curl -s "$(page_url "$site" cb-outside)")" 'el-accept'
check "$site: buttons of a popup for members stay out of the page" lacks "$(curl -s "$(page_url "$site" cb-hidden)")" 'el-accept'
check "$site: privacy policy link" has "$(curl -s "$(page_url "$site" cb-bar)")" 'href="/lab-privacy" data-consentbanner-policy'
check "$site: no script without our element" lacks "$(curl -s "$(page_url "$site" cb-none)")" consentbanner/assets/banner.js
finish
