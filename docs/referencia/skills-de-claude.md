# Skills de Claude Code para el Portal GlobalEffect

Inventario de las skills instaladas (15 dic 2026), clasificadas por prioridad para este proyecto.
Una skill se invoca escribiendo `/<nombre>` en Claude Code (p. ej. `/vectorlab-ux-skills:ux-audit`).

**Regla de oro:** ninguna skill está por encima de `CLAUDE.md`, `docs/ux-rules.md` y
`.claude/rules/design-system.md`. Varias skills de diseño proponen paletas, degradados, glassmorphism o
fuentes propias: en este portal **no se aplican**. Se usan por su método (auditar, ordenar, revisar), no
por su estética. El árbitro final sigue siendo `npm run audit:ui` y `npm run audit:seguridad`.

---

## Prioridad 1 — Diseño, UX y rendimiento

### 1.1 Auditoría y revisión (usar antes de cerrar cualquier pantalla)

| Skill | Para qué sirve | Cómo usarla aquí |
|---|---|---|
| `vectorlab-ux-skills:ux-audit` | Audita la pantalla o el conjunto de cambios contra TODAS las skills de VectorLab de abajo. | **La primera de la lista.** Pasarla al terminar una pantalla, antes del commit. |
| `design:accessibility-review` | Auditoría WCAG 2.1 AA: contraste, teclado, objetivos táctiles, lector de pantalla. | Complementa la regla `contraste-oscuro` de `e2e/ux-guard.spec.ts`; útil para la tesis (accesibilidad). |
| `antislop-human` | Contraste, teclado, foco y estados para personas reales; trae verificador de contraste. | Para comprobar tokens nuevos en claro Y oscuro (4,5:1). |
| `design:design-critique` | Crítica estructurada de usabilidad, jerarquía y consistencia sobre una captura o diseño. | Pasarle una captura de una pantalla antes de rehacerla. |
| `emil-design-eng` | El criterio de Emil Kowalski: pulido de UI, componentes, animación y detalles invisibles. | Revisión fina de componentes de `src/components/app/` y de las transiciones. |
| `antislop` | Filtro base contra la «UI genérica hecha por IA». Se carga con las otras `antislop-*`. | Siempre junto a `antislop-ui` al diseñar algo nuevo. |
| `vectorlab-ux-skills:anti-slop` | Rechaza glassmorphism, CTAs arcoíris, estados vacíos de caricatura. | Coincide con la regla «cero degradados»: refuerzo. |

### 1.2 Reglas finas de UX (VectorLab — una por tema)

Todas encajan con `docs/ux-rules.md`; úsalas sueltas cuando toques ese tema.

| Skill | Para qué sirve |
|---|---|
| `vectorlab-ux-skills:page-patterns` | Fija UN patrón por página (lista, detalle, formulario…). Encaja con «una pantalla, un propósito». |
| `vectorlab-ux-skills:surfaces` | Decide entre edición en línea, panel lateral o página. Encaja con `SidePanelForm`. |
| `vectorlab-ux-skills:forms` | Validación al salir del campo, error que se borra al corregir, menos campos. |
| `vectorlab-ux-skills:labels` | Etiqueta visible en todo campo; el placeholder solo como ejemplo. |
| `vectorlab-ux-skills:defaults` | Valores por defecto inteligentes y borradores que no se pierden. |
| `vectorlab-ux-skills:verbs` | Botones con verbo primero; prohíbe «OK» y «Aceptar». |
| `vectorlab-ux-skills:errors` | Mensajes de error que no culpan y dicen cómo arreglar. |
| `vectorlab-ux-skills:empty-states` | Vacíos con acción (regla 8 de ux-rules). |
| `vectorlab-ux-skills:loaders` | Qué cargador según la duración (nada < 100 ms, inline, skeleton). |
| `vectorlab-ux-skills:keyboard` | Acceso completo por teclado, foco visible, foco atrapado en diálogos. |
| `vectorlab-ux-skills:icon-buttons` | Cuándo una barra pasa a botones de solo icono (siempre con `aria-label`). |
| `vectorlab-ux-skills:spacing` | Ritmo 4/8 px y alineación óptica. |
| `vectorlab-ux-skills:typography` | Escalas tipográficas y límite de pesos. |
| `vectorlab-ux-skills:colour-palette` | Reparto 60-30-10 y elevación. Solo el método: la paleta es la del portal. |
| `vectorlab-ux-skills:viewports` | Que todo funcione de 375 a 1280 px sin scroll horizontal. |
| `vectorlab-ux-skills:motion` | Tokens de duración, curvas y qué propiedades se animan. |
| `vectorlab-ux-skills:transitions` | Entrada y salida de overlays y listas sin saltos de maquetación. |
| `vectorlab-ux-skills:reduced-motion` | Respeta `prefers-reduced-motion`. |

### 1.3 Construir y estilizar UI

