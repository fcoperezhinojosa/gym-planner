"use client";

import { formatAndroidVersionLabel, formatBytes, shortSha } from "@/lib/app-update";
import {
  applyAvailableUpdate,
  checkForAppUpdates,
  openExternalApkUrl,
  resumePendingAndroidInstall,
  useAppUpdate,
} from "@/lib/native-app-updater";
import { toast } from "./Toast";
import { Button, Card } from "./ui";

export function AppVersionCard() {
  const state = useAppUpdate();
  const {
    checking,
    clientBuildId,
    clientCommitSha,
    installedAndroid,
    remote,
    update,
    phase,
    progress,
    errorMessage,
  } = state;

  const isBusy =
    phase === "reloading-web" || phase === "downloading-apk" || phase === "verifying-apk";

  const webLabel =
    shortSha(clientCommitSha) ??
    (clientBuildId === "dev" ? "desarrollo" : clientBuildId.slice(0, 10));

  const installedAndroidLabel = installedAndroid
    ? formatAndroidVersionLabel({
        versionName: installedAndroid.versionName,
        versionCode: installedAndroid.versionCode,
        shortSha: shortSha(installedAndroid.commitSha),
      }) ?? "v1.0"
    : null;

  const latestAndroidLabel = remote?.android
    ? formatAndroidVersionLabel({
        versionName: remote.android.versionName,
        versionCode: remote.android.versionCode,
        shortSha: remote.android.shortSha,
      })
    : null;

  async function handleManualCheck() {
    const next = await checkForAppUpdates({ force: true });
    if (next.update.kind === "none") {
      toast("La app está en la última versión");
    } else if (next.update.kind === "android-apk") {
      toast("Hay una nueva versión de la app Android disponible", "neutral");
    } else {
      toast("Hay una nueva versión web lista para actualizar", "neutral");
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Versión y actualizaciones</h2>
          <p className="text-xs text-muted">
            Comprueba automáticamente cuando hay cambios y permite actualizar con un solo clic.
          </p>
        </div>
        {update.kind === "none" ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-good/15 px-2.5 py-1 text-xs font-semibold text-good">
            <span className="h-1.5 w-1.5 rounded-full bg-good" />
            Al día
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">
            <span className="h-1.5 w-1.5 rounded-full bg-warn" />
            Actualización disponible
          </span>
        )}
      </div>

      <dl className="mt-3 space-y-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Versión web</dt>
          <dd className="font-mono font-medium text-fg">{webLabel}</dd>
        </div>
        {installedAndroid?.isCapacitorNative && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">App Android instalada</dt>
            <dd className="font-mono font-medium text-fg">
              {installedAndroidLabel}
              {installedAndroid.versionCode ? ` (build ${installedAndroid.versionCode})` : ""}
            </dd>
          </div>
        )}
        {installedAndroid?.isCapacitorNative && latestAndroidLabel && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">Última APK publicada</dt>
            <dd className="font-mono font-medium text-fg">
              {latestAndroidLabel}
              {remote?.android?.apkSize ? ` · ${formatBytes(remote.android.apkSize)}` : ""}
            </dd>
          </div>
        )}
      </dl>

      {phase === "error" && errorMessage && (
        <p className="mt-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {errorMessage}
        </p>
      )}

      {(phase === "downloading-apk" || phase === "verifying-apk") && (
        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{phase === "verifying-apk" ? "Verificando descarga…" : "Descargando APK…"}</span>
            <span className="font-mono tabular">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-card-2">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200"
              style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {update.kind !== "none" && (
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={() =>
              void (phase === "awaiting-install-permission" || phase === "installer-opened"
                ? resumePendingAndroidInstall()
                : applyAvailableUpdate())
            }
          >
            {phase === "downloading-apk"
              ? `Descargando ${progress}%…`
              : phase === "verifying-apk"
                ? "Verificando…"
                : phase === "reloading-web"
                  ? "Actualizando…"
                  : phase === "awaiting-install-permission"
                    ? "Instalar ahora"
                    : "Actualizar ahora"}
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={checking || isBusy}
          onClick={() => void handleManualCheck()}
        >
          {checking ? "Comprobando…" : "Buscar actualizaciones"}
        </Button>

        {update.kind === "android-apk" && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => openExternalApkUrl(update.release.apkUrl)}
          >
            Descargar APK
          </Button>
        )}
      </div>
    </Card>
  );
}
