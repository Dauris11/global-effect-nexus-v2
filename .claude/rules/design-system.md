# Reglas de diseño — Portal GlobalEffect

Todo agente (Claude Code, Antigravity, Gemini…) cumple estas reglas sin
excepción. Son el resumen operativo de la norma completa,
[`docs/09-sistema-visual.md`](../../docs/09-sistema-visual.md). Si cambias una,
cambia también la otra y `CLAUDE.md`/`AGENTS.md` en el mismo commit.

---

## 1. Lenguaje: app web, estilo Airbnb, con la marca de siempre

Blanco dominante, tinta fuerte, **un** acento usado con moderación, mucho aire,
tarjetas con radio generoso, sombras suaves, navegación clara y comportamiento
de app en el móvil (pestañas abajo, hojas que suben desde abajo).

## 2. Color — regla dura

- Marca: `marca-500` `#2096BA` · `marca-600` `#177a99` · `marca-700` `#156f8c`
  · `marca-300` `#74c5dd` (valores de `globals.css`; en oscuro cambian). Tinta `#171A1D`. Neutros: `tinta-2`, `tinta-3`,
  `linea`, `linea-fuerte`, `muted`.
- El turquesa va **solo** en el CTA principal, en lo activo, en los enlaces y en
  el icono de lo seleccionado. El resto, tinta y grises.
- **Siempre tokens**, nunca hex sueltos en un `.tsx`: `bg-marca-500`,
  `text-tinta-2`, `border-linea`. Los patrones armados están en
  `src/lib/paleta.ts`.
- **Prohibido** cualquier matiz fuera de marca: `emerald`, `amber`, `orange`,
  `rose`, `violet`, `red`, `green`, `yellow`, `purple`, `teal`, `pink`,
  `indigo`, `lime`, `fuchsia`, `cyan`, `sky`.
- Un error no es rojo: `bg-tinta text-background` con `AlertCircle`. Un aviso:
  `bg-marca-50 text-marca-700` con `Info`.

### La única excepción: `SEMAFORO`

`#1E9E6A` (dentro / aprobado) y `#B4342B` (requiere acción / rechazado):

- Solo para el **estado de una entidad** (expediente, solicitud) y para el
  borde de un input inválido. Nunca botones, banners ni gráficas.
- **Siempre** con su icono por estado (`ESTADO_VISUAL` en
  `src/lib/expedientes.ts`, `ESTADO_SOLICITUD_VISUAL` en
  `src/lib/solicitudes.ts`), para que la diferencia sobreviva en grises.
- Escrito como `bg-[#1E9E6A]`, nunca `green-*` / `red-*`.

### Colores de estado `status-*` (26 nov 2026, `docs/ux-rules.md`)

`success`, `warning`, `danger`, `info`, `progress`, `done` y `neutral`, vía `<StatusBadge>` y
`src/lib/status-map.ts` (todo estado del sistema se traduce ahí). Siempre con su texto (la pastilla lleva punto y etiqueta); nunca en
botones ni banners. Única salvedad en gráficas (ronda 4, dic 2026): una gráfica cuyas categorías SON estados (de proyecto, tarea, solicitud…) pinta cada estado con su token `status-*` vía `tokenDeEstado` (`src/lib/status-map.ts`) y lleva leyenda; nunca negro para un estado. Las gráficas de categorías usan la rampa `SERIE` (`paleta.ts`: la marca y siete tonos de la paleta ampliada, ocho colores en un orden validado para daltonismo; la novena serie va a gris). Conviven con los `est-*`/`pri-*` de abajo, que quedan para el
estado y la prioridad de las tareas de trabajo.

### La segunda excepción: colores de estado, prioridad y módulo (nov 2026)

**Los colores de la marca no se ven afectados.** Turquesa, hover, oscuro, suave,
tinta y grises siguen mandando en identidad, botones, enlaces y navegación. Esto
es una EXCEPCIÓN acotada: estados, estatus, prioridades y módulos pueden llevar
color, pero todo sale de UN estándar: los tokens
`est-pendiente|progreso|revision|pausa|listo` y `pri-urgente|alta|media|baja`
de `globals.css`.

- Solo vía `src/lib/estados-trabajo.ts` (`visualEstado`, `visualPrioridad`) o
  `ESTADO` de `src/lib/paleta.ts`: clases como `bg-est-progreso/10`, nunca hex
  ni `amber-*`. Si hace falta un estado o un color de módulo nuevo, se agrega
  ahí, no en la pantalla.
- **Siempre** con icono, para que se lea en grises.
- Nunca en botones, banners ni gráficas.

### La tercera excepción: paleta ampliada (dic 2026)

Decisión del usuario: el portal se parecía demasiado a Asana. Nueve tonos cálidos además de la marca
(`coral`, `mango`, `menta`, `cielo`, `lavanda`, `frambuesa`, `ciruela`, `lima`, `arena`; cada uno en
50/100/500/700 y con su valor oscuro en `globals.css`). Se usan **solo** vía `src/lib/paleta-ampliada.ts`
(`CLASES_TONO`, `tonoDeClave`, `clasesDeClave`) y `SERIE` en `paleta.ts`: gráficas de categorías,
tarjetas, avatares, etiquetas, icono del encabezado de un formulario y la barra de cada sección.
Botones, enlaces y navegación siguen en marca; los estados siguen en `status-*`. Los matices de
Tailwind de la lista de arriba siguen prohibidos.
El amarillo `resalte` no es de la paleta: es solo el marco del recorrido guiado y el icono de su aviso.

