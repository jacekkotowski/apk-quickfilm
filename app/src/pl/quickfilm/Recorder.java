package pl.quickfilm;

import android.content.Context;
import android.content.pm.ActivityInfo;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.AudioFormat;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTimestamp;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaRecorder;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.TextureView;
import android.widget.FrameLayout;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * One record page's camera and microphone. The microphone runs at 48 kHz through VoiceChain all the time the page is
 * open (the meter, and the room the prompter measures against); a take writes from Start to Stop:
 *   takeN.raw.wav  the microphone as it was,
 *   takeN.wav      the voice after the chain,
 *   takeN.mp4      camera takes: H.264 from the phone's own encoder (Camera2 straight into MediaCodec's surface) and the
 *                  chain's voice as AAC 48 kHz, in MediaMuxer. The camera's own 1920x1080 frames with a rotation flag
 *                  (the sensor's angle), so players show it upright, 1080x1920.
 *   takeN.json     camera, seconds, frames.
 * 0.61, the film read in one go: next() ends one section's take and begins the next one's on the same microphone.
 * Events go to the page as window.onRec({...}); the camera picture sits behind the transparent WebView.
 */
final class Recorder {
    interface Events { void send(String json); }

    static final int FS = VoiceChain.FS, FRAME = VoiceChain.FRAME;
    private static final String TAG = "QuickFilm";
    private final MainActivity act; private final FrameLayout root; private final Events ev;
    private final Object lock = new Object();

    // camera
    private String camera = "none";
    private HandlerThread camThread; private Handler camH;
    private CameraDevice device; private CameraCaptureSession session;
    private TextureView view; private Surface previewSurface;
    private MediaCodec venc; private Surface vencSurface; private Thread vdrain;
    private MediaFormat videoFormat;
    private int sensorDeg = 90; private volatile boolean clockIsBoot; private Size size; private int fps = 30;
    private long lastSyncAskNs;

    // microphone
    private AudioRecord mic; private Thread audio; private volatile boolean running;
    private VoiceChain chain; private volatile PromptFollow follow;
    private long sample0Ns = Long.MIN_VALUE; private long samplesRead; private long bootMinusMono;
    /** 0.61: read the microphone's clock again at the next frame: a new take, and sound may have been lost while the last one was closed. */
    private volatile boolean askClock;

    // the take being written, and the one that begins when it has its last sample (0.61)
    private volatile Take take, then;
    private PromptFollow thenFollow;

    private static final class Take {
        File dir; String key, name, camera, started; boolean video;
        long afterNs = Long.MIN_VALUE;   // 0.61: when the take before it ended, for the log
        Wav voice, raw; MediaMuxer mux; MediaCodec aenc; MediaFormat audioFormat;
        int vTrack = -1, aTrack = -1; boolean muxing;
        volatile long t0Ns = Long.MIN_VALUE, stopNs = Long.MAX_VALUE;
        volatile boolean audioDone, videoDone, finished;
        long frames; long lastVideoUs = -1, lastAudioUs = -1; String note = "";
        // The last 0.5 s of sound before the first picture, so the files start exactly at it.
        final short[][] histRaw = new short[25][FRAME], histPcm = new short[25][FRAME]; final long[] histFirst = new long[25];
        int histN, histW; boolean writing;
    }

    Recorder(MainActivity act, FrameLayout root, Events ev) { this.act = act; this.root = root; this.ev = ev; }

    private void send(String json) { try { ev.send(json); } catch (Exception ignored) {} }
    private void error(String m) { Log.w(TAG, "QF rec error " + m); send("{\"t\":\"error\",\"message\":" + q(m) + "}"); }
    static String q(String s) { return org.json.JSONObject.quote(s == null ? "" : s); }

    // ---------------------------------------------------------------- open / close

    /** cam: "front", "back" or "none". Needs RECORD_AUDIO, and CAMERA unless "none". Returns "ok" or "error:...". */
    String open(String cam) {
        close();
        camera = "front".equals(cam) || "back".equals(cam) ? cam : "none";
        bootMinusMono = SystemClock.elapsedRealtimeNanos() - System.nanoTime();
        act.awake("record", true);
        act.runOnUiThread(() -> act.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
        String m = openMic();
        if (m != null) { close(); return "error:" + m; }
        if (!"none".equals(camera)) {
            camThread = new HandlerThread("qf-camera"); camThread.start(); camH = new Handler(camThread.getLooper());
            act.runOnUiThread(this::addView);
        }
        return "ok";
    }

    /** Stops a take if one is running (it is finished and kept), then lets go of the camera and microphone. */
    void close() {
        Take t = take;
        if (t != null) stopTake(t);
        running = false;
        Thread a = audio; audio = null;
        if (a != null) { try { a.join(3000); } catch (InterruptedException ignored) {} }
        if (t != null) finish(t, true);
        Take n = then; then = null;
        if (n != null) drop(n);
        if (mic != null) { try { mic.stop(); } catch (Exception ignored) {} mic.release(); mic = null; }
        closeCamera();
        act.awake("record", false);   // 0.60: a film being made meanwhile keeps the screen on
        act.runOnUiThread(() -> {
            act.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            if (view != null) { root.removeView(view); view = null; }
        });
    }

    private synchronized void closeCamera() {   // 0.61: also from dropCamera's thread
        try { if (session != null) session.close(); } catch (Exception ignored) {}
        session = null;
        try { if (device != null) device.close(); } catch (Exception ignored) {}
        device = null;
        Thread d = vdrain; vdrain = null;
        MediaCodec v = venc; venc = null;
        if (d != null) { d.interrupt(); try { d.join(2000); } catch (InterruptedException ignored) {} }
        if (v != null) { try { v.stop(); } catch (Exception ignored) {} v.release(); }
        if (vencSurface != null) { vencSurface.release(); vencSurface = null; }
        if (previewSurface != null) { previewSurface.release(); previewSurface = null; }
        if (camThread != null) { camThread.quitSafely(); camThread = null; camH = null; }
        videoFormat = null;
    }

    /** 0.61: the next part is his voice only: the camera is let go while the microphone goes on (not on the audio thread: it takes a while). */
    private void dropCamera() {
        camera = "none";
        final HandlerThread was = camThread; final TextureView old = view;
        new Thread(() -> {
            synchronized (this) { if (camThread == was) closeCamera(); }   // never one that the page has opened since
            Log.i(TAG, "QF rec camera let go");
            act.runOnUiThread(() -> { if (old != null) { root.removeView(old); if (view == old) view = null; } });
        }, "qf-camera-off").start();
    }

    // ---------------------------------------------------------------- microphone

    private String openMic() {
        try {
            int min = AudioRecord.getMinBufferSize(FS, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) return "this phone's microphone does not offer 48 kHz";
            // VOICE_RECOGNITION: the source Codec2 Recorder uses (no automatic gain of the phone's own).
            // 0.61: room for 2 s (FS * 4 bytes): closing a camera take holds the audio thread up while it waits for the last
            // picture (0.1 to 0.6 s in the emulator's log), and what he says meanwhile belongs to the next part. A phone that
            // refuses so much gets the 0.25 s of before.
            for (int bytes : new int[] { FS * 4, FS / 2 }) {
                mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, FS, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, bytes));
                if (mic.getState() == AudioRecord.STATE_INITIALIZED) break;
                mic.release(); mic = null;
            }
            if (mic == null) return "the microphone did not start at 48 kHz";
            chain = VoiceChain.forFilm();
            sample0Ns = Long.MIN_VALUE; samplesRead = 0;
            mic.startRecording();
        } catch (SecurityException e) { return "microphone permission is needed"; }
        catch (Exception e) { return "the microphone failed: " + e.getMessage(); }
        running = true;
        audio = new Thread(this::audioLoop, "qf-audio");
        audio.setPriority(Thread.MAX_PRIORITY);
        audio.start();
        return null;
    }

    /** Time of a microphone sample, on the camera's clock (ns). */
    private long sampleNs(long index) {
        long mono = sample0Ns + Math.round(index * 1e9 / FS);
        return clockIsBoot ? mono + bootMinusMono : mono;
    }

    /** 0.74: tells the page which microphone is really used, when it is another one than before. */
    private String whichMic(String before) {
        try {
            AudioDeviceInfo d = mic.getRoutedDevice(); if (d == null) return before;
            String n = Mics.name(d.getType(), d.getProductName()), now = d.getId() + n;
            if (now.equals(before)) return before;
            Log.i(TAG, "QF rec microphone is " + n + " (type " + d.getType() + ", " + d.getProductName() + ")");
            send("{\"t\":\"mic\",\"own\":" + Mics.own(d.getType()) + ",\"name\":" + q(n) + "}");
            return now;
        } catch (RuntimeException e) { Log.w(TAG, "QF rec microphone not named: " + e); return before; }
    }
    /** 0.74: the microphone plugged in that Android will take, by name; "" = only the phone's own. */
    static String outside(Context c) {
        AudioDeviceInfo[] all = ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_INPUTS);
        int[] types = new int[all.length]; for (int i = 0; i < all.length; i++) types[i] = all[i].getType();
        int k = Mics.outside(types);
        return k < 0 ? "" : Mics.name(types[k], all[k].getProductName());
    }

    private void audioLoop() {
        short[] raw = new short[FRAME], pcm = new short[FRAME];
        AudioTimestamp ts = new AudioTimestamp();
        int tick = 0; boolean lastMoving = true; String heardBy = "";
        try {
            while (running) {
                int got = 0;
                while (got < FRAME && running) { int r = mic.read(raw, got, FRAME - got); if (r < 0) throw new IllegalStateException("microphone read error " + r); got += r; }
                if (got < FRAME) break;
                long first = samplesRead; samplesRead += FRAME;
                if (sample0Ns == Long.MIN_VALUE || tick % 250 == 0 || askClock) { // every 5 s and at a take's start, the microphone's own clock
                    askClock = false;
                    if (mic.getTimestamp(ts, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS) sample0Ns = ts.nanoTime - Math.round(ts.framePosition * 1e9 / FS);
                    else if (sample0Ns == Long.MIN_VALUE) sample0Ns = System.nanoTime() - Math.round(samplesRead * 1e9 / FS);
                }
                System.arraycopy(raw, 0, pcm, 0, FRAME);
                boolean was = chain.listening();
                if (take != null) chain.begin(); else chain = chain.next(raw);
                boolean voice = chain.process(pcm);
                if (!was && chain.listening()) Log.i(TAG, "QF rec microphone ready after " + samplesRead * 1000 / FS + " ms");
                long tNs = sampleNs(first);
                PromptFollow f = follow;
                boolean moving = f != null && f.update(chain.momentaryDb, tNs / 1e9);
                Take t = take;
                if (t != null) writeAudio(t, raw, pcm, first);
                if (tick % 50 == 5) heardBy = whichMic(heardBy);   // 0.74: once a second, he may pull it out
                if (++tick % 5 == 0 || moving != lastMoving) {
                    lastMoving = moving;
                    send("{\"t\":\"level\",\"db\":" + r1(chain.momentaryDb) + ",\"meter\":" + r2(chain.level) + ",\"voice\":" + voice
                        + ",\"moving\":" + moving + ",\"room\":" + (f != null && f.knowsRoom() ? r1(f.room) : "null")
                        + ",\"clipped\":" + chain.frameClipped + ",\"rec\":" + (t != null && !t.finished)
                        + ",\"seconds\":" + (t != null && t.t0Ns != Long.MIN_VALUE ? r1(Math.max(0, (tNs - t.t0Ns) / 1e9)) : 0) + "}");
                }
            }
        } catch (Exception e) { error("The microphone stopped: " + e.getMessage()); }
        Take t = take;
        if (t != null) audioDone(t);
    }

    private static String r1(double v) { return Double.isNaN(v) || Double.isInfinite(v) ? "null" : String.valueOf(Math.round(v * 10) / 10.0); }
    private static String r2(double v) { return String.valueOf(Math.round(v * 100) / 100.0); }

    /** Writes one 20 ms frame into the take: the part between its start (the first picture) and its stop. */
    private void writeAudio(Take t, short[] raw, short[] pcm, long first) {
        if (t.audioDone) return;
        if (t.video && t.aenc != null) feedAac(t, pcm, first);
        if (t.t0Ns == Long.MIN_VALUE) {
            if (t.video) {                // waiting for the first picture: keep the sound for when it comes
                System.arraycopy(raw, 0, t.histRaw[t.histW], 0, FRAME); System.arraycopy(pcm, 0, t.histPcm[t.histW], 0, FRAME);
                t.histFirst[t.histW] = first; t.histW = (t.histW + 1) % t.histRaw.length; if (t.histN < t.histRaw.length) t.histN++;
                if (t.stopNs != Long.MAX_VALUE) audioDone(t); // stopped before any picture came
                return;
            }
            t.t0Ns = sampleNs(first);     // a voice take starts now
            if (t.afterNs != Long.MIN_VALUE) Log.i(TAG, "QF rec goes on " + t.key + " " + t.name + ": " + Math.round((t.t0Ns - t.afterNs) / 1e6) + " ms after the last part");
        }
        if (!t.writing) {
            t.writing = true;
            for (int k = t.histN; k > 0; k--) { int h = (t.histW - k + t.histRaw.length) % t.histRaw.length; writeSpan(t, t.histRaw[h], t.histPcm[h], t.histFirst[h]); }
        }
        writeSpan(t, raw, pcm, first);
        if (first + FRAME >= firstIndexAtOrAfter(t.stopNs)) audioDone(t);
    }

    /** The part of one frame that lies between the take's start and its stop, into both WAV files. */
    private void writeSpan(Take t, short[] raw, short[] pcm, long first) {
        long a = first, b = first + FRAME;
        long from = Math.max(a, firstIndexAtOrAfter(t.t0Ns));
        long to = Math.min(b, firstIndexAtOrAfter(t.stopNs));
        try {
            if (to > from) { t.raw.write(raw, (int) (from - a), (int) (to - from)); t.voice.write(pcm, (int) (from - a), (int) (to - from)); }
        } catch (IOException e) { t.note = "audio file: " + e.getMessage(); }
    }

    private long firstIndexAtOrAfter(long ns) {
        if (ns == Long.MAX_VALUE) return Long.MAX_VALUE;
        long mono = clockIsBoot ? ns - bootMinusMono : ns;
        return (long) Math.ceil((mono - sample0Ns) * FS / 1e9);
    }

    private void feedAac(Take t, short[] pcm, long first) {
        try {
            int i = t.aenc.dequeueInputBuffer(10_000);
            if (i >= 0) {
                ByteBuffer in = t.aenc.getInputBuffer(i);
                in.clear(); in.order(ByteOrder.nativeOrder()); // 16-bit PCM in the phone's own byte order
                for (short s : pcm) in.putShort(s);
                t.aenc.queueInputBuffer(i, 0, FRAME * 2, sampleNs(first) / 1000, 0);
            }
            drainAac(t, false);
        } catch (Exception e) { t.note = "AAC: " + e.getMessage(); }
    }

    private void drainAac(Take t, boolean toEnd) {
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
        long until = System.nanoTime() + 2_000_000_000L;
        while (true) {
            int o = t.aenc.dequeueOutputBuffer(bi, toEnd ? 10_000 : 0);
            if (o == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!toEnd || System.nanoTime() > until) return; continue; }
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { synchronized (lock) { t.audioFormat = t.aenc.getOutputFormat(); } continue; }
            if (o < 0) continue;
            boolean end = (bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
            if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bi.size > 0) {
                synchronized (lock) {
                    long us = bi.presentationTimeUs, t0 = t.t0Ns == Long.MIN_VALUE ? Long.MAX_VALUE : t.t0Ns / 1000;
                    if (t.muxing && t.aTrack >= 0 && us >= t0 && us <= t.stopNs / 1000 && us > t.lastAudioUs) {
                        ByteBuffer b = t.aenc.getOutputBuffer(o);
                        b.position(bi.offset); b.limit(bi.offset + bi.size);
                        MediaCodec.BufferInfo w = new MediaCodec.BufferInfo();
                        w.set(bi.offset, bi.size, us - t0, bi.flags);
                        try { t.mux.writeSampleData(t.aTrack, b, w); t.lastAudioUs = us; } catch (Exception e) { t.note = "audio into MP4: " + e.getMessage(); }
                    }
                }
            }
            t.aenc.releaseOutputBuffer(o, false);
            if (end) return;
        }
    }

    // ---------------------------------------------------------------- camera

    private void addView() {
        if (camH == null) return;
        view = new TextureView(act);
        root.addView(view, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        view.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture st, int w, int h) { final Handler h0 = camH; if (h0 != null) h0.post(() -> openCamera(st)); }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture st, int w, int h) { fitPreview(); }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture st) { return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture st) {}
        });
    }

    /** Fills the screen with the 9:16 picture, cutting the sides (or top and bottom), never stretching it. */
    private void fitPreview() {
        TextureView v = view; Size s = size;
        if (v == null || s == null || v.getWidth() == 0) return;
        double vw = v.getWidth(), vh = v.getHeight(), shape = Math.min(s.getWidth(), s.getHeight()) / (double) Math.max(s.getWidth(), s.getHeight());
        Matrix m = new Matrix();
        if (vw / vh < shape) m.setScale((float) (vh * shape / vw), 1f, (float) (vw / 2), (float) (vh / 2));
        else m.setScale(1f, (float) (vw / shape / vh), (float) (vw / 2), (float) (vh / 2));
        v.setTransform(m);
    }

    private void openCamera(SurfaceTexture st) {
        try {
            CameraManager cm = act.getSystemService(CameraManager.class);
            boolean wantFront = "front".equals(camera);
            String pick = null;
            for (String id : cm.getCameraIdList()) {
                Integer facing = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                boolean isFront = facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT;
                if (isFront == wantFront) { pick = id; break; }
                if (pick == null) pick = id;
            }
            if (pick == null) { error("This phone reports no camera"); return; }
            CameraCharacteristics ch = cm.getCameraCharacteristics(pick);
            Integer so = ch.get(CameraCharacteristics.SENSOR_ORIENTATION);
            sensorDeg = so == null ? 90 : so;
            Integer src = ch.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE);
            clockIsBoot = src != null && src == CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME;
            StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            size = pickSize(map == null ? null : map.getOutputSizes(MediaCodec.class));
            Range<Integer> range = pickFps(ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES));
            fps = range == null ? 30 : range.getUpper();
            st.setDefaultBufferSize(size.getWidth(), size.getHeight());
            previewSurface = new Surface(st);
            act.runOnUiThread(this::fitPreview);
            startEncoder();
            final Range<Integer> fr = range;
            cm.openCamera(pick, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    if (camH == null) { d.close(); return; }
                    device = d;
                    try {
                        final CaptureRequest.Builder rb = d.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
                        rb.addTarget(previewSurface); rb.addTarget(vencSurface);
                        if (fr != null) rb.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, fr);
                        rb.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO);
                        d.createCaptureSession(Arrays.asList(previewSurface, vencSurface), new CameraCaptureSession.StateCallback() {
                            @Override public void onConfigured(CameraCaptureSession s) {
                                session = s;
                                try { s.setRepeatingRequest(rb.build(), null, camH); }
                                catch (CameraAccessException | IllegalStateException e) { error("The camera did not start: " + e.getMessage()); return; }
                                send("{\"t\":\"camera\",\"camera\":" + q(camera) + ",\"width\":" + size.getWidth() + ",\"height\":" + size.getHeight() + ",\"fps\":" + fps + ",\"rotation\":" + sensorDeg + "}");
                            }
                            @Override public void onConfigureFailed(CameraCaptureSession s) { error("The camera refused the video settings (" + size + ")"); }
                        }, camH);
                    } catch (CameraAccessException | IllegalStateException e) { error("The camera did not start: " + e.getMessage()); }
                }
                @Override public void onDisconnected(CameraDevice d) { d.close(); error("Another app took the camera"); }
                @Override public void onError(CameraDevice d, int e) { d.close(); error("Camera error " + e); }
            }, camH);
        } catch (SecurityException e) { error("Camera permission is needed");
        } catch (Exception e) { error("The camera did not open: " + e.getMessage()); }
    }

    /** 1920x1080 if the camera gives it to an encoder; else the largest 16:9 not over 1920 wide; else the first. */
    static Size pickSize(Size[] sizes) {
        if (sizes == null || sizes.length == 0) return new Size(1920, 1080);
        Size best = null;
        for (Size s : sizes) {
            if (s.getWidth() == 1920 && s.getHeight() == 1080) return s;
            if (s.getWidth() * 9 == s.getHeight() * 16 && s.getWidth() <= 1920 && (best == null || s.getWidth() > best.getWidth())) best = s;
        }
        return best != null ? best : sizes[0];
    }

    /** A steady 24 fps if offered, else a steady 30, else the range reaching highest up to 30. */
    static Range<Integer> pickFps(Range<Integer>[] rs) {
        if (rs == null) return null;
        Range<Integer> best = null;
        for (Range<Integer> r : rs) if (r.getLower() == 24 && r.getUpper() == 24) return r;
        for (Range<Integer> r : rs) if (r.getLower() == 30 && r.getUpper() == 30) return r;
        for (Range<Integer> r : rs) if (r.getUpper() <= 30 && (best == null || r.getUpper() > best.getUpper())) best = r;
        return best;
    }

    private void startEncoder() throws IOException {
        MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, size.getWidth(), size.getHeight());
        f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 12_000_000);
        f.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
        f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
        venc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
        venc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        vencSurface = venc.createInputSurface();
        venc.start();
        final MediaCodec v = venc;
        vdrain = new Thread(() -> videoLoop(v), "qf-video");
        vdrain.start();
    }

    /** The encoder runs while the camera is open; its output is kept only during a take, from a key frame on. */
    private void videoLoop(MediaCodec v) {
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
        boolean first = true; // the first frame tells which clock the camera stamps on
        try {
            while (!Thread.currentThread().isInterrupted()) {
                int o = v.dequeueOutputBuffer(bi, 20_000);
                if (o == MediaCodec.INFO_TRY_AGAIN_LATER) continue;
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { synchronized (lock) { videoFormat = v.getOutputFormat(); } continue; }
                if (o < 0) continue;
                if (first && bi.size > 0 && (bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                    first = false;
                    boolean boot = Takes.frameClockIsBoot(bi.presentationTimeUs * 1000, System.nanoTime(), SystemClock.elapsedRealtimeNanos());
                    if (boot != clockIsBoot) Log.i(TAG, "QF rec camera clock is " + (boot ? "boot" : "uptime") + ", not as the camera reports");
                    clockIsBoot = boot;
                }
                Take t = take;
                if (t != null && t.video && !t.videoDone && (bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bi.size > 0) videoFrame(t, v, o, bi);
                v.releaseOutputBuffer(o, false);
            }
        } catch (IllegalStateException e) { /* closed */ }
    }

    private void videoFrame(Take t, MediaCodec v, int o, MediaCodec.BufferInfo bi) {
        long us = bi.presentationTimeUs;
        boolean key = (bi.flags & MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0;
        synchronized (lock) {
            if (!t.muxing) {
                if (!key || t.audioFormat == null || videoFormat == null) { askKeyFrame(v); return; }
                try {
                    t.vTrack = t.mux.addTrack(videoFormat);
                    t.aTrack = t.mux.addTrack(t.audioFormat);
                    t.mux.setOrientationHint(sensorDeg);
                    t.mux.start();
                    t.muxing = true;
                    t.t0Ns = us * 1000;
                    Log.i(TAG, "QF rec take started " + t.name);
                } catch (Exception e) { t.note = "MP4 start: " + e.getMessage(); t.videoDone = true; return; }
            }
            if (us * 1000 > t.stopNs) { t.videoDone = true; lock.notifyAll(); return; }
            if (us <= t.lastVideoUs) return;
            ByteBuffer b = v.getOutputBuffer(o);
            b.position(bi.offset); b.limit(bi.offset + bi.size);
            MediaCodec.BufferInfo w = new MediaCodec.BufferInfo();
            w.set(bi.offset, bi.size, us - t.t0Ns / 1000, bi.flags);
            try { t.mux.writeSampleData(t.vTrack, b, w); t.lastVideoUs = us; t.frames++; } catch (Exception e) { t.note = "picture into MP4: " + e.getMessage(); }
        }
    }

    private void askKeyFrame(MediaCodec v) {
        long now = System.nanoTime();
        if (now - lastSyncAskNs < 100_000_000L) return;
        lastSyncAskNs = now;
        Bundle p = new Bundle(); p.putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME, 0);
        try { v.setParameters(p); } catch (IllegalStateException ignored) {}
    }

    // ---------------------------------------------------------------- takes

    /** Starts the next take of a section. Returns the take's name or "error:...". */
    String start(File filesDir, String filmId, String key) {
        if (!running) return "error:the microphone is not open";
        if (take != null) return "error:a take is running";
        boolean video = !"none".equals(camera);
        if (video && (venc == null || session == null)) return "error:the camera is not ready yet";
        Take t = new Take();
        String name = prepare(t, filesDir, filmId, key, camera);
        if (name.startsWith("error:")) return name;
        follow = new PromptFollow(); // each take learns its own room, as the desktop booth
        askClock = true;
        take = t;
        Log.i(TAG, "QF rec start " + name + " " + camera);
        return name;
    }

    /**
     * 0.61, reading the film in one go: ends the take that runs and begins the next section's, his voice only, on the same
     * microphone. The audio thread changes from one to the other between two samples (finish), so a word begun right after
     * the tap is whole; the prompter keeps the room it knows; a camera is let go after its take. Returns the new take's name
     * or "error:...". The page hears "saved" when the old take is closed and the new one runs.
     */
    String next(File filesDir, String filmId, String key) {
        Take t = take;
        if (!running || t == null || t.stopNs != Long.MAX_VALUE || then != null) return "error:no take is running";
        Take n = new Take();
        String name = prepare(n, filesDir, filmId, key, "none");
        if (name.startsWith("error:")) return name;
        thenFollow = follow; then = n;
        stopTake(t);
        Log.i(TAG, "QF rec next " + key + " " + name);
        return name;
    }

    /** Reserves the take's name and opens its files. Returns the name or "error:...". */
    private String prepare(Take t, File filesDir, String filmId, String key, String cam) {
        String name = Takes.reserve(filesDir, filmId, key);
        if (name.startsWith("error:")) return name;
        t.dir = Takes.dir(filesDir, filmId, key); t.key = key; t.name = name; t.camera = cam; t.video = !"none".equals(cam);
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.ROOT); iso.setTimeZone(TimeZone.getTimeZone("UTC"));
        t.started = iso.format(new Date());
        try {
            t.raw = new Wav(new File(t.dir, name + ".raw.wav"), FS);
            t.voice = new Wav(new File(t.dir, name + ".wav"), FS);
            if (t.video) {
                t.mux = new MediaMuxer(new File(t.dir, name + ".mp4").getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                MediaFormat af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, FS, 1);
                af.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
                af.setInteger(MediaFormat.KEY_BIT_RATE, 160_000);
                af.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, FRAME * 2 * 4);
                t.aenc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
                t.aenc.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
                t.aenc.start();
                askKeyFrame(venc);
            }
        } catch (Exception e) { cleanup(t); return "error:the take could not start: " + e.getMessage(); }
        return name;
    }

    /** A take that was made ready and never ran: its empty files go. */
    private void drop(Take t) {
        cleanup(t);
        new File(t.dir, t.name + ".raw.wav").delete(); new File(t.dir, t.name + ".wav").delete();
    }

    /** Stops the take; it is finished on the recording threads and reported as {"t":"saved",...}. */
    String stop() {
        Take t = take;
        if (t == null) return "error:no take is running";
        stopTake(t);
        return "stopping";
    }

    private void stopTake(Take t) {
        if (t.stopNs != Long.MAX_VALUE) return;
        follow = null;   // before stopNs: the audio thread may give the next take its own right after it (finish)
        long mono = System.nanoTime();
        t.stopNs = clockIsBoot ? mono + bootMinusMono : mono;
    }

    /** Called by the audio thread when the take has all its sound. Waits up to 2 s for the picture, then closes the files. */
    private void audioDone(Take t) {
        if (t.audioDone) return;
        t.audioDone = true;
        if (t.aenc != null) {
            try {
                int i = t.aenc.dequeueInputBuffer(100_000);
                if (i >= 0) t.aenc.queueInputBuffer(i, 0, 0, sampleNs(samplesRead) / 1000, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                drainAac(t, true);
            } catch (Exception e) { t.note = "AAC end: " + e.getMessage(); }
        }
        if (t.video) synchronized (lock) {
            long until = System.currentTimeMillis() + 2000;
            while (!t.videoDone && System.currentTimeMillis() < until) { try { lock.wait(100); } catch (InterruptedException e) { break; } }
            if (!t.videoDone) { t.videoDone = true; if (t.note.isEmpty()) t.note = "the picture stopped before the sound"; }
        }
        finish(t, false);
    }

    private void finish(Take t, boolean closing) {
        synchronized (lock) {
            if (t.finished) return;
            if (closing && !t.audioDone) t.note = "stopped when the app was left";
            t.finished = true;
        }
        double seconds = t.voice == null ? 0 : t.voice.seconds();
        cleanup(t);
        if (t.video && t.frames == 0) { new File(t.dir, t.name + ".mp4").delete(); if (t.note.isEmpty()) t.note = "no picture arrived"; }
        try { Films.write(new File(t.dir, t.name + ".json"), Takes.info(t.camera, seconds, t.frames, t.started, t.note)); } catch (IOException ignored) {}
        // 0.61: the next section's take runs from the next sample on (this is the audio thread), before the page is told.
        Take n = closing || !running ? null : then;
        if (n != null) { n.afterNs = t.stopNs; follow = thenFollow; askClock = true; then = null; }
        if (take == t) take = n;
        if (n != null && t.video) dropCamera();
        Log.i(TAG, "QF rec saved " + t.name + " " + seconds + " s, " + t.frames + " frames " + t.note);
        send("{\"t\":\"saved\",\"key\":" + q(t.key) + ",\"take\":" + q(t.name) + ",\"seconds\":" + r1(seconds) + ",\"frames\":" + t.frames + ",\"note\":" + q(t.note) + "}");
    }

    private void cleanup(Take t) {
        try { if (t.raw != null) t.raw.close(); } catch (IOException ignored) {}
        try { if (t.voice != null) t.voice.close(); } catch (IOException ignored) {}
        if (t.aenc != null) { try { t.aenc.stop(); } catch (Exception ignored) {} t.aenc.release(); t.aenc = null; }
        synchronized (lock) {
            if (t.mux != null) {
                try { if (t.muxing) t.mux.stop(); } catch (Exception e) { t.note = "MP4 end: " + e.getMessage(); }
                t.mux.release(); t.mux = null;
            }
        }
    }
}
