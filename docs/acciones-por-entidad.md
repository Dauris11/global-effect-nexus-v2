# Acciones por entidad (ronda 4, R2)

Una acción sobre una entidad (estudiante, activo, patrocinador, liceo…) se declara **una vez** en el registro y
aparece sola en todos los sitios donde esa entidad se toca. Nada de botones sueltos por pantalla.

## Piezas

| Pieza | Archivo | Qué hace |
|---|---|---|
| Tipos de entidad y su ruta | `src/lib/acciones/entidades.ts` | `TIPOS_ENTIDAD`, `rutaDeEntidad(tipo, id)` |
| Registro | `src/lib/acciones/registro.ts` | `ACCIONES` (id, entidad, icono, permiso, `visible(contexto)`, `peligro`), `accionesDe`, `accionPrimaria` |
| Iconos | `src/lib/acciones/iconos-de-accion.ts` | icono de cada acción (vía `@/components/ui/icon`) |
| Datos de la vista rápida | `src/server/vista-rapida/acciones.ts` | `vistaRapida(tipo, id)`: mismo permiso que la página completa; datos, relaciones y `contexto` para las acciones |
| Panel de la acción | `src/components/acciones/formulario-accion.tsx` | `SidePanelForm` que arma el `FormData` y llama a la server action que ya existía |
| Vista rápida | `src/components/acciones/vista-rapida.tsx` | `ProveedorVistaRapida` (en el armazón), `useVistaRapida()` |
| Nombre tocable | `src/components/acciones/entity-link.tsx` | `EntityLink`: clic → vista rápida; Cmd/Ctrl-clic → página; hover 300 ms → tarjeta |
| Barra del detalle | `src/components/acciones/barra-acciones.tsx` | `BarraAccionesEntidad`: primaria según el estado + resto en ⋯ |
| Inicio | `src/components/prioridades/accion-registro-prioridad.tsx` | ítems con `accionRegistro` se resuelven en panel sin salir de `/inicio` |

## Acciones actuales

| Entidad | Acción | Permiso | Visible cuando | Server action |
|---|---|---|---|---|
| estudiante | Requisitos del mes (servicio y reunión) | `operaciones.escribir` | becado activo | `marcarServicio` |
| estudiante | Asignar patrocinador | `patrocinadores.escribir` | becado | `asignarBeca` |
| estudiante | Cambiar situación | `expedientes.escribir` | becado | `cambiarSituacionExpediente` |
| estudiante · activo · patrocinador · liceo | Crear tarea vinculada | `operaciones.escribir` | siempre | `crearTarea` (`entidad_tipo`/`entidad_id`, `0185`) |
| activo | Prestar | `inventario.escribir` | operativo | `operarActivo` |
| activo | Devolver | `inventario.escribir` | prestado o en mantenimiento | `operarActivo` |
| activo | Cambiar custodio | `inventario.escribir` | no dado de baja | `operarActivo` |
| activo | Enviar a mantenimiento | `inventario.escribir` | operativo | `operarActivo` |
| activo | Dar de baja (en ⋯, destructiva) | `inventario.eliminar` | no dado de baja | `operarActivo` |

**Primaria:** «Requisitos del mes» si al becado le falta el servicio o la reunión del mes. Asignar patrocinador
nunca es primaria: quien beca es la Fundación y el patrocinador es opcional (puede patrocinar a varios y su
dinero entra a la Fundación).

## Dónde aparece

- **Detalle:** `BarraAccionesEntidad` en el activo (`/operaciones/inventario/[id]`) y en el expediente.
- **Vista rápida:** cualquier `EntityLink`, por ejemplo:
  - los becados del patrocinador y de gestión de becas;
  - la lista de estudiantes en riesgo;
  - el patrocinador en el expediente;
  - el solicitante y el estudiante de una solicitud;
  - el líder del proyecto y el responsable de una actividad;
  - el custodio de un activo;
  - el liceo en evidencias y en reclutados.
- **Inicio:** `becado_sin_patrocinador` abre «Asignar patrocinador» en panel. `expediente_incompleto`,
  `proyecto_atrasado` y las solicitudes de alta ofrecen «Vista rápida» en el ⋯.
- **Solicitud de alta de expediente:** antes de decidir, el panel muestra al candidato y qué pasa al aprobar
  (`EfectoAltaExpediente`):
  - con universidad, carrera, pénsum y matrícula, pasa a **Activo**;
  - si le falta algo de eso, entra a la **Academia de liderazgo**;
  - desde otros estados no cambia.

## Agregar una acción

1. Su id en `IdAccion` y la entrada en `ACCIONES` (permiso = el mismo que exige la server action).
2. El icono en `iconos-de-accion.ts` y la etiqueta en `entidades.accion.<entidad>.<accion>` (es y en).
3. Si necesita datos para decidir si se ve, añádelos al `contexto` de la rama en `vista-rapida/acciones.ts`.
4. Sus campos en `formulario-accion.tsx` y la server action en `serverActionDe`.

Esconder la acción no es control de acceso: la server action vuelve a comprobar permiso y estado.
