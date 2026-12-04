"use client";

import { useSyncExternalStore } from "react";
import {
  evaluateAppUpdate,
  isAllowedApkDownloadUrl,
  normalizeBuildKind,
  type AppVersionResponse,
  type AvailableUpdate,
  type InstalledAndroidInfo,
} from "./app-update";
import { isCapacitorNativeApp, isNativeDailyReminderAvailable } from "./native-daily-reminder";

export const SW_UPDATE_AVAILABLE_EVENT = "gp:sw-update-available";

const SNOOZE_STORAGE_KEY = "gp:update-dismissed";
const CHECK_THROTTLE_MS = 30_000;
const PERIODIC_CHECK_MS = 5 * 60_000;
const INITIAL_CHECK_DELAY_MS = 1_500;

export type NativeAppInfo = {
  packageName: string;
  versionCode: number;
  versionName: string;
  commitSha: string;
  buildKind: string;
  builtAt: string;
  sdkInt: number;
  canRequestPackageInstalls: boolean;
  hasPendingApk: boolean;
  supportsInAppUpdate: boolean;
};

export type NativeUpdateProgressEvent = {
  stage: "downloading" | "verifying" | "permission_required" | "installing" | "error";
  progress: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
};

type PluginListenerHandle = { remove: () => Promise<void> | void };

type AppUpdaterPluginInterface = {
  getAppInfo(): Promise<NativeAppInfo>;
  requestInstallPermission(): Promise<{ granted: boolean; openedSettings: boolean }>;
  downloadAndInstall(options: {
    url: string;
    expectedSha256?: string | null;
    versionCode?: number | null;
  }): Promise<{ status: "installer_launched" | "permission_required"; downloaded: boolean }>;
  installPendingApk(): Promise<{ launched: boolean; reason?: string }>;
  openExternalUrl(options: { url: string }): Promise<{ opened: boolean }>;
  addListener(
    eventName: "updateProgress",
    listener: (event: NativeUpdateProgressEvent) => void,
  ): Promise<PluginListenerHandle> | PluginListenerHandle;
};

type CapacitorWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      AppUpdater?: AppUpdaterPluginInterface;
    };
  };
};

export type UpdateActionPhase =
  | "idle"
  | "reloading-web"
  | "downloading-apk"
  | "verifying-apk"
  | "awaiting-install-permission"
  | "installer-opened"
  | "legacy-download-started"
  | "error";

export type AppUpdateSnapshot = {
  checking: boolean;
  hasChecked: boolean;
  lastCheckedAt: string | null;
  clientBuildId: string;
  clientCommitSha: string | null;
  remote: AppVersionResponse | null;
  installedAndroid: InstalledAndroidInfo | null;
  serviceWorkerWaiting: boolean;
  update: AvailableUpdate;
  dismissedKey: string | null;
  phase: UpdateActionPhase;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
};

function getAppUpdaterPlugin(): AppUpdaterPluginInterface | null {
  if (typeof window === "undefined") return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return null;
  if (typeof cap.isNativePlatform === "function" && !cap.isNativePlatform()) return null;
  return cap.Plugins?.AppUpdater ?? null;
}

export function isNativeAppUpdaterAvailable(): boolean {
  return getAppUpdaterPlugin() !== null;
}

export async function readInstalledAndroidInfo(): Promise<InstalledAndroidInfo | null> {
  if (typeof window === "undefined") return null;
  if (!isCapacitorNativeApp()) return null;

  const plugin = getAppUpdaterPlugin();
  const hasDailyReminder = isNativeDailyReminderAvailable();

  if (!plugin) {
    return {
      isCapacitorNative: true,
      supportsInAppUpdate: false,
      hasDailyReminder,
      packageName: "app.gymplanner.android",
      versionCode: 1,
      versionName: "1.0",
      commitSha: null,
      buildKind: null,
      builtAt: null,
      canRequestPackageInstalls: false,
      hasPendingApk: false,
    };
  }

  try {
    const info = await plugin.getAppInfo();
    return {
      isCapacitorNative: true,
      supportsInAppUpdate: Boolean(info.supportsInAppUpdate ?? true),
      hasDailyReminder,
      packageName: info.packageName || "app.gymplanner.android",
      versionCode: typeof info.versionCode === "number" && info.versionCode > 0 ? info.versionCode : null,
      versionName: info.versionName || null,
      commitSha: info.commitSha || null,
      buildKind: normalizeBuildKind(info.buildKind),
      builtAt: info.builtAt || null,
      canRequestPackageInstalls: Boolean(info.canRequestPackageInstalls),
      hasPendingApk: Boolean(info.hasPendingApk),
    };
  } catch {
    return {
      isCapacitorNative: true,
      supportsInAppUpdate: false,
      hasDailyReminder,
      packageName: "app.gymplanner.android",
      versionCode: 1,
      versionName: "1.0",
      commitSha: null,
      buildKind: null,
      builtAt: null,
      canRequestPackageInstalls: false,
      hasPendingApk: false,
    };
  }
}

