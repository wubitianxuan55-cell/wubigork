package com.gaea.shell;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.VideoView;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Gaea on Android: one WebView loading the host; everything the user sees is Gaea's own web
 * interface in its mobile mode. The shell picks the base to load, grants the page the device
 * permissions it asks for, answers the bundled-font route, keeps a local copy of the big
 * interface bundles, plays the bundled boot film at a cold start, follows the page theme
 * colour with the system bars, relays the away-from-desk reminders (foreground service +
 * local notifications) and updates itself from the host. No JavaScript bridge into the page:
 * the page talks to the shell over console messages (the same prefixes the HarmonyOS shell
 * listens to), the shell talks back only through window.__gaeaShell, which the page itself
 * installs when it recognises the shell in the user agent.
 */
public class MainActivity extends Activity implements GaeaAssets.WebViewBridge {
  private static final int PICK_FILE = 1001;
  private static final int ASK_PERMISSIONS = 1002;
  private static final int INK = 0xFF05050A;
  /** Boot-film background, the same near-black as the HarmonyOS shell's film frame. */
  private static final String BOOT_BG_HEX = "#05050A";
  /** Time the current base gets to prove it is alive before the shell moves down to another one. */
  private static final int CONFIRM_MS = 5000;
  /** Boot-film states: Playing -> (Holding = film ended, page not ready) -> Gone (revealed). */
  private static final int FILM_PLAYING = 0;
  private static final int FILM_HOLDING = 1;
  private static final int FILM_GONE = 2;
  private static final long FILM_FADE_MS = 600;
  private static final long ASSET_SYNC_DELAY_MS = 2500;
  /**
   * The page's combo-bundle ledger: the /plugins/?? files with their decoded byte sizes.
   * The same expression the HarmonyOS shell runs; it returns a JSON string.
   */
  private static final String ASSET_LIST_SCRIPT =
      "JSON.stringify(performance.getEntriesByType('resource').filter(function(r){"
          + "return r.name.indexOf('/plugins/??')>0&&r.name.indexOf('.map')<0}).map(function(r){"
          + "var i=r.name.indexOf('/plugins/??');return {u:r.name.slice(i),s:r.decodedBodySize}}))";
  /**
   * The page reports its <meta name=theme-color> (the upstream frontend maintains it across
   * dark mode and the reading room) as #rrggbb|d or |l over the console — the same reporting
   * script the HarmonyOS shell injects at document start. Without a document-start hook on
   * classic WebView it is armed once at onPageStarted; its immediate probe catches a colour
   * already set, the MutationObserver catches everything after. Armed once per document.
   */
  private static final String THEME_REPORT_SCRIPT =
      "(function(){var last='';var cv=document.createElement('canvas');cv.width=1;cv.height=1;"
          + "var cx=cv.getContext('2d');function h(n){return('0'+n.toString(16)).slice(-2)}"
          + "function probe(){try{var m=document.querySelector('meta[name=theme-color]');"
          + "if(!m||!m.content||!cx)return;cx.clearRect(0,0,1,1);cx.fillStyle='#000';"
          + "cx.fillStyle=m.content;cx.fillRect(0,0,1,1);var p=cx.getImageData(0,0,1,1).data;"
          + "if(p[3]<250)return;var lum=(0.2126*p[0]+0.7152*p[1]+0.0722*p[2])/255;"
          + "var out='#'+h(p[0])+h(p[1])+h(p[2])+(lum<0.5?'|d':'|l');"
          + "if(out!==last){last=out;console.info('GaeaShell:theme:'+out)}}catch(e){}}"
          + "function arm(){var o=new MutationObserver(probe);"
          + "o.observe(document.head,{childList:true,subtree:true,attributes:true,"
          + "attributeFilter:['content']});probe()}"
          + "if(document.head){arm()}else{document.addEventListener('DOMContentLoaded',arm)}})()";
  private static final String THEME_INJECT_SCRIPT =
      "(function(){if(window.__gaeaThemeArm)return;window.__gaeaThemeArm=1;"
          + THEME_REPORT_SCRIPT + "})()";
  /** What the page env line should show when a layout looks wrong on a device. */
  private static final String DIAG_SCRIPT =
      "JSON.stringify({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,"
          + "coarse:matchMedia('(pointer:coarse)').matches})";

