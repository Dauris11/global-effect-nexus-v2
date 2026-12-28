import type { Permiso } from "@/lib/rbac";

/** Quién puede hacer una acción: `*` cualquiera que vea la pantalla, un permiso, o alguno de varios. */
type Acceso = "*" | Permiso | readonly Permiso[];

/**
 * Qué se puede hacer en cada pantalla, con el permiso de la ACCIÓN y no el de abrirla: es lo que hace que dos personas
 * del mismo rol vean recorridos distintos y que un permiso nuevo traiga solo lo suyo. El texto está en
 * `messages/*.json`, en `recorrido.accion.<clave>`. La clave se guarda en la cuenta como «ya visto»: cambiarla hace que
 * todo el mundo vuelva a ver esa acción como nueva. `elly` y `cuenta` no son pantallas del menú.
 *
 * `scripts/probar-recorrido.ts` falla si una pantalla del menú o un permiso se queda sin su acción.
 */
export const ACCIONES_POR_PANTALLA: Readonly<Record<string, Readonly<Record<string, Acceso>>>> = {
  "/inicio": {
    inicioLista: "*",
    inicioRendiciones: "rendicion.revisar",
  },
  "/estudiantes/expedientes": {
    expedientesVer: "expedientes.leer",
    expedientesEditar: "expedientes.escribir",
    expedientesEliminar: "expedientes.eliminar",
    expedientesCostos: "expedientes.costos.leer",
  },
  "/estudiantes/expedientes/papel": {
    papelLeer: "expedientes.escribir",
  },
  "/estudiantes/expedientes/registro": {
    registroEnlace: "expedientes.escribir",
    registroAprobar: "usuarios.administrar",
  },
  "/estudiantes/en-riesgo": {
    riesgoVer: "expedientes.leer",
  },
  "/estudiantes/sanciones": {
    sancionesVer: "expedientes.leer",
    sancionesPoner: "expedientes.escribir",
  },
  "/estudiantes/becas": {
    becasVer: "patrocinadores.leer",
    becasVincular: "patrocinadores.escribir",
  },
  "/academico/universidades": {
    universidadesVer: "catalogo.leer",
    universidadesEditar: "catalogo.escribir",
  },
  "/academico/calificaciones": {
    notasSubir: "expedientes.escribir",
  },
  "/academico/periodos": {
    periodosVer: "academico.leer",
    periodosEditar: "academico.escribir",
  },
  "/academico/global-effect-360": {
    g360Gestionar: "academico.escribir",
    g360Faltan: "academico.escribir",
  },
  "/patrocinadores/lista": {
    patrocinadoresVer: "patrocinadores.leer",
    patrocinadoresEditar: "patrocinadores.escribir",
  },
  "/patrocinadores/cartas": {
    cartasVer: "cartas.leer",
    cartasCorregir: "cartas.editar",
    cartasRevisar: "cartas.revisar",
    cartasDecidir: "cartas.aprobar",
  },
  "/patrocinadores/por-decidir": {
    patrocinioDecidir: "patrocinios.decidir",
  },
  "/solicitudes": {
    solicitudesPedir: "*",
    solicitudesGestionar: "solicitudes.gestionar",
    solicitudesDireccion: "solicitudes.direccion",
  },
  "/proyectos/tablero": {
    proyectosVer: "operaciones.leer",
    proyectosEditar: "operaciones.escribir",
    proyectosRoles: "proyectos.asignar_rol",
  },
  "/proyectos/linea-de-tiempo": {
    lineaVer: "operaciones.leer",
    lineaMover: "operaciones.escribir",
  },
  "/proyectos/mis-tareas": {
    misTareas: "*",
  },
  "/operaciones/inventario": {
    inventarioVer: "inventario.leer",
    inventarioEditar: "inventario.escribir",
    inventarioAuditar: "inventario.auditar",
    inventarioEliminar: "inventario.eliminar",
  },
  "/operaciones/servicios-mensuales": {
    serviciosVer: "operaciones.leer",
    serviciosMarcar: "operaciones.escribir",
  },
  "/operaciones/comida": {
    comidaVer: "operaciones.leer",
    comidaMarcar: "operaciones.escribir",
  },
  "/operaciones/transporte": {
    transporteGestionar: "transporte.gestionar",
  },
  "/operaciones/rendiciones": {
    rendicionEnviar: "rendicion.enviar",
  },
  "/habitudes/profesores": {
    profesoresVer: ["habitudes.supervisar", "expedientes.leer"],
  },
  "/habitudes/visitas/registrar": {
    visitaRegistrar: "habitudes.evidencias.subir",
  },
  "/habitudes/visitas/precalificacion": {
    precalificar: "expedientes.postular",
    precalificacionVer: "expedientes.leer",
  },
  "/habitudes/visitas/reclutamiento": {
    reclutar: "expedientes.postular",
    reclutamientoVer: "expedientes.leer",
  },
  "/habitudes/liceos": {
    liceosGestionar: "habitudes.supervisar",
    liceosVer: "expedientes.leer",
  },
  "/habitudes/hoy": {
    profesoresHoy: ["habitudes.supervisar", "expedientes.leer"],
  },
  "/habitudes/materiales": {
    materialesVer: ["habitudes.recursos.leer", "academico.leer"],
    materialesSubir: "habitudes.recursos.subir",
  },
  "/habitudes/evidencias": {
    evidenciasVer: ["habitudes.recursos.leer", "habitudes.supervisar", "expedientes.leer"],
    evidenciasSubir: "habitudes.evidencias.subir",
    evidenciasAuditar: "habitudes.evidencias.auditar",
  },
  "/habitudes/reportes": {
    impactoVer: ["habitudes.supervisar", "expedientes.leer"],
  },
  "/contabilidad": {
    contaMapa: "tecnico.contabilidad",
    contaInicio: "contabilidad.leer",
  },
  "/contabilidad/asientos": {
    asientosVer: "contabilidad.leer",
    asientosCrear: "contabilidad.asiento_manual",
    asientosProcesar: "contabilidad.aprobar",
  },
  "/contabilidad/bancos": {
    bancosVer: "contabilidad.leer",
    bancosRegistrar: "contabilidad.registrar",
    bancosConciliar: "contabilidad.conciliar",
    bancosTransferir: "contabilidad.aprobar",
  },
  "/contabilidad/cajas": {
    cajasVer: "contabilidad.leer",
    cajasRegistrar: "contabilidad.registrar",
    cajasAprobar: "contabilidad.aprobar",
    cajasCrear: "contabilidad.configurar",
  },
  "/contabilidad/donaciones": {
    donacionesVer: "contabilidad.leer",
    donacionesRegistrar: "contabilidad.registrar",
  },
  "/contabilidad/proveedores": {
    proveedoresVer: "contabilidad.leer",
    proveedoresRegistrar: "contabilidad.registrar",
  },
  "/contabilidad/cuentas-por-pagar": {
    porPagarVer: "contabilidad.leer",
    porPagarAprobar: "contabilidad.aprobar",
  },
  "/contabilidad/cuentas-por-pagar/solicitudes": {
    comprasVer: "contabilidad.leer",
    comprasAtender: "contabilidad.registrar",
  },
  "/contabilidad/ordenes-compra": {
    ordenesVer: "contabilidad.leer",
    ordenesCrear: "contabilidad.registrar",
    ordenesAprobar: "contabilidad.aprobar",
  },
  "/contabilidad/terceros": {
    tercerosVer: "contabilidad.leer",
    tercerosRegistrar: "contabilidad.registrar",
  },
  "/contabilidad/pasaje": {
    pasajeVer: "contabilidad.leer",
    pasajeEntregar: "contabilidad.registrar",
    pasajeAprobar: "contabilidad.aprobar",
  },
  "/contabilidad/combustible": {
    combustibleVer: "contabilidad.leer",
    combustibleRegistrar: "contabilidad.registrar",
  },
  "/contabilidad/nomina": {
    nominaGenerar: "contabilidad.nomina",
    nominaAprobar: "contabilidad.aprobar",
  },
  "/contabilidad/nomina/formularios": {
    nominaFormularios: "contabilidad.nomina",
  },
  "/contabilidad/nomina/historico": {
    nominaHistorico: "contabilidad.nomina",
  },
  "/contabilidad/nomina/configuracion": {
    nominaTasas: "contabilidad.nomina",
    nominaTasasCambiar: "contabilidad.configurar",
  },
  "/contabilidad/presupuesto": {
    presupuestoVer: "contabilidad.leer",
    presupuestoEditar: "contabilidad.registrar",
  },
  "/contabilidad/estados-financieros": {
    estadosVer: "contabilidad.leer",
  },
  "/reportes/costo-por-estudiante": {
    costoVer: "expedientes.costos.leer",
  },
  "/contabilidad/libros": {
    librosVer: "contabilidad.leer",
  },
  "/contabilidad/registro-de-actividad": {
    actividadContable: "contabilidad.leer",
  },
  "/contabilidad/cierre": {
    cierreMes: "contabilidad.cerrar_periodo",
  },
  "/contabilidad/impuestos": {
    impuestosVer: "contabilidad.leer",
  },
  "/contabilidad/retenciones": {
    retencionesVer: "contabilidad.leer",
    retencionesEmitir: "contabilidad.registrar",
  },
  "/contabilidad/activos-fijos": {
    activosVer: "contabilidad.leer",
    activosRegistrar: "contabilidad.registrar",
    activosDepreciar: "contabilidad.aprobar",
  },
  "/contabilidad/configuracion": {
    ajustesContables: "contabilidad.leer",
    ajustesContablesEditar: "contabilidad.configurar",
  },
  "/configuracion/contabilidad": {
    ajustesContablesDueno: "contabilidad.leer",
  },
  "/contabilidad/equipo": {
    equipoContable: "contabilidad.configurar",
  },
  "/calendario": {
    calendarioVer: "*",
    calendarioEditar: "operaciones.escribir",
  },
  "/calendario/reuniones": {
    reunionesEntrar: "reuniones.leer",
    reunionesAgendar: "reuniones.agendar",
    reunionesTodas: "reuniones.ver_todas",
    reunionesGestionar: "reuniones.gestionar",
    reunionesGrabar: "reuniones.grabar",
    reunionesNotas: "reuniones.notas",
  },
  "/calendario/reunion-mensual": {
    reunionMensualLista: "reuniones.pasar_lista",
    reunionMensualFijar: "operaciones.escribir",
  },
  "/reportes": {
    reportesVer: ["expedientes.leer", "academico.leer", "patrocinadores.leer", "operaciones.leer", "solicitudes.gestionar", "inventario.leer", "transporte.gestionar", "habitudes.supervisar", "usuarios.administrar"],
    reportesReuniones: "reuniones.reportes",
    reportesActividad: "reportes.actividad",
  },
  "/configuracion": {
    institucion: "configuracion.editar",
  },
  "/configuracion/usuarios": {
    usuariosGestionar: "usuarios.administrar",
  },
  "/configuracion/permisos": {
    permisosGestionar: "usuarios.administrar",
  },
  "/configuracion/anuncios": {
    anunciosGestionar: "landing.administrar",
  },
  "/configuracion/ia": {
    gastosVer: "servicios.leer",
    iaAdministrar: ["ia.administrar", "tecnico.ia"],
    iaConocimiento: ["ia.conocimiento", "tecnico.conocimiento"],
  },
  "/configuracion/herramientas-tecnicas": {
    tecnicoPanel: "tecnico.dev_panel",
    tecnicoParametros: "tecnico.parametros",
    tecnicoAuditoria: "tecnico.auditoria",
    tecnicoActividad: "tecnico.actividad",
  },
  "/portal/profesor/clases": {
    clasesDar: "docencia.impartir",
    clasesEnLinea: "reuniones.clase_en_linea",
  },
  "/portal/profesor/por-calificar": {
    calificar: "docencia.impartir",
  },
  "/portal/estudiante/clases": {
    misClases: "*",
  },
  "/portal/estudiante/tareas": {
    misEntregas: "*",
  },
  "/portal/estudiante/prematricula": {
    prematricula: "*",
  },
  "/portal/estudiante/calificaciones": {
    misNotas: "*",
  },
  "/portal/estudiante/comida": {
    miComida: "beca.beneficios",
  },
  "/portal/estudiante/transporte": {
    miTransporte: "beca.beneficios",
  },
  "/portal/estudiante/servicio-mensual": {
    miServicio: "beca.beneficios",
  },
  "/portal/estudiante/sanciones": {
    misSanciones: "beca.beneficios",
  },
  "/portal/estudiante/solicitudes": {
    misSolicitudes: "*",
  },
  "/portal/estudiante/calendario": {
    miCalendario: "*",
  },
  "/portal/chofer": {
    viajeHoy: "transporte.operar",
  },
  "elly": {
    ellyPreguntar: "ia.usar",
    ellyAcciones: "ia.acciones",
  },
  "cuenta": {
    cuentaPerfil: "*",
    cuentaAyuda: "*",
    cuentaReportar: "*",
  },
};
