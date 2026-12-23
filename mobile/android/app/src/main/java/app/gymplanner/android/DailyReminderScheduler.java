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
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import org.json.JSONObject;

/**
 * Programa y muestra los recordatorios diarios nativos en Android (AlarmManager):
 * 1) Cierre del día (pasos, actividades y kcal -> abre `/cierre`).
 * 2) Aviso motivador para empezar la rutina (humor/motivación según hora -> abre `/`).
 */
public final class DailyReminderScheduler {

    private static final String PREFS_NAME = "gym_planner_daily_reminder";

    // Cierre del día
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_HOUR = "hour";
    private static final String KEY_MINUTE = "minute";
    private static final String KEY_CONFIGURED = "configured";
    private static final String KEY_LAST_FIRED_DATE = "last_fired_date";

    // Aviso motivador de entreno
    private static final String KEY_WORKOUT_ENABLED = "workout_enabled";
    private static final String KEY_WORKOUT_HOUR = "workout_hour";
    private static final String KEY_WORKOUT_MINUTE = "workout_minute";
    private static final String KEY_WORKOUT_TONE = "workout_tone";
    private static final String KEY_WORKOUT_CONFIGURED = "workout_configured";
    private static final String KEY_WORKOUT_LAST_FIRED_DATE = "workout_last_fired_date";
    private static final String KEY_WORKOUT_LAST_MSG_IDX = "workout_last_msg_idx";
    private static final String KEY_WORKOUT_DAYS_JSON = "workout_days_json";

    public static final String CHANNEL_DAILY_REMINDER = "gym_daily_reminder";
    public static final String CHANNEL_WORKOUT_REMINDER = "gym_workout_reminder";

    public static final int NOTIF_DAILY_ID = 4201;
    private static final int ALARM_REQUEST_CODE = 4202;
    private static final int OPEN_APP_REQUEST_CODE = 4203;

    public static final int NOTIF_WORKOUT_ID = 4211;
    private static final int WORKOUT_ALARM_REQUEST_CODE = 4212;
    private static final int WORKOUT_OPEN_APP_REQUEST_CODE = 4213;

    public static final String ACTION_DAILY_REMINDER_FIRED = "app.gymplanner.android.DAILY_REMINDER_FIRED";
    public static final String ACTION_WORKOUT_REMINDER_FIRED = "app.gymplanner.android.WORKOUT_REMINDER_FIRED";
    public static final String ACTION_OPEN_ROUTE = "app.gymplanner.android.OPEN_ROUTE";
    public static final String EXTRA_OPEN_PATH = "open_path";
    public static final String EXTRA_NOTIF_ID = "notif_id";
    public static final String DEFAULT_ROUTE = "/cierre";
    public static final String DEFAULT_WORKOUT_ROUTE = "/";

    private static final Random RNG = new Random();

    private static final class FallbackMessage {
        final String slot; // morning | midday | afternoon | night
        final String style; // funny | hype | tough
        final String title;
        final String body;

        FallbackMessage(String slot, String style, String title, String body) {
            this.slot = slot;
            this.style = style;
            this.title = title;
            this.body = body;
        }
    }

