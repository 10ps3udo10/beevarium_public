/* Passerelle JNI entre TinyAsr.kt et libtinyasr (GPL-3.0), compilee par scripts/linux/fetch_modele_dictee.sh.
 * Une dictee = un modele et une session, utilises par un seul fil (celui qui appelle `ouvrir`). */
#define _GNU_SOURCE
#include <android/asset_manager_jni.h>
#include <jni.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tinyasr.h"

typedef struct { tinyasr_models *modele; tinyasr_session *session; } dictee;

/* Attache le fil appelant aux coeurs rapides (recommandation de tinyasr.h) ; renvoie leur nombre, 0 si inconnu. */
static int coeurs_rapides(void) {
  int cap[CPU_SETSIZE], n = 0, max = 0, rapides = 0;
  for (; n < CPU_SETSIZE; n++) {
    char chemin[64];
    snprintf(chemin, sizeof chemin, "/sys/devices/system/cpu/cpu%d/cpu_capacity", n);
    FILE *f = fopen(chemin, "r");
    if (f == NULL) break;
    if (fscanf(f, "%d", &cap[n]) != 1) cap[n] = 0;
    fclose(f);
    if (cap[n] > max) max = cap[n];
  }
  cpu_set_t ens;
  CPU_ZERO(&ens);
  for (int i = 0; i < n; i++) if (max > 0 && cap[i] * 10 >= max * 9) { CPU_SET(i, &ens); rapides++; }
  if (rapides > 0) sched_setaffinity(0, sizeof ens, &ens);
  return rapides;
}

static jlong echec(JNIEnv *env, const char *message) {
  jclass c = (*env)->FindClass(env, "java/lang/IllegalStateException");
  if (c != NULL) (*env)->ThrowNew(env, c, message);
  return 0;
}

/* UTF-8 standard en byte[] : NewStringUTF attend de l'UTF-8 « modifie ». */
static jbyteArray octets(JNIEnv *env, const char *s) {
  if (s == NULL) s = "[]";
  jsize n = (jsize)strlen(s);
  jbyteArray r = (*env)->NewByteArray(env, n);
  if (r != NULL) (*env)->SetByteArrayRegion(env, r, 0, n, (const jbyte *)s);
  return r;
}

JNIEXPORT jlong JNICALL Java_fr_beevarium_app_TinyAsr_ouvrir(JNIEnv *env, jobject moi, jobject assets, jstring jmodele,
                                                            jstring jvad, jbyteArray jlexique) {
  (void)moi;
  AAssetManager *am = AAssetManager_fromJava(env, assets);
  const char *chemin_modele = (*env)->GetStringUTFChars(env, jmodele, NULL);
  const char *chemin_vad = (*env)->GetStringUTFChars(env, jvad, NULL);
  /* Fichiers non compresses dans l'APK (noCompress) : lus en place, sans copie sur le disque. */
  AAsset *am1 = chemin_modele ? AAssetManager_open(am, chemin_modele, AASSET_MODE_BUFFER) : NULL;
  AAsset *am2 = chemin_vad ? AAssetManager_open(am, chemin_vad, AASSET_MODE_BUFFER) : NULL;
  if (chemin_modele) (*env)->ReleaseStringUTFChars(env, jmodele, chemin_modele);
  if (chemin_vad) (*env)->ReleaseStringUTFChars(env, jvad, chemin_vad);
  const void *b1 = am1 ? AAsset_getBuffer(am1) : NULL, *b2 = am2 ? AAsset_getBuffer(am2) : NULL;
  char err[512] = "modele illisible";
  dictee *d = calloc(1, sizeof *d);
  if (d != NULL && b1 != NULL && b2 != NULL)
    d->modele = tinyasr_load(b1, AAsset_getLength(am1), b2, AAsset_getLength(am2), err, sizeof err);
  if (am1) AAsset_close(am1);
  if (am2) AAsset_close(am2);
  if (d == NULL || d->modele == NULL) { free(d); return echec(env, err); }

  int rapides = coeurs_rapides();
  tinyasr_set_threads(d->modele, rapides > 0 ? (rapides > 4 ? 4 : rapides) : 1);
  d->session = tinyasr_session_new(d->modele, "fr", NULL, 0, 0, err, sizeof err);
  if (d->session == NULL) { tinyasr_free(d->modele); free(d); return echec(env, err); }

  jsize n = jlexique ? (*env)->GetArrayLength(env, jlexique) : 0;
  char *lexique = n > 0 ? calloc((size_t)n + 1, 1) : NULL;
  if (lexique != NULL) {
    (*env)->GetByteArrayRegion(env, jlexique, 0, n, (jbyte *)lexique);
    /* Passe en « titre » (priorite maximale), poids par defaut : un poids plus fort degrade le resultat (essai 2026-12-22). */
    tinyasr_session_set_context(d->session, lexique, NULL, NULL, 0);
    free(lexique);
  }
  return (jlong)(intptr_t)d;
}

JNIEXPORT jbyteArray JNICALL Java_fr_beevarium_app_TinyAsr_pousser(JNIEnv *env, jobject moi, jlong h, jshortArray jpcm) {
  (void)moi;
  dictee *d = (dictee *)(intptr_t)h;
  short s[1600];
  float f[1600];
  jsize n = (*env)->GetArrayLength(env, jpcm);
  if (d == NULL || n > 1600) { echec(env, "bloc audio invalide"); return NULL; }
  (*env)->GetShortArrayRegion(env, jpcm, 0, n, s);
  for (jsize i = 0; i < n; i++) f[i] = (float)s[i] / 32768.0f;
  return octets(env, tinyasr_session_push(d->session, f, (size_t)n));
}

JNIEXPORT jbyteArray JNICALL Java_fr_beevarium_app_TinyAsr_terminer(JNIEnv *env, jobject moi, jlong h) {
  (void)moi;
  dictee *d = (dictee *)(intptr_t)h;
  return octets(env, d ? tinyasr_session_finish(d->session) : NULL);
}

JNIEXPORT void JNICALL Java_fr_beevarium_app_TinyAsr_liberer(JNIEnv *env, jobject moi, jlong h) {
  (void)env; (void)moi;
  dictee *d = (dictee *)(intptr_t)h;
  if (d == NULL) return;
  tinyasr_session_free(d->session);
  tinyasr_free(d->modele);
  free(d);
}