**Estilo cálido:** botones en píldora (`rounded-full`), campos de 40 px también en píldora
(`rounded-campo`; `Textarea` en `rounded-area`, 20 px, porque crece en alto). Un `<input>` o `<select>`
nativo lleva la utilidad `campo` (`globals.css`, la misma que usan `Input`, `Select` y `Textarea`) y solo
añade maquetación. **Todo campo mide 40 px** (44 en táctil), también en tablas y en el login: nunca
`h-8`/`h-9`/`h-11`/`h-12` en un campo. Relleno
`bg-campo` y borde `linea-campo` (3:1 contra el fondo, WCAG 1.4.11), foco blanco con halo de marca de 4 px; `SidePanelForm` con icono en su tono
y título de 20 px; `PasoFormulario` como sección con borde y barra de color.
Tarjetas de cifra (`StatCard`), accesos (`ActionTile`) y vacíos (`EmptyState`, icono en dos halos)
llevan el icono en su tono; `AvatarPersona` sin foto pinta las iniciales en el tono de la persona; las
tablas tienen el encabezado en `brand-50` con texto `brand-700` en versalitas; el chip o la pestaña
activos van en marca (no en negro); el lateral de `/inicio` son tarjetas con icono en su tono.

## 2b. Un solo acento y cero degradados

- **Prohibido todo degradado** (`bg-gradient-*`, `bg-linear-*`, `linear-gradient`),
  también en botones, banners y avatares. Superficie de acento = color plano.
- El acento es **azul o negro**, a elección de cada persona (Mi perfil →
  Apariencia). Se logra reasignando `marca-*` en `globals.css`; por eso se
  pinta **siempre con tokens** (`bg-marca-500`), nunca con hex.
- **Sin subtítulos** en tarjetas, botones, tareas ni asignaciones. Los datos de
  una tarjeta van como `Dato`/`FilaDatos` (icono + valor), no como texto gris.

## 3. Forma

- Radios: `rounded-full` (botón), `rounded-campo` (píldora: input, select, fecha,
  buscador), `rounded-area` (20 px: área de texto), `rounded-control` (12 px: filas,
  menús, avisos), `rounded-card` (16 px: tarjeta), `rounded-hoja` (24 px: diálogo, hoja, login), `rounded-full`
  (píldora, chip, avatar). No `rounded-md/lg/xl/2xl/3xl` en código nuevo.
- Sombras: `shadow-card` en reposo y `shadow-elevada` en hover y popovers.
  Nunca sombras teñidas de azul.
- Las secciones se separan con espacio y con `border-linea`, no con cajas grises.
  **La portada es la excepción** (dic 2026): sus secciones se dividen por fondo, de borde a borde y sin degradado, con
  `BANDA` de `components/landing/piezas.tsx` (`tinte`, `blanca`, `oscura` y `negra`, esta solo para el pie; nunca dos iguales seguidas). Las claras seguidas van en una hoja redondeada
  (`HOJA`) que se posa sobre las oscuras.

## 4. Tipografía

**Plus Jakarta Sans** (400–700; sustituyó a Inter el 26 nov 2026) y **IBM Plex Mono** solo para
códigos y folios. Cuerpo 14 px. Escala nueva: `text-page` (26), `text-section` (17), `text-body`
(14), `text-label` (13), `text-meta` (12,5), `text-kpi` (28), definidas en
[`docs/ux-rules.md`](../../docs/ux-rules.md); las `texto-titulo-*` siguen vigentes para lo que no
migró. Botones 14/600, altura 36 (sm 32, lg 44).

## 5. Componentes

- Usa los primitivos de `src/components/ui/` (`Button`, `Input`, `Card`,
  `Dialog`, `Badge`, `Tabs`, `Skeleton`, `StatCard`, `FilaChips`,
  `ChipFiltro`, `EstadoVacio`, `EncabezadoPagina`) antes de escribir clases.
- `ui/` solo tiene primitivos. Lo de un dominio va en `components/<dominio>/`.
- Iconos: solo `lucide-react` vía `@/components/ui/icon` (nunca emoji, nunca importar lucide directo). 16 px (`size-4`) en botones, chips y celdas, 18 en sidebar y títulos de sección, 20 (`size-5`) en encabezado de módulo y estado vacío, 24 puntual; trazo 1.75. Detalle en `docs/ux-rules.md` · Estándar de elementos.
- Botón de guardar con el icono `Save`.
- Formularios: por `docs/ux-rules.md` §6–7, en ventana al centro (`SidePanelForm`), con lo obligatorio a la
  vista y lo demás en «Más detalles». Con más de 6 campos va por pasos y termina en una revisión: lo reparte
  solo `SidePanelForm`, y `FormularioGuiado` + `PasoFormulario` en las páginas. No hay interruptor de modo.
- Componentes nuevos de página en `src/components/app/` (`PageHeader`, `StatusBadge`,
  `EmptyState`, `FilterBar`, `ActionTile`, `AttentionList`, `SidePanelForm`, `PageContainer`):
  reemplazan a `EncabezadoPagina`, `EstadoVacio`, `Badge`+`visualDeEstado` y a los filtros con «Aplicar».
- Objetivos táctiles ≥ 44 px, foco visible, `aria-current="page"` en la
  navegación.

## 6. Pantallas

Cada pantalla: `EncabezadoPagina` arriba; listados con `FilaChips` → buscador
→ tabla en ≥ md y tarjetas en < md; vacío con `EstadoVacio`; carga con
`loading.tsx` y skeletons de la misma forma; ninguna página de más de 300
líneas (lo que sobre va a `components/<dominio>/`).

## 7. Verificación

```bash
npm run audit:ui        # arcoíris en src/ y hex sueltos en .tsx (falla si hay)
npm run lint && npm run build && npm run i18n:check
```

`npm run audit:ui` es el árbitro. Sus excepciones del hex (gráficas que pintan
con `fill`, el globo y `paleta.ts`) están listadas, con su porqué, en
`scripts/auditar-ui.mjs`.
