import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { RolBadge } from "@/components/app/rol-badge";
import { DetallePersona as PestanasPersona } from "@/components/personal/detalle-persona";
import { FilaCuenta } from "@/components/personal/gestion-cuentas";
import { PasarABecado } from "@/components/personal/pasar-a-becado";
import { textosCatalogo } from "@/components/expedientes/textos-edicion";
import { QueAtiende } from "@/components/prioridades/que-atiende";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { MODULOS, tiposDelModulo } from "@/lib/prioridades/catalogo";
import { MARCADOR_CONFIGURADO, UNIVERSALES } from "@/lib/prioridades/defaults";
import { claveDia } from "@/lib/fechas";
import { esRol, usuarioTienePermiso } from "@/lib/rbac";
import { rolesAsignablesPor } from "@/lib/roles";
import { equipo } from "@/server/personal/consultas";
import { arbolCatalogo } from "@/server/universidades/consultas";
import { responsabilidadesDe } from "@/server/prioridades/motor";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "staff" });

  return { title: t("title") };
}

/** Detalle de una persona del equipo dentro de Configuración: Cuenta y Qué atiende. */
export default async function DetallePersonalConfiguracion({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const yo = await requerirPermiso("usuarios.administrar");

  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const persona = await consultarUna<{ id: string; nombre: string; rol: string }>(
    `SELECT u.id, u.nombre, r.nombre AS rol
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
      WHERE u.id = $1`,
    [id],
  );
  if (!persona || !esRol(persona.rol)) notFound();

  const [tCatalogo, tStaff, marcados, filas, mensajes, gente] = await Promise.all([
    getTranslations({ locale, namespace: "catalog" }),
    getTranslations({ locale, namespace: "staff" }),
    responsabilidadesDe(persona.id, persona.rol),
    consultar<{ tipo_prioridad: string }>(
      `SELECT tipo_prioridad FROM responsabilidades_personal WHERE user_id = $1`,
      [persona.id],
    ),
    mensajesCliente(["priorities", "staff", "roles"]),
    equipo({ incluirDesarrolladores: true, incluirEstudiantes: true }),
  ]);

  const fila = gente.find((p) => p.id === persona.id);
  const catalogo = fila?.tipo === "externo" && usuarioTienePermiso(yo, "expedientes.escribir")
    ? { arbol: await arbolCatalogo(), textos: textosCatalogo((k, v) => tCatalogo(k as never, v as never)) }
    : null;
  const grupos = MODULOS.map((modulo) => ({
    modulo,
    tipos: tiposDelModulo(modulo).filter(
      (tipo) => !UNIVERSALES.includes(tipo) || tipo === "proyecto_atrasado",
    ),
  })).filter((g) => g.tipos.length > 0 && (g.modulo !== "tecnico" || persona.rol === "developer"));

  return (
    <PageContainer ancho className="space-y-6">
      <PageHeader
        title={persona.nombre}
        subtitle={<RolBadge rol={persona.rol} />}
        primaryAction={
          catalogo ? (
            <NextIntlClientProvider messages={mensajes}>
              <PasarABecado usuarioId={persona.id} hoy={claveDia()} catalogo={catalogo} />
            </NextIntlClientProvider>
          ) : undefined
        }
        breadcrumb={[
          { etiqueta: tStaff("title"), href: "/configuracion/usuarios" },
          { etiqueta: persona.nombre },
        ]}
      />
      <NextIntlClientProvider messages={mensajes}>
        <PestanasPersona
          cuenta={
            fila ? (
              <FilaCuenta
                persona={fila}
                roles={rolesAsignablesPor(yo.rolReal)}
                esYo={yo.id === persona.id}
              />
            ) : null
          }
          queAtiende={
            <QueAtiende
              userId={persona.id}
              grupos={grupos}
              marcados={[...marcados]}
              personalizado={filas.some((f) => f.tipo_prioridad === MARCADOR_CONFIGURADO)}
            />
          }
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
