# sourced: the release commits are by whoever made the last one on main (name and GitHub's no-reply address), never by this computer's own Git settings
GIT_AUTHOR_NAME=$(git log -1 --format=%an origin/main); GIT_AUTHOR_EMAIL=$(git log -1 --format=%ae origin/main); case "$GIT_AUTHOR_EMAIL" in *@users.noreply.github.com) ;; *) echo "the last commit on main has no no-reply address"; exit 1;; esac
export GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
version(){ git show "$1:app/package.json" | sed -nE 's/^  "version": "(2\.[0-9A-Za-z.-]+)",?$/\1/p' | grep .; }
