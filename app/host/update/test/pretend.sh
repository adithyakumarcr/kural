# Stands for install-deb.sh in a running copy: says the same words and installs nothing.
# <data>/pretend with a number: ends with it at once, as 126 = he closed the password window, 5 = the file didn't pass
no=$(cat "$(dirname "$1")/../pretend" 2>/dev/null) && exit "$no"
echo ready; go=; read -r go || true; [ "$go" = go ] || { echo "Kural didn't close" >&2; exit 7; }; echo going
