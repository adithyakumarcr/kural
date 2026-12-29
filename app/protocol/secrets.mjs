// The one function that decides what a secret file is, for every way text or files leave the computer (moved from 1.x:
// lib/enhance/repo-tools.js). Everybody asks isSecret(): reading for the page, chips, prompts, the preview's static server. The page asks
// it too (mayHold), so it stands here, where both can load it; the host's name for it is core/secrets.js.
// By name only, so it needs no disk. Give it the path inside the repository; check the target of a link too.

// Folders that are private as a whole (.git holds remotes with tokens).
const SECRET_DIRS = new Set([".git", ".ssh", ".gnupg", ".aws", ".azure", ".kube", ".docker", ".gcloud", ".password-store"]);
// Files that hold secrets. Example files (.env.example …) are meant to be shared.
const SECRET_FILES = [
  /^\.env$/i, /^\.env\.(?!example$|sample$|template$|dist$|defaults?$)[^/]+$/i, /\.env$/i, /^\.envrc$/i, /^\.env[-_](?!example$|sample$|template$|dist$|defaults?$)[^/]+$/i,
  /\.(pem|key|p8|ovpn|p12|pfx|jks|keystore|ppk|der|crt|cer|gpg|pgp|asc|kdbx|tfstate|tfvars)$/i, /\.tfstate\./i,
  /^id_(rsa|dsa|ecdsa|ed25519)([._-].*)?$/i, /^passwords?\.(txt|ya?ml|json|csv)$/i, /firebase-adminsdk.*\.json$/i, /^(known_hosts|authorized_keys)$/i,
  /^\.claude\.json(\.backup.*)?$/i /* the keys of his connectors */,
  /^\.(npmrc|pypirc|netrc|git-credentials|htpasswd|pgpass|my\.cnf|s3cfg|boto|dockercfg|vault-token)$/i, /^_netrc$/i,
  /^service[-_]?account.*\.json$/i, /^kubeconfig$/i, /token(s)?\.(json|txt|ya?ml)$/i,
  /^auth\.json$/i, /^\.?htaccess$/i, /^wp-config\.php$/i, /^local\.settings\.json$/i, /^appsettings\.(production|secrets?)\.json$/i,
];
// Everything named after them (credentials, secrets.yaml, client_secret.json), but not a program: secrets.js is where the code that handles
// them lives, and every question about it would teach people to say yes. In a folder of that name it counts again.
const NAMED = /credential|secret/i, KEPT = /^\.?(secrets?|credentials?)$/i, CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|pyi?|go|rs|java|kts?|scala|cs|c|cc|cpp|cxx|h|hh|hpp|mm?|swift|rb|php|lua|dart|exs?|erl|hs|clj|css|scss|html)$/i;
// In a folder of that name every other file is one too (secrets/prod.yaml), but not what explains it.
const TOLD = /\.(md|rst|example|sample|template|dist)$|^(readme|license|\.git(ignore|keep))$/i;

const isSecret = (p) => {
  // (Windows reads ".env.", ".env " and ".env::$DATA" as ".env": so do we, everywhere)
  const parts = String(p || "").split(/[\\/]/).map((x) => x.replace(/:[^:]*:\$\w+$/, "").replace(/(?<=[^. ])[. ]+$/, "")).filter(Boolean);
  if (!parts.length) return false;
  return parts.some((x) => SECRET_DIRS.has(x.toLowerCase())) || SECRET_FILES.some((re) => re.test(parts.at(-1)))
    || (parts.slice(0, -1).some((x) => KEPT.test(x)) && !CODE.test(parts.at(-1)) && !TOLD.test(parts.at(-1)))
    || (NAMED.test(parts.at(-1)) && (!CODE.test(parts.at(-1)) || parts.slice(0, -1).some((x) => KEPT.test(x))));
};
/** The same for a file he adds from anywhere: a folder far above it that is called "secrets" says nothing about it, a private folder does. */
const mayHold = (p) => { const l = String(p || "").split(/[\\/]/).filter(Boolean); return /^([\\/]|[a-z]:)/i.test(p || "") ? isSecret(l.at(-1)) || l.some((x) => SECRET_DIRS.has(x.toLowerCase())) : isSecret(p); };
/** A line of a terminal (or any short text) that may hold a password or a key: nothing of it is kept, shown again or sent (moved from 1.x: lib/tab/activity.js). Rather one too many. */
const LINE = /(pass(word|wd|phrase|code)?|pwd|secret|token|credentials?|api[_-]?key|auth)["']?\s*[=:]|--?(pass(word|wd|phrase)?|secret|token|api-?key|auth)[= ]|bearer\s|authorization:|\b(mysql|mariadb|mysqldump|psql|mongo(sh)?|sshpass|redis-cli)\b.*\s-[pa]\S*|\bcurl\b.*\s(-u|--user)\s|:\/\/[^\s\/:@]+:[^\s\/@]+@|x-api-key|private[_-]?key|-----BEGIN|\bsudo\s.*-S\b|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|glpat-|sk-[A-Za-z0-9_-]{20,}|xox[baprs]-|eyJ[A-Za-z0-9_-]{10,}\./i;
const secretLine = (t) => LINE.test(String(t || ""));
export { isSecret, mayHold, secretLine, SECRET_DIRS, SECRET_FILES };
