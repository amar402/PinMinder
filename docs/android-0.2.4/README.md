# Android 0.2.4 walkthrough

[Install PinMinder](../../README.md#install-on-android) · [Run the test on your phone](../testing/README.md) · [Signed release checks](https://github.com/myeraWorks/PinMinder/actions/runs/49510757218)

The screenshots below come from the signed APK on Android 13 emulators with simulated EDGE bandwidth and latency. The notification in the screenshot was requested by tapping **Send test alert**. No GPS arrival was needed to produce it.

## What changed

| 0.2.3 | 0.2.4 |
| --- | --- |
| <img src="320x568/previous-detail.png" width="245" alt="Earlier detail screen with complete and delete actions"> | <img src="320x568/07-detail.png" width="245" alt="New detail screen with Send test alert"> |
| Testing notification delivery required enabling nearby alerts and visiting a place. | You can test a notification with location off, then tap to reopen the saved item. |
| An unavailable GPS fix could prevent setup of a single saved pin. | With only exact pins active, up to 15 distinct pins can be registered without waiting for a fix. |

## Phone, 320 × 568 dp

| Grant notifications | Find the alert | Open the right reminder |
| --- | --- | --- |
| <img src="320x568/07-notification-permission.png" alt="Android asks for notification permission" width="220"> | <img src="320x568/07-notification.png" alt="PinMinder test alert in the Android notification shade" width="220"> | <img src="320x568/07-opened.png" alt="The pullover reminder reopens" width="220"> |

| Save a pin | Check the place count |
| --- | --- |
| <img src="320x568/15-pin-entry.png" width="245" alt="Library book reminder with Bengaluru example coordinates"> | <img src="320x568/16-pin-ready.png" width="245" alt="One place requested for the library book reminder"> |

## Tablet, 1280 × 800 dp

| 0.2.3 | 0.2.4 |
| --- | --- |
| ![Previous detail](1280x800/previous-detail.png) | ![Detail with Send test alert](1280x800/07-detail.png) |

| Notification shade | Reopened reminder |
| --- | --- |
| ![Tablet test notification](1280x800/07-notification.png) | ![Tablet item after notification tap](1280x800/07-opened.png) |

[Tablet exact pin](1280x800/16-pin-ready.png) · [Item retained after upgrading from 0.2.3](upgrade-detail.png)

## What the checks establish

- The notification flow uses the Android permission prompt before any test permissions are granted over ADB. The walkthrough closes the reminder, leaves the app, finds the test notification in Android’s system UI, taps it and checks both the title and retailer.
- The location walkthrough uses simulated coordinates and ADB location grants. It requires **Watching 1 place** for an exact pin. That confirms the app requested monitoring. It cannot establish whether a physical phone will wake up at the right time.
- Both the [phone](320x568/12-result.png) and [tablet](1280x800/12-result.png) reported **Location unavailable** during retailer discovery. These runs verified the retry message. They did not establish a live store match or a store arrival.
- The upgrade job installs the new APK over the previous signed release. It checks that **Navy fleece pullover** and **Walmart** survived the update. It does not test upgrading from a Play Store build.

Camera capture, OCR, physical permission flows and locked-screen arrivals remain unverified. [Report a device result](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml)
