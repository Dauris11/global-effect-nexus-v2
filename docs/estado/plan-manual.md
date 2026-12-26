# Plan del manual de usuario por rol

Pedido el 26 dic 2026, para empezar cuando la app de Windows esté probada. Es una propuesta: nada de esto está hecho.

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
