# 0003: Web Push from a Supabase Edge Function

**Works locally.** `web-push` 4.0.0 runs in the Edge runtime (v1.83). In 10 of 10 sends, a local receiver decrypted the `aes128gcm` body and verified the VAPID signature. The first call took 618 ms, later calls 19 to 26 ms, on the development PC.

**Method.** `generateRequestDetails` does the encryption and signing; the function sends with `fetch`. Version 4 has no default export: use `import * as webpush`.

**Not proven.** The receiver was a stand-in. Delivery through a real browser push service, and the hosted runtime, are tested in Phase 4.

**Fallback.** Send from a Next.js route with the same library.
