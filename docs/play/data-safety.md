# Data safety preparation

These notes describe the current app implementation. Review the current Play form definitions, final SDK versions and service behaviour before certifying the declaration. They are not an already-submitted Play declaration.

| Data or capability | Current flow |
| --- | --- |
| Reminders, notes and reference links | Stored in the encrypted on-device database. Shared links are parsed locally and are not fetched for previews. |
| Reference photos | Captured and processed on-device, then stored in the encrypted database. Normal capture processing removes temporary image-cache copies. |
| Exact pins and monitoring anchor | Stored locally. The OS receives locations and regions used for monitoring. |
| Approximate search area and store filters | Sent over HTTPS to Overpass for retailer and store-type discovery when alerts are enabled. Requests are centred on coordinates rounded to 0.01 degrees. The operator can see the request and IP address. |
| Text recognition | Apple Vision or Android ML Kit processes captured images locally. Android Google Play services may need an initial model download. |
| Notifications | Generic text is scheduled locally. Reminder details appear after opening the app. |
| Account, ads and analytics | No PinMinder user account, advertising SDK or developer analytics service is implemented. |

The Overpass request means the app transmits location-related information off-device. Evaluate it under Play's approximate-location, collection and sharing definitions. Do not claim that no data ever leaves the device. Check whether any applicable transient-processing or service-provider exceptions actually apply before using them.

Users can decline the background-location explanation, turn nearby alerts off, revoke permissions, edit or delete reminders, and uninstall to remove local app data. Android cloud app backup is disabled. There is no developer-operated account to delete.

The public support email remains pending. Add it to the public policy and Play listing before submission. The policy's existing repository contact route is available in the meantime.
