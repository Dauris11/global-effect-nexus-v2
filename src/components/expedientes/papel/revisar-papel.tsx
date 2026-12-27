"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import type { CatalogoDelFormulario } from "@/components/expedientes/campos-catalogo";
import { EntrevistaElly } from "@/components/expedientes/entrevista-elly";
import { CamposExpediente, type TextosFormulario, type ValoresExpediente } from "@/components/expedientes/formulario-expediente";
import { Button } from "@/components/ui/button";
import { FormularioGuiado } from "@/components/ui/formulario-guiado";
import { AlertCircle, FileScan, Info, Save, TriangleAlert, UserPlus } from "@/components/ui/icon";
import { Link, useRouter } from "@/i18n/navigation";
import { aplicarDictado, faltantesDe, planoDeFormulario, planoDeLeido, valoresDePlano, type ExpedienteLeido, type Plano } from "@/lib/expediente-papel";
import { FAMILIA_FIJA } from "@/lib/expedientes";
import type { BorradorParaRevisar, Coincidencias, Original } from "@/server/expedientes/borradores";
import { confirmarBorrador, dictarExpediente, guardarBorrador, type ResultadoBorrador, type ResultadoConfirmar } from "@/server/expedientes/acciones-borradores";

import { useLectura } from "./use-lectura";
import { VisorOriginales } from "./visor-originales";

const LISTA = "/estudiantes/expedientes/papel";

/** Nombre visible de cada campo que se puede señalar, con las etiquetas del propio formulario. */
const ETIQUETA: Record<string, string> = {
  nombre: "name", cedula: "idCard", email: "email", telefono: "phone", fecha_nacimiento: "birthDate", lugar_nacimiento: "birthPlace",
  nacionalidad: "nationality", genero: "gender", religion: "religion", centro_educativo: "school", director_centro: "schoolDirector",
  donde_estudia: "whereStudies", con_quien_vive: "livesWith", por_que_vive_con_esa_persona: "whyLivesWith", hermanos_cantidad: "siblings",
  casa_propia: "ownHouse", tipo_casa: "houseType", bano_dentro: "bathroom", habitaciones: "rooms", camas: "beds", quienes_duermen_cama: "whoSleeps",
  direccion: "address", comunidad: "community", ciudad_residencia: "city", enfermedades: "illnesses", alergias: "allergies",
  contacto_emergencia_nombre: "emergencyName", contacto_emergencia_telefono: "emergencyPhone", historia_de_vida: "lifeStory",
  situacion_familiar: "familySituation", situacion_economica: "economicSituation", motivo_beca: "scholarshipReason",
  metas_academicas: "academicGoals", notas_adicionales: "notes",
};
const DATO_FAMILIAR: Record<string, string> = { nombre: "name", edad: "age", telefono: "phone", profesion: "occupation" };

function etiquetaDe(campo: string, textos: TextosFormulario): string {
  const pariente = FAMILIA_FIJA.find((p) => campo.startsWith(`${p}_`));

  if (pariente) return `${textos.parentescos[pariente]}: ${textos.familia[DATO_FAMILIAR[campo.slice(pariente.length + 1)]]}`;

  return textos.campos[ETIQUETA[campo]] ?? campo;
}

/**
 * Revisar un expediente leído del papel: el original a un lado y el formulario completo al otro, con lo dudoso y lo que
 * falta señalado. Todas las secciones a la vista y no por pasos: se recorre el papel de arriba abajo, comparando.
 */
