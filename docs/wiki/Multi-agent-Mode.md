# Multi-agent Mode

Big requests go faster when several agents work on them at once, and cost less of your usage when those agents use a
lighter model. In **Multi-agent** mode (like Cursor's parallel agents), the model you picked plans a big request and
splits it, agents build the parts at the same time, each in its own copy of the project, and Kural merges their work into
yours. Small requests are answered as usual, by the chat's own Claude.

Multi-agent is one of the chat's four modes, with **Auto**, **Plan** and **Ask**. It used to be called **Agent**: it still
edits files and asks before commands, as Agent did. There is no "Split big tasks" switch in the model menu any more.

## Turn it on

Pick **Multi-agent** in the chat's mode menu. Under it, **Agents use** is the model the agents get by default (Fable,
Opus, Sonnet or Haiku). Kural remembers it.

It splits work with **Claude** models, in a project that is a **Git repository**. With ChatGPT (Codex), Google Gemini or a
model on this computer, Multi-agent mode works like the old Agent mode: one answer, no split. **Auto** mode never splits.

## Which messages are split

Kural decides for each message, from your own words and what you attached:

| Your message | What happens |
|---|---|
| A question, a small change, a change to one file you name | The chat's own Claude answers it, as in any chat (no plan) |
| A skill (`/name …`) | The chat's own Claude runs it |
| It names two or more files, or reads as complex work | Planned first (below) |
| **Build it** under a plan, or a short go-ahead ("yes, do it") | Planned first: the work is in the conversation |
| The project isn't a Git repository | The chat's own Claude answers it |

Kural's word classifier makes this call (the same one the Model Router uses). When it calls a big request small, you get
an ordinary answer, never a worse one.

## What happens to a big request

1. **The plan.** The model you picked (the lead) reads the code, read only, and splits the request into up to four
   tasks that don't wait on each other, split by file or module where possible. Each task lists its files. A request that
   can't be split stays one task: the lead simply does it, like an ordinary answer.
2. **Your OK.** A card shows the lead's approach and one row per agent: its task, the files it plans to change, and its
   model (your default picked). Change any agent's model, then press **Go ahead**. **Stop** ends it without changes. Or
   write what to change and press Enter: the lead plans again.
3. **The agents work at the same time.** Each gets its own git worktree: a copy of your files exactly as they are now,
   uncommitted changes and new files included. They change only their copy, never your files. Each knows its own files
   and the other agents' files: an edit to a file only another task lists is refused, and the agent says in its report
   what that file needs, for the lead to do after the merge. A file two tasks list is open to both. Commands they run ask
   you as usual. Your pictures go to every agent.
4. **The merge.** Kural merges the agents' work one after another. When two changed the same lines, the lead resolves
   the conflict. If it can't, that agent's work is left out, and the answer says so.
5. **Into your project.** The merged files come in through the same checkpoint as any change the AI makes, so **Files
   changed**, **Review**, **Undo** and **Restore code** work as always. A file you edited while the agents worked is
   merged with your edit; a real clash gets git's conflict markers, and the lead fixes it.
6. **The check.** The lead gets the merged diff (the biggest files are named instead, for it to read), runs the project's
   checks (tests, build, lint), fixes what doesn't fit together, and gives one answer: what each agent did and with which
   model, what it checked, and what's still open.

**Stop** at any point leaves your files as they were. **Finish now** (under the answer while agents work) stops the ones
still working and goes on with the finished ones.

## Good to know

- **Your repository stays as it is.** No branch is made, your index and your branch aren't touched, and the worktrees are
  removed when the answer ends. The agents' commits exist only in git's object store until git cleans it up.
- **Dependencies aren't copied.** Ignored folders such as `node_modules` aren't in the agents' copies, so they don't
  install packages there. They run the checks for their part that work without them; the lead runs the full checks after
  the merge, in your project.
- **When is it faster?** When the work splits into independent parts: several features, one module each, tests for
  separate files. Five features that all change the same central file split poorly: the merge and the lead's check
  take the time saved.
- **When is it cheaper?** Planning and the final check use the model you picked; the building uses the agents' model.
  Leading with Opus and building with Haiku or Sonnet saves most of your usage.
- **One conversation.** A split answer's lead gets the conversation so far from Kural. The chat's own Claude session
  doesn't take part in it, so at your next ordinary message it is handed what the agents did, and carries on in the same
  session.
- Messages you send while the agents work are answered right after, as your next message.
- **What it cost.** Kural's log ("Kural: Show Log") has one line per split answer: its time and tokens per phase (plan,
  worktrees, agents, merge, apply, check), each agent's, conflicts and refused edits. `node test/split-bench.live.js`
  measures split and ordinary answers on five fixed tasks (it uses your Claude usage).

See also [[Chat]] and [[Model Router]].
