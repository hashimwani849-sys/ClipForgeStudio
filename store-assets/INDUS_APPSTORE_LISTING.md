# Indus Appstore Publishing Guide — ClipForge Studio

## 1. Ready-to-Upload Files & URLs
- **Signed Release AAB (Recommended):** Download `ClipForge-Studio.aab` from the latest `v1.7.x` GitHub Release:  
  https://github.com/hashimwani849-sys/ClipForgeStudio/releases/latest
- **Signed Release APK (Alternative):** `ClipForge-Studio.apk` (same release page)
- **App Icon (512x512 PNG):** `store-assets/icon-512.png`
- **Feature Graphic (1024x500 PNG):** `store-assets/feature-1024x500.png`
- **Promo Video (36s 3D Animated MP4):** `ClipForge-Studio-3D-Ad.mp4` (in your workspace / YouTube Promo link)
- **Privacy Policy URL (Required):**  
  https://github.com/hashimwani849-sys/ClipForgeStudio/blob/main/PRIVACY_POLICY.md

## 2. Signing & Compliance Verified
- **Package Name:** `com.clipforge.studio`
- **Version:** `1.7.0` (`versionCode = 7`)
- **Min / Target SDK:** `26` / `35` (exceeds Indus API 30+ rule)
- **Architectures Included:** 32-bit (`armeabi-v7a`, `x86`) + 64-bit (`arm64-v8a`, `x86_64`)
- **Permanent Keystore SHA-256 Fingerprint:** `34:F6:A3:50:C2:75:26:3B:D7:52:1D:DB:35:EB:DD:27:4D:E7:F0:E1:A7:A8:06:B8:A0:82:F4:DB:03:D4:CF:EF`  
  *(Saved securely in GitHub Actions Secrets so future `v1.7+` / `v1.8+` updates always match for Indus Appstore upgrades!)*

## 3. Copy-Paste Store Listing Metadata
- **App Name:** ClipForge Studio
- **Short Description (80 chars max):**  
  Free cloud 3D & Shorts creator studio with zero phone RAM use and AES-256 vault.
- **Category:** Video Players & Editors *(or Productivity)*
- **Pricing:** Free (No Ads, No Paywalls; Optional developer tip page)
- **Content Rating:** Everyone / 12+ *(Creator tool for YouTube workflows)*
- **Full Description:**  
  ClipForge Studio turns your Android phone into a lightweight command center for YouTube Shorts and 3D animated story automation—using **0% heavy phone RAM**.

  **Why Creators Love ClipForge Studio:**
  - **100% Free & Unlocked Forever:** No paywalls, no intrusive ads, and no hidden subscriptions.
  - **0% Phone RAM Cloud Workflows:** Trigger cloud 3D Shorts rendering & viral clip pipelines on your own GitHub Actions workflows straight from your phone.
  - **Multi-Account AES-256-GCM Security:** Every user creates an isolated local workspace encrypted via Android KeyStore AES-256-GCM + optional PBKDF2 passcode + Screen Shield (`FLAG_SECURE`).
  - **1-Tap Libsodium Secret Sync:** Seal your API keys and OAuth refresh tokens on-device with Libsodium (`crypto_box_seal`) directly to your own GitHub repository secrets.
  - **Google OAuth & Live Feed Tracker:** Monitor recent Shorts views, check 7-day OAuth health, inspect workflow logs, and preview 3D scripts in one clean dashboard.

## 4. Upload Steps on Indus Appstore Developer Console
1. Sign up / log into the **Indus Appstore Developer Console** (free registration) and complete Indian developer KYC.
2. Click **Create New App** -> enter **App Name:** `ClipForge Studio`, **Package:** `com.clipforge.studio`.
3. Upload **`ClipForge-Studio.aab`** (or `ClipForge-Studio.apk`) from Release `v1.7.x`.
4. Upload `store-assets/icon-512.png`, `store-assets/feature-1024x500.png`, 2–4 phone screenshots from your device, and paste the **Privacy Policy URL** above.
5. Enable Indus Appstore's free **12 Indian Languages** auto-localization preview if desired, then **Submit for Review** (usually 24–72 hours).
