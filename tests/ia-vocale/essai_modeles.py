import glob, os, re, sys, time, json, subprocess, tempfile, unicodedata
import numpy as np, soundfile as sf, sherpa_onnx, jiwer
from num2words import num2words

REF, WAV, M = sys.argv[1], sys.argv[2], sys.argv[3]
refs = {}
cur = None
for line in open(REF, encoding="utf-8"):
    m = re.match(r"## (\d\d)", line)
    if m: cur = m.group(1); continue
    if cur and line.strip() and cur not in refs: refs[cur] = line.strip()

def norm(t):
    t = t.lower().replace("’", "'").replace("œ", "oe")
    t = re.sub(r"(\d+)\s*%", r"\1 pour cent", t)
    t = re.sub(r"(\d+)\s*/\s*(\d+)", r"\1 sur \2", t)
    t = re.sub(r"([a-z])(\d)", r"\1 \2", t)
    t = re.sub(r"\d+([.,]\d+)?", lambda m: " " + num2words(float(m.group(0).replace(",", ".")) if m.group(1) else int(m.group(0)), lang="fr") + " ", t)
    t = unicodedata.normalize("NFD", t)
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = re.sub(r"[-']", " ", t)
    t = re.sub(r"[^a-z0-9 ]", " ", t)
    return " ".join(t.split())

def chunks(a, sr, maxs=28):
    out, i = [], 0
    while len(a) - i > maxs * sr:
        lo, hi = i + 18 * sr, i + maxs * sr
        win = int(0.1 * sr)
        e = [np.sum(a[j:j+win]**2) for j in range(lo, hi - win, win)]
        cut = lo + int(np.argmin(e)) * win + win // 2
        out.append(a[i:cut]); i = cut
    out.append(a[i:]); return out

def whisper(size, q):
    d = f"{M}/sherpa-onnx-whisper-{size}"; s = ".int8" if q else ""
    r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f"{d}/{size}-encoder{s}.onnx", decoder=f"{d}/{size}-decoder{s}.onnx",
        tokens=f"{d}/{size}-tokens.txt", language="fr", task="transcribe", num_threads=2)
    def run(a, sr):
        txt = []
        for c in chunks(a, sr):
            st = r.create_stream(); st.accept_waveform(sr, c); r.decode_stream(st); txt.append(st.result.text)
        return " ".join(txt)
    return run

def zipf(d, enc, dec, joi, **kw):
    kw.setdefault("decoding_method", "greedy_search")
    r = sherpa_onnx.OnlineRecognizer.from_transducer(tokens=f"{d}/tokens.txt", encoder=f"{d}/{enc}", decoder=f"{d}/{dec}",
        joiner=f"{d}/{joi}", num_threads=2, sample_rate=16000, feature_dim=80, **kw)
    def run(a, sr):
        st = r.create_stream(); st.accept_waveform(sr, a); st.accept_waveform(sr, np.zeros(int(0.66 * sr), dtype=np.float32)); st.input_finished()
        while r.is_ready(st): r.decode_stream(st)
        return r.get_result(st)
    return run

def offline(r):
    def run(a, sr):
        st = r.create_stream(); st.accept_waveform(sr, a); r.decode_stream(st); return st.result.text
    return run

# Moteurs hors sherpa-onnx, compiles localement (chemins par variables d'environnement) :
# TINYASR_RUN (petit programme C sur libtinyasr), TINYASR_MODEL (.tzf), TINYASR_VAD (silero_vad.onnx) ;
# PARAKEET_CLI (qvac-fabric-speech.cpp), TPSY_GGUF (TranscribePsy2 GGUF).
CONTEXTE = os.environ.get("CONTEXTE_APICOLE", "")

def tinyasr():
    def run(a, sr):
        with tempfile.NamedTemporaryFile(suffix=".f32") as t:
            a.astype("<f4").tofile(t.name)
            cmd = [os.environ["TINYASR_RUN"], os.environ["TINYASR_MODEL"], os.environ["TINYASR_VAD"], t.name] + ([CONTEXTE, os.environ.get("CONTEXTE_SCORE", "0"), "title"] if CONTEXTE else [])  # lexique passe en titre (priorite maximale)
            out = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout
        return " ".join(w["text"] for line in out.splitlines() if line.startswith("[") for w in json.loads(line))
    return run

def tpsy(gguf):
    def run(a, sr):
        with tempfile.NamedTemporaryFile(suffix=".wav") as t:
            sf.write(t.name, a, sr, subtype="PCM_16")
            out = subprocess.run([os.environ["PARAKEET_CLI"], "--model", gguf, "--wav", t.name, "--threads", "2"], capture_output=True, text=True, check=True).stdout
        return out.strip().splitlines()[-1] if out.strip() else ""
    return run

O = sherpa_onnx.OfflineRecognizer
canary = f"{M}/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8"
fc = f"{M}/sherpa-onnx-nemo-fast-conformer-transducer-en-de-es-fr-14288-int8"
fc20 = f"{M}/sherpa-onnx-nemo-fast-conformer-transducer-be-de-en-es-fr-hr-it-pl-ru-uk-20k-int8"
pk = f"{M}/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
om = f"{M}/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-v2-int8-2026-02-05"

