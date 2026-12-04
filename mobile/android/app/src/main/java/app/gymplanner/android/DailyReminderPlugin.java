package app.gymplanner.android;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Puente Capacitor (window.Capacitor.Plugins.DailyReminder) para configurar:
 * - el recordatorio diario de Cierre del día (abre `/cierre`), y
 * - el aviso motivador para empezar la rutina (abre `/`).
 */
@CapacitorPlugin(
    name = "DailyReminder",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class DailyReminderPlugin extends Plugin {

    private interface RouteListener {
        void onRoute(String path);
    }

    private static final Object ROUTE_LOCK = new Object();
    private static final CopyOnWriteArrayList<RouteListener> ROUTE_LISTENERS = new CopyOnWriteArrayList<>();
    private static String pendingOpenPath = null;

    private final RouteListener routeListener = (path) -> {
        JSObject data = new JSObject();
        data.put("path", path);
        notifyListeners("openRoute", data);
    };

    public static void dispatchOpenRoute(String rawPath) {
        String safePath = DailyReminderScheduler.sanitizeInternalPath(rawPath);
        if (safePath == null) return;
        synchronized (ROUTE_LOCK) {
            pendingOpenPath = safePath;
        }
        for (RouteListener listener : ROUTE_LISTENERS) {
            try {
                listener.onRoute(safePath);
            } catch (Exception ignored) {
                // El pendiente queda guardado para consumePendingRoute al montar la web.
            }
        }
    }

    @Override
    public void load() {
        super.load();
        DailyReminderScheduler.ensureChannel(getContext());
        DailyReminderScheduler.ensureWorkoutChannel(getContext());
        DailyReminderScheduler.scheduleOrCancel(getContext());
        DailyReminderScheduler.scheduleOrCancelWorkout(getContext());
        ROUTE_LISTENERS.addIfAbsent(routeListener);
    }

    @Override
    protected void handleOnDestroy() {
        ROUTE_LISTENERS.remove(routeListener);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void configure(PluginCall call) {
        DailyReminderScheduler.Prefs current = DailyReminderScheduler.readPrefs(getContext());
        boolean enabled = call.hasOption("enabled")
            ? Boolean.TRUE.equals(call.getBoolean("enabled", current.enabled))
            : current.enabled;
        int hour = optInt(call, "hour", current.hour);
        int minute = optInt(call, "minute", current.minute);

        DailyReminderScheduler.writePrefs(getContext(), enabled, hour, minute);
        DailyReminderScheduler.scheduleOrCancel(getContext());
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void getWorkoutStatus(PluginCall call) {
        call.resolve(buildWorkoutStatusObject());
    }

    @PluginMethod
    public void configureWorkout(PluginCall call) {
        DailyReminderScheduler.WorkoutPrefs current = DailyReminderScheduler.readWorkoutPrefs(getContext());
        boolean enabled = call.hasOption("enabled")
            ? Boolean.TRUE.equals(call.getBoolean("enabled", current.enabled))
            : current.enabled;
        int hour = optInt(call, "hour", current.hour);
        int minute = optInt(call, "minute", current.minute);
        String tone = call.hasOption("tone") ? call.getString("tone", current.tone) : current.tone;
        JSObject upcomingDaysObj = call.getObject("upcomingDays", null);
        String daysJson = upcomingDaysObj != null ? upcomingDaysObj.toString() : null;

        DailyReminderScheduler.writeWorkoutPrefs(getContext(), enabled, hour, minute, tone, daysJson);
        DailyReminderScheduler.scheduleOrCancelWorkout(getContext());
        call.resolve(buildWorkoutStatusObject());
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (DailyReminderScheduler.hasNotificationPermission(getContext())) {
                call.resolve(buildStatusObject());
                return;
            }
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
        } else {
            call.resolve(buildStatusObject());
        }
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        if (!DailyReminderScheduler.hasNotificationPermission(getContext()) && getActivity() != null) {
            boolean canAskAgain = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                getActivity().shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
            if (!canAskAgain) {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        }
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void sendTest(PluginCall call) {
        boolean hasPerm = DailyReminderScheduler.hasNotificationPermission(getContext());
        if (!hasPerm) {
            JSObject res = new JSObject();
            res.put("sent", false);
            res.put("reason", "permission_denied");
            call.resolve(res);
            return;
        }
        boolean sent = DailyReminderScheduler.showNotification(getContext(), true);
        JSObject res = new JSObject();
        res.put("sent", sent);
        if (!sent) {
            res.put("reason", "notification_error");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void sendWorkoutTest(PluginCall call) {
        boolean hasPerm = DailyReminderScheduler.hasNotificationPermission(getContext());
        if (!hasPerm) {
            JSObject res = new JSObject();
            res.put("sent", false);
            res.put("reason", "permission_denied");
            call.resolve(res);
            return;
        }
        String title = call.getString("title", null);
        String body = call.getString("body", null);
        boolean sent = DailyReminderScheduler.showWorkoutNotification(getContext(), true, title, body);
        JSObject res = new JSObject();
        res.put("sent", sent);
        if (!sent) {
            res.put("reason", "notification_error");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingRoute(PluginCall call) {
        String path;
        synchronized (ROUTE_LOCK) {
            path = pendingOpenPath;
            pendingOpenPath = null;
        }
        JSObject res = new JSObject();
        if (path != null) {
            res.put("path", path);
        } else {
            res.put("path", JSObject.NULL);
        }
        call.resolve(res);
    }

    private JSObject buildStatusObject() {
        DailyReminderScheduler.Prefs prefs = DailyReminderScheduler.readPrefs(getContext());
        JSObject obj = new JSObject();
        obj.put("enabled", prefs.enabled);
        obj.put("hour", prefs.hour);
        obj.put("minute", prefs.minute);
        obj.put("configured", prefs.configured);
        obj.put("nextTriggerAtMs", DailyReminderScheduler.getNextTriggerAtMs(getContext()));
        obj.put("hasNotificationPermission", DailyReminderScheduler.hasNotificationPermission(getContext()));
        obj.put("canScheduleExactAlarms", DailyReminderScheduler.canScheduleExactAlarms(getContext()));
        obj.put("batteryUnrestricted", DailyReminderScheduler.isIgnoringBatteryOptimizations(getContext()));
        obj.put("supportsWorkout", true);
        return obj;
    }

    private JSObject buildWorkoutStatusObject() {
        DailyReminderScheduler.WorkoutPrefs prefs = DailyReminderScheduler.readWorkoutPrefs(getContext());
        JSObject obj = new JSObject();
        obj.put("enabled", prefs.enabled);
        obj.put("hour", prefs.hour);
        obj.put("minute", prefs.minute);
        obj.put("tone", prefs.tone);
        obj.put("configured", prefs.configured);
        obj.put("nextTriggerAtMs", DailyReminderScheduler.getNextWorkoutTriggerAtMs(getContext()));
        obj.put("hasNotificationPermission", DailyReminderScheduler.hasNotificationPermission(getContext()));
        obj.put("canScheduleExactAlarms", DailyReminderScheduler.canScheduleExactAlarms(getContext()));
        obj.put("batteryUnrestricted", DailyReminderScheduler.isIgnoringBatteryOptimizations(getContext()));
        return obj;
    }

    private static int optInt(PluginCall call, String key, int fallback) {
        Object value = call.getData().opt(key);
        return value instanceof Number ? ((Number) value).intValue() : fallback;
    }
}
