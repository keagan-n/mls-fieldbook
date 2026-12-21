#!/usr/bin/env bash
# Build the desktop app in this checkout without changing login-shell settings.
set -euo pipefail
cd -- "$(dirname -- "$0")"
root=$PWD
tools=$root/.fieldbook-tools
version=v2026.12.14
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) system=macos-arm64; hash=7c6b84b0b74f7533a48f46bec110ec9166da7fd06c884a62e95e0233cab1bf7c ;;
  Darwin-x86_64) system=macos-x64; hash=856f593295d412f8b611189b2247300f5c4a84668ca60e6974a16587b72610d1 ;;
  Linux-aarch64|Linux-arm64) system=linux-arm64; hash=ccb47c46a9e728ab2fb7943219d8ea42ab290084febd5fe090253d1a6484aba7 ;;
  Linux-x86_64) system=linux-x64; hash=84f22ab67d913ff12e98d6275c0a5aa4d11bcfa6cd2e55deda364982575c336a ;;
  *) echo 'MLS Fieldbook supports macOS and Linux on arm64 or x64.' >&2; exit 1 ;;
esac

node_ok() {
  node -e 'const [major,minor] = process.versions.node.split(".").map(Number); process.exit((major===22 && minor>=13)||major===24||major>=26 ? 0 : 1)' &&
    npm --version >/dev/null
}
python_ok() { python3 -c 'import sys; sys.exit(sys.version_info < (3,11))'; }
verify() {
  local result
  if command -v sha256sum >/dev/null; then result=$(sha256sum "$1") || return 1
  else result=$(shasum -a 256 "$1") || return 1; fi
  [[ ${result%% *} == "$hash" ]]
}
needs=()
if ! node_ok 2>/dev/null; then needs+=(node@24); fi
if ! python_ok 2>/dev/null; then needs+=(python@3.13); fi
if [[ -n "${needs[*]:-}" ]]; then
  echo "Setting up ${needs[*]} locally..."
  mkdir -p "$tools"
  cd "$tools"
  mise="$tools/mise"
  if [[ ! -f $mise ]] || ! verify "$mise"; then
    file=$(mktemp "$tools/mise.XXXXXXXX")
    trap 'rm -f -- "$file"' EXIT
    curl -fSL --retry 2 --proto '=https' --proto-redir '=https' \
      "https://github.com/jdx/mise/releases/download/$version/mise-$version-$system" -o "$file"
    verify "$file" || { echo 'mise checksum mismatch. Stopping.' >&2; exit 1; }
    chmod 755 "$file"
    mv -f -- "$file" "$mise"
    trap - EXIT
  fi
  export MISE_DATA_DIR="$tools/data" MISE_CACHE_DIR="$tools/cache" MISE_CONFIG_DIR="$tools/config" MISE_STATE_DIR="$tools/state"
  export MISE_PYTHON_COMPILE=false MISE_NODE_COMPILE=false MISE_NODE_VERIFY=true MISE_NODE_GPG_VERIFY=true MISE_PYTHON_GITHUB_ATTESTATIONS=true
  for spec in "${needs[@]}"; do
    "$mise" install "$spec"
    prefix=$("$mise" where "$spec")
    export PATH="$prefix/bin:$PATH"
  done
  cd "$root"
fi
node_ok || { echo 'Node or npm unavailable.' >&2; exit 1; }
python_ok || { echo 'Python 3.11+ unavailable.' >&2; exit 1; }
echo "Building MLS Fieldbook with Node $(node -v) and $(python3 -V)..."
npm ci --include=dev
npm run build
npm --prefix desktop ci --include=dev --ignore-scripts
npm --prefix desktop run package -- --local
target="$root/release/MLS Fieldbook-$(node -p 'process.platform+"-"+process.arch')"
echo "Built in $target"
if [[ $system == macos-* ]]; then
  open "$target/MLS Fieldbook.app"
elif [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
  "$target/MLS Fieldbook" &
else
  echo 'Open MLS Fieldbook in a desktop session.'
fi
