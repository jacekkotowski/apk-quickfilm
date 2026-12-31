package pl.quickfilm;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PointF;
import android.graphics.SurfaceTexture;
import android.graphics.Typeface;
import android.media.MediaCodec;
import android.media.FaceDetector;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.opengl.GLUtils;
import android.os.Handler;
import android.os.HandlerThread;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.Log;
import android.view.Surface;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.List;

/**
 * Step 3: makes the film's MP4 from its cut (Cut.java): H.264 1080x1920 at 24 fps and AAC 48 kHz mono.
 * Camera sections show their take's picture (turned upright by its rotation flag, cut to 9:16); voice sections show
 * their photo moved as on the desktop (0.21, Moves.java), else
 * their slide (0.14: the page's step pictures, Slides.java) or, without one, a card with their words. 0.25: the film may
 * open on his cover picture for 2.0 s (Cover.java), drawn as a still photo. The sound is each take's voice (takeN.wav), in order.
 * The picture follows the sound: a section is as long as its voice; a short picture holds its last frame.
 */
final class Maker {
    interface Progress { void at(double done, String what); }

    static final int W = 1080, H = 1920, FPS = Cut.FPS, FS = Cut.FS;
    private static final int CHUNK = 1024; // samples per AAC input

    private final Progress progress;
    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY; private EGLContext ctx = EGL14.EGL_NO_CONTEXT; private EGLSurface surf = EGL14.EGL_NO_SURFACE;
    private int prog2d, progOes, progCap, progDepth, tex2d, texOes, texCap, texDepth;
    /** 0.23: while a photo with a depth map is drawn, this frame's Parallax.frame and the subject's depth; else null. */
    private float[] par; private float parFocus;
    private List<Captions.Cap> caps = new ArrayList<>(); private Captions.Cap capShown; private float capA;
    private MediaCodec venc; private MediaMuxer mux; private int vTrack = -1, aTrack = -1; private boolean muxing;
    private MediaFormat audioFormat;
    private final List<byte[]> aData = new ArrayList<>(); private final List<Long> aUs = new ArrayList<>(); private int aNext;
    private long frame; private int total;

    Maker(Progress p) { progress = p; }

    /** Makes out from parts. Throws with a sentence when it cannot. */
    void make(List<Cut.Part> parts, File out) throws Exception { make(parts, parts, out); }

    /** As make(parts, out), the sound from `sound` (0.16: one WAV with the music under the voices, Music.under). */
    void make(List<Cut.Part> parts, List<Cut.Part> sound, File out) throws Exception {
        total = Cut.totalFrames(parts);
        progress.at(0, "sound");
        encodeAudio(sound);
        File part = new File(out.getPath() + ".part");
        part.delete();
        mux = new MediaMuxer(part.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        MediaFormat vf = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, W, H);
        vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        vf.setInteger(MediaFormat.KEY_BIT_RATE, 10_000_000);
        vf.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
        vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
        venc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
        Surface in = null;
        try {
            venc.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            in = venc.createInputSurface();
            venc.start();
            eglUp(in);
            glUp();
            chooseMoves(parts);
            for (Cut.Part p : parts) {
                boolean shown = false;
                if (p.mp4 != null) shown = video(p);
                if (!shown && p.photo != null) shown = photo(p);
                if (!shown) shown = slide(p);
                if (!shown) card(p);
            }
            venc.signalEndOfInputStream();
            drain(true);
            if (!muxing) throw new IOException("the picture encoder gave nothing");
            while (aNext < aData.size()) writeAudio(aData.size());
            mux.stop(); muxing = false;
        } finally {
            try { if (muxing) mux.stop(); } catch (Exception ignored) {}
            try { mux.release(); } catch (Exception ignored) {}
            try { venc.stop(); } catch (Exception ignored) {}
            venc.release();
            eglDown();
            if (in != null) in.release();
        }
        if (out.exists() && !out.delete()) throw new IOException("cannot replace " + out.getName());
        if (!part.renameTo(out)) throw new IOException("cannot rename the film");
        progress.at(1, "done");
    }

    // ---------------------------------------------------------------- sound

