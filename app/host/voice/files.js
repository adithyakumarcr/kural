// The files voice needs, each pinned by its size and SHA-256 at a fixed place. Nothing of it ships with Kural.
//   ears: faster-whisper base.en (Systran, MIT) and Smart Turn v3.2 (pipecat-ai, BSD-2). Silero VAD comes inside the faster-whisper package.
//   mouth: Supertonic 3 (Supertone, OpenRAIL-M; its licence comes with it), its ten voices are 290 KB each.
// `about` says how a voice sounds. Nobody listened to them: every word comes from test/measure.py (the numbers stand behind it).
const HF = "https://huggingface.co", WHISPER = `${HF}/Systran/faster-whisper-base.en/resolve/3d3d5dee26484f91867d81cb899cfcf72b96be6c`;
const TONIC = `${HF}/supertone-oss-archive/supertonic-3/resolve/aafc6e32416a594460b32413efc49d7fe4ce6d46`;
const row = (dir, url) => ([file, size, sha256]) => ({ file: `${dir}/${file.split("/").pop()}`, url: `${url}/${file}`, size, sha256 });

const EARS = [
  ...[["config.json", 2227, "f3bc3821e9fc76a27bae538e11ae5b677dcdd352b4600429ce7951d398569aeb"],
    ["model.bin", 145216508, "2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef"],
    ["tokenizer.json", 2128466, "929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df"],
    ["vocabulary.txt", 422309, "ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf"]].map(row("whisper", WHISPER)),
  row("smart-turn", `${HF}/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93`)(["smart-turn-v3.2-cpu.onnx", 8679182, "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f"]),
];
const MOUTH = [
  ["onnx/duration_predictor.onnx", 3700147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"],
  ["onnx/text_encoder.onnx", 36416150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"],
  ["onnx/vector_estimator.onnx", 256534781, "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c"],
  ["onnx/vocoder.onnx", 101424195, "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba"],
  ["onnx/tts.json", 8253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"],
  ["onnx/unicode_indexer.json", 277676, "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f"],
  ["LICENSE", 15007, "0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f"],
].map(row("supertonic", TONIC));
// [id, size, sha256, name, how it sounds]
const VOICES = [
  ["F1", 292046, "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2", "Clara", "Higher and soft, at a medium pace"],
  ["F2", 292423, "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6", "Emma", "Bright and lively, speaks quickly"],
  ["F3", 290794, "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab", "Nora", "Clear and lively, in no hurry"],
  ["F4", 291808, "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b", "Alice", "The highest voice: bright, even and quick"],
  ["F5", 291479, "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d", "Ruth", "Lower and soft, at a medium pace"],
  ["M1", 291748, "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b", "Ben", "Light, clear and very lively"],
  ["M2", 292055, "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50", "Carl", "Deep and even, at a medium pace"],
  ["M3", 290198, "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b", "Leo", "Low and bright, the quickest of all"],
  ["M4", 291522, "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303", "Adam", "A lighter voice with the softest tone"],
  ["M5", 291469, "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2", "Hugo", "Deep and in no hurry"],
];
const FILES = [...EARS, ...MOUTH, ...VOICES.map(([id, size, sha]) => row("supertonic", TONIC)([`voice_styles/${id}.json`, size, sha]))];
const NAMES = VOICES.map(([id, , , t, about]) => ({ id, t, about }));

// uv (Astral, MIT/Apache-2.0) brings a Python 3.12 of its own (checked against the hashes inside this uv) and the packages of helper/requirements.lock.
const UV_VERSION = "0.13.10", UV_URL = `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}`;
const UV = {
  "linux-x64": { file: "uv-x86_64-unknown-linux-gnu.tar.gz", size: 17113138, sha256: "bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c" },
  "linux-arm64": { file: "uv-aarch64-unknown-linux-gnu.tar.gz", sha256: "14590f644805a6234ffe071154340669e38137f38e60aa9629690119704107d2" },
  "darwin-arm64": { file: "uv-aarch64-apple-darwin.tar.gz", sha256: "e419bf07533bdbf48795fc793601c834dd79db57a8c49ce8e25cfe3a8639958d" },
  "win32-x64": { file: "uv-x86_64-pc-windows-msvc.zip", sha256: "297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683" },
};
const uvOf = (platform = process.platform, arch = process.arch) => { const u = UV[`${platform}-${arch}`]; return u ? { ...u, url: `${UV_URL}/${u.file}` } : null; };
module.exports = { FILES, NAMES, uvOf, PYTHON: "3.12" };
