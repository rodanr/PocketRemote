# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Releases follow semantic versioning.

## [Unreleased]

## [1.2.1] - 2026-12-30

### Fixed
- **Mac:** clicking **Open System Settings** on the Accessibility screen now automatically clears stale ad-hoc Accessibility entries (`tccutil`) and registers the new binary so reinstalling or updating only requires flipping one toggle ON.
- **Android:** matched the native splash screen (`values` / `values-night`) and boot screen backgrounds to the Light (`#F5F5F7`) and Dark (`#121215`) grounds, eliminating the white flash when launching in dark mode.

### Changed
- **Mac:** the menu-bar tray now displays `Update Available (vX.Y.Z)…` when a newer release is detected, opening the Control Panel directly to the Update / Download button.

## [1.2.0] - 2026-12-28

### Added
- Built-in **Check for Updates & Update** support on both Mac and Android (checks GitHub Releases over HTTPS with zero extra dependencies):
  - **Mac**: checks quietly on startup and on demand from Settings or the menu-bar tray (`Check for Updates…`); upgrades and relaunches automatically via Homebrew when installed as a cask, or opens the release page for manual DMG installs.
  - **Android**: checks quietly on launch with an indigo badge dot on Settings when an update is ready, plus an **Updates** card in Settings with a one-tap **Download APK** button.

## [1.1.1] - 2026-12-28

### Changed
- Display name: updated all user-facing app labels, window titles, menu-bar tooltips, macOS notifications, DMG volume name, and Android launcher name to **Pocket Remote** (with a space).
- UI polish: removed the Android focus highlight box on the connected header title, added a subtle `POCKET REMOTE` onboarding eyebrow and Settings footer, and refined desktop button padding and alignment.

### Fixed
- CI: updated yanked Linux transitive dependency `field-offset` (`0.3.6` -> `0.3.8`) so `cargo deny --all-features check` passes cleanly across all platforms.

## [1.1.0] - 2026-12-28

### Added
- Phone: full **System / Black / White** appearance switcher in Settings, with matching Modern Graphite dark and Modern Porcelain light palettes and an Electric Indigo accent.
- Mac: automatic recovery when Wi-Fi connects after boot or when the computer's LAN IP changes after sleep/wake, reusing a single Keychain cache across restarts.
- Mac: Cancel button on the pairing QR screen, and seamless transparent macOS title bar integration.

### Changed
- Redesigned both the mobile app and Mac Control Panel with calmer Modern Graphite & Porcelain surfaces, refined status pills, grouped settings cards, and native-style toggle switches.
- Redesigned the PocketRemote app icon (macOS and Android) and active menu-bar tray icon with a pure-white mark and Electric Indigo pocket light on an obsidian tile.

### Fixed
- Phone: added a 4.5 s connect/handshake timeout and forced-reconnect support so hung Wi-Fi sockets or stalled handshakes never freeze the app on "Connecting…".
- Phone: faster silent-drop detection (10 s) and immediate recovery when the underlying WebSocket closes; fixed cold-start `AppState` race and split pairing connect (6 s) vs. approval (60 s) timeouts.
- Phone: preserve typed text if Send fails while disconnected, cap Live-mode backspace bursts, and show a recovery screen if secure storage fails on boot.
- Mac: added `Server::shutdown()` so port 9876 is released cleanly before rebinding, made `Executor::release_all()` non-blocking on Tokio, offloaded ARP/route lookup to `spawn_blocking`, fixed the QR countdown bar to use the full 120 s window, and reset remove confirmation on panel close.

## [1.0.5] - 2026-11-26

### Changed
- Mac: PocketRemote now keeps its keys in one Keychain item instead of three, so macOS asks for your password once instead of three times. Existing pairings carry over; the first launch after updating may still ask up to three times while the old items are moved.

### Added
- Mac: install with Homebrew, `brew install --cask rodanr/tap/pocketremote`. Install docs now cover checksums, updating and uninstalling.

## [1.0.4] - 2026-11-21

### Fixed
- Mac: the "Phone connected" notification now always shows the PocketRemote icon, including right after launch while PocketRemote is the active app (it used to show a generic icon until you switched to another app). The plain notification is now only a fallback if notification permission is denied or sending fails. No `unsafe` code; one dependency fewer.

