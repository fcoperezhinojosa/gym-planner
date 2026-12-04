package app.gymplanner.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recibe las alarmas diarias nativas (Cierre del día y Aviso motivador de entreno)
 * y las reprograma automáticamente tras reinicios del móvil, cambios de hora/zona o actualizaciones de la APK.
 */
public final class DailyReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        try {
            if (DailyReminderScheduler.ACTION_DAILY_REMINDER_FIRED.equals(action)) {
                DailyReminderScheduler.handleAlarmFired(context);
            } else if (DailyReminderScheduler.ACTION_WORKOUT_REMINDER_FIRED.equals(action)) {
                DailyReminderScheduler.handleWorkoutAlarmFired(context);
            } else if (
                Intent.ACTION_BOOT_COMPLETED.equals(action) ||
                Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
                Intent.ACTION_TIME_CHANGED.equals(action) ||
                Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            ) {
                DailyReminderScheduler.scheduleOrCancel(context);
                DailyReminderScheduler.scheduleOrCancelWorkout(context);
            }
        } catch (Exception ignored) {
            // Evita cierres si Android entrega un broadcast antes de estar listo el almacenamiento.
        }
    }
}
