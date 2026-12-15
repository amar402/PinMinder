# Android walkthrough · PinMinder 0.2.1

[Phone, 320 × 568 dp](phone.md) · [Tablet, 1280 × 800 dp](tablet.md) · [Install the APK](../../README.md#install-on-android)

## Installing over 0.2.0

On a 412 × 892 dp emulator, we saved “Navy fleece pullover” at Walmart in 0.2.0. We installed the signed 0.2.1 APK over it without clearing app data, reopened PinMinder, and checked the title and retailer in the saved reminder.

| Before update | After update | Saved reminder |
| --- | --- | --- |
| ![Home before updating](update-before.png) | ![Home after updating](update-after.png) | ![The original saved item after updating](update-detail.png) |

## What changed

| Observation in 0.2.0 | Change in 0.2.1 |
| --- | --- |
| First launch showed a background-location error before the user turned on alerts. | When alerts are off, opening the list skips the native geofence check. |
| On the compact phone the alert panel pushed the newly saved item below the visible area. | One status row and two tabs leave room for the item. The list renders in batches. |
| On the tablet, Save was below the visible form. Keyboard navigation was needed in the original run. | Save sits below the scrolling fields. Validation errors appear beside it. |
| Cancel wrapped under the new reminder heading on the compact phone. | A shorter header layout keeps both controls on one row at the tested font size. |
| Reminder details repeated a generic heading above the item title. | The item title shares a row with Close. |
| The alerts button could stay disabled while store discovery was in progress. | After permissions are granted, the switch is available while stores load. Turning it off cancels the store request. |
| A slow store lookup could delay registering exact pins. | The app registers local targets first. A [regression test](../../tests/geofencing.test.ts) holds the store lookup open and checks that the pin is already registered. |

## What still took time

[See how alert refresh changed in 0.2.2](../android-0.2.2/README.md)

Both versions still showed “Updating alerts…” after 20 seconds in the emulator. In 0.2.1 we could switch alerts off and continue using the list during the wait. The test does not isolate GPS acquisition time from store lookup time.

## Test conditions

The phone and tablet ran Android 13 with the emulator’s EDGE speed and latency settings. Each started with a fresh install. We created, completed and reopened a test reminder, stepped through the permission prompts and supplied simulated location data. The harness granted background permission for the final alert check. These screens show the interface during a slow connection. They do not establish real-world geofence accuracy, battery use, camera quality or notification delivery.

[Original screen run](https://github.com/myeraWorks/PinMinder/actions/runs/49377906487) · [0.2.1 walkthrough](https://github.com/myeraWorks/PinMinder/actions/runs/49380837803) · [Upgrade job](https://github.com/myeraWorks/PinMinder/actions/runs/49379442138/job/151973779021)
