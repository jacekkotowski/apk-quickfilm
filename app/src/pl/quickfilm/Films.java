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
        try { write(f, json); return f.getPath(); } catch (IOException e) { return "error:" + e.getMessage(); }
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

    /** Deletes films/<id>.json. "ok" also when it was not there. */
    public static String remove(File root, String id) {
        String n = safeId(id);
        if (n == null) return "error:bad id";
        File f = new File(new File(root, "films"), n + ".json");
        if (f.exists() && !f.delete()) return "error:cannot delete";
        return "ok";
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
