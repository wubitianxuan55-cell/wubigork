package com.gaea.shell;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import java.util.HashMap;
import java.util.Map;

/**
 * Away-from-desk reminders, the Android twin of the HarmonyOS shell's GaeaNotify.ets.
 *
 * The page (gaea-desktop's client/mobile/shellBridge.ts, installed only inside a shell) reports
 * over the console: how many sessions are running (busy), when a turn finished (done) and when
 * a session started waiting for an approval or a question (ask). While sessions run, going to
 * the background starts a dataSync foreground service — without it Android freezes the cached
 * process sooner or later and the page stops reporting. done/ask become local notifications;
 * tapping one brings the shell back and hands the page the session to open (MainActivity
 * delivers it through window.__gaeaShell). The person watching the screen never gets one:
 * "present, not notified".
 *
 * The rules are the HarmonyOS ones: a turn under 10 s is not worth a notification, neither is
 * an event within 3 s of leaving the foreground (a glance away), and the same session's ask
 * reminder repeats at most every 2 minutes (a multi-step flow asks several times in a row).
 */
public final class GaeaNotify {
  // A turn shorter than this answered before the person is really away: noise.
  static final long MIN_TURN_MS = 10000;
  // Events this soon after leaving the foreground are not reminders either.
  static final long MIN_BACKGROUND_MS = 3000;
  // After the running count hits zero, leave the service this long for the last messages.
  static final long DRAIN_MS = 1500;
  // Minimum spacing between ask reminders of the same session.
  static final long ASK_REPEAT_MS = 2 * 60 * 1000;

  static final String EXTRA_SESSION = "gaea.sessionId";
  private static final String CHANNEL_REMIND = "gaea_remind";
  private static final String CHANNEL_KEEP = "gaea_keep";
  private static final int KEEP_NOTIFICATION_ID = 42;
  /** The id the keep service itself uses for its persistent card (offset from reminders). */
  static final int KEEP_SERVICE_NOTIFICATION_ID = KEEP_NOTIFICATION_ID + 1000000;
  private static final String PREFS = "gaea_shell";
  private static final String KEY_NOTIFY_ASKED = "notify_asked";

  private static int busyCount = 0;
  private static boolean inBackground = false;
  private static long backgroundAt = 0;
  private static boolean keeping = false;
  private static long drainAt = -1;
  private static final Map<String, Long> lastAsk = new HashMap<String, Long>();

  private GaeaNotify() {}

