package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Every take of every section, kept: films/<filmId>/<sectionKey>/take1.*, take2.*, ... A new take never reuses a number.
 * A take is takeN.wav (the voice after the chain), takeN.raw.wav (the microphone as it was), takeN.mp4 (camera takes:
 * H.264 and the chain's voice as AAC) and takeN.json (what the recorder said about it). pick.txt holds the chosen take;
 * without one the newest is used. Methods return a String (JSON, a path, or "error:..."), as the bridge does.
 * No Android imports.
 */
final class Takes {
    private Takes() {}

    /** A section key as film.js makes it ("intro", "outro", "s" + letters and digits): a-z, 0-9, '-', 1 to 64. */
    static String safeKey(String k) { return Films.safeId(k); }

    static File dir(File root, String filmId, String key) {
        String f = Films.safeId(filmId), k = safeKey(key);
        if (f == null || k == null) return null;
        return new File(new File(new File(root, "films"), f), k);
    }

    /** "take12" from "take12.raw.wav", or null when the name is not one of a take's files. */
    static String takeOf(String file) {
        if (file == null || !file.startsWith("take")) return null;
        int i = 4; while (i < file.length() && Character.isDigit(file.charAt(i)) && file.charAt(i) < 128) i++;
        if (i == 4 || i > 13) return null;
        String rest = file.substring(i);
        if (!(rest.equals(".wav") || rest.equals(".raw.wav") || rest.equals(".mp4") || rest.equals(".json"))) return null;
        return file.substring(0, i);
    }

    static int number(String take) { return Integer.parseInt(take.substring(4)); }

    /** The take numbers in this folder, lowest first. */
    static List<Integer> numbers(File d) {
        List<Integer> out = new ArrayList<>();
        String[] names = d == null ? null : d.list();
        if (names != null) for (String nm : names) { String t = takeOf(nm); if (t != null && !out.contains(number(t))) out.add(number(t)); }
        Collections.sort(out);
        return out;
    }

    /** The next take's name: one more than the highest there has ever been here (a removed take's number is not reused). */
    static String next(File d) {
        List<Integer> ns = numbers(d);
        int hi = ns.isEmpty() ? 0 : ns.get(ns.size() - 1);
        File mark = d == null ? null : new File(d, "last.txt");
        try { if (mark != null && mark.isFile()) hi = Math.max(hi, Integer.parseInt(Films.read(mark).trim())); } catch (IOException | NumberFormatException ignored) {}
        return "take" + (hi + 1);
    }

    /** Reserves the next take: makes the folder and remembers the number. Returns the take's name or "error:...". */
    static String reserve(File root, String filmId, String key) {
        File d = dir(root, filmId, key);
        if (d == null) return "error:bad film or section";
        if (!d.isDirectory() && !d.mkdirs()) return "error:cannot make " + d;
        String t = next(d);
        try { Films.write(new File(d, "last.txt"), String.valueOf(number(t))); } catch (IOException e) { return "error:" + e.getMessage(); }
        return t;
    }

    /** The chosen take: pick.txt if that take still has a file, else the newest; "" when there is none. */
    static String picked(File d) {
        List<Integer> ns = numbers(d);
        if (ns.isEmpty()) return "";
        try {
            File p = new File(d, "pick.txt");
            if (p.isFile()) { String t = Films.read(p).trim(); if (takeOf(t + ".json") != null && ns.contains(number(t))) return t; }
        } catch (IOException | NumberFormatException ignored) {}
        return "take" + ns.get(ns.size() - 1);
    }

    /** Chooses a take for its section. "ok" or "error:...". */
    static String pick(File root, String filmId, String key, String take) {
        File d = dir(root, filmId, key);
        if (d == null) return "error:bad film or section";
        if (takeOf(take + ".json") == null || !numbers(d).contains(number(take))) return "error:no such take";
        try { Films.write(new File(d, "pick.txt"), take); return "ok"; } catch (IOException e) { return "error:" + e.getMessage(); }
    }

    /**
     * The section's takes as JSON: {"pick":"take2","takes":[{"name":"take1","files":["take1.json",...],"info":{...}|null},...]},
     * newest first. "info" is takeN.json as the recorder wrote it.
     */
    static String list(File root, String filmId, String key) {
        File d = dir(root, filmId, key);
        if (d == null) return "error:bad film or section";
        List<Integer> ns = numbers(d);
        StringBuilder b = new StringBuilder("{\"pick\":\"").append(picked(d)).append("\",\"takes\":[");
        String[] names = d.list();
        for (int k = ns.size() - 1; k >= 0; k--) {
            String t = "take" + ns.get(k);
            List<String> files = new ArrayList<>();
            if (names != null) for (String nm : names) if (t.equals(takeOf(nm))) files.add(nm);
            Collections.sort(files);
            b.append(k == ns.size() - 1 ? "" : ",").append("{\"name\":\"").append(t).append("\",\"files\":[");
            for (int i = 0; i < files.size(); i++) b.append(i == 0 ? "" : ",").append('"').append(files.get(i)).append('"');
            String info = null;
            File j = new File(d, t + ".json");
            try { if (j.isFile()) info = Films.read(j).trim(); } catch (IOException ignored) {}
            b.append("],\"info\":").append(info == null || !info.startsWith("{") ? "null" : info).append('}');
        }
        return b.append("]}").toString();
    }

    /** The file for a page request "takes/<filmId>/<key>/<file>", or null when it is not a take's file. */
    static File resolve(File root, String path) {
        if (path == null) return null;
        String[] p = path.split("/", -1);
        if (p.length != 3 || (takeOf(p[2]) == null && !p[2].equals(Photos.NAME))) return null; // a take's file, or the section's photo (0.21)
        File d = dir(root, p[0], p[1]);
        return d == null ? null : new File(d, p[2]);
    }

    /** takeN.json: what the recorder knows about a finished take. */
    static String info(String camera, double seconds, long videoFrames, String started, String note) {
        StringBuilder b = new StringBuilder("{\"camera\":\"").append(camera).append("\",\"seconds\":")
            .append(Math.round(seconds * 100) / 100.0).append(",\"videoFrames\":").append(videoFrames)
            .append(",\"sampleRate\":48000,\"started\":\"").append(started).append('"');
        if (note != null && !note.isEmpty()) b.append(",\"note\":\"").append(note.replace("\\", "/").replace("\"", "'").replace("\n", " ")).append('"');
        return b.append('}').toString();
    }

    /** True when a camera frame's time (ns) is nearer the boot clock than the uptime clock. A camera may report its
     *  timestamp source as "unknown" and still stamp frames on the boot clock (QuickFilm 0.4, front camera): the sound,
     *  timed on the other clock, then fell outside the take and the MP4 got no sound. The frame decides, not the label. */
    static boolean frameClockIsBoot(long frameNs, long monoNowNs, long bootNowNs) {
        return Math.abs(bootNowNs - frameNs) < Math.abs(monoNowNs - frameNs);
    }
}
