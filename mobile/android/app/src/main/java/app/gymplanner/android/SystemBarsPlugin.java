package app.gymplanner.android;

import android.app.Activity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente Capacitor (window.Capacitor.Plugins.SystemBars) para sincronizar
 * el tema activo de la web (claro/oscuro/sistema) con la barra de estado y
 * la barra de navegación nativas de Android.
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    @PluginMethod
    public void setTheme(PluginCall call) {
        String mode = SystemBarsHelper.normalizeMode(call.getString("mode"));
        Boolean explicitIsDark = call.hasOption("isDark") ? call.getBoolean("isDark") : null;
        SystemBarsHelper.saveMode(getContext(), mode);

        Activity activity = getActivity();
        if (activity != null) {
            boolean isDark = SystemBarsHelper.resolveAndRemember(activity, mode, explicitIsDark, null);
            activity.runOnUiThread(() -> SystemBarsHelper.applyAppearance(activity, isDark));
            JSObject res = new JSObject();
            res.put("mode", mode);
            res.put("isDark", isDark);
            call.resolve(res);
            return;
        }

        JSObject res = new JSObject();
        res.put("mode", mode);
        res.put("isDark", Boolean.TRUE.equals(explicitIsDark));
        call.resolve(res);
    }
}
