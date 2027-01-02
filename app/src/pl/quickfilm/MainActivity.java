package pl.quickfilm;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.PackageInfo;
import android.content.res.AssetManager;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import java.io.OutputStream;
import android.util.Base64;
import android.util.Log;
import android.util.Range;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** One WebView on https://appassets.local/ (served from assets and filesDir) plus the bridge named Android. */
public class MainActivity extends Activity {
    static final String TAG = "QuickFilm";
    static final String UA = "QuickFilm/0.1";
    static final String AUTHORITY = "pl.quickfilm.files";
    private static final String HOME = "https://" + Serve.HOST + "/films.html";
    private WebView web;
    private FrameLayout root;
    private final ExecutorService downloads = Executors.newFixedThreadPool(2);
    // 0.72: TinyASR, one take at a time, its models kept once opened (Asr.java).
    private final ExecutorService words = Executors.newSingleThreadExecutor();
    private Asr.Model asr;
    private volatile Thread making;      // step 3: the film being made
    private volatile String cleaned = "";                     // 0.67: what films deleted earlier had left (Films.clean), told once
    private volatile String makingId = "";                    // 0.60: whose film it is
    private final Map<String, String> makeErrors = new java.util.concurrent.ConcurrentHashMap<>(); // film id -> why its last film was not made
    private volatile Thread asking;       // step 4: the Gemini call in flight
    private volatile Recorder rec;        // the record page's camera and microphone (step 2)
    private static final int ASK_RECORD = 7, PICK_MUSIC = 8, PICK_PHOTO = 9, TAKE_PHOTO = 10, ASK_PHOTO = 11;
    private volatile String photoFilm, photoKey; // 0.21: the section whose photo is being picked or taken
    private volatile String musicFor;     // 0.16: the film whose music is being picked
    // 0.60: the page may be taken away by Android (onRenderProcessGone); it is opened again and says what it was doing.
    private String page = "";                                  // the page that is open (UI thread)
    private volatile String busy = "";                         // what the page is doing that holds it ("words s1a"), "" = nothing
    private final java.util.List<String> lost = new ArrayList<>(); // what it was doing each time it was lost, since the app started
    private volatile String lostNews = "";                     // told once to the page opened again, and to no other
    private boolean lostFresh;                                 // that page has not started yet (UI thread)
    private long lostAt = -LOST_AGAIN_MS; private int lostRow; // lost again this fast with nothing asked of it: the films page instead; the 3rd time in a row the app ends
    private static final long LOST_AGAIN_MS = 15000;
    private final java.util.Set<String> awake = new java.util.HashSet<>(); // why the screen stays on: page, make, record (UI thread)

    static File resultsDir(Context c) {
        File d = c.getExternalFilesDir("results");
        if (d == null) d = new File(c.getFilesDir(), "results");
        d.mkdirs();
        return d;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView.setWebContentsDebuggingEnabled(true);
        asr = new Asr.Model(new File(getFilesDir(), "asr"), n -> getAssets().open(n));
        for (String n : Asr.OLD) new File(getFilesDir(), n).delete(); // 0.72: Whisper base's 79 MB, no longer used
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((View v, WindowInsets i) -> {
            android.graphics.Insets p = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
            v.setPadding(p.left, p.top, p.right, p.bottom);
            return WindowInsets.CONSUMED;
        });
        String left = Films.clean(getFilesDir());   // 0.67: once, before a page can save a film
        if (!left.isEmpty()) { cleaned = left; Log.i("QuickFilm", "QF cleaned " + left); }
        openWeb(HOME);
        setContentView(root);
    }

