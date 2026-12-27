// Rule files live in the repos, as real files: CLAUDE.md, AGENTS.md, and any number of .md files in .claude/rules/. Memory is one text per project that Kural writes.
export const RULE_FILES = {
  "weld-cell": {
    "weld-module/CLAUDE.md": "# weld-module\n\nThe state machine of the weld cell: gas, arc, welding, crater fill.\n\n## Where things are\n\n- `weld/cycle.py` runs one seam, step by step.\n- `weld/signals.py` talks to the cell.\n- `tests/conftest.py` has a pretend cell, so no test needs a real one.\n\n## How we work\n\n- Run `pytest -q` after every change.\n- Times are in milliseconds, always with `_ms` in the name.\n- Python 3.11, type hints everywhere.\n- No new package without asking.\n",
    "weld-module/.claude/rules/safety.md": "---\npaths: [\"weld/**/*.py\"]\n---\n\n# Safety\n\n- The gas opens before the arc starts. Never the other way round.\n- Only `signals.py` writes to the cell.\n- Every value from outside has a lowest and a highest limit, and a test for both.\n- Never start or restart a robot from code. A person does that.\n",
    "cell-api/AGENTS.md": "# cell-api\n\nThe Node backend between the panel and the weld module.\n\n- One route per setting, in `src/routes`.\n- Limits live in `src/limits.js`, nowhere else.\n- Answer 422 with a clear text when a value is outside the limits.\n- `npm test` has to pass before a commit.\n",
    "cell-api/.claude/rules/security.md": "# Security\n\n- No password, key or customer address in the code. They belong in `.env`.\n- Check every value on the server, also when the panel has checked it already.\n- Only the network of the cell may reach port 8080.\n- Log what changed and when, never who was logged in.\n",
    "cell-panel/CLAUDE.md": "# cell-panel\n\nThe page the operator sees on the tablet in the cell. Vue 3 and Vite.\n\n- The panel shows seconds, the code uses milliseconds.\n- Every text in English and German, in `src/i18n`.\n- Try every change in the browser before you say it is done.\n",
    "cell-panel/.claude/rules/design.md": "---\npaths: [\"src/**/*.vue\"]\n---\n\n# Design\n\n- Operators wear gloves: big buttons, big handles, space between them.\n- Every value stands beside its unit.\n- One colour for what you can touch, and only for that.\n- One page, one job. No menus.\n",
  },
  "line-scanner": { "scanner-core/CLAUDE.md": "# scanner-core\n\nReads height profiles from the line scanner.\n\n- The scanner sends 2 bytes per point, in hundredths of a millimetre.\n- One profile may take 10 ms at most.\n- Test with a recorded profile first, then with the real scanner.\n" },
  "weld-timer": {},
};
// one line per file, as Kural would sum it up
export const SUMS = {
  "weld-module/CLAUDE.md": "Tests after every change, times in milliseconds, type hints, no new package without asking.",
  "weld-module/.claude/rules/safety.md": "Gas before arc, a limit and a test for every value, and never start a robot from code.",
  "cell-api/AGENTS.md": "One route per setting, limits in one place, clear errors, tests before a commit.",
  "cell-api/.claude/rules/security.md": "No secrets in the code, check every value on the server, log no names.",
  "cell-panel/CLAUDE.md": "Seconds on the panel, English and German, try every change in the browser.",
  "cell-panel/.claude/rules/design.md": "Big enough for gloves, a unit beside every value, one page for one job.",
  "scanner-core/CLAUDE.md": "How the scanner sends its points, how fast a profile has to be, and how to test it.",
};
export const MEMORY = {
  "weld-cell": { at: "yesterday", sum: "There are two cells, one in the test hall and one at the customer. The operators wear gloves, so everything on the panel is big. The arc starts late because cell-api waits up to 300 ms. Release 2.4 goes to the service team first.",
    text: "## The cells\n\ncell-1 stands in the test hall. cell-2 is at the customer, so nobody restarts it without a call first.\n\n## The panel\n\nThe operators wear gloves, so buttons and handles must be big. The tablet in the cell has no real keyboard, only the one on the screen.\n\n## What we found out\n\nThe arc starts late after you press Start. The reason is a wait of up to 300 ms in cell-api, not the weld module.\n\n## How the team works\n\nRelease 2.4 goes to the service team first, then to the customer. You read the changes yourself before a commit.\n" },
  "line-scanner": { at: "on Monday", sum: "The scanner in the lab is connected by Ethernet or by USB, so ask first. One profile takes 40 ms, the goal is 10 ms.", text: "## The scanner\n\nIt is connected by Ethernet or by USB, depending on who used it last. Ask before you measure.\n\n## Speed\n\nReading one profile takes 40 ms. The goal is 10 ms.\n" },
};
// the user's own file, for every project: ~/.claude/CLAUDE.md
export const PERSONAL = "# For every project\n\n- Answer in plain English, short.\n- Tell me in one sentence what you changed.\n- I know Python and Vue. TypeScript is new for me, so explain it.\n";