| Skill | Para qué sirve | Cómo usarla aquí |
|---|---|---|
| `antislop-ui` | Reglas de color, maquetación, componentes y movimiento al construir interfaz. | Al crear o rehacer pantallas. |
| `antislop-layoutmobile` | Maquetas que se reacomodan del teléfono al escritorio: rejillas, desbordes, toques. | Portal del estudiante y del chofer (móvil primero). |
| `antislop-copywriting` | Textos de interfaz: títulos, tono, CTAs, sin muletillas de IA. | Al escribir claves nuevas de `messages/es.json`. |
| `design:ux-copy` | Microcopy, mensajes de error, estados vacíos, CTAs. | Igual que la anterior, más enfocada en UI. |
| `shadcn` | Añadir y gestionar componentes shadcn. | El portal usa shadcn/Radix: para traer un primitivo nuevo a `src/components/ui/`. |
| `ui-styling` | shadcn + Tailwind + Radix, temas, modo oscuro, formularios y tablas accesibles. | Apoyo técnico; los colores salen de los tokens del portal. |
| `frontend-design` | Dirección visual intencional, que no parezca plantilla. | Pantallas nuevas grandes (p. ej. la entrada, el Inicio). |
| `design-taste-frontend` | «Anti-slop» con inspector en navegador y bucle de mirar-y-corregir sobre capturas; también para paneles y ajustes. | Para pulir una pantalla con capturas reales. Ignorar sus direcciones de paleta. |
| `ui-ux-pro-max` | Base de datos de estilos, paletas, fuentes y patrones por stack. | Consulta de patrones (tablas, formularios, gráficas); **no** adoptar sus paletas ni fuentes. |
| `motion-design` | Principios de animación: tiempos, curvas, coreografía. | Micro-interacciones; siempre con los tokens `--duracion-*`. |
| `dataviz` | Reglas para cualquier gráfica: forma, color, ejes, leyendas, tarjetas de cifra. | Reportes › Resumen. Su paleta se cambia por `SERIE`/`status-*` y todo pasa por `ui/grafico/`. |

### 1.4 Sistema de diseño y marca

| Skill | Para qué sirve | Cómo usarla aquí |
|---|---|---|
| `design-system` | Arquitectura de tokens (primitivo → semántico → componente), especificaciones de componentes, validador de valores sueltos, presentaciones. | Ya generó el sistema publicado del portal. Usarla al crear o renombrar tokens. |
| `design:design-system` | Auditar, documentar o ampliar un sistema de diseño. | Para revisar que `globals.css` y las normas no se contradigan. |
| `design:design-handoff` | Especificaciones de entrega de un diseño al desarrollo. | Si llega un diseño de Figma para implementar. |
| `brand` | Voz de marca, identidad visual, mensajes. | Textos institucionales de la Fundación. |
| `design` | Diseño integral: identidad, logos, banners, iconos, presentaciones. | Piezas fuera del portal (redes, actos). |
| `banner-design` | Banners para redes, anuncios y portadas web. | Comunicación de la Fundación; no dentro del portal. |
| `design:user-research` / `design:research-synthesis` | Planear entrevistas y sintetizar hallazgos. | Capítulo de validación de la tesis (pruebas con estudiantes y personal). |

### 1.5 Rendimiento, posicionamiento y seguridad web

| Skill | Para qué sirve | Cómo usarla aquí |
|---|---|---|
| `posicionamiento-web` | SEO, visibilidad en IA, Core Web Vitals, SSR/prerender, accesibilidad, seguridad y «certificar antes de publicar». | **La de rendimiento principal.** Pasarla antes de cada despliegue grande en Vercel. |
| `searchfit-seo:technical-seo` | Auditoría técnica: rastreo, indexación, velocidad, datos estructurados. | Página pública (`/`) y la entrada. |
| `searchfit-seo:seo-audit` / `seo-check` | Auditoría completa o chequeo rápido de una página. | Solo la parte pública; el portal interno no se indexa. |
| `searchfit-seo:schema-markup` | JSON-LD (organización, sitio). | Ficha de la Fundación en la página pública. |
| `searchfit-seo:broken-links` | Enlaces rotos. | Antes de entregar la tesis. |
| `simplify` | Revisa el cambio buscando reutilización, simplificación y eficiencia, y lo aplica. | Tras una pantalla grande: quita duplicados y renders de más. |
| `code-review` | Revisa el diff buscando bugs y reglas de `CLAUDE.md` rotas. | Antes de empujar a `main`. |
| `security-review` | Revisión de seguridad de los cambios pendientes. | Junto a `npm run audit:seguridad`, sobre todo en acciones y rutas nuevas. |
| `run` | Arranca la app y la maneja para ver un cambio funcionando. | Verificar en el navegador real. |
| `claude-in-chrome` | Maneja Chrome: clics, formularios, capturas, consola. | Capturas antes/después y revisar errores de consola. |

---

## Prioridad 2 — Voz de Elly AI (ElevenLabs)

