// Voice mode's ears: the files Kural downloads for listening (no vscode inside). Nothing ships with Kural; each file is
// pinned by size and SHA-256 at a fixed Hugging Face commit, like Listen's voice (lib/listen/assets.js).
//   - Speech-to-text: faster-whisper's CTranslate2 conversions of Whisper tiny.en / base.en / small.en (Systran, MIT).
//     The helper is given the model's folder (`stt.modelDir`), which holds these four files under their own names.
//   - Turn detection: Smart Turn v3.2 (pipecat-ai, BSD-2-Clause), one ONNX file (`turn.smartTurnPath`).
//   - Voice detection: Silero VAD v6 comes inside the faster-whisper package (faster_whisper/assets): nothing to fetch.
// Sizes and hashes were read from the Hub API (model_info(files_metadata=True): lfs.sha256 for model.bin) and, for the
// small files Hugging Face doesn't hash, from the downloaded files; both agreed with the cached copies on 17 Dec 2026.
const HF = "https://huggingface.co";

const WHISPER = {
  "tiny.en": { commit: "0d3d19a32d3338f10357c0889762bd8d64bbdeba", files: {
    "config.json": [2317, "14b1b421a90349bc551b881461426b561a874049cb9e4c4864f2ca384f6a7cc5"],
    "model.bin": [75537502, "1a5afae06a4db91c975c9a9d78be5cc110ee4ea022ad57d55492e4550e936b2a"],
    "tokenizer.json": [2128466, "929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df"],
    "vocabulary.txt": [422309, "ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf"],
  } },
  "base.en": { commit: "3d3d5dee26484f91867d81cb899cfcf72b96be6c", files: {
    "config.json": [2227, "f3bc3821e9fc76a27bae538e11ae5b677dcdd352b4600429ce7951d398569aeb"],
    "model.bin": [145216508, "2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef"],
    "tokenizer.json": [2128466, "929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df"],
    "vocabulary.txt": [422309, "ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf"],
  } },
  "small.en": { commit: "d1d751a5f8271d482d14ca55d9e2deeebbae577f", files: {
    "config.json": [2657, "666a9605530ac1f61fa8177f3702b4dacec9966749e42610839fcc32661d5fae"],
    "model.bin": [483545366, "62b2a45b05ee59acb4a5341b33ee35e041395d378d418a18acfe4c9e768ee37a"],
    "tokenizer.json": [2128466, "929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df"],
    "vocabulary.txt": [422309, "ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf"],
  } },
};

const SMART_TURN = {
  name: "smartTurn", file: "smart-turn/smart-turn-v3.2-cpu.onnx",
  url: `${HF}/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx`,
  size: 8679182, sha256: "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f",
};

const NAMES = { "config.json": "sttConfig", "model.bin": "sttModel", "tokenizer.json": "sttTokenizer", "vocabulary.txt": "sttVocabulary" };
const STT_MODELS = Object.keys(WHISPER);
// The folder (inside Kural's voice download folder) that holds one model's files.
const sttDir = (model) => `faster-whisper-${model}`;

// The files for listening with `sttModel` (tiny.en | base.en | small.en), each {name, file, url, size, sha256}; `file`
// is relative to the download folder. Names: sttConfig, sttModel, sttTokenizer, sttVocabulary, smartTurn, so an Assets'
// paths() gives .smartTurn for turn.smartTurnPath. stt.modelDir may be the download folder itself or
// <it>/sttDir(model): the helper accepts both. null: no such model.
function filesFor(sttModel = "base.en") {
  const w = WHISPER[sttModel];
  if (!w) return null;
  const repo = `${HF}/Systran/faster-whisper-${sttModel}/resolve/${w.commit}`;
  const stt = Object.entries(w.files).map(([f, [size, sha256]]) => ({
    name: NAMES[f], file: `${sttDir(sttModel)}/${f}`, url: `${repo}/${f}`, size, sha256,
  }));
  return [...stt, { ...SMART_TURN }];
}

const sizeOf = (sttModel) => (filesFor(sttModel) || []).reduce((n, f) => n + f.size, 0);

module.exports = { filesFor, sizeOf, sttDir, STT_MODELS, SMART_TURN };
