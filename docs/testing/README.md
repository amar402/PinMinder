# Does PinMinder alert you on arrival?

A notification can work while location monitoring fails. Check them separately. Use a public place you can revisit safely on foot. Keep your home, workplace, exact route and personal notes out of public reports.

[Install on Android](../../README.md#install-on-android) · [Build on iOS](../../README.md#iphone-and-ipad) · [Report a device test](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml)

## 1. Test notifications without moving

1. Save a reminder with a harmless title, such as **Library book**. Leave nearby alerts off.
2. Open the reminder, choose **Send test alert** and allow notifications. A banner may be silent. Look in the notification list for **PinMinder test alert**.
3. Close the reminder and go to your phone’s home screen. Tap the notification. Check that the original item opens. The notification itself should contain no item title, shop name, notes or coordinates.

If the notification is missing, check the app’s notification settings. On Android, also check **Nearby reminders** under notification categories. Check Focus or Do Not Disturb before interpreting a missing banner. A test alert does not start the reminder’s cooldown.

## 2. Test one arrival with the screen locked

1. Use a **new** exact-pin reminder. For a clean test, use a list with no other active reminders. Stand at least 800 m from a public destination and enter its latitude and longitude manually. A fresh item avoids an earlier cooldown. Starting inside the 500 m area can cause an immediate alert during setup.
2. Enable nearby alerts. Accept the disclosure and use the normal permission prompts. Select precise location and **Allow all the time** on Android or **Always** on iOS. Check device location is on. Record any extra Settings steps.
3. Wait for **Watching 1 place**. This means PinMinder requested monitoring from the OS. If setup stalls, record the exact message and stop here. An alert at setup counts separately from an arrival.
4. Return to your phone’s home screen and lock it. Leave PinMinder running in the background. Walk into the 500 m area. Record the approximate crossing time privately. Stay near the destination for up to ten minutes. This is a test window, not a delivery guarantee.
5. Record whether **A reminder is nearby** appeared before unlocking. Record the delay or “no alert within ten minutes”. Note if it appeared only after unlocking or reopening PinMinder. Tap it and check the correct item opens.
6. If you received the alert, leave the area and re-enter within the reminder’s cooldown (24 hours by default). A duplicate for that item is unexpected. Mark it complete and check that it leaves the active list.

If it fails, record the first result before changing settings. Retry with a new reminder. Change only one factor, such as battery saver. Avoid force-stopping the app, which can disable background work.

### Check grouped reminders and edits

- **Same spot.** Start outside the area with two new reminders at identical coordinates. With no other active items, expect **Watching 1 place**. Walk in once and look for one **2 reminders nearby** notification. Tap it to open the active list. Leave and re-enter during both cooldowns. Neither reminder should alert again.
- **Changed store (source build).** Save a new reminder for one chain, then use **Edit reminder** to switch to a different chain. Wait for monitoring to refresh. An arrival at the original chain should leave the reminder eligible for the new chain. Use separate, mapped stores and record any search errors.

## 3. Isolate store discovery and capture

- **Retailer or store type** — With internet access, choose one mapped store using its OpenStreetMap brand or shop type. Check the place count. Zero matches, an unavailable lookup and a missing notification are different results. Try an open shop on foot. Record whether a match was found before the walk. A count alone cannot identify the branch.
- **Camera and OCR** — Use a sample tag with no personal data. Try a photo, scan it, correct the text, save and reopen the item after restarting. On Android, try the scan again offline after the recognition model is available.
- **Permissions** — Turn off notifications in system settings. Reopen PinMinder and refresh with alerts enabled. Check the explanation, open settings from the app, restore access and refresh again.

## What to report

Use the [device test form](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml) for a success, delay or failure. Include the app version, model, OS version, display and battery state, permissions and relative delay. Exclude personal coordinates, exact timestamps, serial numbers, receipts and raw logs. A single successful walk is evidence for that setup only.

[Automated Android walkthrough](../releases/README.md#run-the-walkthrough) · [Location and privacy](../../README.md#privacy--security)
