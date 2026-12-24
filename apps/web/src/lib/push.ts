import { apiJson } from "./api";

// Browser push: register the service worker, subscribe with the API's VAPID key,
// and store the subscription through /notifications/push/register (platform "web").

export type PushState = "unsupported" | "denied" | "off" | "on";

function supported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSub() {
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return (await currentSub()) ? "on" : "off";
}

export async function enablePush(): Promise<PushState> {
  if (!supported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";

  const { key } = await apiJson<{ key: string | null }>("/notifications/push/vapid-key");
  if (!key) throw new Error("Push notifications are not set up on the server yet.");

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));

  await apiJson("/notifications/push/register", {
    method: "POST",
    body: JSON.stringify({ platform: "web", token: JSON.stringify(sub) }),
  });
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const sub = supported() ? await currentSub() : null;
  if (sub) {
    await apiJson("/notifications/push/unregister", {
      method: "DELETE",
      body: JSON.stringify({ token: JSON.stringify(sub) }),
    }).catch(() => {});
    await sub.unsubscribe();
  }
  return "off";
}

/** Keep the server's copy fresh on each visit when the user already turned push on. */
export async function refreshPushIfOn() {
  if (!supported() || Notification.permission !== "granted") return;
  const sub = await currentSub();
  if (!sub) return;
  await apiJson("/notifications/push/register", {
    method: "POST",
    body: JSON.stringify({ platform: "web", token: JSON.stringify(sub) }),
  }).catch(() => {});
}
