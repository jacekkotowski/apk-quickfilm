// TinyASR (0.72, in place of Whisper base): when each of his words is said. The English model and Silero VAD from
// third_party/tinyasr-c2e03f2 (github.com/dkaraush/tinyasr at c2e03f2, Apache 2.0), file mode, beam 4, his text as the context.
// Asr.java lays his own text on the words it hears (Align.java). One handle, opened once; one take at a time.
#define _GNU_SOURCE
#include <jni.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tinyasr.h"

// The phone's big cores (cpu_capacity within 10 % of the largest), as tinyasr.h recommends: the calling thread is pinned there and
// tinyasr's own threads follow it. Returns how many (0: unknown, nothing pinned).
static int pin_big(void) {
    int cap[CPU_SETSIZE], n = 0, max = 0, big = 0;
    for (; n < CPU_SETSIZE; n++) {
        char p[64]; snprintf(p, sizeof p, "/sys/devices/system/cpu/cpu%d/cpu_capacity", n);
        FILE *f = fopen(p, "r"); if (!f) break;
        if (fscanf(f, "%d", &cap[n]) != 1) cap[n] = 0; fclose(f);
        if (cap[n] > max) max = cap[n];
    }
    cpu_set_t set; CPU_ZERO(&set);
    for (int i = 0; i < n; i++) if (max > 0 && cap[i] * 10 >= max * 9) { CPU_SET(i, &set); big++; }
    if (big > 0) sched_setaffinity(0, sizeof set, &set);
    return big;
}

static char *str(JNIEnv *e, jstring s) {
    if (!s) return NULL;
    const char *c = (*e)->GetStringUTFChars(e, s, 0); char *d = strdup(c); (*e)->ReleaseStringUTFChars(e, s, c); return d;
}

JNIEXPORT jlong JNICALL Java_pl_quickfilm_Asr_open(JNIEnv *e, jclass c, jstring jen, jstring jvad) {
    char *en = str(e, jen), *vad = str(e, jvad), err[512];
    tinyasr_models *m = tinyasr_load_file(en, vad, err, sizeof err);
    int big = pin_big();
    if (m) tinyasr_set_threads(m, big > 0 ? (big < 4 ? big : 4) : 2);
    free(en); free(vad);
    return (jlong)(intptr_t) m;
}

// The words of 16 kHz sound as tinyasr's JSON arrays ([{"text":..,"start":..,"end":..}, ...][...]).
JNIEXPORT jbyteArray JNICALL Java_pl_quickfilm_Asr_words(JNIEnv *e, jclass c, jlong jm, jfloatArray jpcm, jint n, jstring jtext) {
    tinyasr_models *m = (tinyasr_models *)(intptr_t) jm; if (!m) return NULL;
    pin_big();
    char err[256], *text = str(e, jtext);
    tinyasr_file *f = tinyasr_file_new(m, "en", 4, err, sizeof err);
    if (!f) { free(text); return NULL; }
    if (text && *text) tinyasr_file_set_context(f, NULL, text, NULL, 0);
    float *x = (*e)->GetFloatArrayElements(e, jpcm, 0);
    size_t cap = 4096, len = 0; char *out = malloc(cap);
    for (int i = 0; i < n + 16000; i += 16000) { // a second at a time, then finish
        if (i < n) tinyasr_file_push(f, x + i, n - i < 16000 ? n - i : 16000); else tinyasr_file_finish(f);
        const char *j;
        while ((j = tinyasr_file_next(f))) { size_t k = strlen(j); while (len + k + 1 > cap) { cap *= 2; out = realloc(out, cap); } memcpy(out + len, j, k); len += k; }
    }
    tinyasr_file_free(f); free(text);
    (*e)->ReleaseFloatArrayElements(e, jpcm, x, JNI_ABORT);
    jbyteArray r = (*e)->NewByteArray(e, len); (*e)->SetByteArrayRegion(e, r, 0, len, (const jbyte *) out); free(out);
    return r;
}
