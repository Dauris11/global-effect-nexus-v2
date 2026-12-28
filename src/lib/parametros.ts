/**
 * Los parámetros institucionales: qué existe, de qué tipo es cada uno y cuál es
 * su valor normal.
 *
 * Esta lista es la verdad. La tabla `parametro_institucional` solo guarda lo que
 * se aparta del valor por defecto, y una clave que no esté aquí se ignora al
 * leer y se rechaza al guardar: así no hay ajustes que ningún código lee. Cada
 * parámetro de esta lista está CONECTADO a algo (ver `usadoEn`); si un día deja de
 * estarlo, se quita de aquí.
 */

export type GrupoParametro = "comedor" | "becas" | "asistente" | "voz" | "correos" | "contacto" | "soporte" | "usuarios" | "patrocinio";

export type DefinicionParametro =
  | { clave: string; grupo: GrupoParametro; tipo: "hora"; defecto: string }
  | {
      clave: string;
      grupo: GrupoParametro;
      tipo: "numero";
      defecto: number;
      minimo: number;
      maximo: number;
      /** Decimales admitidos: 0 = entero. */
      decimales: number;
    }
  /** `opcional`: puede quedarse vacío, y entonces lo que dependa de él no se ofrece. */
  | { clave: string; grupo: GrupoParametro; tipo: "correo"; defecto: string; opcional?: boolean }
  /** Una de varias. `soloOwner`: solo los dueños la ven y la cambian. */
  | { clave: string; grupo: GrupoParametro; tipo: "opcion"; defecto: string; opciones: readonly string[]; soloOwner?: boolean };

/** Qué se hace con el patrocinio de quien pasa a cada situación de salida: cerrarlo solo o que lo decida el owner. */
const AL_SALIR = { grupo: "patrocinio", tipo: "opcion", opciones: ["cerrar", "decidir"], soloOwner: true } as const;

export const GRUPOS: readonly GrupoParametro[] = ["comedor", "becas", "asistente", "voz", "correos", "contacto", "soporte", "usuarios", "patrocinio"];

export const DEFINICIONES = [
  { clave: "comedor.apertura", grupo: "comedor", tipo: "hora", defecto: "06:00" },
  { clave: "comedor.cierre", grupo: "comedor", tipo: "hora", defecto: "08:30" },
  // Hora del almuerzo: hasta ahí se puede quitar uno de la lista o pedir la lista de espera.
  { clave: "comedor.almuerzo", grupo: "comedor", tipo: "hora", defecto: "12:00" },
  { clave: "becas.indice_minimo", grupo: "becas", tipo: "numero", defecto: 3, minimo: 0, maximo: 4, decimales: 2 },
  // Promedio mínimo del récord de notas del liceo (escala de 100) para aceptar a un candidato.
  // La Fundación NO lo convierte a la escala universitaria: con ese récord y otros factores
  // decide qué carrera puede tomar. Se calcula sobre las cuatro materias principales (por definir).
  { clave: "becas.promedio_liceo_minimo", grupo: "becas", tipo: "numero", defecto: 89, minimo: 0, maximo: 100, decimales: 0 },
  { clave: "becas.asistencia_minima", grupo: "becas", tipo: "numero", defecto: 80, minimo: 0, maximo: 100, decimales: 0 },
  { clave: "becas.nota_minima_360", grupo: "becas", tipo: "numero", defecto: 70, minimo: 0, maximo: 100, decimales: 0 },
  { clave: "becas.creditos_maximos_cuatrimestre", grupo: "becas", tipo: "numero", defecto: 24, minimo: 1, maximo: 60, decimales: 0 },
  // Cada grupo es un ciclo de la Academia de Liderazgo; este es el que va en curso (sube con cada ciclo nuevo).
  { clave: "becas.grupo_actual", grupo: "becas", tipo: "numero", defecto: 10, minimo: 1, maximo: 999, decimales: 0 },
  { clave: "asistente.dias_sin_verificar", grupo: "asistente", tipo: "numero", defecto: 90, minimo: 7, maximo: 730, decimales: 0 },
  // Documentos que una persona manda a leer en un día (récords, facturas, fichas). Holgado: una carpeta en papel gasta una lectura por página, y pasar un grupo entero en un día tiene que caber.
  { clave: "asistente.lecturas_por_dia", grupo: "asistente", tipo: "numero", defecto: 1000, minimo: 10, maximo: 5000, decimales: 0 },
  // El mismo monto en que corta la puerta de Cloudflare (24 dic 2026): con uno mayor, Elly se apagaría sin aviso previo.
  { clave: "asistente.presupuesto_mensual_usd", grupo: "asistente", tipo: "numero", defecto: 5, minimo: 1, maximo: 10000, decimales: 2 },
  // Voz de Elly (aparte del de texto): el mismo tope de US$5 puesto en Cloudflare. Al llegar, habla el navegador.
  { clave: "voz.presupuesto_mensual_usd", grupo: "voz", tipo: "numero", defecto: 5, minimo: 0, maximo: 10000, decimales: 2 },
  // Precio por carácter de ElevenLabs Flash v2.5 (0,5 crédito por carácter; ≈ $0.11 por 1.000 en Creator).
  // Multilingual v2 cuesta el doble. Si se cambia de modelo o de plan, se cambia aquí o en Parámetros.
  { clave: "voz.precio_caracter_usd", grupo: "voz", tipo: "numero", defecto: 0.00011, minimo: 0, maximo: 1, decimales: 6 },
  // Día del mes hasta el que cuenta la carta al patrocinador (inclusive, hora RD).
  { clave: "correos.dia_limite", grupo: "correos", tipo: "numero", defecto: 20, minimo: 1, maximo: 28, decimales: 0 },
  // 1 = las cartas limpias se reenvían solas; 0 = esperan la aprobación de administración.
  // Buzón configurado en Resend Inbound al que escriben los estudiantes sus cartas.
  { clave: "correos.buzon_recepcion", grupo: "correos", tipo: "correo", defecto: "cartas@globaleffect.org" },
  { clave: "contacto.correo", grupo: "contacto", tipo: "correo", defecto: "info@globaleffect.org" },
  // A quién llegan los reportes del portal (el principal) y a quién se escribe desde Ayuda. Vacíos aquí: el repositorio es público.
  { clave: "soporte.principal", grupo: "soporte", tipo: "correo", defecto: "", opcional: true },
  { clave: "soporte.segundo", grupo: "soporte", tipo: "correo", defecto: "", opcional: true },
  { clave: "soporte.tercero", grupo: "soporte", tipo: "correo", defecto: "", opcional: true },
  // Días sin entrar ni actuar para que Configuración › Usuarios marque una cuenta «sin uso».
  { clave: "usuarios.dias_sin_uso", grupo: "usuarios", tipo: "numero", defecto: 30, minimo: 7, maximo: 365, decimales: 0 },
  { clave: "patrocinio.suspendido", defecto: "decidir", ...AL_SALIR },
  { clave: "patrocinio.retirado", defecto: "cerrar", ...AL_SALIR },
  { clave: "patrocinio.graduado", defecto: "cerrar", ...AL_SALIR },
  { clave: "patrocinio.inactivo", defecto: "cerrar", ...AL_SALIR },
] as const satisfies readonly DefinicionParametro[];

