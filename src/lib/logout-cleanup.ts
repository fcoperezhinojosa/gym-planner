import {
  configureNativeDailyReminder,
  configureNativeWorkoutReminder,
  getNativeDailyReminderStatus,
  getNativeWorkoutReminderStatus,
} from "./native-daily-reminder";
import { stopNativeRestTimer } from "./native-rest-timer";

const CLEANUP_TIMEOUT_MS = 4000;

/** Da de baja los avisos web de este dispositivo. Hay que llamarlo con la sesión aún abierta. */
async function removePushSubscription() {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  await Promise.allSettled([
    fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }),
    sub.unsubscribe(),
  ]);
}

/** Cancela las alarmas de la app Android y borra los avisos del plan ya preparados. */
async function cancelNativeReminders() {
  await stopNativeRestTimer();
  const daily = await getNativeDailyReminderStatus();
  if (!daily) return;
  await configureNativeDailyReminder({ enabled: false, hour: daily.hour, minute: daily.minute });
  if (!daily.supportsWorkout) return;
  const workout = await getNativeWorkoutReminderStatus();
  if (!workout) return;
  await configureNativeWorkoutReminder({
    enabled: false,
    hour: workout.hour,
    minute: workout.minute,
    tone: workout.tone,
    upcomingDays: {},
  });
}

/** Borra las páginas guardadas para usar la app sin conexión: llevan datos del usuario. */
async function clearCachedPages() {
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((key) => key.startsWith("pages-")).map((key) => caches.delete(key)));
}

/**
 * Deja el dispositivo sin rastro del usuario antes de cerrar sesión: avisos y páginas guardadas.
 * Ningún fallo, ni un servicio que no responda, impide cerrar la sesión.
 */
export async function clearDeviceUserData() {
  await Promise.race([
    Promise.allSettled([removePushSubscription(), cancelNativeReminders(), clearCachedPages()]),
    new Promise((resolve) => setTimeout(resolve, CLEANUP_TIMEOUT_MS)),
  ]);
}
