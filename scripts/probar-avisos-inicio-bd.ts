/**
 * Los avisos de Inicio de personas reales, contra la base y SOLO leyendo.
 * Uso: npx tsx --env-file=.env.local scripts/probar-avisos-inicio-bd.ts [YYYY-MM-DD]
 * La fecha simula otro «hoy» (p. ej. un día con clase). Falla si un proveedor revienta, si un aviso sale repetido o
 * si su identificador no se podría posponer.
 */
import { consultar } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import { calcular } from "@/lib/prioridades/score";
import { filtrarVisibles } from "@/lib/prioridades/visibilidad";
import { responsabilidadesDe } from "@/server/prioridades/motor";
import type { ContextoServidor } from "@/server/prioridades/tipos";
import { proveedorAcademico } from "@/server/prioridades/providers/academico";
import { proveedorBecas } from "@/server/prioridades/providers/becas";
import { proveedorDocencia } from "@/server/prioridades/providers/docencia";
import { proveedorInventario } from "@/server/prioridades/providers/inventario";
import { proveedorServiciosExternos } from "@/server/prioridades/providers/servicios-externos";
import { proveedorTransporte } from "@/server/prioridades/providers/transporte";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";

async function principal() {
  const hoy = process.argv[2] ?? diaEnRD();
  const personas = await consultar<{ id: string; rol: string }>(
    `SELECT DISTINCT ON (r.nombre, coalesce(d.id, u.id)) u.id, r.nombre AS rol
       FROM usuario u JOIN rol r ON r.id = u.rol_id
       LEFT JOIN materia_360 d ON d.docente_id = u.id
      WHERE u.activo AND (r.nombre IN ('owner', 'developer', 'admin', 'chofer') OR d.id IS NOT NULL
            OR EXISTS (SELECT 1 FROM materia m WHERE m.profesor_usuario_id = u.id))`,
  );
  let fallos = 0;
  const vistos = new Set<string>();

  for (const { id, rol } of personas) {
    const usuario = vistos.has(id) ? null : await usuarioSesionDe(id);
    if (!usuario) continue;
    vistos.add(id);
    const ctx: ContextoServidor = { userId: id, rol: usuario.rol, responsabilidades: await responsabilidadesDe(id, usuario.rol), hoy, usuario };
    const ids = new Set<string>();

    console.log(`\n== ${rol}`);
    for (const p of [proveedorDocencia, proveedorAcademico, proveedorBecas, proveedorTransporte, proveedorInventario, proveedorServiciosExternos]) {
      try {
        const crudos = (await p.getItems(ctx)).map((i) => calcular(i, hoy, diaEnRD));

        // Con la misma puerta que Inicio: solo lo que esa persona vería.
        for (const i of filtrarVisibles(crudos, ctx, diaEnRD)) {
          if (i.tipo === "entrega_por_calificar" || i.tipo === "reglas_indice_sin_confirmar") continue;
          const malo = ids.has(i.id) || !p.tipos.includes(i.tipo) || !/^[a-z_]+:[0-9a-f-]{7,36}(:[0-9a-z-]{3,36})?$/i.test(i.id);
          ids.add(i.id);
          if (malo) fallos += 1;
          console.log(`${malo ? "✗" : "✓"} ${i.tipo} · ${i.titulo} · ${i.contexto} · ${i.venceEn ? diaEnRD(i.venceEn) : "sin fecha"} · ${i.href}`);
        }
      } catch (e) {
        fallos += 1;
        console.log(`✗ ${p.nombre}:`, e instanceof Error ? e.message : e);
      }
    }
  }
  console.log(fallos ? `\n${fallos} fallos` : "\nSin fallos");
  process.exit(fallos ? 1 : 0);
}

principal();
