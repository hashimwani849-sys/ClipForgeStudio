# Privacy Policy — ClipForge Studio

**Effective Date:** December 11, 2026  
**Package Name:** `com.clipforge.studio`  
**Source Repository:** https://github.com/hashimwani849-sys/ClipForgeStudio

ClipForge Studio is built with a **strict local-first, zero-tracking architecture**. Every user creates and controls their own isolated encrypted workspace on their own device.

## 1. Data Storage & Encryption
- **On-Device Vault Only:** API keys, OAuth tokens, refresh tokens, and repository configurations you enter are stored strictly inside your Android device's private app storage, encrypted at rest using **Android KeyStore AES-256-GCM** (plus optional **PBKDF2-HMAC-SHA256** passcode protection).
- **Zero Developer Servers:** The ClipForge Studio developer operates **no central backend database** and never receives copies of your Google tokens, GitHub tokens, AI API keys, or channel analytics.
- **Screen Shield Protection:** Users can enable Android `FLAG_SECURE` screen-capture protection for Settings & passcode prompts.

## 2. Third-Party Services Connected Directly by You
ClipForge Studio acts purely as a client on your phone communicating directly over HTTPS with providers you choose to configure:
- **Google OAuth 2.0 & YouTube Data / RSS Feeds:** Used only when you connect your Google account or enter a YouTube Channel ID to read public feed statistics or refresh your own OAuth token locally using PKCE / your own OAuth client credentials.
- **GitHub API & Libsodium Secret Sealing:** When you trigger workflows or sync repository secrets, your GitHub PAT stays on your device and secrets are sealed locally using **Libsodium `crypto_box_seal`** against your repository's public key before transmission to GitHub (`api.github.com`).

## 3. Permissions Used
- `INTERNET` / `ACCESS_NETWORK_STATE`: Required to contact GitHub Actions, YouTube RSS/API feeds, Google OAuth, and optional remote feedback/support config (`SUPPORT.json`).
- No location, contacts, microphone, SMS, camera, or call-log permissions are requested.

## 4. Analytics, Ads & Telemetry
- ClipForge Studio contains **zero advertisements**, **zero ad SDKs**, and **zero third-party behavioral analytics trackers**.
- **Optional Feedback & Bug Reports:** If you voluntarily tap **Feedback / Bug** and leave "Attach safe app diagnostics" checked, only non-sensitive metadata (app version, UI layout mode, Android bridge flag, and whether a GitHub token is set) is included. Tokens, keys, emails, and repo names are **never** attached.

## 5. Data Deletion
- You can remove any workspace profile or clear stored credentials inside the app at any time, or uninstall ClipForge Studio to permanently delete all encrypted local vault data from your device.

## 6. Contact
For privacy questions, bug reports, or deletion inquiries, open an issue at:  
https://github.com/hashimwani849-sys/ClipForgeStudio/issues