  private FrameLayout root;
  private WebView web;
  private TextView notice;
  private LinearLayout banner;
  private TextView bannerText;
  private TextView bannerLater;
  private GaeaUpdate.Info pendingUpdate;
  /** The version whose card was put away in this run ("稍后", or the installer was opened); -1 = none. */
  private long dismissedUpdate = -1;
  /** When the host was last asked for a newer shell (elapsedRealtime); -1 = never. */
  private long lastUpdateCheck = -1;
  private static final long RECHECK_MS = 30L * 60 * 1000;
  /** The page has loaded at least once on some base: only then does a resume re-check make sense. */
  private boolean pageShown;
  /** Sent to the system's "install unknown apps" page; the download continues by itself once that is granted. */
  private boolean waitingForPermission;
  private boolean updating;
  private View customView;
  private WebChromeClient.CustomViewCallback customCallback;
  private ValueCallback<Uri[]> fileCallback;
  private PermissionRequest pendingPermissionRequest;
  private ConnectivityManager.NetworkCallback networkCallback;
  /** Counts probe rounds started by network changes; see reprobe. */
  private int probeRound;
  private volatile String base = GaeaNet.DIRECT;
  private boolean mainFrameFailed;
  private boolean networkWatched;

  // -- boot film ------------------------------------------------------------------
  private FrameLayout filmOverlay;
  private CoverVideoView filmVideo;
  private View filmHolding;
  private int filmStage = FILM_GONE;
  private boolean filmEnded;
  private boolean revealingFilm;

  // -- page theme following --------------------------------------------------------
  /** Theme reported while the film still covers the screen; painted at the reveal. */
  private int[] pendingTheme;

  // -- local copy of the interface bundle ------------------------------------------
  private GaeaAssets assets;
  /** One post-app-load sync attempt per LAN episode (the flag resets when the base changes). */
  private boolean assetsSyncedForApp;
  /**
   * The WebView's user agent with the shell marker, captured in configure(): background threads
   * (the asset sync, downloads) forward it without touching the WebView — every WebView method
   * throws off the UI thread (found while building 1.5.2).
   */
  private String shellUserAgent;

  // -- open a session from a notification tap --------------------------------------
  private String pendingOpenSession;

