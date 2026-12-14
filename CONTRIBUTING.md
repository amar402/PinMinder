# Contributing to PinMinder

Use a native development build and run `npm ci` from a clean checkout. Before opening a pull request, run `npm run lint`, `npm run typecheck` and `npm test`. Describe the reminder flow affected by the change and which platform you exercised.

## Retailers and store types

Edit `src/config/osm-taxonomy.json`. For a retailer, include the spelling of its OSM `brand` tag and a fallback category from the dictionary. The fallback is descriptive metadata. Retailer reminders match the chain itself. For a store type, list its `shop=…` tags and add a matching example in `tests/places.test.ts`. Link a public OSM shop or tag page in the pull request.

## Database changes

Update the Drizzle declarations in `src/db/schema.ts` and add a versioned forward migration in `src/db/migrations/`. Preserve data from earlier versions and exercise the migration against an existing database.

## Physical-device check

1. On a fresh install, create an exact-pin reminder in airplane mode. Attach a camera photo and notes. Restart the app and verify that both are present.
2. Enable nearby alerts, allow background location, then enter the 500 m region from outside it. Open the notification and verify the item. Repeat the entry within 24 hours to check the cooldown.
3. With connectivity restored, add a retailer that has a mapped branch near the test location. Refresh and check the registered-place count. Turn off alerts, relaunch, and confirm that the list is still accessible.
4. Complete or delete a reminder. Verify it stops contributing monitored places. Check the denied-permission and disabled-location flows on both platforms.

Use a public test location in examples. Keep personal coordinates, receipts, product photos and device logs with identifying details out of public issues.

### Device checks for smarter reminders

- Upgrade a populated v1 development build in place. Confirm that photos, pins and completed items survive, then refresh store data.
- Share plain text and an HTTPS link with PinMinder closed and again with it open. Cancel one draft, save another and verify that resuming does not reimport it.
- Scan a price tag with an SKU and a brand. Check manual corrections and retry offline after model installation. Confirm that a prefilled title survives scanning.
- Check store entry while closed, then while open. As a passenger, test a fast pass-by, leave the region and return on foot. Record the speed fix age and whether the later visit still alerts. Avoid sharing personal coordinates.
