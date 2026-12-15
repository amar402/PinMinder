# Security and privacy

PinMinder creates a random 256-bit SQLCipher key and stores it using Expo SecureStore. iOS uses the after-first-unlock, this-device-only Keychain accessibility class. Android uses Keystore-backed storage and disables app backup. The app checks for SQLCipher before initializing the database. If the key or encrypted database cannot be opened, it reports an error and leaves the database in place.

Reminder fields, exact pins, the monitoring anchor, reference photos and the store cache share the encrypted database. Camera capture and image resizing use temporary native files. PinMinder deletes the app-cache copies it receives during normal capture, including cancellation of the reminder form after capture. A process interruption during capture can leave a temporary file in the OS-managed cache. Platform backup policies and the device lock screen are additional privacy boundaries.

The operating system receives the regions it monitors and schedules notifications with generic text. The app looks up public shops only after nearby alerts are enabled for a retailer or store type. Those HTTPS requests carry store filters and a search box centered on coordinates rounded to 0.01°. The operator can also see network metadata such as the IP address. Tapping a saved web link opens that site in the user's browser.

## Reporting a vulnerability

Use the private reporting option in the repository's Security tab when available. If you cannot reach a private reporting channel, open a public issue asking the maintainer for private contact details. Share reproduction details, logs and private data only through that private channel. [Repository security](https://github.com/myeraWorks/PinMinder/security)

## Publisher signing credentials

Android app-signing and Play upload keys are separate from each user's database-encryption key. Publisher keys contain no reminder data. The original signing certificate identifies compatible APK updates. A separate upload certificate is used for Play submissions. Keep both private keys and passwords in an encrypted vault outside this public repository. [Backup recovery and Play App Signing](docs/play/README.md)
