# Contributing to PinMinder

Use a native development build and run `npm ci` from a clean checkout. Before opening a pull request, run `npm run lint`, `npm run typecheck` and `npm test`. Describe the reminder flow affected by the change and which platform you exercised.

## Retailers and store types

Edit `src/config/osm-taxonomy.json`. For a retailer, include the spelling of its OSM `brand` tag and a fallback category from the dictionary. The fallback is descriptive metadata. Retailer reminders match the chain itself. For a store type, list its `shop=…` tags and add a matching example in `tests/places.test.ts`. Link a public OSM shop or tag page in the pull request.

## Database changes

Update the Drizzle declarations in `src/db/schema.ts` and add a versioned forward migration in `src/db/migrations/`. Preserve data from earlier versions and exercise the migration against an existing database.

## Physical-device check

Use the [physical phone walkthrough](docs/testing/README.md) to separate test notifications, locked-screen arrivals and store discovery. Share delays and failures as well as successes in a [device test report](https://github.com/myeraWorks/PinMinder/issues/new?template=device-test.yml). Keep routes, photos, receipts and identifying logs private.

### Device checks for smarter reminders

- Upgrade a populated v1 development build in place. Confirm that photos, pins and completed items survive, then refresh store data.
- Share plain text and an HTTPS link with PinMinder closed and again with it open. Cancel one draft, save another and verify that resuming does not reimport it.
- Scan a price tag with an SKU and a brand. Check manual corrections and retry offline after model installation. Confirm that a prefilled title survives scanning.
- Check store entry while closed, then while open. As a passenger, test a fast pass-by, leave the region and return on foot. Record the speed fix age and whether the later visit still alerts. Avoid sharing personal coordinates.
