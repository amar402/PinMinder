# PinMinder 0.2.2 on slow connections

[Phone screenshots](phone.md) · [Tablet screenshots](tablet.md) · [Earlier redesign](../android-0.2.1/README.md) · [Install on Android](../../README.md#install-on-android)

## When location is unavailable

In 0.2.1 the home screen still showed “Updating alerts…” after 20 seconds. In 0.2.2 the app gives a foreground location request seven seconds, then offers a retry. Both devices displayed “Location unavailable. Check GPS and tap Refresh.” Turning the switch off cleared the message.

| Android 13 emulator | 0.2.1 | 0.2.2 |
| --- | --- | --- |
| [Phone, 320 × 568 dp](https://github.com/myeraWorks/PinMinder/actions/runs/49457060383/job/152244834184) | Still updating after 20 s | Retry visible by 10.2 s |
| [Tablet, 1280 × 800 dp](https://github.com/myeraWorks/PinMinder/actions/runs/49457060383/job/152244834166) | Still updating after 20 s | Retry visible by 9.6 s |

The walkthrough used simulated EDGE bandwidth and latency and sampled the screen periodically. Times include the interval between checks. The emulators received simulated coordinates for Bengaluru but did not return a usable location in time. This run exercised the retry path. A [separate test](../../tests/places.test.ts) checks that a stalled store request is aborted after eight seconds.

| Phone before | Phone after |
| --- | --- |
| ![Old refresh still pending](../android-0.2.1/320x568/12-result-after.png) | ![New instructions to refresh](320x568/12-result.png) |

| Tablet before | Tablet after |
| --- | --- |
| ![Old tablet refresh still pending](../android-0.2.1/1280x800/12-result-after.png) | ![New tablet instructions to refresh](1280x800/12-result.png) |

## Upgrading from 0.2.1

On a 412 × 892 dp emulator, we saved “Navy fleece pullover” at Walmart, installed 0.2.2 over the existing version and reopened the item. The title and retailer were still present. [Saved item after the update](upgrade-detail.png) · [Upgrade test](https://github.com/myeraWorks/PinMinder/actions/runs/49457060383/job/152244834125)

Camera capture, OCR and delivery of real arrival notifications still need [physical-device testing](../../CONTRIBUTING.md#physical-device-check).
