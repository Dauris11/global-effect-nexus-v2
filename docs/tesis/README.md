# Tesis — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

Proyecto de grado (UCATECI, ISC 109 Proyecto Integrador de Conocimientos). Esta carpeta reúne **el texto de la
tesis**, una entrega por archivo, en el orden y con las secciones que pide la guía de la materia
([`fuentes/guia-entregas.pdf`](fuentes/guia-entregas.pdf)). Todo lo que se afirma aquí sale del código y de la base
de datos del proyecto; cada documento indica al principio de qué archivos sale.

El resto de `docs/` es documentación técnica y de trabajo (ver [`../README.md`](../README.md)): sirve de fuente
para la tesis, pero no es la tesis.

## Entregas

| Entrega | Secciones (según la guía) | Documento |
|---|---|---|
| Primera | Descripción general · Planteamiento del problema · Alcance · Justificación · Posicionamiento | [1-primera-entrega.md](1-primera-entrega.md) |
| Segunda | Limitaciones · Planificación · Plan de marketing · Objetivo general | [2-segunda-entrega.md](2-segunda-entrega.md) |
| Tercera | Objetivos específicos · Marco teórico · Vulnerabilidad del sistema | [3-tercera-entrega.md](3-tercera-entrega.md) |
| Cuarta | Diagrama entidad-relación · Diagrama de flujo de datos · Diccionario de datos | [4-cuarta-entrega.md](4-cuarta-entrega.md) |
| Quinta | Estándares del sistema · Reglas de negocio · Diseño de reportes | [5-quinta-entrega.md](5-quinta-entrega.md) |
| Sexta | Introducción · Conclusión · Bibliografía | [6-sexta-entrega.md](6-sexta-entrega.md) |

## Anexos

| Anexo | Contenido |
|---|---|
| [Diccionario de datos completo](anexo-diccionario-de-datos.md) | Todas las tablas del esquema `public`, generado desde la base real. |
| [Bitácora de decisiones](../estado/bitacora-tesis.md) | Registro cronológico: qué se pidió, qué se decidió y por qué, cómo se verificó. Es la evidencia del proceso. |
| [Modelo de datos](../04-modelo-de-datos/) | Fuentes de los diagramas (`esquema.dbml`, `.drawio`) para exportarlos como imagen. |
| [Fuentes de la materia](fuentes/) | Guía de entregas, primera entrega aprobada y documentos previos en Word y PDF. |

## Cómo se mantiene

- **Marcadores.** Donde falta un dato que solo tiene el autor (montos, fechas de reuniones, cifras de la
  Fundación) el texto dice `[Dato a completar por el autor: …]`. Antes de entregar, buscar ese texto y llenarlo.
- **Al cerrar un módulo o una decisión** se anota en la bitácora y, si cambia el alcance, las reglas de negocio o
  los reportes, se actualiza la entrega correspondiente. La tesis describe el sistema como es, no como se planeó.
- **Para entregar en Word o PDF:** `pandoc docs/tesis/1-primera-entrega.md -o primera-entrega.docx` (los diagramas
  Mermaid se exportan antes como imagen, p. ej. con `npx @mermaid-js/mermaid-cli`).
- **Nombres:** proyecto «Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global
  Effect», producto «Portal GlobalEffect», asistente «Elly AI». Ningún otro nombre.
