#!/usr/bin/env bash
# Run after offline signing. Never pass keystore files, passwords or private keys.
set -euo pipefail
if [[ $# != 3 || ! $1 =~ ^[0-9]+$ ]]; then
  echo 'Usage: scripts/publish-android.sh RUN_ID app-release-unsigned.apk PinMinder-VERSION.apk' >&2
  exit 2
fi
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
version=$(jq -er .expo.version app.json)
[[ $(basename "$3") == "PinMinder-$version.apk" ]]
apksigner verify --print-certs "$3" | grep -Ex '(Signer #1|V3[.]0 Signer:) certificate SHA-256 digest: 7befe7a6c13444eeb1119c679a38c6fd0060bfe9145198fca38995730289d5b2'
zipalign -c -P 16 4 "$3"
unsigned=$(sha256sum "$2" | cut -d' ' -f1)
signed=$(sha256sum "$3" | cut -d' ' -f1)

# Check the input is an APK for this release before uploading the public delta.
[[ $(basename "$2") == app-release-unsigned.apk ]]
for apk in "$2" "$3"; do
  info=$(aapt2 dump badging "$apk")
  [[ $info == "package: name='io.github.amar402.pinminder' versionCode="*" versionName='$version' "* ]]
  [[ $info != *application-debuggable* ]]
done
build=$(gh api "repos/$repo/actions/runs/$1" --jq 'select(.head_branch=="main" and .path==".github/workflows/android.yml" and .conclusion=="success") | .head_sha')
[[ "$build" =~ ^[0-9a-f]{40}$ ]]
git merge-base --is-ancestor "$build" HEAD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q
cp "$2" "$tmp/base.apk"
git -C "$tmp" add -f base.apk
cp "$3" "$tmp/base.apk"
git -C "$tmp" diff --binary --full-index -- base.apk > "$tmp/signature.patch"
test -s "$tmp/signature.patch"
# Only the public APK difference goes to GitHub. A Git blob needs no branch.
patch=$(gh api "repos/$repo/git/blobs" -F content=@"$tmp/signature.patch" -f encoding=utf-8 --jq .sha)
test "$patch" = "$(git hash-object "$tmp/signature.patch")"
gh workflow run publish.yml --repo "$repo" --ref main \
  -f run_id="$1" -f patch="$patch" -f unsigned="$unsigned" -f signed="$signed"
