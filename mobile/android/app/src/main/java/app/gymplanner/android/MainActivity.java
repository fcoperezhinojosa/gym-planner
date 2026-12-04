package app.gymplanner.android;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestTimerPlugin.class);
        registerPlugin(DailyReminderPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        SystemBarsHelper.setup(this);
        handleReminderIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleReminderIntent(intent);
    }

    private void handleReminderIntent(Intent intent) {
        if (intent == null) return;
        String openPath = intent.getStringExtra(DailyReminderScheduler.EXTRA_OPEN_PATH);
        if (openPath != null && !openPath.isEmpty()) {
            int notifId = intent.getIntExtra(
                DailyReminderScheduler.EXTRA_NOTIF_ID,
                DailyReminderScheduler.NOTIF_DAILY_ID
            );
            intent.removeExtra(DailyReminderScheduler.EXTRA_OPEN_PATH);
            intent.removeExtra(DailyReminderScheduler.EXTRA_NOTIF_ID);
            DailyReminderScheduler.cancelNotificationById(this, notifId);
            DailyReminderPlugin.dispatchOpenRoute(openPath);
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        RestTimerState.setAppInForeground(true);
        notifyServiceVisibility(true);
    }

    @Override
    public void onResume() {
        super.onResume();
        RestTimerService.cancelDoneNotification(this);
        SystemBarsHelper.reapply(this);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        SystemBarsHelper.onConfigurationChanged(this, newConfig);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            SystemBarsHelper.reapply(this);
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        RestTimerState.setAppInForeground(false);
        notifyServiceVisibility(false);
    }

    private void notifyServiceVisibility(boolean foreground) {
        if (!RestTimerState.isActive()) return;
        Intent intent = new Intent(this, RestTimerService.class);
        intent.setAction(RestTimerService.ACTION_APP_VISIBILITY);
        intent.putExtra(RestTimerService.EXTRA_FOREGROUND, foreground);
        try {
            startService(intent);
        } catch (Exception ignored) {
            // Si Android bloquea startService en transición, el propio servicio comprueba isAppInForeground.
        }
    }
}
