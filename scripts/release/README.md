# Releasing Kural 2

The version is the one in `app/package.json` (and twice in `app/package-lock.json`); `RELEASE_NOTES.md` needs its block "What's new in …". All of it committed, all tests green (`scripts/kit/tests.sh`).

1. `scripts/release/push.sh "what is in it"` puts the files as one commit on the branch `release-<version>`. GitHub builds and tries it on Linux, Mac and Windows (`build-2.yml`).
2. `scripts/release/runs.py` shows how that goes. Something failed: repair, commit, step 1 again.
3. `scripts/release/release.sh <the green commit>` merges it into `main` and sets the tag. The tag's run releases the programs of the green run, signed on GitHub.
4. `node scripts/release/look.js` checks with Kural's own update code that the version is offered, signed and whole.

No key is on any computer: the signing key is a secret of the GitHub environment "release".
