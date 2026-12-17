#!/bin/sh
# Assemble the static site into _site/: pages and assets plus the data and config they read.
set -e
cd "$(dirname "$0")/.."
rm -rf _site
cp -R site _site
cp -R data config _site/
echo "Built _site/"
