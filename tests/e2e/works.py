#!/usr/bin/env python3
"""Two pages for a load test, which compares them with the plugin off and on (`switch` in lib.sh). Builder Popups stays on.

Usage: python3 tests/e2e/works.py <a site of the lab> <prepare|address>
  prepare: installs Builder Popups and the build in dist/, creates the pages and looks at them (pages.sh)
  address: the two pages, one address per line, on the copy of the lab that LANE names
"""

import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# A visitor who has not answered gets our banner on both: a starting layout, and a popup whose buttons look up every text
# and the privacy policy. cb-none would prove nothing: without our element the plugin adds nothing to a page.
PAGES = ("cb-bar", "cb-own-language")

if len(sys.argv) != 3 or sys.argv[2] not in ("prepare", "address"):
    sys.exit(__doc__)
site, mode = sys.argv[1:]
if mode == "prepare":
    sys.exit(subprocess.run([HERE / "pages.sh", site], check=False).returncode)
for page in PAGES:
    found = subprocess.run(["bash", "-c", 'source "$1" && page_url "$2" "$3"', "bash", HERE / "lib.sh", site, page], capture_output=True, text=True, check=False)
    if not found.stdout.startswith("http"):
        sys.exit(f"works: no pages on {site} yet, run tests/e2e/works.py {site} prepare first")
    print(found.stdout.strip())
