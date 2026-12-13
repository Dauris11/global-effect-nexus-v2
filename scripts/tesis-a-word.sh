#!/usr/bin/env bash
# Convierte la tesis (docs/tesis/*.md) a Word con pandoc.
#
# Por qué un script y no un comando suelto: la tesis se entrega en Word, pero se escribe en Markdown para que viva
# junto al código y se pueda revisar en git. Este script deja los .docx en docs/tesis/word/ (fuera de git: se
# regeneran) con el mismo formato cada vez, en lugar de depender de que alguien recuerde las opciones de pandoc.
#
# Uso:  npm run tesis:word        (o: bash scripts/tesis-a-word.sh)
#
# Salida:
#   docs/tesis/word/<entrega>.docx      una por archivo (1 a 6 y el anexo)
#   docs/tesis/word/tesis-completa.docx las seis entregas y el anexo en un solo documento
#
# Estilos: si existe docs/tesis/plantilla-referencia.docx se usa como --reference-doc (fuentes, márgenes, estilos
# de título de la universidad). Para crearla: genera un .docx con este script, ábrelo en Word, ajusta los estilos
# («Título 1», «Normal», etc.) y guárdalo con ese nombre.

set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TESIS="$RAIZ/docs/tesis"
SALIDA="$TESIS/word"
PLANTILLA="$TESIS/plantilla-referencia.docx"

if ! command -v pandoc >/dev/null 2>&1; then
  echo "No se encontró pandoc. Instálalo con:  brew install pandoc" >&2
  exit 1
fi

# Opciones comunes. Los enlaces relativos a otros .md del repo quedan como texto con hipervínculo roto en Word:
# la tesis cita archivos del repositorio como fuente, y eso basta en papel.
OPCIONES=(--from=gfm --toc --toc-depth=3 --metadata=lang:es-DO --resource-path="$TESIS")
if [[ -f "$PLANTILLA" ]]; then
  OPCIONES+=(--reference-doc="$PLANTILLA")
  echo "Plantilla de estilos: docs/tesis/plantilla-referencia.docx"
else
  echo "Sin plantilla de estilos (docs/tesis/plantilla-referencia.docx no existe): se usan los de pandoc."
fi

# Los diagramas Mermaid solo se dibujan si está mermaid-filter (npm i -g mermaid-filter); si no, quedan como
# bloque de código y hay que exportarlos aparte como imagen (p. ej. npx @mermaid-js/mermaid-cli).
if command -v mermaid-filter >/dev/null 2>&1; then
  OPCIONES+=(--filter=mermaid-filter)
  echo "Diagramas Mermaid: se dibujan con mermaid-filter."
else
  echo "Aviso: mermaid-filter no está instalado; los diagramas Mermaid quedan como código."
fi

mkdir -p "$SALIDA"

# Orden de la tesis: las seis entregas y después el anexo.
ARCHIVOS=(
  1-primera-entrega.md
  2-segunda-entrega.md
  3-tercera-entrega.md
  4-cuarta-entrega.md
  5-quinta-entrega.md
  6-sexta-entrega.md
  anexo-diccionario-de-datos.md
)

fallos=0
for archivo in "${ARCHIVOS[@]}"; do
  nombre="${archivo%.md}"
  if pandoc "${OPCIONES[@]}" -o "$SALIDA/$nombre.docx" "$TESIS/$archivo"; then
    echo "  ok  word/$nombre.docx"
  else
    echo "  ERROR al convertir $archivo" >&2
    fallos=$((fallos + 1))
  fi
done

# Documento completo: pandoc concatena los archivos en el orden dado, con un solo índice al principio.
COMPLETOS=()
for archivo in "${ARCHIVOS[@]}"; do COMPLETOS+=("$TESIS/$archivo"); done
if pandoc "${OPCIONES[@]}" \
    --metadata=title:"Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect" \
    -o "$SALIDA/tesis-completa.docx" "${COMPLETOS[@]}"; then
  echo "  ok  word/tesis-completa.docx"
else
  echo "  ERROR al generar tesis-completa.docx" >&2
  fallos=$((fallos + 1))
fi

if (( fallos > 0 )); then
  echo "Terminó con $fallos error(es)." >&2
  exit 1
fi
echo "Listo: documentos en docs/tesis/word/"
