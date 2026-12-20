#!/usr/bin/env bash
# Copie le jeu (page, styles, polices, scripts, musiques) dans les ressources de l'application Android.
# À lancer avant toute compilation (le workflow GitHub le fait ; en local : ./android/sync-assets.sh puis ./gradlew assembleDebug).
set -euo pipefail
cd "$(dirname "$0")/.."

dest=android/app/src/main/assets
rm -rf "$dest"
mkdir -p "$dest/music"
cp -R index.html css fonts js "$dest"/
shopt -s nullglob
for f in music/*.mp3 music/*.ogg; do cp "$f" "$dest/music/"; done

for need in index.html js/main.js js/ui.js css/style.css fonts/LilitaOne-latin.woff2; do
  [ -f "$dest/$need" ] || { echo "Fichier manquant dans l'application : $need" >&2; exit 1; }
done
echo "Jeu copié dans $dest : $(find "$dest" -type f | wc -l) fichiers, $(du -sh "$dest" | cut -f1)"
