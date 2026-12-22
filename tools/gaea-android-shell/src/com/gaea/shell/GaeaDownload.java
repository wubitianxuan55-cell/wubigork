package com.gaea.shell;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.widget.Toast;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Where page downloads go. Everything already worked through the system DownloadManager
 * (Documents etc.); the HarmonyOS-shell behaviour added in 1.6.0 — images and videos of the
 * dream studio land in the gallery — is what this class adds: the file is fetched with the
 * WebView's cookie and inserted through MediaStore (app-contributed media, no storage
 * permission on API 29+). Older devices keep the DownloadManager way. A short toast confirms
 * where the file went.
 */
public final class GaeaDownload {
  private static final ExecutorService IO = Executors.newSingleThreadExecutor();

  private GaeaDownload() {}

  /** True when the DownloadListener line describes an image or a video (mime first, then extension). */
  static boolean isMedia(String url, String mimeType) {
    if (mimeType != null) {
      if (mimeType.startsWith("image/") || mimeType.startsWith("video/")) return true;
    }
    String tail = tailOf(url).toLowerCase();
    return tail.endsWith(".png") || tail.endsWith(".jpg") || tail.endsWith(".jpeg")
        || tail.endsWith(".webp") || tail.endsWith(".gif")
        || tail.endsWith(".mp4") || tail.endsWith(".webm") || tail.endsWith(".mov");
  }

  private static String tailOf(String url) {
    String tail = url;
    int cut = Math.max(tail.lastIndexOf('/'), tail.lastIndexOf('\\'));
    if (cut >= 0) tail = tail.substring(cut + 1);
    int at = tail.indexOf('?');
    if (at >= 0) tail = tail.substring(0, at);
    at = tail.indexOf('#');
    if (at >= 0) tail = tail.substring(0, at);
    return tail;
  }

  /** Called from the WebView's DownloadListener on the UI thread. */
  static void handle(final Activity activity, String url, String userAgent,
                     String contentDisposition, String mimeType) {
    if (!isMedia(url, mimeType) || Build.VERSION.SDK_INT < 29) {
      // Documents, archives, unknown things — and pre-29 devices without permission-free
      // MediaStore: the system downloader into Downloads, as before.
      enqueueToDownloader(activity, url, userAgent, mimeType);
      return;
    }
    final String name = safeName(URLUtil.guessFileName(url, contentDisposition, mimeType));
    final boolean video = mimeType != null && mimeType.startsWith("video/");
    final String mime = mimeType == null || mimeType.isEmpty()
        ? (video ? "video/mp4" : "image/png") : mimeType;
    IO.execute(new Runnable() {
      @Override public void run() {
        saveToGallery(activity, url, userAgent, name, mime, video);
      }
    });
  }

  /** The previous behaviour, unchanged: the system downloader carries the WebView's cookie. */
  private static void enqueueToDownloader(Context context, String url, String userAgent, String mimeType) {
    DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
    if (manager == null) return;
    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
    if (mimeType != null) request.setMimeType(mimeType);
    request.addRequestHeader("User-Agent", userAgent);
    String cookies = CookieManager.getInstance().getCookie(url);
    if (cookies != null) request.addRequestHeader("Cookie", cookies);
    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
    manager.enqueue(request);
  }

  /** Fetch and insert into the media store; app-contributed rows need no storage permission on 29+. */
  private static void saveToGallery(Context context, String url, String userAgent,
                                    String name, String mime, boolean video) {
    try {
      String cookie = CookieManager.getInstance().getCookie(url);
      HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
      try {
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(120000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        if (userAgent != null && !userAgent.isEmpty()) connection.setRequestProperty("User-Agent", userAgent);
        if (cookie != null && !cookie.isEmpty()) connection.setRequestProperty("Cookie", cookie);
        int code = connection.getResponseCode();
        if (code != 200) throw new IllegalStateException("http " + code);
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH,
            (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/Gaea");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        android.content.ContentResolver resolver = context.getContentResolver();
        Uri target = resolver.insert(resolverUri(video), values);
        if (target == null) throw new IllegalStateException("media store refused the row");
        try {
          OutputStream out = resolver.openOutputStream(target);
          if (out == null) throw new IllegalStateException("no stream for the new row");
          InputStream in = connection.getInputStream();
          try {
            byte[] buffer = new byte[64 * 1024];
            int count;
            while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
          } finally {
            in.close();
            out.close();
          }
          values.clear();
          values.put(MediaStore.MediaColumns.IS_PENDING, 0);
          resolver.update(target, values, null, null);
        } catch (Exception e) {
          // Half-written rows must not linger in the gallery.
          try {
            resolver.delete(target, null, null);
          } catch (Exception ignored) {
            // nothing else to do
          }
          throw e;
        }
      } finally {
        connection.disconnect();
      }
      toast(context, "已存入图库：" + name);
    } catch (Exception e) {
      toast(context, "没能保存：" + e.getClass().getSimpleName());
    }
  }

  private static Uri resolverUri(boolean video) {
    return video
        ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
  }

  /** File names may carry path separators or control characters; keep the last segment only. */
  static String safeName(String suggested) {
    String name = suggested;
    int cut = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
    if (cut >= 0) name = name.substring(cut + 1);
    name = name.replaceAll("[\\u0000-\\u001f<>:\"|?*]", "_").trim();
    if (!name.isEmpty() && !name.equals(".") && !name.equals("..")) return name;
    return "下载";
  }

  private static void toast(final Context context, final String text) {
    new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
      @Override public void run() {
        Toast.makeText(context, text, Toast.LENGTH_SHORT).show();
      }
    });
  }
}
