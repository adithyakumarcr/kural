# Stands for install-deb.sh in a running copy: says the same words and installs nothing.
echo ready; go=; read -r go || true; [ "$go" = go ] || { echo "Kural didn't close" >&2; exit 7; }; echo going
