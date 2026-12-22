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
