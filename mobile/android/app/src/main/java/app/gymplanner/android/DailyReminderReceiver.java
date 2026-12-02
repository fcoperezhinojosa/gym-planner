package app.gymplanner.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recibe la alarma diaria del recordatorio de Cierre del día y la reprograma
 * automáticamente tras reinicios del móvil, cambios de hora/zona o actualizaciones de la APK.
 */
public final class DailyReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        try {
            if (DailyReminderScheduler.ACTION_DAILY_REMINDER_FIRED.equals(action)) {
                DailyReminderScheduler.handleAlarmFired(context);
            } else if (
                Intent.ACTION_BOOT_COMPLETED.equals(action) ||
                Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
                Intent.ACTION_TIME_CHANGED.equals(action) ||
                Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            ) {
                DailyReminderScheduler.scheduleOrCancel(context);
            }
        } catch (Exception ignored) {
            // Evita cierres si Android entrega un broadcast antes de estar listo el almacenamiento.
        }
    }
}
