# PinMinder 📍

**Your personal shopping & errand radar -> triggered by where you are, not a clock.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Built with Expo](https://img.shields.io/badge/Expo-React%20Native%20%7C%20TypeScript-000020.svg)](https://expo.dev)
[![Map Data: OpenStreetMap](https://img.shields.io/badge/Powered%20by-OpenStreetMap-7EBC6F.svg)](https://www.openstreetmap.org)
[![Privacy: 100% Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-success.svg)](#privacy--security)

[Download the Android APK](https://github.com/amar402/PinMinder/releases/download/v0.2.1/PinMinder-0.2.1.apk) · [Installation steps](#install-on-android) · [iPhone and iPad](#iphone-and-ipad) · [Before and after](docs/android-0.2.1/README.md)

> **Stop setting 5:00 PM alarms for errands you only run when you're in the neighborhood.**

Spot a pullover jacket, a gift, or a household item you want? Snap a photo, jot down your size and target price, and bind it to **any branch of a retailer** (like *Walmart* or *Best Buy*) or an **entire store category** (like *Clothing* or *Electronics*). 

The next time you walk past—or step inside—a matching store, **PinMinder** nudges you with the photo, notes, and price right when it matters.

* 🎯 **Chain & Category Geofencing:** No more pinning one street address. Match *any* store in a chain or category nationwide.
* 🧠 **Anti-Spam Smart Triggers:** Filters out highway drive-bys, verifies in-store dwell time, and respects cooldowns.
* 🔒 **100% Local-First & Encrypted:** Photos, coordinates, and lists never leave your device. Powered by OpenStreetMap with zero cloud accounts or paid API keys.

## Install on Android

**[Download PinMinder 0.2.1 APK](https://github.com/amar402/PinMinder/releases/download/v0.2.1/PinMinder-0.2.1.apk)** · [Release notes](https://github.com/amar402/PinMinder/releases/tag/v0.2.1) · [SHA-256 checksum](https://github.com/amar402/PinMinder/releases/download/v0.2.1/PinMinder-0.2.1.apk.sha256)

Android 7.0 or newer · 69 MiB · ARM64, ARMv7 and x86-64. The APK runs on its own without Expo Go, a computer or a PinMinder account.

1. Open the download link on your Android phone. If you use the release page, choose **PinMinder-0.2.1.apk** under **Assets**.
2. Open the file from **Downloads**. If Android asks for permission, tap **Settings**, enable **Allow from this source** for the browser or file manager you used, then go back. Keep Play Protect enabled.
3. Tap **Install** or **Update**, then **Open**. If you allowed installs from this source, you can turn that permission off again under **Settings → Apps → Special app access → Install unknown apps**. Menu names vary by device.

**Updating from 0.2.0?** Install over the official APK to keep your reminders. If Android reports a signature conflict, check whether the old app was a development build. Uninstalling deletes the local list and photos.

<details>
<summary>Verify the APK before installing</summary>

The SHA-256 of <code>PinMinder-0.2.1.apk</code> is

```text
c01dcee4b2d7cababcb48a790f43a932f87dcaa230ec0b987de4048167a175aa
```

Run `sha256sum PinMinder-0.2.1.apk` on Linux, `shasum -a 256 PinMinder-0.2.1.apk` on macOS or `Get-FileHash .\PinMinder-0.2.1.apk -Algorithm SHA256` in PowerShell. If the result differs, discard the file and download it again from GitHub Releases.

</details>

### Try your first reminder

1. Tap **Add reminder**, enter an item, then choose **Exact pin**. Enter coordinates or tap **Use current location**. Tap **Save reminder**.
2. Turn on the switch beside **Nearby alerts**. Allow notifications and precise location. For alerts while the app is closed, open **Settings → Apps → PinMinder → Permissions → Location** and choose **Allow all the time**. Return to PinMinder and check that the switch is on.
3. Leave the 500 m area around your pin and return. Android can delay alerts. Tap the notification to see the reminder. Once it fires, it has a 24-hour cooldown.

You can save reminders with alerts off. Camera access is only needed for photos and tag scans. Exact pins work offline. Looking up stores sends a rounded search area and store filters to Overpass. [How location data is used](#privacy--security)

### iPhone and iPad

The APK works only on Android. There’s no public TestFlight or App Store build yet. To install from source on a Mac, follow [Build from source](#build-from-source) and use the iOS command.

## Features

| Feature | How it works |
| --- | --- |
| Quick capture | Save a title, reference photo, product URL, and notes for a price, size or SKU. |
| Retailer, store type or exact pin | Enter a chain name, choose a category, or enter coordinates. A one-time location fix can fill in a pin. |
| Nearby alerts | The OS monitors 500 m regions, reduced to 200 m for stores when walking at registration. Tap a single-item notification to see the photo and notes. Mark the errand complete or reopen it later. |
| Dynamic store cache | Leaving a 5 km anchor prompts a lookup in a roughly 10 km-wide search box. PinMinder registers up to 15 matching places alongside the anchor and caches successful lookups for 30 days. |
| Offline use | Exact pins work offline. While disconnected, retailer and category reminders can use previously cached stores until their entries expire. |

Two-minute in-store dwell, mall grouping and JSON backup are on the [roadmap](#roadmap).

## Smarter reminders

**Store entries.** Before claiming the 24-hour cooldown, PinMinder checks cached OSM `opening_hours` against device local time. It understands weekly day lists and ranges, split shifts, overnight intervals, `24/7` and `off`. Missing or unsupported schedules such as public holidays allow the alert. Store data may be stale, and the phone's time zone may differ near a border.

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
  C --> D[Up to 15 places and a 5 km anchor]
  D -->|Place entry| E[Local notification]
  D -->|Anchor exit| C
```

## Build from source

### Prerequisites

Use Node.js 24.3+ in the 24.x line, or Node.js 26+, with npm. Android development requires the Android SDK and a JDK. For iOS, use macOS with Xcode and CocoaPods. SQLCipher and background geofencing require a **native development build**. [Expo local development setup](https://docs.expo.dev/guides/local-app-development/)

### Developer setup

1. Clone the repository and install its locked dependencies.

   ```bash
   git clone https://github.com/amar402/PinMinder.git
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

3. Tap **Add reminder**. Choose **Exact pin** for an offline first try, enter coordinates or tap **Use current location**, and save the item.

4. Turn on the switch next to **Nearby alerts** and grant notifications and background location access. Choose **Always** on iOS or **Allow all the time** on Android. On later development sessions, run `npm start` and open the installed app.

To use your own Overpass server, set `EXPO_PUBLIC_OVERPASS_URL` to its HTTPS interpreter URL before starting Metro or building the app.

## Project Structure

```text
PinMinder/
├── App.tsx                        # Reminder list and item details
├── src/
│   ├── components/                # Shared controls and camera capture
│   ├── config/osm-taxonomy.json   # Retailer and category mappings
│   ├── db/                        # SQLCipher, Drizzle schema and migrations
│   ├── engine/
│   │   ├── places.ts              # Matching, distances and nearest-place ranking
│   │   ├── geofenceManager.ts     # Anchor refresh and native region registration
│   │   ├── geofenceTask.ts        # Region events and notification delivery
│   │   └── overpassClient.ts      # Batched queries and OSM response parsing
│   └── screens/                   # New-reminder form
├── tests/
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── SECURITY.md
```

## Roadmap

- [x] **v0.1.0 foundation** — Encrypted SQLite schema, retailer and store-type taxonomy, and automated checks.
- [x] **v0.2.0 capture and nearby alerts** — Signed Android APK with capture, photos and native geofencing.
- [x] **v0.2.1 Android interface** — Compact alerts, fixed Add and Save buttons, and earlier monitoring of saved places.
- [ ] Verify camera capture, OCR and background alerts on physical Android and iOS devices.
- [ ] **v0.3.0 smarter triggers** — Two-minute in-store dwell within a 50 m area and user-configurable cooldowns.
- [ ] **v0.4.0 expanded workflows** — Mall grouping and JSON export/import.

## Contributing

To add regional chains or store types, edit `src/config/osm-taxonomy.json` and include a public example of the OSM tags. For changes to geofencing, describe the route, permissions and expected notification. Use public test coordinates in issues. [Open issues](https://github.com/amar402/PinMinder/issues) · [Contribution and device-testing guide](CONTRIBUTING.md)

Run the same checks as CI before opening a pull request.

```bash
npm run lint
npm run typecheck
npm test
npx expo export --platform ios --platform android
```

## Privacy & Security

PinMinder stores the shopping list, photos, exact pins and store cache in an encrypted database on the phone. Exact-pin monitoring works without a store-data request. When nearby alerts use a retailer or category, the Overpass operator receives a search area centered on coordinates rounded to 0.01°, the store filters and the network IP address. The OS handles region monitoring and displays generic notification text. [Storage details and vulnerability reporting](SECURITY.md)

## License

PinMinder code is distributed under the MIT License. Store data is © OpenStreetMap contributors and available under the Open Database License. [MIT License](LICENSE) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)
