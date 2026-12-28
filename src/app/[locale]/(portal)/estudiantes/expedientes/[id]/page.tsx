import { opcionesDeOrigen } from "@/server/habitudes/profesores";
import type { Metadata } from "next";
import { ChevronLeft, FileQuestion } from "@/components/ui/icon";
import { getLocale, getTranslations } from "next-intl/server";

import { FichaFamilia, FichaInformacion, FichaNivel, FichaPerfil, FichaSalud } from "@/components/expedientes/detalle/fichas";
import { FichaCompleta } from "@/components/expedientes/ficha-completa";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { AlertasAcademicas } from "@/components/expedientes/alertas-academicas";
import { BarraAccionesEntidad } from "@/components/acciones/barra-acciones";
import { AccionesRapidasExpediente } from "@/components/expedientes/acciones-rapidas-expediente";
import { PestanasDetalle } from "@/components/expedientes/detalle/pestanas-detalle";
import { textoAntiguedad } from "@/components/expedientes/detalle/antiguedad-texto";
import { alertasAcademicas, indiceDelEstudiante, umbralesDeUniversidad } from "@/server/academico/indice";
import { archivosAcademicos, arbolCatalogo, catalogoDelEstudiante, recordNativoDelEstudiante } from "@/server/universidades/consultas";
import { TabAcademica } from "@/components/expedientes/detalle/tab-academica";
import { FlujoPipelineBeca } from "@/components/expedientes/detalle/flujo-pipeline-beca";
import { OriginalesPapel } from "@/components/expedientes/papel/originales-papel";
import { leidoDePlano } from "@/lib/expediente-papel";
import { borradorPorId, originalesDeEstudiante } from "@/server/expedientes/borradores";
import { HistorialEntrevistas } from "@/components/expedientes/historial-entrevistas";
import { periodosGestionados } from "@/server/academico/consultas";
import { catalogoAcademias } from "@/server/academias/consultas";
import { catalogoConSituacion } from "@/server/global360/consultas";
import { TabCostos } from "@/components/expedientes/detalle/tab-costos";
import { TabPatrocinio, TabSeguimiento } from "@/components/expedientes/detalle/tab-seguimiento";
import { EliminarExpediente } from "@/components/expedientes/eliminar-expediente";
import { FormularioEdicionExpediente } from "@/components/expedientes/formulario-edicion-expediente";
import { PortadaExpediente } from "@/components/expedientes/portada-expediente";
import { textosCatalogo, textosEdicion } from "@/components/expedientes/textos-edicion";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { Link } from "@/i18n/navigation";
import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { entrevistasDelEstudiante } from "@/server/ia/entrevista-nucleo";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { asignacionesDelEstudiante } from "@/server/estudiantes/aula";
import { inscripcionesDelEstudiante } from "@/server/estudiantes/academico";
import { historial360DelEstudiante } from "@/server/estudiantes/historial-360";
import { notasDelEstudiante } from "@/server/estudiantes/portal";
import { costoDeEstudiante, datosRegistroCostos, gastosDeEstudiante, periodosParaCostos } from "@/server/costos/consultas";
import { cuentaVinculada, cuentasEstudianteSinVincular, obtenerExpediente } from "@/server/expedientes/consultas";
import { sancionesDelEstudiante } from "@/server/sanciones/consultas";
import { cambiosDePlanDelEstudiante, seguimientoDelEstudiante } from "@/server/expedientes/seguimiento";

// Leer un expediente en papel con la IA (varias páginas) puede tardar 20–40 s.
export const maxDuration = 60;

const PESTANAS = ["info", "family", "academic", "followUp", "costs"] as const;

/** Enlaces viejos (`?seccion=record`…) siguen llegando a su sitio: cada pestaña antigua cae en la que la absorbió. */
const PESTANA_ANTIGUA: Record<string, (typeof PESTANAS)[number]> = {
  profile: "info",
  health: "family",
  university: "academic",
  record: "academic",
  curriculum: "academic",
  g360: "academic",
  // «Registrar calificaciones del período» abre la académica con el panel ya abierto.
  calificar: "academic",
  historial: "academic",
  sponsorship: "followUp",
  financiero: "costs",
};

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "records" });
  const expediente = await obtenerExpediente(id);

  return { title: expediente ? expediente.nombre : t("detail.notFound") };
}

/**
 * Detalle de un expediente: la portada (foto, estado, grupo y tiempo en la
 * Fundación) y debajo, por tipo de información, sus pestañas. Se abre en
 * «Información»; lo académico (universidad, récord de notas, pénsum y
 * graduación, Global Effect 360) tiene la suya, y «Editar» es la última.
 *
 * Entra quien tenga `expedientes.leer`; solo guarda quien además tenga
 * `expedientes.escribir` (los demás no ven la pestaña «Editar»).
 */
