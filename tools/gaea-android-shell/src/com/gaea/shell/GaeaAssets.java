package com.gaea.shell;

import android.content.Context;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * The reading fonts the page fetches from ${origin}/__gaea_fonts/&lt;key&gt;.woff2 are answered
 * from the package, the same way the HarmonyOS shell does. The key list mirrors
 * GaeaAssets.FONT_KEYS on that side; the files are copied in at build time.
 */
public final class GaeaAssets {
  static final String[] FONT_KEYS = { "kai", "song" };
  private static final String PREFIX = "/__gaea_fonts/";

  private GaeaAssets() {}

  /** A response for a font request, or null to let the request go to the network. */
  static WebResourceResponse font(Context context, String path) {
    if (path == null || !path.startsWith(PREFIX)) return null;
    String file = path.substring(PREFIX.length());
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
      // Flat under assets/ on purpose: aapt2 on Windows gives nested asset folders backslash names.
      in = context.getAssets().open(file);
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[64 * 1024];
      int count;
      while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
      WebResourceResponse response =
          new WebResourceResponse("font/woff2", null, new ByteArrayInputStream(out.toByteArray()));
      Map<String, String> headers = new HashMap<String, String>();
      headers.put("Cache-Control", "max-age=31536000, immutable");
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
}
