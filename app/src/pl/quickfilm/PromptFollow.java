package pl.quickfilm;

/**
 * Should the prompter be moving right now? The desktop booth's VoiceFollow (ai-film-lab-v2 film/ffilm/booth.py,
 * class VoiceFollow, line 336), number for number: talking is SPEAKING_ABOVE_ROOM_DB = 12 dB above the quietest
 * level heard in this take (line 97); the words keep moving KEEP_MOVING_SECONDS = 0.8 s after (line 101); a level at
 * or under NO_READING = -100 is "no reading yet" (line 105). Until it has heard both the room and something 12 dB
 * louder it answers yes, so the words never refuse to start. One per take. No Android imports.
 */
final class PromptFollow {
    static final double SPEAKING_ABOVE_ROOM_DB = 12.0, KEEP_MOVING_SECONDS = 0.8, NO_READING = -100.0;
    double room = Double.NaN, loudest = Double.NaN;
    private double lastVoice = Double.NaN;

    /** level: the 400 ms level in dB; now: seconds. */
    boolean update(double level, double now) {
        if (level <= NO_READING) return true;
        room = Double.isNaN(room) ? level : Math.min(room, level);
        loudest = Double.isNaN(loudest) ? level : Math.max(loudest, level);
        if (loudest - room < SPEAKING_ABOVE_ROOM_DB) return true;
        if (level >= room + SPEAKING_ABOVE_ROOM_DB) lastVoice = now;
        return !Double.isNaN(lastVoice) && now - lastVoice <= KEEP_MOVING_SECONDS;
    }

    /** True once the room and a voice 12 dB above it have both been heard. */
    boolean knowsRoom() { return !Double.isNaN(room) && loudest - room >= SPEAKING_ABOVE_ROOM_DB; }
}
