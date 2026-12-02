"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  configureNativeDailyReminder,
  consumeNativePendingRoute,
  getNativeDailyReminderStatus,
  isNativeDailyReminderAvailable,
  shouldAutoSyncNativeReminder,
  subscribeNativeOpenRoute,
} from "@/lib/native-daily-reminder";
import { safeBackHref } from "@/lib/navigation";

/**
 * Escucha deep-links de las notificaciones nativas Android (ej. tocar "Cierre del día" -> `/cierre`).
 * En navegador/PWA normal es un no-op.
 */
export function NativeDailyReminderBridge() {
  const router = useRouter();

  useEffect(() => {
    if (!isNativeDailyReminderAvailable()) return;

    const navigateIfSafe = (rawPath: string | null) => {
      if (!rawPath) return;
      const safe = safeBackHref(rawPath, "");
      if (!safe) return;
      if (window.location.pathname !== safe) {
        router.push(safe);
      }
    };

    void consumeNativePendingRoute().then(navigateIfSafe);

    return subscribeNativeOpenRoute((ev) => {
      void consumeNativePendingRoute();
      navigateIfSafe(ev?.path ?? null);
    });
  }, [router]);

  return null;
}

/**
 * Sincroniza automáticamente la hora y activación del recordatorio del perfil del usuario
 * hacia AlarmManager en Android al abrir la APK (sin requerir pasar por Más → Notificaciones).
 */
export function NativeDailyReminderAutoSync({
  enabled,
  hour,
}: {
  enabled: boolean;
  hour: number;
}) {
  useEffect(() => {
    if (!isNativeDailyReminderAvailable()) return;
    let cancelled = false;

    async function sync() {
      const status = await getNativeDailyReminderStatus();
      if (cancelled || !status) return;
      if (shouldAutoSyncNativeReminder(status, { enabled, hour, minute: 0 })) {
        await configureNativeDailyReminder({ enabled, hour, minute: 0 });
      }
    }

    void sync();
    return () => {
      cancelled = true;
    };
  }, [enabled, hour]);

  return null;
}
