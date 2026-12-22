# Gaea Android shell

A thin Android `WebView` around the Gaea host. Built and verified on 2026-12-21, paused the same night by
the user, **resumed on 2026-12-22** ("先完成功能补齐"): the shell now carries the HarmonyOS shell's
feature set (1.5.2 / versionCode 1000012), verified on the emulator (API 35, with adb/logcat/CDP) and on
a Mate 70 Pro+ in the Zhuoyitong container. What the line showed from day one: Huawei phones on HarmonyOS
5+ install Android packages through the "卓易通 / Zhuoyitong" compatibility layer, and an Android package
can update itself from the host — no app store, no review, no expiry, no cable.

The HarmonyOS shell (`tools\gaea-mobile-shell`) remains the phone release line; the two shells share the
fonts, the icon and the boot film (copied in at build time from the HarmonyOS side so they cannot drift).
Handbook: `docs\gaea-mobile-shell-build.md`, section 「安卓壳」.

The package name is `com.gaea.shell.android` on purpose while the Java package stays `com.gaea.shell`:
the container counts the native HarmonyOS app (`com.gaea.shell`) as an app of the same name and refuses an
APK with that package name ("same package name, different signature").

## What it does

- Picks one of three bases (LAN -> public direct -> tunnel) with the same race as the HarmonyOS shell:
  all probed at once, the first answer wins once every higher-priority base has answered or used up its
  grace (500 ms for the LAN, 400 ms for the direct entry). On a cellular-only network the LAN probe is
  skipped outright (nothing there can answer).
- Probes again when the network changes, without flapping: the callback that reports the network the
  app already runs on is not a change; moving *down* (LAN -> direct/tunnel) first asks the current base
  once more with 5 s; only the last probe round may move the page.
- **Updates itself**: asks the host for a newer version when the page has loaded and when the app comes
  back (at most every 30 minutes, not while the keyboard is up); a card at the top downloads the package
  with the WebView's cookie, checks the published size and SHA-256, and hands it to the system installer.
  First time it sends the user to the system's "allow from this source" page and continues by itself on
  return. An update installs over the running build (same signature) and keeps the pairing.
