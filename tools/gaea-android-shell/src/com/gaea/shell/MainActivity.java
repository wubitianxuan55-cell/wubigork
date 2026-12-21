package com.gaea.shell;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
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
import android.webkit.CookieManager;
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
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Gaea on Android: one WebView loading the host, nothing else. Everything the user sees
 * is Gaea's own web interface in its mobile mode; the shell only picks the base to load,
 * grants the page the device permissions it asks for, and answers the bundled-font route.
 * No JavaScript bridge into the page.
 */
public class MainActivity extends Activity {
  private static final int PICK_FILE = 1001;
  private static final int ASK_PERMISSIONS = 1002;
  private static final int INK = 0xFF05050A;
  /** Time the current base gets to prove it is alive before the shell moves down to another one. */
  private static final int CONFIRM_MS = 5000;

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

  private final Runnable hideNotice = new Runnable() {
    @Override public void run() {
      notice.setVisibility(View.GONE);
    }
  };

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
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
    setContentView(root);
    configure();
    connect();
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
    if (web != null) web.onPause();
    super.onPause();
  }

  @Override
  protected void onDestroy() {
    if (networkCallback != null) {
      ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
      if (manager != null) manager.unregisterNetworkCallback(networkCallback);
    }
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
      super.onBackPressed();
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
  }

  // ------------------------------------------------------------------ connecting

  /** Probes the bases and loads whichever answers first by priority. */
  private void connect() {
    showNotice("正在连接 Gaea…", false);
    GaeaNet.pick(new GaeaNet.Callback() {
      @Override public void onPicked(final String picked) {
        runOnUiThread(new Runnable() {
          @Override public void run() {
            base = picked;
            mainFrameFailed = false;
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
    GaeaNet.pick(new GaeaNet.Callback() {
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
    // The page keys its shell-only behaviour (bundled reading fonts) on this marker.
    settings.setUserAgentString(settings.getUserAgentString() + " GaeaShell/1.0 GaeaAndroid/1.0");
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
        if (!GaeaNet.isKnownBase(url) || !"GET".equals(request.getMethod())) return null;
        return GaeaAssets.font(MainActivity.this, url.getPath());
      }

      @Override public void onPageFinished(WebView view, String url) {
        if (mainFrameFailed) return;
        pageShown = true;
        showNotice("已连接 · " + GaeaNet.label(base) + "\n" + base, true);
        watchNetwork();
        checkForUpdate();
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
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        if (manager == null) return;
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        if (mimeType != null) request.setMimeType(mimeType);
        request.addRequestHeader("User-Agent", userAgent);
        String cookies = CookieManager.getInstance().getCookie(url);
        if (cookies != null) request.addRequestHeader("Cookie", cookies);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        manager.enqueue(request);
      }
    });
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
}
