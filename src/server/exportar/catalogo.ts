import { PERMISOS_SEGUIR_PROFESORES } from "@/lib/profesores-habitudes";
import { FORMATOS_DE } from "@/lib/exportar";
import type { UsuarioSesion } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { esRolTotal, usuarioTienePermiso, type Permiso, veLoAcademicoDeTodos } from "@/lib/rbac";
import { reunionDeSala } from "@/server/reuniones/sala";

import type { Documento, Formato } from "./documento";
import { documentoAvance, documentoExpedienteCompleto, documentoFicha, documentoRecord } from "./documentos/expediente";
import {
  documentoClase360,
  documentoEstudiantesPatrocinador,
  documentoEstudiantesUniversidad,
  documentoListaExpedientes,
  documentoNotasUniversidad,
  documentoPlanDeEstudios,
  documentoRiesgo,
} from "./documentos/listas";
import { documentoManual } from "./documentos/manual";
import { documentoListaReunion } from "./documentos/reunion-mensual";
import { documentoActaReunion, documentoTranscripcionReunion } from "./documentos/reuniones";
import {
  documentoAsistenciaMateria,
  documentoReporteEstudiantes,
  documentoReporteMaterias,
  documentoReporteOperaciones,
  documentoReportePatrocinadores,
} from "./documentos/reportes";

import { documentoReporteInventario, documentoReporteSolicitudes } from "./documentos/reportes-administracion";
import { documentoReporte360, documentoReporteAcademico, documentoReporteEquipo, documentoReporteHabitudes, documentoReporteIA } from "./documentos/reportes-nuevos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Todo lo que el sistema sabe imprimir o exportar. Cada documento dice quién puede pedirlo
 * (basta UNO de los permisos), en qué formatos tiene sentido y cómo se arma. La ficha de un
 * estudiante, por ejemplo, no tiene sentido en CSV; una lista sí en los cuatro.
 */
export type DefinicionExportacion = {
  permisos: readonly Permiso[];
  /** Regla propia del documento, además de los permisos: por ejemplo, ser quien organiza esa reunión. */
  puede?: (usuario: UsuarioSesion, p: URLSearchParams) => Promise<boolean>;
  formatos: readonly Formato[];
  /** Entidad y parámetro que identifican lo exportado, para la bitácora. */
  entidad: string;
  /** Recibe a quien lo pide por si el documento cambia según sus permisos, como el manual. */
  construir: (p: URLSearchParams, usuario: UsuarioSesion) => Promise<Documento | null>;
};

const id = (p: URLSearchParams, clave = "id") => {
  const v = p.get(clave) ?? "";

  return UUID.test(v) ? v : null;
};

/** El docente baja la lista de SU clase de 360; la de otro, no, aunque conozca su id. */
const esSuClase360 = async (u: UsuarioSesion, p: URLSearchParams) =>
  usuarioTienePermiso(u, "docencia.impartir") && Boolean(await consultarUna(`SELECT 1 FROM materia_360 WHERE id = $1 AND docente_id = $2`, [id(p, "materia"), u.id]));

