package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Map;

/**
 * 0.60: the finished film stays with its film. The app's own copy is made/<film id>.mp4 (by the id, so that two films with
 * the same title never show each other's), and films/<film id>/made.json says what is known about it: {"file", "name" (its
 * name in the gallery), "where", "uri" (the gallery's address of it), "refused" (0.62: why the gallery has it not, then
 * "where" and "uri" are ""), "seconds", "bytes", "at" (ms since 1970), "notes"}.
 * The Write page reads it, so the film can be watched and shared after its page was left. No Android imports.
 */
final class Made {
    private Made() {}

    /** The app's own copy of this film, or null for a bad id. */
    static File file(File root, String id) { String n = Films.safeId(id); return n == null ? null : new File(new File(root, "made"), n + ".mp4"); }

    private static File info(File root, String id) { String n = Films.safeId(id); return n == null ? null : new File(new File(new File(root, "films"), n), "made.json"); }

    /** The film's name in the gallery: its title when a file may be called so, else "QuickFilm". */
    static String name(String title) { String t = Films.safeFolder(title == null ? "" : title.trim()); return (t == null ? "QuickFilm" : t) + ".mp4"; }

    /** Remembers a finished film. `json` is the whole made.json. */
    static void keep(File root, String id, String json) throws IOException {
        File f = info(root, id);
        if (f == null) throw new IOException("bad film");
        Films.write(f, json);
    }

    /** The phone's gallery (MainActivity.toMovies). */
    interface Gallery {
        /** Copies the film there under this name; returns {its address there, what it is called there}. When it fails nothing of it stays there. */
        String[] put(File film, String name) throws IOException;
    }

    /**
     * 0.62: puts a finished film into the gallery under `name`, and when the gallery refuses it, under that name with the day
     * and time. Android gives up after 32 films of one name (every film without a title is "Untitled film"), and it does not
     * overwrite one it still lists though its file is gone. A copy that fails (IOException) is not tried again: another name
     * makes no room.
     */
    static String[] toGallery(File film, String name, String stamp, Gallery g) throws IOException {
        try { return g.put(film, name); }
        catch (RuntimeException e) { return g.put(film, name.substring(0, name.length() - ".mp4".length()) + " " + stamp + ".mp4"); }
    }

    /**
     * 0.62: a finished film is finished, whatever the gallery says: it is remembered first, then put there. Until 0.61 a film
     * the gallery refused was "not made", though it was. Returns its name in the gallery, or "" and made.json says why.
     */
    static String publish(File root, String id, String name, String stamp, double seconds, long at, List<String> notes, Gallery g) throws IOException {
        File f = file(root, id);
        if (f == null) throw new IOException("bad film");
        keep(root, id, json(id, name, "", "", "the app was closed meanwhile", seconds, f.length(), at, notes));
        try {
            String[] got = toGallery(f, name, stamp, g);
            keep(root, id, json(id, got[1], "Movies/QuickFilm/" + got[1], got[0], "", seconds, f.length(), at, notes));
            return got[1];
        } catch (IOException | RuntimeException e) {
            keep(root, id, json(id, name, "", "", why(e), seconds, f.length(), at, notes));
            return "";
        }
    }

    /** What went wrong, in words. */
    static String why(Exception e) {
        String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
        return m.contains("ENOSPC") || m.contains("No space left") || m.contains("disk is full") ? "the phone is full" : m;
    }

    /** made.json of a film whose file is still there, else "". A film made before 0.60 is taken over first (adopt). */
    static String get(File root, String id) {
        File f = file(root, id), i = info(root, id);
        if (f == null) return "";
        try {
            if (!i.isFile() && !adopt(root, id)) return "";
            return f.length() > 0 ? Films.read(i) : "";
        } catch (IOException e) { return ""; }
    }

    /**
     * Until 0.59 the app's copy was made/<title>.mp4. It becomes this film's when this is the only film with that title and
     * was there before the file was made (another film may have had the title then). True when it was taken over.
     */
    private static boolean adopt(File root, String id) throws IOException {
        String mine = null, made = ""; int same = 0;
        for (Object o : Json.list(Json.parse(Films.list(root)))) if (Json.str(o).equals(id)) {
            Map<String, Object> m = film(root, id);
            mine = Films.safeFolder(Json.str(m, "title").trim()); made = Json.str(m, "created");
        }
        if (mine == null) return false;
        File old = new File(new File(root, "made"), mine + ".mp4"), now = file(root, id);
        long at = old.lastModified();
        try { if (!old.isFile() || at < java.time.Instant.parse(made).toEpochMilli()) return false; } catch (java.time.DateTimeException e) { return false; }
        for (Object o : Json.list(Json.parse(Films.list(root)))) if (mine.equals(Films.safeFolder(Json.str(film(root, Json.str(o)), "title").trim()))) same++;
        if (same != 1 || !old.renameTo(now)) return false;
        keep(root, id, json(id, mine + ".mp4", "Movies/QuickFilm/" + mine + ".mp4", "", 0, now.length(), at, new java.util.ArrayList<>()));
        return true;
    }

    private static Map<String, Object> film(File root, String id) {
        try { return Json.obj(Json.parse(Films.load(root, id))); } catch (RuntimeException e) { return null; }
    }

    /** made.json's text. notes: what was said about the film (sentences). */
    static String json(String id, String name, String where, String uri, double seconds, long bytes, long at, List<String> notes) { return json(id, name, where, uri, "", seconds, bytes, at, notes); }

    static String json(String id, String name, String where, String uri, String refused, double seconds, long bytes, long at, List<String> notes) {
        StringBuilder b = new StringBuilder("{\"file\":\"made/").append(id).append(".mp4\",\"name\":").append(quote(name)).append(",\"where\":").append(quote(where)).append(",\"uri\":").append(quote(uri)).append(",\"refused\":").append(quote(refused))
            .append(",\"seconds\":").append(String.format(java.util.Locale.ROOT, "%.1f", seconds)).append(",\"bytes\":").append(bytes).append(",\"at\":").append(at).append(",\"notes\":[");
        for (int i = 0; i < notes.size(); i++) b.append(i == 0 ? "" : ",").append(quote(notes.get(i)));
        return b.append("]}").toString();
    }

    /** A JSON string. */
    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : String.valueOf(s == null ? "" : s).toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029) b.append(String.format(java.util.Locale.ROOT, "\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
