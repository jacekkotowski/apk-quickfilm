package pl.quickfilm;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/**
 * The live Gemini test's Java half (tests/live/ask.sh): the app's own request and answer code, so what goes to Gemini and
 * what the page gets back is exactly what the phone sends and reads (MainActivity.geminiAsk).
 *   request <task> <prompt.md> <input.txt>            -> the request JSON on stdout
 *   answer  <task> <input.txt> <reply.json> <http code> -> the answer as the page reads it, or "error:<message>"
 */
public class Live {
    static String read(String p) throws Exception { return new String(Files.readAllBytes(Paths.get(p)), StandardCharsets.UTF_8); }

    public static void main(String[] a) throws Exception {
        String task = a[1];
        if (a[0].equals("request")) {
            String prompt = read(a[2]), in = read(a[3]);
            System.out.print(task.equals("fill") || task.equals("notes") ? Gemini.fillRequest(prompt, in) : task.equals("scene") ? Gemini.sceneRequest(prompt, in) : task.equals("write") ? Gemini.writeRequest(prompt, in) : Gemini.appRequest(prompt, in));
            return;
        }
        String in = read(a[2]), body = read(a[3]);
        try {
            String text = Gemini.replyText(Integer.parseInt(a[4]), body, Gemini.DEFAULT_MODEL);
            System.out.print(task.equals("fill") || task.equals("notes") ? Gemini.fillAnswer(text) : task.equals("scene") ? Gemini.sceneAnswer(text, in) : task.equals("write") ? Gemini.writeAnswer(text, in) : Gemini.appAnswer(text, in));
        } catch (Gemini.GeminiException e) { System.out.print("error:" + e.getMessage()); }
    }
}