- Bundled reading fonts (`/__gaea_fonts/<key>.woff2`, from the HarmonyOS shell's `fonts\`), file upload,
  microphone / camera prompts, downloads — images and videos into the gallery (MediaStore,
  `Pictures/Gaea` / `Movies/Gaea`), everything else through the system DownloadManager.
- **Boot film**: the bundled vertical film plays natively at a cold start (copied to the cache dir once —
  MediaPlayer's android_asset URIs fail to prepare), full-screen cover, tap to skip; the reveal waits for
  both the film ending and the page settling.
- **System bars follow the page theme colour**: the shell injects the theme-colour reporter (the same
  script the HarmonyOS shell arms), the page reports `#rrggbb|d/l` over the console, the status bar,
  navigation bar, window background and WebView background all follow.
- **Interface-bundle copy**: the two big `/plugins/??` combo files are stored while on the LAN (from the
  page's resource ledger, sizes matched before reuse) and answered from that copy on the two public
  bases with zero network; cache-bypass requests (DevTools hard reload) drop the copy.
  `GaeaShell:assets:list|clear` console commands for the toolbox.
- **Away-from-desk reminders**: the page reports running-session counts and done/ask events over the
  console; with sessions running, going to the background starts a dataSync foreground service so the
  process (and the page's reporting) survives; done/ask become local notifications (same four suppression
  rules as the HarmonyOS shell: turn under 10 s, background under 3 s, same-session ask within 2 min,
  never while the person is watching); tapping one brings the shell back and opens that session through
  `window.__gaeaShell`.
- External links go to the system browser; a failed main-frame load shows the shell's own
  "连不上 Gaea" card with a retry; Back at the history root moves the task to the background (process
  and page kept), not out of the app.

Not ported (and not needed on Android): special back-key handling for the reading room (the Android
back key already walks the web history the immersion builds), and the web boot animation suppression —
the Android user agent already matches the host's head-start inline gate that pre-writes the "shown"
markers.

No Gradle, no AndroidX, no dependencies: the build is aapt2 + javac + d8 + apksigner.

## Build and publish

```
powershell -File scripts\build-android-shell.ps1
```

Needs the Android SDK pieces `platforms;android-35` and `build-tools;35.0.0` and a JDK 17
(`sdkmanager 'platforms;android-35' 'build-tools;35.0.0'`); `-Sdk` / `-Jdk` override the locations.

Output: `home\mobile\shell\android\gaea-shell-<versionName>.apk` plus `version.json`
(`{versionCode, versionName, apk, sha256, size, builtAt}`; the two newest packages are kept). The host
serves that folder on every base — `GET /gaea-mobile/shell-android.json` (anonymous) and
`GET /gaea-mobile/android/<name>.apk` (paired only) — and **publishing takes effect at once**: the routes
read the disk per request, the host does not restart.

To publish a version: raise `android:versionCode` (it must always grow) and `android:versionName` in
`AndroidManifest.xml`, run the script. The phones see it on their next cold start.

Signing key: `home\mobile\signing\android\key.jks` (git-ignored, created on first run). **Keep it**: an
update installs over the old build only when both carry the same signature; lose it and no update can be
installed over the phones' build.

`-Debug` marks the package debuggable (WebView DevTools over adb) and writes it to
`home\run\android-shell-build\` only — a debuggable package is never copied into the served folder.

## First install on a phone

Only the first build with the update code needs the cable (earlier builds have no update check):

```
hdc file send C:\AI\Gaea\home\mobile\shell\android\<package>.apk /storage/media/100/local/files/Docs/<package>.apk
hdc shell aa start -a MainAbility -b com.huawei.hmos.filemanager      # 文件管理 › 我的手机: tap the package, 继续安装
```

After that every update arrives through the card in the app.

## Verify on the emulator

```
adb install -r <package>.apk
adb shell am start -n com.gaea.shell.android/com.gaea.shell.MainActivity
adb logcat -s GaeaShell            # every probe (status or exception + ms) and the update check
adb forward tcp:9224 localabstract:webview_devtools_remote_<pid>     # DevTools, debug builds only
set CDP_PORT=9224 && node scripts\mobile-shell-cdp.mjs eval "<expression>"
```

To sign the emulator's shell in on a base, navigate its WebView to the host's start-up link with
`mobile-shell-cdp.mjs raw Page.navigate` (read the token from `home\run\web-url.txt` into a shell variable;
`nav` echoes the URL, token included). `MSYS_NO_PATHCONV=1` for every device path under Git Bash.

## On the real phone

Inside the Zhuoyitong container there is no adb: screenshots and `uitest dumpLayout` only (it shows the
`android.widget.*` nodes). On the home screen the Android shell is the Gaea icon with the 卓 badge. A cold
start is `aa force-stop com.droi.tong` and a tap on that icon. The pairing page's token field raises a
secure keyboard that blanks screenshots and swallows typed text: use 「申请配对」 and approve it on a paired
desktop instead. Do not use `printf … | nc` to probe the host from a device: toybox `nc` half-closes after
sending and Node drops the connection before an answer written after an `await` — it looks like the host
not answering. Use the shell's own stack (`logcat`) or curl.

## Files

- `AndroidManifest.xml` — one activity, the read-only update provider, `REQUEST_INSTALL_PACKAGES`.
- `src/com/gaea/shell/MainActivity.java` — the WebView, base switching, the update card, permission prompts, file chooser.
- `src/com/gaea/shell/GaeaNet.java` — the three bases, the probe race, probe logging.
- `src/com/gaea/shell/GaeaUpdate.java` — the version check, the download and its checks, the installer.
- `src/com/gaea/shell/UpdateFileProvider.java` — read-only door onto the cached package for the installer.
- `src/com/gaea/shell/GaeaAssets.java` — the bundled-font route.