z1 = f"{M}/sherpa-onnx-streaming-zipformer-fr-2023-04-14"; e = "-epoch-29-avg-9-with-averaged-model"
z2 = f"{M}/sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06"
modeles = {
  "whisper-tiny-int8": lambda: whisper("tiny", True),
  "whisper-base-int8": lambda: whisper("base", True),
  "whisper-base-fp32": lambda: whisper("base", False),
  "zipformer-fr-2023-int8": lambda: zipf(z1, f"encoder{e}.int8.onnx", f"decoder{e}.onnx", f"joiner{e}.int8.onnx"),
  "zipformer-fr-kroko-2025": lambda: zipf(z2, "encoder.onnx", "decoder.onnx", "joiner.onnx"),
  "canary-180m-flash-int8": lambda: offline(O.from_nemo_canary(encoder=f"{canary}/encoder.int8.onnx", decoder=f"{canary}/decoder.int8.onnx", tokens=f"{canary}/tokens.txt", src_lang="fr", tgt_lang="fr", num_threads=2)),
  "fast-conformer-14288-int8": lambda: offline(O.from_transducer(encoder=f"{fc}/encoder.int8.onnx", decoder=f"{fc}/decoder.int8.onnx", joiner=f"{fc}/joiner.int8.onnx", tokens=f"{fc}/tokens.txt", model_type="nemo_transducer", num_threads=2)),
  "fast-conformer-20k-int8": lambda: offline(O.from_transducer(encoder=f"{fc20}/encoder.int8.onnx", decoder=f"{fc20}/decoder.int8.onnx", joiner=f"{fc20}/joiner.int8.onnx", tokens=f"{fc20}/tokens.txt", model_type="nemo_transducer", num_threads=2)),
  "parakeet-tdt-0.6b-v3-int8": lambda: offline(O.from_transducer(encoder=f"{pk}/encoder.int8.onnx", decoder=f"{pk}/decoder.int8.onnx", joiner=f"{pk}/joiner.int8.onnx", tokens=f"{pk}/tokens.txt", model_type="nemo_transducer", num_threads=2)),
  "omnilingual-300m-v2-int8": lambda: offline(O.from_omnilingual_asr_ctc(model=f"{om}/model.int8.onnx", tokens=f"{om}/tokens.txt", num_threads=2)),
  "vosk-small-fr-0.22-int8": lambda: offline(O.from_kaldi(model_dir=f"{M}/vosk-model-small-fr-0.22-onnx-int8", num_threads=2)),
  "vosk-small-fr-pguyot-0.3-int8": lambda: offline(O.from_kaldi(model_dir=f"{M}/vosk-model-small-fr-pguyot-0.3-onnx-int8", num_threads=2)),
  "zipformer-fr-kroko-2025-beam": lambda: zipf(z2, "encoder.onnx", "decoder.onnx", "joiner.onnx", decoding_method="modified_beam_search"),
  "zipformer-fr-kroko-2025-lexique": lambda: zipf(z2, "encoder.onnx", "decoder.onnx", "joiner.onnx", decoding_method="modified_beam_search",
        hotwords_file=os.environ["HOTWORDS_FILE"], hotwords_score=float(os.environ.get("HOTWORDS_SCORE", "1.5")), modeling_unit="bpe", bpe_vocab=os.environ["BPE_VOCAB"]),
  "tinyasr-fr-de": lambda: tinyasr(),
  "transcribepsy2-250m-q8": lambda: tpsy(os.environ.get("TPSY_GGUF_Q8", "")),
  "transcribepsy2-250m-q4": lambda: tpsy(os.environ.get("TPSY_GGUF_Q4", "")),
}
if len(sys.argv) > 5: modeles = {k: v for k, v in modeles.items() if k in sys.argv[5].split(",")}
res = {}
for nom, f in modeles.items():
    t0 = time.time(); run = f(); load = time.time() - t0
    tot_err = tot_mots = 0; dur = proc = 0; par = {}
    # dictee-NN.wav ou dictee-NN-<condition>.wav (calme, rucher, moteur...) : meme texte de reference NN
    for k in sorted(re.search(r"dictee-(.+)\.wav$", f).group(1) for f in glob.glob(f"{WAV}/dictee-*.wav")):
        ref = norm(refs[k[:2]])
        a, sr = sf.read(f"{WAV}/dictee-{k}.wav", dtype="float32")
        t = time.time(); hyp = run(a, sr); p = time.time() - t
        h = re.sub(r"^\s*enregistrement\s+\S+", "", norm(hyp))  # « Enregistrement N » prononce, absent des references
        o = jiwer.process_words(ref, h)
        err = o.substitutions + o.deletions + o.insertions; n = len(ref.split())
        tot_err += err; tot_mots += n; dur += len(a) / sr; proc += p
        par[k] = {"wer": round(err / n, 3), "err": err, "mots": n, "sub": o.substitutions, "del": o.deletions, "ins": o.insertions, "hyp": hyp.strip()}
    res[nom] = {"wer": round(tot_err / tot_mots, 3), "rtf": round(proc / dur, 3), "chargement_s": round(load, 1), "dictees": par}
    print(f"{nom:26s} WER {tot_err/tot_mots:6.1%}  RTF {proc/dur:.3f}  chargement {load:.1f}s  " + " ".join(f"{k}:{v['wer']:.0%}" for k, v in par.items()), flush=True)
json.dump(res, open(sys.argv[4], "w"), ensure_ascii=False, indent=1)
