"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  configureNativeDailyReminder,
  configureNativeWorkoutReminder,
  consumeNativePendingRoute,
  getNativeDailyReminderStatus,
  getNativeWorkoutReminderStatus,
  isNativeDailyReminderAvailable,
  shouldAutoSyncNativeReminder,
  shouldAutoSyncNativeWorkoutReminder,
  subscribeNativeOpenRoute,
} from "@/lib/native-daily-reminder";
import { safeBackHref } from "@/lib/navigation";
import {
  buildUpcomingWorkoutDaysFromSlots,
  createSeededRng,
  type UpcomingPlanSlot,
} from "@/lib/workout-motivation";

/**
 * Escucha deep-links de las notificaciones nativas Android (ej. tocar "Cierre del día" -> `/cierre`,
 * o tocar el aviso motivador de entreno -> `/`).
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
 * Sincroniza automáticamente los recordatorios del perfil del usuario (Cierre del día
 * y Aviso motivador de entreno con el plan de los próximos 14 días) hacia AlarmManager en Android
 * al abrir la APK (sin requerir pasar por Más → Notificaciones).
 */
export function NativeDailyReminderAutoSync({
  enabled,
  hour,
  workout,
}: {
  enabled: boolean;
  hour: number;
  workout: {
    userId: number;
    enabled: boolean;
    hour: number;
    minute: number;
    tone: string;
    upcomingSlots?: UpcomingPlanSlot[];
  };
}) {
  const slotsKey = workout.upcomingSlots
    ? workout.upcomingSlots.map((s) => `${s.date}:${s.skip ? "R" : s.planName ?? ""}`).join("|")
    : "";

  useEffect(() => {
    if (!isNativeDailyReminderAvailable()) return;
    let cancelled = false;

    async function sync() {
      const status = await getNativeDailyReminderStatus();
      if (cancelled || !status) return;
      if (shouldAutoSyncNativeReminder(status, { enabled, hour, minute: 0 })) {
        await configureNativeDailyReminder({ enabled, hour, minute: 0 });
      }

      if (!status.supportsWorkout) return;
      const workoutStatus = await getNativeWorkoutReminderStatus();
      if (cancelled || !workoutStatus) return;

      const needsPrefsSync = shouldAutoSyncNativeWorkoutReminder(workoutStatus, {
        enabled: workout.enabled,
        hour: workout.hour,
        minute: workout.minute,
        tone: workout.tone,
      });

      const hasSlots = Boolean(workout.upcomingSlots && workout.upcomingSlots.length > 0);
      if (needsPrefsSync || (workout.enabled && hasSlots)) {
        const upcomingDays =
          workout.enabled && workout.upcomingSlots
            ? buildUpcomingWorkoutDaysFromSlots({
                slots: workout.upcomingSlots,
                hour: workout.hour,
                tone: workout.tone,
                rng: createSeededRng(
                  `${workout.userId}|${workout.upcomingSlots[0]?.date ?? ""}|${workout.hour}|${workout.tone}`,
                ),
              })
            : undefined;
        await configureNativeWorkoutReminder({
          enabled: workout.enabled,
          hour: workout.hour,
          minute: workout.minute,
          tone: workout.tone,
          upcomingDays,
        });
      }
    }

    void sync();
    return () => {
      cancelled = true;
    };
  }, [enabled, hour, workout.userId, workout.enabled, workout.hour, workout.minute, workout.tone, slotsKey, workout.upcomingSlots]);

  return null;
}
