import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { FormularioDocumento } from "@/components/ia-admin/formulario-documento";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, CheckCheck, Eye, EyeOff, Pencil, Trash2, Upload } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import type { requerirUsuario } from "@/lib/auth";
import { AGENTES_CLAVES } from "@/lib/ia-conocimiento";
import { TARJETA } from "@/lib/paleta";
import { alternarDocumento, eliminarDocumento, marcarVerificado } from "@/server/ia/acciones-conocimiento";
import { documentosDeConocimiento } from "@/server/ia/consultas-admin";
import { puedeGestionarAgentes } from "@/server/ia/permisos-conocimiento";
import { parametros } from "@/server/parametros/consultas";

/** Los documentos que consultan los agentes de Elly AI que esta persona puede gestionar. */
export async function SeccionConocimiento({
  usuario,
  visibles,
  t,
  nombreAgente,
}: {
  usuario: Awaited<ReturnType<typeof requerirUsuario>>;
  visibles: readonly string[] | null;
  t: Awaited<ReturnType<typeof getTranslations>>;
  nombreAgente: (clave: string) => string;
}) {
  const [documentos, valsParametros] = await Promise.all([
    documentosDeConocimiento(visibles),
    parametros(),
  ]);
  const dias = Number(valsParametros["asistente.dias_sin_verificar"]);
  const agentesDisponibles = (visibles ?? AGENTES_CLAVES).map((clave) => ({
    clave,
    nombre: nombreAgente(clave),
  }));

  return (
    <div className="space-y-8">
      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Upload className="size-4" aria-hidden />
            </span>
            <h2 className="text-section text-tinta">{t("knowledge.newDoc")}</h2>
          </div>
          <FormularioDocumento agentes={agentesDisponibles} />
        </CardContent>
      </Card>

      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
            <BookOpen className="size-4" aria-hidden />
          </span>
          <h2 className="text-section text-tinta">{t("knowledge.docs")}</h2>
        </div>

        {documentos.length === 0 ? (
          <EmptyState icon={BookOpen} title={t("knowledge.emptyTitle")} readOnly />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {documentos.map((doc) => (
              <Card key={doc.documentoId} className={TARJETA.contenido}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-tinta">{doc.titulo}</p>
                      <p className="text-meta">
                        {doc.fuente}
                        {doc.version ? ` · ${t("knowledge.versionShort", { v: doc.version })}` : ""}
                        {" · "}
                        {t("knowledge.fragments", { n: doc.fragmentos })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!doc.activo && <StatusBadge status="inactivo" label={t("knowledge.disabled")} />}
                      {doc.sinVerificar ? (
                        <StatusBadge status="pendiente" label={t("knowledge.stale", { dias })} />
                      ) : (
                        <StatusBadge
                          status="activo"
                          label={t("knowledge.verifiedShort", { fecha: doc.verificadoEl ?? "" })}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {doc.agentes.map((a) => (
                      <Badge key={a} variant="outline">{nombreAgente(a)}</Badge>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-linea pt-3">
                    {puedeGestionarAgentes(usuario, doc.agentes) && (
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/configuracion/conocimiento/${doc.documentoId}`}>
                          <Pencil className="size-4" />
                          {t("knowledge.edit")}
                        </Link>
                      </Button>
                    )}
                    <AccionDocumento accion={marcarVerificado} id={doc.documentoId} icono={<CheckCheck className="size-4" />} texto={t("knowledge.markVerified")} />
                    <AccionDocumento
                      accion={alternarDocumento}
                      id={doc.documentoId}
                      icono={doc.activo ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      texto={doc.activo ? t("knowledge.disable") : t("knowledge.enable")}
                    />
                    <AccionDocumento accion={eliminarDocumento} id={doc.documentoId} icono={<Trash2 className="size-4" />} texto={t("knowledge.delete")} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function AccionDocumento({
  accion,
  id,
  icono,
  texto,
}: {
  accion: (datos: FormData) => Promise<void>;
  id: string;
  icono: React.ReactNode;
  texto: string;
}) {
  return (
    <form action={accion}>
      <input type="hidden" name="documento" value={id} />
      <Button type="submit" variant="outline" size="sm">
        {icono}
        {texto}
      </Button>
    </form>
  );
}
