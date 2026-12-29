# ID Forge

Offline cryptographic batch identifier generator and timestamp inspector powered by Web Crypto (`crypto.getRandomValues`), supporting **UUID v4**, **monotonic UUID v7 (RFC 9562)**, **monotonic ULID**, **NanoID** (custom unbiased alphabets), and **Hex / Base64url API Tokens**.

## Features
- **Five Standard Formats (`1–500` Batch)**: Instant bit-entropy readout, optional entity prefix (`usr_`, `ord_`), single-row and batch copy, and formula-safe UTF-8 BOM CSV export.
- **Strict Sub-Millisecond Monotonicity**: Batch UUID v7 (RFC 9562 §6.2) and ULID draws within the same millisecond are guaranteed strictly lexicographically increasing.
- **Offline Timestamp Inspector**: Decode embedded UTC timestamps and versions from UUID v7 and Crockford Base32 ULIDs (including prefixed IDs) 100% offline.
- **Zero Secret Persistence**: Generated tokens and inspected IDs never touch `localStorage`, URLs, or network requests.

## Verification
```bash
node tools/prepare-preview.mjs
node --test tools/verify.mjs tools/id.test.mjs
node tools/state-test.mjs
```

## License
MIT © 2026 TaiOne
