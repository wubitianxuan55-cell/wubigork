package com.gaea.shell;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Log;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Where the shell can reach Gaea, and which base to load now. The Android twin of the
 * HarmonyOS shell's GaeaNet.ets: the same three bases in the same priority order.
 */
public final class GaeaNet {
  /** The host's LAN entry (portproxy on the dev machine; changes when the machine's address does). */
  public static final String LAN = "http://192.168.100.24:3094";
  /** Public IPv6 direct entry (Caddy on the dev machine terminates HTTPS; upstream blocks 80/443). */
  public static final String DIRECT = "https://wudesk.dns.army:8443";
  /** The natapp tunnel: the fallback that works from any network. */
  public static final String TUNNEL = "https://wubitianxuan.nat100.top";
  public static final String[] BASES = { LAN, DIRECT, TUNNEL };

  private static final String PROBE_PATH = "/gaea-desktop/icon-256.png";
  private static final int TIMEOUT_MS = 2500;
  /** After a lower-priority base answered: the grace each higher-priority one gets to answer (LAN, direct). */
  private static final long[] GRACE_MS = { 500, 400 };

  public interface Callback {
    void onPicked(String base);
  }

  /**
   * Whether the current default network could reach a LAN address at all: some transport other
   * than cellular (Wi-Fi, ethernet) must be present. Cellular only -> the LAN probe cannot
   * answer and only held the start back (the HarmonyOS shell measured 3.4 s -> 0.23 s cold
   * starts for this). Unreadable carrier types -> probe both anyway; slower beats wrong.
   */
  public static boolean hasLanBearer(Context context) {
    if (context == null) return true;
    try {
      ConnectivityManager manager = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
      NetworkCapabilities caps = manager == null || manager.getActiveNetwork() == null
          ? null : manager.getNetworkCapabilities(manager.getActiveNetwork());
      if (caps == null || !caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return true;
      return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
          || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
    } catch (Exception e) {
      return true;
    }
  }

  private GaeaNet() {}

  /** True when the url belongs to one of the three bases. */
  public static boolean isKnownBase(Uri url) {
    if (url == null) return false;
    for (String base : BASES) {
      Uri known = Uri.parse(base);
      if (text(url.getScheme()).equals(text(known.getScheme()))
          && text(url.getAuthority()).equals(text(known.getAuthority()))) {
        return true;
      }
    }
    return false;
  }

  /**
   * True when the script that emitted a console message sits on one of the three bases. The
   * bridge messages drive notifications and the background service, so a cross-origin iframe
   * (or an off-site page navigated into the WebView) must not be able to send them; the console
   * callback only offers the message's sourceId -- the emitting script's URL -- and that is
   * exactly this distinction. Empty / about:blank = an injected script or a DevTools-sent
   * console call, which carry no source file: let them through. A userinfo trick
   * ("https://base@evil.com/x.js") parses to a foreign authority and is refused, like any
   * other off-base source. (Mirrors the HarmonyOS shell's Index.trustedConsoleSource.)
   */
  public static boolean isKnownSource(String sourceUrl) {
    if (sourceUrl == null || sourceUrl.isEmpty() || "about:blank".equals(sourceUrl)) return true;
    return isKnownBase(Uri.parse(sourceUrl));
  }

  public static String label(String base) {
    if (LAN.equals(base)) return "局域网";
    if (DIRECT.equals(base)) return "直连";
    if (TUNNEL.equals(base)) return "隧道";
    return base;
  }

  /**
   * Probes every base at once and hands back the first reachable one in priority order — the same
   * race as the HarmonyOS shell's GaeaNet.ets: a lower-priority base that answers first only wins
   * after every higher-priority one has answered or used up its grace, so the LAN entry (which
   * answers in tens of milliseconds at home) starts the page at once instead of after the slower
   * probes' timeouts. Any HTTP answer (401 included) means the host is there; only a connection
   * failure means it is not. Nothing reachable -> the direct entry, so the page shows the shell's
   * own error state. On a cellular-only network the LAN probe cannot answer and is skipped
   * outright. The callback runs on the probing thread.
   */
  public static void pick(final Context context, final Callback callback) {
    final boolean probeLan = hasLanBearer(context);
    if (!probeLan) {
      Log.i("GaeaShell", "cellular only: skipping the lan probe");
    }
    final Object lock = new Object();
    final int[] state = { -1, -1, -1 };   // per base: -1 not answered yet, 0 unreachable, 1 reachable
    final boolean[] settled = { false };
    final ScheduledExecutorService grace = Executors.newSingleThreadScheduledExecutor();
    if (!probeLan) state[0] = 0;
    for (int i = 0; i < BASES.length; i++) {
      if (!probeLan && i == 0) continue;
      final int index = i;
      new Thread(new Runnable() {
        @Override public void run() {
          answer(lock, state, settled, grace, callback, index, probe(BASES[index]));
        }
      }, "gaea-probe-" + i).start();
    }
    // The last resort: a probe that neither answers nor times out must not hold the start back.
    grace.schedule(new Runnable() {
      @Override public void run() {
        synchronized (lock) {
          for (int i = 0; i < state.length; i++) {
            if (state[i] == -1) state[i] = 0;
          }
          deliver(lock, state, settled, grace, callback);
        }
      }
    }, TIMEOUT_MS * 2L + GRACE_MS[0] + 800L, TimeUnit.MILLISECONDS);
  }

  private static void answer(Object lock, int[] state, boolean[] settled, ScheduledExecutorService grace,
                             Callback callback, int index, boolean ok) {
    synchronized (lock) {
      if (settled[0] || state[index] != -1) return;
      state[index] = ok ? 1 : 0;
      if (ok) {
        // A lower-priority base answered: each higher-priority one gets its grace, then counts as unreachable.
        for (int higher = 0; higher < index; higher++) {
          if (state[higher] != -1) continue;
          final int waiting = higher;
          grace.schedule(new Runnable() {
            @Override public void run() {
              synchronized (lock) {
                if (!settled[0] && state[waiting] == -1) state[waiting] = 0;
                deliver(lock, state, settled, grace, callback);
              }
            }
          }, GRACE_MS[higher], TimeUnit.MILLISECONDS);
        }
      }
      deliver(lock, state, settled, grace, callback);
    }
  }

  /** From the top: the first reachable base wins, once nothing above it is still unanswered. */
  private static void deliver(Object lock, int[] state, boolean[] settled, ScheduledExecutorService grace,
                              Callback callback) {
    int winner = 1;   // nothing reachable: the direct entry
    for (int i = 0; i < state.length; i++) {
      if (state[i] == -1) return;
      if (state[i] == 1) {
        winner = i;
        break;
      }
    }
    if (settled[0]) return;
    settled[0] = true;
    // shutdownNow interrupts its own thread when the decision came from a grace timer
    grace.shutdownNow();
    Thread.interrupted();
    callback.onPicked(BASES[winner]);
  }

  /** Position in the priority order (0 = the LAN, the best); -1 for a base the shell does not know. */
  public static int priority(String base) {
    for (int i = 0; i < BASES.length; i++) {
      if (BASES[i].equals(base)) return i;
    }
    return -1;
  }

  /** The base still answers a probe, with the given time for it. */
  public static boolean alive(String base, int timeoutMs) {
    return probe(base, timeoutMs);
  }

  static boolean probe(String base) {
    return probe(base, TIMEOUT_MS);
  }

  static boolean probe(String base, int timeoutMs) {
    HttpURLConnection connection = null;
    long start = SystemClock.elapsedRealtime();
    String outcome = "no answer";
    try {
      connection = (HttpURLConnection) new URL(base + PROBE_PATH).openConnection();
      connection.setRequestMethod("HEAD");
      connection.setConnectTimeout(timeoutMs);
      connection.setReadTimeout(timeoutMs);
      connection.setInstanceFollowRedirects(false);
      int code = connection.getResponseCode();
      outcome = "HTTP " + code;
      return code > 0;
    } catch (Exception e) {
      // The reason a base lost is the first thing to look for when the phone lands on a slow one.
      outcome = e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage());
      return false;
    } finally {
      if (connection != null) connection.disconnect();
      Log.i("GaeaShell", "probe " + label(base) + " -> " + outcome + " (" + (SystemClock.elapsedRealtime() - start) + " ms)");
    }
  }

  private static String text(String value) {
    return value == null ? "" : value;
  }
}
