// Photos and documents sent to Kural Remote's bot (no vscode): which ones are taken, under what name, and whether the
// bytes really are what they say. Adithya, 12 Dec 2026: photos and documents (pictures, PDFs, text and code files), not
// any file. Telegram's own limit for a bot's downloads is 20 MB. The name and type a phone sends are only a hint: the
// downloaded bytes decide (sniff). Nothing here is sent back to the phone.

const path = require("path");

const MAX_FILE = 20 * 1024 * 1024;
const MAX_FILES = 10;                   // (Telegram's album limit)
const IMAGES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
const TEXT = new Set([".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".jsonl", ".yaml", ".yml", ".toml", ".xml", ".html", ".htm",
  ".css", ".scss", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".rb", ".go", ".rs", ".java", ".kt", ".swift", ".c", ".h",
  ".cpp", ".hpp", ".cc", ".cs", ".php", ".sh", ".bash", ".zsh", ".sql", ".log", ".ini", ".cfg", ".conf", ".diff", ".patch",
  ".tex", ".rst", ".lua", ".dart", ".vue", ".svelte", ".gradle", ".properties", ".env", ".gitignore", ".dockerfile"]);

// What kind a document is by its name (and the phone's type): "image", "pdf", "text", or null (not taken).
function kindByName(name, mime = "") {
  const ext = path.extname(String(name || "")).toLowerCase();
  const m = String(mime || "").toLowerCase();
  if (IMAGES[ext]) return "image";
  if (ext === ".pdf" || m === "application/pdf") return "pdf";
  if (TEXT.has(ext) || /^text\//.test(m) || m === "application/json" || /^(Dockerfile|Makefile|README|LICENSE)$/i.test(String(name || ""))) return "text";
  return null;
}

// A message's file, or null (no photo or document). { fileId, kind, name, size, photo }. kind null: not a kind Kural takes.
function fileOf(m) {
  if (!m || typeof m !== "object") return null;
  if (Array.isArray(m.photo) && m.photo.length) {
    const sizes = m.photo.filter((p) => p && typeof p.file_id === "string");
    const best = sizes.filter((p) => !(p.file_size > MAX_FILE)).sort((a, b) => (b.width * b.height || 0) - (a.width * a.height || 0))[0] || sizes[sizes.length - 1];
    if (!best) return null;
    return { fileId: best.file_id, kind: "image", name: null, size: Number(best.file_size) || 0, photo: true };
  }
  const d = m.document;
  if (d && typeof d.file_id === "string") return { fileId: d.file_id, kind: kindByName(d.file_name, d.mime_type), name: typeof d.file_name === "string" ? d.file_name : null, size: Number(d.file_size) || 0, photo: false };
  return null;
}

// Are these bytes what the kind says? Pictures and PDFs by their first bytes; text: valid UTF-8 without NUL bytes.
function sniff(buf, kind) {
  if (!Buffer.isBuffer(buf) || !buf.length) return false;
  const starts = (...bytes) => bytes.every((b, i) => buf[i] === b);
  if (kind === "image") return starts(0x89, 0x50, 0x4e, 0x47) || starts(0xff, 0xd8, 0xff) || starts(0x47, 0x49, 0x46, 0x38)
    || (starts(0x52, 0x49, 0x46, 0x46) && buf.length > 12 && buf.toString("latin1", 8, 12) === "WEBP");
  if (kind === "pdf") return buf.toString("latin1", 0, 5) === "%PDF-";
  if (kind === "text") {
    if (buf.includes(0)) return false;
    try { new TextDecoder("utf-8", { fatal: true }).decode(buf); return true; } catch { return false; }
  }
  return false;
}

// The extension a picture's bytes call for (a photo has no name of its own).
function imageExt(buf) {
  if (buf[0] === 0x89) return ".png";
  if (buf[0] === 0x47) return ".gif";
  if (buf[0] === 0x52) return ".webp";
  return ".jpg";
}

// A safe file name: no folders, no control or odd characters, at most 80 characters, the right extension for a picture.
function safeName(name, kind, buf, n = 1) {
  // (The last part after / or \ on every system: a name from a Windows phone app can carry backslashes.)
  let s = String(name || "").split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\\/:*?"<>|]/g, "_").trim();
  s = s.replace(/^\.+/, "");
  if (!s) s = kind === "image" ? `photo-${n}` : kind === "pdf" ? `document-${n}` : `file-${n}`;
  if (kind === "image" && !IMAGES[path.extname(s).toLowerCase()]) s += imageExt(buf || Buffer.alloc(1));
  if (kind === "pdf" && path.extname(s).toLowerCase() !== ".pdf") s += ".pdf";
  if (s.length > 80) { const ext = path.extname(s).slice(0, 12); s = s.slice(0, 80 - ext.length) + ext; }
  return s;
}

module.exports = { fileOf, kindByName, sniff, safeName, MAX_FILE, MAX_FILES, IMAGES };
