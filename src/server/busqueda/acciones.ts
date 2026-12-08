"use server";

import { requerirUsuario } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { solicitudesDe, solicitudesPorAtender } from "@/server/solicitudes/consultas";

export type GrupoBusqueda = "estudiantes" | "solicitudes" | "proyectos" | "patrocinadores" | "activos";

export type ResultadoBusqueda = {
  grupo: GrupoBusqueda;
  id: string;
  titulo: string;
  detalle: string | null;
  href: string;
};

/** Pocos por grupo: la paleta es para saltar a un registro, no para listar; para listar está cada módulo. */
const POR_GRUPO = 5;

/** Sin tildes ni mayúsculas, igual que el filtro de pantallas de la paleta. */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
// En SQL: `translate(lower(col), 'áéíóúüñ', 'aeiouun')` contra el término ya normalizado ($3); la base no
// tiene `unaccent`.

/**
 * Busca REGISTROS para ⌘K (antes solo encontraba pantallas: «Frank» no daba nada). Cada grupo se consulta
 * solo si la persona tiene el mismo permiso que exige la pantalla a la que lleva el resultado, así que la
 * búsqueda nunca muestra lo que esa pantalla le negaría. Las solicitudes salen de las mismas funciones de
 * la bandeja (las que atiendo y las que pedí), con su regla de visibilidad.
 */
export async function buscarEnPortal(termino: string): Promise<ResultadoBusqueda[]> {
  const usuario = await requerirUsuario();
  const q = (termino ?? "").trim().slice(0, 80);
  if (q.length < 2) return [];

  const puede = (permiso: Parameters<typeof usuarioTienePermiso>[1]) => usuarioTienePermiso(usuario, permiso);
  const vacio = Promise.resolve([] as ResultadoBusqueda[]);

  const [estudiantes, patrocinadores, proyectos, activos, solicitudes] = await Promise.all([
    puede("expedientes.leer")
      ? consultar<{ id: string; titulo: string; detalle: string | null }>(
          `SELECT e.id, e.nombre AS titulo, u.siglas AS detalle
             FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id
            WHERE translate(lower(e.nombre), 'áéíóúüñ', 'aeiouun') LIKE '%' || $3 || '%'
               OR e.cedula ILIKE '%' || $1 || '%' OR e.matricula ILIKE '%' || $1 || '%'
            ORDER BY e.nombre LIMIT $2`,
          [q, POR_GRUPO, normalizar(q)],
        ).then((f) => f.map((x) => ({ ...x, grupo: "estudiantes" as const, href: `/estudiantes/expedientes/${x.id}` })))
      : vacio,
    puede("patrocinadores.leer")
      ? consultar<{ id: string; titulo: string; detalle: string | null }>(
          `SELECT id, nombre AS titulo, pais AS detalle FROM patrocinador
            WHERE translate(lower(nombre), 'áéíóúüñ', 'aeiouun') LIKE '%' || $2 || '%'
            ORDER BY nombre LIMIT $1`,
          [POR_GRUPO, normalizar(q)],
        ).then((f) => f.map((x) => ({ ...x, grupo: "patrocinadores" as const, href: `/patrocinadores/${x.id}` })))
      : vacio,
    puede("operaciones.leer")
      ? consultar<{ id: string; titulo: string; detalle: string | null }>(
          `SELECT id, nombre AS titulo, estado::text AS detalle FROM proyecto
            WHERE translate(lower(nombre), 'áéíóúüñ', 'aeiouun') LIKE '%' || $2 || '%'
            ORDER BY updated_at DESC LIMIT $1`,
          [POR_GRUPO, normalizar(q)],
        ).then((f) => f.map((x) => ({ ...x, grupo: "proyectos" as const, href: `/proyectos/tablero/${x.id}` })))
      : vacio,
    puede("inventario.leer")
      ? consultar<{ id: string; titulo: string; detalle: string | null }>(
          `SELECT id, nombre AS titulo, codigo AS detalle FROM inventario_activo
            WHERE translate(lower(nombre), 'áéíóúüñ', 'aeiouun') LIKE '%' || $3 || '%' OR codigo ILIKE '%' || $1 || '%'
            ORDER BY nombre LIMIT $2`,
          [q, POR_GRUPO, normalizar(q)],
        ).then((f) => f.map((x) => ({ ...x, grupo: "activos" as const, href: `/operaciones/inventario/${x.id}` })))
      : vacio,
    usuario.rol === "estudiante"
      ? vacio
      : Promise.all([solicitudesPorAtender(usuario, { incluirAprobadas: true }), solicitudesDe(usuario)]).then(([a, b]) => {
          const buscado = normalizar(q);
          const vistas = new Set<string>();
          return [...a, ...b]
            .filter((s) => !vistas.has(s.id) && vistas.add(s.id))
            .filter((s) => normalizar(`${s.titulo} ${s.folio} ${s.solicitante ?? ""} ${s.estudiante ?? ""}`).includes(buscado))
            .slice(0, POR_GRUPO)
            .map((s) => ({ grupo: "solicitudes" as const, id: s.id, titulo: s.titulo, detalle: `#${s.folio}`, href: `/solicitudes?id=${s.id}` }));
        }),
  ]);

  return [...estudiantes, ...solicitudes, ...proyectos, ...patrocinadores, ...activos];
}