export default async function PaginaExpediente({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ editar?: string; seccion?: string; borrador?: string }>;
}) {
  const { locale, id } = await params;
  const { editar, seccion, borrador: borradorId } = await searchParams;

  const usuario = await requerirPermiso("expedientes.leer");
  const [t, tc, te, idiomaCrudo] = await Promise.all([getTranslations({ locale, namespace: "records" }), getTranslations({ locale, namespace: "catalog" }), getTranslations({ locale, namespace: "export" }), getLocale()]);
  const idioma = idiomaCrudo === "en" ? "en" : "es";

  const expediente = await obtenerExpediente(id);

  if (!expediente) {
    return (
      <div className="animate-entrada space-y-6">
        <EmptyState
          icon={FileQuestion}
          title={t("detail.notFound")}
          action={
            <Button asChild variant="outline">
              <Link href="/estudiantes/expedientes">
                <ChevronLeft className="size-4" />
                {t("backToList")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  /*
   * RASTRO DE LECTURA (tarea #428).
   *
   * Hasta aquí `audit_log` solo registraba ESCRITURAS —completar una cita,
   * cancelarla, anotar—, y el hueco era justo el que más importa en un módulo
   * confidencial: quién ABRIÓ la ficha de quién. Esta pantalla trae la historia
   * de vida, la situación familiar, las enfermedades y las amonestaciones; que
   * se pueda consultar sin dejar huella es lo que hace que nadie se atreva a
   * poner ahí lo que hace falta.
   *
   * Se anota UNA fila por apertura, con el nombre para poder leer el registro
   * sin cruzarlo con `estudiante`. **No se anota el contenido**: qué dice la
   * ficha no es auditoría (ver la cabecera de `lib/auditoria.ts`).
   *
   * Va aquí y no en `obtenerExpediente()`: esa consulta también la usa
   * `generateMetadata` —que solo saca el título de la pestaña— y desde el
   * formulario de edición, así que registrarla ahí produciría dos y tres filas
   * por visita y el registro dejaría de contar aperturas.
   *
   * `registrar()` no lanza nunca: si el rastro falla, la ficha se enseña igual
   * y el fallo queda en el registro del servidor. Es la decisión que ya tomó
   * ese módulo, y aquí se hereda a conciencia: negarle la ficha a quien la
   * abre porque su auditoría no escribe sería el peor de los dos males.
   */
  await registrar({
    usuarioId: usuario.id,
    accion: "expediente.consultado",
    entidad: "estudiante",
    entidadId: expediente.id,
    datos: { nombre: expediente.nombre, editando: editar === "1" },
  });

  const puedeEditar = usuarioTienePermiso(usuario, "expedientes.escribir");
  const [entrevistas, originales, borrador] = await Promise.all([
    entrevistasDelEstudiante(id),
    originalesDeEstudiante(id),
    // «Completar su expediente», desde la revisión de un papel que resultó ser de alguien que ya está.
    puedeEditar && editar === "1" && ES_UUID.test(borradorId ?? "") ? borradorPorId(borradorId!) : null,
  ]);
  const puedeEliminar = usuarioTienePermiso(usuario, "expedientes.eliminar");
  // El costo de un becado es de la Junta y de contabilidad: sin el permiso la
  // pestaña no existe y las cifras ni se consultan.
  const puedeVerCostos = usuarioTienePermiso(usuario, "expedientes.costos.leer");

  // Todo se pide UNA vez: las pestañas son del cliente y no recargan la ficha.
  // Son las filas de UNA persona (unas decenas), no un agregado sobre la tabla.
  const mensajes = await mensajesExtra(["records", "catalog", "recordLiceo", "costs", "estados", "historial360", "historialNotas", "sanciones"]);
  const [notas, historial360, inscripciones, asignaciones, cuenta, cuentasLibres, seguimiento, catalogo, arbol, archivos, record, indice, umbrales, cambios, catalogo360, sanciones, academias] = await Promise.all([
    notasDelEstudiante(expediente.id),
    historial360DelEstudiante(expediente.id),
    inscripcionesDelEstudiante(expediente.id),
    asignacionesDelEstudiante(expediente.id),
    cuentaVinculada(expediente.id),
    puedeEditar ? cuentasEstudianteSinVincular() : Promise.resolve([]),
    seguimientoDelEstudiante(expediente.id),
    catalogoDelEstudiante(expediente.id),
    puedeEditar ? arbolCatalogo() : Promise.resolve(null),
    archivosAcademicos("estudiante", expediente.id),
    recordNativoDelEstudiante(expediente.id),
    indiceDelEstudiante(expediente.id),
    umbralesDeUniversidad(expediente.id),
    cambiosDePlanDelEstudiante(expediente.id),
    puedeEditar
      ? Promise.all([catalogoConSituacion(null), periodosGestionados()]).then(([materias, periodos]) => ({
          materias: materias.map((m) => ({ id: m.id, nombre: m.nombre, codigo: m.codigo })),
          periodos: periodos.map((p) => ({ id: p.id, nombre: p.nombre })),
        }))
      : Promise.resolve(null),
    sancionesDelEstudiante(expediente.id),
    puedeEditar && ["entrevistado", "reclutado", "postulado", "academia_liderazgo"].includes(expediente.estado)
      ? catalogoAcademias({}).then((lista) =>
          lista
            .filter((a) => a.estado === "activa" || a.estado === "planificada")
            .map((a) => ({ id: a.id, nombre: a.nombre, tipo: a.tipo, estado: a.estado })),
        )
      : Promise.resolve([]),
  ]);
  // Escribir exige además `contabilidad.registrar`; el servidor lo vuelve a comprobar en cada acción.
  const puedeRegistrarCostos = puedeVerCostos && usuarioTienePermiso(usuario, "contabilidad.registrar");
  const [costo, gastos, periodosCosto, registroCostos] = puedeVerCostos
    ? await Promise.all([
        costoDeEstudiante(expediente.id),
        gastosDeEstudiante(expediente.id),
        periodosParaCostos(),
        puedeRegistrarCostos ? datosRegistroCostos(expediente.id) : Promise.resolve(null),
      ])
    : [null, [], [], null];
  // Rastro aparte del de la ficha: las cifras de dinero son lo más sensible que hay aquí.
  if (puedeVerCostos) {
    await registrar({ usuarioId: usuario.id, accion: "expediente.costos.consultado", entidad: "estudiante", entidadId: expediente.id, datos: { nombre: expediente.nombre } });
  }
  const ultimo = record?.periodos[0];
  const alertas = alertasAcademicas(catalogo, indice, umbrales.acumulado, ultimo ? { periodo: ultimo.periodo, indice: ultimo.indice, umbral: umbrales.periodo } : null);

  const esEdicion = puedeEditar && (editar === "1" || seccion === "edit");
  const origen = esEdicion ? await opcionesDeOrigen(expediente.id) : undefined;
  // En la Fundación está desde que entró a la Academia, aunque la universidad empezara después.
  const desde = [expediente.fecha_ingreso, expediente.fecha_academia].filter(Boolean).sort()[0] ?? null;
  const tiempo = textoAntiguedad(desde, (k, v) => t(k as never, v as never), idioma);
  const foto = urlDeAvatar(expediente.foto_url);

  const visibles = PESTANAS.filter((p) => p !== "costs" || (puedeVerCostos && costo));
  const pedida = PESTANA_ANTIGUA[seccion ?? ""] ?? seccion ?? "info";
  const inicial = (visibles as readonly string[]).includes(pedida) ? pedida : "info";

  return (
    <TextosDePantalla messages={mensajes}>
    <div className="animate-entrada space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Button asChild variant="outline" size="sm" className="transition-transform hover:-translate-x-0.5">
          <Link href="/estudiantes/expedientes">
            <ChevronLeft className="size-4" />
            {t("backToList")}
          </Link>
        </Button>

        <div className="flex items-center gap-2">
        <MenuExportar
          documentos={[
            { tipo: "expediente-completo", etiqueta: te("docs.expedienteCompleto"), params: { id: expediente.id } },
            { tipo: "ficha", etiqueta: te("docs.ficha"), params: { id: expediente.id } },
            { tipo: "record", etiqueta: te("docs.record"), params: { id: expediente.id } },
            { tipo: "avance", etiqueta: te("docs.avance"), params: { id: expediente.id } },
          ]}
        />

        {puedeEliminar && (
          <EliminarExpediente
            id={expediente.id}
            textos={{
              delete: t("rowActions.delete"),
              more: t("rowActions.more"),
              confirmDelete: t("rowActions.confirmDelete"),
              deleting: t("rowActions.deleting"),
              cancel: t("form.cancel"),
              confirmTitle: t("rowActions.confirmTitle", { name: expediente.nombre }),
              inUseTitle: t("rowActions.inUseTitle", { name: expediente.nombre }),
              understood: t("rowActions.understood"),
              error: t("rowActions.error"),
              deps: {
                enrollments: t("rowActions.deps.enrollments"),
                history: t("rowActions.deps.history"),
                requests: t("rowActions.deps.requests"),
                service: t("rowActions.deps.service"),
                costs: t("rowActions.deps.costs"),
                sponsorships: t("rowActions.deps.sponsorships"),
              },
            }}
          />
        )}
        </div>
      </div>

      <PortadaExpediente
        expediente={expediente}
        foto={foto}
        cuenta={cuenta}
        cuentasLibres={cuentasLibres}
        puedeEditar={puedeEditar}
        tiempo={tiempo}
        universidadCatalogo={catalogo.universidad}
      />

      {/* La entrevista con Elly es solo del reclutador (reunión del 20 dic 2026); aquí queda su historial. */}
      <HistorialEntrevistas locale={locale} entrevistas={entrevistas} />
      <OriginalesPapel locale={locale} originales={originales} />

      <FlujoPipelineBeca
        expediente={expediente}
        puedeEditar={puedeEditar}
        arbol={arbol}
        academias={academias}
        hoyRD={claveDia()}
      />

      <FichaCompleta e={expediente} puedeEditar={puedeEditar} />

      <AlertasAcademicas alertas={alertas} />

      {/* Lo que se HACE sobre el estudiante (requisitos, situación, beca, tarea) en panel; al lado, los atajos a otras pantallas. */}
      <div className="flex flex-wrap items-center gap-2">
      <BarraAccionesEntidad tipo="estudiante" id={expediente.id} />
      <AccionesRapidasExpediente
        id={expediente.id}
        puedeEditar={puedeEditar}
        carreraId={catalogo.carrera?.id ?? null}
        pensumId={catalogo.pensum?.id ?? null}
        puedeVerCatalogo={usuarioTienePermiso(usuario, "catalogo.leer")}
        patrocinador={(() => {
          const a = seguimiento.asignaciones.find((x) => x.activa);

          return a ? { id: a.patrocinador_id, nombre: a.patrocinador } : null;
        })()}
        puedeVerPatrocinadores={usuarioTienePermiso(usuario, "patrocinadores.leer")}
        puedeCartas={usuarioTienePermiso(usuario, "cartas.leer")}
        puedeVerPlanilla={usuarioTienePermiso(usuario, "operaciones.leer")}
        puedeCrearSolicitud={usuario.rol !== "estudiante"}
        puedeRegistrarCostos={puedeRegistrarCostos}
        puedeVerAcademico={usuarioTienePermiso(usuario, "academico.leer")}
        puedeVerHabitudes={usuarioTienePermiso(usuario, "habitudes.supervisar")}
      />
      </div>

      {esEdicion ? (
        <div className="space-y-4">
          <Button asChild variant="outline" size="sm">
            <Link href={`/estudiantes/expedientes/${expediente.id}`}>
              <ChevronLeft className="size-4" />
              {t("backToRecord")}
            </Link>
          </Button>
          <FormularioEdicionExpediente
            expediente={expediente}
            fotoActual={foto}
            puedeEditar={puedeEditar}
            editarInicial={true}
            papel={borrador?.estado === "por_revisar" ? { borradorId: borrador.id, leido: leidoDePlano(borrador.valores, borrador.confianza ?? 0, borrador.dudosos) } : undefined}
            textos={textosEdicion(t)}
            origen={origen}
            catalogo={arbol ? { arbol, textos: textosCatalogo((k, v) => tc(k as never, v as never)) } : undefined}
          />
        </div>
      ) : (
        <PestanasDetalle
          key={inicial}
          inicial={inicial}
          pestanas={visibles.map((clave) => ({ clave, etiqueta: t(`v2.tabs.${clave}`) }))}
          contenido={{
            info: (
              <>
                <FichaInformacion e={expediente} tiempo={tiempo} />
                <FichaPerfil e={expediente} />
                {/* Solo para quien decide el primer filtro; el estudiante no lo ve en su portal. */}
                {puedeEditar && <FichaNivel estudianteId={expediente.id} />}
              </>
            ),
            family: (
              <>
                <FichaFamilia e={expediente} />
                <FichaSalud e={expediente} />
              </>
            ),
            academic: (
              <TabAcademica
                e={expediente}
                historial360={historial360}
                catalogo360={catalogo360}
                asignaciones={asignaciones}
                inscripciones={inscripciones}
                notas={notas}
                record={record}
                indice={indice}
                umbral={umbrales.acumulado}
                indiceMaximo={umbrales.maximo}
                seg={seguimiento}
                catalogo={catalogo}
                archivos={archivos}
                cambios={cambios}
                puedeEditar={puedeEditar}
                puedeAdministrar={usuarioTienePermiso(usuario, "catalogo.leer")}
                seccionPedida={seccion}
              />
            ),
            followUp: (
              <>
                <TabSeguimiento e={expediente} seg={seguimiento} historial360={historial360} sanciones={sanciones} puedeEditar={puedeEditar} />
                <TabPatrocinio seg={seguimiento} />
              </>
            ),
            costs: costo ? <TabCostos resumen={costo} gastos={gastos} periodos={periodosCosto} registro={registroCostos} /> : null,
          }}
        />
      )}
    </div>
    </TextosDePantalla>
  );
}
