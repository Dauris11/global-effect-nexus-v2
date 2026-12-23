# Plan de los pendientes grandes (13 dic 2026)

Seis temas que no caben en un ítem de [`pendientes.md`](pendientes.md): cada uno necesita una
decisión, más de una sesión o ambas. Para cada uno: cómo está hoy (verificado en el código el
13 dic 2026), las fases, de qué depende y quién decide. Al cerrar una fase se marca aquí y en el
resumen de `pendientes.md`.

## (a) Prorrateo del transporte — DESCARTADO (23 dic 2026: los viajes no se cobran ni se reparten)

**Hoy.** El costo de transporte por estudiante existe, pero se carga a mano: tabla
`estudiante_transporte_costo` (migraciones `0112`–`0113`), lectura en `transporteDeEstudiante`
(`src/server/costos/consultas.ts:173`) y columna «Transporte» en el Excel
(`src/server/costos/excel.ts:50`). El comentario de la `0112` (l. 78) deja el prorrateo automático
(combustible + mantenimiento + chofer) para después. No hay fórmula en el código. Plan de origen:
[`plan-costo-por-estudiante.md`](plan-costo-por-estudiante.md) §6, fase 3.

**Fases.**
1. Decidir la fórmula: por días de asistencia (abordajes registrados en el viaje) o cuota fija por
   cuatrimestre, y solo entre quienes tienen inscripción recurrente activa (Rincón, Jima, Ranchito,
   Saba Rey y Rancho Viejo).
2. Fuente del costo: hoy no hay registro de combustible (ver tema c); hasta entonces, el gasto de
   la guagua sale de facturas y rendiciones con su cuenta de gasto.
3. Cálculo por cuatrimestre que escribe filas en `estudiante_transporte_costo` (anulables con motivo,
   como las manuales), con vista previa antes de confirmar.

**Depende de:** tema (c) para un costo de combustible fiable. **Decide:** Dirección (fórmula) y
Contabilidad (qué cuentas cuentan como costo de la guagua); desarrollo construye.

## (b) Servicio y reunión mensual con sanciones (fases 5, 6 y 7b del expediente)

**Hoy.** [`plan-expediente-academico.md`](plan-expediente-academico.md) marca 5, 6 y 7b como
pendientes, pero 5 y 6 ya están en buena parte:
- **Servicio (fase 5):** la `0173` creó `servicio_mensual_fecha` (fecha de la reunión y día límite
  del servicio por mes) y `evidencia_servicio` (foto o PDF del estudiante; aprobarla marca
  `registro_servicio.hizo_servicio`). Código en `src/server/bienestar/evidencias*.ts`, pantalla del
  estudiante `/portal/estudiante/servicio-mensual` y la de administración
  `/operaciones/servicios-mensuales`.
- **Reunión (fase 6):** se fija la fecha por mes y se marca `registro_servicio.asistio_reunion`
  (`src/server/bienestar/acciones.ts:66`). Falta la lista de asistencia del día (la `0173` prevé QR),
  el PDF exportable y el conteo de inasistencias.
- **Sanciones (7b):** sin código. `grep -ri sancion src` no da nada; solo existe la columna plana
  `estudiante.amonestaciones` de la `0005`.

**Fases.** (1) Lista de asistencia de la reunión con PDF; (2) proveedores del motor de `/inicio`
`servicio_mensual_incumplido` y `reunion_mensual_pendiente` (están en el catálogo, sin construir);
(3) reglas de sanción configurables sobre índice, servicio y reunión (umbral, consecuencia, aviso),
con historial por mes en vez de la columna plana.

**Depende de:** las reglas de sanción. **Decide:** Dirección (reglas y consecuencias); desarrollo.

## (c) Chofer: combustible y odómetro

**Hoy.** El chofer ya tiene `rendicion.enviar` (`src/lib/rbac.ts:326`) y la entrada
`/portal/chofer/gastos` (`src/lib/nav.ts`, menú del chofer), que reutiliza la pantalla de
rendiciones: puede reportar lo que pagó. No existe registro de combustible ni de odómetro: no hay
ninguna coincidencia de «combustible», «odómetro» o «kilometraje» en `src/server/transporte/` ni en
las migraciones (salvo el comentario de la `0112`). `iniciarViaje` y `finalizarViaje`
(`src/server/transporte/acciones.ts:302`, `:457`) guardan posición, no kilómetros.

**Fases.** (1) Tabla de carga de combustible (fecha, galones, monto, odómetro, foto del recibo)
enlazada a la rendición para no contar el gasto dos veces; (2) odómetro al iniciar y al terminar
el viaje; (3) rendimiento por mes (km por galón) como dato de apoyo para el tema (a).

**Depende de:** nada técnico. **Decide:** Dirección y Contabilidad (si el combustible se paga con
caja chica, tarjeta o rendición); desarrollo.

## (d) Segregación de funciones contables y «Ver como persona»

