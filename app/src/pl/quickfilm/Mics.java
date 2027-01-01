package pl.quickfilm;

/**
 * 0.74: the microphone by name. Android chooses it (docs/tech/android-microphone.md in ai-film-lab-v2); the app says which one.
 * The numbers are android.media.AudioDeviceInfo's TYPE_ constants, so that this is tested on the PC.
 */
final class Mics {
    private Mics() {}
    static final int WIRED = 3, BLUETOOTH = 7, USB_DEVICE = 11, USB_ACCESSORY = 12, OWN = 15, USB_HEADSET = 22, BLE = 26;

    static boolean own(int type) { return type == OWN; }
    /** Android's order for the source the Recorder asks for: wired, USB headset, USB device, Bluetooth LE; 0 = not a microphone it takes by itself. */
    static int rank(int type) {
        return type == WIRED ? 5 : type == USB_HEADSET ? 4 : type == USB_DEVICE || type == USB_ACCESSORY ? 3 : type == BLE ? 2 : 0;
    }
    /** "USB-Audio - Saramonic Blink" -> "Saramonic Blink"; a device without a name of its own is named by its plug. */
    static String name(int type, CharSequence product) {
        String p = product == null ? "" : product.toString().trim().replaceFirst("(?i)^USB-?Audio\\s*-\\s*", "").trim();
        String plug = own(type) ? "the phone's own" : type == USB_DEVICE || type == USB_ACCESSORY || type == USB_HEADSET ? "USB" : type == WIRED ? "headset" : type == BLUETOOTH || type == BLE ? "Bluetooth" : "another one";
        if (own(type) || type == WIRED || p.isEmpty()) return plug;   // these carry the phone's name, not their own
        return p.toLowerCase(java.util.Locale.ROOT).contains(plug.toLowerCase(java.util.Locale.ROOT)) ? p : p + " (" + plug + ")";
    }
    /** Of the devices plugged in the one Android will take, as an index; -1: only the phone's own. */
    static int outside(int[] types) {
        int best = -1;
        for (int i = 0; i < types.length; i++) if (rank(types[i]) > (best < 0 ? 0 : rank(types[best]))) best = i;
        return best;
    }
}
