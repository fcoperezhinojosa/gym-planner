/**
 * Tipos y lógica pura para detectar actualizaciones de la app (Web/PWA y APK Android)
 * y validar URLs de descarga de forma segura.
 */

export const DEFAULT_GITHUB_REPO = "fcoperezhinojosa/gym-planner";
export const ANDROID_RELEASE_TAG = "android-latest";
export const ANDROID_APK_ASSET_NAME = "gym-planner-android.apk";
export const ANDROID_VERSION_ASSET_NAME = "android-version.json";

export type WebVersionInfo = {
  buildId: string;
  commitSha: string | null;
  shortSha: string | null;
  builtAt: string | null;
};

export type AndroidReleaseInfo = {
  versionCode: number | null;
  versionName: string | null;
  commitSha: string | null;
  shortSha: string | null;
  buildKind: "release" | "debug" | null;
  builtAt: string | null;
  apkUrl: string;
  apkSize: number | null;
  sha256: string | null;
  releaseUrl: string;
  source: "manifest" | "github-api";
};

export type AppVersionResponse = {
  web: WebVersionInfo;
  android: AndroidReleaseInfo | null;
  checkedAt: string;
};

export type InstalledAndroidInfo = {
  isCapacitorNative: boolean;
  supportsInAppUpdate: boolean;
  hasDailyReminder: boolean;
  packageName: string | null;
  versionCode: number | null;
  versionName: string | null;
  commitSha: string | null;
  buildKind: "release" | "debug" | null;
  builtAt: string | null;
  canRequestPackageInstalls: boolean;
  hasPendingApk: boolean;
};

export type AvailableUpdate =
  | {
      kind: "none";
      updateKey: null;
    }
  | {
      kind: "web";
      updateKey: string;
      reason: "build-changed" | "service-worker";
      targetLabel: string | null;
    }
  | {
      kind: "android-apk";
      updateKey: string;
      mode: "native-install" | "legacy-download";
      release: AndroidReleaseInfo;
      installedVersionLabel: string | null;
      targetVersionLabel: string | null;
      signingMismatchLikely: boolean;
    };

export function getGithubRepo(): string {
  const raw = process.env.NEXT_PUBLIC_GITHUB_REPO?.trim() || DEFAULT_GITHUB_REPO;
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(raw) ? raw : DEFAULT_GITHUB_REPO;
}

export function getAndroidApkDownloadUrl(repo = getGithubRepo()): string {
  return `https://github.com/${repo}/releases/download/${ANDROID_RELEASE_TAG}/${ANDROID_APK_ASSET_NAME}`;
}

export function getAndroidVersionAssetUrl(repo = getGithubRepo()): string {
  return `https://github.com/${repo}/releases/download/${ANDROID_RELEASE_TAG}/${ANDROID_VERSION_ASSET_NAME}`;
}

export function getAndroidReleasePageUrl(repo = getGithubRepo()): string {
  return `https://github.com/${repo}/releases/tag/${ANDROID_RELEASE_TAG}`;
}

export function normalizeSha(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!/^[0-9a-f]{7,40}$/.test(cleaned)) return null;
  return cleaned;
}

export function shortSha(raw: string | null | undefined): string | null {
  const norm = normalizeSha(raw);
  return norm ? norm.slice(0, 7) : null;
}

export function normalizeSha256(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/^sha256:/, "");
  return /^[0-9a-f]{64}$/.test(cleaned) ? cleaned : null;
}

export function normalizeBuildKind(raw: string | null | undefined): "release" | "debug" | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "release" || v === "debug") return v;
  return null;
}

/**
 * Permite únicamente descargas HTTPS desde GitHub Releases o Vercel para evitar redirecciones inseguras.
 */
export function isAllowedApkDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "github.com" ||
      host === "objects.githubusercontent.com" ||
      host === "release-assets.githubusercontent.com" ||
      host === "github-releases.githubusercontent.com" ||
      host.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

/**
 * Parsea el JSON publicado en `android-version.json` junto a la APK en `android-latest`.
 */
