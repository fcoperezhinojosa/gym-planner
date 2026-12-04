import type { UpcomingWorkoutReminderDay } from "./workout-motivation";

/**
 * Puente sin dependencias hacia el plugin nativo Android (Capacitor: DailyReminder)
 * para programar:
 * - el recordatorio diario local de Cierre del día con AlarmManager (abre `/cierre`),
 * - el aviso motivador de inicio de rutina con AlarmManager (abre `/`).
 *
 * En navegador/PWA normal todas las llamadas nativas son no-op seguras.
 */

export type NativeDailyReminderStatus = {
  enabled: boolean;
  hour: number;
  minute: number;
  configured: boolean;
  nextTriggerAtMs: number;
  hasNotificationPermission: boolean;
  canScheduleExactAlarms: boolean;
  batteryUnrestricted: boolean;
  supportsWorkout?: boolean;
};

export type NativeWorkoutReminderStatus = {
  enabled: boolean;
  hour: number;
  minute: number;
  tone: string;
  configured: boolean;
  nextTriggerAtMs: number;
  hasNotificationPermission: boolean;
  canScheduleExactAlarms: boolean;
  batteryUnrestricted: boolean;
};

export type NativeOpenRouteEvent = {
  path: string;
};

type PluginListenerHandle = { remove: () => Promise<void> | void };

type DailyReminderPluginInterface = {
  getStatus(): Promise<NativeDailyReminderStatus>;
  configure(options: { enabled: boolean; hour: number; minute?: number }): Promise<NativeDailyReminderStatus>;
  getWorkoutStatus(): Promise<NativeWorkoutReminderStatus>;
  configureWorkout(options: {
    enabled: boolean;
    hour: number;
    minute?: number;
    tone?: string;
    upcomingDays?: Record<string, UpcomingWorkoutReminderDay>;
  }): Promise<NativeWorkoutReminderStatus>;
  requestNotificationPermission(): Promise<NativeDailyReminderStatus>;
  sendTest(): Promise<{ sent: boolean; reason?: string }>;
  sendWorkoutTest(options?: { title?: string; body?: string }): Promise<{ sent: boolean; reason?: string }>;
  consumePendingRoute(): Promise<{ path: string | null }>;
  addListener(
    eventName: "openRoute",
    listener: (event: NativeOpenRouteEvent) => void,
  ): Promise<PluginListenerHandle> | PluginListenerHandle;
};

type CapacitorWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      DailyReminder?: DailyReminderPluginInterface;
      RestTimer?: unknown;
    };
  };
};

function getCapacitor() {
  if (typeof window === "undefined") return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return null;
  if (typeof cap.isNativePlatform === "function" && !cap.isNativePlatform()) return null;
  return cap;
}

function getPlugin(): DailyReminderPluginInterface | null {
  return getCapacitor()?.Plugins?.DailyReminder ?? null;
}

/** True cuando la web corre dentro de la APK Android de Capacitor (tenga o no el plugin nuevo). */
export function isCapacitorNativeApp(): boolean {
  const cap = getCapacitor();
  if (!cap) return false;
  return Boolean(cap.Plugins?.DailyReminder || cap.Plugins?.RestTimer || cap.getPlatform?.() === "android");
}

/** True cuando la APK Android incluye el plugin nativo DailyReminder. */
export function isNativeDailyReminderAvailable(): boolean {
  return getPlugin() !== null;
}

export async function getNativeDailyReminderStatus(): Promise<NativeDailyReminderStatus | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getStatus();
  } catch {
    return null;
  }
}

export async function configureNativeDailyReminder(options: {
  enabled: boolean;
  hour: number;
  minute?: number;
}): Promise<NativeDailyReminderStatus | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.configure({
      enabled: options.enabled,
      hour: options.hour,
      minute: options.minute ?? 0,
    });
  } catch {
    return null;
  }
}

export async function getNativeWorkoutReminderStatus(): Promise<NativeWorkoutReminderStatus | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getWorkoutStatus();
  } catch {
    return null;
  }
}

