package app.gymplanner.android;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;
import java.util.Locale;

/**
 * Programa y muestra el recordatorio diario nativo en Android (AlarmManager)
 * para registrar pasos, actividades adicionales y kcal abriendo `/cierre`.
 */
public final class DailyReminderScheduler {

    private static final String PREFS_NAME = "gym_planner_daily_reminder";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_HOUR = "hour";
    private static final String KEY_MINUTE = "minute";
    private static final String KEY_CONFIGURED = "configured";
    private static final String KEY_LAST_FIRED_DATE = "last_fired_date";

    public static final String CHANNEL_DAILY_REMINDER = "gym_daily_reminder";
    public static final int NOTIF_DAILY_ID = 4201;
    private static final int ALARM_REQUEST_CODE = 4202;
    private static final int OPEN_APP_REQUEST_CODE = 4203;

    public static final String ACTION_DAILY_REMINDER_FIRED = "app.gymplanner.android.DAILY_REMINDER_FIRED";
    public static final String ACTION_OPEN_ROUTE = "app.gymplanner.android.OPEN_ROUTE";
    public static final String EXTRA_OPEN_PATH = "open_path";
    public static final String DEFAULT_ROUTE = "/cierre";

    public static final class Prefs {
        public final boolean enabled;
        public final int hour;
        public final int minute;
        public final boolean configured;
        public final String lastFiredDate;

        public Prefs(boolean enabled, int hour, int minute, boolean configured, String lastFiredDate) {
            this.enabled = enabled;
            this.hour = hour;
            this.minute = minute;
            this.configured = configured;
            this.lastFiredDate = lastFiredDate;
        }
    }

    private DailyReminderScheduler() {}

    public static Prefs readPrefs(Context context) {
        SharedPreferences sp = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int hour = clamp(sp.getInt(KEY_HOUR, 21), 0, 23);
        int minute = clamp(sp.getInt(KEY_MINUTE, 0), 0, 59);
        return new Prefs(
            sp.getBoolean(KEY_ENABLED, false),
            hour,
            minute,
            sp.getBoolean(KEY_CONFIGURED, false),
            sp.getString(KEY_LAST_FIRED_DATE, null)
        );
    }

    public static Prefs writePrefs(Context context, boolean enabled, int rawHour, int rawMinute) {
        int hour = clamp(rawHour, 0, 23);
        int minute = clamp(rawMinute, 0, 59);
        SharedPreferences sp = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int prevHour = sp.getInt(KEY_HOUR, 21);
        int prevMinute = sp.getInt(KEY_MINUTE, 0);

        SharedPreferences.Editor ed = sp.edit();
        ed.putBoolean(KEY_ENABLED, enabled);
        ed.putInt(KEY_HOUR, hour);
        ed.putInt(KEY_MINUTE, minute);
        ed.putBoolean(KEY_CONFIGURED, true);
        // Si el usuario cambia la hora del recordatorio, permitimos que vuelva a sonar hoy a la nueva hora.
        if (prevHour != hour || prevMinute != minute) {
            ed.remove(KEY_LAST_FIRED_DATE);
        }
        ed.apply();
        return readPrefs(context);
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_DAILY_REMINDER,
            "Cierre del día",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Recordatorio diario para apuntar pasos, actividades extra y kcal");
        channel.enableVibration(true);
        channel.setShowBadge(true);
        nm.createNotificationChannel(channel);
    }

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED;
    }

    public static boolean canScheduleExactAlarms(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return am == null || am.canScheduleExactAlarms();
    }

    public static boolean isIgnoringBatteryOptimizations(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(context.getPackageName());
    }

    public static long computeNextTriggerAtMs(int hour, int minute, long nowMs, String lastFiredDate) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        cal.set(Calendar.HOUR_OF_DAY, clamp(hour, 0, 23));
        cal.set(Calendar.MINUTE, clamp(minute, 0, 59));
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        String todayKey = formatDateKey(nowMs);
        if (cal.getTimeInMillis() <= nowMs + 5_000L || todayKey.equals(lastFiredDate)) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        return cal.getTimeInMillis();
    }

    public static long getNextTriggerAtMs(Context context) {
        Prefs prefs = readPrefs(context);
        if (!prefs.enabled) return 0L;
        return computeNextTriggerAtMs(prefs.hour, prefs.minute, System.currentTimeMillis(), prefs.lastFiredDate);
    }

    public static long scheduleOrCancel(Context context) {
        Context appCtx = context.getApplicationContext();
        Prefs prefs = readPrefs(appCtx);
        if (!prefs.enabled) {
            cancelAlarm(appCtx);
            return 0L;
        }
        ensureChannel(appCtx);
        long triggerAtMs = computeNextTriggerAtMs(
            prefs.hour,
            prefs.minute,
            System.currentTimeMillis(),
            prefs.lastFiredDate
        );
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0L;

        PendingIntent pi = createAlarmPendingIntent(appCtx);
        am.cancel(pi);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException ex) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        }

        return triggerAtMs;
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getApplicationContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(createAlarmPendingIntent(context.getApplicationContext()));
    }

    public static void cancelNotification(Context context) {
        NotificationManager nm = (NotificationManager) context.getApplicationContext().getSystemService(
            Context.NOTIFICATION_SERVICE
        );
        if (nm != null) {
            nm.cancel(NOTIF_DAILY_ID);
        }
    }

    public static void handleAlarmFired(Context context) {
        Context appCtx = context.getApplicationContext();
        Prefs prefs = readPrefs(appCtx);
        if (!prefs.enabled) {
            cancelAlarm(appCtx);
            return;
        }
        String todayKey = formatDateKey(System.currentTimeMillis());
        if (!todayKey.equals(prefs.lastFiredDate)) {
            boolean shown = showNotification(appCtx, false);
            if (shown) {
                SharedPreferences sp = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                sp.edit().putString(KEY_LAST_FIRED_DATE, todayKey).apply();
            }
        }
        // Reprogramamos siempre para el día siguiente.
        scheduleOrCancel(appCtx);
    }

    public static boolean showNotification(Context context, boolean isTest) {
        Context appCtx = context.getApplicationContext();
        if (!hasNotificationPermission(appCtx)) {
            return false;
        }
        ensureChannel(appCtx);
        NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;

        String title = isTest ? "Cierre del día (prueba)" : "Cierre del día";
        String body = isTest
            ? "Así te avisaré cada día para apuntar cuánto has caminado, actividades extra y tus kcal. Tócalo para abrir Cierre del día."
            : "¿Cuánto has caminado o qué actividades extra has hecho hoy? Añádelas junto a tus kcal.";

        PendingIntent openIntent = createOpenCierrePendingIntent(appCtx);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, CHANNEL_DAILY_REMINDER)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(openIntent)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        nm.notify(NOTIF_DAILY_ID, builder.build());
        return true;
    }

    public static String sanitizeInternalPath(String path) {
        if (path == null) return null;
        String trimmed = path.trim();
        if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
            return null;
        }
        return trimmed;
    }

    private static PendingIntent createAlarmPendingIntent(Context context) {
        Intent intent = new Intent(context, DailyReminderReceiver.class);
        intent.setAction(ACTION_DAILY_REMINDER_FIRED);
        return PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createOpenCierrePendingIntent(Context context) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(ACTION_OPEN_ROUTE);
        launch.putExtra(EXTRA_OPEN_PATH, DEFAULT_ROUTE);
        launch.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return PendingIntent.getActivity(
            context,
            OPEN_APP_REQUEST_CODE,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static String formatDateKey(long timeMs) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(timeMs);
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        );
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
