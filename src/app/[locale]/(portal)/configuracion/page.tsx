import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { RecuperacionUsuarios } from "@/components/configuracion/recuperacion-usuarios";
import {
  FormularioParametros,
  type CampoParametro,
} from "@/components/parametros/formulario-parametros";
import { Card, CardContent } from "@/components/ui/card";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso } from "@/lib/auth";
import { fechaConHora, diaEnRD } from "@/lib/fechas";
import { TARJETA } from "@/lib/paleta";
import { usuarioTienePermiso } from "@/lib/rbac";
import { parametrosParaEditar } from "@/server/parametros/consultas";
import { usuariosParaRecuperacion } from "@/server/personal/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "modules" });

  return { title: t("settings.title") };
}

/**
 * Datos de la institución. Antes esta pantalla era un tablero de cifras y una
 * lista de cuentas; las cuentas ya viven en «Personal» y las cifras no se
 * podían editar. Aquí solo hay datos que alguien cambia o consulta: el nombre y
 * el logo (fijos, vienen de la marca), el correo de contacto (parámetro
 * `contacto.correo`, editable) y el año fiscal.
 *
 * El año fiscal no tiene tabla propia: la Fundación cierra en diciembre, así que
 * es el año calendario en hora de RD. Si algún día se desfasa, ahí sí haría
 * falta un parámetro (y migración).
 */
export default async function PaginaConfiguracion({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("configuracion.editar");

  const puedeRecuperar = usuarioTienePermiso(usuario, "usuarios.administrar");

  const [t, tParametros, tComun, filas, usuariosRecuperacion, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "settings" }),
    getTranslations({ locale, namespace: "parametros" }),
    getTranslations({ locale, namespace: "common" }),
    parametrosParaEditar(),
    puedeRecuperar ? usuariosParaRecuperacion(usuario.rolReal === "developer") : Promise.resolve([]),
    mensajesExtra(["parametros", "settings", "roles", "staff"]),
  ]);

  const campos = filas
    .filter((f) => f.def.grupo === "contacto")
    .map<CampoParametro>((f) => ({
      clave: f.def.clave,
      grupo: "contacto",
      tipo: f.def.tipo,
      valor: f.valor,
      porDefecto: f.porDefecto,
      minimo: f.def.tipo === "numero" ? f.def.minimo : undefined,
      maximo: f.def.tipo === "numero" ? f.def.maximo : undefined,
      decimales: f.def.tipo === "numero" ? f.def.decimales : undefined,
      ultimoCambio: f.ultimoCambio
        ? tParametros("lastChange", {
            quien: f.ultimoCambio.quien ?? tParametros("unknownPerson"),
            cuando: fechaConHora(f.ultimoCambio.cuando, null, usuario.idioma),
          })
        : null,
    }));

  const anioFiscal = diaEnRD().slice(0, 4);

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <PageHeader title={t("institutionPage.title")} />

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-5 pt-5">
          <div className="flex flex-wrap items-center gap-4">
            <Image src="/logo.webp" alt={tComun("foundation")} width={720} height={157} className="logo-claro h-10 w-auto" />
            <Image src="/logo-dark.webp" alt={tComun("foundation")} width={720} height={157} className="logo-oscuro h-10 w-auto" />
          </div>

          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="texto-meta">{t("institutionPage.name")}</dt>
              <dd className="text-sm font-semibold text-tinta">{tComun("foundation")}</dd>
            </div>
            <div>
              <dt className="texto-meta">{t("institutionPage.fiscalYear")}</dt>
              <dd className="text-sm font-semibold text-tinta">{anioFiscal}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <TextosDePantalla messages={mensajes}>
        <div className={puedeRecuperar ? "grid gap-6 xl:grid-cols-2 xl:items-start" : ""}>
          <FormularioParametros grupos={[{ clave: "contacto", campos }]} />
          {puedeRecuperar && <RecuperacionUsuarios usuarios={usuariosRecuperacion} />}
        </div>
      </TextosDePantalla>
    </div>
  );
}
