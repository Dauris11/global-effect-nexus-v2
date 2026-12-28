import { estadoDeUbicacion } from "@/lib/habitudes-horario";

export type CategoriaHabitudes =
  | "diapositiva"
  | "guia_facilitador"
  | "infografia_didactica"
  | "dinamica_taller"
  | "evaluacion";

export type FormatoArchivo = "pptx" | "pdf" | "png" | "docx" | "jpg" | "xlsx";

export type TandaLiceo =
  | "matutina"
  | "vespertina"
  | "nocturna"
  | "jornada_extendida";

export type EstadoVisita = "borrador" | "completada" | "auditada";

export interface HabitudesLiceo {
  id: string;
  nombre: string;
  codigo: string | null;
  distrito_educativo: string;
  director_nombre: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
  municipio?: string | null;
  distrito_municipal?: string | null;
  sector?: string | null;
  calle?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  profesoresAsignados?: Array<{
    profesorId: string;
    profesorNombre: string;
    tanda: TandaLiceo;
  }>;
  totalEstudiantes?: number;
  /** Fecha (YYYY-MM-DD) de la última visita no borrador; la usa el popup del mapa. */
  ultimaVisita?: string | null;
  totalVisitas?: number;
}

export interface HabitudesLiceoProfesor {
  id: string;
  liceoId: string;
  liceoNombre: string;
  profesorId: string;
  profesorNombre: string;
  profesorEmail: string;
  tanda: TandaLiceo;
  materiaTaller: string;
  activo: boolean;
  asignadoEn: string;
}

export interface HabitudesLiceoEstudiante {
  id: string;
  liceoId: string;
  liceoNombre: string;
  estudianteId: string;
  estudianteNombre: string;
  estudianteMatricula?: string | null;
  grado?: string | null;
  seccion?: string | null;
  activo: boolean;
  registradoEn: string;
}

export interface ProfesorMonitoreoItem {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  liceosAsignados: Array<{
    liceoId: string;
    liceoNombre: string;
    tanda: TandaLiceo;
    municipio: string;
  }>;
  totalEvidencias: number;
  estudiantesImpactados: number;
  /** Visitas registradas en el mes en curso (hora de La Vega). */
  visitasMes: number;
  ultimaVisita?: string | null;
}

/** Vistazo del contenido de un material: lo que se ve sin abrirlo. */
export interface VistazoRecurso {
  /** Páginas, diapositivas u hojas; `null` si no se pudo contar. */
  paginas: number | null;
  /** Títulos o índice (diapositivas, encabezados, hojas). */
  puntos: string[];
  /** Primeras líneas del contenido. */
  texto: string;
}

export interface HabitudesRecurso {
  id: string;
  titulo: string;
  descripcion: string | null;
  categoria: CategoriaHabitudes;
  formato: string;
  archivo_url: string;
  archivo_nombre: string;
  tamano_mb: number;
  subido_por_id: string | null;
  subido_por_nombre?: string | null;
  descargas_conteo: number;
  creado_en: string;
  /** Portada ya firmada (o `null`: la tarjeta la dibuja con el título y la descripción). */
  portada_url?: string | null;
  vistazo?: VistazoRecurso | null;
}

export interface HabitudesVisitaEvidencia {
  id: string;
  liceo_id: string;
  liceo_nombre: string;
  liceo_codigo: string | null;
  distrito_educativo: string;
  facilitador_id: string;
  facilitador_nombre: string;
  fecha_visita: string;
  tema_impartido: string;
  tanda: TandaLiceo;
  estudiantes_impactados: number;
  observaciones: string | null;
  fotos_urls: string[];
  estado: EstadoVisita;
  creado_en: string;
  latitud?: number | null;
  longitud?: number | null;
  liceo_latitud?: number | null;
  liceo_longitud?: number | null;
  /** Solo en la evidencia de una clase del horario (migración 0179). */
  horario_id?: string | null;
  /** `HH:MM` de inicio del bloque de esa clase. */
  hora_clase?: string | null;
  /** Calculado en el servidor; `null` si no se pudo comprobar. Se lee con `estadoDeUbicacion`. */
  en_liceo?: boolean | null;
  distancia_m?: number | null;
}

export interface MetricasHabitudes {
  total_visitas: number;
  estudiantes_impactados: number;
  liceos_alcanzados: number;
  recursos_disponibles: number;
}

/** Una fila del reporte de impacto: visitas y estudiantes por mes. */
export interface ImpactoMensual {
  mes: string;
  visitas: number;
  estudiantes: number;
}

/** Una visita o clase del reporte, con lo que prueba: sus fotos y dónde estaba el profesor. */
export interface EvidenciaDeReporte {
  id: string;
  profesor_id: string;
  profesor: string;
  liceo: string;
  fecha: string;
  estudiantes: number;
  fotos: number;
  en_liceo: boolean | null;
  distancia_m: number | null;
}

export interface EvidenciaPorProfesor {
  id: string;
  profesor: string;
  visitas: number;
  estudiantes: number;
  conFotos: number;
  enLiceo: number;
  fuera: number;
  sinComprobar: number;
}

export function evidenciaPorProfesor(evidencias: readonly EvidenciaDeReporte[]): EvidenciaPorProfesor[] {
  const filas = new Map<string, EvidenciaPorProfesor>();

  for (const e of evidencias) {
    const f = filas.get(e.profesor_id) ?? { id: e.profesor_id, profesor: e.profesor, visitas: 0, estudiantes: 0, conFotos: 0, enLiceo: 0, fuera: 0, sinComprobar: 0 };
    const estado = estadoDeUbicacion(e);

    f.visitas += 1;
    f.estudiantes += e.estudiantes;
    if (e.fotos > 0) f.conFotos += 1;
    if (estado === "en_liceo") f.enLiceo += 1;
    else if (estado === "fuera_del_liceo") f.fuera += 1;
    else f.sinComprobar += 1;
    filas.set(e.profesor_id, f);
  }

  return [...filas.values()].sort((a, b) => b.visitas - a.visitas || a.profesor.localeCompare(b.profesor));
}

export interface ImpactoPorLiceo {
  liceo: string;
  visitas: number;
  estudiantes: number;
}
