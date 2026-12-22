#!/usr/bin/env bash
# Disegna i diagrammi in PNG su fondo bianco, pronti da incollare nella presentazione
# (GinVault_Discussione_finale.pptx): diagrammi/png/<nome>.png, per i .mmd qui accanto
# e per le versioni accorciate in per-slide/. Serve Node (npx). I PNG non vanno su git.
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"
OUT="$QUI/png"; mkdir -p "$OUT"
for f in "$QUI"/*.mmd "$QUI"/per-slide/*.mmd; do
  nome="$(basename "$f" .mmd)"
  [[ "$f" == */per-slide/* ]] && nome="slide-$nome"
  npx -y -p @mermaid-js/mermaid-cli mmdc -q -i "$f" -o "$OUT/$nome.png" -c "$QUI/tema-carta.json" -b white -s 3
  echo "$nome.png"
done
