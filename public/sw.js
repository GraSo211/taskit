// La única página que se guarda en el dispositivo: no lleva datos de nadie.
// Al cambiarla, sube el número para que los dispositivos traigan la nueva.
const OFFLINE_CACHE = "taskit-offline-1";
const OFFLINE_URL = "/sin-conexion";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(OFFLINE_CACHE);
        await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      } catch {
        // Sin esa página los avisos tienen que funcionar igual.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("taskit-offline-") && name !== OFFLINE_CACHE)
          .map((name) => caches.delete(name)),
      );
      // Pide la página mientras el service worker arranca, para no demorarla.
      await self.registration.navigationPreload?.enable();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) || (await fetch(event.request));
      } catch (error) {
        const offline = await caches.match(OFFLINE_URL);
        if (offline) return offline;
        throw error;
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  let title = "Taskit";
  let body = "Tienes una notificación nueva";
  let url = "/";

  try {
    const data = event.data.json();
    title = data.title || title;
    body = data.body || body;
    url = data.url || url;
  } catch {
    // payload no es JSON válido: mostramos el texto genérico
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clientList) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
