"use client";

import { Plus, Save } from "@/components/ui/icon";
import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoFormulario } from "@/components/app/campo-formulario";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Link, useRouter } from "@/i18n/navigation";
import { ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { clavePapelPendiente, type ExpedienteLeido } from "@/lib/expediente-papel";
import { crearExpediente } from "@/server/expedientes/acciones";
import { LectorPapel } from "./lector-papel";

const ESTADO_INICIAL = "postulado";

/**
 * Alta de expediente en 30 segundos (docs/ux-rules.md §6–7): panel lateral con SOLO lo
 * mínimo —nombre, cédula, correo, teléfono, universidad y estado inicial— y nada de modos
 * «rápido/completo» ni «guiado». Lo demás (familia, vivienda, salud, situación) se completa
 * en la ficha, que es donde ya existe el expediente y su id.
 *
 * «Llenar desde papel» lee el expediente físico (PDF o fotos) con la IA: aquí rellena lo
 * mínimo y, al crear, abre la ficha con el resto precargado para revisarlo. Si el estudiante
 * ya está en el portal no se crea otro: se ofrece completar el suyo. Al guardar NO se cambia de página: aviso «Expediente
 * creado» con «Ver» y la fila nueva resaltada en la lista.
 */
export function NuevoExpediente({
  universidades,
  abrirInicial = false,
}: {
  universidades: readonly { id: string; siglas: string }[];
  /** `?accion=nuevo` (Inicio, ⌘K): llega con el panel abierto, sin un clic más. */
  abrirInicial?: boolean;
}) {
  const t = useTranslations("listas.expedientes");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const tp = useTranslations("listas.expedientes.papel");
  /** La lectura completa del papel: lo que no cabe en este panel se aplica en la ficha al crear. */
  const papel = useRef<ExpedienteLeido | null>(null);
  const [duplicado, setDuplicado] = useState<{ id: string; nombre: string } | null>(null);
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [abierto, setAbierto] = useState(abrirInicial);
  const [nombre, setNombre] = useState("");
  const [cedula, setCedula] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();

  const reiniciar = () => {
    setNombre("");
    setCedula("");
    setEmail("");
    setTelefono("");
    setDuplicado(null);
    papel.current = null;
    setError(null);
    setAviso(null);
  };

  function alLeerPapel({ leido, duplicado: ya }: { leido: ExpedienteLeido; duplicado: { id: string; nombre: string } | null }) {
    setError(null);
    if (ya) {
      // Ya está en el portal: no se crea otro; la lectura espera en su ficha para completarla.
      window.sessionStorage.setItem(clavePapelPendiente(ya.id), JSON.stringify(leido));
      setDuplicado(ya);
      setAviso(null);

      return;
    }

    const v = leido.valores;

    if (typeof v.nombre === "string") setNombre(v.nombre);
    if (typeof v.cedula === "string") setCedula(v.cedula);
    if (typeof v.email === "string") setEmail(v.email);
    if (typeof v.telefono === "string") setTelefono(v.telefono);
    papel.current = leido;
    setDuplicado(null);
    setAviso(tp("leidoAlta", { n: leido.leidos, confianza: leido.confianza }));
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const datos = new FormData(e.currentTarget);

    datos.set("sin_redirigir", "1");
    setError(null);
    guardar(async () => {
      const r = await crearExpediente({ estado: "inicial" }, datos);

      if (r.estado !== "ok" || !r.id) {
        setError(t(`errores.${r.estado}` as never));

        return;
      }
      const leido = papel.current;

      setAbierto(false);
      reiniciar();
      if (leido) {
        // El resto de la ficha leída (familia, vivienda, salud…) se revisa en la ficha nueva.
        window.sessionStorage.setItem(clavePapelPendiente(r.id), JSON.stringify(leido));
        router.push(`/estudiantes/expedientes/${r.id}?editar=1`);

        return;
      }
      avisar({ titulo: t("creado"), accion: { etiqueta: t("ver"), href: `/estudiantes/expedientes/${r.id}` } });
      // Navegación suave a la lista sin filtros, con la fila nueva resaltada: no se recarga la página.
      router.replace(`/estudiantes/expedientes?nuevo=${r.id}`);
    });
  }

  return (
    <>
      <Button onClick={() => setAbierto(true)}>
        <Plus className="size-4" />
        {t("nuevo")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={(v) => {
          setAbierto(v);
          if (!v) reiniciar();
        }}
        title={t("titulo")}
        submitLabel={t("guardar")}
        submitIcon={<Save className="size-4" />}
        pending={guardando}
        onSubmit={enviar}
      >
        <div className="space-y-2">
          <LectorPapel alLeer={alLeerPapel} alFallar={(m) => { setAviso(null); setError(m); }} />
          {aviso && <p className="text-meta" role="status">{aviso}</p>}
          {duplicado && (
            <p role="alert" className="text-label rounded-control border border-linea bg-marca-50 px-3 py-2 text-marca-700">
              {tp("duplicado", { nombre: duplicado.nombre })}{" "}
              <Link className="font-semibold underline" href={`/estudiantes/expedientes/${duplicado.id}?editar=1`}>
                {tp("completarDuplicado")}
              </Link>
            </p>
          )}
        </div>

        <CampoFormulario etiqueta={t("nombre")} name="nombre" placeholder={t("ejNombre")} requerido value={nombre} onChange={setNombre} validar={(v) => (v ? null : t("validacion.nombre"))} />
        <CampoFormulario
          etiqueta={t("cedula")}
          name="cedula"
          placeholder="000-0000000-0"
          inputMode="numeric"
          mono
          value={cedula}
          onChange={setCedula}
          validar={(v) => (!v || v.replace(/\D/g, "").length === 11 ? null : t("validacion.cedula"))}
        />
        <CampoFormulario etiqueta={t("correo")} name="email" type="email" inputMode="email" placeholder="nombre@correo.com" value={email} onChange={setEmail} validar={(v) => (!v || /^\S+@\S+\.\S+$/.test(v) ? null : t("validacion.correo"))} />
        <CampoFormulario etiqueta={t("telefono")} name="telefono" type="tel" inputMode="tel" placeholder="809-555-0000" value={telefono} onChange={setTelefono} />

        <div className="space-y-1.5">
          <label htmlFor="nuevo-universidad" className="text-label text-tinta">{t("universidad")}</label>
          <select id="nuevo-universidad" name="universidad_id" defaultValue="" className={CLASE_SELECT}>
            <option value="">{t("sinUniversidad")}</option>
            {universidades.map((u) => (
              <option key={u.id} value={u.id}>{u.siglas}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="nuevo-estado" className="text-label text-tinta">{t("estadoInicial")}</label>
          <select id="nuevo-estado" name="estado" defaultValue={ESTADO_INICIAL} className={CLASE_SELECT}>
            {ESTADOS_ESTUDIANTE.map((e) => (
              <option key={e} value={e}>{te(e)}</option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="text-label rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2 text-status-danger-fg">
            {error}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