  private final Runnable hideNotice = new Runnable() {
    @Override public void run() {
      notice.setVisibility(View.GONE);
    }
  };

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    GaeaNotify.init(this);
    assets = GaeaAssets.open(this);
    paintBars(Color.parseColor(BOOT_BG_HEX), false);
    root = new FrameLayout(this);
    web = new WebView(this);
    web.setBackgroundColor(INK);
    root.addView(web, matchParent());
    notice = new TextView(this);
    notice.setTextColor(0xFFC9C4D4);
    notice.setTextSize(16);
    notice.setGravity(Gravity.CENTER);
    notice.setPadding(48, 48, 48, 48);
    notice.setBackgroundColor(INK);
    notice.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View view) {
        connect();
      }
    });
    root.addView(notice, matchParent());
    // The update card slides over the page at the top, under the connecting card (index 1 = above the page).
    banner = new LinearLayout(this);
    banner.setOrientation(LinearLayout.HORIZONTAL);
    banner.setGravity(Gravity.CENTER_VERTICAL);
    banner.setBackgroundColor(0xE614141C);
    banner.setPadding(40, 20, 20, 20);
    banner.setElevation(8);
    bannerText = new TextView(this);
    bannerText.setTextColor(0xFFEDE9F4);
    bannerText.setTextSize(14);
    bannerText.setGravity(Gravity.CENTER_VERTICAL);
    bannerText.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View view) {
        onUpdateTapped();
      }
    });
    banner.addView(bannerText, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    bannerLater = new TextView(this);
    bannerLater.setText("稍后");
    bannerLater.setTextColor(0xFF9B93B5);
    bannerLater.setTextSize(14);
    bannerLater.setPadding(24, 8, 12, 8);
    bannerLater.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View view) {
        dismissUpdate();
      }
    });
    banner.addView(bannerLater, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    banner.setVisibility(View.GONE);
    root.addView(banner, 1, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));
    buildFilmOverlay();
    setContentView(root);
    configure();
    // A tap on a reminder while the process was dead lands in onCreate instead of onNewIntent.
    Intent start = getIntent();
    if (start != null) pendingOpenSession = start.getStringExtra(GaeaNotify.EXTRA_SESSION);
    connect();
  }

  @Override
  protected void onStart() {
    super.onStart();
    GaeaNotify.onForeground(this);
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (web != null) web.onResume();
    if (!pageShown) return;
    if (waitingForPermission && getPackageManager().canRequestPackageInstalls()) {
      // Back from the "install unknown apps" page with the switch on: go on where the update stopped.
      android.util.Log.i("GaeaShell", "install permission granted: continuing the update");
      waitingForPermission = false;
      onUpdateTapped();
    } else if (!updating && !waitingForPermission && banner.getVisibility() != View.VISIBLE && !keyboardUp()) {
      // Back after a while: ask again (throttled in checkForUpdate). Not while the person is typing.
      checkForUpdate();
    }
  }

  @Override
  protected void onPause() {
    // While the keep service holds (sessions running), the WebView keeps running through the
    // background: its timers and console are exactly what the reminders are made of.
    if (web != null && !GaeaNotify.isKeeping()) web.onPause();
    super.onPause();
  }

  @Override
  protected void onStop() {
    GaeaNotify.onBackground(this);
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    if (networkCallback != null) {
      ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
      if (manager != null) manager.unregisterNetworkCallback(networkCallback);
    }
    if (filmVideo != null) filmVideo.stopPlayback();
    if (web != null) {
      web.loadUrl("about:blank");
      web.destroy();
      web = null;
    }
    super.onDestroy();
  }

  @Override
  public void onBackPressed() {
    if (customView != null) {
      hideCustomView();
    } else if (web != null && web.canGoBack()) {
      web.goBack();
    } else {
      // At the history root: to the launcher with the process and the page kept, like the
      // HarmonyOS shell — closing here would drop pairing state for no reason.
      moveTaskToBack(true);
    }
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    if (intent == null) return;
    String sessionId = intent.getStringExtra(GaeaNotify.EXTRA_SESSION);
    if (sessionId != null && !sessionId.isEmpty()) {
      pendingOpenSession = sessionId;
      deliverOpenRequest();
    }
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (requestCode != PICK_FILE || fileCallback == null) return;
    fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
    fileCallback = null;
  }

  @Override
  public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(requestCode, permissions, results);
    if (requestCode == ASK_PERMISSIONS) answerWebPermission();
    // 1003 (POST_NOTIFICATIONS, asked by GaeaNotify) needs no follow-up: denied posts just fail.
  }

  // ------------------------------------------------------------------ connecting

  /** Probes the bases and loads whichever answers first by priority. */
  private void connect() {
    showNotice("正在连接 Gaea…", false);
    GaeaNet.pick(this, new GaeaNet.Callback() {
      @Override public void onPicked(final String picked) {
        runOnUiThread(new Runnable() {
          @Override public void run() {
            base = picked;
            mainFrameFailed = false;
            assetsSyncedForApp = false;
            android.util.Log.i("GaeaShell", "base -> " + base);
            web.loadUrl(base + "/");
          }
        });
      }
    });
  }

  /** Once the network changes, probe again and move to the base that is best now — but not downwards on one slow answer. */
  private void watchNetwork() {
    if (networkWatched) return;
    networkWatched = true;
    final ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
    if (manager == null) return;
    // Registration reports the network the app already runs on at once: that is not a change.
    final Network networkAtRegistration = manager.getActiveNetwork();
    networkCallback = new ConnectivityManager.NetworkCallback() {
      @Override public void onAvailable(Network network) {
        if (network != null && network.equals(networkAtRegistration)) return;
        reprobe(true);
      }

      @Override public void onLost(Network network) {
        // A network is gone: a base that lived on it is gone with it, nothing to confirm.
        reprobe(false);
      }
    };
    manager.registerDefaultNetworkCallback(networkCallback);
  }

  /**
   * Re-probes after a network change. Moving up (back on the home Wi-Fi) happens at once. Moving
   * down — leaving the LAN entry for the direct one or the tunnel — first asks the current base
   * once more, with more time: while the page loads, the LAN entry can answer slowly, and one
   * slow answer must not send the phone to another base (another origin, with its own pairing).
   */
  private void reprobe(final boolean confirmDownwards) {
    final String from = base;
    // Rounds can overlap (a network going and coming count as two events): only the last one may move the page.
    final int round = ++probeRound;
    GaeaNet.pick(this, new GaeaNet.Callback() {
      @Override public void onPicked(final String picked) {
        final boolean downwards = confirmDownwards && GaeaNet.priority(picked) > GaeaNet.priority(from) && GaeaNet.priority(from) >= 0;
        if (!picked.equals(from) && downwards && GaeaNet.alive(from, CONFIRM_MS)) {
          android.util.Log.i("GaeaShell", "network changed, but " + GaeaNet.label(from) + " still answers: staying");
          return;
        }
        runOnUiThread(new Runnable() {
          @Override public void run() {
            if (round != probeRound || !from.equals(base) || picked.equals(base)) return;
            base = picked;
            mainFrameFailed = false;
            assetsSyncedForApp = false;
            android.util.Log.i("GaeaShell", "base -> " + base + " (network changed)");
            web.loadUrl(base + "/");
          }
        });
      }
    });
  }

  // ------------------------------------------------------------------ the web view

  @SuppressLint("SetJavaScriptEnabled")
  private void configure() {
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setUseWideViewPort(true);
    settings.setLoadWithOverviewMode(true);
    settings.setSupportZoom(false);
    settings.setBuiltInZoomControls(false);
    settings.setDisplayZoomControls(false);
    // The LAN base is plain http on purpose; the two public bases are https all the way.
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    // The page keys its shell-only behaviour (bundled reading fonts, the reminder bridge) on this marker.
    settings.setUserAgentString(settings.getUserAgentString() + " GaeaShell/1.0 GaeaAndroid/1.0");
    shellUserAgent = settings.getUserAgentString();
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
    // DevTools only for a debuggable package (scripts\build-android-shell.ps1 -Debug); handed-out packages keep it off.
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);

    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        String scheme = url.getScheme() == null ? "" : url.getScheme();
        if (GaeaNet.isKnownBase(url) || !("http".equals(scheme) || "https".equals(scheme))) return false;
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (Exception ignored) {
          // no browser for this link: leave it
        }
        return true;
      }

      @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!GaeaNet.isKnownBase(url)) return null;
        if (request.isForMainFrame()) return null;
        if (!"GET".equals(request.getMethod())) return null;
        WebResourceResponse font = GaeaAssets.font(MainActivity.this, url.getPath());
        if (font != null) return font;
        return interceptCombo(view, request, url);
      }

      @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
        // Arm the theme reporter as early as a classic WebView allows.
        view.evaluateJavascript(THEME_INJECT_SCRIPT, null);
      }

      @Override public void onPageFinished(WebView view, String url) {
        if (mainFrameFailed) return;
        settlePage();
        view.evaluateJavascript(DIAG_SCRIPT, new ValueCallback<String>() {
          @Override public void onReceiveValue(String value) {
            android.util.Log.i("GaeaShell", "page env " + value);
          }
        });
      }

      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (!request.isForMainFrame()) return;
        mainFrameFailed = true;
        showNotice("连不上 Gaea（" + GaeaNet.label(base) + "）\n检查网络后点这里重试", false);
      }
    });

    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView view, int progress) {
        // The page has started painting: get the "connecting" card out of its way.
        if (progress >= 30 && !mainFrameFailed) notice.setVisibility(View.GONE);
      }

      @Override public boolean onConsoleMessage(ConsoleMessage message) {
        String text = message == null ? null : message.message();
        if (text != null) {
          if (text.startsWith("GaeaShell:b:")) {
            // The bridge drives notifications and the background service: only trust messages
            // whose source script sits on one of our bases (GaeaNet.isKnownSource). The message
            // is swallowed either way -- a foreign one just never reaches the bridge.
            if (GaeaNet.isKnownSource(message.sourceId())) {
              onBridgeMessage(text.substring("GaeaShell:b:".length()));
            } else {
              android.util.Log.w("GaeaShell", "bridge message from a foreign source dropped: " + message.sourceId());
            }
            return true;
          }
          if (text.startsWith("GaeaShell:theme:")) {
            onPageTheme(text.substring("GaeaShell:theme:".length()));
            return true;
          }
          if (text.startsWith("GaeaShell:assets:")) {
            onAssetsCommand(text.substring("GaeaShell:assets:".length()));
            return true;
          }
        }
        return super.onConsoleMessage(message);
      }

      @Override public void onPermissionRequest(PermissionRequest request) {
        askWebPermission(request);
      }

      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                 FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        Intent intent = params.createIntent();
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        try {
          startActivityForResult(Intent.createChooser(intent, "选择文件"), PICK_FILE);
        } catch (Exception e) {
          fileCallback = null;
          callback.onReceiveValue(null);
        }
        return true;
      }

      @Override public void onShowCustomView(View view, CustomViewCallback callback) {
        if (customView != null) {
          callback.onCustomViewHidden();
          return;
        }
        customView = view;
        customCallback = callback;
        root.addView(view, matchParent());
        web.setVisibility(View.GONE);
        notice.setVisibility(View.GONE);
      }

      @Override public void onHideCustomView() {
        hideCustomView();
      }
    });

    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String userAgent, String disposition,
                                            String mimeType, long contentLength) {
        GaeaDownload.handle(MainActivity.this, url, userAgent, disposition, mimeType);
      }
    });
  }

  /**
   * The interface-bundle half of the interceptor: on the two public bases a stored copy answers
   * a combo request with zero network; on the LAN (and for anything not stored) null passes the
   * request through. A bypass request (DevTools hard reload) drops the stored copy first.
   */
  private WebResourceResponse interceptCombo(WebView view, WebResourceRequest request, Uri url) {
    String full = url.toString();
    if (!GaeaAssets.isCombo(full) || GaeaNet.LAN.equals(base)) return null;
    String ref = GaeaAssets.refOf(full);
    if (ref.isEmpty()) return null;
    if (GaeaAssets.asksPastCache(request.getRequestHeaders())) {
      assets.forget(ref);
      return null;
    }
    return assets.response(ref);
  }

  /** The page → shell reminder bridge (see GaeaNotify) and its console prefix. */
  private void onBridgeMessage(String body) {
    try {
      JSONObject message = new JSONObject(body);
      String t = message.optString("t");
      if ("busy".equals(t)) {
        GaeaNotify.setBusy(this, message.optInt("n", 0));
        // A busy report means the app UI is alive in this document — its combo bundles are in
        // the resource ledger now. The settle-time sync can't see them when the pairing page
        // turned into the app without a reload, so try once more here (LAN only).
        if (message.optInt("n", 0) > 0 && !assetsSyncedForApp) {
          assetsSyncedForApp = true;
          scheduleAssetSync();
        }
        return;
      }
      if ("done".equals(t) || "ask".equals(t)) {
        String id = message.optString("id");
        if (!id.isEmpty()) {
          GaeaNotify.event(this, t, id, message.optString("title"), message.optLong("ms", -1));
        }
      }
    } catch (Exception ignored) {
      // A malformed line only costs one reminder.
    }
  }

  /** theme-color report: #rrggbb|d or #rrggbb|l — the system bars follow the page. */
  private void onPageTheme(String body) {
    if (body.length() != 9 || body.charAt(0) != '#' || body.charAt(7) != '|') return;
    try {
      int color = Color.parseColor(body.substring(0, 7));
      boolean dark = body.charAt(8) == 'd';
      android.util.Log.i("GaeaShell", "page theme-color -> " + (dark ? "dark " : "light ") + body.substring(0, 7));
      applyBars(color, dark);
    } catch (Exception ignored) {
      // A colour the parser does not know: keep the previous one.
    }
  }

  private void applyBars(int color, boolean dark) {
    if (filmStage != FILM_GONE) {
      // The film covers the screen; paint when the reveal comes (a light bar would show
      // against the dark frame, the HarmonyOS shell learned this the hard way).
      pendingTheme = new int[] { color, dark ? 1 : 0 };
      return;
    }
    paintBars(color, dark);
  }

  private void paintBars(int color, boolean dark) {
    try {
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
      getWindow().setStatusBarColor(color);
      getWindow().setNavigationBarColor(color);
      getWindow().setBackgroundDrawable(new ColorDrawable(color));
      View decor = getWindow().getDecorView();
      int flags = decor.getSystemUiVisibility();
      if (dark) {
        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
      } else {
        flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
      }
      decor.setSystemUiVisibility(flags);
      if (web != null) web.setBackgroundColor(color);
    } catch (Exception e) {
      // Bars that refuse to follow (a container may ignore it) cost nothing else.
      android.util.Log.w("GaeaShell", "system bars not painted: " + e.getClass().getSimpleName());
    }
  }

  /** GaeaShell:assets:list|clear, sent from the toolbox over CDP: inspect or drop the local copies. */
  private void onAssetsCommand(String command) {
    if ("clear".equals(command)) {
      final String before = assets.describe();
      // clear() is synchronized and quick; still keep the file deletes off the UI thread.
      new Thread(new Runnable() {
        @Override public void run() {
          int cleared = assets.clear();
          android.util.Log.i("GaeaShell", "assets: cleared " + cleared + " (" + before + ")");
        }
      }, "gaea-assets-clear").start();
    } else {
      android.util.Log.i("GaeaShell", "assets: " + assets.describe());
    }
  }

  /** Page settled successfully: notifications may ask, reminders may deliver, the bundle copies sync. */
  private void settlePage() {
    pageShown = true;
    showNotice("已连接 · " + GaeaNet.label(base) + "\n" + base, true);
    watchNetwork();
    GaeaNotify.requestOnce(this);
    deliverOpenRequest();
    maybeRevealFilm("page loaded");
    scheduleAssetSync();
    checkForUpdate();
  }

  /** A reminder tap asked the page to open a session; the page needs window.__gaeaShell first. */
  private void deliverOpenRequest() {
    final String sessionId = pendingOpenSession;
    if (sessionId == null || sessionId.isEmpty() || !pageShown) return;
    pendingOpenSession = null;
    final String script = "(function(){var id=" + JSONObject.quote(sessionId) + ";var n=0;"
        + "var iv=setInterval(function(){if(window.__gaeaShell){"
        + "try{window.__gaeaShell.emit({t:'open',sessionId:id})}catch(e){}clearInterval(iv)}"
        + "else if(++n>=10){clearInterval(iv)}}},200)})()";
    web.evaluateJavascript(script, new ValueCallback<String>() {
      @Override public void onReceiveValue(String value) {
        android.util.Log.i("GaeaShell", "open request handed to the page");
      }
    });
  }

  /** On the LAN the combo bundles are stored for the next public-base start (see GaeaAssets). */
  private void scheduleAssetSync() {
    if (!GaeaNet.LAN.equals(base)) return;
    final String expected = base;
    web.postDelayed(new Runnable() {
      @Override public void run() {
        if (!expected.equals(base) || mainFrameFailed) return;
        GaeaAssets.syncLater(MainActivity.this, expected);
      }
    }, ASSET_SYNC_DELAY_MS);
  }

  // ------------------------------------------------------------------ the boot film

  /** The bundled vertical film over the WebView at a cold start; tap = skip. */
  private void buildFilmOverlay() {
    if (!GaeaFilm.assetPresent(this)) {
      android.util.Log.i("GaeaShell", "boot film not in the package: opening in the open");
      return;
    }
    String rev = GaeaFilm.bundledRev(this);
    android.util.Log.i("GaeaShell", "boot film present, rev " + (rev == null ? "?" : rev));
    filmStage = FILM_PLAYING;
    filmOverlay = new FrameLayout(this);
    filmOverlay.setBackgroundColor(Color.parseColor(BOOT_BG_HEX));
    filmVideo = new CoverVideoView(this);
    // The film is 9:16; read the real pixel dimensions once so the cover math has them.
    try {
      android.media.MediaMetadataRetriever meta = new android.media.MediaMetadataRetriever();
      try {
        android.content.res.AssetFileDescriptor fd = getAssets().openFd("boot-film.mp4");
        try {
          meta.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
          filmVideo.videoWidth = Integer.parseInt(
              meta.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
          filmVideo.videoHeight = Integer.parseInt(
              meta.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
        } finally {
          fd.close();
        }
      } finally {
        meta.release();
      }
    } catch (Exception e) {
      // No dimensions: the assumption below still frames the film right (it is 9:16).
      filmVideo.videoWidth = 9;
      filmVideo.videoHeight = 16;
      android.util.Log.w("GaeaShell", "boot film dimensions unreadable, assuming 9:16");
    }
    filmVideo.setOnPreparedListener(new android.media.MediaPlayer.OnPreparedListener() {
      @Override public void onPrepared(android.media.MediaPlayer mp) {
        mp.setVolume(1f, 1f);
        filmVideo.start();
        filmVideo.animate().alpha(1f).setDuration(FILM_FADE_MS).setListener(null);
        android.util.Log.i("GaeaShell", "boot film start");
      }
    });
    filmVideo.setOnCompletionListener(new android.media.MediaPlayer.OnCompletionListener() {
      @Override public void onCompletion(android.media.MediaPlayer mp) {
        filmEnded = true;
        if (pageShown) {
          maybeRevealFilm("film ended");
        } else {
          // Film done, page still loading (a tunnel start takes half a minute): hold the last
          // frame with a small progress line.
          filmStage = FILM_HOLDING;
          if (filmHolding != null) filmHolding.setVisibility(View.VISIBLE);
        }
      }
    });
    filmVideo.setOnErrorListener(new android.media.MediaPlayer.OnErrorListener() {
      @Override public boolean onError(android.media.MediaPlayer mp, int what, int extra) {
        android.util.Log.w("GaeaShell", "boot film failed to play (" + what + "), revealing the page");
        filmEnded = true;   // a film that cannot play must not hold the page hostage
        maybeRevealFilm("film error");
        return true;
      }
    });
    filmOverlay.addView(filmVideo, new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
    LinearLayout holding = new LinearLayout(this);
    holding.setOrientation(LinearLayout.HORIZONTAL);
    holding.setGravity(Gravity.CENTER_VERTICAL);
    holding.setPadding(24, 16, 24, 16);
    ProgressBar spinner = new ProgressBar(this);
    spinner.setIndeterminate(true);
    LinearLayout.LayoutParams spinnerLayout =
        new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    spinnerLayout.rightMargin = 24;
    holding.addView(spinner, spinnerLayout);
    TextView holdingText = new TextView(this);
    holdingText.setText("正在连接 Gaea…");
    holdingText.setTextColor(0xFFCCCCCC);
    holdingText.setTextSize(13);
    holding.addView(holdingText, new LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    FrameLayout.LayoutParams holdingLayout = new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
    holdingLayout.bottomMargin = 160;
    holding.setVisibility(View.GONE);
    filmOverlay.addView(holding, holdingLayout);
    filmHolding = holding;
    filmOverlay.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View view) {
        filmEnded = true;
        maybeRevealFilm("tapped");
      }
    });
    // The layer covers the screen from the first frame (opaque near-black, no light flash);
    // the video itself fades in once it really plays.
    filmVideo.setAlpha(0f);
    root.addView(filmOverlay, matchParent());
    File film = filmFile();
    if (film != null) {
      filmVideo.setVideoPath(film.getAbsolutePath());
    } else {
      // Nothing playable: do not hold the page hostage behind a black layer.
      android.util.Log.w("GaeaShell", "boot film not playable, revealing the page");
      filmEnded = true;
      maybeRevealFilm("film missing");
    }
  }

  /**
   * The film plays from a real file: MediaPlayer's android_asset URI fails at prepare on this
   * API level (error what=1, seen on the emulator and in the Zhuoyitong container alike), so
   * the packaged film is copied to the cache dir once and played from there. The copy is kept
   * while its size matches the packaged file, so a new film re-copies itself.
   */
  private File filmFile() {
    File file = new File(getCacheDir(), "boot-film.mp4");
    InputStream in = null;
    FileOutputStream out = null;
    try {
      AssetFileDescriptor packaged = getAssets().openFd("boot-film.mp4");
      long expected = packaged.getLength();
      packaged.close();
      if (file.isFile() && expected > 0 && file.length() == expected) return file;
      File part = new File(getCacheDir(), "boot-film.mp4.part");
      in = getAssets().open("boot-film.mp4");
      out = new FileOutputStream(part);
      byte[] buffer = new byte[64 * 1024];
      int count;
      while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
      out.close();
      out = null;
      if (!part.renameTo(file)) {
        //noinspection ResultOfMethodCallIgnored
        file.delete();
        //noinspection ResultOfMethodCallIgnored
        part.renameTo(file);
      }
      android.util.Log.i("GaeaShell", "boot film copied to cache (" + file.length() + " bytes)");
      return file;
    } catch (Exception e) {
      return null;
    } finally {
      try {
        if (in != null) in.close();
      } catch (Exception ignored) {
        // nothing to do
      }
      try {
        if (out != null) out.close();
      } catch (Exception ignored) {
        // nothing to do
      }
    }
  }

  /**
   * The reveal waits for the page AND the film: whichever finishes last cuts to the page
   * (the HarmonyOS rule). A tap and a film error set filmEnded first, so they go through.
   */
  private void maybeRevealFilm(String reason) {
    if (filmStage == FILM_GONE || revealingFilm || !filmEnded) return;
    revealingFilm = true;
    android.util.Log.i("GaeaShell", "boot film reveal: " + reason + " (page settled=" + pageShown + ")");
    filmOverlay.animate().alpha(0f).setDuration(FILM_FADE_MS).withEndAction(new Runnable() {
      @Override public void run() {
        revealingFilm = false;
        filmStage = FILM_GONE;
        filmOverlay.setVisibility(View.GONE);
        filmVideo.stopPlayback();
        // The theme reported while the film played goes on now.
        if (pendingTheme != null) {
          paintBars(pendingTheme[0], pendingTheme[1] == 1);
          pendingTheme = null;
        }
      }
    });
  }

  /**
   * VideoView letterboxes; the phone screen is taller than the 9:16 film, so "cover" means
   * scaling to the larger ratio and letting the frame edges crop outside the parent. The
   * video dimensions come in from outside: the stripped android.jar in this SDK has no
   * getVideoWidth/Height on VideoView (found while building 1.5.0).
   */
  private static class CoverVideoView extends VideoView {
    int videoWidth;
    int videoHeight;

    CoverVideoView(Context context) {
      super(context);
    }

    @Override
    protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
      int width = MeasureSpec.getSize(widthMeasureSpec);
      int height = MeasureSpec.getSize(heightMeasureSpec);
      if (videoWidth > 0 && videoHeight > 0) {
        double scale = Math.max((double) width / videoWidth, (double) height / videoHeight);
        width = (int) Math.ceil(videoWidth * scale);
        height = (int) Math.ceil(videoHeight * scale);
      }
      setMeasuredDimension(width, height);
    }
  }

  private void hideCustomView() {
    if (customView == null) return;
    root.removeView(customView);
    customView = null;
    if (customCallback != null) {
      customCallback.onCustomViewHidden();
      customCallback = null;
    }
    web.setVisibility(View.VISIBLE);
  }

  // ------------------------------------------------------------------ device permissions for the page

  /** getUserMedia in the page: grant what the app itself holds, ask for the rest first. */
  @SuppressLint("NewApi")
  private void askWebPermission(PermissionRequest request) {
    if (pendingPermissionRequest != null) pendingPermissionRequest.deny();
    pendingPermissionRequest = request;
    List<String> missing = new ArrayList<String>();
    for (String resource : request.getResources()) {
      String permission = androidPermission(resource);
      if (permission == null) continue;
      if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED && !missing.contains(permission)) {
        missing.add(permission);
      }
    }
    if (missing.isEmpty()) {
      answerWebPermission();
    } else {
      requestPermissions(missing.toArray(new String[0]), ASK_PERMISSIONS);
    }
  }

  private void answerWebPermission() {
    PermissionRequest request = pendingPermissionRequest;
    pendingPermissionRequest = null;
    if (request == null) return;
    List<String> granted = new ArrayList<String>();
    for (String resource : request.getResources()) {
      String permission = androidPermission(resource);
      if (permission != null && checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
        granted.add(resource);
      }
    }
    if (granted.isEmpty()) {
      request.deny();
    } else {
      request.grant(granted.toArray(new String[0]));
    }
  }

  private static String androidPermission(String resource) {
    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
    return null;
  }

  // ------------------------------------------------------------------ self-update

  /**
   * Asks the host whether it publishes a newer shell; if so, shows the card. Runs when the page has
   * loaded and again when the app comes back after a while — at most once every RECHECK_MS.
   */
  private void checkForUpdate() {
    long now = SystemClock.elapsedRealtime();
    if (lastUpdateCheck >= 0 && now - lastUpdateCheck < RECHECK_MS) return;
    lastUpdateCheck = now;
    GaeaUpdate.check(this, base, new GaeaUpdate.Check() {
      @Override public void onResult(GaeaUpdate.Info info) {
        if (info == null || isFinishing() || updating || waitingForPermission || info.versionCode == dismissedUpdate) return;
        pendingUpdate = info;
        bannerText.setText("Gaea 壳有新版本 " + info.versionName + " · 点此更新");
        bannerLater.setVisibility(View.VISIBLE);
        banner.setVisibility(View.VISIBLE);
      }
    });
  }

  /** True while the soft keyboard is up (the banner would land on what the person is typing into). */
  private boolean keyboardUp() {
    WindowInsets insets = root.getRootWindowInsets();
    if (insets == null) return false;
    if (Build.VERSION.SDK_INT >= 30) return insets.isVisible(WindowInsets.Type.ime());
    // Before API 30 the only signal is the bottom inset with adjustResize: the keyboard is a tall one.
    return insets.getSystemWindowInsetBottom() > 200 * getResources().getDisplayMetrics().density;
  }

  private void dismissUpdate() {
    // For this run only: the next cold start offers the version again.
    if (pendingUpdate != null) dismissedUpdate = pendingUpdate.versionCode;
    banner.setVisibility(View.GONE);
  }

  private void onUpdateTapped() {
    final GaeaUpdate.Info info = pendingUpdate;
    if (info == null || updating) return;
    updating = true;
    bannerLater.setVisibility(View.GONE);
    GaeaUpdate.install(this, base, info, new GaeaUpdate.Progress() {
      @Override public void onStatus(String text, int state) {
        if (isFinishing()) return;
        bannerText.setText(text);
        banner.setVisibility(View.VISIBLE);
        waitingForPermission = state == GaeaUpdate.PERMISSION;
        if (state == GaeaUpdate.INSTALLER_OPEN) {
          // The installer is up; coming back without installing must not put the card up again in this run.
          dismissUpdate();
        }
        // BUSY keeps the tap disabled; WAITING (a failure) takes another tap, PERMISSION continues on resume.
        updating = state == GaeaUpdate.BUSY;
      }
    });
  }

  // ------------------------------------------------------------------ the notice card

  private void showNotice(String text, boolean flash) {
    notice.removeCallbacks(hideNotice);
    notice.setText(text);
    notice.setVisibility(View.VISIBLE);
    if (flash) notice.postDelayed(hideNotice, 2000);
  }

  private static FrameLayout.LayoutParams matchParent() {
    return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
  }

  // ------------------------------------------------------------------ the asset-sync bridge (background thread side)

  @Override
  public String pageCombos(String baseUrl) {
    // evaluateJavascript must run on the UI thread; this comes from the sync executor.
    final AtomicReference<String> out = new AtomicReference<String>("");
    final CountDownLatch done = new CountDownLatch(1);
    runOnUiThread(new Runnable() {
      @Override public void run() {
        if (web == null) {
          done.countDown();
          return;
        }
        web.evaluateJavascript(ASSET_LIST_SCRIPT, new ValueCallback<String>() {
          @Override public void onReceiveValue(String value) {
            // The result of a script returning a string arrives JSON-encoded: unwrap once.
            try {
              Object decoded = new org.json.JSONTokener(value).nextValue();
              out.set(decoded instanceof String ? (String) decoded : value);
            } catch (Exception e) {
              out.set(value);
            }
            done.countDown();
          }
        });
      }
    });
    try {
      done.await(15, TimeUnit.SECONDS);
    } catch (InterruptedException ignored) {
      Thread.currentThread().interrupt();
    }
    return out.get();
  }

  @Override
  public GaeaAssets assets() {
    return assets;
  }

  @Override
  public String userAgent() {
    return shellUserAgent;
  }
}