  /** Channels exist before anything posts. */
  static void init(Context context) {
    NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager == null) return;
    manager.createNotificationChannel(new NotificationChannel(CHANNEL_REMIND,
        "任务提醒", NotificationManager.IMPORTANCE_DEFAULT));
    manager.createNotificationChannel(new NotificationChannel(CHANNEL_KEEP,
        "后台运行", NotificationManager.IMPORTANCE_LOW));
  }

  /** The notification permission needs one tap in a system dialog: ask once, on the first page load. */
  static void requestOnce(Context context) {
    if (Build.VERSION.SDK_INT < 33) return;
    SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    if (prefs.getBoolean(KEY_NOTIFY_ASKED, false)) return;
    prefs.edit().putBoolean(KEY_NOTIFY_ASKED, true).apply();
    // Written before asking: if the process dies under the dialog, we do not nag on every start.
    if (context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
        == PackageManager.PERMISSION_GRANTED) return;
    if (context instanceof android.app.Activity) {
      ((android.app.Activity) context).requestPermissions(
          new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 1003);
    }
  }

  /** The page's running-session count (subagents folded into their roots, on the page side). */
  static synchronized void setBusy(Context context, int count) {
    int before = busyCount;
    busyCount = Math.max(count, 0);
    if (busyCount != before) {
      Log.i("GaeaShell", "busy sessions " + before + " -> " + busyCount);
    }
    if (inBackground && busyCount == 0 && keeping && drainAt < 0) {
      // One breath for the last messages, then the service goes (the HarmonyOS drain rule).
      drainAt = android.os.SystemClock.elapsedRealtime() + DRAIN_MS;
      new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {
        @Override public void run() {
          drainAt = -1;
          Context app = context.getApplicationContext();
          synchronized (GaeaNotify.class) {
            if (inBackground && busyCount == 0 && keeping) release(app);
          }
        }
      }, DRAIN_MS);
    }
  }

  static synchronized void onBackground(Context context) {
    inBackground = true;
    backgroundAt = System.currentTimeMillis();
    // Only worth holding the system's breath while the page has work to run.
    if (busyCount > 0) hold(context);
  }

  static synchronized void onForeground(Context context) {
    inBackground = false;
    drainAt = -1;
    release(context);
  }

  /** Whether the WebView must keep running through a backgrounded app (the service is up). */
  static synchronized boolean isKeeping() {
    return keeping;
  }

  /** A page-reported event: kind "done" (a turn finished) or "ask" (waiting for approval). */
  static synchronized void event(Context context, String kind, String sessionId, String title, long turnMs) {
    if (!inBackground) return;
    if (System.currentTimeMillis() - backgroundAt < MIN_BACKGROUND_MS) return;
    if (!"ask".equals(kind) && !"done".equals(kind)) return;
    if ("done".equals(kind) && turnMs >= 0 && turnMs < MIN_TURN_MS) {
      Log.i("GaeaShell", "turn finished too fast to notify (" + turnMs + " ms)");
      return;
    }
    String headline = "ask".equals(kind) ? "在等你确认" : "回答完成";
    if ("ask".equals(kind)) {
      Long last = lastAsk.get(sessionId);
      if (last != null && System.currentTimeMillis() - last < ASK_REPEAT_MS) {
        Log.i("GaeaShell", "ask for this session reminded a moment ago, not repeated");
        return;
      }
      lastAsk.put(sessionId, System.currentTimeMillis());
    }
    // The title comes from the page: cap it at a real notification title length -- a forged or
    // runaway title must not blow up the shade. (Mirrors the HarmonyOS shell's GaeaNotify.)
    String safeTitle = title == null || title.isEmpty() ? "Gaea" : title;
    if (safeTitle.length() > 60) safeTitle = safeTitle.substring(0, 60);
    post(context, safeTitle, headline, sessionId, kind);
  }

  /**
   * Notification id fixed per "kind + session": the next one of the same kind updates the same
   * card instead of stacking (the system replaces by id).
   */
  private static int idOf(String kind, String sessionId) {
    int hash = "ask".equals(kind) ? 17 : 31;
    for (int i = 0; i < sessionId.length(); i++) {
      hash = (hash * 31 + sessionId.charAt(i)) % 2000000000;
    }
    return hash + 1;
  }

  @SuppressLint("LaunchActivityFromNotification")
  private static void post(Context context, String title, String text, String sessionId, String kind) {
    try {
      Intent intent = new Intent(context, MainActivity.class);
      intent.putExtra(EXTRA_SESSION, sessionId);
      PendingIntent pending = PendingIntent.getActivity(context, idOf(kind, sessionId), intent,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      Notification notification = new Notification.Builder(context, CHANNEL_REMIND)
          .setSmallIcon(context.getApplicationInfo().icon)
          .setContentTitle(title)
          .setContentText(text)
          .setSubText("Gaea")
          .setContentIntent(pending)
          .setOnlyAlertOnce(true)
          .setAutoCancel(true)
          .build();
      NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
      if (manager != null) {
        manager.notify(idOf(kind, sessionId), notification);
        Log.i("GaeaShell", "notification posted: " + text + " (" + title + ")");
      }
    } catch (Exception e) {
      // Not permitted or the system refused: log one line and let the next event try again.
      Log.w("GaeaShell", "notification not posted: " + e.getClass().getSimpleName());
    }
  }

  /** The persistent card the foreground service must show. */
  static Notification keepNotification(Context context) {
    Intent intent = new Intent(context, MainActivity.class);
    PendingIntent pending = PendingIntent.getActivity(context, 1, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Builder(context, CHANNEL_KEEP)
        .setSmallIcon(context.getApplicationInfo().icon)
        .setContentTitle("Gaea")
        .setContentText("正在后台运行（有会话在跑）")
        .setOngoing(true)
        .setShowWhen(false)
        .setContentIntent(pending)
        .build();
  }

  private static void hold(Context context) {
    if (keeping) return;
    keeping = true;
    try {
      // Going to the background is inside Android's grace window for service starts.
      if (Build.VERSION.SDK_INT >= 26) {
        context.startForegroundService(new Intent(context, GaeaKeepService.class));
      } else {
        context.startService(new Intent(context, GaeaKeepService.class));
      }
      Log.i("GaeaShell", "keep service started (" + busyCount + " running)");
    } catch (Exception e) {
      keeping = false;
      Log.w("GaeaShell", "keep service not started: " + e.getClass().getSimpleName());
    }
  }

  private static void release(Context context) {
    if (!keeping) return;
    keeping = false;
    try {
      context.stopService(new Intent(context, GaeaKeepService.class));
      Log.i("GaeaShell", "keep service stopped");
    } catch (Exception e) {
      Log.i("GaeaShell", "keep service already gone: " + e.getClass().getSimpleName());
    }
  }
}
