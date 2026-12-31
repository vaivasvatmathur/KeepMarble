import type { SupabaseClient } from "@supabase/supabase-js";

export type PushState = "on" | "off" | "blocked" | "install_first" | "unsupported";

const registration = async () => ("serviceWorker" in navigator ? ((await navigator.serviceWorker.getRegistration("/")) ?? null) : null);
/** An iPhone or iPad allows notifications only for an app on its Home Screen. */
const needsHomeScreen = () => (/iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !matchMedia("(display-mode: standalone)").matches;

export async function pushState(): Promise<PushState> {
  if (needsHomeScreen()) return "install_first";
  const reg = await registration();
  if (!reg || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await reg.pushManager.getSubscription()) ? "on" : "off";
}

const nameOfDevice = () => {
  const ua = navigator.userAgent;
  const browser = /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  const system = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
};

/** Call only after a tap: browsers refuse otherwise, and so should people. */
export async function turnOnPush(supabase: SupabaseClient): Promise<PushState> {
  const reg = await registration();
  if (!reg) return "unsupported";
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  const { data: key } = await supabase.rpc("push_key");
  if (!key) throw new Error("The site has no notification key yet");
  const subscription = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as string }));
  const { error } = await supabase.rpc("save_push_device", { p_subscription: subscription.toJSON(), p_name: nameOfDevice() });
  if (error) {
    await subscription.unsubscribe();
    throw new Error(error.message);
  }
  return "on";
}

/** Also when signing out, so the next person at this browser sees nothing of this one's. */
export async function turnOffPush(supabase: SupabaseClient): Promise<void> {
  const subscription = await (await registration())?.pushManager?.getSubscription();
  if (!subscription) return;
  await supabase.rpc("remove_push_device", { p_endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/** Closes notifications that were answered somewhere else. */
export async function closeAnswered(waiting: ReadonlySet<string>): Promise<void> {
  for (const n of (await (await registration())?.getNotifications()) ?? []) {
    const reminder = (n.data as { reminder?: string } | null)?.reminder;
    if (reminder && !waiting.has(reminder)) n.close();
  }
}