    private static final FallbackMessage[] FALLBACK_MESSAGES = new FallbackMessage[] {
        // Mañana (05:00 - 11:59)
        new FallbackMessage(
            "morning",
            "funny",
            "🚨 Hey, go to the fucking gym!",
            "Sin dramas ni excusas mañaneras. Café en vena, cascos puestos y a reventar el hierro 💪"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "🥐 No seas un mileurista, bro",
            "Deja la panza de curasanes, sal de la cama y escapa de la Matrix rumbo al gym 💸🏋️"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "🥜 LIGHTWEIGHT, BABY! ¡Arriba!",
            "Ronnie Coleman no posponía la alarma, gritaba YEAH BUDDY! Ain't nothin' but a peanut 💪"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "🚤 WHO'S GONNA CARRY THE BOATS?!",
            "¿Quién va a cargar los barcos si sigues abrazado al nórdico? Stay hard y tira pal gym 🔥"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "☕ ¡Despierta, que toca entrenar!",
            "La cama te quiere mucho, pero no te va a poner fuerte. Agua fría en la cara y al lío 💪"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "🧟‍♂️ De zombi a titán en 15 min",
            "Sí, ahora pareces un extra de The Walking Dead, pero tras la primera serie te sientes invencible."
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "🛏️ Tu almohada te está tendiendo una trampa",
            "«5 minutitos más» es la mayor estafa de la historia. Zapatillas puestas y a comerte la mañana."
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "✈️ Quita el modo avión a esos músculos",
            "Tu cerebro aún está cargando al 12 %, pero tus piernas ya saben el camino al gym. ¡Vamos!"
        ),
        new FallbackMessage(
            "morning",
            "funny",
            "⏰ El despertador ya hizo su parte…",
            "Promesa oficial: nadie se ha arrepentido nunca de entrenar por la mañana (solo de los 3 primeros minutos)."
        ),
        new FallbackMessage(
            "morning",
            "hype",
            "🌅 ¡A por la mejor parte del día!",
            "Entrenar temprano te deja energía de sobra para todo el día. Vamos a empezar sumando una victoria 🔥"
        ),
        new FallbackMessage(
            "morning",
            "hype",
            "🚀 Arranca el día en modo campeón",
            "Tu yo de esta noche te va a dar las gracias por haberlo dado todo ya por la mañana 💪"
        ),
        new FallbackMessage(
            "morning",
            "tough",
            "🚨 Prohibido posponer la alarma",
            "No lo pienses demasiado: pies al suelo, ropa puesta y a entrenar antes de que el sueño negocie contigo."
        ),
        // Mediodía (12:00 - 15:59)
        new FallbackMessage(
            "midday",
            "funny",
            "🚨 Hey, go to the fucking gym!",
            "Deja el Excel respirar una hora. Los correos pueden esperar, las ganancias NO 💪"
        ),
        new FallbackMessage(
            "midday",
            "funny",
            "🍗 Ese tupper de pollo con arroz no se justifica solo",
            "Un buen gymbro cumple al mediodía. Suelta el ratón y a bombear sangre a esos músculos 🔥"
        ),
        new FallbackMessage(
            "midday",
            "funny",
            "🪑 ¡Despega el culo de la silla!",
            "Llevas toda la mañana mirando pantallas. Tu espalda te suplica un cambio de aires y un poco de hierro."
        ),
        new FallbackMessage(
            "midday",
            "funny",
            "🧠 Reinicia el cerebro a base de series",
            "Ni el café más cargado te despierta la tarde como una buena sesión ahora. ¡A despejar la cabeza!"
        ),
        new FallbackMessage(
            "midday",
            "hype",
            "⚡ Recarga de energía a mitad del día",
            "Romper el día entrenando es un superpoder: despejas la mente y la tarde se pasa volando 🔥"
        ),
        new FallbackMessage(
            "midday",
            "tough",
            "⏱️ No dejes que se te pase el hueco",
            "Si lo pospones para luego, a las 8 te dará el doble de pereza. Zapatillas y a darle caña ya."
        ),
        // Tarde / post-trabajo (16:00 - 20:59)
        new FallbackMessage(
            "afternoon",
            "funny",
            "🚨 Hey, go to the fucking gym!",
            "Sí, has currado todo el día y estás reventado. ¿Y qué? Zapatillas y al hierro, que luego sales nuevo 💪"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🥐 Escapa de la Matrix del sofá, bro",
            "No seas un mileurista comiendo curasanes en el sofá: levanta hierro y sube de nivel 😂🔥"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🧠 El gym es más barato que el psicólogo",
            "Descarga todo el estrés del jefe y los correos levantando cosas pesadas y volviéndolas a dejar en el suelo 🏋️"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🚤 ¿Cansado? WHO'S GONNA CARRY THE BOATS?!",
            "La pereza te susurra «mañana». Goggins te grita desde la esquina. Ponte las zapatillas ya 🔥"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🛋️ ¡Aléjate del sofá despacio!",
            "El sofá te está haciendo ojitos después de trabajar, pero es una trampa mortal: si te sientas, pierdes 😂"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "💼 Cierra el portátil, abre el modo bestia",
            "Ya sobreviviste a los correos y reuniones de hoy. Ahora toca soltar ese estrés levantando hierro 🔥"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🚨 Alerta de pereza post-trabajo",
            "Tu cerebro dice «hoy estoy cansado, mejor mañana». Tu cerebro miente. Ponte la ropa de gym y mira qué pasa."
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "🔋 Cansancio mental ≠ cansancio físico",
            "Después de trabajar parece que no puedes ni con tu alma, pero a los 10 min entrenando sales como nuevo ✨"
        ),
        new FallbackMessage(
            "afternoon",
            "funny",
            "👟 Truco infalible contra la pereza",
            "No pienses en toda la rutina: solo ponte las zapatillas. El resto ya va en piloto automático 😉"
        ),
        new FallbackMessage(
            "afternoon",
            "hype",
            "🔥 ¡Tu rato para desconectar de verdad!",
            "Cambia las obligaciones por música a tope y una sesión para ti. Saldrás con otra cara y otra energía 🎧"
        ),
        new FallbackMessage(
            "afternoon",
            "hype",
            "💥 Dale la vuelta al día entrenando",
            "Da igual cómo haya ido el día en el trabajo: si entrenas hoy, el día acaba en victoria 🏆"
        ),
        new FallbackMessage(
            "afternoon",
            "tough",
            "⚡ Los días con pereza valen el doble",
            "Ir cuando sobran ganas es fácil; ir tras un día de curro es lo que te hace imparable. ¡Vamos!"
        ),
        // Noche (21:00 - 04:59)
        new FallbackMessage(
            "night",
            "funny",
            "🚨 Hey, go to the fucking gym! (turno noche)",
            "El pijama puede esperar. La gloria nocturna (y las máquinas vacías) te están llamando 🦉💪"
        ),
        new FallbackMessage(
            "night",
            "funny",
            "🥐 Mientras la Matrix ve series, tú entrenas",
            "Nada de tirarse a comer curasanes antes de dormir: cumple hoy y acuéstate como una bestia 🔥"
        ),
        new FallbackMessage(
            "night",
            "funny",
            "🦉 Club nocturno del hierro abierto",
            "Ventaja de entrenar tarde: menos gente, máquinas libres y luego duermes como un tronco 😴💪"
        ),
        new FallbackMessage(
            "night",
            "funny",
            "🦇 Batman también entrena de noche",
            "El pijama puede esperar una horita más. Vamos a darle caña y a cerrar el día por todo lo alto."
        ),
        new FallbackMessage(
            "night",
            "hype",
            "🌟 Cierra el día como un campeón",
            "No hay mejor sensación que irse a dormir sabiendo que hoy también cumpliste 💪"
        ),
        new FallbackMessage(
            "night",
            "tough",
            "💪 Hoy no se queda sin hacer",
            "Queda poca jornada, pero tiempo de sobra para entrenar y acostarte orgulloso. ¡Vamos!"
        ),
    };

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

