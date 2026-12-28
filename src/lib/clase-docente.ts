import type { MarcaDeAsistencia, OrigenClase } from "@/lib/clases";

/**
 * Tipos de la pantalla de clase del docente que cruzan de servidor a cliente.
 * Viven en `lib` porque los usan componentes cliente, que de `server/**` solo
 * importan tipos y aquí no hay nada que arrastrar del driver.
 */

export type EstudianteDeClase = {
  inscripcionId: string;
  nombre: string;
  /** URL de la foto; `null` → avatar por defecto. */
  foto: string | null;
  estado: string;
  periodo: string | null;
  entregadas: number;
  tareas: number;
  /** Nota final ya puesta, si la hay. */
  nota: number | null;
  /** Nota que sugiere el promedio ponderado de las tareas (el docente decide). */
  propuesta: number | null;
  asistencia: number | null;
  /** Su situación en la Fundación (activo, suspendido…), para saber por qué falta. */
  situacion: string;
  email: string | null;
  telefono: string | null;
};

export type PublicacionDeClase = {
  id: string;
  titulo: string;
  tipo: "tarea" | "examen" | "material" | "anuncio";
  /** `YYYY-MM-DD HH:mm` en hora de La Vega, o `null`. */
  vence: string | null;
  puntaje: number;
  entregas: number;
  sinCalificar: number;
  /** Enlace ya firmado (o http) del archivo del docente. */
  enlace: string | null;
  /** Para editarla: lo mismo que se pidió al crearla. */
  descripcion: string | null;
  /** `YYYY-MM-DDTHH:mm` para el `datetime-local`, o vacío. */
  venceLocal: string;
  modoEntrega: string;
  formatos: string[];
};

export type SesionDeClase = {
  id: string;
  fecha: string;
  presentes: number;
  tardes: number;
  ausentes: number;
  total: number;
};

export type RosterAsistencia = {
  inscripcionId: string;
  nombre: string;
  marcaHoy: MarcaDeAsistencia | null;
};

export type DatosDeClase = {
  origen: OrigenClase;
  id: string;
  periodoId: string | null;
  nombre: string;
  /** Enlace fijo de la clase en línea, o `null`. */
  enlaceVirtual: string | null;
  estudiantes: EstudianteDeClase[];
  publicaciones: PublicacionDeClase[];
  sesiones: SesionDeClase[];
  roster: RosterAsistencia[];
  /** Hoy ya tiene sesión: el botón dice «Corregir» y no «Pasar». */
  hoyYaPasada: boolean;
};

/** Una plantilla de tarea propia, para publicarla otra vez (`tarea_plantilla`, migración 0190). */
export type PlantillaDeTarea = {
  id: string;
  titulo: string;
  descripcion: string | null;
  puntaje: number;
  modoEntrega: string;
  formatos: string[];
  conArchivo: boolean;
};
