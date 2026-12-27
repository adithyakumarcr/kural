<script setup>
// What stands behind the name of a repo in Source Control: branch, sync, and the menu with everything else. row: in the list of repos. bare: only the menu, the rest stands in the list. Owner: code-side
import { computed } from "vue";
import { S, code } from "../../core/store.js";
import { Co, Act } from "./ci.js"; import { git, status, behind, branchesOf, abortMerge, log, sha } from "../../core/git.js"; import { ahead } from "./log.js"; import { runTerm } from "../../core/terminals.js"; import { folderGone } from "../../core/faults.js";
import { headOf, branchOf, sync, syncing, published, stage, unstage, discard, undoCommit, checkout, kb } from "./util.js";
const p = defineProps({ repo: String, full: Boolean, many: Boolean, row: Boolean, bare: Boolean }), emit = defineEmits(["menu", "pick", "commit", "output"]), x = computed(() => status(p.repo)), up = computed(() => ahead(p.repo)), down = computed(() => behind(p.repo)), run = computed(() => syncing.value === p.repo), name = computed(() => branchOf(p.repo));
const branches = () => emit("pick", { hint: "Select a branch or tag to checkout", items: [{ t: "Create new branch...", n: "add", do: create }, ...branchesOf(p.repo).map((b) => ({ t: b, d: b === name.value ? "current" : ((c) => (c ? sha(c, 7) : ""))(log(p.repo, b)[0]), n: "branch", do: () => checkout(p.repo, b) }))] });
const create = () => setTimeout(() => emit("pick", { hint: "Branch name", note: "Please provide a new branch name (Press 'Enter' to confirm or 'Escape' to cancel)", ok: (v) => { const n = v.replace(/\s+/g, "-"); if (!n || /[~^:?*[\\]|\.\.|\/$/.test(n)) return "This is not a name for a branch."; if (branchesOf(p.repo).includes(n)) return `A branch named "${n}" already exists.`; checkout(p.repo, n); } }));
const shell = (cmd) => { S.termOpen = true; S.cwd[S.projectId] = p.repo; runTerm(cmd); };
function more(e) {
  const i = x.value.index, w = x.value.work, m = git(p.repo).merge; emit("menu", e, [{ t: "Pull", do: () => sync(p.repo, "pull") }, { t: "Push", do: () => sync(p.repo, "push") }, { t: "Checkout to...", do: branches }, { t: "Fetch", do: () => sync(p.repo, "fetch") }, ...(m ? [{ line: 1 }, { t: "Abort Merge", do: () => abortMerge(p.repo) }] : []), { line: 1 },
    { t: "Commit", sub: [{ t: "Commit", k: kb("mod Enter"), off: !i.length && !w.length, do: () => emit("commit") }, { t: "Commit (Amend)", do: () => emit("commit", "amend") }, { line: 1 }, { t: "Commit Staged", off: !i.length, do: () => emit("commit") }, { t: "Commit All", off: !i.length && !w.length, do: () => { stage(w); emit("commit"); } }, { line: 1 }, { t: "Undo Last Commit", off: !up.value, do: () => { const x = undoCommit(p.repo); if (x && !code.value.msg[p.repo]?.trim()) code.value.msg[p.repo] = [x.msg, x.body].filter(Boolean).join("\n\n"); } }] },
    { t: "Changes", sub: [{ t: "Stage All Changes", off: !w.length, do: () => stage(w) }, { t: "Unstage All Changes", off: !i.length, do: () => unstage(i) }, { t: "Discard All Changes", off: !w.length, do: () => discard(w) }] },
    { t: "Pull, Push", sub: [{ t: "Sync", do: () => sync(p.repo) }, { line: 1 }, { t: "Pull", do: () => sync(p.repo, "pull") }, { t: "Push", do: () => sync(p.repo, "push") }, { line: 1 }, { t: "Fetch", do: () => sync(p.repo, "fetch") }] },
    { t: "Branch", sub: [{ t: "Create Branch...", do: create }, { t: "Publish Branch...", off: published(p.repo), do: () => sync(p.repo, "push") }] },
    { t: "Stash", sub: [{ t: "Stash", off: !i.length && !w.length, do: () => shell("git stash") }, { t: "Pop Latest Stash", off: !git(p.repo).stash.length, do: () => shell("git stash pop") }] }, { line: 1 }, { t: "Show Git Output", do: () => emit("output") }], "More for " + p.repo);
}
defineExpose({ branches, more });
</script>
<template><span class="acs ra"><template v-if="!bare && !folderGone(repo)"><button class="hdb" :title="`${repo} (Git), Checkout Branch/Tag...`" @click.stop="branches"><Co n="branch" :s="14" /><span class="ell">{{ headOf(repo) }}</span></button>
  <button class="hdb sy" :title="published(repo) ? 'Synchronize Changes' : 'Publish Branch'" :aria-label="published(repo) ? 'Synchronize Changes' : 'Publish Branch'" @click.stop="sync(repo)"><Co :n="published(repo) || run ? 'sync' : 'cloudUpload'" :s="14" :class="{ turn: run }" /><span v-if="(up || down) && published(repo)">{{ down }}<Co n="arrowDown" :s="10" /> {{ up }}<Co n="arrowUp" :s="10" /></span></button></template>
  <Act v-if="full && !bare" n="check" t="Commit" :disabled="!x.index.length && !x.work.length" @click.stop="emit('commit')" /><Act n="more" t="Views and More Actions..." aria-haspopup="menu" :class="{ mr: row }" @click.stop="more" /></span></template>
<style scoped>
.ra{min-width:0;flex:0 1 auto}.hdb{flex:0 1 auto;display:flex;align-items:center;gap:3px;height:20px;padding:0 3px;border-radius:5px;color:var(--t2);font-size:12px;font-weight:400;min-width:0;line-height:20px}.hdb:hover{background:var(--tool);color:var(--t1)}.sy{flex:none}.sy .ci{vertical-align:-1px}.mr{display:none!important}.rw:hover .mr,.rw:focus-within .mr{display:inline-grid!important}.turn{animation:t 1.2s linear infinite}@keyframes t{to{transform:rotate(360deg)}}
</style>
