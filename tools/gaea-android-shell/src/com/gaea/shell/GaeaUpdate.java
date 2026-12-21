package com.gaea.shell;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import android.webkit.CookieManager;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * The shell updates itself from the host. Gaea's host half (plugins\gaea-desktop) publishes
 * /gaea-mobile/shell-android.json — written by scripts\build-android-shell.ps1 — and the package
 * next to it under /gaea-mobile/android/. The version check is anonymous (version numbers only);
 * the download carries the WebView's cookie for that base, so the package route stays
 * paired-only. The bytes are checked against the published SHA-256 before the system installer
 * is asked to open them. An update installs over the running build only because both are signed
 * with the same key (home\mobile\signing\android); the user still taps "install" — Android has
 * no silent install for a third-party app.
 */
public final class GaeaUpdate {
  static final String MIME = "application/vnd.android.package-archive";
  static final String AUTHORITY = "com.gaea.shell.android.update";
  private static final String TAG = "GaeaShell";
  private static final String DIR = "update";
  private static final long MAX_BYTES = 64L * 1024 * 1024;
  private static final int TIMEOUT_MS = 20000;
  private static final String NAME = "[A-Za-z0-9._-]+\\.apk";

  /** What the host published. The comparison uses versionCode only. */
  public static final class Info {
    public final long versionCode;
    public final String versionName;
    public final String apk;
    public final String sha256;
    public final long size;

    Info(long versionCode, String versionName, String apk, String sha256, long size) {
      this.versionCode = versionCode;
      this.versionName = versionName;
      this.apk = apk;
      this.sha256 = sha256;
      this.size = size;
    }
  }

  public interface Check {
    /** Called on the UI thread with the newer version, or with null when there is none or the check failed. */
    void onResult(Info info);
  }

  /** Card states reported on the UI thread. */
  public static final int BUSY = 0;
  public static final int INSTALLER_OPEN = 1;
  public static final int WAITING = 2;
  /** The "allow this app to install packages" page was opened; the activity continues by itself once that is granted. */
  public static final int PERMISSION = 3;

  public interface Progress {
    /**
     * BUSY while downloading, INSTALLER_OPEN once the installer shows, WAITING when another tap is needed (a failure),
     * PERMISSION when the user was sent to the system's "install unknown apps" page.
     */
    void onStatus(String text, int state);
  }

  private GaeaUpdate() {}

  public static long installedVersionCode(Activity activity) {
    try {
      PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
      return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    } catch (Exception e) {
      return -1;
    }
  }

  /** The package cached for an update, or null unless `name` is a package that is really there. */
  static File cachedPackage(Context context, String name) {
    if (name == null || !name.matches(NAME)) return null;
    File file = new File(new File(context.getCacheDir(), DIR), name);
    return file.isFile() ? file : null;
  }

  public static void check(final Activity activity, final String base, final Check callback) {
    new Thread(new Runnable() {
      @Override public void run() {
        Info newer = null;
        try {
          JSONObject json = new JSONObject(new String(fetch(base + "/gaea-mobile/shell-android.json", null, 64 * 1024), "UTF-8"));
          long code = json.getLong("versionCode");
          long installed = installedVersionCode(activity);
          Log.i(TAG, "update check: published " + code + " (" + json.optString("versionName", "?") + "), installed " + installed);
          if (code > installed) {
            newer = new Info(code, json.getString("versionName"), json.getString("apk"), json.getString("sha256"), json.optLong("size", -1));
          }
        } catch (Exception e) {
          // No file published, offline, or the host is older than this shell: nothing to offer.
          Log.i(TAG, "update check: " + e);
        }
        final Info result = newer;
        activity.runOnUiThread(new Runnable() {
          @Override public void run() {
            callback.onResult(result);
          }
        });
      }
    }, "gaea-update-check").start();
  }

  /** Downloads the package into the app's cache, checks it, then opens the system installer for it. */
  public static void install(final Activity activity, final String base, final Info info, final Progress progress) {
    progress.onStatus("正在下载 " + info.versionName + "…", BUSY);
    new Thread(new Runnable() {
      @Override public void run() {
        // Back from the permission page, or a retry after the installer was dismissed: the package verified
        // earlier is still good, so there is no second download.
        File file = cachedPackage(activity, info.apk);
        String failure = null;
        try {
          if (file != null && !verified(file, info)) {
            file.delete();
            file = null;
          }
          if (file == null) file = download(activity, base, info, progress);
        } catch (Exception e) {
          Log.i(TAG, "update download: " + e);
          failure = e.getMessage() == null ? e.toString() : e.getMessage();
        }
        final File ready = file;
        final String error = failure;
        activity.runOnUiThread(new Runnable() {
          @Override public void run() {
            if (ready != null) openInstaller(activity, ready, progress);
            else progress.onStatus("下载失败：" + error + " · 点此重试", WAITING);
          }
        });
      }
    }, "gaea-update-download").start();
  }