export function parseAndroidVersionManifest(
  raw: unknown,
  repo = getGithubRepo(),
): AndroidReleaseInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const versionCode =
    typeof obj.versionCode === "number" && Number.isInteger(obj.versionCode) && obj.versionCode > 0
      ? obj.versionCode
      : null;
  const versionName =
    typeof obj.versionName === "string" && obj.versionName.trim().length > 0
      ? obj.versionName.trim()
      : versionCode !== null
        ? `1.0.${versionCode}`
        : null;
  const commitSha = normalizeSha(typeof obj.commitSha === "string" ? obj.commitSha : null);
  const short = shortSha(commitSha) ?? shortSha(typeof obj.shortSha === "string" ? obj.shortSha : null);
  const buildKind = normalizeBuildKind(typeof obj.buildKind === "string" ? obj.buildKind : null);
  const builtAt =
    typeof obj.builtAt === "string" && !Number.isNaN(Date.parse(obj.builtAt)) ? obj.builtAt : null;
  const rawApkUrl = typeof obj.apkUrl === "string" && obj.apkUrl.trim() ? obj.apkUrl.trim() : getAndroidApkDownloadUrl(repo);
  const apkUrl = isAllowedApkDownloadUrl(rawApkUrl) ? rawApkUrl : getAndroidApkDownloadUrl(repo);
  const apkSize =
    typeof obj.apkSize === "number" && Number.isFinite(obj.apkSize) && obj.apkSize > 0
      ? Math.round(obj.apkSize)
      : null;
  const sha256 = normalizeSha256(typeof obj.sha256 === "string" ? obj.sha256 : null);

  if (versionCode === null && !commitSha && !builtAt) return null;

  return {
    versionCode,
    versionName,
    commitSha,
    shortSha: short,
    buildKind,
    builtAt,
    apkUrl,
    apkSize,
    sha256,
    releaseUrl: getAndroidReleasePageUrl(repo),
    source: "manifest",
  };
}

/**
 * Fallback cuando `android-version.json` aún no existe en la release: extrae commit, tipo y SHA-256
 * de la respuesta de la API de GitHub Releases.
 */
export function parseGithubReleaseFallback(
  raw: unknown,
  repo = getGithubRepo(),
): AndroidReleaseInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const assets = Array.isArray(obj.assets) ? (obj.assets as Record<string, unknown>[]) : [];
  const apkAsset = assets.find((a) => a?.name === ANDROID_APK_ASSET_NAME) ?? null;
  if (!apkAsset) return null;

  const body = typeof obj.body === "string" ? obj.body : "";
  const commitMatch = /\bcommit\s+([0-9a-f]{7,40})\b/i.exec(body);
  const versionCodeMatch = /\b(?:versionCode|build)\s*[:=#]?\s*(\d+)\b/i.exec(body);
  const versionNameMatch = /\bv(\d+\.\d+\.\d+)\b/i.exec(body);
  const kindMatch = /\b(release|debug)\b/i.exec(body);

  const commitSha = normalizeSha(commitMatch?.[1] ?? null);
  const versionCode = versionCodeMatch ? Number(versionCodeMatch[1]) : null;
  const versionName = versionNameMatch?.[1] ?? (versionCode ? `1.0.${versionCode}` : null);
  const buildKind = normalizeBuildKind(kindMatch?.[1] ?? null);

  const rawApkUrl =
    typeof apkAsset.browser_download_url === "string"
      ? apkAsset.browser_download_url
      : typeof apkAsset.url === "string" && apkAsset.url.startsWith("https://github.com/")
        ? apkAsset.url
        : getAndroidApkDownloadUrl(repo);
  const apkUrl = isAllowedApkDownloadUrl(rawApkUrl) ? rawApkUrl : getAndroidApkDownloadUrl(repo);
  const apkSize =
    typeof apkAsset.size === "number" && Number.isFinite(apkAsset.size) && apkAsset.size > 0
      ? Math.round(apkAsset.size)
      : null;
  const sha256 = normalizeSha256(typeof apkAsset.digest === "string" ? apkAsset.digest : null);
  const builtAtRaw =
    typeof apkAsset.updated_at === "string"
      ? apkAsset.updated_at
      : typeof obj.published_at === "string"
        ? obj.published_at
        : null;
  const builtAt = builtAtRaw && !Number.isNaN(Date.parse(builtAtRaw)) ? builtAtRaw : null;

  return {
    versionCode: versionCode && Number.isInteger(versionCode) && versionCode > 0 ? versionCode : null,
    versionName,
    commitSha,
    shortSha: shortSha(commitSha),
    buildKind,
    builtAt,
    apkUrl,
    apkSize,
    sha256,
    releaseUrl: getAndroidReleasePageUrl(repo),
    source: "github-api",
  };
}

export function isWebUpdateAvailable(params: {
  clientBuildId: string | null | undefined;
  serverBuildId: string | null | undefined;
  serviceWorkerWaiting?: boolean;
}): { available: boolean; reason: "build-changed" | "service-worker" | null } {
  const client = params.clientBuildId?.trim() || "";
  const server = params.serverBuildId?.trim() || "";

  if (client && server && client !== "dev" && server !== "dev" && client !== server) {
    return { available: true, reason: "build-changed" };
  }
  if (params.serviceWorkerWaiting) {
    return { available: true, reason: "service-worker" };
  }
  return { available: false, reason: null };
}

