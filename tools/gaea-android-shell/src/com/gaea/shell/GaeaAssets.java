package com.gaea.shell;

import android.content.Context;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Bundled assets the shell answers itself, and the local copy of the interface bundle.
 * The Android twin of the HarmonyOS shell's GaeaAssets.ets.
 *
 * Reading fonts: the page fetches ${origin}/__gaea_fonts/&lt;key&gt;.woff2; answered flat from
 * assets\ (aapt2 on Windows names nested asset folders with backslashes AssetManager cannot open).
 *
 * Interface bundle: the page's boot scripts are merged into two large combo files
 * (/plugins/??a/client.js,b/client.js&rev=..., ~12 MB together) that answer in seconds on the
 * LAN and take half a minute over the tunnel. On the LAN the combo requests pass through
 * (network + WebView cache, so a rebuilt plugin bundle still reaches DevTools reloads) and a
 * copy is stored in the app's files dir afterwards; on the two public bases the same combo
 * request is answered from that copy, zero network. A request carrying cache-bypass headers
 * (DevTools hard reload) passes through and drops the local copy, so the next LAN visit
 * stores fresh content.
 */
public final class GaeaAssets {
  static final String[] FONT_KEYS = { "kai", "song" };
  private static final String FONT_PREFIX = "/__gaea_fonts/";
  private static final String COMBO_MARK = "/plugins/??";
  private static final String IMMUTABLE = "public, max-age=31536000, immutable";
  /** A ledger ref longer than this is not one of our combo urls; skip it. */
  static final int MAX_REF_LENGTH = 4096;

  private final File dir;
  private final Map<String, Row> rows = new HashMap<String, Row>();
  private static final ExecutorService IO = Executors.newSingleThreadExecutor();

  private static class Row {
    final String key;
    final File path;
    final long size;

    Row(String key, File path, long size) {
      this.key = key;
      this.path = path;
      this.size = size;
    }
  }

  static GaeaAssets open(Context context) {
    GaeaAssets assets = new GaeaAssets(new File(context.getFilesDir(), "gaea-assets"));
    assets.loadIndex();
    return assets;
  }

  private GaeaAssets(File dir) {
    this.dir = dir;
  }

  private void loadIndex() {
    File index = new File(dir, "index.json");
    try {
      String text = readUtf8(index);
      org.json.JSONArray list = new org.json.JSONArray(text);
      for (int i = 0; i < list.length(); i++) {
        org.json.JSONObject row = list.getJSONObject(i);
        String key = row.optString("key", "");
        String path = row.optString("path", "");
        long size = row.optLong("size", -1);
        if (!key.isEmpty() && size > 0) {
          rows.put(key, new Row(key, new File(path), size));
        }
      }
    } catch (Exception e) {
      Log.w("GaeaShell", "assets: index unreadable, starting empty");
      rows.clear();
    }
  }

  // ------------------------------------------------------------------ fonts

  /** A response for a font request, or null to let the request go to the network. */
  static WebResourceResponse font(Context context, String path) {
    if (path == null || !path.startsWith(FONT_PREFIX)) return null;
    String file = path.substring(FONT_PREFIX.length());
    boolean known = false;
    for (String key : FONT_KEYS) {
      if (file.equals(key + ".woff2")) {
        known = true;
        break;
      }
    }
    if (!known) return null;
    InputStream in = null;
    try {
      in = context.getAssets().open(file);
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[64 * 1024];
      int count;
      while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
      WebResourceResponse response =
          new WebResourceResponse("font/woff2", null, new ByteArrayInputStream(out.toByteArray()));
      Map<String, String> headers = new HashMap<String, String>();
      headers.put("Cache-Control", IMMUTABLE);
      response.setResponseHeaders(headers);
      return response;
    } catch (Exception e) {
      return null;
    } finally {
      if (in != null) {
        try {
          in.close();
        } catch (Exception ignored) {
          // nothing to do
        }
      }
    }
  }

  // ------------------------------------------------------------------ the interface bundle

  /**
   * The shape of a combo request: /plugins/??a/client.js,b/client.js&amp;rev=... (source maps do
   * not count). Both the full url and the path+query form must match — the latter is exactly
   * what starts with /plugins/??.
   */
  static boolean isCombo(String url) {
    return url != null && url.indexOf(COMBO_MARK) >= 0 && url.indexOf(".map") < 0;
  }

  /** Strip protocol and host: the LAN and the two public bases share one key per bundle. */
  static String refOf(String url) {
    int at = url.indexOf(COMBO_MARK);
    return at > 0 ? url.substring(at) : "";
  }

  /** Short name for the log: only the rev part. */
  static String label(String ref) {
    int at = ref.lastIndexOf("rev=");
    return at > 0 ? ref.substring(at) : ref.substring(0, Math.min(ref.length(), 24));
  }

