# Documentación — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

ERP institucional de la **Fundación Global Effect**: gestión académica, expedientes, patrocinio, operaciones, finanzas y solicitudes y aprobaciones, con el **portal del estudiante integrado**.
Toda la documentación del proyecto está centralizada en esta carpeta: **un archivo por tema**, sin duplicados.

## Cómo está organizada

| Parte | Carpeta | Para qué |
|---|---|---|
| **1. Tesis** | [`tesis/`](tesis/) | El texto de la tesis, una entrega por archivo (Primera a Sexta) según la guía de UCATECI, con sus anexos. **Empieza aquí** si lees esto por la tesis. |
| **2. Documentación técnica** | los archivos `01`–`09` y [`04-modelo-de-datos/`](04-modelo-de-datos/) | Cómo es el sistema: visión, arquitectura, módulos, datos, stack, guía de desarrollo y norma visual. Son la fuente de la tesis. |
| **3. Trabajo vivo** | [`estado/`](estado/), [`referencia/`](referencia/), [`prompts/`](prompts/) | Avance, pendientes, bitácora de decisiones, estándares de pantalla y descripciones funcionales que cambian cada semana. |
| **4. Histórico** | [`prototipo-base44/`](prototipo-base44/), [`fuentes-datos/`](fuentes-datos/) | Prototipo v1 y datos crudos de origen. No normativos. |

## Índice de la documentación técnica

| # | Documento | Contenido |
|---|---|---|
| 01 | [Visión y Alcance](01-vision-y-alcance.md) | Propósito, stack, roles, alcance y estado del proyecto. |
| 02 | [Arquitectura Técnica](02-arquitectura-tecnica.md) | Capas, estructura de carpetas y decisiones de arquitectura. |
| 03 | [Módulos Funcionales](03-modulos-funcionales.md) | Catálogo de los 31 módulos, portales y flujos automatizados. |
| 04 | [Modelo de Datos](04-modelo-de-datos/) | ERD, DFD, diccionario de datos y normalización. |
| 05 | [Plan de Trabajo](05-plan-de-trabajo.md) | Cronograma, próximos pasos y backlog de los 14 sprints. |
| 06 | [Plan de Entregas](06-plan-de-entregas.md) | Guía para producir las entregas de la tesis (E2–E6). |
| 07 | [Guía de Desarrollo](07-guia-desarrollo.md) | Convenciones, patrón de módulos, RBAC, i18n, migraciones y flujo de Git (para desarrollar). |
| 08 | [Stack Tecnológico](08-stack-tecnologico.md) | Stack definitivo (fuente de verdad): framework, Supabase Auth, integraciones, versiones. |
| 09 | [Sistema visual](09-sistema-visual.md) | Norma visual: tokens, tipografía, radios, sombras y patrones de pantalla. Va con [`.claude/rules/design-system.md`](../.claude/rules/design-system.md). |

> **La norma de diseño manda sobre el código.** Si una pantalla y
> [`09-sistema-visual.md`](09-sistema-visual.md) no coinciden, gana el documento.
> Es **el único** documento de diseño junto con las reglas de
> `.claude/rules/design-system.md`, que lo resumen para los agentes.

### 04 · Modelo de datos
- [Diagrama Entidad-Relación](04-modelo-de-datos/diagrama-entidad-relacion.md) — ERD Mermaid (global + por dominio) y matriz de relaciones.
- [Diagrama de Flujo de Datos (DFD)](04-modelo-de-datos/diagrama-flujo-datos.md) — contexto y procesos (Cuarta Entrega).
- [Diccionario de Datos](04-modelo-de-datos/diccionario-de-datos.md) — generado desde la BD real.
  ⚠️ Refleja el esquema hasta la migración `0019`, más el retiro de psicología (`0030`) y las solicitudes (`0031`). **Faltan en él** las migraciones `0020`–`0029` y `0032`–`0090` (transporte, Habitudes, inventario, Global 360, contabilidad, `estudiante_etapa`…); hay que regenerarlo desde la BD (85 tablas hoy).
- [Normalización y Escalabilidad](04-modelo-de-datos/normalizacion-y-escalabilidad.md) — SMART, 1NF–3NF, escalabilidad e IA.
- Formatos de diagrama: [`esquema.dbml`](04-modelo-de-datos/esquema.dbml) (dbdiagram.io) · [`diagrama-flujo-datos.drawio`](04-modelo-de-datos/diagrama-flujo-datos.drawio) (draw.io).

## Otras carpetas

| Carpeta | Contenido |
|---|---|
| [`estado/`](estado/) | Documentos vivos de avance: [progreso por pantalla](estado/progreso.md), [pendientes](estado/pendientes.md), [plan por etapas](estado/plan-etapas.md) e [inventario frente a fases](estado/inventario-vs-fases.md), [plan del expediente académico](estado/plan-expediente-academico.md) y [lo que falta entregar para cerrarlo](estado/entregables-expediente.md). |
| [`referencia/`](referencia/) | Descripciones funcionales vigentes: [módulos por portal](referencia/modulos-por-portal.md), [dependencias](referencia/dependencias.md), [códigos de transacción](referencia/codigos-de-transaccion.md), [voz de Elly](referencia/voz-elly/) y la [API de consulta de RNC/cédula de la DGII](referencia/api-dgii-rnc.md). |
| [`prompts/`](prompts/) | Prompts operativos para los agentes de IA: [rediseño de app web](prompts/rediseno-app-web.md), [portales por rol](prompts/portales-erp.md) y [Elly AI y automatización](prompts/agente-ia-y-automatizacion.md). |
| [`prototipo-base44/`](prototipo-base44/) | **Histórico, no normativo:** los documentos del prototipo v1 sobre Base44 (React + Vite). Ver su [README](prototipo-base44/README.md). |
| [`tesis/`](tesis/) | La tesis por entregas; en [`tesis/fuentes/`](tesis/fuentes/) la guía de la materia, la primera entrega aprobada y los documentos previos. |
| [`fuentes-datos/`](fuentes-datos/) | Datos crudos de origen: planificación de sprints (CSV) e [inventario del prototipo v1 frente al código actual](fuentes-datos/inventario-prototipo-vs-actual.md). No normativos. |

## Artefactos de base de datos (código)

| Ubicación | Contenido |
|---|---|
| [`../db/migrations/`](../db/migrations/) | Migraciones SQL numeradas por dominio (`0001`–`0090`; `0014` = integración con Supabase Auth; `0030` retira psicología; `0031` = solicitudes y aprobaciones; `0047` fin de cursos técnicos; `0065` roles definitivos; `0089` historial GPS; `0090` etapas del expediente). |
| [`../db/seed.sql`](../db/seed.sql) | Datos semilla: roles, permisos, usuario maestro, datos de prueba. |
| [`../db/README.md`](../db/README.md) | Guía de despliegue y verificación de la base de datos. |
| `../.env.example` | Plantilla de variables de entorno. |

## Estado del proyecto

El avance vivo está en [`estado/progreso.md`](estado/progreso.md) y lo abierto arriba de
[`estado/pendientes.md`](estado/pendientes.md). Las cifras de la tesis (migraciones, tablas, módulos) se toman del
repositorio el día que se escribe cada entrega.
