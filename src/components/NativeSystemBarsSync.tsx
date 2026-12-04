"use client";

import { useEffect } from "react";
import {
  isNativeSystemBarsAvailable,
  readCurrentSystemBarsTheme,
  syncNativeSystemBars,
} from "@/lib/native-system-bars";

/**
 * Mantiene sincronizados el fondo y el contraste de iconos de las barras del sistema
 * Android con el tema activo de la app (Claro / Sistema / Oscuro).
 * En navegador/PWA normal es un no-op.
 */
export function NativeSystemBarsSync() {
  useEffect(() => {
    if (!isNativeSystemBarsAvailable()) return;

    let lastKey = "";
    const sync = (force = false) => {
      const state = readCurrentSystemBarsTheme();
      const key = `${state.mode}:${state.isDark ? "1" : "0"}`;
      if (!force && key === lastKey) return;
      lastKey = key;
      void syncNativeSystemBars(state);
    };

    sync(true);

    const onChange = () => sync(false);
    const onForeground = () => {
      if (document.visibilityState === "hidden") return;
      sync(true);
    };

    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (media) {
      if (typeof media.addEventListener === "function") {
        media.addEventListener("change", onChange);
      } else if (typeof media.addListener === "function") {
        media.addListener(onChange);
      }
    }

    window.addEventListener("storage", onChange);
    document.addEventListener("visibilitychange", onForeground);
    window.addEventListener("focus", onForeground);
    window.addEventListener("pageshow", onForeground);

    return () => {
      observer.disconnect();
      if (media) {
        if (typeof media.removeEventListener === "function") {
          media.removeEventListener("change", onChange);
        } else if (typeof media.removeListener === "function") {
          media.removeListener(onChange);
        }
      }
      window.removeEventListener("storage", onChange);
      document.removeEventListener("visibilitychange", onForeground);
      window.removeEventListener("focus", onForeground);
      window.removeEventListener("pageshow", onForeground);
    };
  }, []);

  return null;
}
