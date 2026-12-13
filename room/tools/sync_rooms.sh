#!/bin/zsh
# Sync the room gallery + data to vm.mwaaa.fr:/data/www/rooms (https://vm.mwaaa.fr/rooms/)
# Usage: room/tools/sync_rooms.sh
# Uses an ssh tar pipe (no local rsync needed). Additive sync: files removed
# locally are not deleted on the server.
set -euo pipefail
DIR="${0:A:h:h}"   # room/
tar czf - -C "$DIR" --exclude 'tools/render_room.html' . | ssh vm 'tar xzf - -C /data/www/rooms'
echo "Synced -> https://vm.mwaaa.fr/rooms/"
