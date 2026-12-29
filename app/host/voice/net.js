// A download with limits that goes on where it stopped (moved from 1.x: lib/update-net.js, new: the second half of a file).
const fs = require("fs"), { once } = require("events");
class TooBig extends Error {}

/** `url` into `file`. A part that is there already is kept: only the rest is asked for. Stops when nothing arrives for idleMs, or
 *  past `size` bytes. signal: his "Cancel". onProgress(bytes in the file so far). */
async function download(url, file, { size = 0, idleMs = 60000, signal, onProgress = () => {} } = {}) {
  let got = 0; try { got = fs.statSync(file).size; } catch { /* a new one */ } if (size && got > size) { fs.rmSync(file); got = 0; } if (size && got === size) return onProgress(got);
  const ctl = new AbortController(), stall = () => ctl.abort(Object.assign(new Error("the download stalled"), { name: "TimeoutError" })); let idle = setTimeout(stall, idleMs); const poke = () => { clearTimeout(idle); idle = setTimeout(stall, idleMs); };
  const all = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal; let out = null, bad = null;
  try {
    const res = await fetch(url, { signal: all, headers: got ? { range: `bytes=${got}-` } : {} });
    if (res.status === 416) { fs.rmSync(file, { force: true }); throw new Error("the download changed on the way"); } if (!res.ok) throw Object.assign(new Error(`the server answered ${res.status}`), { status: res.status });
    if (got && res.status !== 206) got = 0;       // this server sends the whole file again
    out = fs.createWriteStream(file, { flags: got ? "a" : "w", mode: 0o600 }); out.on("error", (e) => { bad = e; ctl.abort(e); }); onProgress(got);
    for await (const chunk of res.body) {
      poke(); got += chunk.length; if (size && got > size) throw new TooBig("the download is bigger than expected"); if (!out.write(chunk)) await once(out, "drain", { signal: all }).catch((e) => { throw bad || e; }); if (bad) throw bad; onProgress(got);
    }
    await new Promise((ok, no) => out.end((e) => (e || bad ? no(e || bad) : ok()))); out = null;
  } catch (e) { throw bad || (ctl.signal.aborted && !signal?.aborted ? ctl.signal.reason : e); } finally { clearTimeout(idle); if (out) await new Promise((r) => { out.once("close", r); out.end(() => out.destroy()); if (out.destroyed) r(); }); }
}

const CODES = /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ENETDOWN|UND_ERR_.*)$/;
/** No network, or it gave up. */
function isOffline(e) {
  for (let x = e, i = 0; x && i < 4; x = x.cause, i++) if (x.name === "TimeoutError" || CODES.test(x.code || "") || (x.errors || []).some((y) => CODES.test(y?.code || ""))) return true;
  return /dns error|error sending request|failed to lookup|connection (refused|reset)|network is unreachable|timed out/i.test(e?.message || "");      // uv's own words
}
/** Somebody answers in the server's place: a company's filter, a virus scanner, a hotel's login page. (Or the clock of this computer is wrong.) */
function isCaught(e) { for (let x = e, i = 0; x && i < 4; x = x.cause, i++) if (/CERT|SELF_SIGNED|UNABLE_TO_(?:GET_ISSUER|VERIFY)/.test(x.code || "")) return true; return /invalid peer certificate|self-signed certificate/i.test(e?.message || ""); }
module.exports = { download, isOffline, isCaught, TooBig };
