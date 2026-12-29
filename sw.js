const CACHE_NAME = "cau-archive-pwa-v25-5";
const PRECACHE_URLS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];
const VAPID_PUBLIC_KEY = "BHY1WaOIrpbhIxI9l0kOAzJ_hbjwMRa-sSSKoLnv4gwCoWq9aZBJ-2Kogu943226ZtPFXeJlVWES21qmEEiUa5s";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});

// Background Web Push handler (works even when app/browser is completely closed)
self.addEventListener("push", (event) => {
  let data = {
    title: "CAU Archive 새 알림",
    body: "새로운 실명 채팅 또는 공지가 도착했습니다.",
    tag: "cau-archive-push",
    action: "chat",
    url: "./index.html?open=chat"
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      data = Object.assign(data, parsed || {});
    } catch (e) {
      try {
        const txt = event.data.text();
        if (txt) data.body = txt;
      } catch (_) {}
    }
  }
  const targetAction = data.action || "chat";
  const targetUrl = data.url || (`./index.html?open=${encodeURIComponent(targetAction)}`);

  event.waitUntil(
    self.registration.showNotification(data.title || "CAU Archive 알림", {
      body: data.body || "",
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag: data.tag || "cau-archive-push",
      renotify: true,
      vibrate: [180, 80, 180],
      data: { action: targetAction, url: targetUrl }
    })
  );
});

// Tap notification -> focus open tab OR launch app directly to chat/updates
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = (event.notification && event.notification.data) || {};
  const action = payload.action || "updates";
  const openUrl = payload.url || (`./index.html?open=${encodeURIComponent(action)}`);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && client.url.startsWith(self.location.origin) && "focus" in client) {
          client.postMessage({ type: "CAU_NOTIF_CLICK", action });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(openUrl);
      }
    })
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const out = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) out[i] = rawData.charCodeAt(i);
  return out;
}

self.addEventListener("pushsubscriptionchange", (event) => {
  if (!VAPID_PUBLIC_KEY) return;
  event.waitUntil(
    self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    }).catch(() => {})
  );
});
