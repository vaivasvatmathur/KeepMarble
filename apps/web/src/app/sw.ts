/// <reference lib="webworker" />
import { CacheFirst, NetworkFirst, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

// Only this site's shell and build files are cached. Notes live in IndexedDB, and
// answers from the API or Supabase never enter a cache.
new Serwist({
  precacheEntries: self.__SW_MANIFEST ?? [],
  precacheOptions: { ignoreURLParametersMatching: [/.*/], cleanURLs: false },
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({ cacheName: "build-files" }),
    },
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && url.pathname.startsWith("/app") && request.headers.get("rsc") === "1",
      handler: new NetworkFirst({ cacheName: "app-pages", networkTimeoutSeconds: 3 }),
    },
  ],
}).addEventListeners();
