#!/bin/zsh
# ATOMS Mirror desktop module for macOS. Adds two files to your account and nothing else:
#   ~/Library/Application Support/ATOMS Mirror/host
#   ~/Library/Application Support/Google/Chrome/NativeMessagingHosts/vn.atoms.mirror.json
# No administrator rights, background service or start-up item. To remove it, run with: zsh -s remove
install() {
  set -eu
  local support="$HOME/Library/Application Support"
  local folder="$support/ATOMS Mirror" hosts="${MIRROR_HOSTS:-$support/Google/Chrome/NativeMessagingHosts}"
  if [[ "${1:-}" == remove ]]; then
    rm -f "$folder/host" "$hosts/vn.atoms.mirror.json"
    rmdir "$folder" 2>/dev/null || true
    print 'ATOMS Mirror: removed / đã gỡ.'
    return
  fi
  mkdir -p "$folder" "$hosts"
  cat > "$folder/host" <<'MIRROR_HOST'
__HOST__
MIRROR_HOST
  chmod 755 "$folder/host"
  cat > "$hosts/vn.atoms.mirror.json" <<MIRROR_JSON
{"name":"vn.atoms.mirror","description":"ATOMS Mirror","path":"$folder/host","type":"stdio","allowed_origins":["chrome-extension://__ID__/"]}
MIRROR_JSON
  [[ "$("$folder/host" --check)" == ready ]]
  print '\nATOMS Mirror: ready. Return to the ATOMS page in Chrome.'
  print 'Đã cài xong. Quay lại trang ATOMS trong Chrome.\n'
}
install "$@"