    public static final class WorkoutPrefs {
        public final boolean enabled;
        public final int hour;
        public final int minute;
        public final String tone;
        public final boolean configured;
        public final String lastFiredDate;
        public final int lastMsgIdx;
        public final String daysJson;

        public WorkoutPrefs(
            boolean enabled,
            int hour,
            int minute,
            String tone,
            boolean configured,
            String lastFiredDate,
            int lastMsgIdx,
            String daysJson
        ) {
            this.enabled = enabled;
            this.hour = hour;
            this.minute = minute;
            this.tone = tone;
            this.configured = configured;
            this.lastFiredDate = lastFiredDate;
            this.lastMsgIdx = lastMsgIdx;
            this.daysJson = daysJson;
        }
    }

    private DailyReminderScheduler() {}

    /* ───────────── Cierre del día ───────────── */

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
        if (prevHour != hour || prevMinute != minute) {
            ed.remove(KEY_LAST_FIRED_DATE);
        }
        ed.apply();
        return readPrefs(context);
    }

    /* ───────────── Aviso motivador de entreno ───────────── */

    public static WorkoutPrefs readWorkoutPrefs(Context context) {
        SharedPreferences sp = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int hour = clamp(sp.getInt(KEY_WORKOUT_HOUR, 8), 0, 23);
        int minute = clamp(sp.getInt(KEY_WORKOUT_MINUTE, 0), 0, 59);
        String tone = sanitizeTone(sp.getString(KEY_WORKOUT_TONE, "auto"));
        return new WorkoutPrefs(
            sp.getBoolean(KEY_WORKOUT_ENABLED, false),
            hour,
            minute,
            tone,
            sp.getBoolean(KEY_WORKOUT_CONFIGURED, false),
            sp.getString(KEY_WORKOUT_LAST_FIRED_DATE, null),
            sp.getInt(KEY_WORKOUT_LAST_MSG_IDX, -1),
            sp.getString(KEY_WORKOUT_DAYS_JSON, null)
        );
    }

    public static WorkoutPrefs writeWorkoutPrefs(
        Context context,
        boolean enabled,
        int rawHour,
        int rawMinute,
        String rawTone,
        String daysJson
    ) {
        int hour = clamp(rawHour, 0, 23);
        int minute = clamp(rawMinute, 0, 59);
        String tone = sanitizeTone(rawTone);
        SharedPreferences sp = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int prevHour = sp.getInt(KEY_WORKOUT_HOUR, 8);
        int prevMinute = sp.getInt(KEY_WORKOUT_MINUTE, 0);

        SharedPreferences.Editor ed = sp.edit();
        ed.putBoolean(KEY_WORKOUT_ENABLED, enabled);
        ed.putInt(KEY_WORKOUT_HOUR, hour);
        ed.putInt(KEY_WORKOUT_MINUTE, minute);
        ed.putString(KEY_WORKOUT_TONE, tone);
        ed.putBoolean(KEY_WORKOUT_CONFIGURED, true);
        if (daysJson != null) {
            ed.putString(KEY_WORKOUT_DAYS_JSON, daysJson);
        }
        if (prevHour != hour || prevMinute != minute) {
            ed.remove(KEY_WORKOUT_LAST_FIRED_DATE);
        }
        ed.apply();
        return readWorkoutPrefs(context);
    }

    /* ───────────── Canales y permisos ───────────── */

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

    public static void ensureWorkoutChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_WORKOUT_REMINDER,
            "Aviso de entreno",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Mensajes motivadores para empezar tu rutina a la hora elegida");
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

    /* ───────────── Programación de alarmas ───────────── */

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

    public static long computeNextWorkoutTriggerAtMs(WorkoutPrefs prefs, long nowMs) {
        long baseMs = computeNextTriggerAtMs(prefs.hour, prefs.minute, nowMs, prefs.lastFiredDate);
        if (prefs.daysJson == null || prefs.daysJson.isEmpty()) {
            return baseMs;
        }
        try {
            JSONObject days = new JSONObject(prefs.daysJson);
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(baseMs);
            for (int i = 0; i < 14; i++) {
                String key = formatDateKey(cal.getTimeInMillis());
                JSONObject entry = days.optJSONObject(key);
                if (entry == null || !entry.optBoolean("skip", false)) {
                    return cal.getTimeInMillis();
                }
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
            return cal.getTimeInMillis();
        } catch (Exception ignored) {
            return baseMs;
        }
    }

    public static long getNextTriggerAtMs(Context context) {
        Prefs prefs = readPrefs(context);
        if (!prefs.enabled) return 0L;
        return computeNextTriggerAtMs(prefs.hour, prefs.minute, System.currentTimeMillis(), prefs.lastFiredDate);
    }

    public static long getNextWorkoutTriggerAtMs(Context context) {
        WorkoutPrefs prefs = readWorkoutPrefs(context);
        if (!prefs.enabled) return 0L;
        return computeNextWorkoutTriggerAtMs(prefs, System.currentTimeMillis());
    }

    private static void scheduleAlarmAt(Context appCtx, long triggerAtMs, PendingIntent pi) {
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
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
        scheduleAlarmAt(appCtx, triggerAtMs, createAlarmPendingIntent(appCtx));
        return triggerAtMs;
    }

    public static long scheduleOrCancelWorkout(Context context) {
        Context appCtx = context.getApplicationContext();
        WorkoutPrefs prefs = readWorkoutPrefs(appCtx);
        if (!prefs.enabled) {
            cancelWorkoutAlarm(appCtx);
            return 0L;
        }
        ensureWorkoutChannel(appCtx);
        long triggerAtMs = computeNextWorkoutTriggerAtMs(prefs, System.currentTimeMillis());
        scheduleAlarmAt(appCtx, triggerAtMs, createWorkoutAlarmPendingIntent(appCtx));
        return triggerAtMs;
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getApplicationContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(createAlarmPendingIntent(context.getApplicationContext()));
    }

    public static void cancelWorkoutAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getApplicationContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(createWorkoutAlarmPendingIntent(context.getApplicationContext()));
    }

    public static void cancelNotification(Context context) {
        cancelNotificationById(context, NOTIF_DAILY_ID);
    }

    public static void cancelNotificationById(Context context, int notifId) {
        NotificationManager nm = (NotificationManager) context.getApplicationContext().getSystemService(
            Context.NOTIFICATION_SERVICE
        );
        if (nm != null) {
            nm.cancel(notifId);
        }
    }

    /* ───────────── Disparo de alarmas ───────────── */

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
        scheduleOrCancel(appCtx);
    }

    public static void handleWorkoutAlarmFired(Context context) {
        Context appCtx = context.getApplicationContext();
        WorkoutPrefs prefs = readWorkoutPrefs(appCtx);
        if (!prefs.enabled) {
            cancelWorkoutAlarm(appCtx);
            return;
        }
        String todayKey = formatDateKey(System.currentTimeMillis());
        if (!todayKey.equals(prefs.lastFiredDate)) {
            boolean skipToday = false;
            String syncedTitle = null;
            String syncedBody = null;

            if (prefs.daysJson != null && !prefs.daysJson.isEmpty()) {
                try {
                    JSONObject days = new JSONObject(prefs.daysJson);
                    JSONObject entry = days.optJSONObject(todayKey);
                    if (entry != null) {
                        skipToday = entry.optBoolean("skip", false);
                        if (!skipToday) {
                            syncedTitle = entry.isNull("title") ? null : entry.optString("title", "");
                            syncedBody = entry.isNull("body") ? null : entry.optString("body", "");
                        }
                    }
                } catch (Exception ignored) {
                    // Si el JSON no se puede leer, caemos al pool local de mensajes.
                }
            }

            if (skipToday) {
                SharedPreferences sp = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                sp.edit().putString(KEY_WORKOUT_LAST_FIRED_DATE, todayKey).apply();
            } else {
                boolean shown = showWorkoutNotification(appCtx, false, syncedTitle, syncedBody);
                if (shown) {
                    SharedPreferences sp = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    sp.edit().putString(KEY_WORKOUT_LAST_FIRED_DATE, todayKey).apply();
                }
            }
        }
        scheduleOrCancelWorkout(appCtx);
    }

    /* ───────────── Construcción de notificaciones ───────────── */

    public static boolean showNotification(Context context, boolean isTest) {
        Context appCtx = context.getApplicationContext();
        if (!hasNotificationPermission(appCtx)) {
            return false;
        }
        ensureChannel(appCtx);
        NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;

        String title = isTest ? "Cierre del día (prueba)" : "Cierre del día · ¿Cómo ha ido hoy?";
        String body = isTest
            ? "Así te avisaré cada día para registrar cómo te has sentido, tus actividades y las kcal. Tócalo para abrir Cierre del día."
            : "Registra cómo te has sentido, tus actividades y las kcal de hoy en 15 segundos.";

        PendingIntent openIntent = createOpenRoutePendingIntent(
            appCtx,
            DEFAULT_ROUTE,
            OPEN_APP_REQUEST_CODE,
            NOTIF_DAILY_ID
        );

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

    public static boolean showWorkoutNotification(
        Context context,
        boolean isTest,
        String customTitle,
        String customBody
    ) {
        Context appCtx = context.getApplicationContext();
        if (!hasNotificationPermission(appCtx)) {
            return false;
        }
        ensureWorkoutChannel(appCtx);
        NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;

        String title = customTitle != null ? customTitle.trim() : "";
        String body = customBody != null ? customBody.trim() : "";

        if (title.isEmpty() || body.isEmpty()) {
            WorkoutPrefs prefs = readWorkoutPrefs(appCtx);
            int pickedIdx = pickFallbackMessageIndex(prefs.hour, prefs.tone, prefs.lastMsgIdx);
            FallbackMessage msg = FALLBACK_MESSAGES[pickedIdx];
            title = msg.title;
            body = msg.body;
            SharedPreferences sp = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            sp.edit().putInt(KEY_WORKOUT_LAST_MSG_IDX, pickedIdx).apply();
        }

        if (isTest && !title.endsWith("(prueba)")) {
            title = title + " (prueba)";
        }

        PendingIntent openIntent = createOpenRoutePendingIntent(
            appCtx,
            DEFAULT_WORKOUT_ROUTE,
            WORKOUT_OPEN_APP_REQUEST_CODE,
            NOTIF_WORKOUT_ID
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, CHANNEL_WORKOUT_REMINDER)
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

        nm.notify(NOTIF_WORKOUT_ID, builder.build());
        return true;
    }

    private static int pickFallbackMessageIndex(int hour, String tone, int lastIdx) {
        String slot = timeSlotForHour(hour);
        List<Integer> pool = new ArrayList<>();
        for (int i = 0; i < FALLBACK_MESSAGES.length; i++) {
            FallbackMessage m = FALLBACK_MESSAGES[i];
            if (!m.slot.equals(slot)) continue;
            if (!"auto".equals(tone) && !m.style.equals(tone)) continue;
            pool.add(i);
        }
        if (pool.isEmpty()) {
            for (int i = 0; i < FALLBACK_MESSAGES.length; i++) {
                if (FALLBACK_MESSAGES[i].slot.equals(slot)) {
                    pool.add(i);
                }
            }
        }
        if (pool.isEmpty()) return 0;

        List<Integer> candidates = new ArrayList<>();
        for (Integer idx : pool) {
            if (pool.size() == 1 || idx != lastIdx) {
                candidates.add(idx);
            }
        }
        if (candidates.isEmpty()) candidates = pool;
        return candidates.get(RNG.nextInt(candidates.size()));
    }

    private static String timeSlotForHour(int hour) {
        int h = ((hour % 24) + 24) % 24;
        if (h >= 5 && h < 12) return "morning";
        if (h >= 12 && h < 16) return "midday";
        if (h >= 16 && h < 21) return "afternoon";
        return "night";
    }

    private static String sanitizeTone(String tone) {
        if ("funny".equals(tone) || "hype".equals(tone) || "tough".equals(tone)) {
            return tone;
        }
        return "auto";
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

    private static PendingIntent createWorkoutAlarmPendingIntent(Context context) {
        Intent intent = new Intent(context, DailyReminderReceiver.class);
        intent.setAction(ACTION_WORKOUT_REMINDER_FIRED);
        return PendingIntent.getBroadcast(
            context,
            WORKOUT_ALARM_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createOpenRoutePendingIntent(
        Context context,
        String route,
        int requestCode,
        int notifId
    ) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(ACTION_OPEN_ROUTE);
        launch.putExtra(EXTRA_OPEN_PATH, route);
        launch.putExtra(EXTRA_NOTIF_ID, notifId);
        launch.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return PendingIntent.getActivity(
            context,
            requestCode,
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
