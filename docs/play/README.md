# Publish PinMinder on Google Play

PinMinder uses a personal developer account. Version 0.2.4 has Android version code 7 and package `io.github.amar402.pinminder`. Google Play publication is separate from the APKs on GitHub Releases. [Version 0.2.4 validation record](0.2.4-validation.md)

## Keep the signing identity

The GitHub owner is `myeraWorks`. The installed app keeps the original Android package and iOS bundle identifier `io.github.amar402.pinminder`. Those identifiers are independent of the GitHub username and preserve the existing app identity.

| Credential | Purpose | Recovery |
| --- | --- | --- |
| Original app-signing key, alias `pinminder` | Signs the published GitHub APKs and should be imported into Play App Signing | Restore from your encrypted KeePassXC vault |
| Upload key, alias `pinminder-upload` | Signs bundles submitted to Play | Restore the vault or request an upload-key reset in Play Console |
| KeePassXC vault passphrase | Opens your private backup | Keep independently accessible under your control |

The original app certificate SHA-256 is

```text
7befe7a6c13444eeb1119c679a38c6fd0060bfe9145198fca38995730289d5b2
```

The separate upload certificate SHA-256 is

```text
ba7db5bea8d030e7139212c3b56a0886911fc39fa857ac0821e9667267795905
```

The public [upload certificate](upload-certificate.pem) can be registered with Google. It contains no private key. Keep private keystores, password files and the vault outside the repository and out of public artifacts.

## Back up and test recovery

The private `PinMinder-signing.kdbx` vault contains both keystore attachments, their passwords, aliases and recovery notes. Open it in [KeePassXC](https://keepassxc.org/download/) on your own computer. The master passphrase is the one you chose during setup.

1. Save the vault on your own computer. A file downloaded only inside a shared cloud desktop is still in that cloud environment.
2. Copy it to two USB drives and keep one drive in a separate secure location. Keep your master passphrase independently accessible.
3. Open each copy in KeePassXC. Restore the keystore attachment from each signing entry into a private temporary directory on a trusted computer. Compare the restored keystore's certificate fingerprint with the values above. `keytool -list -v -keystore <restored-file>` asks for its password, which is stored in that vault entry.
4. For a full recovery test, sign a test bundle with the restored upload key and verify the signer. Remove temporary extracted copies after the check. Update all vault copies whenever the upload key changes. Check recovery at least yearly.

A backup is durable only once copies exist outside the cloud workspace. Google App Signing protects Play distribution after enrolment. The original private backup still matters for direct GitHub APK updates.

## Create your Play account and enrol this key

1. Open [Google Play Console](https://play.google.com/console/signup), choose a personal account, pay Google's one-time registration fee and complete the identity and Android-device verification shown in the account. Enable two-step verification and save your Google recovery options.
2. Create an app named PinMinder. Keep package `io.github.amar402.pinminder` when uploading the bundle. Complete the developer profile with your chosen public contact details.
3. Before publishing the first release, open the app's App signing setup. Choose the option to supply an existing signing key. Use the original key whose fingerprint is listed above. Having Google generate a different app-signing key would change compatibility with the existing GitHub APKs.
4. Download PEPK and the encryption public key from that Play Console page. Run the exact export command provided there against the restored original keystore and alias `pinminder`. Enter passwords when prompted. Upload the encrypted export to this Play app. Keep the export private and delete the temporary export after confirmed enrolment.
5. Register the separate upload certificate linked above. If the Console first requires a bundle signed with the original key during setup, complete that enrolment flow before registering the separate upload key. Sign subsequent bundles with the upload key.
6. Verify the Console's app-signing certificate and upload certificate match the two fingerprints above. Keep this verification in your private release records.

Google's [App Signing documentation](https://developer.android.com/studio/publish/app-signing) covers importing an existing key and resetting an upload key. Do not replace the original key to resolve an upload-key error.

## Build and sign the bundle

Changing `app.json` on `main` starts **Android APK and Play bundle**. It can also be run manually against `main`. The workflow audits npm dependencies, prebuilds Android and creates an unsigned APK, an unsigned App Bundle and a native runtime dependency report. Keystores are never present on that runner.

1. Require CI and the Android build to pass for the same app source. Review the dependency report. Download the `unsigned-play-bundle` artifact, verify its GitHub digest and extract `app-release.aab` outside the repository. Artifacts expire after 14 days.
2. Restore the upload keystore and password to private files on a trusted computer. Set their paths, then run from the repository root. Password contents must stay out of command arguments and shell history.

```bash
export PINMINDER_UPLOAD_KEYSTORE=/private/path/pinminder-upload.p12
export PINMINDER_UPLOAD_PASSWORD_FILE=/private/path/upload-password
scripts/sign-play-bundle.sh /private/path/app-release.aab /private/path/PinMinder-0.2.4.aab
java -jar /trusted/path/bundletool.jar validate --bundle=/private/path/PinMinder-0.2.4.aab
```

The signing script requires the expected upload certificate, rejects an already-signed input and writes a SHA-256 checksum. Android signing certificates are self-signed, so JAR tools can report a self-signed certificate or untrusted chain. Verify the signature and the exact registered certificate fingerprint rather than treating those trust-store warnings as a different key. App Bundles use JAR signing. APKs use `apksigner` and the original app-signing key. Upload the signed `.aab` to Play's internal testing track. Internal app sharing can use a different signing certificate, so use the internal testing track for compatibility checks.

For each later release, increase `versionCode` above every value already uploaded to Play or distributed through GitHub. Keep release builds off the debug signing configuration.

## Listing, privacy and testing

The public [privacy policy](https://pinminder-privacy.builtflamingo5.chatgpt.site/privacy/) is also linked from the app. Its source is in `site/privacy/index.html`. It is hosted with Sites because this GitHub connection cannot enable Pages. Update the hosted page whenever the source changes. It must stay public and accessible without signing in.

- Choose a public support email and add it to the listing and policy before submission. No support email has been selected yet. The current policy provides a repository contact route.
- Use real app screenshots and the [store-listing draft](listing.md). Complete the content-rating, audience and ads forms honestly. The app currently has no advertising or user account.
- Complete Data safety from the [data-flow notes](data-safety.md). Local storage alone does not describe the requests to Overpass. Check the final bundled SDKs and their behaviour before certifying the form.
- Declare background location for nearby shopping and errand reminders. Record a short video showing the in-app explanation, permission flow and a real alert while the app is in the background. The permission is central to this feature, and approval is Google's decision.
- Install the Play-delivered build over the previous signed GitHub APK on a physical Android phone. Confirm that reminders and photos survive. Test camera capture, OCR, denied permissions, alerts off and background entry. Check exact pins without a network connection and stores with connectivity.
- Check Play's pre-launch report, supported devices, target API level and native 16 KB page-size compatibility before promoting the release.
- New personal accounts currently require at least 12 testers opted into a closed test continuously for 14 days before applying for production access. Recruit real testers, collect their feedback and address failures before applying. Confirm the current requirement in your Console.

Use [Google's testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) and the Console dashboard as the source of truth. The generated bundle, encrypted backup and passing CI do not mean the app has been published to Google Play.
