# Documentación — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

ERP institucional de la **Fundación Global Effect** (Portal GlobalEffect): gestión académica, expedientes,
patrocinio, operaciones, contabilidad, solicitudes y aprobaciones, con el portal del estudiante y del docente
integrados y el asistente **Elly AI**. Un archivo por tema, sin duplicados.

## Cómo está organizada

| Parte | Dónde | Para qué |
|---|---|---|
| **1. Tesis** | [`tesis/`](tesis/README.md) | El texto de la tesis, una entrega por archivo (primera a sexta) según la guía de UCATECI, con el anexo del diccionario de datos. **Empieza aquí** si lees esto por la tesis. Se pasa a Word con `npm run tesis:word`. |
| **2. Documentación técnica** | archivos `02`–`09`, [`ux-rules.md`](ux-rules.md), [`04-modelo-de-datos/`](04-modelo-de-datos/README.md), [`referencia/`](referencia/) | Cómo es el sistema: arquitectura y stack, módulos, datos, guía de desarrollo, norma visual y referencias funcionales. Son la fuente de la tesis. |
| **3. Trabajo vivo** | [`estado/`](estado/), [`prompts/`](prompts/) | Avance, pendientes, planes, lo que falta entregar o decidir, bitácora de decisiones y estándares de pantalla. Cambian cada semana. |
| **4. Histórico** | [`historico/`](historico/README.md), [`prototipo-base44/`](prototipo-base44/README.md), [`fuentes-datos/`](fuentes-datos/), [`entregables/`](entregables/) | Borradores, planes y prompts ya superados, el prototipo v1 y las fuentes originales. **No normativos**; sirven de antecedente en la tesis. |

## 1. Tesis

Ver el índice en [`tesis/README.md`](tesis/README.md): qué parte de la guía está en qué archivo y cómo se exporta.

## 2. Documentación técnica

| Documento | Contenido |
|---|---|
| [02 · Arquitectura técnica y stack](02-arquitectura-tecnica.md) | Capas, estructura de carpetas, decisiones de arquitectura y stack con versiones. |
| [03 · Módulos funcionales](03-modulos-funcionales.md) | Catálogo de módulos, portales y flujos automatizados. |
| [04 · Modelo de datos](04-modelo-de-datos/README.md) | Archivos editables de los diagramas; el modelo vigente está en la [cuarta entrega](tesis/4-cuarta-entrega.md) y su [anexo](tesis/anexo-diccionario-de-datos.md). |
| [05 · Plan de trabajo](05-plan-de-trabajo.md) | Cronograma original de 14 sprints (fuente de la planificación de la segunda entrega). |
| [07 · Guía de desarrollo](07-guia-desarrollo.md) | Convenciones, patrón de módulos, RBAC, i18n, migraciones y flujo de Git. |
| [09 · Sistema visual](09-sistema-visual.md) | Norma visual: tokens, tipografía, radios, sombras y patrones de pantalla. Va con [`.claude/rules/design-system.md`](../.claude/rules/design-system.md). |
| [Reglas de UX](ux-rules.md) | Norma del rediseño (encabezados, estados, formularios en panel lateral, estándar de elementos). Donde choque con la 09, manda esta. |
| [Acciones por entidad](acciones-por-entidad.md) | Registro central de acciones por entidad (ronda 4). |

**Referencias** ([`referencia/`](referencia/)): [módulos por portal](referencia/modulos-por-portal.md),
[portal del estudiante](referencia/portal-estudiante.md),
[departamento de contabilidad](referencia/departamento-contabilidad.md),
[códigos de transacción](referencia/codigos-de-transaccion.md),
[correo y acceso con Resend](referencia/correo-y-acceso-resend.md) (con la lista de configuración para probar),
[mapas y Google Workspace](referencia/mapas-y-google-workspace.md),
[API de RNC/cédula de la DGII](referencia/api-dgii-rnc.md) y [voz de Elly](referencia/voz-elly/README.md).

## 3. Trabajo vivo

| Documento | Contenido |
|---|---|
| [Progreso](estado/progreso.md) | Qué hay por módulo, su estado y qué falta. |
| [Pendientes](estado/pendientes.md) | Arriba, el «Resumen de lo abierto»; debajo, el historial de lo hecho y lo abierto. |
| [Por entregar y por decidir](estado/por-entregar.md) | Lo que tiene que conseguir o decidir la Fundación para que el sistema siga. |
| [Planes de los pendientes grandes](estado/plan-pendientes-grandes.md) | Prorrateo del transporte, sanciones, combustible del chofer, segregación contable, impuestos y conciliación, bandeja de aprobaciones. |
| [Plan del expediente académico](estado/plan-expediente-academico.md) · [Plan del costo por estudiante](estado/plan-costo-por-estudiante.md) · [Plan de Elly AI](estado/plan-elly-ai.md) | Planes por fases con su estado. |
| [Bitácora de la tesis](estado/bitacora-tesis.md) | Decisiones y cómo se verificaron, en orden cronológico. |
| [Auditoría de roles](estado/auditoria-roles.md) · [Coherencia de roles y módulos](estado/auditoria-coherencia-roles-modulos.md) | Revisión de permisos y menú por rol. |
| [Gráficos](estado/estandar-graficos.md) · [Calendario](estado/estandar-calendario.md) · [Gantt](estado/estandar-gantt.md) · [Exportaciones](estado/exportaciones.md) | Estándares de pantalla. |
| [Servicios externos](estado/servicios-externos.md) · [Pruebas de conocimiento](estado/pruebas-conocimiento.md) | Proveedores en uso y pruebas de la base de conocimiento de Elly AI. |
| [Rediseño como app web](prompts/rediseno-app-web.md) | Prompt del rediseño en curso. |

## 4. Histórico

[`historico/README.md`](historico/README.md) lista cada documento archivado, su ruta anterior y por qué se archivó.
Además: el prototipo v1 en [`prototipo-base44/`](prototipo-base44/README.md), la planificación de sprints en CSV en
[`fuentes-datos/`](fuentes-datos/) y la guía de la materia con las entregas previas en [`entregables/`](entregables/).

## Artefactos de base de datos (código)

| Ubicación | Contenido |
|---|---|
| [`../db/migrations/`](../db/migrations/) | Migraciones SQL numeradas (`0001`–`0201`). Hitos: `0014` Supabase Auth; `0030` retira Psicología; `0031` solicitudes; `0047` fin de cursos técnicos; `0065` y `0138` roles definitivos (`owner`, `developer`); `0144` permisos técnicos; `0154`–`0155` catálogo contable de 137 cuentas; `0176` verificación en dos pasos; `0200` reglamento por universidad; `0201` entrevista de ingreso. |
| [`../db/README.md`](../db/README.md) | Guía de despliegue y verificación de la base de datos. |

## Estado del proyecto

El avance vivo está en [`estado/progreso.md`](estado/progreso.md) y lo abierto arriba de
[`estado/pendientes.md`](estado/pendientes.md). Las cifras de la tesis (migraciones, tablas, módulos) se toman del
repositorio el día que se escribe cada entrega.
