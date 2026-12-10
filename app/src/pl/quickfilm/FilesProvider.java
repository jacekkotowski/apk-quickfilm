package pl.quickfilm;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Hands the files of the results folder to the app picked in the share sheet, and capture.jpg to the camera app (0.21). */
public class FilesProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    private File file(Uri u) throws FileNotFoundException {
        if ("capture.jpg".equals(u.getLastPathSegment())) return MainActivity.captureFile(getContext()); // 0.21: the camera app writes here
        File f = new File(MainActivity.resultsDir(getContext()), new File(u.getLastPathSegment()).getName());
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }
    @Override public ParcelFileDescriptor openFile(Uri u, String m) throws FileNotFoundException {
        if ("capture.jpg".equals(u.getLastPathSegment()) && m != null && m.contains("w"))
            return ParcelFileDescriptor.open(MainActivity.captureFile(getContext()), ParcelFileDescriptor.parseMode(m.contains("a") ? m : "rwt"));
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try { File f = file(u); c.addRow(new Object[]{f.getName(), f.length()}); } catch (FileNotFoundException ignored) {}
        return c;
    }
    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".json") ? "application/json" : n.endsWith(".png") ? "image/png" : n.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