export function openExternalApkUrl(url: string): void {
  if (typeof window === "undefined") return;
  if (!isAllowedApkDownloadUrl(url)) return;

  const plugin = getAppUpdaterPlugin();
  if (plugin) {
    void plugin.openExternalUrl({ url }).catch(() => {
      triggerAnchorDownload(url);
    });
    return;
  }
  triggerAnchorDownload(url);
}

function triggerAnchorDownload(url: string): void {
  try {
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener noreferrer";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    window.location.assign(url);
  }
}

function readSnoozedKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(SNOOZE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSnoozedKey(key: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (key) {
      sessionStorage.setItem(SNOOZE_STORAGE_KEY, key);
    } else {
      sessionStorage.removeItem(SNOOZE_STORAGE_KEY);
    }
  } catch {}
}

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_APP_BUILD_ID?.trim() || "dev";
const CLIENT_COMMIT_SHA = process.env.NEXT_PUBLIC_APP_COMMIT_SHA?.trim() || null;

let snapshot: AppUpdateSnapshot = {
  checking: false,
  hasChecked: false,
  lastCheckedAt: null,
  clientBuildId: CLIENT_BUILD_ID,
  clientCommitSha: CLIENT_COMMIT_SHA,
  remote: null,
  installedAndroid: null,
  serviceWorkerWaiting: false,
  update: { kind: "none", updateKey: null },
  dismissedKey: null,
  phase: "idle",
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  errorMessage: null,
};

const listeners = new Set<() => void>();
let lastCheckStartedAt = 0;
let activeCheckPromise: Promise<AppUpdateSnapshot> | null = null;
let lifecycleCleanup: (() => void) | null = null;
let progressHandle: PluginListenerHandle | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function setSnapshot(patch: Partial<AppUpdateSnapshot>) {
  const next: AppUpdateSnapshot = { ...snapshot, ...patch };
  next.update = evaluateAppUpdate({
    clientBuildId: next.clientBuildId,
    remote: next.remote,
    installedAndroid: next.installedAndroid,
    serviceWorkerWaiting: next.serviceWorkerWaiting,
  });
  snapshot = next;
  emit();
}

async function detectServiceWorkerWaiting(): Promise<boolean> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return Boolean(reg?.waiting && navigator.serviceWorker.controller);
  } catch {
    return false;
  }
}

async function triggerServiceWorkerCheck(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
  } catch {}
}

async function clearWebAppCaches(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("shell-") || key.startsWith("pages-"))
          .map((key) => window.caches.delete(key)),
      );
    }
  } catch {}
}

async function activateWaitingServiceWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg?.waiting) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        navigator.serviceWorker.removeEventListener("controllerchange", done);
        resolve();
      };
      navigator.serviceWorker.addEventListener("controllerchange", done);
      reg.waiting?.postMessage({ type: "SKIP_WAITING" });
      window.setTimeout(done, 1_200);
    });
  } catch {}
}

