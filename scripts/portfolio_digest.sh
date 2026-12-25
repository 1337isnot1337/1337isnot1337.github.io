#!/usr/bin/env bash
# One digest for every published file that does not come from the research catalogue.
set -euo pipefail
cd "$(dirname "$0")/../site"
find . -type f ! -path './solved-conjectures/*' ! -path './research-notes/index.html' -print0 |
  LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d ' ' -f 1