export function formatAndroidVersionLabel(info: {
  versionName?: string | null;
  versionCode?: number | null;
  shortSha?: string | null;
}): string | null {
  if (info.versionName) {
    const clean = info.versionName.startsWith("v") ? info.versionName : `v${info.versionName}`;
    return clean;
  }
  if (info.versionCode && info.versionCode > 0) {
    return `build ${info.versionCode}`;
  }
  if (info.shortSha) {
    return info.shortSha;
  }
  return null;
}

export function formatBytes(bytes: number | null | undefined): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Decide si hay una actualización disponible y prioriza la actualización de APK Android
 * sobre la recarga web cuando ambas coinciden (instalar la APK ya recarga la web).
 */
export function evaluateAppUpdate(params: {
  clientBuildId: string | null | undefined;
  remote: AppVersionResponse | null;
  installedAndroid: InstalledAndroidInfo | null;
  serviceWorkerWaiting?: boolean;
}): AvailableUpdate {
  const { clientBuildId, remote, installedAndroid, serviceWorkerWaiting = false } = params;

  // 1. Comprobación de APK nativa Android cuando corre dentro de Capacitor.
  if (installedAndroid?.isCapacitorNative && remote?.android) {
    const rel = remote.android;
    const installedLabel = formatAndroidVersionLabel({
      versionName: installedAndroid.versionName,
      versionCode: installedAndroid.versionCode,
      shortSha: shortSha(installedAndroid.commitSha),
    });
    const targetLabel = formatAndroidVersionLabel({
      versionName: rel.versionName,
      versionCode: rel.versionCode,
      shortSha: rel.shortSha,
    });
    const signingMismatchLikely = Boolean(
      rel.buildKind === "debug" ||
        (installedAndroid.buildKind && rel.buildKind && installedAndroid.buildKind !== rel.buildKind),
    );

    if (!installedAndroid.supportsInAppUpdate) {
      // APK anterior al plugin AppUpdater: en cuanto exista un manifest con versionCode >= 2
      // o falte DailyReminder, avisamos para descargar la nueva APK en 1 toque.
      const hasNewerRelease =
        (rel.versionCode !== null && rel.versionCode >= 2) || !installedAndroid.hasDailyReminder;
      if (hasNewerRelease) {
        const key = `android:${rel.versionCode ?? rel.shortSha ?? rel.builtAt ?? "latest"}`;
        return {
          kind: "android-apk",
          updateKey: key,
          mode: "legacy-download",
          release: rel,
          installedVersionLabel: installedLabel ?? "v1.0",
          targetVersionLabel: targetLabel,
          signingMismatchLikely,
        };
      }
    } else {
      const hasHigherCode =
        rel.versionCode !== null &&
        installedAndroid.versionCode !== null &&
        rel.versionCode > installedAndroid.versionCode;

      const installedSha = normalizeSha(installedAndroid.commitSha);
      const remoteSha = normalizeSha(rel.commitSha);
      const installedMs = installedAndroid.builtAt ? Date.parse(installedAndroid.builtAt) : NaN;
      const remoteMs = rel.builtAt ? Date.parse(rel.builtAt) : NaN;

      const hasNewerFallbackCommit =
        rel.versionCode === null &&
        Boolean(installedSha && remoteSha && !installedSha.startsWith(remoteSha) && !remoteSha.startsWith(installedSha)) &&
        (!Number.isFinite(installedMs) || !Number.isFinite(remoteMs) || remoteMs > installedMs + 60_000);

      if (hasHigherCode || hasNewerFallbackCommit) {
        const key = `android:${rel.versionCode ?? rel.shortSha ?? rel.builtAt ?? "latest"}`;
        return {
          kind: "android-apk",
          updateKey: key,
          mode: "native-install",
          release: rel,
          installedVersionLabel: installedLabel,
          targetVersionLabel: targetLabel,
          signingMismatchLikely,
        };
      }
    }
  }

  // 2. Comprobación de actualización web / PWA.
  const webCheck = isWebUpdateAvailable({
    clientBuildId,
    serverBuildId: remote?.web.buildId,
    serviceWorkerWaiting,
  });

  if (webCheck.available && webCheck.reason) {
    const key =
      webCheck.reason === "build-changed" && remote?.web.buildId
        ? `web:${remote.web.buildId}`
        : "web:sw-waiting";
    return {
      kind: "web",
      updateKey: key,
      reason: webCheck.reason,
      targetLabel: remote?.web.shortSha ?? null,
    };
  }

  return { kind: "none", updateKey: null };
}
