#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tinyasr.h"
static void drain(tinyasr_file *f) { const char *j; while ((j = tinyasr_file_next(f)) != NULL) printf("%s\n", j); }
int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "usage: run model.tzf vad.onnx audio.f32 [context]\n"); return 2; }
  char err[512] = {0};
  tinyasr_models *m = tinyasr_load_file(argv[1], argv[2], err, sizeof err);
  if (!m) { fprintf(stderr, "load: %s\n", err); return 1; }
  tinyasr_set_threads(m, 2);
  FILE *fp = fopen(argv[3], "rb"); fseek(fp, 0, SEEK_END); long n = ftell(fp) / 4; fseek(fp, 0, SEEK_SET);
  float *pcm = malloc(n * 4); fread(pcm, 4, n, fp); fclose(fp);
  tinyasr_file *f = tinyasr_file_new(m, "fr", 0, err, sizeof err);
  if (!f) { fprintf(stderr, "file: %s\n", err); return 1; }
  if (argc > 4) tinyasr_file_set_context(f, argc > 6 ? argv[4] : NULL, argv[4], NULL, argc > 5 ? atof(argv[5]) : 0);
  for (long i = 0; i < n; i += 16000) { long k = n - i < 16000 ? n - i : 16000; tinyasr_file_push(f, pcm + i, k); drain(f); }
  tinyasr_file_finish(f); drain(f);
  tinyasr_file_free(f); tinyasr_free(m); return 0;
}
