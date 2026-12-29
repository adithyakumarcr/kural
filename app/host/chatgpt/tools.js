// The tools of a ChatGPT chat, with Claude Code's names and inputs, so that the policy, the steps and the list of changes know them. check() makes an input
// clean: only what the tool knows, whole paths, so that what is judged is exactly what runs. run() does it, after the policy's answer (process.js).
//   run(input, x) -> {text, pics: [{type, data}], response: what Claude Code's hook would say} · an Error is what the AI is told went wrong
//   x: {id, cwd, signal, cmds: Commands, seen: Map of the files it knows, strange(): folders whose authors he doesn't trust}
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { within, expand } = require("../claude/policy/paths"), { names } = require("../claude/policy/grep"), { isSecret } = require("../core/secrets"), { search, glob } = require("./search"), { cut } = require("./commands"), { TOOLS: AGENTS, CREW } = require("../claude/policy/agents"), { TOOLS: PAGES, tidy, NAMES } = require("../browser/tools"), { wrong } = require("../claude/policy/browser");
const LINES = 2000, WIDE = 2000, MOST = 36000, BIG = 20 << 20, hash = (b) => crypto.createHash("sha256").update(b).digest("hex");
const str = (d) => ({ type: "string", description: d }), num = (d) => ({ type: "integer", description: d }), yes = (d) => ({ type: "boolean", description: d }), obj = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });
const full = (p, cwd) => path.resolve(cwd, expand(p)), real = (f) => { try { return fs.realpathSync.native(f); } catch { return f; } };
const kind = (b) => (b.length < 12 ? "" : b.readUInt32BE(0) === 0x89504e47 ? "image/png" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : /^GIF8/.test(b.toString("latin1", 0, 4)) ? "image/gif" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : "");

/** An ordinary file, whole. (A pipe or a device would keep Kural waiting for ever.) */
function load(f) { let s; try { s = fs.statSync(f); } catch (e) { throw new Error(e.code === "ENOENT" ? `${f} does not exist.` : `${f} can't be read (${e.code}).`); } if (s.isDirectory()) throw new Error(`${f} is a folder. Use Glob to see what is in it.`); if (!s.isFile()) throw new Error(`${f} is not an ordinary file.`); if (s.size > BIG) throw new Error(`${f} is too big (${Math.round(s.size / 1048576)} MB). Look for what you need with Grep.`); return fs.readFileSync(f); }
/** Some lines of a file that is too big to be held whole. {l, more}: more lines follow. It can be read, not changed (it is never "seen"). */
async function part(f, from, many) {
  const h = await fs.promises.open(f), l = [], b = Buffer.alloc(1 << 20), d = new (require("string_decoder").StringDecoder)("utf8"); let n = 1, rest = "";
  try {
    for (let first = true; ; first = false) {
      const { bytesRead } = await h.read(b, 0, b.length, null); if (first && b.subarray(0, Math.min(8000, bytesRead)).includes(0)) throw new Error(`${f} is not text.`);
      const s = (rest + (bytesRead ? d.write(b.subarray(0, bytesRead)) : d.end())).split(/\r?\n/); rest = bytesRead ? s.pop() : ""; if (!bytesRead && !s.at(-1)) s.pop();      // (one endless line: only its beginning is of use)
      if (rest.length > 1 << 20) rest = rest.slice(0, WIDE * 2);
      for (const x of s) { if (n >= from && l.length < many) l.push(x); else if (n >= from) return { l, more: true }; n++; } if (!bytesRead) return { l, more: false };
    }
  } finally { await h.close(); }
}
/** Its text, only when writing it again would give the same bytes. */
function words(f, b) { const t = b.toString("utf8"); if (b.subarray(0, 8000).includes(0) || !Buffer.from(t, "utf8").equals(b)) throw new Error(`${f} is no text that can be changed here (not UTF-8).`); return t; }
/** It changes only what it knows: somebody may have written in the file since. */
function known(f, b, seen) { const was = seen.get(real(f)); if (!was) throw new Error(`${f} has not been read yet. Read it first, then change it.`); if (was !== hash(b)) throw new Error(`${f} has changed since you read it. Read it again, then change it.`); }
function put(f, text, seen) { fs.writeFileSync(f, text); seen.set(real(f), hash(Buffer.from(text, "utf8"))); }