## [1.0.3] - 2026-11-21

### Changed
- Mac: the "Phone connected" notification is now a native macOS notification, so it shows the PocketRemote icon (macOS asks once to allow notifications). Falls back to the old plain notification if permission is denied, if PocketRemote is the active app (macOS hides banners for the active app unless it handles them), or if anything fails. No `unsafe` code; one new dependency family (`objc2` bindings) already used by the tray.

## [1.0.2] - 2026-11-21

### Added
- Settings: a **Vibration** switch, a **Keep screen on** switch and a **Scroll speed** stepper.

### Changed
- Phone: 8 dp more space between the keys and the trackpad, so a thumb on the lowest keys is clear of the trackpad edge.
- Mac: the menu-bar icon is smaller (the "P" now measures about 15 pt, like the system icons), and the "Phone connected" notification is sent as PocketRemote so it uses the app's icon.

## [1.0.1] - 2026-11-21

Fixes a crash in 1.0.0: the Mac app quit by itself and the phone lost its connection when a browser key was pressed. **Upgrade from 1.0.0.**

### Fixed
- **The Mac app quit by itself and the phone lost its connection** whenever a key that needs the keyboard layout was pressed, for example any browser key (Close tab is Cmd+W, Reload is Cmd+R, back and forward use brackets). macOS only allows that lookup on an app's main thread, and our input ran on a separate thread, which killed the whole app (signal 5, SIGTRAP). In the Mac app, input now runs on the main thread (`Executor::manual` and `Pump`). The terminal tool is unchanged.

## [1.0.0] - 2026-11-20

First release: Android phone app and macOS host. Ad-hoc signed, not notarized (see docs/INSTALL.md).

### Added
- Release workflow (`.github/workflows/release.yml`): a version tag builds the Mac dmg and Android APK and drafts a GitHub release.
- Mac panel self-screenshot tour for review and README images.
- Apache-2.0 license (`LICENSE`, `NOTICE`).
- Mac menu-bar app and Control Panel (feature `gui`): tray with waiting / paused / controlled states, pairing QR with countdown, approve with matching code, network trust prompt, Accessibility step, Disconnect, Remove phone, Allow phone control switch, Open at login, connect notification, single-instance lock.
- `scripts/build-android.sh`: sideloadable release APK (package `com.pocketremote.app`), verified to install and launch standalone on the emulator.
- `scripts/build-macos.sh`: builds `PocketRemote.app` (menu-bar only, ad-hoc signed) and a `.dmg`.
- Phone: Remote page and a swipe page for Browser and slides, typing bar with Backspace / Enter / Live / Send, full-screen Settings page, floating connection dialog.
- Manrope typeface on the phone and the Mac panel.
- Light and dark Mac panel that follows the system setting.
- Documentation set: README, AGENTS.md, architecture, development, install, decisions.

### Changed
- Warmer charcoal palette; keys now have a visible edge (they were invisible at 1.15:1).
- Phone and panel wording says "computer" instead of "Mac".

### Fixed
- Security review follow-ups in `server.rs`: a replayed first handshake message can no longer end the real session or fake a "connected" alert (F1); a silent pairing attempt can no longer jam the pairing window (F2); a stale pairing attempt cannot finish in a newer window (F3); a session cannot go live after its phone was revoked (F4); Remove phone always disconnects first (F5); the network identity now includes the router's hardware address on macOS and Linux (F6; networks allowed before need to be allowed once more). See `docs/security-review.md`.
- Pairing QR was drawn inverted (light on dark) in dark mode, which some scanners cannot read; it is now always black on white.
- Endless Keychain prompts (the host now reads each secret once).
- Feeling locked out after a stale pairing: two failed handshakes now offer "Scan again"; pressing Reconnect no longer hides it; the dialog no longer flashes during retries.
- Pairing refusals now say why.

### Removed
- Planned global pause hotkey (owner decision; tray and panel already pause instantly).
- Redundant Left/Right click keys.

## [0.1.0] - 2026-11-19
Phase 0 and 1: secure core (protocol, Noise, pairing, keystore, net, server), input layer, first phone UI, CI on three operating systems.
