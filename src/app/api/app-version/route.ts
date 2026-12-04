import { NextResponse, type NextRequest } from "next/server";
import {
  getAndroidVersionAssetUrl,
  getGithubRepo,
  normalizeSha,
  parseAndroidVersionManifest,
  parseGithubReleaseFallback,
  shortSha,
  type AndroidReleaseInfo,
  type AppVersionResponse,
} from "@/lib/app-update";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const ANDROID_CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 4_500;

let cachedAndroid: { value: AndroidReleaseInfo | null; expiresAt: number } | null = null;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLatestAndroidRelease(force: boolean): Promise<AndroidReleaseInfo | null> {
  const now = Date.now();
  if (!force && cachedAndroid && now < cachedAndroid.expiresAt) {
    return cachedAndroid.value;
  }

  const repo = getGithubRepo();
  let result: AndroidReleaseInfo | null = null;

  // 1. Fuente principal sin límite de API: asset `android-version.json` en la release `android-latest`.
  try {
    const manifestUrl = `${getAndroidVersionAssetUrl(repo)}?t=${Math.floor(now / 10_000)}`;
    const res = await fetchWithTimeout(manifestUrl, {
      headers: { Accept: "application/json", "User-Agent": "gym-planner-app-updater" },
    });
    if (res.ok) {
      const json: unknown = await res.json();
      result = parseAndroidVersionManifest(json, repo);
    }
  } catch {
    // Si falla o aún no existe el manifest, pasamos al fallback de GitHub Releases API.
  }

  // 2. Fallback: API de GitHub Releases para compatibilidad con releases previas sin manifest.
  if (!result) {
    try {
      const apiHeaders: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "gym-planner-app-updater",
      };
      const ghToken = process.env.GITHUB_TOKEN?.trim();
      if (ghToken) {
        apiHeaders.Authorization = `Bearer ${ghToken}`;
      }
      const res = await fetchWithTimeout(
        `https://api.github.com/repos/${repo}/releases/tags/android-latest`,
        { headers: apiHeaders },
      );
      if (res.ok) {
        const json: unknown = await res.json();
        result = parseGithubReleaseFallback(json, repo);
      }
    } catch {
      // Sin red o error temporal de GitHub: devolvemos null sin romper la comprobación web.
    }
  }

  cachedAndroid = {
    value: result,
    expiresAt: now + (result ? ANDROID_CACHE_TTL_MS : 15_000),
  };

  return result;
}

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "1";
  const includeAndroid = request.nextUrl.searchParams.get("android") !== "0";

  const buildId = process.env.NEXT_PUBLIC_APP_BUILD_ID?.trim() || "dev";
  const commitSha = normalizeSha(process.env.NEXT_PUBLIC_APP_COMMIT_SHA);
  const builtAt = process.env.NEXT_PUBLIC_APP_BUILT_AT?.trim() || null;

  const android = includeAndroid ? await fetchLatestAndroidRelease(force) : null;

  const payload: AppVersionResponse = {
    web: {
      buildId,
      commitSha,
      shortSha: shortSha(commitSha),
      builtAt,
    },
    android,
    checkedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}
