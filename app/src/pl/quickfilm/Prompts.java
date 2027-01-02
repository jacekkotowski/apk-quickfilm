package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/**
 * The prompts pack: the APK's copy (assets/prompts/) and his own version (filesDir/prompts/<name>). No Android imports.
 * The rule: a saved version of his wins; with none, the APK's copy. Restoring deletes his version.
 */
final class Prompts {
    private Prompts() {}

    static final String[] NAMES = {"write.md", "cut.md", "evidence.md", "columns.md", "youtube.md", "scene.md", "fill.md", "notes.md"};   // 0.40: scene.md, the Slides button; 0.65: fill.md, "Fill it for me"; 0.75: notes.md, the title and the notes for YouTube
    static final String SCHEMA = "answer.schema.json";

    /** Reads a file of the APK's prompts folder. */
    interface Apk { String read(String name) throws IOException; }

    static boolean valid(String name) {
        for (String n : NAMES) if (n.equals(name)) return true;
        return false;
    }

    /** "write" and "write.md" both mean write.md; null when it is not one of NAMES. */
    static String fileName(String task) {
        if (task == null) return null;
        String n = task.endsWith(".md") ? task : task + ".md";
        return valid(n) ? n : null;
    }

    static File mine(File filesDir, String name) { return new File(new File(filesDir, "prompts"), name); }

    static boolean overridden(File filesDir, String name) {
        File f = mine(filesDir, name);
        return valid(name) && f.isFile() && f.length() > 0;
    }

    /** His version if he saved one, else the APK's copy. */
    static String get(File filesDir, String name, Apk apk) throws IOException {
        if (!valid(name)) throw new IOException("no such prompt: " + name);
        if (overridden(filesDir, name)) return new String(Files.readAllBytes(mine(filesDir, name).toPath()), StandardCharsets.UTF_8);
        return apk.read(name);
    }

    /** Stores his version. An empty prompt is refused (restore the original instead). */
    static void save(File filesDir, String name, String text) throws IOException {
        if (!valid(name)) throw new IOException("no such prompt: " + name);
        if (text == null || text.trim().isEmpty()) throw new IOException("the prompt is empty; use Restore original instead");
        File f = mine(filesDir, name);
        f.getParentFile().mkdirs();
        File tmp = new File(f.getPath() + ".tmp");
        Files.write(tmp.toPath(), text.getBytes(StandardCharsets.UTF_8));
        Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING);
    }

    /** Deletes his version, so the APK's copy is used again. */
    static void reset(File filesDir, String name) throws IOException {
        if (!valid(name)) throw new IOException("no such prompt: " + name);
        File f = mine(filesDir, name);
        if (f.exists() && !f.delete()) throw new IOException("cannot delete " + f.getName());
    }
}
