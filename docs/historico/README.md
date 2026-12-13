# Histórico

Documentos que **ya no describen el sistema actual**. Se conservan porque registran cómo se pensó y se construyó el
proyecto, no porque sigan vigentes. **No son normativos:** si uno de ellos contradice a la tesis
([`../tesis/`](../tesis/README.md)), al código o a `CLAUDE.md`, ganan estos últimos. Pueden nombrar roles, módulos
o tecnologías que ya no existen (por ejemplo Psicología, cursos técnicos, el rol `super_admin` o librerías de
gráficas anteriores); se dejan como estaban para no reescribir la historia.

## Para qué sirven en la tesis

Son el **antecedente** del proyecto: muestran el alcance inicial, los planes por etapas, los prompts con los que se
encargó cada módulo a los agentes de IA y las revisiones de calidad. La tesis los usa como evidencia del proceso
(planificación, cambios de alcance, decisiones) junto con la [bitácora](../estado/bitacora-tesis.md), pero describe
el sistema tal como es hoy, desde el código.

## Qué hay y de dónde salió

| Documento | Ruta anterior | Por qué se archivó |
|---|---|---|
| [Visión y alcance](01-vision-y-alcance.md) | `docs/01-vision-y-alcance.md` | La reemplaza la [primera entrega](../tesis/1-primera-entrega.md). |
| [Borrador de la tesis (nov 2026)](borrador-tesis-nov-2026.md) | `docs/entregables/contexto-general.md` | Primer borrador de las seis entregas; lo sustituye [`docs/tesis/`](../tesis/README.md). |
| [Diagrama entidad-relación](diagrama-entidad-relacion.md) | `docs/04-modelo-de-datos/diagrama-entidad-relacion.md` | Lo supera la [cuarta entrega](../tesis/4-cuarta-entrega.md). |
| [Diagrama de flujo de datos](diagrama-flujo-datos.md) | `docs/04-modelo-de-datos/diagrama-flujo-datos.md` | Lo supera la cuarta entrega (describía búsqueda por embeddings, que no se usa). |
| [Inventario del prototipo frente al código](inventario-prototipo-vs-actual.md) | `docs/fuentes-datos/inventario-prototipo-vs-actual.md` | Comparación con el prototipo v1, ya cerrada. |
| [Área administrativa](area-administrativa.md) | `docs/referencia/area-administrativa.md` | Describe `/bandeja` y `/administrativo/*`, que hoy redirigen a `/inicio`. |
| [Plan por etapas](estado/plan-etapas.md) | `docs/estado/plan-etapas.md` | Plan de construcción por etapas, ya ejecutado o reemplazado. |
| [Inventario frente a fases](estado/inventario-vs-fases.md) | `docs/estado/inventario-vs-fases.md` | Cruce del plan con lo construido, ya cerrado. |
| [Informe de QA del portal](estado/informe-qa-portal.md) | `docs/estado/informe-qa-portal.md` | Auditoría del 24–25 nov 2026; lo abierto pasó a [`pendientes.md`](../estado/pendientes.md). |
| [Plan de experiencia de usuario](estado/plan-experiencia-de-usuario.md) | `docs/estado/plan-experiencia-de-usuario.md` | Plan del 26 nov 2026; las fases abiertas pasaron a `pendientes.md` y la norma vigente es [`ux-rules.md`](../ux-rules.md). |
| [Elly AI y automatización (prompt)](prompts/agente-ia-y-automatizacion.md) | `docs/prompts/agente-ia-y-automatizacion.md` | Encargo original de Elly AI; el estado está en [`plan-elly-ai.md`](../estado/plan-elly-ai.md). |
| [Portales por rol (prompt)](prompts/portales-erp.md) | `docs/prompts/portales-erp.md` | Encargo original de los portales por rol. |
| [Plan del ERP contable](prompts/plan-contabilidad-erp.md) | `docs/prompts/plan-contabilidad-erp.md` | Plan por fases de Contabilidad, ya construido. Lo citan los comentarios de las migraciones `0048`, `0050` y `0051`. |
| [Módulo de contabilidad (prompt)](prompts/modulo-contabilidad.md) | `docs/prompts/modulo-contabilidad.md` | Encargo original del módulo contable. |
| [Portal de contabilidad (prompt)](prompts/portal-contabilidad.md) | `docs/prompts/portal-contabilidad.md` | Especificación original; la citan los comentarios de las migraciones `0036`, `0037` y `0039`. |

Las migraciones no se editan una vez aplicadas, así que sus comentarios siguen citando la ruta anterior: esta tabla
es la que permite seguir esas referencias.

## Otros históricos que no se movieron

- [`../prototipo-base44/`](../prototipo-base44/README.md): el prototipo v1 sobre Base44. Se queda en su ruta porque
  lo citan `CLAUDE.md`, `AGENTS.md` y `src/lib/expedientes.ts`.
- [`../fuentes-datos/`](../fuentes-datos/): la planificación original de sprints exportada de ClickUp (CSV), fuente
  de la planificación de la [segunda entrega](../tesis/2-segunda-entrega.md).
- [`../entregables/`](../entregables/): la guía de entregas de la materia, la primera entrega aprobada y los
  documentos previos en Word y PDF.
