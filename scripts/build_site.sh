#!/bin/sh
# Assemble the static site into _site/: pages and assets plus the data and config they read.
# Scripts and styles get a content hash in their URLs (?v=...), so a browser can never pair a
# cached old module with a newer one that imports from it.
set -e
cd "$(dirname "$0")/.."
rm -rf _site
cp -R site _site
cp -R data config _site/
V=$(cat site/assets/* site/*.html | shasum | cut -c1-10)
export V
perl -pi -e 's{(from\s+"\./[\w.-]+\.js)"}{$1?v=$ENV{V}"}g' _site/assets/*.js
perl -pi -e 's{((?:src|href)="assets/[\w.-]+\.(?:js|css))"}{$1?v=$ENV{V}"}g' _site/*.html
echo "Built _site/ (version $V)"
