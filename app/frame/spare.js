/** May the workbench of a hidden project go, for its memory? n: how many are open, shown: one of them is on the screen. More than three are too many after half an hour (idle);
 *  after two hours only the one he left last stays beside the one he looks at. */
module.exports = (p, n, shown, idle, now = Date.now()) => n > (now - (p.seen || 0) > 4 * idle ? 1 + (shown ? 1 : 0) : 3);
