# Plan del manual de usuario por rol

Pedido el 26 dic 2026. **Hechas las partes 1 (común) y 2 (contabilidad)**, a la espera de que el usuario las revise antes de seguir
con las demás. Faltan las partes 3 a 8, las capturas del portal (solo están las de la app) y el inglés.

El **recorrido guiado** (27 dic 2026) cubre todos los roles en breve: qué puede hacer cada persona en cada módulo, enmarcado en
amarillo (`src/lib/recorrido-acciones.ts`, español e inglés). No sustituye a las partes 3 a 8, que son los pasos detallados.

## Dónde está

| Pieza | Archivo |
|---|---|
| Texto de las tareas | `src/lib/manual/comun.ts` y `contabilidad.ts` (forma en `tipos.ts`) |
| Nombres de botones | Se citan por clave, `«{contab.cxp.pagar}»`, y salen de `messages/`; los de la app, `{app:guardar}`, de `etiquetas-app.ts` |
| Quién ve qué | `tareasDe` en `src/lib/manual/index.ts`, por permiso y en el servidor |
| Página | `/ayuda` (menú de la cuenta y buscador) |
| PDF y Word | `/api/exportar/manual?parte=contabilidad&formato=pdf`, solo con lo que puede quien lo pide |
| Elly | Herramienta `como_se_hace` |
| Comprobación | `npx tsx scripts/probar-manual.ts`: falla si un botón citado ya no existe o una pantalla nueva queda sin tarea |

Al escribir otra parte: crear su archivo, sumarlo a `TAREAS_MANUAL`, añadir la parte y sus temas en `tipos.ts` y en `ayuda.*` de
`messages/`, y quitar sus rutas de `SIN_ESCRIBIR` en la comprobación.

## Qué será

Un manual por rol, escrito por **tareas** («Registrar un ingreso de caja») y no por pantallas. Una sola fuente con tres salidas:

1. **Dentro del portal**, en `/ayuda`: cada persona ve solo lo de su rol, filtrado por el mismo permiso que abre la pantalla.
2. **PDF por rol**, para imprimir, entregar y anexar a la tesis.
3. **Elly**: responde «¿cómo hago…?» con el manual y lleva a la pantalla. Así no hay un segundo texto que mantener.

## Cada tarea

Para qué sirve · quién puede · pasos numerados con capturas · qué pasa después · errores frecuentes y qué hacer. Máximo una
página. En español primero; el inglés, al cerrar el texto.

## Partes, en orden

| # | Manual | Contenido principal |
|---|---|---|
| 1 | Común a todos | Entrar, verificación en dos pasos, perfil, Inicio, solicitudes, reuniones, Elly |
| 2 | Contabilidad | Cajas, facturas y pagos, bancos, nómina, cierre, equipo contable y **la app de Windows sin internet** |
| 3 | Administración | Estudiantes y expedientes, solicitudes, cartas, comedor, transporte, inventario, reportes |
| 4 | Estudiante | Expediente y notas, materias y clases virtuales, exámenes, comedor, transporte, solicitudes |
| 5 | Docente | Clases, asistencia, tareas, exámenes y corrección |
| 6 | Habitudes, dirección de Habitudes y chofer | Visitas y evidencias; viajes |
| 7 | Dueños | Reportes, aprobaciones, cuentas y permisos, servicios y gastos |
| 8 | Desarrollador | Se apoya en `docs/07-guia-desarrollo.md`; solo lo que falte |

Contabilidad va segunda porque estrena app y es el trabajo que no puede pararse.

## Cómo se hace

1. Sacar la lista de tareas de `src/lib/nav.ts` y los permisos, para no olvidar ninguna pantalla.
2. Escribir la parte 1 y la 2 completas y mostrárselas al usuario antes de seguir con las demás.
3. Capturas automáticas con datos de ejemplo, nunca de personas reales; al cambiar una pantalla se vuelven a sacar.
4. Una comprobación que avise si una pantalla del menú no tiene su tarea en el manual.
5. Revisión con una persona de cada rol siguiendo los pasos sin ayuda.

## Por decidir

- Si el PDF lleva formato de UCATECI o el de la Fundación.
- Quién prueba cada manual (Roy, el de contabilidad).
