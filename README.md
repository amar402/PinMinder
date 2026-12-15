# PinMinder

**“Remind me to buy an HDMI cable when I pass an electronics shop.”**

PinMinder uses OpenStreetMap to find nearby stores. Choose a store type, any branch of a retailer like Walmart, or one exact pin for an errand like returning a library book.

**[Download the Android APK · 0.2.4](https://github.com/myeraWorks/PinMinder/releases/download/v0.2.4/PinMinder-0.2.4.apk)** · [Install and use](#install-on-android) · [iPhone and iPad](#iphone-and-ipad) · [Run from source](#build-from-source) · [Test on a phone](docs/testing/README.md)

**No account required.** Reminders, photos and pins stay encrypted on your phone. Exact pins work offline. Store searches send a rounded area and store filters to Overpass, which sees your IP address. [Privacy details](#privacy--security)

**Experimental.** iOS requires a developer build. Locked-screen arrivals, camera capture and OCR still need physical-device verification.

| Save an errand | Check the test alert | Tap to reopen |
| --- | --- | --- |
| <img src="docs/android-0.2.4/320x568/06-home.png" alt="An active reminder to buy a navy fleece pullover at Walmart" width="220"> | <img src="docs/android-0.2.4/320x568/07-notification.png" alt="Android notification shade showing a PinMinder test alert with no shopping details" width="220"> | <img src="docs/android-0.2.4/320x568/07-opened.png" alt="The same pullover reminder reopened from the notification" width="220"> |

[Android emulator walkthrough](docs/android-0.2.4/README.md) · [What changed in 0.2.4](docs/releases/0.2.4.md)

## Try it without leaving home

1. Tap **Add reminder**, enter an item, select a retailer and tap **Save reminder**. Leave nearby alerts off.
2. Open the item, tap **Send test alert** and allow notifications. Close the item.
3. Tap **PinMinder test alert** in your notification list. It should reopen that item. This checks notification delivery without using location or starting the reminder’s cooldown.

To check an actual arrival, [test a 500 m pin with your screen locked](docs/testing/README.md#2-test-one-arrival-with-the-screen-locked).

## Where the code lives

| Question | Start here |
| --- | --- |
| How does a store match my reminder? | [Retailer and category matching](src/engine/places.ts) · [OpenStreetMap tags](src/config/osm-taxonomy.json) · [Opening hours and speed](src/engine/eligibility.ts) |
| What happens when I arrive? | [Region registration](src/engine/geofenceManager.ts) · [Entry and cooldown](src/engine/geofenceTask.ts) · [Notifications](src/engine/alerts.ts) |
| What stays on the phone? | [SQLCipher key and storage](src/db/database.ts) · [Spatial index](src/db/migrations/spatial.ts) · [Store requests](src/engine/overpassClient.ts) |
| How does an item get saved? | [Capture screen](src/screens/CaptureScreen.tsx) · [Price tag and link parsing](src/components/product.ts) · [List and detail screens](App.tsx) |

From a checkout with [Node.js and npm](#prerequisites), run the matching and geofencing tests. These use local fixtures, in-memory SQLite and mocked native services. [Build the native app](#build-from-source) to try the phone experience.

```sh
npm ci
npm test -- tests/places.test.ts tests/geofencing.test.ts
```

## Install on Android

<a href="https://github.com/myeraWorks/PinMinder/releases/latest"><img align="right" width="150" alt="QR code for the latest PinMinder release on GitHub" src="docs/testing/android-release.png"></a>

**[Download PinMinder 0.2.4 APK](https://github.com/myeraWorks/PinMinder/releases/download/v0.2.4/PinMinder-0.2.4.apk)** · [Release notes](https://github.com/myeraWorks/PinMinder/releases/tag/v0.2.4) · [SHA-256 checksum](https://github.com/myeraWorks/PinMinder/releases/download/v0.2.4/PinMinder-0.2.4.apk.sha256)

Android 7.0 or newer · 69 MiB · ARM64, ARMv7 and x86-64. The APK runs on its own.

Reading on a computer? Scan the QR code with your phone to open the [latest GitHub release](https://github.com/myeraWorks/PinMinder/releases/latest).

1. Open the download link on your Android phone. If you use the release page, choose the **.apk** under **Assets**.
2. Open the file from **Downloads**. If Android asks for permission, tap **Settings**, enable **Allow from this source** for the browser or file manager you used, then go back. Keep Play Protect enabled.
3. Tap **Install** or **Update**, then **Open**. If you allowed installs from this source, you can turn that permission off again under **Settings → Apps → Special app access → Install unknown apps**. Menu names vary by device.

**Updating from 0.2.0–0.2.3?** Install over the official APK to keep your reminders. If Android reports a signature conflict, check whether the old app was a development build. Uninstalling deletes the local list and photos.

<details>
<summary>Verify the APK before installing</summary>

The SHA-256 of <code>PinMinder-0.2.4.apk</code> is

```text
d77bb47b8cd554b4ff67b5797b0d1e3eae8ea1afc52074fd7798f3e690a3edcb
```

Run `sha256sum PinMinder-0.2.4.apk` on Linux, `shasum -a 256 PinMinder-0.2.4.apk` on macOS or `Get-FileHash .\PinMinder-0.2.4.apk -Algorithm SHA256` in PowerShell. If the result differs, discard the file and download it again from GitHub Releases.

</details>

### How to use PinMinder on Android

1. Tap **Add reminder**. Type an item, or tap **Scan price tag** and check the suggested title and notes. To save a product from another app, choose **Share → PinMinder**. Add a title if you shared only a link.
2. In the **0.2.4 APK**, choose **Retailer**, **Store type** or **Exact pin**. In a **current source build**, choose **Store chain**, **Store type** or **One spot**. For a first walk, enter the coordinates of a public destination over 800 m away under **Exact pin** or **One spot → Enter a spot manually**. Tap **Save reminder**.
3. Switch on nearby alerts at the top of the list. Read the location explanation and choose **Continue**, or **Not now** to leave alerts off. Allow notifications and precise location. In **Settings → Apps → PinMinder → Permissions → Location**, choose **Allow all the time**. Return to the app and turn the switch on again if needed.
4. Check for **Watching 1 place** with a single pin. If location is unavailable, turn on device location and tap **Refresh** (the circular arrow in 0.2.4). A new retailer or store search needs internet access.
5. Lock your phone and walk into the 500 m pin area. Android can delay the alert. Tap the notification, open the item and choose **Mark complete**. To put it back on the list, go to **Completed**, select it and tap **Reopen reminder**.

## iPhone and iPad

There is no public TestFlight or App Store build yet. The APK is for Android only. To install on a physical iPhone or iPad, use a Mac with Xcode, CocoaPods and an Apple development team that supports App Groups.

1. Follow [Build from source](#build-from-source) through `npm ci`. Connect and trust your device. Enable **Developer Mode** in **Settings → Privacy & Security** if prompted.
2. Run `npx expo prebuild --platform ios`. Open the generated `.xcworkspace` in Xcode. Under **Signing & Capabilities**, choose the same team for PinMinder and its share extension. Both need the same registered App Group. If your team needs a unique bundle identifier, change `expo.ios.bundleIdentifier` in `app.json` before prebuilding. The default group is `group.<bundle identifier>`.
3. Run `npm run ios -- --device`, select your device and keep Metro running. On later development sessions, run `npm start` and open the development build. Expo Go lacks the native modules this app needs.

### How to use PinMinder on iOS

1. Open PinMinder and tap **Add reminder**. Enter an item or choose **Scan price tag** and allow camera access. From Safari, you can also use **Share → PinMinder**. Look under **More** if it is hidden. Check the title before saving.
2. Choose **Store chain**, **Store type** or **One spot**. For a first walk, choose **One spot → Enter a spot manually**, enter the coordinates of a public destination over 800 m away and tap **Save reminder**.
3. Turn on nearby alerts, read the location explanation and choose **Continue**, then allow notifications. In **Settings → Privacy & Security → Location Services → PinMinder**, turn on **Precise Location** and choose **Always**. If iOS first offers **While Using the App**, grant it and complete the background request when prompted. Return to PinMinder and check the switch and place count.
4. Lock your phone and walk into the 500 m pin area with the app in the background. Keep the app installed and avoid force-quitting it during the test. Tap the alert and choose **Mark complete**. To restore the reminder, open **Completed**, select the item and tap **Reopen reminder**.

On both platforms you can save reminders with alerts off. Exact pins work offline. In 0.2.4, each reminder can alert once every 24 hours. Use **Open settings** to fix a permission error, then refresh or switch alerts on again. [Report a device test](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml)

## Build from source

### Prerequisites

Use Node.js 24.3+ in the 24.x line, or Node.js 26+, with npm. Android development requires the Android SDK and a JDK. For iOS, use macOS with Xcode and CocoaPods. SQLCipher and background geofencing require a **native development build**. [Expo local development setup](https://docs.expo.dev/guides/local-app-development/)

### Developer setup

1. Clone the repository and install its locked dependencies.

   ```bash
   git clone https://github.com/myeraWorks/PinMinder.git
   cd PinMinder
   npm ci
   ```

2. Rebuild native projects after upgrading from the original version. For a clean checkout the commands below generate them automatically. For existing generated projects, preserve any manual native changes before regenerating with `npx expo prebuild --clean`. Local iOS signing needs the app group `group.io.github.amar402.pinminder` on the app and share extension.

   Build and run the app for your platform. Each command starts Metro and lets you select a device.

   ```bash
   npm run android -- --device
   # Or on macOS
   npm run ios -- --device
   ```

3. Tap **Add reminder**. Enter an item and choose **One spot**. Tap **Enter a spot manually** to enter coordinates offline or **Use current location** to fill them in. Tap **Save reminder**.

4. Turn on the nearby alerts switch and grant notifications and background location access. Choose **Always** on iOS or **Allow all the time** on Android. On later development sessions, run `npm start` and open the installed app.

To use your own Overpass server, set `EXPO_PUBLIC_OVERPASS_URL` to its HTTPS interpreter URL before starting Metro or building the app.

## Features

| Feature | How it works |
| --- | --- |
| Quick capture | Save a title, reference photo, product URL, and notes for a price, size or SKU. |
| Retailer, store type or exact pin | Enter a chain name, choose a category, or enter coordinates. A one-time location fix can fill in a pin. |
| Nearby alerts | The OS monitors 500 m regions, reduced to 200 m for stores when walking at registration. Tap a single-item notification to see the photo and notes. Mark the errand complete or reopen it later. |
| Dynamic store cache | For store searches, leaving a 5 km anchor prompts a lookup in a roughly 10 km-wide search box. PinMinder registers up to 15 matching places alongside the anchor and caches successful lookups for 30 days. |
| Offline use | With only exact pins active, up to 15 distinct pins register without waiting for a location fix. Larger lists need a fix to rank places. While disconnected, retailer and category reminders can use previously cached stores until their entries expire. |

**Watching 1 place** means the app requested monitoring from the OS. Device settings and background restrictions can delay or prevent delivery.

## Smarter reminders

**Repeat visits in source builds.** When you create or open a reminder, use **Minimum time between arrival alerts** to choose **1 hour**, **24 hours** (the default) or **7 days**. If you change the interval, the app counts it from the last arrival alert. The next eligible visit after that wait can trigger another alert.

**Several reminders at one place.** A single arrival can produce one notification for all eligible reminders there. Tap a grouped alert to open the active list. Each reminder keeps its own cooldown. In current source builds, a scheduling failure restores the previous alert times.

**Store entries.** Before starting a reminder's cooldown, PinMinder checks cached OSM `opening_hours` against device local time. It understands weekly day lists and ranges, split shifts, overnight intervals, `24/7` and `off`. Missing or unsupported schedules such as public holidays allow the alert. Store data may be stale, and the phone's time zone may differ near a border.

A cached fix up to 30 seconds old with accuracy within 100 m suppresses store alerts above 20 km/h. A speed of 0.5–2 m/s at region registration selects the walking radius. This estimate uses no continuous polling or motion permissions. Unknown speeds allow alerts. A skipped entry needs another crossing to alert. Exact pins ignore both filters.

**Capture.** Share text or a web URL to PinMinder, or choose **Scan price tag** in a new reminder. Review the suggested title and notes (including visible price, SKU and brand), choose a target and save. Shared URLs are never fetched for previews. A bare URL needs a title. Apple Vision and Android ML Kit process images locally. Android may need an initial model download via Google Play services. Manual entry remains available.

**Spatial lookup.** A SQLite R-tree inside the encrypted database narrows the cache to overlapping search boxes before exact coordinate checks, target matching and distance ranking. Insert, move and delete triggers keep it current. The version 2 migration indexes existing stores and invalidates lookup coverage so hours can refresh. Region entry still uses a direct OSM ID lookup.

## Tech Stack

| Layer | Implementation |
| --- | --- |
| Mobile app | React Native, Expo and TypeScript |
| Local storage | `expo-sqlite` with SQLCipher, Drizzle ORM and `expo-secure-store` |
| Native monitoring | `expo-location` and `expo-task-manager` |
| Local notifications | `expo-notifications` |
| Store data | OpenStreetMap via Overpass, with an optional self-hosted HTTPS endpoint |
| Tests | Jest, an in-memory SQLite database and mocked native location events |

```mermaid
flowchart LR
  A[Reminder and photo] --> B[(Encrypted SQLite)]
  B --> C[Match pins and shops]
  O[Overpass] -->|Nearby shops| B
  C --> D[Up to 15 places]
  D -->|Place entry| E[Local notification]
  C -->|Store searches or more than 15 pins| F[5 km anchor]
  F -->|Anchor exit| C
```

## Google Play preparation

PinMinder is not on Google Play yet. The [Play preparation guide](docs/play/README.md) covers the Android App Bundle, signing keys, closed testing and the remaining submission steps. [Store listing draft](docs/play/listing.md) · [Privacy policy](https://pinminder-privacy.builtflamingo5.chatgpt.site/privacy/)

## Roadmap

[Release history](docs/releases/README.md#release-notes) · [Android walkthrough](docs/android-0.2.4/README.md)

- Verify locked-screen arrivals, permission recovery, camera and OCR on physical Android and iOS devices. [Contribute a test](docs/testing/README.md)
- Explore a two-minute in-store delay.
- Evaluate mall grouping and JSON import and export.

## Contributing

[Report a phone test](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml) · [Run the Android walkthrough or publish a signed release](docs/releases/README.md)

To add regional chains or store types, edit `src/config/osm-taxonomy.json` and include a public example of the OSM tags. For changes to geofencing, describe the route, permissions and expected notification. Use public test coordinates in issues. [Open issues](https://github.com/myeraWorks/PinMinder/issues) · [Contribution and device-testing guide](CONTRIBUTING.md)

Run the same checks as CI before opening a pull request.

```bash
npm run lint
npm run typecheck
npm test
npx expo export --platform ios --platform android
```

## Privacy & Security

PinMinder stores the shopping list, photos, exact pins and store cache in an encrypted database on the phone. Exact-pin monitoring works without a store-data request. When nearby alerts use a retailer or category, the Overpass operator receives a search area centered on coordinates rounded to 0.01°, the store filters and the network IP address. The OS handles region monitoring and displays generic notification text. [Public privacy policy](https://pinminder-privacy.builtflamingo5.chatgpt.site/privacy/) [Storage details and vulnerability reporting](SECURITY.md)

## License

PinMinder code is distributed under the MIT License. Store data is © OpenStreetMap contributors and available under the Open Database License. [MIT License](LICENSE) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)
