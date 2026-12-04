import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isNativeSystemBarsAvailable,
  normalizeAppThemeMode,
  readCurrentSystemBarsTheme,
  resolveSystemBarsTheme,
  syncNativeSystemBars,
} from "../src/lib/native-system-bars";

const ROOT = path.resolve(__dirname, "..");

describe("native-system-bars", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normaliza modos de tema válidos y usa system por defecto", () => {
    expect(normalizeAppThemeMode("light")).toBe("light");
    expect(normalizeAppThemeMode("dark")).toBe("dark");
    expect(normalizeAppThemeMode("system")).toBe("system");
    expect(normalizeAppThemeMode(null)).toBe("system");
    expect(normalizeAppThemeMode(undefined)).toBe("system");
    expect(normalizeAppThemeMode("auto")).toBe("system");
  });

  it("resuelve correctamente isDark según data-theme y prefers-color-scheme", () => {
    expect(resolveSystemBarsTheme("light", true)).toEqual({ mode: "light", isDark: false });
    expect(resolveSystemBarsTheme("light", false)).toEqual({ mode: "light", isDark: false });
    expect(resolveSystemBarsTheme("dark", false)).toEqual({ mode: "dark", isDark: true });
    expect(resolveSystemBarsTheme("dark", true)).toEqual({ mode: "dark", isDark: true });
    expect(resolveSystemBarsTheme(null, false)).toEqual({ mode: "system", isDark: false });
    expect(resolveSystemBarsTheme(null, true)).toEqual({ mode: "system", isDark: true });
  });

  it("lee el tema actual desde document.documentElement y matchMedia", () => {
    vi.stubGlobal("document", {
      documentElement: {
        getAttribute: (name: string) => (name === "data-theme" ? "light" : null),
      },
    });
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: true }),
    });
    expect(readCurrentSystemBarsTheme()).toEqual({ mode: "light", isDark: false });

    vi.stubGlobal("document", {
      documentElement: {
        getAttribute: () => null,
      },
    });
    expect(readCurrentSystemBarsTheme()).toEqual({ mode: "system", isDark: true });
  });

  it("es no-op seguro cuando no existe Capacitor nativo", async () => {
    expect(isNativeSystemBarsAvailable()).toBe(false);
    await expect(syncNativeSystemBars({ mode: "light", isDark: false })).resolves.toBe(false);
  });

  it("invoca SystemBars.setTheme cuando corre dentro de Capacitor nativo", async () => {
    const setTheme = vi.fn().mockResolvedValue({ mode: "light", isDark: false });
    vi.stubGlobal("window", {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          SystemBars: { setTheme },
        },
      },
    });

    expect(isNativeSystemBarsAvailable()).toBe(true);
    await expect(syncNativeSystemBars({ mode: "light", isDark: false })).resolves.toBe(true);
    expect(setTheme).toHaveBeenCalledWith({ mode: "light", isDark: false });
  });

  it("captura errores del plugin nativo sin lanzar excepciones", async () => {
    const setTheme = vi.fn().mockRejectedValue(new Error("native error"));
    vi.stubGlobal("window", {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          SystemBars: { setTheme },
        },
      },
    });

    await expect(syncNativeSystemBars({ mode: "dark", isDark: true })).resolves.toBe(false);
  });

  it("ignora el plugin cuando Capacitor reporta plataforma web (no nativa)", async () => {
    const setTheme = vi.fn();
    vi.stubGlobal("window", {
      Capacitor: {
        isNativePlatform: () => false,
        Plugins: {
          SystemBars: { setTheme },
        },
      },
    });

    expect(isNativeSystemBarsAvailable()).toBe(false);
    await expect(syncNativeSystemBars({ mode: "dark", isDark: true })).resolves.toBe(false);
    expect(setTheme).not.toHaveBeenCalled();
  });

  it("configura los recursos y hooks nativos Android para iconos visibles y sin solapamiento", () => {
    const androidMain = path.join(ROOT, "mobile", "android", "app", "src", "main");
    const lightStyles = fs.readFileSync(path.join(androidMain, "res", "values", "styles.xml"), "utf8");
    const nightStyles = fs.readFileSync(path.join(androidMain, "res", "values-night", "styles.xml"), "utf8");
    const lightStylesV27 = fs.readFileSync(path.join(androidMain, "res", "values-v27", "styles.xml"), "utf8");
    const nightStylesV27 = fs.readFileSync(path.join(androidMain, "res", "values-night-v27", "styles.xml"), "utf8");
    const manifest = fs.readFileSync(path.join(androidMain, "AndroidManifest.xml"), "utf8");
    const mainActivity = fs.readFileSync(
      path.join(androidMain, "java", "app", "gymplanner", "android", "MainActivity.java"),
      "utf8",
    );
    const helper = fs.readFileSync(
      path.join(androidMain, "java", "app", "gymplanner", "android", "SystemBarsHelper.java"),
      "utf8",
    );
    const capConfig = JSON.parse(
      fs.readFileSync(path.join(ROOT, "mobile", "capacitor.config.json"), "utf8"),
    ) as { android?: { adjustMarginsForEdgeToEdge?: string } };

    expect(lightStyles).toContain('<item name="android:windowLightStatusBar">true</item>');
    expect(nightStyles).toContain('<item name="android:windowLightStatusBar">false</item>');
    expect(lightStylesV27).toContain('<item name="android:windowLightNavigationBar">true</item>');
    expect(nightStylesV27).toContain('<item name="android:windowLightNavigationBar">false</item>');
    expect(manifest).toContain('android:windowSoftInputMode="adjustResize"');
    expect(mainActivity).toContain("registerPlugin(SystemBarsPlugin.class);");
    expect(mainActivity).toContain("SystemBarsHelper.setup(this);");
    expect(mainActivity).toContain("SystemBarsHelper.reapply(this);");
    expect(helper).toContain("setAppearanceLightStatusBars(isLight)");
    expect(helper).toContain("WindowInsetsCompat.Type.ime()");
    expect(capConfig.android?.adjustMarginsForEdgeToEdge).toBeUndefined();
  });
});