    /** Encodes all voices in order into AAC frames kept in memory (about 1.2 MB a minute). */
    private void encodeAudio(List<Cut.Part> parts) throws IOException {
        MediaFormat af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, FS, 1);
        af.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        af.setInteger(MediaFormat.KEY_BIT_RATE, 160_000);
        af.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, CHUNK * 2);
        MediaCodec a = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        try {
            a.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            a.start();
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            long written = 0;
            byte[] buf = new byte[CHUNK * 2];
            boolean eos = false, done = false;
            int pi = 0; InputStream cur = null; long left = 0;
            while (!done) {
                if (!eos) {
                    int i = a.dequeueInputBuffer(10_000);
                    if (i >= 0) {
                        int n = 0;
                        while (n < buf.length) {
                            if (left == 0) {
                                if (cur != null) { cur.close(); cur = null; }
                                if (pi >= parts.size()) break;
                                Cut.Part p = parts.get(pi++);
                                cur = new FileInputStream(p.wav); skipFully(cur, 44); left = p.samples * 2;
                            }
                            int k = cur.read(buf, n, (int) Math.min(buf.length - n, left));
                            if (k <= 0) { while (left > 0 && n < buf.length) { buf[n++] = 0; left--; } continue; } // short file: silence
                            n += k; left -= k;
                        }
                        n -= n % 2;
                        ByteBuffer ib = a.getInputBuffer(i); ib.clear(); ib.put(buf, 0, n);
                        long us = written * 1_000_000L / FS;
                        if (n == 0) { a.queueInputBuffer(i, 0, 0, us, MediaCodec.BUFFER_FLAG_END_OF_STREAM); eos = true; }
                        else { a.queueInputBuffer(i, 0, n, us, 0); written += n / 2; }
                    }
                }
                int o = a.dequeueOutputBuffer(bi, 10_000);
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) audioFormat = a.getOutputFormat();
                else if (o >= 0) {
                    if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bi.size > 0) {
                        ByteBuffer ob = a.getOutputBuffer(o); ob.position(bi.offset); ob.limit(bi.offset + bi.size);
                        byte[] d = new byte[bi.size]; ob.get(d); aData.add(d); aUs.add(bi.presentationTimeUs);
                    }
                    if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) done = true;
                    a.releaseOutputBuffer(o, false);
                }
            }
            if (cur != null) cur.close();
        } finally { try { a.stop(); } catch (Exception ignored) {} a.release(); }
        if (audioFormat == null) throw new IOException("the sound encoder gave no format");
    }

    /**
     * A music file (mp3, m4a, ogg, wav: whatever the phone decodes) as 16-bit mono 48 kHz, at most `max` samples
     * (Music.needed: the film plus 60 s). 0.18: read piece by piece into Music.Mono48k; 0.16 held the whole file
     * (up to 15 min) several times over and ran out of memory on his phone (a 210,763,792 byte allocation).
     */
    static short[] readMusic(File f, long max) throws IOException {
        MediaExtractor ex = new MediaExtractor();
        MediaCodec dec = null;
        try {
            ex.setDataSource(f.getPath());
            int track = -1; MediaFormat fmt = null;
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat m = ex.getTrackFormat(i); String mime = m.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) { track = i; fmt = m; break; }
            }
            if (track < 0) throw new IOException("the music file has no sound");
            ex.selectTrack(track);
            dec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
            dec.configure(fmt, null, null, 0);
            dec.start();
            int rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE), ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            Music.Mono48k mono = null;
            short[] piece = new short[0];
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            boolean inDone = false, outDone = false;
            while (!outDone) {
                if (!inDone) {
                    int i = dec.dequeueInputBuffer(10_000);
                    if (i >= 0) {
                        ByteBuffer b = dec.getInputBuffer(i);
                        int n = ex.readSampleData(b, 0);
                        if (n < 0 || (mono != null && mono.full())) { dec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true; }
                        else { dec.queueInputBuffer(i, 0, n, ex.getSampleTime(), 0); ex.advance(); }
                    }
                }
                int o = dec.dequeueOutputBuffer(bi, 10_000);
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = dec.getOutputFormat();
                    rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE); ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    if (of.containsKey(MediaFormat.KEY_PCM_ENCODING) && of.getInteger(MediaFormat.KEY_PCM_ENCODING) != android.media.AudioFormat.ENCODING_PCM_16BIT)
                        throw new IOException("the music decodes to a sound format the app does not read");
                } else if (o >= 0) {
                    if (bi.size > 0) {
                        if (mono == null) mono = new Music.Mono48k(ch, rate, max);
                        ByteBuffer ob = dec.getOutputBuffer(o); ob.position(bi.offset); ob.limit(bi.offset + bi.size);
                        int k = bi.size / 2;
                        if (piece.length < k) piece = new short[k];
                        ob.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(piece, 0, k);
                        mono.feed(piece, 0, k);
                    }
                    if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
                    dec.releaseOutputBuffer(o, false);
                }
            }
            short[] x = mono == null ? new short[0] : mono.finish();
            Log.i("QuickFilm", "QF music read " + f.getName() + ": " + rate + " Hz, " + ch + " ch, kept " + (x.length / (double) Cut.FS) + " s");
            return x;
        } finally {
            if (dec != null) { try { dec.stop(); } catch (Exception ignored) {} dec.release(); }
            ex.release();
        }
    }

    private static void skipFully(InputStream in, long n) throws IOException {
        while (n > 0) { long k = in.skip(n); if (k <= 0) { if (in.read() < 0) return; k = 1; } n -= k; }
    }

    /** Writes the sound frames up to (not including) index end. */
    private void writeAudio(int end) {
        MediaCodec.BufferInfo w = new MediaCodec.BufferInfo();
        while (aNext < end) {
            byte[] d = aData.get(aNext);
            w.set(0, d.length, aUs.get(aNext), 0);
            mux.writeSampleData(aTrack, ByteBuffer.wrap(d), w);
            aData.set(aNext, null); aNext++;
        }
    }

    // ---------------------------------------------------------------- picture

    /** Draws one output frame from the current texture, stamps it, hands it to the encoder. */
    private void emit(boolean oes, float[] st, FloatBuffer uv) {
        GLES20.glViewport(0, 0, W, H);
        GLES20.glClearColor(0, 0, 0, 1); GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
        boolean deep = !oes && par != null;
        int pr = oes ? progOes : deep ? progDepth : prog2d;
        GLES20.glUseProgram(pr);
        if (deep) { // 0.23: the photo read through its depth map (Parallax.java)
            GLES20.glActiveTexture(GLES20.GL_TEXTURE1);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texDepth);
            GLES20.glUniform1i(GLES20.glGetUniformLocation(pr, "uD"), 1);
            GLES20.glUniform1i(GLES20.glGetUniformLocation(pr, "t"), 0);
            GLES20.glUniform2f(GLES20.glGetUniformLocation(pr, "uT"), par[0], par[1]);
            GLES20.glUniform2f(GLES20.glGetUniformLocation(pr, "uC"), par[2], par[3]);
            GLES20.glUniform1f(GLES20.glGetUniformLocation(pr, "uZ"), par[4]);
            GLES20.glUniform1f(GLES20.glGetUniformLocation(pr, "uK"), (float) (Parallax.PARALLAX * Parallax.STRENGTH));
            GLES20.glUniform1f(GLES20.glGetUniformLocation(pr, "uF"), parFocus);
        }
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(oes ? GLES11Ext.GL_TEXTURE_EXTERNAL_OES : GLES20.GL_TEXTURE_2D, oes ? texOes : tex2d);
        int aPos = GLES20.glGetAttribLocation(pr, "aPos"), aUv = GLES20.glGetAttribLocation(pr, "aUv");
        GLES20.glEnableVertexAttribArray(aPos); GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, QUAD);
        GLES20.glEnableVertexAttribArray(aUv); GLES20.glVertexAttribPointer(aUv, 2, GLES20.GL_FLOAT, false, 0, uv);
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(pr, "uSt"), 1, false, st, 0);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        if (capA > 0) { // the caption over the picture (premultiplied bitmap, faded by uA)
            GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
            GLES20.glUseProgram(progCap);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texCap);
            int cPos = GLES20.glGetAttribLocation(progCap, "aPos"), cUv = GLES20.glGetAttribLocation(progCap, "aUv");
            GLES20.glEnableVertexAttribArray(cPos); GLES20.glVertexAttribPointer(cPos, 2, GLES20.GL_FLOAT, false, 0, QUAD);
            GLES20.glEnableVertexAttribArray(cUv); GLES20.glVertexAttribPointer(cUv, 2, GLES20.GL_FLOAT, false, 0, CARD_UV);
            GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(progCap, "uSt"), 1, false, ID, 0);
            GLES20.glUniform1f(GLES20.glGetUniformLocation(progCap, "uA"), capA);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
            GLES20.glDisable(GLES20.GL_BLEND);
        }
        EGLExt.eglPresentationTimeANDROID(dpy, surf, Cut.frameUs(frame) * 1000);
        EGL14.eglSwapBuffers(dpy, surf);
        frame++;
        drain(false);
        if (frame % FPS == 0) progress.at(0.02 + 0.97 * frame / Math.max(1, total), "picture");
    }

    private static final float[] ID = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };
    private static final FloatBuffer QUAD = floats(new float[] { -1, -1, 1, -1, -1, 1, 1, 1 });
    // A bitmap's first row is uploaded at v = 0 (the bottom in GL), so the card reads v the other way up.
    private static final FloatBuffer CARD_UV = floats(new float[] { 0, 1, 1, 1, 0, 0, 1, 0 });

    /** A voice section: its words on a card, for all its frames. */
    private void card(Cut.Part p) {
        noCaption(); // a voice card shows its words already
        Bitmap b = cardBitmap(p.text);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex2d);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        for (int i = 0; i < p.frames; i++) emit(false, ID, CARD_UV);
    }

    /**
     * A voice section with a slide (Slides.java): step 0 from its start, each next step crossfading in over 0.4 s
     * where its share of the speech in the take begins. The step before stays underneath (tex2d) while the new one is
     * laid over it with the caption's blend (texCap, opacity capA). False when the section has no usable slide.
     */
    private boolean slide(Cut.Part p) {
        Slides.Info in = Slides.read(p.wav.getParentFile());
        if (in == null) return false;
        if (in.columns) return board(p, in);
        boolean[] speech = speechOf(p);
        List<String> missing = new ArrayList<>();
        Words.Timed tw = timedOf(p);
        int[] st = Slides.starts(in.texts, speech, p.frames, tw, missing);
        if (!missing.isEmpty()) notes.add(p.label + ": slide " + String.join(", ", missing) + " is not in your words; timed by its letters.");
        Log.i("QuickFilm", "QF slide " + p.label + ": " + in.kind + ", " + in.steps + " steps at frames " + java.util.Arrays.toString(st)
            + " of " + p.frames + ", film frame " + frame + (tw != null ? ", on his words (TinyASR), not found: " + missing : speech == null ? ", NO SPEECH FOUND: shared over the section" : ", on the speech"));
        noCaption();
        int shown = -1;
        for (int i = 0; i < p.frames; i++) {
            int k = Slides.stepAt(st, i);
            if (k != shown) {
                boolean ok = upload(tex2d, in.pngs.get(Math.max(0, k - 1))) && (k == 0 || upload(texCap, in.pngs.get(k)));
                if (!ok) {
                    if (i == 0) { Log.w("QuickFilm", "QF slide " + p.label + ": step pictures cannot be read, shown as a card"); return false; }
                    Log.w("QuickFilm", "QF slide " + p.label + ": step " + k + " cannot be read, the step before stays");
                    st = java.util.Arrays.copyOf(st, k); // no further steps
                    k = shown;
                }
                shown = k;
            }
            capA = k == 0 ? 0 : Slides.alpha(st, k, i);
            emit(false, ID, CARD_UV);
        }
        noCaption();
        return true;
    }

    /**
     * 0.30: a code board (2160x1920, A left, B right): the camera holds on A, pans to B and holds there (Moves.columns,
     * the desktop's columns move), the pan centred on B's first words as he says them (Slides.crossAt: the word's time,
     * else letters, else the clock). False when the picture cannot be read (the card is shown).
     */
    private boolean board(Cut.Part p, Slides.Info in) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.ARGB_8888; o.inScaled = false;
        Bitmap b = BitmapFactory.decodeFile(in.pngs.get(0).getPath(), o);
        if (b == null) { Log.w("QuickFilm", "QF slide " + p.label + ": the board cannot be read, shown as a card"); return false; }
        int bw = b.getWidth(), bh = b.getHeight();
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex2d);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        List<String> missing = new ArrayList<>();
        Words.Timed tw = timedOf(p);
        double dur = p.frames / (double) FPS, cross = Slides.crossAt(in, speechOf(p), p.frames, tw, missing);
        if (!missing.isEmpty()) notes.add(p.label + ": code " + String.join(", ", missing) + " is not in your words; the view moves by its letters.");
        Log.i("QuickFilm", "QF slide " + p.label + ": code board " + bw + "x" + bh + ", " + p.frames + " frames, pan "
            + (Double.isNaN(cross) ? "by the clock (no cross word or empty line)" : String.format(java.util.Locale.ROOT, "centred at %.2f s", cross)
            + (tw != null && missing.isEmpty() ? " (his words, TinyASR)" : " (letters)")) + ", film frame " + frame);
        noCaption();
        FloatBuffer uv = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        for (int i = 0; i < p.frames; i++) {
            uv.clear(); uv.put(Moves.corners(bw, bh, Moves.columns(i / (double) FPS, dur, cross))); uv.position(0);
            emit(false, ID, uv);
        }
        return true;
    }

    /** 0.21: the move of every photo section (Moves.choose: his own kept, auto as the desktop picks; a tall photo on auto rises). */
    private static void chooseMoves(List<Cut.Part> parts) {
        String[] asked = new String[parts.size()]; boolean[] tall = new boolean[parts.size()];
        StringBuilder keys = new StringBuilder(); boolean any = false;
        for (int i = 0; i < parts.size(); i++) {
            Cut.Part p = parts.get(i);
            if (Cover.is(p)) continue; // 0.25: the opening card does not move, and does not change the others' auto moves
            keys.append(p.key).append('/');
            if (p.photo == null) continue;
            BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(p.photo.getPath(), o);
            asked[i] = p.move; tall[i] = Moves.tall(o.outWidth, o.outHeight); any = true;
        }
        if (!any) return;
        String[] got = Moves.choose(asked, tall, keys.toString().hashCode());
        for (int i = 0; i < parts.size(); i++) if (got[i] != null) {
            Log.i("QuickFilm", "QF photo " + parts.get(i).label + ": asked " + asked[i] + (tall[i] ? " (tall)" : "") + ", move " + got[i]);
            parts.get(i).move = got[i];
        }
    }

    /**
     * 0.21: a voice section with a photo: the photo through the moving window (Moves.window, Moves.corners), with his
     * captions over it as on a camera section. False when the photo cannot be decoded (the slide or the card is shown).
     */
    private boolean photo(Cut.Part p) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.ARGB_8888; o.inScaled = false;
        Bitmap b = BitmapFactory.decodeFile(p.photo.getPath(), o);
        if (b == null) { Log.w("QuickFilm", "QF photo " + p.label + ": the photo cannot be read, not shown"); return false; }
        int pw = b.getWidth(), ph = b.getHeight();
        boolean card = Cover.is(p); // 0.25: the opening card: the whole picture, still, flat
        Focus.Result fo = card ? null : focusOf(b, p); // 0.31: a face, else detail (the desktop's find_focus)
        double fx = fo == null ? 0.5 : fo.x, fy = fo == null ? 0.5 : fo.y;
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex2d);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        boolean deep = !card && depth(p, fx, fy);
        Log.i("QuickFilm", "QF photo " + p.label + ": " + pw + "x" + ph + ", " + p.move + ", " + p.frames + " frames, focus " + (fo == null ? "middle" : fo) + ", "
            + (deep ? "2.5D (subject's depth " + String.format(java.util.Locale.ROOT, "%.3f", parFocus) + ")" : "flat"));
        caps = captionsFor(p);
        boolean titled = card && title(p.title); // 0.26: the film's title over the card, as the desktop's
        FloatBuffer uv = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        try {
            for (int i = 0; i < p.frames; i++) {
                double t = p.frames > 1 ? i / (double) (p.frames - 1) : 0;
                uv.clear(); uv.put(Moves.corners(pw, ph, card ? Cover.WINDOW : Moves.window(p.move, t, p.key, fx, fy))); uv.position(0);
                if (deep) par = Parallax.frame(pw, ph, p.move, t, p.key, fx, fy);
                if (!titled) caption(i);
                emit(false, ID, uv);
            }
        } finally { par = null; }
        noCaption();
        return true;
    }

    /** 0.23: uploads the photo's depth map (depth.png beside it, made by the page) and its subject's depth. False when
     *  there is none, or it is older than the photo, or it cannot be read: the photo is then drawn flat. */
    private boolean depth(Cut.Part p, double fx, double fy) {
        File d = new File(p.photo.getParentFile(), Parallax.NAME);
        if (progDepth == 0) return false;
        if (!Parallax.current(p.photo, d)) { Log.w("QuickFilm", "QF photo " + p.label + ": no current depth map, drawn flat"); return false; }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.ARGB_8888; o.inScaled = false;
        Bitmap b = BitmapFactory.decodeFile(d.getPath(), o);
        if (b == null) { Log.w("QuickFilm", "QF photo " + p.label + ": the depth map cannot be read, drawn flat"); return false; }
        int w = b.getWidth(), h = b.getHeight();
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        for (int i = 0; i < px.length; i++) px[i] = (px[i] >> 16) & 0xff;   // grey: the red channel
        parFocus = (float) Parallax.atFocus(px, w, h, fx, fy);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texDepth);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        return true;
    }

    /**
     * 0.31: where the photo's subject is (Focus): the photo at most 900 wide (even, as FaceDetector needs), the largest
     * face's eye midpoint from android.media.FaceDetector, else the desktop's detail energy. Null when it cannot be found
     * (the camera then aims at the middle, as before 0.31).
     */
    private static Focus.Result focusOf(Bitmap b, Cut.Part p) {
        try {
            int w = b.getWidth(), h = b.getHeight();
            int sw = Math.max(2, Math.min(Focus.WIDTH, w) & ~1), sh = Math.max(1, Math.round(sw * h / (float) w));
            Bitmap s = Bitmap.createScaledBitmap(b, sw, sh, true);
            Bitmap s565 = s.copy(Bitmap.Config.RGB_565, false);
            FaceDetector.Face[] fs = new FaceDetector.Face[8];
            int n = new FaceDetector(sw, sh, fs.length).findFaces(s565, fs);
            s565.recycle();
            float[] mx = new float[n], my = new float[n], eyes = new float[n];
            PointF pt = new PointF();
            for (int i = 0; i < n; i++) { fs[i].getMidPoint(pt); mx[i] = pt.x; my[i] = pt.y; eyes[i] = fs[i].eyesDistance(); }
            Focus.Result r = Focus.fromFaces(mx, my, eyes, sw, sh);
            if (r == null) {
                int[] px = new int[sw * sh];
                s.getPixels(px, 0, sw, 0, 0, sw, sh);
                r = Focus.detail(Focus.grey(px), sw, sh);
            }
            if (s != b) s.recycle();
            Log.i("QuickFilm", "QF focus " + p.label + ": " + n + " faces, " + r);
            return r;
        } catch (Exception e) {
            Log.w("QuickFilm", "QF focus " + p.label + ": not found (" + e + "), the middle");
            return null;
        }
    }

    /** Uploads a step picture into a texture. False when the file cannot be decoded. */
    private static boolean upload(int tex, File png) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.ARGB_8888; o.inScaled = false;
        Bitmap b = BitmapFactory.decodeFile(png.getPath(), o);
        if (b == null) return false;
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        return true;
    }

    static Bitmap cardBitmap(String text) {
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.drawColor(Color.rgb(0x14, 0x20, 0x2e));
        TextPaint tp = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        tp.setColor(Color.rgb(0xe8, 0xed, 0xf3)); tp.setTypeface(Typeface.SERIF);
        String t = text == null ? "" : text.trim();
        int width = W - 160;
        StaticLayout l = null;
        for (float size = 72; size >= 30; size -= 4) {
            tp.setTextSize(size);
            l = StaticLayout.Builder.obtain(t, 0, t.length(), tp, width).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0, 1.3f).build();
            if (l.getHeight() <= H - 400) break;
        }
        c.save(); c.translate(80, Math.max(200, (H - l.getHeight()) / 2f)); l.draw(c); c.restore();
        return b;
    }

    /** A camera section: its take's picture, frame by frame on the film's clock (0.27: read p.speed times as fast, Speed.sourceUs). False when the file cannot be read. */
    private boolean video(Cut.Part p) throws Exception {
        int deg = 0, dw = 0, dh = 0;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(p.mp4.getPath());
            String s = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION); deg = s == null ? 0 : Integer.parseInt(s);
            dw = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            dh = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
        } catch (Exception e) { Log.w("QuickFilm", "QF make " + p.label + ": the take's picture cannot be read (" + e + "), shown as a card"); return false; }
        finally { try { r.release(); } catch (Exception ignored) {} }
        MediaExtractor ex = new MediaExtractor();
        int track = -1; MediaFormat f = null;
        try {
            ex.setDataSource(p.mp4.getPath());
            for (int i = 0; i < ex.getTrackCount(); i++) {
                String m = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
                if (m != null && m.startsWith("video/")) { track = i; f = ex.getTrackFormat(i); break; }
            }
        } catch (IOException e) { Log.w("QuickFilm", "QF make " + p.label + ": the take cannot be opened (" + e + "), shown as a card"); ex.release(); return false; }
        if (track < 0) { Log.w("QuickFilm", "QF make " + p.label + ": the take has no picture track, shown as a card"); ex.release(); return false; }
        Log.i("QuickFilm", "QF make " + p.label + ": picture " + dw + "x" + dh + " rotation " + deg + ", " + p.frames + " frames");
        ex.selectTrack(track);
        caps = captionsFor(p);

        float[] uvs = new float[8];
        float[][] corners = { { 0, 0 }, { 1, 0 }, { 0, 1 }, { 1, 1 } };
        for (int i = 0; i < 4; i++) { float[] s = Cut.sourceUv(corners[i][0], corners[i][1], dw, dh, deg); uvs[2 * i] = s[0]; uvs[2 * i + 1] = s[1]; }
        FloatBuffer uv = floats(uvs);

        HandlerThread ht = new HandlerThread("qf-frames"); ht.start();
        final Object got = new Object(); final boolean[] ready = { false };
        SurfaceTexture st = new SurfaceTexture(texOes);
        st.setOnFrameAvailableListener(t -> { synchronized (got) { ready[0] = true; got.notifyAll(); } }, new Handler(ht.getLooper()));
        Surface s = new Surface(st);
        MediaCodec dec = MediaCodec.createDecoderByType(f.getString(MediaFormat.KEY_MIME));
        float[] m = new float[16];
        int out = 0; boolean have = false;
        try {
            // The picture is turned once, by sourceUv. Left in the format, the flag makes the decoder turn it as well
            // (into the SurfaceTexture matrix): the two turns cancel and the film was sideways and stretched (0.9).
            f.setInteger(MediaFormat.KEY_ROTATION, 0);
            dec.configure(f, s, null, 0);
            dec.start();
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            boolean inEnd = false, outEnd = false; long first = -1;
            while (!outEnd && out < p.frames) {
                if (!inEnd) {
                    int i = dec.dequeueInputBuffer(10_000);
                    if (i >= 0) {
                        int n = ex.readSampleData(dec.getInputBuffer(i), 0);
                        if (n < 0) { dec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inEnd = true; }
                        else { dec.queueInputBuffer(i, 0, n, ex.getSampleTime(), 0); ex.advance(); }
                    }
                }
                int o = dec.dequeueOutputBuffer(bi, 10_000);
                if (o < 0) continue;
                if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outEnd = true;
                if (bi.size == 0 && outEnd) { dec.releaseOutputBuffer(o, false); break; }
                if (first < 0) first = bi.presentationTimeUs;
                // 0.36: the silence Tighten cut from the take's start (p.head) is not shown either: its frames are dropped.
                long rel = bi.presentationTimeUs - first - Math.round(p.head * 1e6);
                if (rel < 0 && !outEnd) { dec.releaseOutputBuffer(o, false); continue; }
                // The frames of the film before this picture's time still show the previous picture.
                while (have && out < p.frames && Speed.sourceUs(out, p.speed) < rel) { caption(out); emit(true, m, uv); out++; }
                if (out >= p.frames) { dec.releaseOutputBuffer(o, false); break; }
                synchronized (got) { ready[0] = false; }
                dec.releaseOutputBuffer(o, true);
                synchronized (got) { long until = System.currentTimeMillis() + 2500; while (!ready[0] && System.currentTimeMillis() < until) got.wait(100); }
                if (!ready[0]) throw new IOException(p.label + ": a picture from the take did not arrive");
                st.updateTexImage(); st.getTransformMatrix(m);
                if (!have && Cut.decoderTurned(m)) {
                    // Some decoders turn the picture by the flag even with KEY_ROTATION 0 (his phone, 0.10 and 0.11:
                    // sideways and stretched). Then the picture is already upright: crop it only, do not turn it again.
                    boolean side = deg == 90 || deg == 270;
                    for (int i = 0; i < 4; i++) { float[] q = Cut.sourceUv(corners[i][0], corners[i][1], side ? dh : dw, side ? dw : dh, 0); uvs[2 * i] = q[0]; uvs[2 * i + 1] = q[1]; }
                    uv = floats(uvs);
                }
                if (!have) Log.i("QuickFilm", "QF make " + p.label + ": decoder " + (Cut.decoderTurned(m) ? "turned the picture itself, cropped only" : "did not turn the picture, turned by " + deg) + ", matrix " + java.util.Arrays.toString(m));
                have = true;
            }
        } finally {
            try { dec.stop(); } catch (Exception ignored) {}
            dec.release(); ex.release(); s.release(); st.release(); ht.quitSafely();
        }
        if (!have) { if (out == 0) return false; }
        while (out < p.frames) { caption(out); emit(true, m, uv); out++; } // the picture ended first: hold its last frame
        noCaption();
        return true;
    }

    /** The section's captions: his script for it, laid on the speech in its take's WAV. */
    private List<Captions.Cap> captionsFor(Cut.Part p) {
        List<String> lines = Captions.lines(p.text);
        if (lines.isEmpty()) { Log.i("QuickFilm", "QF captions " + p.label + ": no script, no captions"); return new ArrayList<>(); }
        List<Captions.Cap> c = Captions.timed(lines, timedOf(p), p.frames);
        if (c != null) { Log.i("QuickFilm", "QF captions " + p.label + ": " + c.size() + " lines on his words (TinyASR) " + c); return c; }
        boolean[] speech = speechOf(p);
        c = Captions.place(lines, speech, p.frames);
        Log.i("QuickFilm", "QF captions " + p.label + ": " + c.size() + " lines" + (speech == null ? ", NO SPEECH FOUND: spread over the section" : " on the speech") + " " + c);
        return c;
    }

    /** 0.29: what the made film should tell him (a slide step not found in his words, word times not usable). */
    final List<String> notes = new ArrayList<>();
    private final java.util.Map<Cut.Part, Words.Timed> timedCache = new java.util.HashMap<>();

    /**
     * 0.29: his words' times on the section's clock (Words): the page's words-takeN.json, snapped to the pauses of the
     * take itself, moved through Tighten's cuts and Speed. Null when there are none or they do not match his text.
     */
    private Words.Timed timedOf(Cut.Part p) {
        if (timedCache.containsKey(p)) return timedCache.get(p);
        Words.Timed t = null;
        File d = p.wav.getParentFile();
        List<Words.W> raw = p.take == null || p.text == null || p.text.trim().isEmpty() ? null : Words.read(d, p.take, p.text);
        if (raw == null) {
            if (p.take != null && p.text != null && !p.text.trim().isEmpty()) Log.i("QuickFilm", "QF words " + p.label + ": no word times for " + p.take + ", by letters");
        } else {
            boolean off = false;
            try {
                byte[] b = java.nio.file.Files.readAllBytes(new File(d, p.take + ".wav").toPath());
                short[] pcm = new short[Math.max(0, (b.length - 44) / 2)];
                java.nio.ByteBuffer.wrap(b, 44, pcm.length * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
                if (Words.onSpeech(raw, Captions.speech(pcm, FS))) t = Words.timed(raw, p.text, Words.pauses(pcm, FS), p.cuts, p.speed);
                else { off = true; Log.i("QuickFilm", "QF words " + p.label + ": " + raw.size() + " words but not on the take's speech, by letters"); }
            } catch (Exception e) { Log.w("QuickFilm", "QF words " + p.label + ": the take cannot be read (" + e + ")"); }
            if (off) notes.add(p.label + ": no speech found under your words in the take; captions and slide timed by letters.");
            else if (t == null) notes.add(p.label + ": the word times do not match your text; captions and slide timed by letters.");
            else Log.i("QuickFilm", "QF words " + p.label + ": " + t.words.size() + " words timed, first at " + String.format(java.util.Locale.ROOT, "%.2f", t.s[0]) + " s");
        }
        timedCache.put(p, t);
        return t;
    }

    /** The speech in the section's take (Captions.speech), or null when none stands out or the file cannot be read. */
    private static boolean[] speechOf(Cut.Part p) {
        try {
            byte[] b = java.nio.file.Files.readAllBytes(p.wav.toPath());
            short[] pcm = new short[Math.max(0, (b.length - 44) / 2)];
            java.nio.ByteBuffer.wrap(b, 44, pcm.length * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
            return Captions.speech(pcm, FS);
        } catch (Exception e) { Log.w("QuickFilm", "QF speech " + p.label + ": the take's sound cannot be read (" + e + ")"); return null; }
    }

    /** 0.26: uploads the card's title (titleBitmap) in the caption's place, fully shown. False when the title is blank. */
    private boolean title(String text) {
        Bitmap b = titleBitmap(text);
        if (b == null) { Log.i("QuickFilm", "QF cover: no title"); return false; }
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texCap);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        b.recycle();
        capShown = null; capA = 1;
        return true;
    }

    /**
     * The title over the opening card, as the desktop's cover.compose (pos "bottom"): the rows under and just above the
     * type darkened (Cover.scrim), then each line centred in white over a black shadow (alpha 170, offset 3.5 % of a
     * line), the size and lines from Cover.layout. The desktop's face is Segoe UI regular; here the phone's regular face.
     * Null when the title is blank.
     */
    static Bitmap titleBitmap(String text) {
        final TextPaint tp = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        tp.setTypeface(Typeface.DEFAULT);
        Cover.Title t = Cover.layout(text, W, H, new Cover.Measure() {
            public float width(String s, float size) { tp.setTextSize(size); return tp.measureText(s); }
            public float lineHeight(float size) { tp.setTextSize(size); Paint.FontMetrics f = tp.getFontMetrics(); return f.descent - f.ascent; }
        });
        if (t == null) return null;
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        float[] mask = Cover.scrim(H, t.scrimTop, t.y0 + t.blockH);
        Paint dark = new Paint();
        for (int y = 0; y < H; y++) {
            if (mask[y] <= 0) continue;
            dark.setColor(Color.argb(Math.round(mask[y] * 255), 0, 0, 0));
            c.drawRect(0, y, W, y + 1, dark);
        }
        tp.setTextSize(t.size);
        float ascent = -tp.getFontMetrics().ascent;
        int off = Math.max(2, (int) (t.lh * 0.035));
        for (int i = 0; i < t.lines.size(); i++) {
            String ln = t.lines.get(i);
            float x = (W - tp.measureText(ln)) / 2f, base = t.y0 + i * t.step + ascent;
            tp.setColor(Color.argb(170, 0, 0, 0)); c.drawText(ln, x + off, base + off, tp);
            tp.setColor(Color.WHITE); c.drawText(ln, x, base, tp);
        }
        return b;
    }

    private void noCaption() { caps = new ArrayList<>(); capShown = null; capA = 0; litShown = -1; }
    private int litShown = -1;
    /** 0.33: the colour of the word being said, the desktop's render.CAPTION_LIT. */
    static final int CAPTION_LIT = Color.rgb(255, 210, 60);

    /**
     * Sets the caption for frame `out` of the section: uploads its picture when it or its lit word changes (0.33,
     * Captions.lit), and its opacity.
     */
    private void caption(int out) {
        Captions.Cap c = Captions.at(caps, out);
        int lit = Captions.lit(c, out);
        if (c != null && (c != capShown || lit != litShown)) {
            Bitmap b = captionBitmap(c.text, lit);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texCap);
            GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
            b.recycle();
        }
        capShown = c; litShown = lit; capA = c == null ? 0 : Captions.alpha(c, out);
    }

    /**
     * One caption: white type with a soft shadow, centred, at most 84 % of the width, the block ending 10 % above
     * the bottom, 4.2 % of the height tall, shrunk by 10 % steps past three rows (the desktop's render.py numbers).
     * 0.33: word `lit` (-1: none) in CAPTION_LIT; the colour changes no width, so the rows break as without it.
     */
    static Bitmap captionBitmap(String text, int lit) {
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        TextPaint tp = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        tp.setTypeface(Typeface.DEFAULT_BOLD);
        int width = (int) (W * 0.84);
        float size = H * 0.042f;
        StaticLayout l;
        while (true) {
            tp.setTextSize(size);
            l = StaticLayout.Builder.obtain(text, 0, text.length(), tp, width).setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0, 1.22f).build();
            if (l.getLineCount() <= 3 || size < 24) break;
            size *= 0.9f;
        }
        float top = H - H * 0.10f - l.getHeight(), left = (W - width) / 2f;
        tp.setColor(Color.argb(140, 0, 0, 0));
        c.save(); c.translate(left + 2, top + 2); l.draw(c); c.restore();
        tp.setColor(Color.WHITE);
        int[] span = lit < 0 ? null : Captions.wordSpan(text, lit);
        if (span != null) {   // the face again, with the said word coloured; the shadow above stays one colour
            android.text.SpannableString sp = new android.text.SpannableString(text);
            sp.setSpan(new android.text.style.ForegroundColorSpan(CAPTION_LIT), span[0], span[1], android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            l = StaticLayout.Builder.obtain(sp, 0, sp.length(), tp, width).setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0, 1.22f).build();
        }
        c.save(); c.translate(left, top); l.draw(c); c.restore();
        return b;
    }

    /** Moves the encoder's output into the MP4; at the end, until it says it has finished. */
    private void drain(boolean end) {
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
        while (true) {
            int o = venc.dequeueOutputBuffer(bi, end ? 10_000 : 0);
            if (o == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!end) return; continue; }
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                vTrack = mux.addTrack(venc.getOutputFormat());
                aTrack = mux.addTrack(audioFormat);
                mux.start(); muxing = true;
                continue;
            }
            if (o < 0) continue;
            if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bi.size > 0 && muxing) {
                // the sound up to this picture goes in first, so the two stay interleaved
                int k = aNext; while (k < aUs.size() && aUs.get(k) <= bi.presentationTimeUs) k++;
                writeAudio(k);
                ByteBuffer b = venc.getOutputBuffer(o); b.position(bi.offset); b.limit(bi.offset + bi.size);
                mux.writeSampleData(vTrack, b, bi);
            }
            venc.releaseOutputBuffer(o, false);
            if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
    }

    // ---------------------------------------------------------------- GL

    private void eglUp(Surface in) {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2]; EGL14.eglInitialize(dpy, v, 0, v, 1);
        int[] attr = { EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, 0x3142 /* EGL_RECORDABLE_ANDROID */, 1, EGL14.EGL_NONE };
        EGLConfig[] cs = new EGLConfig[1]; int[] n = new int[1];
        if (!EGL14.eglChooseConfig(dpy, attr, 0, cs, 0, 1, n, 0) || n[0] == 0) throw new RuntimeException("no EGL config for the encoder");
        ctx = EGL14.eglCreateContext(dpy, cs[0], EGL14.EGL_NO_CONTEXT, new int[] { EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE }, 0);
        surf = EGL14.eglCreateWindowSurface(dpy, cs[0], in, new int[] { EGL14.EGL_NONE }, 0);
        if (!EGL14.eglMakeCurrent(dpy, surf, surf, ctx)) throw new RuntimeException("EGL could not start");
    }

    private void eglDown() {
        if (dpy == EGL14.EGL_NO_DISPLAY) return;
        EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
        if (surf != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, surf);
        if (ctx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, ctx);
        EGL14.eglReleaseThread(); EGL14.eglTerminate(dpy);
        dpy = EGL14.EGL_NO_DISPLAY;
    }

    private static final String VS = "attribute vec4 aPos; attribute vec4 aUv; uniform mat4 uSt; varying vec2 vUv;"
        + "void main(){ gl_Position = aPos; vUv = (uSt * aUv).xy; }";
    private static final String FS2D = "precision mediump float; varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }";
    private static final String FSCAP = "precision mediump float; varying vec2 vUv; uniform sampler2D t; uniform float uA; void main(){ gl_FragColor = texture2D(t, vUv) * uA; }";
    private static final String FSOES = "#extension GL_OES_EGL_image_external : require\nprecision mediump float; varying vec2 vUv;"
        + " uniform samplerExternalOES t; void main(){ gl_FragColor = texture2D(t, vUv); }";
    // 0.69: the same with brighter shadows (Look.java): only his camera's picture, never a photo, a slide or a caption.
    private static final String FSLOOK = "#extension GL_OES_EGL_image_external : require\n"
        + "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 vUv;"
        + " uniform samplerExternalOES t; " + Look.GLSL + "void main(){ gl_FragColor = vec4(look(texture2D(t, vUv).rgb), 1.0); }";
    // 0.23, 2.5D: Parallax.source per pixel. vUv is where the flat camera reads the photo; the point is read moved by
    // k (depth - subject's depth) x (travel - (vUv - centre) x zoom). Coordinates need highp: mediump is 1/1024 of the photo.
    private static final String FSDEPTH = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n"
        + "varying vec2 vUv; uniform sampler2D t; uniform sampler2D uD; uniform vec2 uT; uniform vec2 uC; uniform float uZ; uniform float uK; uniform float uF;"
        + " void main(){ float k = uK * (texture2D(uD, vUv).r - uF); gl_FragColor = texture2D(t, vUv + k * (uT - (vUv - uC) * uZ)); }";

    private void glUp() {
        prog2d = program(VS, FS2D);
        // 0.69: a GPU that cannot build the brighter shadows shows the camera's picture as it is, never no film.
        try { progOes = program(VS, FSLOOK); Log.i("QuickFilm", "QF look: brighter shadows on the camera's picture"); }
        catch (RuntimeException e) { progOes = program(VS, FSOES); Log.w("QuickFilm", "QF look not built, the camera's picture as it is: " + e.getMessage()); }
        progCap = program(VS, FSCAP);
        // 0.23: a GPU that cannot build the 2.5D shader makes the film flat (pan and zoom only), never no film.
        try { progDepth = program(VS, FSDEPTH); }
        catch (RuntimeException e) { progDepth = 0; Log.w("QuickFilm", "QF 2.5D shader not built, every photo flat: " + e.getMessage()); }
        int[] t = new int[4]; GLES20.glGenTextures(4, t, 0); tex2d = t[0]; texOes = t[1]; texCap = t[2]; texDepth = t[3];
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texDepth);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texCap);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex2d);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texOes);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
    }

    private static int program(String vs, String fs) {
        int p = GLES20.glCreateProgram();
        GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs));
        GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs));
        GLES20.glLinkProgram(p);
        int[] ok = new int[1]; GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL program: " + GLES20.glGetProgramInfoLog(p));
        return p;
    }

    private static int shader(int type, String src) {
        int s = GLES20.glCreateShader(type);
        GLES20.glShaderSource(s, src); GLES20.glCompileShader(s);
        int[] ok = new int[1]; GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL shader: " + GLES20.glGetShaderInfoLog(s));
        return s;
    }

    private static FloatBuffer floats(float[] a) {
        FloatBuffer b = ByteBuffer.allocateDirect(a.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        b.put(a).position(0); return b;
    }
}
