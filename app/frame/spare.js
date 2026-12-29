/** May the workbench of a hidden project go, for its memory? n: how many are open, shown: one of them is on the screen. More than three are too many after half an hour (idle);
 *  after two hours only the one he left last stays beside the one he looks at. */
module.exports = (p, n, shown, idle, now = Date.now()) => n > (now - (p.seen || 0) > 4 * idle ? 1 + (shown ? 1 : 0) : 3);
/** Does something run in this workbench? No answer counts as yes. It has time: nobody waits for this, and on a computer that has a lot to do a hidden page answers late. */
module.exports.busy = (wc, ms = 45000) => new Promise((done) => { const { ipc } = wc, over = (v) => { clearTimeout(t); ipc.removeListener("vscode:kuralBusy", heard); done(v); }, heard = (_, v) => over(v !== false), t = setTimeout(over, ms, true); ipc.on("vscode:kuralBusy", heard); wc.send("vscode:kuralBusy"); });
