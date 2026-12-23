"use client";

import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import { updateReminderSettings, updateWorkoutReminderSettings } from "@/app/actions";
import { getAndroidApkDownloadUrl } from "@/lib/app-update";
import { openExternalApkUrl } from "@/lib/native-app-updater";
import {
  configureNativeDailyReminder,
  configureNativeWorkoutReminder,
  formatNextReminderLabel,
  getNativeDailyReminderStatus,
  getNativeWorkoutReminderStatus,
  isCapacitorNativeApp,
  isNativeDailyReminderAvailable,
  requestNativeDailyReminderPermission,
  sendNativeDailyReminderTest,
  sendNativeWorkoutReminderTest,
  type NativeDailyReminderStatus,
  type NativeWorkoutReminderStatus,
} from "@/lib/native-daily-reminder";
import {
  WORKOUT_REMINDER_TONES,
  WORKOUT_TIME_OPTIONS,
  WORKOUT_TIME_SLOT_META,
  buildUpcomingWorkoutDaysFromSlots,
  createSeededRng,
  formatWorkoutMotivationPayload,
  getWorkoutMessagePool,
  isValidWorkoutTone,
  normalizeWorkoutMinute,
  timeSlotForHour,
  type UpcomingPlanSlot,
  type WorkoutReminderTone,
} from "@/lib/workout-motivation";
import { toast } from "./Toast";
import { Button, cx, input, label } from "./ui";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

const DAILY_HOURS = Array.from({ length: 16 }, (_, i) => i + 8); // 08:00 a 23:00

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function formatTimeValue(hour: number, minute: number): string {
  const h = Math.max(5, Math.min(23, hour));
  const m = normalizeWorkoutMinute(minute);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseTimeValue(value: string, fallbackHour: number, fallbackMinute: number): {
  hour: number;
  minute: 0 | 30;
} {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    return { hour: fallbackHour, minute: normalizeWorkoutMinute(fallbackMinute) };
  }
  const hour = Math.max(0, Math.min(23, Number(match[1])));
  const minute = normalizeWorkoutMinute(Number(match[2]));
  return { hour, minute };
}

type PushStatus =
  | "checking"
  | "native-ready"
  | "native-outdated"
  | "unsupported"
  | "unconfigured"
  | "denied"
  | "unsubscribed"
  | "subscribed";