const TOOLS = {
  Read: {
    about: `Reads a file: text with line numbers, or a picture (PNG, JPEG, GIF, WebP). At most ${LINES} lines at once: go on with offset and limit.`, input: obj({ file_path: str("The absolute path"), offset: num("The first line, from 1"), limit: num("How many lines") }, ["file_path"]),
    async run({ file_path: f, offset = 1, limit = LINES }, { seen }) {
      let big = 0; try { const s = fs.statSync(f); if (s.isFile() && s.size > BIG) big = s.size; } catch { /* load says what is wrong */ }
      if (big) { const from = Math.max(1, offset), { l, more } = await part(f, from, Math.min(limit, LINES)), out = []; let size = 0; for (const [i, x] of l.entries()) { const t = `${String(from + i).padStart(6)}\t${x.slice(0, WIDE)}`; if (size + t.length > MOST) break; out.push(t); size += t.length + 1; } if (!out.length) throw new Error(`${f} has fewer than ${from} lines.`); return { text: `${out.join("\n")}\n(${Math.round(big / 1048576)} MB in all.${more || out.length < l.length ? ` Go on with offset ${from + out.length}, or look for what you need with Grep.` : ""})`, response: { type: "text", file: { filePath: f, startLine: from, numLines: out.length } } }; }
      const b = load(f), pic = kind(b); if (pic) { if (b.length > 8 << 20) throw new Error(`${f} is a picture of more than 8 MB.`); return { text: `The picture ${f}:`, pics: [{ type: pic, data: b.toString("base64") }], response: { type: "image", file: { type: pic, originalSize: b.length } } }; } if (b.subarray(0, 8000).includes(0)) throw new Error(`${f} is not text (${b.length} bytes).`);
      seen.set(real(f), hash(b)); const l = b.toString("utf8").replace(/^\ufeff/, "").split(/\r?\n/); if (l.length > 1 && !l.at(-1)) l.pop(); if (!b.length) return { text: "(The file is empty.)", response: { type: "text", file: { filePath: f, numLines: 0 } } }; const from = Math.max(1, offset); if (from > l.length) throw new Error(`${f} has only ${l.length} lines.`); const out = []; let size = 0, i = from - 1;
      for (; i < Math.min(l.length, from - 1 + Math.min(limit, LINES)); i++) { const t = `${String(i + 1).padStart(6)}\t${l[i].length > WIDE ? `${l[i].slice(0, WIDE)} (cut: ${l[i].length - WIDE} more letters)` : l[i]}`; if (size + t.length > MOST) break; out.push(t); size += t.length + 1; } return { text: `${out.join("\n")}${i < l.length ? `\n(Lines ${from} to ${i} of ${l.length}. Go on with offset ${i + 1}.)` : ""}`, response: { type: "text", file: { filePath: f, startLine: from, numLines: out.length, totalLines: l.length } } };
    },
  },
  Glob: {
    about: "Finds files by their names, e.g. \"**/*.js\" or \"src/**/*.test.ts\". Newest first.", input: obj({ pattern: str("The pattern"), path: str("The absolute path of the folder. Without it: the folder you work in") }, ["pattern"]),
    async run({ pattern, path: dir }, { cwd, strange }) { const root = dir || cwd, l = await list(root, strange()), r = glob(path.isAbsolute(pattern) && within(pattern, [root]) ? path.relative(root, pattern) : pattern), at = (f) => { try { return fs.lstatSync(f).mtimeMs; } catch { return 0; } }, hit = l.filter((f) => r.test(f)).map((f) => path.join(root, f)), s = hit.slice(0, 5000).map((f) => [f, at(f)]).sort((a, b) => b[1] - a[1]).slice(0, 200).map((x) => x[0]); return { text: s.length ? `${s.join("\n")}${hit.length > s.length ? `\n(${hit.length - s.length} more. Use a narrower pattern.)` : ""}` : "No files found.", response: { filenames: s, numFiles: s.length } }; },
  },
  Grep: {
    about: "Searches in files with a regular expression. output_mode: files_with_matches (only the paths, the usual one), content (the lines) or count. Use this, never grep in Bash.", input: obj({ pattern: str("The regular expression"), path: str("The absolute path of a file or folder. Without it: the folder you work in"), glob: str("Only these files, e.g. \"*.js\""), output_mode: { type: "string", enum: ["files_with_matches", "content", "count"] }, "-i": yes("Upper and lower case are the same"), "-n": yes("With the numbers of the lines (content). Usually true"), "-A": num("Lines after each hit"), "-B": num("Lines before each hit"), "-C": num("Lines before and after each hit"), head_limit: num("At most so many lines. Usually 250"), multiline: yes("The pattern may go over several lines") }, ["pattern"]),
    async run(i, { cwd, signal, strange }) { const root = i.path || cwd, flags = `${i["-i"] ? "i" : ""}${i.multiline ? "ms" : ""}`; try { new RegExp(i.pattern, flags); } catch (e) { throw new Error(`This is no regular expression: ${e.message}`); } let s; try { s = fs.statSync(root); } catch { throw new Error(`${root} does not exist.`); } const one = s.isFile(), r = await search({ root, one, files: one ? [path.basename(root)] : await list(root, strange()), pattern: i.pattern, flags, glob: i.glob || "", mode: i.output_mode || "files_with_matches", before: i["-B"] ?? i["-C"] ?? 0, after: i["-A"] ?? i["-C"] ?? 0, max: i.head_limit || 250, numbers: i["-n"] !== false }, signal); return { text: r.out.length ? `${r.out.join("\n")}${r.more ? "\n(There is more. Narrow it down with path, glob or a better pattern.)" : ""}` : "No matches found.", response: { mode: i.output_mode || "files_with_matches", numLines: r.out.length } }; },
  },
  Edit: {
    about: "Changes a file you have read: replaces old_string, which must stand there exactly once with every space (or everywhere with replace_all), by new_string. Give it without the line numbers.", input: obj({ file_path: str("The absolute path"), old_string: str("The text to replace"), new_string: str("The new text"), replace_all: yes("Everywhere in the file") }, ["file_path", "old_string", "new_string"]),
    run({ file_path: f, old_string: a, new_string: z, replace_all: all }, { seen }) {
      const b = load(f), t = words(f, b); known(f, b, seen); if (!a) throw new Error("old_string is empty. Use Write for a new file."); if (a === z) throw new Error("old_string and new_string are the same."); if (/\r\n/.test(t) && !/\r/.test(a)) { a = a.replace(/\n/g, "\r\n"); z = z.replace(/\r?\n/g, "\r\n"); } const n = t.split(a).length - 1; if (!n) throw new Error(`old_string does not stand in ${f}. Look at the file again: every space counts.`); if (n > 1 && !all) throw new Error(`old_string stands ${n} times in ${f}. Give more of the text around it, or use replace_all.`);
      put(f, t.split(a).join(z), seen); return { text: `${f} is changed${n > 1 ? ` in ${n} places` : ""}.`, response: { filePath: f, oldString: a, newString: z, replaceAll: !!all } };
    },
  },
  Write: {
    about: "Writes a whole file. For a new one, or to replace one you have read. Use Edit to change a part.", input: obj({ file_path: str("The absolute path"), content: str("All of the text") }, ["file_path", "content"]),
    run({ file_path: f, content }, { seen }) { let was = null; try { fs.lstatSync(f); was = true; } catch { /* new */ } if (was) { const b = load(f); known(f, b, seen); } else fs.mkdirSync(path.dirname(f), { recursive: true }); put(f, content, seen); return { text: `${f} is ${was ? "written" : "made"}.`, response: { type: was ? "update" : "create", filePath: f } }; },
  },
  Bash: {
    about: "Runs a command in bash. It always starts in the folder you work in (a cd counts only for this command) and has no keyboard. For a server or something long use run_in_background: you are told when it ends, and can Read its output meanwhile. Don't use it to read, search or change files: there are tools for that.", input: obj({ command: str("The command"), description: str("What it does, in 5 to 10 words"), timeout: num("Milliseconds, at most 600000. Usually 120000"), run_in_background: yes("It runs on while you go on") }, ["command"]),
    async run(i, { id, cmds, signal }) {
      const ms = Math.min(600000, Math.max(1000, i.timeout || 120000)), r = await cmds.run({ ...i, timeout: ms }, id, signal); if (r.task) return { text: `It runs in the background. Its output: ${r.file}`, response: { stdout: "", stderr: "", interrupted: false, backgroundTaskId: r.task } };
      const why = r.late ? `Stopped after ${Math.round(ms / 1000)} s` : r.big ? "Stopped: too much output" : r.code ? `Exit code ${r.code}` : ""; if (why) throw new Error(`${why}${r.out ? `\n${r.out}` : ""}`); return { text: r.out || "(No output)", response: { stdout: r.out, stderr: "", interrupted: false } };
    },
  },
  AskUserQuestion: {
    about: "Asks the user something only they can decide. 1 to 4 questions, each with 2 to 4 short options, the recommended one first. They can also answer in their own words.", input: obj({ questions: { type: "array", items: obj({ question: str("The whole question"), header: str("One or two words for it"), multiSelect: yes("Several options may be chosen"), options: { type: "array", items: obj({ label: str("1 to 5 words"), description: str("What it means") }, ["label"]) } }, ["question", "options"]) } }, ["questions"]),
    run({ answers = {} }) { return { text: `The user answered: ${Object.entries(answers).map(([q, a]) => `"${q}" = "${a}"`).join(", ")}. Go on with this.`, response: { answers } }; },
  },
};
/** The files under a folder: what Git knows there when he trusts it, else a walk. */
async function list(root, strange) { let s; try { s = fs.statSync(root); } catch { throw new Error(`${root} does not exist.`); } if (!s.isDirectory()) throw new Error(`${root} is not a folder.`); return [...new Set((await names(root, (d) => !strange.some((x) => within(d, [x])))).map((f) => f.split(path.sep).join("/")))].filter((f) => !/(^|\/)(\.git|node_modules)\//.test(f)); }

/** Leading agents (../claude/agents.js): x.team does it. */
for (const t of [...AGENTS, ...CREW]) TOOLS[t.name] = { about: t.description, input: t.input, async run(i, x) { const r = await x.team(t.name, i, x.signal); if (r.isError) throw new Error(r.text); return { text: r.text, response: { stdout: r.text } }; } };
/** The browser (../browser): x.web does it. */
for (const t of PAGES) TOOLS[t.name] = { about: t.description, input: t.input, async run(i, x) { const r = await x.web(t.name, i, x.signal); if (r.isError) throw new Error(r.text); return { text: r.text, pics: r.pics, response: { stdout: r.text } }; } };
/** What thread/start gets. */
const SPECS = Object.entries(TOOLS).map(([name, t]) => ({ type: "function", name, description: t.about, inputSchema: t.input }));
/** The input as it is judged and run, or an Error. */
function check(name, args, cwd) {
  const S = TOOLS[name].input, a = typeof args === "string" ? JSON.parse(args) : args; if (!a || typeof a !== "object" || Array.isArray(a)) throw new Error("The input is no object.");
  if (NAMES.includes(name)) { const i = tidy(Object.fromEntries(Object.keys(S.properties).filter((k) => a[k] !== undefined).map((k) => [k, a[k]]))), bad = wrong(name, i); if (bad) throw new Error(bad); return i; }      // (Claude's go through the same two)
  const out = one(a, S, "");
  for (const k of ["file_path", "path"]) if (out[k] !== undefined) { if (!out[k].trim() || out[k].includes("\0")) { if (k === "path" && !out[k].trim()) { delete out[k]; continue; } throw new Error(`${k} is no path.`); } out[k] = full(out[k], cwd); } if (name === "Bash" && (!out.command.trim() || out.command.includes("\0"))) throw new Error("There is no command."); if (name === "Edit" || name === "Write") for (const k of ["old_string", "new_string", "content"]) if (out[k]?.length > 5e6) throw new Error("This text is too long."); return out;
}
function one(v, S, at) {
  if (S.type === "object") { if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${at || "The input"} must be an object.`); const o = {}; for (const [k, s] of Object.entries(S.properties)) if (v[k] !== undefined && v[k] !== null) o[k] = one(v[k], s, k); for (const k of S.required) if (o[k] === undefined) throw new Error(`${k} is missing.`); return o; }
  if (S.type === "array") { if (!Array.isArray(v) || (v.length > 20 && /^(questions|options)$/.test(at))) throw new Error(`${at} must be a list.`); return v.map((x) => one(x, S.items, at)); } if (S.type === "integer") { if (!Number.isInteger(+v) || +v < 0) throw new Error(`${at} must be a number.`); return +v; } if (S.type === "boolean") return v === true || v === "true"; if (typeof v !== "string") throw new Error(`${at} must be a text.`); if (S.enum && !S.enum.includes(v)) throw new Error(`${at} must be one of: ${S.enum.join(", ")}.`); return v;
}
module.exports = { TOOLS, SPECS, check };
