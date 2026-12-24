// Serves the FCM service worker from /firebase-messaging-sw.js with config
// read from NEXT_PUBLIC_* env vars at request time — nothing is hard-coded.

export const dynamic = "force-static";

export async function GET() {
  const cfg = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  };

  const body = `// Firebase Cloud Messaging service worker — handles push while the tab is closed/backgrounded.
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp(${JSON.stringify(cfg)});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title ?? "Sarthi";
  const body = payload.notification?.body ?? "";
  self.registration.showNotification(title, {
    body,
    icon: "/srj-logo.png",
    badge: "/srj-logo.png",
    data: payload.data ?? {},
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data ?? {};
  let url = "/dashboard";
  if (data.type === "chat" && data.roomId) url = "/chat?room=" + data.roomId;
  else if (data.type === "notice") url = "/notices";
  else if (data.type === "signup") url = "/employees";
  event.waitUntil(clients.openWindow(url));
});
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      // The browser caches service worker scripts aggressively; let it refetch.
      "Cache-Control": "no-cache",
      "Service-Worker-Allowed": "/",
    },
  });
}