export function NotificationsCard({
  userId,
  reminderEnabled,
  reminderHour,
  reminderTimeZone,
  workoutReminderEnabled,
  workoutReminderHour,
  workoutReminderMinute,
  workoutReminderTone,
  upcomingSlots = [],
  vapidPublicKey,
}: {
  userId: number;
  reminderEnabled: boolean;
  reminderHour: number;
  reminderTimeZone: string;
  workoutReminderEnabled: boolean;
  workoutReminderHour: number;
  workoutReminderMinute: number;
  workoutReminderTone: string;
  upcomingSlots?: UpcomingPlanSlot[];
  vapidPublicKey?: string;
}) {
  const effectiveVapidKey = (vapidPublicKey ?? VAPID_PUBLIC_KEY).trim().replace(/^['"]|['"]$/g, "");
  const initialTone: WorkoutReminderTone = isValidWorkoutTone(workoutReminderTone)
    ? workoutReminderTone
    : "auto";

  const [status, setStatus] = useState<PushStatus>("checking");
  const [nativeStatus, setNativeStatus] = useState<NativeDailyReminderStatus | null>(null);
  const [nativeWorkoutStatus, setNativeWorkoutStatus] =
    useState<NativeWorkoutReminderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingDaily, setTestingDaily] = useState(false);
  const [testingWorkout, setTestingWorkout] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [detectedTz, setDetectedTz] = useState(reminderTimeZone);

  // Estado interactivo del aviso de entreno para previsualizar los mensajes en directo.
  const [workoutEnabled, setWorkoutEnabled] = useState(workoutReminderEnabled);
  const [selectedWorkoutTime, setSelectedWorkoutTime] = useState(() =>
    formatTimeValue(workoutReminderHour, workoutReminderMinute),
  );
  const [selectedWorkoutTone, setSelectedWorkoutTone] = useState<WorkoutReminderTone>(initialTone);
  const [previewOffset, setPreviewOffset] = useState(0);
  const [lastTestMsgIdx, setLastTestMsgIdx] = useState<number | null>(null);

  const [dailyState, dailyAction, dailyPending] = useActionState(updateReminderSettings, undefined);
  const [workoutState, workoutAction, workoutPending] = useActionState(
    updateWorkoutReminderSettings,
    undefined,
  );

  const { hour: previewHour, minute: previewMinute } = useMemo(
    () => parseTimeValue(selectedWorkoutTime, workoutReminderHour, workoutReminderMinute),
    [selectedWorkoutTime, workoutReminderHour, workoutReminderMinute],
  );
  const previewSlot = timeSlotForHour(previewHour);
  const previewSlotMeta = WORKOUT_TIME_SLOT_META[previewSlot];

  const samplePlanName = useMemo(() => {
    const nextPlanned = upcomingSlots.find((slot) => !slot.skip && slot.planName);
    return nextPlanned?.planName ?? null;
  }, [upcomingSlots]);

  const previewPool = useMemo(
    () => getWorkoutMessagePool(previewSlot, selectedWorkoutTone),
    [previewSlot, selectedWorkoutTone],
  );

  const activePreviewEntry = previewPool[previewOffset % Math.max(previewPool.length, 1)] ?? previewPool[0];
  const activePreviewPayload = useMemo(
    () =>
      activePreviewEntry
        ? formatWorkoutMotivationPayload(activePreviewEntry.template, {
            planName: samplePlanName,
          })
        : null,
    [activePreviewEntry, samplePlanName],
  );

  const buildUpcomingDays = useCallback(
    (hour: number, tone: WorkoutReminderTone) => {
      if (upcomingSlots.length === 0) return undefined;
      return buildUpcomingWorkoutDaysFromSlots({
        slots: upcomingSlots,
        hour,
        tone,
        rng: createSeededRng(`${userId}|${upcomingSlots[0]?.date ?? ""}|${hour}|${tone}`),
      });
    },
    [upcomingSlots, userId],
  );

  const refreshNativeStatus = useCallback(async () => {
    const next = await getNativeDailyReminderStatus();
    if (next) {
      setNativeStatus(next);
      if (next.supportsWorkout) {
        const nextWorkout = await getNativeWorkoutReminderStatus();
        if (nextWorkout) setNativeWorkoutStatus(nextWorkout);
      }
    }
    return next;
  }, []);

  useEffect(() => {
    if (dailyState?.ok) toast("Recordatorio de cierre guardado");
  }, [dailyState]);

  useEffect(() => {
    if (workoutState?.ok) toast("Aviso motivador de entreno guardado");
  }, [workoutState]);

  useEffect(() => {
    let active = true;

    async function check() {
      let tz = reminderTimeZone;
      try {
        const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (resolved) tz = resolved;
      } catch {}

      if (isNativeDailyReminderAvailable()) {
        const current = await getNativeDailyReminderStatus();
        if (!active) return;
        setDetectedTz(tz);
        setStatus("native-ready");
        if (current) {
          setNativeStatus(current);
          if (!current.configured || current.enabled !== reminderEnabled || current.hour !== reminderHour) {
            const synced = await configureNativeDailyReminder({
              enabled: reminderEnabled,
              hour: reminderHour,
              minute: 0,
            });
            if (active && synced) setNativeStatus(synced);
          }

          if (current.supportsWorkout) {
            const currentWorkout = await getNativeWorkoutReminderStatus();
            if (!active) return;
            if (currentWorkout) {
              setNativeWorkoutStatus(currentWorkout);
              const targetMin = normalizeWorkoutMinute(workoutReminderMinute);
              if (
                !currentWorkout.configured ||
                currentWorkout.enabled !== workoutReminderEnabled ||
                currentWorkout.hour !== workoutReminderHour ||
                currentWorkout.minute !== targetMin ||
                currentWorkout.tone !== initialTone
              ) {
                const syncedWorkout = await configureNativeWorkoutReminder({
                  enabled: workoutReminderEnabled,
                  hour: workoutReminderHour,
                  minute: targetMin,
                  tone: initialTone,
                  upcomingDays: workoutReminderEnabled
                    ? buildUpcomingDays(workoutReminderHour, initialTone)
                    : undefined,
                });
                if (active && syncedWorkout) setNativeWorkoutStatus(syncedWorkout);
              }
            }
          }
        }
        return;
      }

      if (isCapacitorNativeApp()) {
        if (!active) return;
        setDetectedTz(tz);
        setStatus("native-outdated");
        return;
      }

      let nextStatus: PushStatus = "unsubscribed";
      if (!effectiveVapidKey) {
        nextStatus = "unconfigured";
      } else if (
        typeof window === "undefined" ||
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        nextStatus = "unsupported";
      } else if (Notification.permission === "denied") {
        nextStatus = "denied";
      } else {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = (await reg?.pushManager.getSubscription()) ?? null;
          nextStatus = sub ? "subscribed" : "unsubscribed";
        } catch {
          nextStatus = "unsubscribed";
        }
      }

      if (!active) return;
      setDetectedTz(tz);
      setStatus(nextStatus);
    }

    void check();
    return () => {
      active = false;
    };
  }, [
    reminderEnabled,
    reminderHour,
    reminderTimeZone,
    workoutReminderEnabled,
    workoutReminderHour,
    workoutReminderMinute,
    initialTone,
    effectiveVapidKey,
    buildUpcomingDays,
  ]);

  useEffect(() => {
    if (status !== "native-ready") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshNativeStatus();
    };
    const onFocus = () => void refreshNativeStatus();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [status, refreshNativeStatus]);

  async function enableNativeNotifications() {
    setBusy(true);
    setPushError(null);
    try {
      const next = await requestNativeDailyReminderPermission();
      if (next) {
        setNativeStatus(next);
        if (next.hasNotificationPermission) {
          const configured = await configureNativeDailyReminder({
            enabled: reminderEnabled,
            hour: reminderHour,
            minute: 0,
          });
          if (configured) setNativeStatus(configured);
          if (next.supportsWorkout) {
            const configuredWorkout = await configureNativeWorkoutReminder({
              enabled: workoutReminderEnabled,
              hour: previewHour,
              minute: previewMinute,
              tone: selectedWorkoutTone,
              upcomingDays: workoutReminderEnabled
                ? buildUpcomingDays(previewHour, selectedWorkoutTone)
                : undefined,
            });
            if (configuredWorkout) setNativeWorkoutStatus(configuredWorkout);
          }
          toast("Notificaciones activadas en Android");
        }
      }
    } catch {
      setPushError("No se pudo activar el permiso de notificaciones en Android");
    } finally {
      setBusy(false);
    }
  }

  function handleSaveDailyAction(formData: FormData) {
    if (status === "native-ready") {
      const nextEnabled = formData.get("reminderEnabled") === "on";
      const parsedHour = Number(formData.get("reminderHour"));
      void configureNativeDailyReminder({
        enabled: nextEnabled,
        hour: Number.isFinite(parsedHour) ? parsedHour : reminderHour,
        minute: 0,
      }).then((updated) => {
        if (updated) setNativeStatus(updated);
      });
    }
    dailyAction(formData);
  }

  function handleSaveWorkoutAction(formData: FormData) {
    if (status === "native-ready" && nativeStatus?.supportsWorkout) {
      const nextEnabled = formData.get("workoutReminderEnabled") === "on";
      const rawTime = String(formData.get("workoutReminderTime") ?? selectedWorkoutTime);
      const { hour, minute } = parseTimeValue(rawTime, workoutReminderHour, workoutReminderMinute);
      const rawTone = String(formData.get("workoutReminderTone") ?? selectedWorkoutTone);
      const tone: WorkoutReminderTone = isValidWorkoutTone(rawTone) ? rawTone : "auto";
      void configureNativeWorkoutReminder({
        enabled: nextEnabled,
        hour,
        minute,
        tone,
        upcomingDays: nextEnabled ? buildUpcomingDays(hour, tone) : undefined,
      }).then((updated) => {
        if (updated) setNativeWorkoutStatus(updated);
      });
    }
    workoutAction(formData);
  }

  async function sendNativeDailyTest() {
    setTestingDaily(true);
    setPushError(null);
    try {
      const res = await sendNativeDailyReminderTest();
      if (!res?.sent) {
        if (res?.reason === "permission_denied") {
          setPushError("Activa primero el permiso de notificaciones en Android.");
        } else {
          setPushError("No se pudo mostrar la notificación de prueba.");
        }
        return;
      }
      toast("Prueba enviada · tócala para abrir Cierre del día");
    } catch {
      setPushError("Error enviando la notificación de prueba");
    } finally {
      setTestingDaily(false);
    }
  }

  async function sendNativeWorkoutTest() {
    setTestingWorkout(true);
    setPushError(null);
    try {
      const res = await sendNativeWorkoutReminderTest(
        activePreviewPayload
          ? { title: activePreviewPayload.title, body: activePreviewPayload.body }
          : undefined,
      );
      if (!res?.sent) {
        if (res?.reason === "permission_denied") {
          setPushError("Activa primero el permiso de notificaciones en Android.");
        } else {
          setPushError("No se pudo mostrar la notificación de prueba.");
        }
        return;
      }
      setPreviewOffset((n) => n + 1);
      toast("Prueba motivadora enviada · tócala para abrir Hoy");
    } catch {
      setPushError("Error enviando la notificación de prueba");
    } finally {
      setTestingWorkout(false);
    }
  }

  async function enablePush() {
    setBusy(true);
    setPushError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "unsubscribed");
        return;
      }

      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js");
      }
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(effectiveVapidKey),
        });
      }

      const json = sub.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          timeZone: detectedTz,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "No se pudo guardar la suscripción");
      }

      setStatus("subscribed");
      toast("Notificaciones activadas en este dispositivo");
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "No se pudieron activar las notificaciones");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setPushError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setStatus("unsubscribed");
      toast("Notificaciones desactivadas en este dispositivo");
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "No se pudieron desactivar");
    } finally {
      setBusy(false);
    }
  }

  async function sendWebDailyTest() {
    setTestingDaily(true);
    setPushError(null);
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "daily" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo enviar la prueba");
      toast("Notificación de cierre enviada");
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Error enviando la prueba");
    } finally {
      setTestingDaily(false);
    }
  }

  async function sendWebWorkoutTest() {
    setTestingWorkout(true);
    setPushError(null);
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "workout",
          hour: previewHour,
          tone: selectedWorkoutTone,
          lastMsgIdx: lastTestMsgIdx,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo enviar la prueba");
      if (typeof data.msgIdx === "number") setLastTestMsgIdx(data.msgIdx);
      toast("Aviso motivador de prueba enviado");
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Error enviando la prueba");
    } finally {
      setTestingWorkout(false);
    }
  }

  const nextDailyNativeLabel =
    status === "native-ready" && nativeStatus?.enabled
      ? formatNextReminderLabel(nativeStatus.nextTriggerAtMs)
      : null;

  const nextWorkoutNativeLabel =
    status === "native-ready" && nativeStatus?.supportsWorkout && nativeWorkoutStatus?.enabled
      ? formatNextReminderLabel(nativeWorkoutStatus.nextTriggerAtMs)
      : null;

  const canTestDaily =
    status === "subscribed" ||
    (status === "native-ready" && Boolean(nativeStatus?.hasNotificationPermission));

  const canTestWorkout =
    status === "subscribed" ||
    (status === "native-ready" &&
      Boolean(nativeStatus?.hasNotificationPermission) &&
      Boolean(nativeStatus?.supportsWorkout));

  const previewPosition =
    previewPool.length > 0 ? (previewOffset % previewPool.length) + 1 : 1;

  return (
    <div className="space-y-5">
      {/* Estado del dispositivo y permisos */}
      <div className="space-y-2">
        <p className="text-sm text-muted">
          Activa los avisos en este dispositivo para recibir un empujón motivador antes de entrenar y el recordatorio
          nocturno de cierre del día.
        </p>

        {status === "native-ready" && nativeStatus && (
          <div className="space-y-2">
            {!nativeStatus.hasNotificationPermission ? (
              <div className="space-y-2">
                <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-fg">
                  Activa el permiso de notificaciones en Android para recibir tus avisos diarios.
                </p>
                <Button type="button" onClick={() => void enableNativeNotifications()} disabled={busy}>
                  {busy ? "Activando…" : "Activar notificaciones en Android"}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-3 py-1 text-xs font-semibold text-good">
                  <span className="h-2 w-2 rounded-full bg-good" />
                  Activas en Android
                </span>
              </div>
            )}
            {nativeStatus.hasNotificationPermission && !nativeStatus.batteryUnrestricted && (
              <p className="rounded-xl border border-line bg-card-2 px-3 py-2 text-xs text-muted">
                Consejo (OnePlus / Android): activa <strong className="text-fg">Batería sin restricciones</strong> en la
                tarjeta superior para que Android no retrase tus avisos.
              </p>
            )}
          </div>
        )}

        {status === "native-outdated" && (
          <div className="space-y-2 rounded-xl border border-warn/40 bg-warn-soft px-3 py-2.5 text-xs text-fg">
            <p>
              Esta versión de la app Android aún no incluye los avisos diarios nativos. Instala la última APK (
              <code>android-latest</code>) para activarlos.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => openExternalApkUrl(getAndroidApkDownloadUrl())}
            >
              Descargar última APK
            </Button>
          </div>
        )}

        {status === "unconfigured" && (
          <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-fg">
            Falta configurar las claves VAPID en el servidor (<code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> y{" "}
            <code>VAPID_PRIVATE_KEY</code>).
          </p>
        )}

        {status === "unsupported" && (
          <p className="rounded-xl border border-line bg-card-2 px-3 py-2 text-xs text-muted">
            Este navegador no soporta notificaciones Web Push. En Android usa la app instalada (APK) o Chrome; en iPhone
            instálala primero en la pantalla de inicio (iOS 16.4+).
          </p>
        )}

        {status === "denied" && (
          <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            Las notificaciones están bloqueadas en este dispositivo. Actívalas en los ajustes del navegador o de la app
            en Android y vuelve a intentarlo.
          </p>
        )}

        {status === "unsubscribed" && (
          <Button type="button" onClick={enablePush} disabled={busy}>
            {busy ? "Activando…" : "Activar notificaciones en este dispositivo"}
          </Button>
        )}

        {status === "subscribed" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-3 py-1 text-xs font-semibold text-good">
              <span className="h-2 w-2 rounded-full bg-good" />
              Activas en este dispositivo
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={disablePush}
              disabled={busy || testingDaily || testingWorkout}
            >
              Desactivar aquí
            </Button>
          </div>
        )}

        {pushError && <p className="text-sm text-danger">{pushError}</p>}
      </div>

      {/* 1. Aviso motivador para empezar la rutina */}
      <form
        key={`workout|${workoutReminderEnabled}|${workoutReminderHour}|${workoutReminderMinute}|${initialTone}`}
        action={handleSaveWorkoutAction}
        className={cx("space-y-3 border-t border-line pt-4")}
      >
        <input type="hidden" name="reminderTimeZone" value={detectedTz} />
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              Aviso para empezar la rutina
              <span
                className={cx(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  workoutEnabled ? "bg-good/15 text-good" : "bg-card-2 text-muted",
                )}
              >
                {workoutEnabled ? "Activo" : "Desactivado"}
              </span>
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              Un mensaje gracioso y motivador a la hora que entrenas (mañana con sueño, tarde post-curro…). En días de
              descanso no avisa.
            </span>
          </span>
          <input
            type="checkbox"
            name="workoutReminderEnabled"
            checked={workoutEnabled}
            onChange={(e) => setWorkoutEnabled(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-accent"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="workoutReminderTime">
              Hora a la que empiezas ({detectedTz})
            </label>
            <select
              id="workoutReminderTime"
              name="workoutReminderTime"
              value={selectedWorkoutTime}
              onChange={(e) => {
                setSelectedWorkoutTime(e.target.value);
                setPreviewOffset(0);
              }}
              className={input}
            >
              {WORKOUT_TIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label} htmlFor="workoutReminderTone">
              Estilo de mensajes
            </label>
            <select
              id="workoutReminderTone"
              name="workoutReminderTone"
              value={selectedWorkoutTone}
              onChange={(e) => {
                const v = e.target.value;
                if (isValidWorkoutTone(v)) {
                  setSelectedWorkoutTone(v);
                  setPreviewOffset(0);
                }
              }}
              className={input}
            >
              {WORKOUT_REMINDER_TONES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-ink">
          <span aria-hidden="true">{previewSlotMeta.emoji}</span>
          <span>{previewSlotMeta.label}</span>
          <span className="opacity-75">· {previewSlotMeta.hint}</span>
        </p>

        {/* Vista previa en directo */}
        {activePreviewPayload && (
          <div className="rounded-2xl border border-line bg-card-2 p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Vista previa · {selectedWorkoutTime} ({previewPosition}/{previewPool.length})
              </span>
              <button
                type="button"
                onClick={() => setPreviewOffset((n) => n + 1)}
                className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-accent-text hover:bg-card"
              >
                Otro mensaje ↻
              </button>
            </div>
            <p className="text-sm font-semibold text-fg">{activePreviewPayload.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{activePreviewPayload.body}</p>
            <p className="mt-2 text-[11px] text-muted">
              {samplePlanName
                ? `Ejemplo con tu plan (${samplePlanName}). Al tocarlo abrirá Hoy para empezar al instante.`
                : "Cuando tengas plan semanal incluirá tu rutina del día. Al tocarlo abrirá Hoy."}
            </p>
          </div>
        )}

        {status === "native-ready" && nativeStatus && !nativeStatus.supportsWorkout && (
          <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-fg">
            Tu APK Android actual solo incluye el aviso de cierre. Actualiza a la última APK (
            <code>android-latest</code>) para activar también esta alarma nativa.
          </p>
        )}

        {nextWorkoutNativeLabel && nativeStatus?.hasNotificationPermission && (
          <p className="text-xs text-muted">
            Próximo aviso de entreno: <strong className="text-fg">{nextWorkoutNativeLabel}</strong>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={workoutPending}>Guardar aviso de entreno</Button>
          {canTestWorkout && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                void (status === "native-ready" ? sendNativeWorkoutTest() : sendWebWorkoutTest())
              }
              disabled={testingWorkout || busy}
            >
              {testingWorkout ? "Enviando…" : "Probar aviso"}
            </Button>
          )}
        </div>

        {workoutState?.error && <p className="text-sm text-danger">{workoutState.error}</p>}
        {workoutState?.ok && <p className="text-sm text-good">Guardado ✓</p>}
      </form>

      {/* 2. Recordatorio diario de cierre del día */}
      <form
        key={`daily|${reminderEnabled}|${reminderHour}|${reminderTimeZone}`}
        action={handleSaveDailyAction}
        className={cx("space-y-3 border-t border-line pt-4")}
      >
        <input type="hidden" name="reminderTimeZone" value={detectedTz} />
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold">Cierre del día</span>
            <span className="block text-xs text-muted">
              {status === "native-ready"
                ? "Te avisa cada día en este móvil para apuntar cómo ha ido el día, pasos/actividades y kcal"
                : "Te recuerda registrar cómo te has sentido, pasos/actividades y kcal al final del día"}
            </span>
          </span>
          <input
            type="checkbox"
            name="reminderEnabled"
            defaultChecked={reminderEnabled}
            className="h-5 w-5 shrink-0 accent-accent"
          />
        </label>

        {nextDailyNativeLabel && nativeStatus?.hasNotificationPermission && (
          <p className="text-xs text-muted">
            Próximo aviso de cierre: <strong className="text-fg">{nextDailyNativeLabel}</strong>
          </p>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px] flex-1">
            <label className={label} htmlFor="reminderHour">
              Hora del cierre ({detectedTz})
            </label>
            <select
              id="reminderHour"
              name="reminderHour"
              defaultValue={reminderHour}
              className={input}
            >
              {DAILY_HOURS.map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </div>
          <Button disabled={dailyPending}>Guardar</Button>
          {canTestDaily && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-11"
              onClick={() =>
                void (status === "native-ready" ? sendNativeDailyTest() : sendWebDailyTest())
              }
              disabled={testingDaily || busy}
            >
              {testingDaily ? "Enviando…" : "Probar cierre"}
            </Button>
          )}
        </div>

        {dailyState?.error && <p className="text-sm text-danger">{dailyState.error}</p>}
        {dailyState?.ok && <p className="text-sm text-good">Guardado ✓</p>}
      </form>
    </div>
  );
}