export type ClaveParametro = (typeof DEFINICIONES)[number]["clave"];

export type ValoresParametros = Record<ClaveParametro, string>;

export const DEFECTOS = Object.fromEntries(
  DEFINICIONES.map((d) => [d.clave, String(d.defecto)]),
) as ValoresParametros;

export function definicionDe(clave: string): DefinicionParametro | undefined {
  return DEFINICIONES.find((d) => d.clave === clave);
}

/** Resultado de validar lo que escribió una persona. */
export type Validacion = { ok: true; valor: string } | { ok: false; error: "hora" | "numero" | "rango" | "correo" | "opcion" };

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Normaliza y valida un valor contra su definición. El texto de salida es el que se guarda. */
export function validarParametro(def: DefinicionParametro, crudo: string): Validacion {
  const texto = crudo.trim();

  switch (def.tipo) {
    case "hora":
      return HORA.test(texto) ? { ok: true, valor: texto } : { ok: false, error: "hora" };

    case "numero": {
      const n = Number(texto.replace(",", "."));

      if (!Number.isFinite(n) || texto === "") return { ok: false, error: "numero" };
      if (n < def.minimo || n > def.maximo) return { ok: false, error: "rango" };

      return { ok: true, valor: n.toFixed(def.decimales) };
    }

    case "correo":
      if (texto === "" && def.opcional) return { ok: true, valor: "" };

      return CORREO.test(texto) && texto.length <= 120
        ? { ok: true, valor: texto.toLowerCase() }
        : { ok: false, error: "correo" };

    case "opcion":
      return def.opciones.includes(texto) ? { ok: true, valor: texto } : { ok: false, error: "opcion" };
  }
}

/** «06:00» → 360. */
export function aMinutos(hora: string): number {
  const [h = "0", m = "0"] = hora.split(":");

  return Number(h) * 60 + Number(m);
}

/** «08:30» → «8:30 AM». Igual en español e inglés: así se escribía en los textos. */
export function horaLegible(hora: string): string {
  const [h = 0, m = 0] = hora.split(":").map(Number);
  const sufijo = h >= 12 ? "PM" : "AM";
  const doce = h % 12 === 0 ? 12 : h % 12;

  return `${doce}:${String(m).padStart(2, "0")} ${sufijo}`;
}

/**
 * «08:30» → «8:30 a. m.» en español y «8:30 AM» en inglés. Es la hora tal como la
 * lee una persona en la portada; `horaLegible` (arriba) se queda para los textos
 * que ya la usaban sin distinguir idioma.
 */
export function horaCorta(hora: string, idioma: "es" | "en"): string {
  const [h = 0, m = 0] = hora.split(":").map(Number);
  const doce = h % 12 === 0 ? 12 : h % 12;
  const minutos = String(m).padStart(2, "0");
  const sufijo = idioma === "es" ? (h >= 12 ? "p. m." : "a. m.") : h >= 12 ? "PM" : "AM";

  return `${doce}:${minutos} ${sufijo}`;
}
