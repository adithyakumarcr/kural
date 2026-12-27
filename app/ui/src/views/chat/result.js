// What a command's output says about tests, and in how many words.
export const passed = (out) => +((out || []).map((o) => String(o).match(/(\d+) passed/)?.[1]).filter(Boolean).at(-1) || 0);
export function result(i) {
  if (i.state === "run") return "running";
  if (i.state === "stopped") return "stopped";
  const w = (i.out || []).map((o) => String(o).match(/\d+ (passed|failed)[^.]*/)?.[0]?.replace(/ in .*/, "").replace(/^(\d+) passed$/, "$1 tests passed")).filter(Boolean).at(-1);
  return w || (i.state === "err" ? "failed" : "done");
}
