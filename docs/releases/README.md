# Android releases

[Google Play App Bundles and signing backups](../play/README.md)

The app, tests and release workflows live on `main`. Each public release has a Git tag at the exact app build commit. A release branch is unnecessary.

## Run the walkthrough

Choose **Actions → Android walkthrough → Run workflow → main**. The workflow verifies the APK digests from GitHub Releases. Android 13 emulators run the latest APK on a 320 × 568 dp phone and a 1280 × 800 dp tablet with EDGE bandwidth and latency. A third job saves a reminder in the preceding version, installs the latest APK over it and checks the title and retailer.

Download the `screens-*` artifacts from that run for screenshots and logs. Use disposable emulators. The [walkthrough](../../scripts/walk.py) changes display settings and simulates coordinates.

From 0.2.4, the phone and tablet must grant notification permission through the Android prompt, find **PinMinder test alert** in the system notification shade and tap it to reopen the saved reminder. This happens before granting any location permissions. The location flow still uses ADB to grant location access. The retailer check accepts a bounded recovery message if no fix is available. A separate exact-pin check requires **Watching 1 place**. None of these checks measures a [locked physical phone arrival](../testing/README.md).

## Build and sign

1. Update the version in `app.json`, `package.json` and the lockfile. Increase Android's `versionCode` and write `docs/releases/<version>.md`. Merge to `main`. Changes to `app.json` start **Android APK**. For a rebuild, run the workflow manually against `main`.
2. Check that CI and **Android APK** passed for the same commit. Review the `android-dependencies` report. Download the `unsigned-android` artifact from that run, check its GitHub SHA-256 digest and extract it outside the repository. Artifacts expire after three days.
3. On a trusted Linux machine with Android SDK Build Tools 35 or newer, keep the production key outside the checkout and let `apksigner` prompt for the password. Never put the keystore or its password into source control or workflow inputs.

```bash
version=$(jq -r .expo.version app.json)
apk="$ARTIFACT_DIR/PinMinder-$version.apk"
base="$ARTIFACT_DIR/app-release-unsigned.apk"
zipalign -c -P 16 4 "$base"
apksigner sign --ks "$KEYSTORE" --ks-key-alias pinminder --out "$apk" "$base"
apksigner verify --verbose --print-certs "$apk"
zipalign -c -P 16 4 "$apk"
sha256sum "$apk"
```

Set `ARTIFACT_DIR` to the extracted directory and `KEYSTORE` to the secure keystore path before running these commands. Check that the signing certificate SHA-256 is `7befe7a6c13444eeb1119c679a38c6fd0060bfe9145198fca38995730289d5b2`. Changing the signing key prevents in-place updates.

## Publish from main

The next command starts public release checks. Set `RUN_ID` to the numeric **Android APK** run ID. Use an authenticated GitHub CLI with repository write and Actions dispatch access, Git, jq and Android Build Tools on PATH.

```bash
scripts/publish-android.sh "$RUN_ID" "$base" "$apk"
```

The script sends the public difference between the unsigned and signed APKs as a Git blob. The [publish workflow](../../.github/workflows/publish.yml) reconstructs the APK, verifies both SHA-256 hashes and checks the certificate. It tests the signed APK on both screen sizes and checks upgrading from the current release. Only after those jobs pass does it publish the APK and checksum on GitHub Releases. A fresh dispatch may need a new signing patch if the temporary blob or unsigned artifact has expired.

After publication, download the APK and checksum from the release, compare them to the signed file, then update the download links, checksum and upgrade instructions in the [README](../../README.md#install-on-android).

## Release notes

[0.2.0](0.2.0.md) · [0.2.1](0.2.1.md) · [0.2.2](0.2.2.md) · [0.2.3](0.2.3.md) · [0.2.4](0.2.4.md)
