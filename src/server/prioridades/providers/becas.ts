import { consultar } from "@/lib/db";
import { DIAS_PARA_RENOVAR } from "@/lib/patrocinadores";
import { usuarioTienePermiso } from "@/lib/rbac";
import { planillaDelMes } from "@/server/bienestar/consultas";
import { faltasDeLaUltima } from "@/server/bienestar/reunion-mensual";
import { cartasPorRevisar } from "@/server/correos/consultas";
import { patrociniosPorDecidir } from "@/server/patrocinadores/decisiones";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

const mesAnterior = (hoy: string) => {
  const [a, m] = hoy.split("-").map(Number);

  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};

/** Asignaciones activas que terminan pronto o cuya fecha ya pasó y nadie renovó ni cerró. */
async function porVencer(hoy: string): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; estudiante_id: string; estudiante: string; patrocinador_id: string; patrocinador: string; vence: string }>(
    `SELECT a.id, e.id AS estudiante_id, e.nombre AS estudiante, p.id AS patrocinador_id, p.nombre AS patrocinador,
            a.fecha_fin::text AS vence
       FROM asignacion_beca a
       JOIN estudiante e ON e.id = a.estudiante_id
       JOIN patrocinador p ON p.id = a.patrocinador_id
      WHERE a.estado = 'activo' AND e.estado = 'activo' AND a.fecha_fin <= $1::date + ${DIAS_PARA_RENOVAR}
      ORDER BY a.fecha_fin, e.nombre
      LIMIT 50`,
    [hoy],
  );

  // El mismo vencimiento son dos trabajos: decidir la beca (dirección) y hablar con el patrocinador (quien lo atienda).
  return filas.flatMap((f): ItemCrudo[] => [
    {
      id: `renovacion_beca:${f.id}`,
      tipo: "renovacion_beca",
      titulo: `Decidir la renovación de beca de ${f.estudiante}`,
      contexto: `Patrocina ${f.patrocinador}`,
      modulo: "expedientes",
      href: `/estudiantes/expedientes/${f.estudiante_id}`,
      venceEn: diaComoFecha(f.vence),
      entidad: { tipo: "estudiante", id: f.estudiante_id },
      accion: { label: "Ver expediente", kind: "link" },
    },
    {
      id: `compromiso_por_vencer:${f.id}`,
      tipo: "compromiso_por_vencer",
      titulo: `Renovar el compromiso de ${f.patrocinador}`,
      contexto: `Becado: ${f.estudiante}`,
      modulo: "patrocinadores",
      href: `/patrocinadores/lista/${f.patrocinador_id}`,
      venceEn: diaComoFecha(f.vence),
      accion: { label: "Ver patrocinador", kind: "link" },
    },
  ]);
}

/** Quiénes no hicieron el servicio del mes que ya cerró (en el mes en curso están a tiempo) y quiénes faltaron a la última reunión. */
async function mesIncumplido(hoy: string): Promise<ItemCrudo[]> {
  const mes = mesAnterior(hoy);
  const filas = await planillaDelMes(mes);
  const servicio = filas.filter((f) => !f.hizo_servicio && !f.servicio_excusado).length;
  // La reunión no se mira por mes cerrado sino por su fecha: la de diciembre puede ser en enero.
  const ultima = await faltasDeLaUltima(hoy);
  const base = { modulo: "servicios", href: `/operaciones/servicios-mensuales?mes=${mes}`, creadoEn: diaComoFecha(`${hoy.slice(0, 7)}-01`), accion: { label: "Ver quiénes", kind: "link" } } as const;
  const becados = (n: number) => `${n} ${n === 1 ? "becado" : "becados"}`;

  return [
    ...(servicio > 0
      ? [{ ...base, id: `servicio_mensual_incumplido:${mes}`, tipo: "servicio_mensual_incumplido" as const, titulo: `Dar seguimiento a ${becados(servicio)} sin servicio`, contexto: `Servicio de ${mes}`, cantidad: servicio }]
      : []),
    ...(ultima && ultima.faltas > 0
      ? [{ ...base, href: `/calendario/reunion-mensual?mes=${ultima.mes}`, creadoEn: diaComoFecha(ultima.fecha), id: `reunion_mensual_pendiente:${ultima.mes}`, tipo: "reunion_mensual_pendiente" as const, titulo: `Dar seguimiento a ${becados(ultima.faltas)} que faltaron a la reunión`, contexto: `Reunión de ${ultima.mes}`, cantidad: ultima.faltas }]
      : []),
  ];
}

/** Las cartas que el portal no pudo enviar solo y esperan que alguien decida. */
async function cartasRetenidas(): Promise<ItemCrudo[]> {
  return (await cartasPorRevisar()).map((c) => ({
    id: `carta_mensual_pendiente:${c.id}`,
    tipo: "carta_mensual_pendiente",
    titulo: c.estudiante ? `Revisar la carta de ${c.estudiante}` : "Revisar una carta sin identificar",
    contexto: c.asunto || c.remitente,
    modulo: "patrocinadores",
    href: "/patrocinadores/cartas",
    creadoEn: new Date(c.recibido_en),
    bloquea: true,
    accion: { label: "Revisar", kind: "link" },
  }));
}

/** Patrocinios de quien ya salió: el dueño dice si se mantienen o se cierran. */
async function porDecidir(): Promise<ItemCrudo[]> {
  return (await patrociniosPorDecidir()).map((p) => ({
    id: `patrocinio_por_decidir:${p.beca}`,
    tipo: "patrocinio_por_decidir",
    titulo: `Decidir el patrocinio de ${p.estudiante}`,
    contexto: `Lo patrocina ${p.patrocinador}`,
    modulo: "patrocinadores",
    href: "/patrocinadores/por-decidir",
    creadoEn: diaComoFecha(p.desde),
    accion: { label: "Decidir", kind: "link" },
  }));
}

/** Lo que sostiene la beca: su vigencia, el servicio y la reunión del mes, y la carta al patrocinador. */
export const proveedorBecas: Proveedor = {
  nombre: "becas",
  tipos: ["renovacion_beca", "compromiso_por_vencer", "patrocinio_por_decidir", "servicio_mensual_incumplido", "reunion_mensual_pendiente", "carta_mensual_pendiente"],
  async getItems({ usuario, hoy }) {
    return (
      await Promise.all([
        usuarioTienePermiso(usuario, "patrocinadores.leer") ? porVencer(hoy) : [],
        usuarioTienePermiso(usuario, "patrocinios.decidir") ? porDecidir() : [],
        usuarioTienePermiso(usuario, "operaciones.leer") ? mesIncumplido(hoy) : [],
        usuarioTienePermiso(usuario, "patrocinadores.escribir") ? cartasRetenidas() : [],
      ])
    ).flat();
  },
};
