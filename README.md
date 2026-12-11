# ClipForge Studio

Privacy-first, hardware-encrypted Android creator studio combining automated short-clip pipelines, 3D animated story pipelines, and YouTube Data API live channel management into one mobile app.

## Security & Multi-User Isolation
- **Zero Hardcoded Secrets or Channels**: Every user sets up and sees only their own YouTube channels, Google OAuth credentials, and GitHub repositories.
- **Hardware-Backed Per-User Vaults**: Each account's secrets, tokens, and settings are stored in a separate vault encrypted with `AndroidKeyStore` (`AES-256-GCM`).
- **Optional Workspace Passcode (PIN)**: Salted `SHA-256` passcode lock prevents unlocking or viewing another user's workspace or secrets on a shared device.
- **Google Sign-In (Loopback + PKCE)**: Supports `127.0.0.1:8765/oauth/youtube/callback` with `S256` PKCE to load your own Google profile and YouTube channel statistics.
