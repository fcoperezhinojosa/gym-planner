"use client";

import { useEffect, useState } from "react";
import { SW_UPDATE_AVAILABLE_EVENT } from "@/lib/native-app-updater";

/** Registra el service worker, notifica cuando hay nueva versión lista y avisa si no hay conexión. */
export function ServiceWorker() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let cleanupSw = () => {};

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      let active = true;
      const notifyWaiting = () => {
        window.dispatchEvent(new CustomEvent(SW_UPDATE_AVAILABLE_EVENT));
      };

      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!active) return;

          if (reg.waiting && navigator.serviceWorker.controller) {
            notifyWaiting();
          }

          const attachInstalling = (worker: ServiceWorker | null) => {
            if (!worker) return;
            worker.addEventListener("statechange", () => {
              if (worker.state === "installed" && navigator.serviceWorker.controller) {
                notifyWaiting();
              }
            });
          };

          if (reg.installing) {
            attachInstalling(reg.installing);
          }

          const onUpdateFound = () => attachInstalling(reg.installing);
          reg.addEventListener("updatefound", onUpdateFound);
          cleanupSw = () => reg.removeEventListener("updatefound", onUpdateFound);
        })
        .catch(() => {});

      const prevCleanup = cleanupSw;
      cleanupSw = () => {
        active = false;
        prevCleanup();
      };
    }

    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      cleanupSw();
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] bg-fg px-3 py-1 text-center text-xs font-medium text-bg">
      Sin conexión · tus series se guardan en el móvil y se envían al volver la señal
    </div>
  );
}
