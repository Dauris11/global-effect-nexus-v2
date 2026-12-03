/*
 * Service worker del Portal GlobalEffect: solo notificaciones push (lo urgente).
 * No guarda páginas en caché: el portal muestra datos vivos y una copia vieja confundiría.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener("push", (evento) => {
  let aviso = { titulo: "Portal GlobalEffect", cuerpo: "", url: "/inicio", etiqueta: undefined };

  try {
    aviso = { ...aviso, ...evento.data.json() };
  } catch {
    if (evento.data) aviso.cuerpo = evento.data.text();
  }

  evento.waitUntil(
    self.registration.showNotification(aviso.titulo, {
      body: aviso.cuerpo,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: aviso.etiqueta,
      data: { url: aviso.url },
    }),
  );
});

// Al tocar la notificación: si la app ya está abierta se enfoca y navega; si no, se abre.
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const url = new URL(evento.notification.data?.url || "/inicio", self.location.origin).href;

  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (v.url.startsWith(self.location.origin) && "focus" in v) {
          v.navigate(url);
          return v.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