function ensureProgressSubscription() {
  if (progressHandle) return;
  const plugin = getAppUpdaterPlugin();
  if (!plugin) return;

  try {
    const maybePromise = plugin.addListener("updateProgress", (ev) => {
      if (ev.stage === "downloading") {
        setSnapshot({
          phase: "downloading-apk",
          progress: Math.max(0, Math.min(100, Math.round(ev.progress || 0))),
          downloadedBytes: ev.downloadedBytes ?? 0,
          totalBytes: ev.totalBytes ?? 0,
          errorMessage: null,
        });
      } else if (ev.stage === "verifying") {
        setSnapshot({
          phase: "verifying-apk",
          progress: 100,
          errorMessage: null,
        });
      } else if (ev.stage === "permission_required") {
        setSnapshot({
          phase: "awaiting-install-permission",
          progress: 100,
          errorMessage: null,
        });
      } else if (ev.stage === "installing") {
        setSnapshot({
          phase: "installer-opened",
          progress: 100,
          errorMessage: null,
        });
      } else if (ev.stage === "error") {
        setSnapshot({
          phase: "error",
          errorMessage: ev.message || "No se pudo descargar la actualización.",
        });
      }
    });

    if (maybePromise && typeof (maybePromise as Promise<PluginListenerHandle>).then === "function") {
      (maybePromise as Promise<PluginListenerHandle>)
        .then((handle) => {
          progressHandle = handle;
        })
        .catch(() => {});
    } else {
      progressHandle = maybePromise as PluginListenerHandle;
    }
  } catch {}
}

function mapNativeUpdateError(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (msg.includes("checksum_mismatch")) {
    return "El archivo descargado no coincide con la firma esperada. Inténtalo de nuevo.";
  }
  if (msg.includes("invalid_apk")) {
    return "La descarga no devolvió un APK válido. Reintenta en unos segundos.";
  }
  if (msg.includes("invalid_url")) {
    return "La dirección de descarga de la actualización no es válida.";
  }
  if (msg.includes("download_in_progress")) {
    return "Ya hay una descarga en curso.";
  }
  return "No se pudo completar la descarga automática. Puedes reintentar o descargar el APK directamente.";
}

