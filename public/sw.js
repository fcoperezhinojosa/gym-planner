/* Service worker de Gym Planner: permite abrir y usar el entreno sin cobertura
 * y arrancar la PWA al instante sin quedarse atascada en el splash del sistema.
 * - /boot (start_url de la PWA): precacheada + stale-while-revalidate (FCP en milisegundos).
 * - Resto de páginas (navegación): red primero, y si no hay red, la última copia guardada.
 * - /_next/static y fuentes: caché primero (los ficheros llevan hash).
 * - Imágenes de ejercicios: caché primero (los iconos propios no se congelan en caché).
 * - /api/* y Server Actions (POST): nunca se cachean; el cliente guarda sus cambios en cola local.
 */
const VERSION = "v6";
const SHELL = `shell-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const IMAGES = "images-v7"; // v7: las imágenes pasan de GitHub raw a jsDelivr

const IMAGE_CDN = "cdn.jsdelivr.net";

/** Descarga /boot y precachea sus CSS/JS estáticos para que pinte e hidrate sin esperar a la red. */
async function warmBootShell() {
  try {
    const res = await fetch("/boot", { cache: "no-cache" });
    if (!res.ok || res.redirected) return;
    const html = await res.clone().text();
    const shellCache = await caches.open(SHELL);
    await shellCache.put("/boot", res);

    const staticCache = await caches.open(STATIC);
    const assetUrls = new Set([
      ...[...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]),
    ]);
    await Promise.all(
      [...assetUrls].map(async (assetUrl) => {
        try {
          if (await staticCache.match(assetUrl)) return;
          const assetRes = await fetch(assetUrl);
          if (assetRes.ok) await staticCache.put(assetUrl, assetRes);
        } catch {}
      }),
    );
  } catch {}
}

/** Limpia las cachés de HTML/shell manteniendo las imágenes cacheadas. */
async function clearAppCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith("shell-") || key.startsWith("pages-"))
      .map((key) => caches.delete(key)),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    warmBootShell().finally(() => {
      // En la primera instalación activamos al instante; en actualizaciones esperamos
      // al clic del usuario ("SKIP_WAITING") para que vea el aviso sin perder estado.
      if (!self.registration.active) {
        return self.skipWaiting();
      }
    }),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "CLEAR_APP_CACHES") {
    event.waitUntil(
      clearAppCaches()
        .catch(() => {})
        .finally(() => {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true });
          }
        }),
    );
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL, PAGES, STATIC, IMAGES]);
      for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
      // El navegador pide la página mientras arranca el service worker, en vez de después.
      await self.registration.navigationPreload?.enable().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

async function networkFirstPage(request, preload) {
  const cache = await caches.open(PAGES);
  try {
    const res = (await preload) || (await fetch(request));
    if (res.ok && !res.redirected) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request, { ignoreSearch: false });
    if (hit) return hit;
    const url = new URL(request.url);
    const fallback = await cache.match(url.pathname);
    if (fallback) return fallback;
    return new Response(
      "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Sin conexión</title><body style='font-family:system-ui;padding:2rem'><h1>Sin conexión</h1><p>Esta pantalla no se ha abierto antes con cobertura. Vuelve a intentarlo cuando tengas señal.</p>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  // Las respuestas opacas (imágenes de otro dominio) tienen status 0 y también se guardan.
  if (res.ok || res.type === "opaque") cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    if (url.origin === self.location.origin && url.pathname === "/boot") {
      event.waitUntil(warmBootShell());
      event.waitUntil(Promise.resolve(event.preloadResponse).catch(() => {}));
      event.respondWith(
        caches
          .open(SHELL)
          .then((cache) => cache.match("/boot"))
          .then((hit) => hit || fetch(request))
          .catch(() => networkFirstPage(request)),
      );
      return;
    }
    event.respondWith(networkFirstPage(request, event.preloadResponse));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC));
    return;
  }
  if (url.origin === self.location.origin && /^\/(icon|apple-icon)/.test(url.pathname)) {
    return;
  }
  if (request.destination === "image" || url.hostname === IMAGE_CDN) {
    // Con CORS la respuesta no es opaca: Chrome no le reserva varios MB de cuota por imagen.
    const req = url.hostname === IMAGE_CDN ? new Request(request.url, { mode: "cors", credentials: "omit" }) : request;
    event.respondWith(cacheFirst(req, IMAGES).catch(() => Response.error()));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Gym Planner";
  const options = {
    body: data.body || "Registra tu actividad y kcal de hoy.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "daily-reminder",
    renotify: true,
    data: { url: data.url || "/cierre" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.url) || "/cierre";
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if (new URL(client.url).origin === self.location.origin) {
          if ("navigate" in client) {
            try {
              await client.navigate(targetUrl);
            } catch {}
          }
          if ("focus" in client) return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    }),
  );
});
