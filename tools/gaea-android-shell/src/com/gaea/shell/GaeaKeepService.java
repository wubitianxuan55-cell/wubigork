package com.gaea.shell;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/**
 * The dataSync foreground service behind the away-from-desk reminders: while it runs, Android
 * does not freeze the cached process and the page keeps reporting over the console. Started by
 * GaeaNotify when the app goes to the background with sessions still running; stopped when the
 * count drops to zero (after a short drain) or the app comes back.
 */
public class GaeaKeepService extends Service {
  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    startForeground(GaeaNotify.KEEP_SERVICE_NOTIFICATION_ID, GaeaNotify.keepNotification(this));
    return START_NOT_STICKY;
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