  /**
   * The key does not need cryptographic strength: the same bundle url must map to the same key
   * and different bundles must not collide. FNV-1a (32 bit) forwards and backwards, concatenated
   * as 16 hex digits — no crypto framework involved (the same scheme as the HarmonyOS shell).
   */
  static String keyOf(String ref) {
    long forward = 0x811c9dc5L;
    long backward = 0x811c9dc5L;
    for (int i = 0; i < ref.length(); i++) {
      forward = (forward ^ ref.charAt(i)) * 0x01000193L & 0xffffffffL;
      backward = (backward ^ ref.charAt(ref.length() - 1 - i)) * 0x01000193L & 0xffffffffL;
    }
    return String.format("%08x%08x", forward, backward);
  }

  /** True when the request explicitly asks past the caches (DevTools hard reload). */
  static boolean asksPastCache(Map<String, String> headers) {
    if (headers == null) return false;
    for (Map.Entry<String, String> header : headers.entrySet()) {
      String name = header.getKey() == null ? "" : header.getKey().toLowerCase();
      String value = header.getValue() == null ? "" : header.getValue().toLowerCase();
      if (name.equals("cache-control") && (value.contains("no-cache") || value.contains("max-age=0"))) return true;
      if (name.equals("pragma") && value.contains("no-cache")) return true;
    }
    return false;
  }

  /** The stored copy for a combo request, streamed off disk; null when none is stored. */
  synchronized WebResourceResponse response(String ref) {
    Row row = rows.get(keyOf(ref));
    if (row == null) return null;
    try {
      FileInputStream in = new FileInputStream(row.path);
      WebResourceResponse response = new WebResourceResponse("application/javascript", "utf-8", in);
      Map<String, String> headers = new HashMap<String, String>();
      headers.put("Cache-Control", IMMUTABLE);
      response.setResponseHeaders(headers);
      Log.i("GaeaShell", "assets: served locally " + label(ref) + " (" + row.size + " bytes)");
      return response;
    } catch (Exception e) {
      Log.w("GaeaShell", "assets: local copy unreadable for " + label(ref));
      return null;
    }
  }

  /** Drop one stored copy (a bypass request on a public base asked past it). */
  synchronized void forget(String ref) {
    Row row = rows.remove(keyOf(ref));
    if (row == null) return;
    //noinspection ResultOfMethodCallIgnored
    row.path.delete();
    persist();
    Log.i("GaeaShell", "assets: " + label(ref) + " asked past the cache, local copy dropped");
  }

  /** Drop every stored copy; returns how many went away (the toolbox's assets:clear). */
  synchronized int clear() {
    int count = rows.size();
    for (Row row : rows.values()) {
      //noinspection ResultOfMethodCallIgnored
      row.path.delete();
    }
    rows.clear();
    persist();
    return count;
  }

  synchronized String describe() {
    StringBuilder text = new StringBuilder(rows.size() + " stored");
    for (Row row : rows.values()) {
      text.append(' ').append(row.key.substring(0, 8)).append(':').append(row.size);
    }
    return text.toString();
  }

  /** One entry of the page's ledger: u = path+query (no protocol or host), s = decoded bytes. */
  static class Ref {
    final String u;
    final long s;

    Ref(String u, long s) {
      this.u = u;
      this.s = s;
    }
  }

  /**
   * Store copies of the page's combo bundles while on the LAN. The page reports decoded byte
   * sizes; a stored copy of the same size counts as the same file and is not downloaded again.
   * One failed download does not stop the others. Old copies outside the current list go away.
   * Runs on a background thread; returns the number of newly stored files (for the log).
   */
  synchronized int sync(List<Ref> refs, String baseUrl, String userAgent) {
    int saved = 0;
    Set<String> keep = new HashSet<String>();
    try {
      if (!dir.isDirectory()) {
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
      }
      for (Ref ref : refs) {
        String key = keyOf(ref.u);
        if (key.isEmpty() || ref.u.length() >= MAX_REF_LENGTH) continue;
        keep.add(key);
        Row have = rows.get(key);
        if (have != null && have.size == ref.s) continue;
        try {
          String url = baseUrl + ref.u;
          byte[] body = download(url, userAgent);
          if (body == null) continue;
          File path = new File(dir, key + ".bin");
          File part = new File(dir, key + ".bin.part");
          FileOutputStream out = new FileOutputStream(part);
          try {
            out.write(body);
          } finally {
            out.close();
          }
          //noinspection ResultOfMethodCallIgnored
          path.delete();
          if (!part.renameTo(path)) {
            Log.w("GaeaShell", "assets: rename failed for " + label(ref.u));
            continue;
          }
          rows.put(key, new Row(key, path, body.length));
          saved++;
          Log.i("GaeaShell", "assets: stored " + label(ref.u) + " (" + body.length + " bytes)");
        } catch (Exception e) {
          Log.w("GaeaShell", "assets: sync failed for " + label(ref.u) + ": " + e.getClass().getSimpleName());
        }
      }
      for (Row row : new ArrayList<Row>(rows.values())) {
        if (!keep.contains(row.key)) {
          rows.remove(row.key);
          //noinspection ResultOfMethodCallIgnored
          row.path.delete();
        }
      }
      persist();
    } catch (Exception e) {
      Log.w("GaeaShell", "assets: sync failed: " + e.getClass().getSimpleName());
    }
    return saved;
  }

