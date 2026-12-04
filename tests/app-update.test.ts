import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateAppUpdate,
  formatBytes,
  getAndroidApkDownloadUrl,
  isAllowedApkDownloadUrl,
  isWebUpdateAvailable,
  parseAndroidVersionManifest,
  parseGithubReleaseFallback,
  type AppVersionResponse,
  type InstalledAndroidInfo,
} from "../src/lib/app-update";

const ROOT = path.resolve(__dirname, "..");

const SAMPLE_SHA256 = "e1e8a14cdac70983fcf890806c7de87b78f82bcb5ed37dca5e02487037be6ec0";

function makeRemote(overrides?: Partial<AppVersionResponse>): AppVersionResponse {
  return {
    web: {
      buildId: "dpl_new",
      commitSha: "abcdef1234567890abcdef1234567890abcdef12",
      shortSha: "abcdef1",
      builtAt: "2026-12-04T16:00:00.000Z",
    },
    android: {
      versionCode: 15,
      versionName: "1.0.15",
      commitSha: "abcdef1234567890abcdef1234567890abcdef12",
      shortSha: "abcdef1",
      buildKind: "release",
      builtAt: "2026-12-04T16:00:00.000Z",
      apkUrl: getAndroidApkDownloadUrl(),
      apkSize: 4_132_574,
      sha256: SAMPLE_SHA256,
      releaseUrl: "https://github.com/fcoperezhinojosa/gym-planner/releases/tag/android-latest",
      source: "manifest",
    },
    checkedAt: "2026-12-04T16:05:00.000Z",
    ...overrides,
  };
}

function makeInstalledAndroid(overrides?: Partial<InstalledAndroidInfo>): InstalledAndroidInfo {
  return {
    isCapacitorNative: true,
    supportsInAppUpdate: true,
    hasDailyReminder: true,
    packageName: "app.gymplanner.android",
    versionCode: 14,
    versionName: "1.0.14",
    commitSha: "1111111222222233333334444444555555566666",
    buildKind: "release",
    builtAt: "2026-12-03T12:00:00.000Z",
    canRequestPackageInstalls: true,
    hasPendingApk: false,
    ...overrides,
  };
}

describe("actualizaciones web y PWA", () => {
  it("detecta cambios de buildId en producción y evita falsos positivos en desarrollo", () => {
    expect(isWebUpdateAvailable({ clientBuildId: "dpl_1", serverBuildId: "dpl_2" })).toEqual({
      available: true,
      reason: "build-changed",
    });
    expect(isWebUpdateAvailable({ clientBuildId: "dpl_2", serverBuildId: "dpl_2" })).toEqual({
      available: false,
      reason: null,
    });
    expect(isWebUpdateAvailable({ clientBuildId: "dev", serverBuildId: "dpl_2" })).toEqual({
      available: false,
      reason: null,
    });
    expect(isWebUpdateAvailable({ clientBuildId: "dpl_2", serverBuildId: "dev" })).toEqual({
      available: false,
      reason: null,
    });
  });

  it("detecta un service worker en espera aunque el buildId coincida", () => {
    expect(
      isWebUpdateAvailable({
        clientBuildId: "dpl_2",
        serverBuildId: "dpl_2",
        serviceWorkerWaiting: true,
      }),
    ).toEqual({
      available: true,
      reason: "service-worker",
    });
  });
});

