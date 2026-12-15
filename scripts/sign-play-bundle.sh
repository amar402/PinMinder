#!/usr/bin/env bash
# Keep keystores and password files outside this repository.
set -euo pipefail
if [[ $# != 2 ]]; then
  echo 'Usage: scripts/sign-play-bundle.sh INPUT.aab OUTPUT.aab' >&2
  exit 2
fi
: "${PINMINDER_UPLOAD_KEYSTORE:?Set PINMINDER_UPLOAD_KEYSTORE to your private upload keystore}"
: "${PINMINDER_UPLOAD_PASSWORD_FILE:?Set PINMINDER_UPLOAD_PASSWORD_FILE to its private password file}"
[[ -f "$1" && ! -e "$2" ]]
version=$(node -p "require('./app.json').expo.version")
[[ $(basename "$2") == "PinMinder-$version.aab" ]]
signer=(jarsigner)
if ! command -v jarsigner >/dev/null 2>&1; then
  signer=(java --module jdk.jartool/sun.security.tools.jarsigner.Main)
fi
expected='BA:7D:B5:BE:A8:D0:30:E7:13:92:12:C3:B5:6A:08:86:91:1F:C3:9F:A8:57:AC:08:21:E9:66:72:67:79:59:05'
keytool -list -v -alias pinminder-upload -keystore "$PINMINDER_UPLOAD_KEYSTORE" \
  -storepass:file "$PINMINDER_UPLOAD_PASSWORD_FILE" | grep -F "$expected"
if unzip -Z1 "$1" | grep -Eq '^META-INF/[^/]+[.](RSA|DSA|EC|SF)$'; then
  echo 'Input bundle is already signed. Use the unsigned bundle artifact.' >&2
  exit 1
fi
"${signer[@]}" -keystore "$PINMINDER_UPLOAD_KEYSTORE" -storepass:file "$PINMINDER_UPLOAD_PASSWORD_FILE" \
  -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "$2" "$1" pinminder-upload
"${signer[@]}" -verify "$2"
keytool -printcert -jarfile "$2" | grep -F "$expected"
digest=$(sha256sum "$2" | cut -d' ' -f1)
printf '%s  %s\n' "$digest" "$(basename "$2")" > "$2.sha256"