    /** Makes the WebView (again) and opens a page in it. */
    private void openWeb(String url) {
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setBlockNetworkLoads(true);          // the page never reaches the internet; Java does that
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Bridge(), "Android");
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(url);
    }

    @Override public void onBackPressed() {
        // 0.60: an open sheet (the finished film, the ways to cut) closes first: the page's onBack() says whether it had one.
        web.evaluateJavascript("!!(window.onBack&&window.onBack())", did -> { if (!"true".equals(did)) back(); });
    }

    private void back() {
        String up = Serve.up(page);   // 0.60: a page opened again has no history: BACK goes to the page above it
        if (web.canGoBack()) web.goBack(); else if (up != null) js("location.replace(" + JSONObject.quote(up) + ")"); else super.onBackPressed();
    }

    /** 0.60: the screen stays on while there is a reason for it: a take, a film being made, the page timing his words. */
    void awake(String why, boolean on) {
        runOnUiThread(() -> {
            if (on) awake.add(why); else awake.remove(why);
            if (awake.isEmpty()) getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    // Leaving the app stops a running take (it is kept) and frees the camera; the record page opens them again on return.
    @Override protected void onPause() {
        Recorder r = rec; rec = null;
        if (r != null) { r.close(); js("window.onRec&&window.onRec({t:'closed'})"); }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) js("window.onRecResume&&window.onRecResume()");
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK_PHOTO || code == TAKE_PHOTO) { photoResult(code, result, data); return; }
        if (code != PICK_MUSIC) return;
        final String id = musicFor; final Uri u = data == null ? null : data.getData();
        if (result != RESULT_OK || u == null || id == null) { js("window.onMusic&&window.onMusic({t:'cancel'})"); return; }
        downloads.execute(() -> {
            try {
                File f = Films.musicFile(getFilesDir(), id);
                f.getParentFile().mkdirs();
                File part = new File(f.getPath() + ".part");
                try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(part)) {
                    if (in == null) throw new IOException("the file cannot be opened");
                    byte[] b = new byte[1 << 16]; int k; while ((k = in.read(b)) > 0) out.write(b, 0, k);
                }
                if (f.exists()) f.delete();
                if (!part.renameTo(f)) throw new IOException("cannot keep the file");
                String name = "music";
                try (android.database.Cursor c = getContentResolver().query(u, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                    if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
                } catch (Exception ignored) {}
                Films.musicSetName(getFilesDir(), id, name);
                Films.setLast(getFilesDir(), Films.MUSIC, id);
                Log.i("QuickFilm", "QF music set " + name + " " + f.length() + " B");
                js("window.onMusic&&window.onMusic({t:'set',name:" + JSONObject.quote(name) + "})");
            } catch (Exception e) {
                Log.w("QuickFilm", "QF music failed", e);
                js("window.onMusic&&window.onMusic({t:'error',message:" + JSONObject.quote(String.valueOf(e.getMessage())) + "})");
            }
        });
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == ASK_PHOTO) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) takePhoto();
            else photoEvent("error", photoKey, "The camera was not allowed.", 0, 0);
            return;
        }
        if (code != ASK_RECORD) return;
        boolean all = results.length > 0;
        for (int g : results) all &= g == PackageManager.PERMISSION_GRANTED;
        js("window.onRecPermission&&window.onRecPermission(" + all + ")");
    }

    // ---- photos (0.21, Photos.java): the gallery's picker or the camera app, copied upright and resized to photo.jpg ----

    /** Where the camera app writes a new photo (served to it by FilesProvider as capture.jpg). */
    static File captureFile(Context c) { return new File(c.getCacheDir(), "capture.jpg"); }

    private void photoEvent(String t, String key, String message, int w, int h) {
        js("window.onPhoto&&window.onPhoto({t:" + JSONObject.quote(t) + ",key:" + JSONObject.quote(String.valueOf(key)) + ",w:" + w + ",h:" + h
            + (message == null ? "" : ",message:" + JSONObject.quote(message)) + "})");
    }

    private void takePhoto() {
        File cap = captureFile(this);
        cap.delete();
        Uri out = Uri.parse("content://" + AUTHORITY + "/capture.jpg");
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, out)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(android.content.ClipData.newRawUri("photo", out));
        runOnUiThread(() -> {
            try { startActivityForResult(i, TAKE_PHOTO); }
            catch (android.content.ActivityNotFoundException e) { photoEvent("error", photoKey, "There is no camera app on this phone.", 0, 0); }
        });
    }

    private void photoResult(int code, int result, Intent data) {
        final String film = photoFilm, key = photoKey;
        final Uri u = code == PICK_PHOTO ? (data == null ? null : data.getData()) : Uri.fromFile(captureFile(this));
        if (result != RESULT_OK || u == null || film == null) { photoEvent("cancel", key, null, 0, 0); return; }
        downloads.execute(() -> {
            try {
                int[] wh = keepPhoto(u, Photos.file(getFilesDir(), film, key));
                Log.i(TAG, "QF photo kept " + key + " " + wh[0] + "x" + wh[1] + (code == TAKE_PHOTO ? " from the camera" : " from the gallery"));
                if (Cover.KEY.equals(key)) Films.setLast(getFilesDir(), Films.COVER, film);
                photoEvent("set", key, null, wh[0], wh[1]);
            } catch (Exception | OutOfMemoryError e) {
                Log.w(TAG, "QF photo failed", e);
                photoEvent("error", key, String.valueOf(e.getMessage()), 0, 0);
            } finally { if (code == TAKE_PHOTO) captureFile(this).delete(); }
        });
    }

    private InputStream open(Uri u) throws IOException {
        InputStream in = "file".equals(u.getScheme()) ? new FileInputStream(u.getPath()) : getContentResolver().openInputStream(u);
        if (in == null) throw new IOException("the photo cannot be opened");
        return in;
    }

    /** Reads a photo, turns it upright by its EXIF orientation, resizes it by Photos.fit and writes it as a JPEG. Returns its w, h. */
    private int[] keepPhoto(Uri u, File dest) throws IOException {
        if (dest == null) throw new IOException("bad section");
        int deg = 0;
        try (InputStream in = open(u)) {
            switch (new android.media.ExifInterface(in).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, android.media.ExifInterface.ORIENTATION_NORMAL)) {
                case android.media.ExifInterface.ORIENTATION_ROTATE_90: deg = 90; break;
                case android.media.ExifInterface.ORIENTATION_ROTATE_180: deg = 180; break;
                case android.media.ExifInterface.ORIENTATION_ROTATE_270: deg = 270; break;
                default: deg = 0;
            }
        } catch (IOException e) { Log.i(TAG, "QF photo: no EXIF orientation (" + e.getMessage() + ")"); }
        android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options(); o.inJustDecodeBounds = true;
        try (InputStream in = open(u)) { android.graphics.BitmapFactory.decodeStream(in, null, o); }
        if (o.outWidth <= 0 || o.outHeight <= 0) throw new IOException("the file is not a photo the phone can read");
        boolean side = deg == 90 || deg == 270;
        int[] up = Photos.fit(side ? o.outHeight : o.outWidth, side ? o.outWidth : o.outHeight);
        int tw = side ? up[1] : up[0], th = side ? up[0] : up[1];   // the kept size, before turning
        android.graphics.BitmapFactory.Options d = new android.graphics.BitmapFactory.Options();
        d.inSampleSize = Photos.sampleSize(o.outWidth, o.outHeight, tw, th);
        d.inPreferredConfig = android.graphics.Bitmap.Config.ARGB_8888;
        android.graphics.Bitmap b;
        try (InputStream in = open(u)) { b = android.graphics.BitmapFactory.decodeStream(in, null, d); }
        if (b == null) throw new IOException("the photo cannot be decoded");
        android.graphics.Matrix m = new android.graphics.Matrix();
        m.postScale(tw / (float) b.getWidth(), th / (float) b.getHeight());
        m.postRotate(deg);
        android.graphics.Bitmap k = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
        if (k != b) b.recycle();
        dest.getParentFile().mkdirs();
        File part = new File(dest.getPath() + ".part");
        try (OutputStream out = new FileOutputStream(part)) {
            if (!k.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, out)) throw new IOException("the photo cannot be written");
        }
        int[] wh = { k.getWidth(), k.getHeight() };
        k.recycle();
        if (dest.exists()) dest.delete();
        if (!part.renameTo(dest)) throw new IOException("cannot keep the photo");
        return wh;
    }

    /** Made.Gallery: copies a made film into Movies/QuickFilm (the gallery; YouTube finds it there) under this name. Returns its address and its name there. */
    private String[] toMovies(File f, String name) throws IOException {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/QuickFilm");
        v.put(MediaStore.Video.Media.IS_PENDING, 1);
        Uri u = getContentResolver().insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
        if (u == null) throw new IllegalStateException("the gallery refused the film");
        boolean there = false;
        try {
            try (InputStream in = new FileInputStream(f); OutputStream o = getContentResolver().openOutputStream(u)) {
                if (o == null) throw new IOException("the gallery gave no file");
                byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n);
            }
            v.clear(); v.put(MediaStore.Video.Media.IS_PENDING, 0);
            getContentResolver().update(u, v, null, null);   // the film gets its name here: a refused name throws here
            there = true;
        } finally {
            // 0.62: a copy that failed is taken away at once; it would lie hidden there for a week, on a phone that may be full.
            if (!there) try { getContentResolver().delete(u, null, null); } catch (RuntimeException e) { Log.w(TAG, "QF gallery: a failed copy stays", e); }
        }
        String named = gallery(u, MediaStore.Video.Media.DISPLAY_NAME, null);   // the gallery may have called it "Title (1).mp4"
        return new String[] { u.toString(), named == null ? name : named };
    }

    /** The day and time as they may stand in a file's name. */
    private static String stamp() { return new java.text.SimpleDateFormat("yyyy-MM-dd HH.mm", java.util.Locale.ROOT).format(new java.util.Date()); }

    /** The first row's value of a gallery query, or null (also for a film deleted there or in its bin). */
    private String gallery(Uri u, String column, String where, String... args) {
        try (android.database.Cursor c = getContentResolver().query(u, new String[] { column }, where, args.length == 0 ? null : args, MediaStore.Video.Media.DATE_ADDED + " DESC")) {
            return c != null && c.moveToFirst() ? c.getString(0) : null;
        } catch (RuntimeException e) { return null; }
    }

    /** 0.60: the gallery's copy of a finished film: the one remembered, else the one found there by its name (films made before 0.60), else it is copied there again. */
    private Uri galleryCopy(String id) throws IOException, JSONException {
        String json = Made.get(getFilesDir(), id);
        if (json.isEmpty()) throw new IOException("no film made yet");
        JSONObject o = new JSONObject(json);
        String was = o.optString("uri"), name = o.optString("name");
        if (!was.isEmpty() && gallery(Uri.parse(was), MediaStore.Video.Media._ID, null) != null) return Uri.parse(was);
        Uri all = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String n = gallery(all, MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME + "=? AND " + MediaStore.Video.Media.RELATIVE_PATH + "=?", name, "Movies/QuickFilm/");
        String[] got = n != null ? new String[] { Uri.withAppendedPath(all, n).toString(), name } : Made.toGallery(Made.file(getFilesDir(), id), name, stamp(), this::toMovies);
        Uri u = Uri.parse(got[0]);
        Log.i(TAG, "QF film " + (n != null ? "found in" : "copied again to") + " the gallery: " + got[1]);
        Made.keep(getFilesDir(), id, o.put("uri", got[0]).put("name", got[1]).put("where", "Movies/QuickFilm/" + got[1]).put("refused", "").toString());
        return u;
    }

    @Override protected void onDestroy() {
        downloads.shutdownNow(); words.shutdownNow();
        super.onDestroy();
    }

    // ---- settings, prompts and Gemini (step 4) ----

    private android.content.SharedPreferences prefs() { return getSharedPreferences("quickfilm", MODE_PRIVATE); }

    /** A file of the APK's prompts pack (assets/prompts/). */
    private String apkPrompt(String name) throws IOException {
        try (InputStream in = getAssets().open("prompts/" + name)) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private void geminiEvent(JSONObject o) { js("window.onGemini&&window.onGemini(" + o.toString() + ")"); }

    private void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }

    // ---- serving https://appassets.local/ ----

    private static WebResourceResponse text(int code, String reason, String body) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", code, reason, h, new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    private final class Client extends WebViewClient {
        @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
            page = url == null ? "" : url;
            busy = ""; awake("page", false);   // what the last page was doing ended with it
            if (lostFresh) lostFresh = false; else lostNews = "";
        }

        // 0.60: Android may end the page's process, for its memory or because it crashed; until 0.59 the app closed with it,
        // without a word. Now the page is opened again and told what it was doing; his text and takes are in files already.
        @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
            if (v != web) { root.removeView(v); v.destroy(); return true; }
            String was = busy; long now = android.os.SystemClock.elapsedRealtime();
            lostRow = was.isEmpty() && now - lostAt < LOST_AGAIN_MS ? lostRow + 1 : 0;
            lostAt = now; busy = ""; awake("page", false);
            String to = lostRow > 0 || page.isEmpty() ? HOME : page;
            synchronized (lost) { lost.add(was); }
            try { lostNews = new JSONObject().put("crash", d.didCrash()).put("doing", was).toString(); } catch (JSONException e) { lostNews = "{}"; }
            lostFresh = true;
            Log.w(TAG, "QF page lost: " + (d.didCrash() ? "it crashed" : "Android took it for its memory") + (was.isEmpty() ? "" : ", while " + was) + "; opened again: " + to);
            Recorder r = rec; rec = null;
            if (r != null) r.close();          // a running take is finished and kept
            root.removeView(v); v.destroy();
            if (lostRow >= 2) { Log.w(TAG, "QF page lost three times in a row: the app ends"); openWeb("about:blank"); finish(); return true; }
            openWeb(to);
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String scheme = u.getScheme();
            if (scheme == null || !(scheme.equals("http") || scheme.equals("https"))) return null;
            if (!scheme.equals("https") || !Serve.HOST.equalsIgnoreCase(u.getHost())) return text(403, "Forbidden", "This page may only use https://" + Serve.HOST + "/");
            String p = Serve.cleanPath(u.getPath());
            if (p == null) return text(400, "Bad Request", "bad path");
            try {
                if (p.startsWith("files/")) return fromFiles(p.substring(6), r.getRequestHeaders());
                if (p.startsWith("takes/")) return fromFile(Takes.resolve(getFilesDir(), p.substring(6)), r.getRequestHeaders());
                if (p.startsWith("made/")) { String n = Serve.safeName(p.substring(5)); if (n == null) throw new IOException("bad name"); return fromFile(new File(new File(getFilesDir(), "made"), n), r.getRequestHeaders()); }
                return fromAssets(p);
            } catch (IOException e) {
                return text(404, "Not Found", p);
            }
        }
    }

    private static Map<String, String> headers(boolean range) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        h.put("Access-Control-Allow-Origin", "*");
        if (range) h.put("Accept-Ranges", "bytes");
        return h;
    }

    private WebResourceResponse fromAssets(String p) throws IOException {
        InputStream in = getAssets().open(p, AssetManager.ACCESS_STREAMING);
        String m = Serve.mime(p);
        Map<String, String> h = headers(false);
        if (Serve.isolated(p)) {
            h.put("Cross-Origin-Opener-Policy", "same-origin");
            h.put("Cross-Origin-Embedder-Policy", "require-corp");
            h.put("Cross-Origin-Resource-Policy", "same-origin");
        }
        return new WebResourceResponse(m, Serve.isText(m) ? "utf-8" : null, 200, "OK", h, in);
    }

    private WebResourceResponse fromFiles(String name, Map<String, String> req) throws IOException {
        String n = Serve.safeName(name);
        if (n == null) throw new IOException("bad name");
        return fromFile(new File(getFilesDir(), n), req);
    }

    /** A file with Range support (video and audio elements seek with it). */
    private WebResourceResponse fromFile(File f, Map<String, String> req) throws IOException {
        if (f == null || !f.isFile()) throw new IOException("missing");
        String m = Serve.mime(f.getName());
        String enc = Serve.isText(m) ? "utf-8" : null;
        long len = f.length();
        String rh = null;
        if (req != null) for (Map.Entry<String, String> e : req.entrySet()) if (e.getKey().equalsIgnoreCase("Range")) rh = e.getValue();
        long[] rg = Serve.range(rh, len);
        if (m.startsWith("video/") || m.startsWith("audio/"))
            Log.i("QuickFilm", "QF serve " + f.getName() + " Range " + rh + " -> " + (rg == null ? "200 all" : "206 " + rg[0] + "-" + rg[1]) + " of " + len);
        Map<String, String> h = headers(true);
        FileInputStream in = new FileInputStream(f);
        if (rg == null) {
            h.put("Content-Length", String.valueOf(len));
            return new WebResourceResponse(m, enc, 200, "OK", h, in);
        }
        h.put("Content-Range", "bytes " + rg[0] + "-" + rg[1] + "/" + len);
        h.put("Content-Length", String.valueOf(rg[1] - rg[0] + 1));
        return new WebResourceResponse(m, enc, 206, "Partial Content", h, Serve.rangeBody(in, rg)); // WebView skips to rg[0] itself
    }

    // ---- the bridge ----

    private final class Bridge {
        @JavascriptInterface public String info() {
            try { return buildInfo().toString(); } catch (Exception e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e)) + "}"; }
        }

        @JavascriptInterface public String download(String url, String sha256, String name) {
            final String n = Serve.safeName(name);
            if (n == null || url == null) return "error:bad name or url";
            if (!url.startsWith("https://")) return "error:only https";
            downloads.execute(() -> Download.run(url, sha256, new File(getFilesDir(), n), UA, (state, done, total) ->
                js("window.onDownload&&window.onDownload(" + JSONObject.quote(n) + "," + JSONObject.quote(state) + "," + done + "," + total + ")")));
            return "started";
        }

        @JavascriptInterface public String saveResult(String name, String text) {
            // A slide's slide.json (0.14, Slides.java): films/<film>/<key>/slide/slide.json; empty text removes the slide.
            if (name != null && name.startsWith("films/")) return Slides.save(getFilesDir(), name, String.valueOf(text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
            String n = Serve.safeName(name);
            if (n == null) return "error:bad name";
            try (FileOutputStream o = new FileOutputStream(new File(resultsDir(MainActivity.this), n))) {
                o.write(String.valueOf(text).getBytes(StandardCharsets.UTF_8));
                return new File(resultsDir(MainActivity.this), n).getPath();
            } catch (IOException e) { return "error:" + e.getMessage(); }
        }

        @JavascriptInterface public String savePng(String name, String base64) {
            // A slide's step picture (0.14, Slides.java): films/<film>/<key>/slide/stepN.png.
            if (name != null && name.startsWith("films/")) {
                String b = base64 == null ? "" : base64;
                int comma = b.indexOf(',');
                if (b.startsWith("data:") && comma >= 0) b = b.substring(comma + 1);
                try { return Slides.save(getFilesDir(), name, Base64.decode(b, Base64.DEFAULT)); }
                catch (IllegalArgumentException e) { return "error:" + e.getMessage(); }
            }
            String n = Serve.safeName(name);
            if (n == null) return "error:bad name";
            try (FileOutputStream o = new FileOutputStream(new File(resultsDir(MainActivity.this), n))) {
                String b = base64 == null ? "" : base64;
                int comma = b.indexOf(',');
                if (b.startsWith("data:") && comma >= 0) b = b.substring(comma + 1);
                o.write(Base64.decode(b, Base64.DEFAULT));
                return new File(resultsDir(MainActivity.this), n).getPath();
            } catch (IOException | IllegalArgumentException e) { return "error:" + e.getMessage(); }
        }

        @JavascriptInterface public String share() {
            File[] fs = resultsDir(MainActivity.this).listFiles();
            if (fs == null || fs.length == 0) return "no files";
            ArrayList<Uri> uris = new ArrayList<>();
            for (File f : fs) if (f.isFile()) uris.add(Uri.parse("content://" + AUTHORITY + "/" + Uri.encode(f.getName())));
            if (uris.isEmpty()) return "no files";
            Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
                .putExtra(Intent.EXTRA_SUBJECT, "QuickFilm step 0 results").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            android.content.ClipData cd = android.content.ClipData.newRawUri("results", uris.get(0));
            for (int k = 1; k < uris.size(); k++) cd.addItem(new android.content.ClipData.Item(uris.get(k)));
            i.setClipData(cd);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Share results")));
            return "shared " + uris.size() + " files";
        }

        // Films and the export for the desktop (logic in Films.java): files dir films/<id>.json, export/<folder>/<file>.
        @JavascriptInterface public String filmSave(String id, String json) { return Films.save(getFilesDir(), id, json); }
        @JavascriptInterface public String filmLoad(String id) { return Films.load(getFilesDir(), id); }
        @JavascriptInterface public String filmList() { return Films.list(getFilesDir()); }
        @JavascriptInterface public String filmRemove(String id) {
            if (making != null && makingId.equals(id)) return "error:This film is being made. Wait until it is ready.";   // 0.66: its files are in use
            return Films.remove(getFilesDir(), id);
        }
        @JavascriptInterface public String exportFile(String folder, String name, String text) { return Films.exportFile(getFilesDir(), folder, name, text); }

        // 0.60: what the page is doing that holds it ("words s1a", "depth s1a", "slides"), "" when it is done: the screen stays
        // on, and if the page is lost meanwhile, the one opened again is told (pageLost, once) and can count it (lostTimes).
        @JavascriptInterface public String busy(String what) { busy = what == null ? "" : what; awake("page", !busy.isEmpty()); return "ok"; }
        @JavascriptInterface public String pageLost() { String n = lostNews; lostNews = ""; return n; }
        @JavascriptInterface public String cleaned() { String n = cleaned; cleaned = ""; return n; }
        @JavascriptInterface public int lostTimes(String what) {
            int n = 0;
            synchronized (lost) { for (String l : lost) if (l.equals(what) || l.startsWith(what + " ")) n++; }
            return n;
        }

        // Make the film (step 3, Cut.java and Maker.java). Events come back as window.onMake({t: progress|done|error, id}).
        // notesJson (0.60): what the page has to say about the film already (a photo without depth, words not timed).
        @JavascriptInterface public String filmMake(String filmId, String title, String sectionsJson, String notesJson) {
            if (making != null) return "error:" + (filmId != null && filmId.equals(makingId) ? "This film is being made." : "Another film is being made. Wait until it is ready.");
            final java.util.List<Cut.Part> parts;
            final String name = Made.name(title);
            final java.util.List<String> notes = new ArrayList<>();
            try {
                JSONArray all = new JSONArray(sectionsJson), a = new JSONArray();
                boolean cover = false; // 0.25: the page puts {kind: "cover"} first when the film opens on his cover picture
                for (int i = 0; i < all.length(); i++) {
                    if (Cover.KEY.equals(all.getJSONObject(i).optString("kind"))) cover = true; else a.put(all.getJSONObject(i));
                }
                String[] kinds = new String[a.length()], keys = new String[a.length()], labels = new String[a.length()], texts = new String[a.length()];
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    kinds[i] = o.optString("kind"); keys[i] = o.optString("key"); labels[i] = o.optString("label"); texts[i] = o.optString("text");
                }
                parts = Cut.plan(getFilesDir(), filmId, kinds, keys, labels, texts);
                for (int i = 0; i < a.length(); i++) if (a.getJSONObject(i).optBoolean("voice")) parts.get(i).mp4 = null; // 0.68: his picture over the voice of a filmed take
                String[] photos = new String[a.length()];
                for (int i = 0; i < a.length(); i++) photos[i] = a.getJSONObject(i).optString("photo");
                Log.i("QuickFilm", "QF photos in the film: " + Photos.attach(parts, getFilesDir(), filmId, photos));
                if (cover) {
                    Cut.Part c = Cover.part(getFilesDir(), filmId, title);
                    if (c == null) return "error:The cover picture is missing. Pick it again (Gallery cover) or choose No cover.";
                    parts.add(0, c);
                    Log.i("QuickFilm", "QF cover: " + c.photo.length() + " B, " + c.frames + " frames before the intro, title \"" + c.title + "\"");
                }
                JSONArray ns = new JSONArray(notesJson == null || notesJson.isEmpty() ? "[]" : notesJson);
                for (int i = 0; i < ns.length(); i++) notes.add(ns.getString(i));
            } catch (JSONException | IllegalArgumentException | IOException e) { return "error:" + e.getMessage(); }
            final File out = Made.file(getFilesDir(), filmId);
            out.getParentFile().mkdirs();
            makeErrors.remove(filmId); makingId = filmId; awake("make", true);
            Thread th = new Thread(() -> {
                long t0 = System.currentTimeMillis();
                String failed = null;
                File loud = new File(getFilesDir(), "films/" + filmId + "/loud.wav"), room = new File(getFilesDir(), "films/" + filmId + "/room.wav");
                try {
                    // 0.70: his voice without the room (Clean), where the page has filtered the take.
                    makeEvent(filmId, "progress", ",\"done\":0,\"what\":\"voice\"");
                    for (String line : Clean.apply(parts, notes)) Log.i("QuickFilm", "QF clean " + line);
                    // 0.16: long pauses in voice sections shortened (Tighten), the film's music under the voices (Music).
                    for (String line : Tighten.apply(parts)) Log.i("QuickFilm", "QF pauses " + line);
                    // 0.27: his voice and picture 1.25 times as fast, as on the desktop (Speed.SPEED = record.REC_SPEED).
                    makeEvent(filmId, "progress", ",\"done\":0,\"what\":\"speed\"");
                    for (String line : Speed.apply(parts, Speed.SPEED)) Log.i("QuickFilm", "QF speed " + Speed.SPEED + " " + line);
                    // 0.71: a small room around his voice, never around the music (Space); a copy only for this film's making.
                    java.util.List<Cut.Part> sound = new java.util.ArrayList<>(); sound.add(Space.around(parts, room));
                    Log.i("QuickFilm", "QF space around the voice: " + Space.UNDER_DB + " dB under it, " + Space.LASTS_S + " s");
                    File music = Films.musicFile(getFilesDir(), filmId);
                    if (music != null && music.isFile()) {
                        makeEvent(filmId, "progress", ",\"done\":0,\"what\":\"music\"");
                        Cut.Part mixed = Music.under(sound, Maker.readMusic(music, Music.needed(Cut.totalSamples(parts))), new File(music.getParentFile(), "sound.wav"));
                        sound = new java.util.ArrayList<>(); sound.add(mixed);
                        Log.i("QuickFilm", "QF music under the voices: " + Films.musicName(getFilesDir(), filmId) + ", " + mixed.samples + " samples");
                    }
                    // 0.69: the whole sound at the desktop's -14 LUFS (Loudness); the copy is only for this film's making.
                    makeEvent(filmId, "progress", ",\"done\":0,\"what\":\"loudness\"");
                    StringBuilder level = new StringBuilder();
                    Cut.Part levelled = Loudness.finish(sound, loud, level);
                    sound = new java.util.ArrayList<>(); sound.add(levelled);
                    Log.i("QuickFilm", "QF loudness " + level);
                    final long[] last = { 0 };
                    Maker mk = new Maker((done, what) -> {
                        long now = System.currentTimeMillis();
                        if (now - last[0] < 300 && done < 1) return;
                        last[0] = now;
                        makeEvent(filmId, "progress", ",\"done\":" + String.format(java.util.Locale.ROOT, "%.3f", done) + ",\"what\":" + JSONObject.quote(what));
                    });
                    mk.make(parts, sound, out);
                    for (String n : mk.notes) { notes.add(n); Log.i("QuickFilm", "QF note " + n); }
                    double sec = Cut.totalSamples(parts) / (double) Cut.FS;
                    String named = Made.publish(getFilesDir(), filmId, name, stamp(), sec, System.currentTimeMillis(), notes, MainActivity.this::toMovies);
                    if (named.isEmpty()) Log.w("QuickFilm", "QF film not in the gallery: " + Made.get(getFilesDir(), filmId));
                    Log.i("QuickFilm", "QF film made " + (named.isEmpty() ? name : named) + " " + out.length() + " B " + sec + " s in " + (System.currentTimeMillis() - t0) + " ms");
                } catch (Throwable e) {
                    Log.w("QuickFilm", "QF film make failed", e);
                    failed = String.valueOf(e.getMessage());
                    makeErrors.put(filmId, failed);
                }
                loud.delete(); room.delete();
                making = null; makingId = ""; awake("make", false);
                if (failed == null) makeEvent(filmId, "done", ""); else makeEvent(filmId, "error", ",\"message\":" + JSONObject.quote(failed));
            }, "qf-make");
            making = th; th.start();
            return "started";
        }
        private void makeEvent(String id, String t, String more) { js("window.onMake&&window.onMake({\"t\":\"" + t + "\",\"id\":" + JSONObject.quote(id) + more + "})"); }
        // 0.60: a finished film stays with its film: made.json (Made.java) or ""; and whether it is being made just now.
        @JavascriptInterface public String filmMade(String filmId) { return Made.get(getFilesDir(), filmId); }
        @JavascriptInterface public String makeState(String filmId) {
            if (making != null && makingId.equals(filmId)) return "making";
            String e = filmId == null ? null : makeErrors.remove(filmId);
            return e == null ? "" : "error:" + e;
        }
        // 0.16: the film's music. The phone's file picker; the track is copied to films/<id>/music/track.
        @JavascriptInterface public String musicName(String filmId) { return Films.musicName(getFilesDir(), filmId); }
        @JavascriptInterface public String musicRemove(String filmId) { String r = Films.musicRemove(getFilesDir(), filmId); forget(Films.MUSIC); return r; }
        // 0.58: a new film starts with the last music and cover he chose; No music / No cover is a choice too.
        @JavascriptInterface public String filmInherit(String filmId) {
            String r = Films.inherit(getFilesDir(), filmId);
            Log.i(TAG, "QF new film starts with: " + (r.isEmpty() ? "nothing" : r));
            return r;
        }
        @JavascriptInterface public String coverOff() { return forget(Films.COVER); }
        private String forget(String what) {
            try { Films.setLast(getFilesDir(), what, null); return "ok"; } catch (IOException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String musicPick(String filmId) {
            if (Films.musicFile(getFilesDir(), filmId) == null) return "error:bad film";
            musicFor = filmId;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
            runOnUiThread(() -> startActivityForResult(i, PICK_MUSIC));
            return "asking";
        }
        // 0.21: a section's photo. The answer comes back as window.onPhoto({t: set|cancel|error, key, w, h, message}).
        @JavascriptInterface public String photoPick(String filmId, String key) {
            if (Photos.file(getFilesDir(), filmId, key) == null) return "error:bad section";
            photoFilm = filmId; photoKey = key;
            Intent i = Build.VERSION.SDK_INT >= 33 ? new Intent(MediaStore.ACTION_PICK_IMAGES)
                : new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            runOnUiThread(() -> startActivityForResult(i, PICK_PHOTO));
            return "asking";
        }
        @JavascriptInterface public String photoTake(String filmId, String key) {
            if (Photos.file(getFilesDir(), filmId, key) == null) return "error:bad section";
            photoFilm = filmId; photoKey = key;
            if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> requestPermissions(new String[] { android.Manifest.permission.CAMERA }, ASK_PHOTO));
                return "asking";
            }
            takePhoto();
            return "asking";
        }
        // 0.23: 2.5D. "needed" when the section's photo has no depth map made after it, "current", or "no photo".
        @JavascriptInterface public String depthState(String filmId, String key) {
            File p = Photos.file(getFilesDir(), filmId, key);
            if (p == null || !p.isFile()) return "no photo";
            return Parallax.current(p, Parallax.file(getFilesDir(), filmId, key)) ? "current" : "needed";
        }
        @JavascriptInterface public String depthSave(String filmId, String key, String pngDataUrl) {
            String b = pngDataUrl == null ? "" : pngDataUrl;
            int comma = b.indexOf(',');
            if (b.startsWith("data:") && comma >= 0) b = b.substring(comma + 1);
            try { return Parallax.save(getFilesDir(), filmId, key, Base64.decode(b, Base64.DEFAULT)); }
            catch (IllegalArgumentException e) { return "error:" + e.getMessage(); }
        }
        // 0.70: the room taken out from under his words (Clean.java): "no take", "current" or "needed"; the page hands the
        // filtered sound over in pieces (base64 of 16-bit samples, at = the byte it begins at), then says it is all there.
        @JavascriptInterface public String cleanState(String filmId, String key) { return Clean.state(getFilesDir(), filmId, key); }
        @JavascriptInterface public String cleanPut(String filmId, String key, String take, double at, String base64) {
            try { return Clean.put(getFilesDir(), filmId, key, take, (long) at, Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT)); }
            catch (IllegalArgumentException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String cleanDone(String filmId, String key, String take) { return Clean.done(getFilesDir(), filmId, key, take); }
        // 0.29: his words timed (Words.java). "no text", "no take", "current" or "needed" for the picked take.
        @JavascriptInterface public String wordsState(String filmId, String key, String text) { return Words.state(getFilesDir(), filmId, key, text); }
        // 0.72: TinyASR times them in Java (in place of Whisper in the page); window.onWords(key, path or "error:...") when done.
        @JavascriptInterface public String wordsMake(String filmId, String key, String text) {
            words.execute(() -> {
                String r = Words.make(getFilesDir(), filmId, key, text, asr);
                js("window.onWords&&window.onWords(" + JSONObject.quote(key) + "," + JSONObject.quote(r) + ")");
            });
            return "started";
        }
        @JavascriptInterface public String filmShare(String filmId) {
            Uri u;
            try { u = galleryCopy(filmId); } catch (IOException | JSONException | RuntimeException e) { return "error:" + Made.why(e); }
            Intent i = new Intent(Intent.ACTION_SEND).setType("video/mp4").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Share the film")));
            return "ok";
        }

        // Record (step 2, Recorder.java and Takes.java). Events come back as window.onRec({t: ...}).
        @JavascriptInterface public String recPermission(String camera) {
            ArrayList<String> need = new ArrayList<>();
            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) need.add(android.Manifest.permission.RECORD_AUDIO);
            if ("1".equals(camera) && checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) need.add(android.Manifest.permission.CAMERA);
            if (need.isEmpty()) return "yes";
            runOnUiThread(() -> requestPermissions(need.toArray(new String[0]), ASK_RECORD));
            return "asking";
        }
        @JavascriptInterface public String recOpen(String camera) {
            Recorder old = rec; if (old != null) old.close();
            Recorder r = new Recorder(MainActivity.this, root, json -> js("window.onRec&&window.onRec(" + json + ")"));
            String out = r.open(camera);
            if (out.startsWith("error:")) { rec = null; return out; }
            rec = r;
            if (!"none".equals(camera)) runOnUiThread(() -> web.setBackgroundColor(android.graphics.Color.TRANSPARENT));
            return out;
        }
        @JavascriptInterface public String recStart(String filmId, String key) { Recorder r = rec; return r == null ? "error:not open" : r.start(getFilesDir(), filmId, key); }
        /** 0.61: ends the running take and begins the next section's at once, his voice only (Recorder.next). */
        @JavascriptInterface public String recNext(String filmId, String key) { Recorder r = rec; return r == null ? "error:not open" : r.next(getFilesDir(), filmId, key); }
        @JavascriptInterface public String recStop() { Recorder r = rec; return r == null ? "error:not open" : r.stop(); }
        /** 0.74: the microphone that is plugged in, by name, or "". */
        @JavascriptInterface public String recMic() { try { return Recorder.outside(MainActivity.this); } catch (RuntimeException e) { return ""; } }
        @JavascriptInterface public String recClose() {
            Recorder r = rec; rec = null;
            if (r != null) r.close();
            runOnUiThread(() -> web.setBackgroundColor(android.graphics.Color.WHITE));
            return "ok";
        }
        @JavascriptInterface public String takeList(String filmId, String key) { return Takes.list(getFilesDir(), filmId, key); }
        @JavascriptInterface public String takePick(String filmId, String key, String take) { return Takes.pick(getFilesDir(), filmId, key, take); }

        // Settings, prompts, Gemini (step 4). The key stays in the app's private preferences: never logged, never sent to the page
        // (it only gets a masked copy). The answer comes back as window.onGemini({t: done|error, task, answer|message}).
        @JavascriptInterface public String settingsGet() {
            try {
                JSONObject o = new JSONObject();
                String key = prefs().getString("geminiKey", "");
                o.put("keySet", !key.isEmpty());
                o.put("keyMasked", Gemini.mask(key));
                o.put("model", Gemini.storedModel(prefs().getString("geminiModel", Gemini.DEFAULT_MODEL)));
                o.put("defaultModel", Gemini.DEFAULT_MODEL);
                JSONArray ps = new JSONArray();
                for (String n : Prompts.NAMES) { JSONObject p = new JSONObject(); p.put("name", n); p.put("mine", Prompts.overridden(getFilesDir(), n)); ps.put(p); }
                o.put("prompts", ps);
                return o.toString();
            } catch (JSONException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String settingsSave(String key, String model) {
            String cur = prefs().getString("geminiKey", "");
            prefs().edit().putString("geminiKey", Gemini.keyToStore(key, cur)).putString("geminiModel", Gemini.cleanModel(model)).apply();
            Log.i(TAG, "QF settings saved");
            return "ok";
        }
        @JavascriptInterface public String settingsClearKey() {
            prefs().edit().remove("geminiKey").apply();
            Log.i(TAG, "QF key removed");
            return "ok";
        }
        @JavascriptInterface public String promptGet(String name) {
            try { return Prompts.get(getFilesDir(), name, MainActivity.this::apkPrompt); } catch (IOException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String promptSave(String name, String text) {
            try { Prompts.save(getFilesDir(), name, text); return "ok"; } catch (IOException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String promptReset(String name) {
            try { Prompts.reset(getFilesDir(), name); return "ok"; } catch (IOException e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface public String geminiAsk(String task, String input) {
            final String name = Prompts.fileName(task);
            if (name == null) return "error:unknown task " + task;
            final String key = prefs().getString("geminiKey", "");
            if (key.isEmpty()) return "error:No Gemini key yet. Open Settings and paste your key.";
            if (asking != null && asking.isAlive()) return "error:Gemini is still answering the last request.";
            final String model = Gemini.storedModel(prefs().getString("geminiModel", Gemini.DEFAULT_MODEL));
            final String in = input == null ? "" : input;
            Thread th = new Thread(() -> {
                JSONObject ev = new JSONObject();
                try {
                    ev.put("task", task);
                    try {
                        String prompt = Prompts.get(getFilesDir(), name, MainActivity.this::apkPrompt), answer, req;
                        // 0.20: "columns" is the Code button (one code slide: A, B, cross word); 0.40: "scene" is the Slides button (a
                        // scene spec for each middle section; the page checks it); 0.45: Write answers a free list of sections (it may
                        // split his); Cut keeps his sections.
                        boolean code = "columns.md".equals(name), scene = "scene.md".equals(name), write = "write.md".equals(name), fill = "fill.md".equals(name), notes = "notes.md".equals(name);   // 0.65: the blanks of one picture; 0.75: the YouTube text, its shape also from the page
                        req = fill || notes ? Gemini.fillRequest(prompt, in) : code ? Gemini.codeRequest(prompt, in) : scene ? Gemini.sceneRequest(prompt, in) : write ? Gemini.writeRequest(prompt, in) : Gemini.appRequest(prompt, in);
                        // 0.57: Flash busy, silent or at its limit -> Lite once; the page is told while it asks, and which one answered.
                        Gemini.Notice waits = text -> {
                            try { geminiEvent(new JSONObject().put("task", task).put("t", "asking").put("message", text)); } catch (JSONException e) { Log.i(TAG, "QF gemini json " + e.getMessage()); }
                        };
                        Gemini.Reply r = fill ? Gemini.askLite(key, model, req, UA, waits) : Gemini.askEither(key, model, req, UA, waits);
                        answer = fill || notes ? Gemini.fillAnswer(r.text) : code ? Gemini.codeAnswer(r.text) : scene ? Gemini.sceneAnswer(r.text, in) : write ? Gemini.writeAnswer(r.text, in) : Gemini.appAnswer(r.text, in);
                        ev.put("by", r.by);
                        Log.i(TAG, "QF gemini answered by " + r.model);
                        ev.put("t", "done"); ev.put("answer", answer);
                        Log.i(TAG, "QF gemini done " + task);
                    } catch (Gemini.GeminiException e) { ev.put("t", "error"); ev.put("message", e.getMessage()); Log.i(TAG, "QF gemini error " + task);
                    } catch (IllegalArgumentException e) { ev.put("t", "error"); ev.put("message", "too long".equals(e.getMessage()) ? "The text is too long to send to Gemini." : "Gemini was not asked: " + e.getMessage()); Log.i(TAG, "QF gemini error " + task);
                    } catch (IOException e) { ev.put("t", "error"); ev.put("message", "No internet: Gemini could not be reached."); Log.i(TAG, "QF gemini offline " + task); }
                    geminiEvent(ev);
                } catch (JSONException e) { Log.i(TAG, "QF gemini json " + e.getMessage()); }
            });
            asking = th; th.start();
            return "ok";
        }

        /** 0.75: his title or notes for YouTube, onto the phone's clipboard. */
        @JavascriptInterface public String copyText(String text) {
            try {
                android.content.ClipboardManager c = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (c == null) return "error:this phone has no clipboard";
                c.setPrimaryClip(android.content.ClipData.newPlainText("QuickFilm", text == null ? "" : text));
                Log.i(TAG, "QF copied " + (text == null ? 0 : text.length()));
                return "ok";
            } catch (RuntimeException e) { return "error:" + e.getMessage(); }
        }

        @JavascriptInterface public String log(String text) {
            Log.i(TAG, String.valueOf(text));
            return "ok";
        }
    }

    // ---- info() ----

    private JSONObject buildInfo() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("MANUFACTURER", Build.MANUFACTURER);
        o.put("MODEL", Build.MODEL);
        o.put("DEVICE", Build.DEVICE);
        o.put("HARDWARE", Build.HARDWARE);
        if (Build.VERSION.SDK_INT >= 31) { o.put("SOC_MANUFACTURER", Build.SOC_MANUFACTURER); o.put("SOC_MODEL", Build.SOC_MODEL); }
        o.put("SDK_INT", Build.VERSION.SDK_INT);
        o.put("RELEASE", Build.VERSION.RELEASE);
        o.put("SUPPORTED_ABIS", new JSONArray(java.util.Arrays.asList(Build.SUPPORTED_ABIS)));
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);
        o.put("RAM_total_bytes", mi.totalMem);
        o.put("cpu_cores", Runtime.getRuntime().availableProcessors());
        PackageInfo wv = WebView.getCurrentWebViewPackage();
        JSONObject w = new JSONObject();
        w.put("package", wv == null ? JSONObject.NULL : wv.packageName);
        w.put("version", wv == null ? JSONObject.NULL : wv.versionName);
        o.put("webview", w);
        JSONObject app = new JSONObject();
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            app.put("package", getPackageName()); app.put("versionName", pi.versionName); app.put("versionCode", pi.getLongVersionCode());
        } catch (Exception e) { app.put("error", String.valueOf(e)); }
        o.put("app", app);
        JSONArray enc = new JSONArray();
        String[] types = {"video/avc", "video/hevc", "video/av01", "audio/mp4a-latm"};
        for (MediaCodecInfo ci : new MediaCodecList(MediaCodecList.ALL_CODECS).getCodecInfos()) {
            if (!ci.isEncoder()) continue;
            for (String t : ci.getSupportedTypes()) {
                boolean wanted = false;
                for (String x : types) if (x.equalsIgnoreCase(t)) wanted = true;
                if (!wanted) continue;
                try { enc.put(describe(ci, t)); } catch (Exception e) { enc.put(new JSONObject().put("name", ci.getName()).put("type", t).put("error", String.valueOf(e))); }
            }
        }
        o.put("encoders", enc);
        return o;
    }

    private static JSONObject describe(MediaCodecInfo ci, String type) throws JSONException {
        JSONObject e = new JSONObject();
        e.put("name", ci.getName());
        e.put("type", type);
        e.put("isHardwareAccelerated", ci.isHardwareAccelerated());
        e.put("isSoftwareOnly", ci.isSoftwareOnly());
        e.put("isVendor", ci.isVendor());
        MediaCodecInfo.CodecCapabilities cc = ci.getCapabilitiesForType(type);
        e.put("maxSupportedInstances", cc.getMaxSupportedInstances());
        JSONArray pl = new JSONArray();
        for (MediaCodecInfo.CodecProfileLevel pr : cc.profileLevels) {
            pl.put(new JSONObject().put("profile", pr.profile).put("profileName", profileName(type, pr.profile)).put("level", pr.level).put("levelName", levelName(type, pr.level)));
        }
        e.put("profileLevels", pl);
        MediaCodecInfo.VideoCapabilities vc = cc.getVideoCapabilities();
        if (vc != null) {
            e.put("supports_1080x1920", vc.isSizeSupported(1080, 1920));
            e.put("supportedWidths", range(vc.getSupportedWidths()));
            e.put("supportedHeights", range(vc.getSupportedHeights()));
            e.put("bitrateRange", range(vc.getBitrateRange()));
            try {
                Range<Double> ach = vc.getAchievableFrameRatesFor(1080, 1920);
                e.put("achievableFrameRate_1080x1920", ach == null ? JSONObject.NULL : range(ach));
            } catch (IllegalArgumentException ex) { e.put("achievableFrameRate_1080x1920", JSONObject.NULL); }
            try { e.put("supportedFrameRate_1080x1920", range(vc.getSupportedFrameRatesFor(1080, 1920))); }
            catch (IllegalArgumentException ex) { e.put("supportedFrameRate_1080x1920", JSONObject.NULL); }
        }
        MediaCodecInfo.AudioCapabilities ac = cc.getAudioCapabilities();
        if (ac != null) {
            e.put("bitrateRange", range(ac.getBitrateRange()));
            e.put("maxInputChannelCount", ac.getMaxInputChannelCount());
            JSONArray sr = new JSONArray();
            int[] rates = ac.getSupportedSampleRates();
            if (rates != null) for (int r : rates) sr.put(r);
            e.put("supportedSampleRates", sr);
        }
        return e;
    }

    private static JSONArray range(Range<? extends Number> r) throws JSONException {
        return new JSONArray().put(r.getLower()).put(r.getUpper());
    }

    private static String profileName(String type, int p) {
        if (type.equalsIgnoreCase("video/avc")) {
            switch (p) {
                case 1: return "Baseline"; case 2: return "Main"; case 4: return "Extended"; case 8: return "High";
                case 16: return "High10"; case 32: return "High422"; case 64: return "High444";
                case 65536: return "ConstrainedBaseline"; case 524288: return "ConstrainedHigh"; default: return "?";
            }
        }
        if (type.equalsIgnoreCase("video/hevc")) {
            switch (p) { case 1: return "Main"; case 2: return "Main10"; case 4: return "MainStill"; case 4096: return "Main10HDR10"; case 8192: return "Main10HDR10Plus"; default: return "?"; }
        }
        if (type.equalsIgnoreCase("audio/mp4a-latm")) {
            switch (p) { case 2: return "AAC-LC"; case 5: return "HE-AAC"; case 29: return "HE-AACv2"; case 39: return "AAC-ELD"; default: return "?"; }
        }
        return "?";
    }

    private static String levelName(String type, int l) {
        if (type.equalsIgnoreCase("video/avc")) {
            switch (l) {
                case 1: return "1"; case 2: return "1b"; case 4: return "1.1"; case 8: return "1.2"; case 16: return "1.3";
                case 32: return "2"; case 64: return "2.1"; case 128: return "2.2"; case 256: return "3"; case 512: return "3.1";
                case 1024: return "3.2"; case 2048: return "4"; case 4096: return "4.1"; case 8192: return "4.2";
                case 16384: return "5"; case 32768: return "5.1"; case 65536: return "5.2"; case 131072: return "6"; default: return "?";
            }
        }
        return "?";
    }
}
