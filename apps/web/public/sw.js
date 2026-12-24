// Service worker for browser push notifications.
// The API sends { title, body, data } (see apps/api/src/notifications/push.service.ts).
self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { body: event.data && event.data.text() }; }
  const title = p.title || "SARTHI";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: p.body || "",
      icon: "/android-chrome-192x192.png",
      data: { url: (p.data && p.data.url) || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) { w.navigate(url); return w.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