| Skill | Para qué sirve |
|---|---|
| `elevenlabs:text-to-speech` | Texto a voz: la voz de Elly. |
| `elevenlabs:speech-to-text` | Voz a texto (Scribe v2): dictar a Elly. |
| `elevenlabs:setup-api-key` / `elevenlabs:onboarding` | Configurar la clave o añadir ElevenLabs desde cero. |
| `elevenlabs:realtime` / `elevenlabs:speech-engine` | Voz en tiempo real y conversación. Hoy Elly es sin modo conversación: solo si se decide lo contrario. |
| `elevenlabs:agents`, `agents-platform`, `architect-*` (≈35) | Construir y administrar agentes de voz en la plataforma de ElevenLabs (pruebas, herramientas, memoria, latencia). No aplican mientras Elly viva en el portal. |
| `elevenlabs:voice-changer`, `voice-isolator`, `dubbing`, `music`, `sound-effects`, `creative-studio`, `code-tools` | Audio general; no forman parte del portal. |

Referencia del proyecto: `docs/referencia/voz-elly/`.

## Prioridad 3 — Calidad de código y forma de trabajar

| Skill | Para qué sirve |
|---|---|
| `claude-api` | Referencia de la API de Claude (modelos, caché, herramientas): para el cerebro de Elly AI. |
| `workflow-authoring` | Escribir flujos con varios agentes (solo cuando se piden). |
| `loop` / `schedule` | Repetir una tarea cada cierto tiempo, o programar un agente en la nube. |
| `update-config` / `fewer-permission-prompts` / `keybindings-help` | Ajustes de Claude Code: permisos, hooks, atajos. |
| `init` | Crear un `CLAUDE.md` (ya existe: no hace falta). |
| `skill-creator` / `plugin-authoring` | Crear skills o mods propios (p. ej. una skill «portal-globaleffect» con estas reglas). |
| `eval-builder` / `claude-approvals` | Medir la revisión de código o configurar aprobaciones en GitHub. |
| `ship` / `steward` | Empujar y vigilar un PR. Solo las escribe el usuario; aquí no hay PR (todo va a `main`). |

## Prioridad 4 — Documentos, tesis y presentaciones

| Skill | Para qué sirve |
|---|---|
| `anthropic-skills:docx` / `pdf` | Word y PDF: entregas de la tesis (`docs/tesis/`). |
| `anthropic-skills:pptx` / `slides` | Presentación de la defensa. |
| `anthropic-skills:xlsx` | Hojas de cálculo (p. ej. el catálogo contable). |
| `anthropic-skills:deep-research` | Investigación con fuentes: marco teórico. |
| `anthropic-skills:docs` / `google-workspace` | Documentos compartidos y Google Drive, Docs, Sheets. |
| `anthropic-skills:import-memory`, `morning`, `built-in-browser`, `chrome-browser`, `computer-use` | Utilidades del asistente; no son del proyecto. |

## Prioridad 5 — Video y animación (HyperFrames)

Para videos de la Fundación o un demo del portal para la defensa: `hyperframes` (empezar aquí),
`hyperframes-core`, `-animation`, `-audio`, `-cli`, `-creative`, `-keyframes`, `-registry`, `-studio`,
`media-use`, `product-launch-video` (demo o recorrido del portal), `slideshow`, `embedded-captions`,
`music-to-video`, `talking-head-recut`, `style-sampling`, `reverse-any-video`, `remotion-to-hyperframes`,
`figma` (traer diseños de Figma a un video).

## No usar en este proyecto

| Skill | Por qué |
|---|---|
| `genialia:*` (`agentes-ia`, `alta-crm`, `aplicar`, `auditar`, `diseno-ui`, `ideas`, `propuesta`, `radar`, `sitio-web`), `generador-propuestas` | Son de Genial Sense y GENIALiA. El portal es un proyecto personal: su marca y sus estándares no aplican. |
| `searchfit-seo:` de contenido (`content-strategy`, `content-brief`, `create-content`, `create-topic`, `keyword-*`, `internal-linking`, `on-page-seo`, `ai-visibility`, `translate-content`, `content-translation`, competidores) | Marketing de contenidos; el portal no es un blog ni compite en búsquedas. |
| `site-extractor` | Copia sitios existentes; no aplica. |

---

## Recetas para este portal

**Al terminar una pantalla**
1. `/vectorlab-ux-skills:ux-audit`
2. `/design:accessibility-review` (o `antislop-human` si solo cambió el color)
3. `npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad`
4. `/code-review` y luego commit a `main`.

**Para rehacer una pantalla vieja**
`/design:design-critique` con una captura → `antislop` + `antislop-ui` → `vectorlab-ux-skills:page-patterns`
y `surfaces` → construir → `/design-taste-frontend` para el bucle de capturas → receta anterior.

**Para rendimiento antes de un despliegue**
`/posicionamiento-web` (Core Web Vitals, SSR, seguridad) → `/simplify` sobre lo cambiado → `/run` para
medir en el navegador.

**Para tokens o componentes nuevos**
`/design-system` → añadir el token en `globals.css` y su patrón en `src/lib/` → `antislop-human` para el
contraste en claro y oscuro → actualizar el sistema de diseño publicado.
