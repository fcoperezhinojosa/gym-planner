package app.gymplanner.android;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

/**
 * Configura las barras del sistema (barra de estado superior y barra de navegación inferior)
 * para que el WebView empiece siempre debajo de la barra de estado y encima de la barra
 * inferior —incluyendo Android 15+ (edge-to-edge obligatorio) y apertura del teclado (IME)—,
 * adaptando tanto el fondo de las barras como el contraste de sus iconos al tema activo.
 *
 * Nota: `android.adjustMarginsForEdgeToEdge` en `capacitor.config.json` debe mantenerse
 * desactivado para que este listener gestione también `WindowInsetsCompat.Type.ime()`.
 */
public final class SystemBarsHelper {

    public static final String MODE_SYSTEM = "system";
    public static final String MODE_LIGHT = "light";
    public static final String MODE_DARK = "dark";

    private static final String PREFS_NAME = "gp_system_bars";
    private static final String KEY_MODE = "mode";

    // Colores alineados con `--bg` en src/app/globals.css
    private static final int COLOR_LIGHT = 0xFFF8F9FD;
    private static final int COLOR_DARK = 0xFF0B0F1E;

    private static volatile Boolean lastExplicitSystemIsDark = null;
    private static volatile int lastSystemNightMode = Configuration.UI_MODE_NIGHT_UNDEFINED;

    private SystemBarsHelper() {}

    public static String normalizeMode(String raw) {
        if (MODE_LIGHT.equals(raw)) return MODE_LIGHT;
        if (MODE_DARK.equals(raw)) return MODE_DARK;
        return MODE_SYSTEM;
    }

    public static String readSavedMode(Context context) {
        if (context == null) return MODE_SYSTEM;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return normalizeMode(prefs.getString(KEY_MODE, MODE_SYSTEM));
    }

    public static void saveMode(Context context, String mode) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_MODE, normalizeMode(mode)).apply();
    }

    public static boolean isSystemDarkMode(Context context, Configuration config) {
        Configuration cfg = config != null
            ? config
            : (context != null ? context.getResources().getConfiguration() : null);
        if (cfg == null) return false;
        return (cfg.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    public static boolean resolveAndRemember(
        Context context,
        String mode,
        Boolean explicitIsDark,
        Configuration config
    ) {
        String normalized = normalizeMode(mode);
        if (MODE_LIGHT.equals(normalized)) {
            lastExplicitSystemIsDark = null;
            return false;
        }
        if (MODE_DARK.equals(normalized)) {
            lastExplicitSystemIsDark = null;
            return true;
        }
        if (explicitIsDark != null) {
            lastExplicitSystemIsDark = explicitIsDark;
            return explicitIsDark;
        }
        Boolean remembered = lastExplicitSystemIsDark;
        if (remembered != null) {
            return remembered;
        }
        return isSystemDarkMode(context, config);
    }

    public static void setup(Activity activity) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window == null) return;

        Configuration currentConfig = activity.getResources().getConfiguration();
        lastSystemNightMode = currentConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            // En Android 15+ el sistema impone edge-to-edge: reservamos el espacio de las
            // barras del sistema, el recorte de cámara y el teclado (IME) en el contenedor raíz,
            // cuyo fondo pinta limpiamente la zona de la barra de estado y de navegación.
            WindowCompat.setDecorFitsSystemWindows(window, false);
            View content = activity.findViewById(android.R.id.content);
            if (content != null) {
                ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
                    Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                    int bottom = Math.max(bars.bottom, ime.bottom);
                    view.setPadding(bars.left, bars.top, bars.right, bottom);
                    return WindowInsetsCompat.CONSUMED;
                });
                ViewCompat.requestApplyInsets(content);
                content.post(() -> ViewCompat.requestApplyInsets(content));
            }
        } else {
            // En Android 6–14 mantenemos el ajuste nativo del sistema (sin solapar barras
            // y preservando adjustResize nativo del teclado).
            WindowCompat.setDecorFitsSystemWindows(window, true);
            clearLegacyTranslucentFlags(window);
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        }

        reapply(activity);

        // En Android 15+ y capas OEM (HyperOS/MIUI, One UI), la transición de splash o
        // el primer paso de insets tras onCreate puede sobreescribir el contraste de iconos;
        // reaplicar en el primer frame tras adjuntar la vista garantiza que prevalezca.
        View decorView = window.getDecorView();
        if (decorView != null) {
            decorView.post(() -> {
                if (!activity.isFinishing() && !activity.isDestroyed()) {
                    reapply(activity);
                }
            });
        }
    }

    public static void onConfigurationChanged(Activity activity, Configuration newConfig) {
        if (activity == null) return;
        int nightMode = newConfig != null
            ? (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK)
            : Configuration.UI_MODE_NIGHT_UNDEFINED;
        if (nightMode != lastSystemNightMode) {
            lastSystemNightMode = nightMode;
            lastExplicitSystemIsDark = null;
        }
        String mode = readSavedMode(activity);
        boolean isDark = resolveAndRemember(activity, mode, null, newConfig);
        applyAppearance(activity, isDark);
    }

    public static void reapply(Activity activity) {
        if (activity == null) return;
        String mode = readSavedMode(activity);
        boolean isDark = resolveAndRemember(activity, mode, null, null);
        applyAppearance(activity, isDark);
    }

    public static void applyAppearance(Activity activity, boolean isDark) {
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) return;
        Window window = activity.getWindow();
        if (window == null) return;

        boolean isLight = !isDark;
        int barColor = isDark ? COLOR_DARK : COLOR_LIGHT;
        // Los iconos oscuros en la barra de navegación solo existen desde Android 8 (API 26).
        int navBarColor = (isLight && Build.VERSION.SDK_INT < Build.VERSION_CODES.O)
            ? COLOR_DARK
            : barColor;

        View decorView = window.getDecorView();
        decorView.setBackgroundColor(barColor);

        View content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(barColor);
        }

        if (activity instanceof BridgeActivity) {
            Bridge bridge = ((BridgeActivity) activity).getBridge();
            WebView webView = bridge != null ? bridge.getWebView() : null;
            if (webView != null) {
                webView.setBackgroundColor(barColor);
            }
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            setLegacyBarColors(window, barColor, navBarColor);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            disableContrastScrims(window);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLight);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                controller.setAppearanceLightNavigationBars(isLight);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private static void clearLegacyTranslucentFlags(Window window) {
        window.clearFlags(
            WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS |
                WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION
        );
    }

    @SuppressWarnings("deprecation")
    private static void setLegacyBarColors(Window window, int statusBarColor, int navigationBarColor) {
        window.setStatusBarColor(statusBarColor);
        window.setNavigationBarColor(navigationBarColor);
    }

    @SuppressWarnings("deprecation")
    private static void disableContrastScrims(Window window) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
    }
}
