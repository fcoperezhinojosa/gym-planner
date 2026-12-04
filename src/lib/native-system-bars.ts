/**
 * Puente sin dependencias hacia el plugin nativo Android (Capacitor: SystemBars)
 * para sincronizar el tema activo (claro / oscuro / sistema) con el fondo y el
 * contraste de iconos de la barra de estado y la barra de navegación.
 *
 * En navegador/PWA normal todas las llamadas nativas son no-op seguras.
 */

export type AppThemeMode = "system" | "light" | "dark";

export type ResolvedSystemBarsTheme = {
  mode: AppThemeMode;
  isDark: boolean;
};

type SystemBarsPluginInterface = {
  setTheme(options: ResolvedSystemBarsTheme): Promise<ResolvedSystemBarsTheme>;
};

type CapacitorWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      SystemBars?: SystemBarsPluginInterface;
    };
  };
};

function getPlugin(): SystemBarsPluginInterface | null {
  if (typeof window === "undefined") return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return null;
  if (typeof cap.isNativePlatform === "function" && !cap.isNativePlatform()) return null;
  return cap.Plugins?.SystemBars ?? null;
}

/** Normaliza el atributo `data-theme` o el valor guardado en `localStorage`. */
export function normalizeAppThemeMode(raw: string | null | undefined): AppThemeMode {
  if (raw === "light" || raw === "dark") return raw;
  return "system";
}

/** Resuelve el modo activo y si el tema efectivo actual es oscuro. */
export function resolveSystemBarsTheme(
  dataThemeAttr: string | null | undefined,
  prefersDark: boolean,
): ResolvedSystemBarsTheme {
  const mode = normalizeAppThemeMode(dataThemeAttr);
  if (mode === "light") return { mode, isDark: false };
  if (mode === "dark") return { mode, isDark: true };
  return { mode, isDark: Boolean(prefersDark) };
}

/** True cuando la APK Android incluye el plugin nativo SystemBars. */
export function isNativeSystemBarsAvailable(): boolean {
  return getPlugin() !== null;
}

/** Envía el tema resuelto al plugin nativo Android (no-op seguro en navegador). */
export async function syncNativeSystemBars(theme: ResolvedSystemBarsTheme): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.setTheme(theme);
    return true;
  } catch {
    return false;
  }
}

/** Lee el tema actual del DOM y del sistema (`prefers-color-scheme`) en cliente. */
export function readCurrentSystemBarsTheme(): ResolvedSystemBarsTheme {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return { mode: "system", isDark: false };
  }
  const attr = document.documentElement.getAttribute("data-theme");
  let prefersDark = false;
  try {
    prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false;
  } catch {
    prefersDark = false;
  }
  return resolveSystemBarsTheme(attr, prefersDark);
}
