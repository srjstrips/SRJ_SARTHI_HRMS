"use client";
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getMessaging, getToken, deleteToken, onMessage, type Messaging } from "firebase/messaging";
import { authFetch } from "./api";

export type PushState = "unsupported" | "denied" | "off" | "on";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? "";

let app: FirebaseApp | null = null;
let messaging: Messaging | null = null;

function isConfigured(): boolean {
  return !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId && VAPID_KEY);
}

function getFirebase(): FirebaseApp {
  if (app) return app;
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return app;
}

async function getMessagingSafe(): Promise<Messaging | null> {
  if (typeof window === "undefined") return null;
  if (!isConfigured()) return null;
  if (!("serviceWorker" in navigator) || !("Notification" in window)) return null;
  if (messaging) return messaging;
  messaging = getMessaging(getFirebase());
  return messaging;
}

/** Checks permission/subscription state without prompting the user. */
export async function getPushState(): Promise<PushState> {
  const m = await getMessagingSafe();
  if (!m) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  try {
    const registration = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
    if (!registration) return "off";
    const token = await getToken(m, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
    return token ? "on" : "off";
  } catch {
    return "off";
  }
}

/**
 * Ask for notification permission, get the FCM token, and register it with the API.
 * Safe to call repeatedly — upserts by token on the server.
 */
export async function registerWebPush(): Promise<string | null> {
  try {
    const m = await getMessagingSafe();
    if (!m) return null;

    if (Notification.permission === "denied") return null;
    if (Notification.permission === "default") {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return null;
    }

    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const token = await getToken(m, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return null;

    await authFetch("/notifications/push/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: "web", token }),
    });

    // Foreground messages — show an in-tab notification too
    onMessage(m, (payload) => {
      const title = payload.notification?.title ?? "Sarthi";
      const body = payload.notification?.body ?? "";
      try {
        new Notification(title, { body, icon: "/srj-logo.png" });
      } catch {
        // Some browsers block foreground Notification constructor — ignore
      }
    });

    return token;
  } catch (e) {
    console.warn("[FCM] register failed:", e);
    return null;
  }
}

/** Turns push off for this browser: deletes the FCM token and unregisters it with the API. */
export async function disableWebPush(): Promise<PushState> {
  try {
    const m = await getMessagingSafe();
    if (!m) return "off";
    const registration = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
    const token = registration
      ? await getToken(m, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration }).catch(() => null)
      : null;
    if (token) {
      await authFetch("/notifications/push/unregister", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => {});
      await deleteToken(m).catch(() => {});
    }
  } catch {
    // ignore
  }
  return "off";
}

/** Call on logout to stop receiving pushes on this device. */
export async function unregisterWebPush(token: string | null) {
  if (!token) return;
  try {
    await authFetch("/notifications/push/unregister", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch {
    // ignore
  }
}