export async function checkForAppUpdates(options?: { force?: boolean }): Promise<AppUpdateSnapshot> {
  if (typeof window === "undefined") return snapshot;
  const force = Boolean(options?.force);

  if (activeCheckPromise) return activeCheckPromise;

  const now = Date.now();
  if (!force && lastCheckStartedAt > 0 && now - lastCheckStartedAt < CHECK_THROTTLE_MS) {
    return snapshot;
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return snapshot;
  }

  lastCheckStartedAt = now;
  setSnapshot({ checking: true, dismissedKey: readSnoozedKey() });

  activeCheckPromise = (async () => {
    try {
      const [installedAndroid, swWaiting] = await Promise.all([
        readInstalledAndroidInfo(),
        detectServiceWorkerWaiting(),
      ]);

      // Si el usuario volvió de activar "Permitir desde esta fuente", lanzamos el instalador ya descargado.
      if (
        snapshot.phase === "awaiting-install-permission" &&
        installedAndroid?.canRequestPackageInstalls &&
        installedAndroid.hasPendingApk
      ) {
        const plugin = getAppUpdaterPlugin();
        if (plugin) {
          try {
            const installRes = await plugin.installPendingApk();
            if (installRes?.launched) {
              setSnapshot({
                installedAndroid,
                phase: "installer-opened",
                errorMessage: null,
              });
            }
          } catch {}
        }
      }

      void triggerServiceWorkerCheck();

      const includeAndroid = Boolean(installedAndroid?.isCapacitorNative);
      const query = new URLSearchParams();
      if (!includeAndroid) query.set("android", "0");
      if (force) query.set("force", "1");
      query.set("t", String(Date.now()));

      const res = await fetch(`/api/app-version?${query.toString()}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      let remote: AppVersionResponse | null = snapshot.remote;
      if (res.ok) {
        remote = (await res.json()) as AppVersionResponse;
      }

      const swWaitingAfter = swWaiting || (await detectServiceWorkerWaiting());

      setSnapshot({
        checking: false,
        hasChecked: true,
        lastCheckedAt: new Date().toISOString(),
        remote,
        installedAndroid,
        serviceWorkerWaiting: swWaitingAfter,
      });
    } catch {
      setSnapshot({ checking: false, hasChecked: true });
    } finally {
      activeCheckPromise = null;
    }
    return snapshot;
  })();

  return activeCheckPromise;
}

export async function applyAvailableUpdate(): Promise<void> {
  if (typeof window === "undefined") return;
  const current = snapshot.update;
  if (current.kind === "none") return;

  if (current.kind === "web") {
    setSnapshot({ phase: "reloading-web", errorMessage: null });
    writeSnoozedKey(null);
    await clearWebAppCaches();
    await activateWaitingServiceWorker();
    window.location.reload();
    return;
  }

  // Actualización de APK Android
  if (current.mode === "legacy-download") {
    setSnapshot({ phase: "legacy-download-started", errorMessage: null });
    openExternalApkUrl(current.release.apkUrl);
    return;
  }

  const plugin = getAppUpdaterPlugin();
  if (!plugin) {
    setSnapshot({ phase: "legacy-download-started", errorMessage: null });
    openExternalApkUrl(current.release.apkUrl);
    return;
  }

  ensureProgressSubscription();
  setSnapshot({
    phase: "downloading-apk",
    progress: 0,
    downloadedBytes: 0,
    totalBytes: current.release.apkSize ?? 0,
    errorMessage: null,
  });

  try {
    const res = await plugin.downloadAndInstall({
      url: current.release.apkUrl,
      expectedSha256: current.release.sha256,
      versionCode: current.release.versionCode,
    });
    if (res?.status === "permission_required") {
      setSnapshot({
        phase: "awaiting-install-permission",
        progress: 100,
        errorMessage: null,
      });
    } else {
      setSnapshot({
        phase: "installer-opened",
        progress: 100,
        errorMessage: null,
      });
    }
  } catch (err) {
    setSnapshot({
      phase: "error",
      errorMessage: mapNativeUpdateError(err),
    });
  }
}

export async function resumePendingAndroidInstall(): Promise<void> {
  const plugin = getAppUpdaterPlugin();
  if (!plugin) {
    if (snapshot.update.kind === "android-apk") {
      openExternalApkUrl(snapshot.update.release.apkUrl);
    }
    return;
  }

  try {
    const info = await readInstalledAndroidInfo();
    if (info) setSnapshot({ installedAndroid: info });

    if (!info?.canRequestPackageInstalls) {
      await plugin.requestInstallPermission();
      return;
    }

    if (info.hasPendingApk) {
      const res = await plugin.installPendingApk();
      if (res?.launched) {
        setSnapshot({ phase: "installer-opened", errorMessage: null });
        return;
      }
    }

    await applyAvailableUpdate();
  } catch (err) {
    setSnapshot({ phase: "error", errorMessage: mapNativeUpdateError(err) });
  }
}

export function dismissCurrentUpdate(): void {
  const key = snapshot.update.updateKey;
  if (!key) return;
  writeSnoozedKey(key);
  setSnapshot({ dismissedKey: key });
}

function attachLifecycle() {
  if (typeof window === "undefined" || lifecycleCleanup) return;

  // Inicializa el snooze almacenado en la sesión actual.
  const initialSnooze = readSnoozedKey();
  if (initialSnooze !== snapshot.dismissedKey) {
    snapshot = { ...snapshot, dismissedKey: initialSnooze };
  }

  const initialTimer = window.setTimeout(() => {
    void checkForAppUpdates();
  }, INITIAL_CHECK_DELAY_MS);

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      void checkForAppUpdates({ force: snapshot.phase === "awaiting-install-permission" });
    }
  };
  const onFocus = () => {
    void checkForAppUpdates({ force: snapshot.phase === "awaiting-install-permission" });
  };
  const onOnline = () => {
    void checkForAppUpdates();
  };
  const onSwUpdate = () => {
    setSnapshot({ serviceWorkerWaiting: true });
    void checkForAppUpdates({ force: true });
  };

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      void checkForAppUpdates();
    }
  }, PERIODIC_CHECK_MS);

  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onFocus);
  window.addEventListener("online", onOnline);
  window.addEventListener(SW_UPDATE_AVAILABLE_EVENT, onSwUpdate);

  lifecycleCleanup = () => {
    window.clearTimeout(initialTimer);
    window.clearInterval(intervalId);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("online", onOnline);
    window.removeEventListener(SW_UPDATE_AVAILABLE_EVENT, onSwUpdate);
    lifecycleCleanup = null;
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  attachLifecycle();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && lifecycleCleanup) {
      lifecycleCleanup();
    }
  };
}

function getSnapshot(): AppUpdateSnapshot {
  return snapshot;
}

export function useAppUpdate(): AppUpdateSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
