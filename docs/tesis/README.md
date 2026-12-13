# Tesis — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

Proyecto de grado (UCATECI, ISC 109 Proyecto Integrador de Conocimientos). Esta carpeta reúne **el texto de la
tesis**, una entrega por archivo, en el orden y con las secciones que pide la guía de la materia
([`guia-entregas.pdf`](../entregables/guia-entregas.pdf)). Todo lo que se afirma aquí sale del código y de la base
de datos del proyecto; cada documento indica al principio de qué archivos sale.

El resto de `docs/` es documentación técnica y de trabajo (ver [`../README.md`](../README.md)): sirve de fuente
para la tesis, pero no es la tesis.

## Estructura según la guía

| Entrega | Parámetro de la guía | Dónde está |
|---|---|---|
| **Primera** | Descripción general del proyecto | [1-primera-entrega.md](1-primera-entrega.md) |
| | Planteamiento del problema | [1-primera-entrega.md](1-primera-entrega.md) |
| | Alcance | [1-primera-entrega.md](1-primera-entrega.md) |
| | Justificación | [1-primera-entrega.md](1-primera-entrega.md) |
| | Posicionamiento | [1-primera-entrega.md](1-primera-entrega.md) |
| **Segunda** | Limitaciones | [2-segunda-entrega.md](2-segunda-entrega.md) |
| | Planificación | [2-segunda-entrega.md](2-segunda-entrega.md) |
| | Plan de marketing | [2-segunda-entrega.md](2-segunda-entrega.md) |
| | Objetivo general | [2-segunda-entrega.md](2-segunda-entrega.md) |
| **Tercera** | Objetivos específicos | [3-tercera-entrega.md](3-tercera-entrega.md) |
| | Marco teórico | [3-tercera-entrega.md](3-tercera-entrega.md) |
| | Vulnerabilidad del sistema | [3-tercera-entrega.md](3-tercera-entrega.md) |
| **Cuarta** | Diagrama entidad-relación (ERD) | [4-cuarta-entrega.md](4-cuarta-entrega.md) §1 |
| | Diagrama de flujo de datos (DFD) | [4-cuarta-entrega.md](4-cuarta-entrega.md) §2 |
| | Diccionario de datos | [4-cuarta-entrega.md](4-cuarta-entrega.md) §3 y el [anexo completo](anexo-diccionario-de-datos.md) |
| | Normalización y escalabilidad (sustento del diseño) | [4-cuarta-entrega.md](4-cuarta-entrega.md) §4 |
| **Quinta** | Estándares del sistema | [5-quinta-entrega.md](5-quinta-entrega.md) |
| | Reglas de negocio | [5-quinta-entrega.md](5-quinta-entrega.md) |
| | Diseño de reportes | [5-quinta-entrega.md](5-quinta-entrega.md) |
| **Sexta** | Introducción | [6-sexta-entrega.md](6-sexta-entrega.md) |
| | Conclusión | [6-sexta-entrega.md](6-sexta-entrega.md) |
| | Bibliografía | [6-sexta-entrega.md](6-sexta-entrega.md) |

En el documento final la **Introducción** de la sexta entrega va al principio y la **Conclusión** y la
**Bibliografía** al final, con el anexo detrás.

## Anexos y fuentes

| Anexo | Contenido |
|---|---|
| [Diccionario de datos completo](anexo-diccionario-de-datos.md) | Las 125 tablas del esquema `public`, generado desde la base real. |
| [Bitácora de decisiones](../estado/bitacora-tesis.md) | Registro cronológico: qué se pidió, qué se decidió y por qué, cómo se verificó. Es la evidencia del proceso. |
| [Modelo de datos](../04-modelo-de-datos/README.md) | Archivos editables de los diagramas (`esquema.dbml`, `.drawio`) para exportarlos como imagen. |
| [Fuentes de la materia](../entregables/) | Guía de entregas, plan de entregas, primera entrega aprobada y documentos previos en Word y PDF. |
| [Histórico](../historico/README.md) | Borradores y planes anteriores: antecedente del proyecto, no describen el sistema actual. |

## Pasar la tesis a Word

```bash
brew install pandoc        # una sola vez
npm run tesis:word         # = bash scripts/tesis-a-word.sh
```

Deja en `docs/tesis/word/` (fuera de git; se regenera) un `.docx` por entrega, el del anexo y
`tesis-completa.docx` con todo junto, cada uno con índice. Detalles:

- **Estilos de la universidad:** si existe `docs/tesis/plantilla-referencia.docx`, pandoc toma de ahí fuentes,
  márgenes y estilos de título. Para crearla, genera un `.docx`, ajusta los estilos en Word y guárdalo con ese
  nombre.
- **Diagramas Mermaid** (cuarta entrega): se dibujan solo si está instalado `mermaid-filter`
  (`npm i -g mermaid-filter`). Si no, quedan como bloque de código y hay que exportarlos como imagen aparte
  (p. ej. con `npx @mermaid-js/mermaid-cli`) y pegarlos en Word.
- Revisa en Word la portada, la numeración de páginas y el índice antes de entregar: pandoc no los arma según la
  norma de la universidad.

## Cómo se mantiene

- **Marcadores.** Donde falta un dato que solo tiene el autor (montos, fechas de reuniones, cifras de la
  Fundación) el texto dice `[Dato a completar por el autor: …]`. Antes de entregar, buscar ese texto y llenarlo.
- **Al cerrar un módulo o una decisión** se anota en la bitácora y, si cambia el alcance, las reglas de negocio o
  los reportes, se actualiza la entrega correspondiente. La tesis describe el sistema como es, no como se planeó.
- **Nombres:** proyecto «Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global
  Effect», producto «Portal GlobalEffect», asistente «Elly AI». Ningún otro nombre.
