# Documentación — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

Documentación del **Portal GlobalEffect**. Un archivo por tema, sin duplicados.

## ¿Qué buscas?

| Busco… | Está en |
|---|---|
| **Los diagramas** (verlos o editarlos) | [`diagramas/`](diagramas/README.md) |
| **El texto de la tesis** por entregas | [`tesis/`](tesis/README.md) |
| La guía de la materia y las entregas en Word | [`tesis/fuentes/`](tesis/fuentes/) |
| Qué hace la Fundación y sus programas | [`tesis/fuentes/analisis-academico.docx`](tesis/fuentes/analisis-academico.docx) (junio de 2025: aún nombra psicología y becas técnicas, que ya no están en el sistema) |
| **Qué falta por hacer** | [`estado/pendientes.md`](estado/pendientes.md) |
| Qué falta que entregue o decida la Fundación | [`estado/por-entregar.md`](estado/por-entregar.md) |
| Qué hay construido, por módulo | [`estado/progreso.md`](estado/progreso.md) |
| Cómo funciona una parte del sistema | [`referencia/`](referencia/) |
| Algo viejo | [`historico/`](historico/README.md) |

## Normas y documentación técnica (raíz de `docs/`)

Se quedan en la raíz porque las citan `CLAUDE.md`, `AGENTS.md` y decenas de archivos del código.

| Documento | Contenido |
|---|---|
| [02 · Arquitectura técnica](02-arquitectura-tecnica.md) | Capas, carpetas, decisiones y stack con versiones. |
| [03 · Módulos funcionales](03-modulos-funcionales.md) | Catálogo de módulos, portales y flujos. |
| [07 · Guía de desarrollo](07-guia-desarrollo.md) | Convenciones, RBAC, i18n, migraciones y Git. |
| [09 · Sistema visual](09-sistema-visual.md) | Norma visual. Va con [`.claude/rules/design-system.md`](../.claude/rules/design-system.md). |
| [Reglas de UX](ux-rules.md) | Encabezados, estados y formularios. Donde choque con la 09, manda esta. |

Los números que faltan pasaron al [histórico](historico/README.md) (01 y 05) o a [`diagramas/`](diagramas/README.md) (04).

## `estado/` — trabajo vivo

- **Avance:** [progreso](estado/progreso.md) · [pendientes](estado/pendientes.md) · [por entregar y decidir](estado/por-entregar.md) · [bitácora de decisiones](estado/bitacora-tesis.md)
- **Planes:** [pendientes grandes](estado/plan-pendientes-grandes.md) · [expediente académico](estado/plan-expediente-academico.md) · [costo por estudiante](estado/plan-costo-por-estudiante.md) · [Elly AI](estado/plan-elly-ai.md) · [rediseño como app web](estado/rediseno-app-web.md)
- **Revisiones:** [reunión del 20 dic 2026](estado/reunion-2026-12-20-filtros-estados-flujo.md) · [auditoría de roles](estado/auditoria-roles.md) · [coherencia de roles y módulos](estado/auditoria-coherencia-roles-modulos.md)
- **Servicios:** [servicios externos](estado/servicios-externos.md) · [pruebas de conocimiento de Elly](estado/pruebas-conocimiento.md)

## `referencia/` — cómo funciona cada parte

- **Portales:** [módulos por portal](referencia/modulos-por-portal.md) · [portal del estudiante](referencia/portal-estudiante.md) · [acciones por entidad](referencia/acciones-por-entidad.md)
- **Contabilidad:** [departamento](referencia/departamento-contabilidad.md) · [códigos de transacción](referencia/codigos-de-transaccion.md) · [API de RNC y cédula de la DGII](referencia/api-dgii-rnc.md)
- **Estándares de pantalla:** [gráficos](referencia/estandar-graficos.md) · [calendario](referencia/estandar-calendario.md) · [Gantt](referencia/estandar-gantt.md) · [exportaciones](referencia/exportaciones.md) · [referencia visual](referencia/ui-reference.html)
- **Integraciones:** [correo y acceso](referencia/correo-y-acceso-resend.md) · [mapas y Google Workspace](referencia/mapas-y-google-workspace.md) · [voz de Elly](referencia/voz-elly/README.md) · [skills de Claude](referencia/skills-de-claude.md)

## Fuera de git

`PENSUMS/` guarda los planes de estudio en PDF de cada universidad (UCATECI, UNPHU, UTESA). Solo están en este equipo:
**si se borran, no se recuperan** desde el repositorio.

## Base de datos

Las migraciones están en [`../db/migrations/`](../db/migrations/) y la guía en [`../db/README.md`](../db/README.md).