  /** True when a cached package is exactly what the host published. */
  static boolean verified(File file, Info info) {
    if (info.size > 0 && file.length() != info.size) return false;
    if (info.sha256 == null) return true;
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      InputStream in = new FileInputStream(file);
      try {
        byte[] buffer = new byte[64 * 1024];
        int count;
        while ((count = in.read(buffer)) > 0) digest.update(buffer, 0, count);
      } finally {
        in.close();
      }
      return info.sha256.equalsIgnoreCase(hex(digest.digest()));
    } catch (Exception e) {
      return false;
    }
  }

  private static File download(Activity activity, String base, Info info, Progress progress) throws Exception {
    if (info.apk == null || !info.apk.matches(NAME)) throw new IOException("发布文件名不合规");
    // The cookie the WebView holds on this base is what pairs the download (the same value the page sends).
    String url = base + "/gaea-mobile/android/" + info.apk;
    String cookie = CookieManager.getInstance().getCookie(url);
    File dir = new File(activity.getCacheDir(), DIR);
    File file = new File(dir, info.apk);
    // Files left by earlier attempts never mix into this one.
    File[] old = dir.listFiles();
    if (old != null) {
      for (File other : old) {
        if (!other.equals(file)) other.delete();
      }
    }
    HttpURLConnection connection = open(url, cookie);
    int status = connection.getResponseCode();
    if (status != 200) throw new IOException("HTTP " + status);
    long total = connection.getContentLength();
    if (info.size > 0 && total >= 0 && total != info.size) throw new IOException("大小与发布的不一致");
    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("缓存目录建不出来");
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    InputStream in = connection.getInputStream();
    long done = 0;
    try {
      FileOutputStream out = new FileOutputStream(file);
      try {
        byte[] buffer = new byte[64 * 1024];
        int count;
        int lastPercent = -1;
        while ((count = in.read(buffer)) > 0) {
          done += count;
          if (done > MAX_BYTES) throw new IOException("包比预期大得多");
          out.write(buffer, 0, count);
          digest.update(buffer, 0, count);
          int percent = total > 0 ? (int) (done * 100 / total) : -1;
          if (percent >= 0 && percent != lastPercent) {
            lastPercent = percent;
            report(activity, progress, "正在下载 " + info.versionName + "… " + percent + "%");
          }
        }
      } finally {
        out.close();
      }
    } finally {
      in.close();
      connection.disconnect();
    }
    String hash = hex(digest.digest());
    if (info.sha256 != null && !info.sha256.equalsIgnoreCase(hash)) {
      file.delete();
      throw new IOException("校验不符");
    }
    Log.i(TAG, "update package verified: " + info.apk + " (" + done + " bytes)");
    return file;
  }

  private static void openInstaller(Activity activity, File file, Progress progress) {
    Uri uri = Uri.parse("content://" + AUTHORITY + "/" + file.getName());
    if (!activity.getPackageManager().canRequestPackageInstalls()) {
      // Android 8+: the user has to allow this app to install packages once. Back from that page with
      // the permission granted, the activity picks the download up again (no second tap needed).
      Intent allow = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName()));
      try {
        activity.startActivity(allow);
        progress.onStatus("请先允许 Gaea 安装应用，回来后自动继续", PERMISSION);
        return;
      } catch (ActivityNotFoundException ignored) {
        // no such settings page here: let the installer speak for itself
      }
    }
    Intent view = new Intent(Intent.ACTION_VIEW);
    view.setDataAndType(uri, MIME);
    view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    try {
      activity.startActivity(view);
      progress.onStatus("已打开安装器 · 更新完成后重新打开 Gaea", INSTALLER_OPEN);
      return;
    } catch (ActivityNotFoundException ignored) {
      // fall back to the dedicated install action
    }
    Intent install = new Intent(Intent.ACTION_INSTALL_PACKAGE);
    install.setData(uri);
    install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    try {
      activity.startActivity(install);
      progress.onStatus("已打开安装器 · 更新完成后重新打开 Gaea", INSTALLER_OPEN);
    } catch (ActivityNotFoundException e) {
      progress.onStatus("这台设备没有可用的安装器", WAITING);
    }
  }

  private static HttpURLConnection open(String url, String cookie) throws IOException {
    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
    connection.setInstanceFollowRedirects(false);
    connection.setConnectTimeout(TIMEOUT_MS);
    connection.setReadTimeout(TIMEOUT_MS);
    connection.setRequestProperty("Cache-Control", "no-cache");
    if (cookie != null) connection.setRequestProperty("Cookie", cookie);
    return connection;
  }

  private static byte[] fetch(String url, String cookie, int maxBytes) throws IOException {
    HttpURLConnection connection = open(url, cookie);
    try {
      if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
      InputStream in = connection.getInputStream();
      try {
        byte[] buffer = new byte[8192];
        int count;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        while ((count = in.read(buffer)) > 0) {
          if (out.size() + count > maxBytes) throw new IOException("response too large");
          out.write(buffer, 0, count);
        }
        return out.toByteArray();
      } finally {
        in.close();
      }
    } finally {
      connection.disconnect();
    }
  }

  private static void report(Activity activity, final Progress progress, final String text) {
    activity.runOnUiThread(new Runnable() {
      @Override public void run() {
        progress.onStatus(text, BUSY);
      }
    });
  }

  private static String hex(byte[] bytes) {
    StringBuilder builder = new StringBuilder(bytes.length * 2);
    for (byte b : bytes) builder.append(String.format("%02x", b & 0xFF));
    return builder.toString();
  }
}