export const EXPORTACIONES: Record<string, DefinicionExportacion> = {
  // Sin permiso general: la baja quien dirige ESA reunión (organizador o `reuniones.gestionar`), también un estudiante.
  "acta-reunion": { permisos: [], puede: async (usuario, p) => Boolean((await reunionDeSala(p.get("id") ?? "", usuario))?.dirige), formatos: FORMATOS_DE["acta-reunion"], entidad: "reunion", construir: async (p) => (id(p) ? documentoActaReunion(id(p)!) : null) },
  "transcripcion-reunion": { permisos: [], puede: async (usuario, p) => Boolean((await reunionDeSala(p.get("id") ?? "", usuario))?.dirige), formatos: FORMATOS_DE["transcripcion-reunion"], entidad: "reunion", construir: async (p) => (id(p) ? documentoTranscripcionReunion(id(p)!) : null) },
  // La misma puerta que la pantalla de pasar lista.
  "lista-reunion": { permisos: ["reuniones.pasar_lista"], formatos: FORMATOS_DE["lista-reunion"], entidad: "servicio_mensual_fecha", construir: (p) => documentoListaReunion(p.get("mes") ?? "") },
  // Cada quien baja solo las tareas que su cuenta puede hacer: sin ninguna, no hay documento.
  manual: { permisos: [], puede: async () => true, formatos: FORMATOS_DE["manual"], entidad: "manual", construir: async (p, usuario) => documentoManual(p.get("parte"), usuario) },
  ficha: { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["ficha"], entidad: "estudiante", construir: async (p) => (id(p) ? documentoFicha(id(p)!) : null) },
  "expediente-completo": { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["expediente-completo"], entidad: "estudiante", construir: async (p) => (id(p) ? documentoExpedienteCompleto(id(p)!) : null) },
  record: { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["record"], entidad: "estudiante", construir: async (p) => (id(p) ? documentoRecord(id(p)!) : null) },
  avance: { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["avance"], entidad: "estudiante", construir: async (p) => (id(p) ? documentoAvance(id(p)!) : null) },
  expedientes: { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["expedientes"], entidad: "estudiante", construir: (p) => documentoListaExpedientes(p) },
  riesgo: { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["riesgo"], entidad: "estudiante", construir: () => documentoRiesgo() },
  "estudiantes-universidad": { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["estudiantes-universidad"], entidad: "universidad", construir: async (p) => (id(p) ? documentoEstudiantesUniversidad(id(p)!) : null) },
  "notas-universidad": { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["notas-universidad"], entidad: "universidad", construir: async (p) => (id(p) ? documentoNotasUniversidad(id(p)!) : null) },
  "plan-estudios": { permisos: ["catalogo.leer"], formatos: FORMATOS_DE["plan-estudios"], entidad: "pensum", construir: async (p) => (id(p) ? documentoPlanDeEstudios(id(p)!) : null) },
  "clase-360": { permisos: ["expedientes.leer"], puede: esSuClase360, formatos: FORMATOS_DE["clase-360"], entidad: "materia_360", construir: async (p) => (id(p, "materia") && id(p, "periodo") ? documentoClase360(id(p, "materia")!, id(p, "periodo")!, false) : null) },
  "asistencia-360": { permisos: ["expedientes.leer"], puede: esSuClase360, formatos: FORMATOS_DE["asistencia-360"], entidad: "materia_360", construir: async (p) => (id(p, "materia") && id(p, "periodo") ? documentoClase360(id(p, "materia")!, id(p, "periodo")!, true) : null) },
  "estudiantes-patrocinador": { permisos: ["patrocinadores.leer"], formatos: FORMATOS_DE["estudiantes-patrocinador"], entidad: "patrocinador", construir: async (p) => (id(p) ? documentoEstudiantesPatrocinador(id(p)!) : null) },
  // Mismo permiso que la página de cada reporte (`SECCIONES_REPORTES`).
  "reporte-estudiantes": { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["reporte-estudiantes"], entidad: "estudiante", construir: () => documentoReporteEstudiantes() },
  "reporte-patrocinadores": { permisos: ["patrocinadores.leer"], formatos: FORMATOS_DE["reporte-patrocinadores"], entidad: "patrocinador", construir: () => documentoReportePatrocinadores() },
  // Solo administración (`expedientes.leer`): el documento no filtra por docente y lleva las notas de cada estudiante.
  "reporte-materias": { permisos: ["expedientes.leer"], formatos: FORMATOS_DE["reporte-materias"], entidad: "materia", construir: async (p) => documentoReporteMaterias(id(p, "periodo")) },
  "asistencia-materia": {
    permisos: ["expedientes.leer"],
    formatos: FORMATOS_DE["asistencia-materia"],
    entidad: "materia",
    construir: async (p) => {
      const origen = p.get("origen");

      return (origen === "universidad" || origen === "g360") && id(p, "materia") && id(p, "periodo")
        ? documentoAsistenciaMateria(origen, id(p, "materia")!, id(p, "periodo")!)
        : null;
    },
  },
  "reporte-academico": { permisos: [], puede: async (usuario) => veLoAcademicoDeTodos(usuario), formatos: FORMATOS_DE["reporte-academico"], entidad: "periodo", construir: () => documentoReporteAcademico() },
  "reporte-g360": { permisos: [], puede: async (usuario) => veLoAcademicoDeTodos(usuario), formatos: FORMATOS_DE["reporte-g360"], entidad: "materia_360", construir: () => documentoReporte360() },
  "reporte-habitudes": { permisos: PERMISOS_SEGUIR_PROFESORES, formatos: FORMATOS_DE["reporte-habitudes"], entidad: "visita", construir: () => documentoReporteHabitudes() },
  "reporte-equipo": { permisos: ["usuarios.administrar"], formatos: FORMATOS_DE["reporte-equipo"], entidad: "usuario", construir: () => documentoReporteEquipo() },
  // Lo que gasta cada persona en Elly: solo owner y developer, como la página.
  "reporte-ia": { permisos: [], puede: async (usuario) => esRolTotal(usuario.rol), formatos: FORMATOS_DE["reporte-ia"], entidad: "ia", construir: () => documentoReporteIA() },
  "reporte-operaciones": { permisos: ["operaciones.leer"], formatos: FORMATOS_DE["reporte-operaciones"], entidad: "proyecto", construir: () => documentoReporteOperaciones() },
  "reporte-solicitudes": { permisos: ["solicitudes.gestionar"], formatos: FORMATOS_DE["reporte-solicitudes"], entidad: "solicitud", construir: () => documentoReporteSolicitudes() },
  "reporte-inventario": { permisos: ["inventario.leer"], formatos: FORMATOS_DE["reporte-inventario"], entidad: "inventario_activo", construir: () => documentoReporteInventario() },
};

export type TipoExportacion = keyof typeof EXPORTACIONES;