export function RevisarPapel({
  borrador,
  originales,
  coincidencias: iniciales,
  siguiente,
  pendientes,
  textos,
  catalogo,
  idioma,
}: {
  borrador: BorradorParaRevisar;
  originales: readonly Original[];
  coincidencias: Coincidencias;
  /** El próximo de la cola, para no volver a la lista entre uno y otro. */
  siguiente: string | null;
  /** Los que siguen sin leer: se leen mientras se revisa este. */
  pendientes: readonly string[];
  textos: TextosFormulario;
  catalogo: CatalogoDelFormulario;
  idioma: "es" | "en";
}) {
  const t = useTranslations("expedientesPapel.revisar");
  const avisar = useToast();
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const [version, setVersion] = useState(borrador.version);
  const [pantalla, setPantalla] = useState<{ plano: Plano; cambiados: string[]; vuelta: number }>({
    plano: { estado: borrador.situacion, ...(borrador.grupo ? { grupo: String(borrador.grupo) } : {}), ...borrador.valores },
    cambiados: [],
    vuelta: 0,
  });
  const [coincidencias, setCoincidencias] = useState(iniciales);
  const [error, setError] = useState<Exclude<(ResultadoConfirmar | ResultadoBorrador)["estado"], "ok"> | null>(null);
  const [trabajando, trabajar] = useTransition();
  const [releyendo, setReleyendo] = useState(false);
  const { mismaCedula, parecidos, otroBorrador } = coincidencias;

  useLectura(pendientes);
  const faltan = faltantesDe(pantalla.plano).filter((c) => !borrador.dudosos.includes(c));

  // La marca va en el campo y no en el formulario compartido: solo esta pantalla compara contra un papel.
  useEffect(() => {
    const marcar = (campos: readonly string[], atributo: string) =>
      campos.forEach((c) => formulario.current?.querySelector(`[name="${CSS.escape(c)}"]`)?.setAttribute(atributo, ""));

    marcar(pantalla.cambiados, "data-del-papel");
    marcar(borrador.dudosos.filter((c) => !pantalla.cambiados.includes(c)), "data-dudoso");
  }, [pantalla, borrador.dudosos]);

  const irA = (campo: string) => {
    const control = formulario.current?.querySelector<HTMLElement>(`[name="${CSS.escape(campo)}"]`);

    control?.scrollIntoView({ block: "center" });
    control?.focus({ preventScroll: true });
  };

  const loEscrito = () => new FormData(formulario.current!);

  const guardar = async (): Promise<boolean> => {
    const r = await guardarBorrador(borrador.id, version, loEscrito()).catch((): ResultadoBorrador => ({ estado: "error" }));

    if (r.estado !== "ok") {
      setError(r.estado);

      return false;
    }
    setVersion(r.version);
    setError(null);

    return true;
  };

  const alDictar = (leido: ExpedienteLeido) => {
    const { plano, cambiados } = aplicarDictado(planoDeFormulario(loEscrito()), planoDeLeido(leido), borrador.dudosos);

    // Los campos no son controlados: se vuelven a montar con lo escrito más lo dictado.
    setPantalla((p) => ({ plano, cambiados: [...new Set([...p.cambiados, ...cambiados])], vuelta: p.vuelta + 1 }));
    avisar({ titulo: t("dictado", { n: cambiados.length }) });
  };

  const confirmar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = loEscrito();

    setError(null);
    trabajar(async () => {
      const r = await confirmarBorrador(borrador.id, version, datos, { revisado: datos.get("revisado") === "1", otraPersona: datos.get("otra_persona") === "1" }).catch(
        (): ResultadoConfirmar => ({ estado: "error" }),
      );

      if (r.estado === "repetido") setCoincidencias(r.coincidencias);
      if (r.estado !== "ok") return setError(r.estado);
      avisar({ titulo: t("creado"), accion: { etiqueta: t("ver"), href: `/estudiantes/expedientes/${r.estudianteId}` } });
      router.push(siguiente ? `${LISTA}/${siguiente}` : LISTA);
    });
  };

  /** El papel es de alguien que ya está: se guarda lo escrito y se abre su ficha con lo que le falta relleno. */
  const completar = (estudianteId: string) =>
    trabajar(async () => {
      if (await guardar()) router.push(`/estudiantes/expedientes/${estudianteId}?editar=1&borrador=${borrador.id}`);
    });

  const releer = async () => {
    setReleyendo(true);
    // Antes de releer se guarda lo escrito: la lectura solo llena lo que siga vacío.
    if (await guardar()) {
      const bien = await fetch(`/api/expedientes/papel/${borrador.id}/leer?releer=1`, { method: "POST" }).then((r) => r.ok).catch(() => false);

      if (!bien) setError("error");
      // En transición: el formulario sigue bloqueado hasta que llega lo leído, y nada escrito entretanto se pierde.
      else trabajar(() => router.refresh());
    }
    setReleyendo(false);
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="lg:sticky lg:top-20">
        <VisorOriginales paginas={originales} />
      </div>

      <form ref={formulario} onSubmit={confirmar} inert={releyendo || trabajando} aria-busy={releyendo || trabajando} className="space-y-4">
        {mismaCedula && (
          <div role="alert" className="space-y-3 rounded-card border border-marca-300 bg-marca-50 p-4 text-marca-700">
            <p className="text-body flex items-start gap-2">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("mismaCedula", { nombre: mismaCedula.nombre })}
            </p>
            <Button
              type="button"
              size="sm"
              disabled={trabajando}
              onClick={() => completar(mismaCedula.id)}
            >
              {t("completarSuyo")}
            </Button>
          </div>
        )}
        {otroBorrador && (
          <p role="alert" className="text-body flex items-start gap-2 rounded-card bg-marca-50 p-4 text-marca-700">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              {t("otroBorrador")}{" "}
              <Link href={`${LISTA}/${otroBorrador}`} className="font-semibold underline">{t("verOtro")}</Link>
            </span>
          </p>
        )}

        <section aria-label={t("mirar")} className="space-y-3 rounded-card border border-linea bg-card p-4">
          {borrador.motivo && (
            <p className="text-body flex items-start gap-2 text-tinta">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t(`motivo.${borrador.motivo}`)}
            </p>
          )}
          <CamposSenalados titulo={t("dudosos", { n: borrador.dudosos.length })} campos={borrador.dudosos} textos={textos} alPulsar={irA} />
          <CamposSenalados titulo={t("faltan", { n: faltan.length })} campos={faltan} textos={textos} alPulsar={irA} />
          {!borrador.motivo && borrador.dudosos.length === 0 && faltan.length === 0 && <p className="text-body text-tinta-2">{t("nadaSenalado")}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <EntrevistaElly idioma={idioma} dictado cerrar={dictarExpediente} alLeer={alDictar} />
            {borrador.motivo && (
              <Button type="button" variant="outline" size="sm" cargando={releyendo} disabled={trabajando} onClick={() => void releer()}>
                <FileScan aria-hidden />
                {t("releer")}
              </Button>
            )}
          </div>
        </section>

        <FormularioGuiado pasos={false}>
          <CamposExpediente key={pantalla.vuelta} textos={textos} valores={valoresDePlano(pantalla.plano) as ValoresExpediente} catalogo={catalogo} />
        </FormularioGuiado>

        <section className="space-y-3 rounded-card border border-linea bg-card p-4">
          {parecidos.length > 0 && !mismaCedula && (
            <div className="space-y-2">
              <p className="text-label font-semibold text-tinta">{t("parecidos")}</p>
              <ul className="text-body space-y-1 text-tinta-2">
                {parecidos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                    <Link href={`/estudiantes/expedientes/${p.id}`} target="_blank" className="font-semibold text-marca-700 underline">{p.nombre}</Link>
                    {" · "}
                    {p.cedula ?? t("sinCedula")}
                    {p.matricula && ` · ${p.matricula}`}
                    </span>
                    {/* Una ficha del portal sin cédula, o con ella mal escrita, no coincide por cédula y puede ser la misma persona. */}
                    <Button type="button" variant="outline" size="sm" onClick={() => completar(p.id)}>
                      {t("esElla")}
                    </Button>
                  </li>
                ))}
              </ul>
              <Casilla nombre="otra_persona" texto={t("otraPersona")} />
            </div>
          )}
          {borrador.dudosos.length > 0 && <Casilla nombre="revisado" texto={t("revisado")} />}
          {error && (
            <p role="alert" className="text-label flex items-start gap-2 rounded-control bg-tinta px-3 py-2 text-background">
              <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t(`errores.${error}`)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={trabajando || releyendo}
              onClick={() =>
                trabajar(async () => {
                  if (!(await guardar())) return;
                  avisar({ titulo: t("guardado") });
                  router.push(LISTA);
                })
              }
            >
              <Save aria-hidden />
              {t("guardarLuego")}
            </Button>
            <Button type="submit" cargando={trabajando} disabled={releyendo}>
              <UserPlus aria-hidden />
              {t("crear")}
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}

function CamposSenalados({ titulo, campos, textos, alPulsar }: { titulo: string; campos: readonly string[]; textos: TextosFormulario; alPulsar: (campo: string) => void }) {
  if (campos.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-label font-semibold text-tinta">{titulo}</p>
      <ul className="flex flex-wrap gap-1.5">
        {campos.map((c) => (
          <li key={c}>
            <button type="button" onClick={() => alPulsar(c)} className="text-label min-h-8 rounded-full border border-linea bg-card px-3 text-tinta transition-colors hover:bg-muted pointer-coarse:min-h-11">
              {etiquetaDe(c, textos)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Casilla({ nombre, texto }: { nombre: string; texto: string }) {
  return (
    <label className="text-body flex items-start gap-2 text-tinta">
      <input type="checkbox" name={nombre} value="1" required className="mt-0.5 size-4 shrink-0 accent-marca-500" />
      {texto}
    </label>
  );
}
