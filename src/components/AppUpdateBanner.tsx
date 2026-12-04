"use client";

import { formatBytes } from "@/lib/app-update";
import {
  applyAvailableUpdate,
  dismissCurrentUpdate,
  openExternalApkUrl,
  resumePendingAndroidInstall,
  useAppUpdate,
} from "@/lib/native-app-updater";
import { Button, cx } from "./ui";

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
    </svg>
  );
}

/**
 * Aviso global en la parte superior de la app cuando se detecta una nueva versión
 * (despliegue web/PWA o nueva APK Android) con actualización en un solo clic.
 */
export function AppUpdateBanner() {
  const state = useAppUpdate();
  const { update, dismissedKey, phase, progress, downloadedBytes, totalBytes, errorMessage } = state;

  if (update.kind === "none") return null;

  const isBusy =
    phase === "reloading-web" || phase === "downloading-apk" || phase === "verifying-apk";

  if (dismissedKey === update.updateKey && phase === "idle") {
    return null;
  }

  const isAndroid = update.kind === "android-apk";
  const versionBadge = isAndroid ? update.targetVersionLabel : update.targetLabel;
  const sizeLabel = isAndroid ? formatBytes(update.release.apkSize) : null;

  let title = "Nueva versión disponible";
  let description = "La app se ha actualizado. Pulsa para cargar los últimos cambios.";
  let ctaLabel = "Actualizar";
  let onPrimaryClick: () => void = () => void applyAvailableUpdate();

  if (phase === "reloading-web") {
    title = "Actualizando la app…";
    description = "Limpiando caché y cargando la nueva versión.";
    ctaLabel = "Actualizando…";
  } else if (isAndroid) {
    title =
      update.mode === "legacy-download"
        ? "Actualiza la app Android"
        : "Nueva versión de la app Android";

    if (phase === "downloading-apk") {
      const downloadedStr = formatBytes(downloadedBytes);
      const totalStr = formatBytes(totalBytes) ?? sizeLabel;
      description =
        totalStr && downloadedStr
          ? `Descargando actualización (${downloadedStr} de ${totalStr})…`
          : `Descargando actualización (${progress}%)…`;
      ctaLabel = `${progress}%`;
    } else if (phase === "verifying-apk") {
      description = "Comprobando integridad del archivo antes de instalar…";
      ctaLabel = "Verificando…";
    } else if (phase === "awaiting-install-permission") {
      description =
        "Activa «Permitir desde esta fuente» para Gym Planner y vuelve atrás: la instalación se abrirá sola.";
      ctaLabel = "Instalar ahora";
      onPrimaryClick = () => void resumePendingAndroidInstall();
    } else if (phase === "installer-opened") {
      description = update.signingMismatchLikely
        ? "Instalador abierto. Confirma «Actualizar» (si Android indica conflicto de firma con una versión de pruebas anterior, reinstala la nueva APK)."
        : "Instalador abierto. Confirma «Actualizar» en Android para terminar.";
      ctaLabel = "Reabrir instalador";
      onPrimaryClick = () => void resumePendingAndroidInstall();
    } else if (phase === "legacy-download-started") {
      description =
        "Descarga iniciada. Abre el archivo gym-planner-android.apk desde tus notificaciones para instalarlo.";
      ctaLabel = "Descargar otra vez";
    } else if (phase === "error") {
      description = errorMessage || "No se pudo completar la actualización automática.";
      ctaLabel = "Reintentar";
    } else if (update.mode === "legacy-download") {
      description =
        "Instala esta APK para aplicar los cambios nuevos y activar futuras actualizaciones en 1 clic.";
      ctaLabel = "Actualizar ahora";
    } else {
      description = sizeLabel
        ? `Hay cambios nuevos listos (${sizeLabel}). Actualízala con un solo clic.`
        : "Hay cambios nuevos listos en la app. Actualízala con un solo clic.";
      ctaLabel = "Actualizar ahora";
    }
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="sticky top-2 z-40 mx-auto w-full max-w-3xl px-4 pt-3 md:px-8"
    >
      <div className="rounded-2xl border border-warn/45 bg-warn-soft/95 px-3.5 py-3 text-fg shadow-md backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-warn/15 text-warn">
            <WarningIcon />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold leading-tight text-fg">{title}</p>
              {versionBadge && (
                <span className="rounded-full bg-warn/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-warn">
                  {versionBadge}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-snug text-fg/80">{description}</p>
          </div>

          <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
            {isAndroid && phase === "error" && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => openExternalApkUrl(update.release.apkUrl)}
              >
                Descargar APK
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={onPrimaryClick}
              className="flex-1 bg-fg text-bg hover:brightness-110 sm:flex-initial"
            >
              {ctaLabel}
            </Button>
            {!isBusy && (
              <button
                type="button"
                onClick={dismissCurrentUpdate}
                aria-label="Posponer aviso de actualización"
                title="Ahora no"
                className={cx(
                  "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg/70 transition",
                  "hover:bg-fg/10 hover:text-fg",
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {(phase === "downloading-apk" || phase === "verifying-apk") && (
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-fg/15">
            <div
              className="h-full rounded-full bg-warn transition-[width] duration-200"
              style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
