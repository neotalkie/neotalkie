# Third-Party Components & Licenses

NeoTalkie is released under the [Apache License 2.0](LICENSE). The subprojects include or bundle the following third-party components under their respective licenses:

## MiniProgram (`miniprogram/`)

- **node-forge 1.4.4** — Copyright Digital Bazaar, Inc., BSD License (<https://github.com/digitalbazaar/forge>).
  The pinned npm browser bundle and upstream license are copied into `miniprogram/src/generated/` during build and packaged with the mini-program. RSA encryption uses an explicit system-random OAEP seed; the fallback random-byte API is disabled by the wrapper. No TLS or remote-service APIs are used.

## Design Kit (`design-kit/fonts/`)

- **Source Han Sans / 思源黑体（裁剪版）** (`NotoSansHans-Regular.woff2`) — SIL Open Font License 1.1. See [`design-kit/fonts/OFL.txt`](design-kit/fonts/OFL.txt).
- **Roboto** (`Roboto-Regular.woff2`) — Apache License 2.0. See [`design-kit/fonts/NOTICE`](design-kit/fonts/NOTICE).

## Android Apps (`android/`)

Per-app third-party runtime notices are kept in `android/launcher/THIRD_PARTY.md` and `android/talk/THIRD_PARTY.md` and packaged into each APK's `assets/`.