describe("seguridad de URLs de descarga APK", () => {
  it("solo permite URLs HTTPS de GitHub Releases o Vercel", () => {
    expect(
      isAllowedApkDownloadUrl(
        "https://github.com/fcoperezhinojosa/gym-planner/releases/download/android-latest/gym-planner-android.apk",
      ),
    ).toBe(true);
    expect(
      isAllowedApkDownloadUrl(
        "https://release-assets.githubusercontent.com/github-production-release-asset/123/file.apk",
      ),
    ).toBe(true);
    expect(isAllowedApkDownloadUrl("https://objects.githubusercontent.com/release/app.apk")).toBe(true);
    expect(isAllowedApkDownloadUrl("https://gym-planner-omega-livid.vercel.app/app.apk")).toBe(true);

    expect(isAllowedApkDownloadUrl("http://github.com/fcoperezhinojosa/gym-planner/app.apk")).toBe(false);
    expect(isAllowedApkDownloadUrl("https://evil.example.com/gym-planner.apk")).toBe(false);
    expect(isAllowedApkDownloadUrl("https://raw.githubusercontent.com/evil/repo/main/app.apk")).toBe(false);
    expect(isAllowedApkDownloadUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("parseo de metadatos Android", () => {
  it("parsea android-version.json y protege apkUrl frente a dominios externos", () => {
    const parsed = parseAndroidVersionManifest({
      versionCode: 18,
      versionName: "1.0.18",
      commitSha: "c1c577a932b568e55263c9fbc4c4caaf38f89005",
      buildKind: "release",
      builtAt: "2026-12-04T15:00:00Z",
      apkUrl: "https://evil.example.com/fake.apk",
      apkSize: 4_200_000,
      sha256: `sha256:${SAMPLE_SHA256}`,
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.versionCode).toBe(18);
    expect(parsed?.versionName).toBe("1.0.18");
    expect(parsed?.shortSha).toBe("c1c577a");
    expect(parsed?.sha256).toBe(SAMPLE_SHA256);
    expect(parsed?.apkUrl).toBe(getAndroidApkDownloadUrl());
    expect(parsed?.source).toBe("manifest");
  });

  it("extrae commit, sha256 y tamaño desde el fallback de la API de GitHub Releases", () => {
    const parsed = parseGithubReleaseFallback({
      body: "APK de Gym Planner para Android (debug, commit c1c577a). Descárgalo directamente en tu móvil e instálalo.",
      published_at: "2026-11-26T18:04:31Z",
      assets: [
        {
          name: "gym-planner-android.apk",
          size: 4_132_574,
          updated_at: "2026-12-04T14:56:45Z",
          digest: `sha256:${SAMPLE_SHA256}`,
          browser_download_url:
            "https://github.com/fcoperezhinojosa/gym-planner/releases/download/android-latest/gym-planner-android.apk",
        },
      ],
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.commitSha).toBe("c1c577a");
    expect(parsed?.shortSha).toBe("c1c577a");
    expect(parsed?.buildKind).toBe("debug");
    expect(parsed?.sha256).toBe(SAMPLE_SHA256);
    expect(parsed?.apkSize).toBe(4_132_574);
    expect(parsed?.source).toBe("github-api");
  });

  it("formatea tamaños de APK legibles", () => {
    expect(formatBytes(4_132_574)).toBe("3.9 MB");
    expect(formatBytes(512_000)).toBe("500 KB");
    expect(formatBytes(0)).toBeNull();
  });
});

describe("evaluateAppUpdate", () => {
  it("prioriza actualización nativa Android cuando versionCode remoto es mayor", () => {
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_old",
      remote: makeRemote(),
      installedAndroid: makeInstalledAndroid({ versionCode: 14, versionName: "1.0.14" }),
    });

    expect(res.kind).toBe("android-apk");
    if (res.kind === "android-apk") {
      expect(res.mode).toBe("native-install");
      expect(res.targetVersionLabel).toBe("v1.0.15");
      expect(res.signingMismatchLikely).toBe(false);
    }
  });

  it("si la APK Android está al día, cae a actualización web cuando cambia el despliegue", () => {
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_old",
      remote: makeRemote(),
      installedAndroid: makeInstalledAndroid({ versionCode: 15, versionName: "1.0.15" }),
    });

    expect(res.kind).toBe("web");
    if (res.kind === "web") {
      expect(res.reason).toBe("build-changed");
      expect(res.updateKey).toBe("web:dpl_new");
    }
  });

  it("devuelve none cuando tanto la APK Android como la web están al día", () => {
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_new",
      remote: makeRemote(),
      installedAndroid: makeInstalledAndroid({ versionCode: 15, versionName: "1.0.15" }),
    });

    expect(res).toEqual({ kind: "none", updateKey: null });
  });

  it("detecta APKs antiguas sin AppUpdater y ofrece descarga directa", () => {
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_new",
      remote: makeRemote(),
      installedAndroid: makeInstalledAndroid({
        supportsInAppUpdate: false,
        versionCode: 1,
        versionName: "1.0",
        buildKind: null,
      }),
    });

    expect(res.kind).toBe("android-apk");
    if (res.kind === "android-apk") {
      expect(res.mode).toBe("legacy-download");
      expect(res.updateKey).toBe("android:15");
    }
  });

  it("marca signingMismatchLikely si la release remota es debug o cambia de debug a release", () => {
    const debugRemote = makeRemote({
      android: {
        ...makeRemote().android!,
        buildKind: "debug",
      },
    });
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_new",
      remote: debugRemote,
      installedAndroid: makeInstalledAndroid({ versionCode: 14, buildKind: "debug" }),
    });
    expect(res.kind).toBe("android-apk");
    if (res.kind === "android-apk") {
      expect(res.signingMismatchLikely).toBe(true);
    }
  });

  it("en navegador normal (no Capacitor) ignora la release Android y evalúa solo la web", () => {
    const res = evaluateAppUpdate({
      clientBuildId: "dpl_new",
      remote: makeRemote(),
      installedAndroid: null,
    });
    expect(res).toEqual({ kind: "none", updateKey: null });
  });
});

describe("cableado nativo Android y Service Worker", () => {
  it("registra AppUpdaterPlugin, permiso REQUEST_INSTALL_PACKAGES, buildConfig y SKIP_WAITING", () => {
    const mainActivity = fs.readFileSync(
      path.join(ROOT, "mobile/android/app/src/main/java/app/gymplanner/android/MainActivity.java"),
      "utf8",
    );
    const manifest = fs.readFileSync(
      path.join(ROOT, "mobile/android/app/src/main/AndroidManifest.xml"),
      "utf8",
    );
    const gradle = fs.readFileSync(path.join(ROOT, "mobile/android/app/build.gradle"), "utf8");
    const sw = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf8");

    expect(mainActivity).toContain("registerPlugin(AppUpdaterPlugin.class)");
    expect(manifest).toContain("android.permission.REQUEST_INSTALL_PACKAGES");
    expect(gradle).toContain("buildConfig true");
    expect(gradle).toContain('buildConfigField "String", "APP_COMMIT_SHA"');
    expect(sw).toContain('"SKIP_WAITING"');
    expect(sw).toContain('url.pathname.startsWith("/api/")');
  });
});
