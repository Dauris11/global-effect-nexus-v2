# Modelo de datos — fuentes de los diagramas

El modelo de datos vigente (diagrama entidad-relación por dominio, diagrama de flujo de datos, diccionario y
normalización) está en la tesis:

- [Cuarta entrega](../tesis/4-cuarta-entrega.md): ERD por dominio, DFD de nivel 0 y 1, resumen del diccionario y
  la sección «Normalización y escalabilidad».
- [Anexo: diccionario de datos completo](../tesis/anexo-diccionario-de-datos.md): las 125 tablas del esquema
  `public`, generado desde la base real (12 dic 2026).

Esta carpeta solo guarda los archivos editables de los diagramas, para exportarlos como imagen:

| Archivo | Herramienta | Estado |
|---|---|---|
| [`esquema.dbml`](esquema.dbml) | dbdiagram.io | **Desactualizado:** describe el esquema de los primeros sprints. Regenerarlo desde la base antes de exportarlo. |
| [`diagrama-entidad-relacion.drawio`](diagrama-entidad-relacion.drawio) | draw.io | **Desactualizado:** todavía dibuja las tablas de Psicología (retiradas en la `0030`). |
| [`diagrama-flujo-datos.drawio`](diagrama-flujo-datos.drawio) | draw.io | **Desactualizado:** todavía dibuja el actor Psicólogo y su proceso. |

Los diagramas Mermaid de la cuarta entrega son la versión vigente. Las versiones anteriores en Markdown están en
[`docs/historico/`](../historico/README.md).

El DDL fuente son las migraciones de [`db/migrations/`](../../db/migrations/); la guía de despliegue está en
[`db/README.md`](../../db/README.md).
