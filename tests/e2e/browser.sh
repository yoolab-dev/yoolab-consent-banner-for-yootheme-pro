#!/usr/bin/env bash
# One set of steps in a browser without a window, on one site: as a visitor (visitor.js), as an editor who builds a banner
# (editor.js), with the keyboard and axe-core (a11y.e2e.js), or one page in one state (variant.js, for variants.sh).
# Run after pages.sh, which installs the plugin, creates the pages and writes their addresses.
#
# Usage: [BROWSER=chrome|firefox|webkit] tests/e2e/browser.sh <site> <visitor|editor>
#        tests/e2e/browser.sh <site> a11y <without|with> <file>   "without" writes what it saw to the file, "with" compares with it
#        tests/e2e/browser.sh <site> variant <json>
# Needs playwright-cli (PLAYWRIGHT_CLI overrides its path). SHOT_DIR=<folder> keeps a picture of the page at the end.
# Ends with 75 when Chrome lost files of the site to a change in this machine's network, three times (editor: once; run.sh repeats it).
set -euo pipefail
# shellcheck source=tests/e2e/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
cli="${PLAYWRIGHT_CLI:-playwright-cli}"
site="${1:-}" steps="${2:-}"
[[ -n "$site" && -n "${base[$site]:-}" && "$steps" =~ ^(visitor|editor|a11y|variant)$ ]] || { sed -n '6,9p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
pages="$(addresses "$site")"
[[ -f "$pages" ]] || { echo "browser: run pages.sh $site first" >&2; exit 2; }
session="consent-banner${LANE:+-$LANE}-$$" # its own, so the sites can be tested at the same time
work="$(mktemp -d)"
trap '(cd "$root" && "$cli" -s="$session" close >/dev/null 2>&1) || true; rm -rf "${work:?}"' EXIT
mkdir -p "$root/.playwright" # the nearest one scopes the session: other projects' browsers stay out of reach
cd "$root"

editor() { # <address of the page>: login form and editor address, as JSON
    if [[ "$site" == wordpress* ]]; then
        jq -cn --arg url "$1" --arg base "${base[$site]}" '{login: {url: ($base + "/wp-login.php"), user: "#user_login", password: "#user_pass", submit: "#wp-submit"},
            editor: ($base + "/wp-admin/admin-ajax.php?action=yootheme&yootheme=customizer&site=" + ($url | @uri)), publicUrl: $url}'
        return
    fi
    local style # the welcome tour redirects out of the editor
    style="$(sql "$site" "UPDATE #__guidedtours SET published = 0; SELECT id FROM #__template_styles WHERE template = 'yootheme' AND home = '1'")"
    jq -cn --arg url "$1" --arg base "${base[$site]}/administrator/" --arg style "$style" '{login: {url: $base, user: "#mod-login-username", password: "#mod-login-password", submit: "#btn-login-submit"},
        editor: ($base + "index.php?option=com_ajax&templateStyle=" + $style + "&p=customizer&format=html&site=" + ($url | @uri)), publicUrl: $url}'
}
label="$site $steps" file="$steps.js"
case "$steps" in
    visitor) data="$(jq -c '{urls: .}' "$pages")" ;;
    editor) data="$(editor "$(page_url "$site" cb-editor)")" ;;
    variant) data="$3" ;;
    a11y)
        mode="$3" seen="$4" file=a11y.e2e.js label="$site a11y, $3 the plugin"
        [[ -f node_modules/axe-core/axe.min.js ]] || { echo "browser: node_modules/axe-core/axe.min.js is missing, run: npm ci" >&2; exit 2; }
        data="$(jq -c --arg mode "$mode" --arg wanted "${BROWSER:-chrome}" --slurpfile before <([[ $mode == without ]] || cat "$seen") '{urls: ., mode: $mode, wanted: $wanted, before: $before[0]}' "$pages")"
        ;;
esac

# Chrome gives up every request that still waits for a connection (net::ERR_NETWORK_CHANGED) when a network address appears or
# disappears on this machine, and one does whenever any Docker container starts or stops. A page that lost a file of the site
# this way proves nothing, pass or fail: that run is void and is made again. No other failure is repeated.
# shellcheck disable=SC2016 # the ${...} below is JavaScript, not shell
DATA="$data" SITE="${base[$site]}" node -e '
  const fs = require("fs");
  const steps = fs.readFileSync(process.argv[1], "utf8").replace("= __DATA__;", () => `= ${process.env.DATA};`);
  fs.writeFileSync(process.argv[2], `async page => {
  const dropped = [], browser = page.context().browser();
  const watch = context => {
    context.on("requestfailed", request => {
      if (request.failure()?.errorText === "net::ERR_NETWORK_CHANGED" && request.url().startsWith(${JSON.stringify(process.env.SITE)})) dropped.push(request.url());
    });
    return context;
  };
  watch(page.context());
  browser.newContext = async options => watch(await Object.getPrototypeOf(browser).newContext.call(browser, options)); // the steps open contexts of their own
  const test =
${steps}
  ;
  let result, error;
  try { result = await test(page); } catch (thrown) { error = thrown; } finally { delete browser.newContext; }
  if (dropped.length) throw new Error("NETWORK CHANGED: Chrome dropped " + dropped.length + " requests, the first " + dropped[0]);
  if (error) throw error;
  return JSON.stringify(result);
}`);' "$here/$file" "$work/steps.js"

for try in 1 2 3; do
    "$cli" -s="$session" open about:blank >/dev/null
    # Steps that throw: playwright-cli says it in its output and ends with 0, its stand-in for Firefox and WebKit ends with 1.
    # Either way the output is read below.
    "$cli" -s="$session" --raw run-code --filename="$work/steps.js" >"$work/out" 2>&1 || true
    void="$(grep -m1 -oE 'NETWORK CHANGED: Chrome dropped [0-9]+ .*' "$work/out" || true)"
    [[ -n "$void" ]] || break
    "$cli" -s="$session" close >/dev/null 2>&1 || true
    echo "$label: void. ${void:17:200}"
    [[ "$steps" != editor && $try != 3 ]] || exit 75
done
[[ -z "${SHOT_DIR:-}" ]] || "$cli" -s="$session" screenshot --filename="$SHOT_DIR/$site-$steps.png" >/dev/null 2>&1 || true

# The answer: the names of the checks that passed, with notes that are told and not counted, or the error with everything that failed.
# shellcheck disable=SC2016 # the ${...} below is JavaScript, not shell
SEEN="$([[ "$steps ${mode:-}" == "a11y without" ]] && echo "$seen")" LABEL="$label" node -e '
  const fs = require("fs"), raw = fs.readFileSync(process.argv[1], "utf8").trim();
  let answer;
  try { answer = JSON.parse(raw); if (typeof answer === "string") answer = JSON.parse(answer); } catch { answer = null; }
  if (!answer) { console.log(`${process.env.LABEL}: FAIL\n${raw.slice(0, 12000)}`); process.exit(1); }
  const { done, notes = [], failed = [], seen } = Array.isArray(answer) ? { done: answer } : answer;
  if (process.env.SEEN && seen) fs.writeFileSync(process.env.SEEN, JSON.stringify(seen));
  for (const note of notes) console.log(`note ${note}`);
  for (const name of failed) console.log(name);
  if (process.env.VERBOSE) for (const name of done) console.log(`PASS ${name}`);
  console.log(`${process.env.LABEL}: ${done.length} passed${failed.length ? `, ${failed.length} FAILED` : ""}`);
  process.exit(failed.length || !done.length ? 1 : 0);
' "$work/out"
