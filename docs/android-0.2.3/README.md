# Android 0.2.3 privacy and consent

[Install the APK](../../README.md#install-on-android) · [Play setup](../play/README.md) · [Earlier full walkthrough](../android-0.2.2/README.md)

The home screen now links to the public privacy policy. On first enabling nearby alerts, the app explains background location and the rounded search area sent to Overpass. Continue proceeds to system permissions. Not now keeps alerts off. Regression tests check that declining never requests native location or notification permissions.

## Phone, 320 × 568 dp

| Home in 0.2.2 | Home in 0.2.3 |
| --- | --- |
| ![Old home](../android-0.2.2/320x568/01-empty.png) | ![Home with privacy link](320x568/01-empty.png) |

| New explanation before system permissions | System permission request after Continue |
| --- | --- |
| ![Background-location explanation](320x568/09-disclosure.png) | ![Android permission prompt](320x568/09-permission.png) |

## Tablet, 1280 × 800 dp

| Home in 0.2.2 | Home in 0.2.3 |
| --- | --- |
| ![Old tablet home](../android-0.2.2/1280x800/01-empty.png) | ![Tablet home with privacy link](1280x800/01-empty.png) |

| New explanation before system permissions | System permission request after Continue |
| --- | --- |
| ![Tablet explanation](1280x800/09-disclosure.png) | ![Tablet Android prompt](1280x800/09-permission.png) |

## Test results

Both Android 13 emulators used simulated EDGE bandwidth and latency. The walkthrough created, completed and reopened a reminder, accepted the new explanation, exercised permission prompts, refreshed alerts and checked validation. The upgrade test installed 0.2.3 over 0.2.2 with a saved item and verified its title and retailer. [Saved item after upgrade](upgrade-detail.png)

[Verified signed-release walkthrough](https://github.com/myeraWorks/PinMinder/actions/runs/49467497493)

The app has not been published on Google Play. Physical camera, OCR and background-arrival tests are still required before store submission.