  /**
   * Runs a whole sync round for the LAN base: asks the page for its combo bundles, downloads
   * what is missing or resized. Fire and forget; every step logs under the GaeaShell tag.
   */
  static void syncLater(final WebViewBridge bridge, final String baseUrl) {
    IO.execute(new Runnable() {
      @Override public void run() {
        try {
          String raw = bridge.pageCombos(baseUrl);
          if (raw == null || raw.isEmpty()) {
            Log.w("GaeaShell", "assets: the page ledger reports no combo scripts");
            return;
          }
          List<Ref> refs = new ArrayList<Ref>();
          org.json.JSONArray list = new org.json.JSONArray(raw);
          for (int i = 0; i < list.length(); i++) {
            org.json.JSONObject item = list.getJSONObject(i);
            String u = item.optString("u", "");
            long s = item.optLong("s", -1);
            if (isCombo(u) && u.length() < MAX_REF_LENGTH && s > 0) {
              refs.add(new Ref(u, s));
            }
          }
          if (refs.isEmpty()) {
            Log.w("GaeaShell", "assets: the page ledger reports no combo scripts");
            return;
          }
          int saved = bridge.assets().sync(refs, baseUrl, bridge.userAgent());
          Log.i("GaeaShell", "assets: sync done, " + saved + " new (" + bridge.assets().describe() + ")");
        } catch (Exception e) {
          Log.w("GaeaShell", "assets: sync skipped: " + e.getClass().getSimpleName(), e);
        }
      }
    });
  }

  private synchronized void persist() {
    try {
      //noinspection ResultOfMethodCallIgnored
      dir.mkdirs();
      StringBuilder json = new StringBuilder("[");
      boolean first = true;
      for (Row row : rows.values()) {
        if (!first) json.append(',');
        first = false;
        json.append("{\"key\":\"").append(row.key).append("\",\"path\":\"")
            .append(row.path.getAbsolutePath().replace("\\", "\\\\")).append("\",\"size\":")
            .append(row.size).append('}');
      }
      json.append(']');
      File index = new File(dir, "index.json");
      File part = new File(dir, "index.json.part");
      FileOutputStream out = new FileOutputStream(part);
      try {
        out.write(json.toString().getBytes("utf-8"));
      } finally {
        out.close();
      }
      //noinspection ResultOfMethodCallIgnored
      index.delete();
      //noinspection ResultOfMethodCallIgnored
      part.renameTo(index);
    } catch (Exception e) {
      Log.w("GaeaShell", "assets: index write failed");
    }
  }

  /** One combo file over HTTP, identity encoding (the ledger reports decoded sizes). */
  static byte[] download(String url, String userAgent) throws Exception {
    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
    try {
      connection.setRequestMethod("GET");
      connection.setConnectTimeout(8000);
      connection.setReadTimeout(240000);
      connection.setRequestProperty("Accept-Encoding", "identity");
      if (userAgent != null && !userAgent.isEmpty()) connection.setRequestProperty("User-Agent", userAgent);
      String cookies = CookieManager.getInstance().getCookie(url);
      if (cookies != null && !cookies.isEmpty()) connection.setRequestProperty("Cookie", cookies);
      int code = connection.getResponseCode();
      if (code != 200) {
        Log.w("GaeaShell", "assets: download http " + code + " (" + label(url) + ")");
        return null;
      }
      InputStream in = connection.getInputStream();
      try {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[64 * 1024];
        int count;
        while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
        return out.toByteArray();
      } finally {
        in.close();
      }
    } finally {
      connection.disconnect();
    }
  }

  private static String readUtf8(File file) throws Exception {
    FileInputStream in = new FileInputStream(file);
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[8 * 1024];
      int count;
      while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
      return new String(out.toByteArray(), "utf-8");
    } finally {
      in.close();
    }
  }

  /** What the sync path needs from MainActivity, kept narrow for tests. */
  interface WebViewBridge {
    /** Asks the page for its combo bundles; returns the raw JSON array string (or null). */
    String pageCombos(String baseUrl);

    /** The asset store this shell keeps. */
    GaeaAssets assets();

    /** The WebView's user agent, forwarded on downloads so the host's UA gates stay consistent. */
    String userAgent();
  }
}