**Hoy.**
- La regla «quien registra no aprueba» existe como `otrosConPermiso`
  (`src/server/contabilidad/sesion.ts:39`): si hay otra persona con el permiso, se rechaza; si no,
  se permite y queda en la bitácora. Solo la usan proveedores/facturas
  (`proveedores/acciones.ts:521`, `:598`), cajas (`cajas/acciones.ts:1043`) y la revisión de
  rendiciones. Otros sitios que exigen `contabilidad.aprobar` no la aplican: compras
  (`compras/acciones.ts:148`), asientos (`asientos/acciones.ts:241`), CxP, nómina, bancos, inventario y
  activos fijos.
- «Ver como usuario» existe (`verComoUsuario`, `src/server/auth/acciones.ts:249`): cookie firmada
  con HMAC, 8 horas, escritura bloqueada salvo el parámetro `tecnico.impersonation_write`. La
  acción admite owner y developer (l. 254), pero el comentario de `src/lib/suplantacion.ts` dice
  «un developer»: hay que decidir cuál vale y alinear el otro.

**Fases.** (1) Política escrita: qué operaciones exigen dos personas y a partir de qué monto;
(2) aplicar `otrosConPermiso` en todos los puntos de aprobación de la lista; (3) alinear «Ver como
usuario» con la política y anotarlo en `auditoria-roles.md`.

**Decide:** Dirección y Contabilidad (política y montos); desarrollo aplica.

## (e) Impuestos 606/607 y conciliación automática

**Hoy (hecho o parcial, no pendiente).**
- **Formatos DGII:** 606, 607, 608 y 609 se generan como TXT con prevalidación de RNC/NCF y envío en
  cero (`src/server/contabilidad/dgii/formatos-txt.ts`), y se descargan por
  `/api/contabilidad/exportar/[tipo]` (con `contabilidad.leer`); también hay Excel del 606. La
  pantalla `/contabilidad/impuestos` vive pero está fuera del menú (tema f).
- **Conciliación automática:** al subir el extracto CSV se concilia sola la coincidencia exacta de
  referencia y monto (`src/server/contabilidad/bancos/acciones.ts:336`); la conciliación n-a-m está
  en la `0181`.
- **Falta:** coincidencia aproximada (fecha o monto cercanos, sugerida y no automática), formatos de
  extracto distintos del CSV de Santa Cruz, y el envío a la DGII (hoy se descarga el TXT y se sube a
  mano). `guardarDeclaracion` y `marcarDeclaracionPresentada`
  (`src/server/contabilidad/dgii/acciones.ts:25`, `:85`) solo piden sesión y ninguna pantalla las usa:
  exigir permiso o retirarlas.

**Fases.** (1) Devolver Impuestos al menú si Contabilidad lo va a usar (depende de f); (2) permiso en
las acciones de declaración; (3) sugerencias de conciliación aproximada; (4) otros bancos, cuando
haya muestra de su extracto.

**Decide:** Contabilidad (si usa Impuestos en el portal, qué bancos); desarrollo.

## (f) Bandeja de aprobaciones y los módulos contables retirados

**Hoy.** La lista de los 14 retirados está en [`bitacora-tesis.md`](bitacora-tesis.md) («Módulos
retirados del menú»): nómina, impuestos, retenciones, activos fijos, consumibles, calculadoras,
centros de costo, órdenes de compra, comprobantes recibidos, terceros, fondos, donaciones, rendición
por fondo y el `/reportes` repetido. Verificado el 13 dic 2026:
- **Volvió:** nómina (`src/lib/contabilidad/modulos.ts`, entradas de nómina).
- **Ya no tienen ruta:** consumibles y el `/reportes` de contabilidad.
- **Siguen vivos fuera del menú (11):** `impuestos`, `retenciones`, `activos-fijos`, `calculadoras`,
  `centros-costo`, `ordenes-compra`, `comprobantes-recibidos`, `terceros`, `fondos`, `donaciones` y
  `rendicion`, cada uno con su `page.tsx` bajo `contabilidad/` y su código en
  `src/server/contabilidad/` (`dgii`, `retenciones`, `activos-fijos`, `calculadoras`, `centros-costo`,
  `compras`, `comprobantes`, `terceros`, `fondos`, `donaciones`, `rendicion`).
- **Bandeja:** no hace falta una pantalla nueva. `/bandeja` redirige a `/inicio`, cuyo motor ya
  reúne lo que hay que aprobar (`src/server/prioridades/providers/solicitudes.ts` y `contabilidad.ts`:
  solicitudes, altas de expediente, comprobantes, asientos, CxP). Falta extenderlo con proveedores.

**Fases.** (1) Por cada uno de los 11: volver al menú, fusionarlo con otro módulo o borrarlo
(ruta, server y, con migración, sus tablas si no tienen datos); (2) proveedores de `/inicio` que
faltan para aprobar: evidencias de servicio, rendiciones y órdenes de compra por aprobar.

**Depende de:** (e) para Impuestos. **Decide:** Contabilidad (qué usa); desarrollo limpia.
