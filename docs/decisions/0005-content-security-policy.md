# 0005: Content security policy without nonces

Next.js needs every page to be dynamic to use nonces. Our app shell must be static, so the service worker can open it offline. We therefore allow `'unsafe-inline'` scripts from our own pages, and limit everything else: no outside scripts, connections only to our site and Supabase, no frames, no plugins.

**What this costs.** The policy would not stop an injected inline script. So nothing may render raw HTML: note text goes through React or Tiptap's schema, and page details are stored as plain text.

**Revisit** when Next.js subresource integrity (`experimental.sri`) is stable.
