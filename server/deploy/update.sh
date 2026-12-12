#!/bin/sh
# Pull the latest game from GitHub and restart the server. Run on the VPS:  sudo /opt/ascent-arena/server/deploy/update.sh
# Matches being played are ended by the restart, so run it when nobody is playing.
set -e
cd /opt/ascent-arena
sudo -u arena git pull --ff-only
cd server && sudo -u arena npm ci --omit=dev
systemctl restart ascent-arena
systemctl --no-pager status ascent-arena | head -5
