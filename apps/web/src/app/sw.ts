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

interface Message { tag: string; title: string; body: string; note: string; reminder: string | null; occurrence: string }
self.addEventListener("push", (event) => {
  const m = event.data?.json() as Message | undefined;
  if (!m) return;
  // The same tag replaces a repeat, so one occurrence is one notification. It sounds again for a nudge.
  const options: NotificationOptions & { renotify: boolean; actions: { action: string; title: string }[] } = {
    body: m.body, tag: m.tag, renotify: true, icon: "/icon-192.png", data: m,
    actions: m.reminder ? [{ action: "done", title: "Done" }, { action: "later", title: "In 10 minutes" }] : [],
  };
  event.waitUntil(self.registration.showNotification(m.title, options));
});

self.addEventListener("notificationclick", (event) => {
  const m = event.notification.data as Message;
  event.notification.close();
  const open = async () => {
    const address = `/app/note?id=${m.note}`;
    const [page] = await self.clients.matchAll({ type: "window" });
    if (!page) return void (await self.clients.openWindow(address));
    await page.focus();
    await page.navigate(address);
  };
  const answer = async () => {
    const res = await fetch("/api/remind", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: m.reminder, occurrence: m.occurrence, action: event.action }),
    }).catch(() => null);
    // Not saved: the app is where it can still be answered.
    if (!res?.ok) await open();
  };
  event.waitUntil(event.action && m.reminder ? answer() : open());
});
