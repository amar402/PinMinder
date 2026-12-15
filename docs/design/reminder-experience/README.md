# Reminder experience

The shortest path is **Add reminder → enter an item → choose a place → Save reminder**. Permissions are requested when someone asks to use their position or turns on nearby alerts. A reminder can be saved with both permissions off.

## Before and after

The audit used the capture, list, detail, consent, database and monitoring code on upstream `9155d1a`, together with the 0.2.4 Android emulator walkthrough. The fixed Add and Save buttons, encrypted local storage, manual pins and notification deep links already supported the core errand flow. [Released home screen](../../android-0.2.4/320x568/06-home.png) · [Released exact-pin editor](../../android-0.2.4/320x568/15-pin-entry.png)

| Priority | Observed friction | Implemented change |
| --- | --- | --- |
| P0 · Capture | Scanning comes before the title. Mandatory and optional fields share one long form. | Put the item and place first. Reveal notes, target price, link and photo together. Open that section automatically for imported details and scans. Use the same form for editing. |
| P0 · Place | Three short labels assume the user knows the matching rules. Choosing a pin immediately presents numeric input. | Give each choice an example and an explicit selected state. Offer any branch of a chain, any shop in a category, or one spot. One spot offers current location and manual entry. |
| P1 · Home | Generic item art stands in for saved photos. Completing an item requires opening its details. Privacy copy occupies much of a short screen. | Show item, place and a short note on a card. Load a saved photo for rendered cards. Provide a separate completion control, Undo, and tab counts. Keep privacy and map attribution accessible. |
| P1 · Monitoring | The preference switch and a single status line carry setup progress, coverage and errors. Timed-out searches can look like empty results. | Pair the switch with status and recovery actions. Confirm the native task started before showing a place count. Give a connection recovery message when store lookup fails with an empty cache. |
| P2 · Feedback | A successful save or completion gives little feedback. Both modals always slide. Colors are fixed to a light background. | Show dismissible, announced action feedback, give completion an Undo action, and follow the system’s appearance and reduced-motion settings. |

## Screen behavior

- **Home** uses one scrolling, virtualized list, Active and Completed tabs, and a pinned Add button. Tapping a card opens details. Its labelled checkbox completes or reopens the item. Undo restores its prior status.
- **New and Edit** share one editor. A text or URL share opens a draft. A scan or camera result stays local. Notes can include a target price. Each place mode retains its input when switching modes within the draft. Manual spot entry works offline and takes precedence over a pending location fix. The alert interval defaults to 24 hours and can be set to 1 hour or 7 days.
- **Detail** opens from a card or a single-item notification. It shows the full place, saved photo, note and link, with completion, editing, test notification and confirmed deletion. Edits update the existing item and target together in a transaction, preserving identity and alert history. The interval can also be changed directly in Detail.
- **Nearby alerts** requests background access only after the user explicitly enables it and sees the disclosure. Denial leads to Settings, a location or lookup failure offers Refresh, and an empty result suggests a different place. A registered task confirms setup. Delivery timing still depends on the operating system.

## Visual and interaction system

| Element | Specification |
| --- | --- |
| Surfaces | Warm ivory canvas and white cards in light mode. Deep green canvas and raised green surfaces in dark mode. Thin borders separate cards without shadows. |
| Type | Existing DM Sans Regular and Bold. Primary headings 30, brand 25, section headings 21, controls 15–16 and supporting text 14. Layouts wrap and follow system text sizing. |
| Spacing and shape | 4 and 8 units within controls, 12 and 16 between content groups. Controls use a 12-unit radius, cards 18. The list has a maximum width of 720. |
| Controls | Add and Save use blue buttons. Light mode pairs `#006FCF` with white text (5.03:1 contrast). Dark mode pairs `#83C1FF` with `#0A2138` text (8.57:1). The PinMinder pin and selected options use green. Selected options also show a checkmark and announce their selection. Buttons, inputs and completion controls have a 48-unit minimum touch height. |
| Editing surface | Use one native modal for capture, detail and editing. iOS uses a page sheet. Android uses the full screen. Save stays above the bottom inset and outside the scrolling form. |
| Feedback | Show a progress indicator during monitoring refresh and activity-specific labels for camera and location work. Action feedback fades in over 150 ms. Reduced motion removes the fade and slide. Undo remains available until another action replaces or dismisses it. |

## Layout previews

These previews render the changed React components in Chromium with React Native Web, local fixture data and mocked native services. The app ships on Android and iOS. Native switch appearance, safe-area insets and keyboards can differ from the preview.

| Home | Choosing one spot | Dark appearance |
| --- | --- | --- |
| <img src="home.png" width="210" alt="Three active reminders with place summaries and completion controls"> | <img src="capture.png" width="210" alt="A library reminder with one spot selected and manual entry available"> | <img src="dark.png" width="210" alt="The same reminder list in the dark color scheme"> |

## Validation

| Scenario | Evidence |
| --- | --- |
| First reminder and retailer | A component integration test creates a Walmart reminder through the collapsed form and verifies persistence in SQLite. |
| Store type and editing | The same flow changes the target to a grocery category, completes the reminder and uses Undo. Database coverage checks the item ID, target ID, status, timestamp and photo changes. |
| Alert interval | A UI test creates a seven-day reminder, changes its store, and reopens it with the weekly interval selected. It also checks immediate changes in Detail and canceling an edit. |
| Exact spot | A shared draft exposes its imported details. A simulated failed location fix can be followed by manual entry and a successful save. Another test confirms that a delayed location fix leaves the typed coordinates intact. |
| Permission denial | A mocked denial shows the Settings action. Engine and consent tests cover declining disclosure and denied background permission. |
| Offline startup and stores | An empty local store opens without fetching places. Engine tests cover exact pins, cached coverage, failed store lookup and retry guidance. |
| Notification and completion | A mocked notification response opens its item in a 30-reminder list. Completing the item updates the database. |
| Long list and small device | The layout preview includes 30 reminders at 320 × 568. Add stays visible. Phone editor and tablet previews check the primary action bounds and horizontal overflow. |
| Accessibility | Tests exercise named controls, tab counts and the system motion preference. A doubled-text 320 × 568 preview exercises wrapping. The lowest checked normal-text contrast is 5.03:1 in light mode and 5.81:1 in dark mode. |

Physical Android and iOS checks remain for TalkBack and VoiceOver focus order and announcements, system font scaling, keyboards, camera/OCR, settings recovery and real locked-screen arrivals. The updated Android walkthrough accepts the released and redesigned place labels for upgrade checks. [Physical-device route](../../testing/README.md)
