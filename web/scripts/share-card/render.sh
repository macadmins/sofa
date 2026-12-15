#!/bin/zsh
# Renders card.html to public/og.png at 1200x630 with headless Chrome.
# Its own profile folder (reused between runs) keeps it from clashing with an open Chrome.
here="${0:A:h}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --allow-file-access-from-files \
  --user-data-dir="${TMPDIR:-/tmp}/sofa-share-card-chrome" \
  --screenshot="$here/../../public/og.png" "file://$here/card.html" 2>/dev/null