export async function configureNativeWorkoutReminder(options: {
  enabled: boolean;
  hour: number;
  minute?: number;
  tone?: string;
  upcomingDays?: Record<string, UpcomingWorkoutReminderDay>;
}): Promise<NativeWorkoutReminderStatus | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.configureWorkout({
      enabled: options.enabled,
      hour: options.hour,
      minute: options.minute ?? 0,
      tone: options.tone ?? "auto",
      ...(options.upcomingDays ? { upcomingDays: options.upcomingDays } : {}),
    });
  } catch {
    return null;
  }
}

export async function requestNativeDailyReminderPermission(): Promise<NativeDailyReminderStatus | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.requestNotificationPermission();
  } catch {
    return null;
  }
}

export async function sendNativeDailyReminderTest(): Promise<{ sent: boolean; reason?: string } | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.sendTest();
  } catch {
    return null;
  }
}

export async function sendNativeWorkoutReminderTest(options?: {
  title?: string;
  body?: string;
}): Promise<{ sent: boolean; reason?: string } | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.sendWorkoutTest(options ?? {});
  } catch {
    return null;
  }
}

export async function consumeNativePendingRoute(): Promise<string | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.consumePendingRoute();
    return typeof res?.path === "string" && res.path.length > 0 ? res.path : null;
  } catch {
    return null;
  }
}

export function subscribeNativeOpenRoute(listener: (event: NativeOpenRouteEvent) => void): () => void {
  const plugin = getPlugin();
  if (!plugin) return () => {};
  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  try {
    const maybePromise = plugin.addListener("openRoute", (ev) => {
      if (!disposed) listener(ev);
    });
    if (maybePromise && typeof (maybePromise as Promise<PluginListenerHandle>).then === "function") {
      (maybePromise as Promise<PluginListenerHandle>)
        .then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handle = h;
          }
        })
        .catch(() => {});
    } else {
      handle = maybePromise as PluginListenerHandle;
    }
  } catch {}

  return () => {
    disposed = true;
    try {
      void handle?.remove();
    } catch {}
  };
}

/** Decide si debemos sincronizar las preferencias del perfil hacia la alarma nativa Android. */
export function shouldAutoSyncNativeReminder(
  nativeStatus: Pick<NativeDailyReminderStatus, "configured" | "enabled" | "hour" | "minute">,
  serverPrefs: { enabled: boolean; hour: number; minute?: number },
): boolean {
  const targetMinute = serverPrefs.minute ?? 0;
  return (
    !nativeStatus.configured ||
    nativeStatus.enabled !== serverPrefs.enabled ||
    nativeStatus.hour !== serverPrefs.hour ||
    nativeStatus.minute !== targetMinute
  );
}

/** Decide si debemos sincronizar las preferencias del aviso de rutina hacia Android. */
export function shouldAutoSyncNativeWorkoutReminder(
  nativeStatus: Pick<NativeWorkoutReminderStatus, "configured" | "enabled" | "hour" | "minute" | "tone">,
  serverPrefs: { enabled: boolean; hour: number; minute: number; tone: string },
): boolean {
  return (
    !nativeStatus.configured ||
    nativeStatus.enabled !== serverPrefs.enabled ||
    nativeStatus.hour !== serverPrefs.hour ||
    nativeStatus.minute !== serverPrefs.minute ||
    nativeStatus.tone !== serverPrefs.tone
  );
}

/** Formatea la próxima hora programada en Android ("Hoy a las 21:00", "Mañana a las 21:00"…). */
export function formatNextReminderLabel(nextTriggerAtMs: number, nowMs = Date.now()): string | null {
  if (!Number.isFinite(nextTriggerAtMs) || nextTriggerAtMs <= 0) return null;
  const target = new Date(nextTriggerAtMs);
  const now = new Date(nowMs);
  const hh = String(target.getHours()).padStart(2, "0");
  const mm = String(target.getMinutes()).padStart(2, "0");

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(target) - startOfDay(now)) / 86_400_000);

  if (diffDays === 0) return `Hoy a las ${hh}:${mm}`;
  if (diffDays === 1) return `Mañana a las ${hh}:${mm}`;
  const dd = String(target.getDate()).padStart(2, "0");
  const mo = String(target.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mo} a las ${hh}:${mm}`;
}
