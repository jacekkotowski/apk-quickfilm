package pl.quickfilm;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Films on disk: films/<id>.json, and the export for the desktop: export/<folder>/<file>.
 * Text is always UTF-8. No Android imports, so the PC tests can run it. Every method returns a String
 * (a path, the text, or "error:..."), as the bridge does.
 */
public final class Films {
    private Films() {}

    /** A film id as film.js makes it: a-z, 0-9 and '-', 1 to 64 characters. Null when it is anything else. */
    public static String safeId(String id) {
        if (id == null || id.isEmpty() || id.length() > 64) return null;
        for (int i = 0; i < id.length(); i++) {
            char c = id.charAt(i);
            if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-')) return null;
        }
        return id;
    }

    /**
     * An export folder's name: the film's title as film.js folderName() makes it (Polish letters kept).
     * Null for names Windows or this folder would refuse: empty, ".", "..", a trailing dot or space,
     * longer than 100 characters, or holding < > : " / \ | ? * or a control character.
     */
    public static String safeFolder(String name) {
        if (name == null || name.isEmpty() || name.length() > 100) return null;
        if (name.equals(".") || name.equals("..") || name.endsWith(".") || name.endsWith(" ") || name.startsWith(" ")) return null;
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c < 32 || c == 127 || "<>:\"/\\|?*".indexOf(c) >= 0) return null;
        }
        return name;
    }

    /** The only files an export writes: the desktop's three names. */
    public static boolean exportName(String name) {
        return "script_intro.txt".equals(name) || "narration.txt".equals(name) || "script_outro.txt".equals(name);
    }

    /** Writes text as UTF-8 through a .part file, so a crash never leaves half a film. */
    static void write(File f, String text) throws IOException {
        File dir = f.getParentFile();
        if (dir != null && !dir.isDirectory() && !dir.mkdirs()) throw new IOException("cannot make " + dir);
        File part = new File(f.getPath() + ".part");
        try (FileOutputStream o = new FileOutputStream(part)) { o.write(String.valueOf(text).getBytes(StandardCharsets.UTF_8)); }
        if (f.exists() && !f.delete()) throw new IOException("cannot replace " + f);
        if (!part.renameTo(f)) throw new IOException("cannot rename " + part);
    }

    static String read(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int k;
            while ((k = in.read(buf)) > 0) b.write(buf, 0, k);
            return new String(b.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** Saves a film's JSON as films/<id>.json under root. Returns the path. */
    public static String save(File root, String id, String json) {
        String n = safeId(id);
        if (n == null) return "error:bad id";
        File f = new File(new File(root, "films"), n + ".json");
        try { write(f, json); return f.getPath(); } catch (IOException e) { return "error:" + Made.why(e); }
    }

    /** The film's JSON, or "" when there is none. */
    public static String load(File root, String id) {
        String n = safeId(id);
        if (n == null) return "error:bad id";
        File f = new File(new File(root, "films"), n + ".json");
        if (!f.isFile()) return "";
        try { return read(f); } catch (IOException e) { return "error:" + e.getMessage(); }
    }

    /** The saved films' ids as a JSON array, sorted. Ids are safe, so they need no escaping. */
    public static String list(File root) {
        File[] fs = new File(root, "films").listFiles();
        List<String> ids = new ArrayList<>();
        if (fs != null) for (File f : fs) {
            String n = f.getName();
            if (f.isFile() && n.endsWith(".json") && safeId(n.substring(0, n.length() - 5)) != null) ids.add(n.substring(0, n.length() - 5));
        }
        Collections.sort(ids);
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < ids.size(); i++) b.append(i == 0 ? "" : ",").append('"').append(ids.get(i)).append('"');
        return b.append(']').toString();
    }

    // ---- 0.16: the film's music, one track, picked by him on the Write page (MainActivity copies it here) ----

    /** films/<id>/music/track, or null for a bad id. The name he picked is in name.txt next to it. */
    public static File musicFile(File root, String id) {
        String n = safeId(id);
        return n == null ? null : new File(new File(new File(new File(root, "films"), n), "music"), "track");
    }

    /** The picked music's name, or "" when the film has none. */
    public static String musicName(File root, String id) {
        File f = musicFile(root, id);
        if (f == null || !f.isFile()) return "";
        File t = new File(f.getParentFile(), "name.txt");
        try { return t.isFile() ? new String(java.nio.file.Files.readAllBytes(t.toPath()), StandardCharsets.UTF_8).trim() : "music"; }
        catch (IOException e) { return "music"; }
    }

    public static void musicSetName(File root, String id, String name) throws IOException {
        File f = musicFile(root, id);
        if (f == null) throw new IOException("bad id");
        f.getParentFile().mkdirs();
        String n = name == null || name.trim().isEmpty() ? "music" : name.trim();
        java.nio.file.Files.write(new File(f.getParentFile(), "name.txt").toPath(), n.getBytes(StandardCharsets.UTF_8));
    }

    /** Deletes the film's music and its name. "ok" also when there was none. */
    public static String musicRemove(File root, String id) {
        File f = musicFile(root, id);
        if (f == null) return "error:bad id";
        File t = new File(f.getParentFile(), "name.txt");
        if (f.exists() && !f.delete()) return "error:cannot delete";
        t.delete();
        return "ok";
    }

    // ---- 0.58 (his ask): a new film starts with the last music and the last cover picture he chose, in whichever film.
    // last-music.txt / last-cover.txt hold that film's id; "-" when his last word was No music / No cover. ----

    static final String MUSIC = "music", COVER = "cover";
    /** 0.66: films/kept/ holds the last music and cover of a film that was deleted; no kept.json, so it is no film. */
    static final String KEPT = "kept";

    /** Remembers his choice: this film's music or cover (id), or none (id null). */
    public static void setLast(File root, String what, String id) throws IOException {
        write(new File(root, "last-" + what + ".txt"), safeId(id) == null ? "-" : id);
        if (!KEPT.equals(id)) erase(kept(root, what, KEPT).getParentFile());   // 0.66: chosen anew, the kept one is not needed
    }

    private static File kept(File root, String what, String id) {
        return MUSIC.equals(what) ? musicFile(root, id) : Photos.file(root, id, Cover.KEY);
    }

    /** The film whose music or cover he chose last, or null. Nothing remembered yet (films made before 0.58): the newest file. */
    static String last(File root, String what) {
        File t = new File(root, "last-" + what + ".txt");
        if (t.isFile()) {
            try { String id = safeId(read(t).trim()); File f = id == null || id.equals("-") ? null : kept(root, what, id); return f != null && f.length() > 0 ? id : null; }
            catch (IOException e) { return null; }
        }
        String best = null; long when = -1;
        for (Object o : Json.list(Json.parse(list(root)))) {
            String id = Json.str(o); File f = kept(root, what, id);
            if (f == null || f.length() == 0 || f.lastModified() <= when) continue;
            if (COVER.equals(what)) {   // a cover switched off leaves its picture behind: only a film that shows it counts
                try { if (!Boolean.TRUE.equals(Json.obj(Json.parse(load(root, id))).get("cover"))) continue; } catch (RuntimeException e) { continue; }
            }
            best = id; when = f.lastModified();
        }
        return best;
    }

    private static void copy(File from, File to) throws IOException {
        File dir = to.getParentFile(), part = new File(to.getPath() + ".part");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("cannot make " + dir);
        java.nio.file.Files.copy(from.toPath(), part.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        if (to.exists() && !to.delete()) throw new IOException("cannot replace " + to);
        if (!part.renameTo(to)) throw new IOException("cannot rename " + part);
    }

    /** Gives a new film its own copy of the last music and cover. Returns what it got: "music", "cover", "music cover" or "". */
    public static String inherit(File root, String id) {
        if (safeId(id) == null) return "error:bad id";
        StringBuilder got = new StringBuilder();
        for (String what : new String[] { MUSIC, COVER }) {
            String from = last(root, what);
            if (from == null || from.equals(id)) continue;
            try {
                copy(kept(root, what, from), kept(root, what, id));
                if (MUSIC.equals(what)) musicSetName(root, id, musicName(root, from));
                got.append(got.length() > 0 ? " " : "").append(what);
            } catch (IOException e) { return "error:" + e.getMessage(); }
        }
        return got.toString();
    }

    /** Deletes a file, or a folder with all in it. False when something of it stays. */
    private static boolean erase(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) erase(x);
        return !f.exists() || f.delete();
    }

    /**
     * Deletes a film with all it has in the app (0.66; before, only its text went): films/<id>/ (takes, slides, photos, music),
     * the app's copy of the finished film, and films/<id>.json last, so that a delete that fails leaves the film in the list
     * to be deleted again. The film in the gallery is his and stays. The last music and cover he chose move to films/kept/,
     * for the next new film. "ok" also when there was no film.
     */
    public static String remove(File root, String id) {
        String n = safeId(id);
        if (n == null) return "error:bad id";
        File films = new File(root, "films"), f = new File(films, n + ".json");
        if (f.isFile()) Made.get(root, n);   // a finished film from before 0.60 still has its title's name: it becomes this film's
        for (String what : new String[] { MUSIC, COVER }) {
            if (!n.equals(last(root, what))) continue;
            // moved, not copied: he deletes a film when the phone is full. If it fails the next film starts without it, no more.
            File to = kept(root, what, KEPT), dir = to.getParentFile();
            String name = musicName(root, n);
            erase(dir);
            if (!dir.mkdirs() || !kept(root, what, n).renameTo(to)) continue;
            try { if (MUSIC.equals(what)) musicSetName(root, KEPT, name); setLast(root, what, KEPT); } catch (IOException ignored) {}
        }
        if (!erase(new File(films, n)) || !erase(Made.file(root, n)) || !erase(f)) return "error:cannot delete all of it";
        return "ok";
    }

    private static long size(File f) {
        File[] in = f.listFiles();
        if (in == null) return f.length();
        long n = 0; for (File x : in) n += size(x);
        return n;
    }

    /** No such film: neither its text nor a save that was cut off. */
    private static boolean noFilm(File films, String id) { return !new File(films, id + ".json").exists() && !new File(films, id + ".json.part").exists(); }

    /**
     * 0.67 (his "Yes"): once, at the app's start, before a page can save: removes what films deleted before 0.66 left behind:
     * films/<id>/ and made/<id>.mp4 of an id that is no film any more. A finished film from before 0.60 carries a title, not an
     * id, and he may have renamed its film: it goes only when it is older than every film there is. Returns "" or, when
     * something went, {"films": how many, "bytes": how much}.
     */
    public static String clean(File root) {
        File films = new File(root, "films"), did = new File(root, "cleaned.txt");
        if (did.exists()) return "";
        java.util.Set<String> gone = new java.util.TreeSet<>();
        List<File> old = new ArrayList<>();
        File[] ds = films.listFiles(), ms = new File(root, "made").listFiles();
        if (ds != null) for (File d : ds) if (d.isDirectory() && !d.getName().equals(KEPT) && safeId(d.getName()) != null && noFilm(films, d.getName())) gone.add(d.getName());
        long first = Long.MAX_VALUE;   // when the oldest film in the list was begun; 0 when one of them does not say
        for (Object o : Json.list(Json.parse(list(root)))) {
            long at = 0;
            try { at = java.time.Instant.parse(Json.str(Json.obj(Json.parse(load(root, Json.str(o)))), "created")).toEpochMilli(); } catch (RuntimeException ignored) {}
            first = Math.min(first, at);
        }
        if (ms != null) for (File m : ms) {
            String n = m.getName(), id = n.endsWith(".mp4") ? n.substring(0, n.length() - 4) : null;
            if (id == null || !m.isFile()) continue;
            if (safeId(id) != null && !noFilm(films, id)) continue;                           // a film's own
            if (gone.contains(id) || id.matches("f[a-z0-9]{9,}")) gone.add(id);
            else if (m.lastModified() < first) old.add(m);
        }
        int n = 0; long bytes = size(films) + size(new File(root, "made"));
        for (String id : gone) if ("ok".equals(remove(root, id))) n++;
        for (File m : old) if (m.delete()) n++;
        bytes -= size(films) + size(new File(root, "made"));   // really freed: a last music moved to films/kept/ is still there
        try { write(did, n + " films, " + bytes + " B"); } catch (IOException ignored) {}
        return n == 0 ? "" : "{\"films\":" + n + ",\"bytes\":" + bytes + "}";
    }

    /**
     * Writes one of the desktop's files into export/<folder>/. Empty text removes that file instead
     * (an intro taken out of the film must not leave its old script_intro.txt behind). Returns the folder's path.
     */
    public static String exportFile(File root, String folder, String name, String text) {
        String d = safeFolder(folder);
        if (d == null) return "error:bad folder";
        if (!exportName(name)) return "error:bad file name";
        File dir = new File(new File(root, "export"), d);
        File f = new File(dir, name);
        try {
            if (text == null || text.isEmpty()) {
                if (f.exists() && !f.delete()) return "error:cannot delete " + name;
                return dir.getPath();
            }
            write(f, text);
            return dir.getPath();
        } catch (IOException e) { return "error:" + e.getMessage(); }
    }
}
