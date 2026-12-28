"use client";

import type { CatalogoDelFormulario } from "@/components/expedientes/campos-catalogo";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  PencilLine,
  Save,
  X,
} from "@/components/ui/icon";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Button } from "@/components/ui/button";
import {
  AccionesFormulario,
  FormularioGuiado,
} from "@/components/ui/formulario-guiado";
import { cn } from "@/lib/utils";
import { actualizarExpediente, type EstadoExpediente } from "@/server/expedientes/acciones";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";
import { clavePapelPendiente, completarVacios, type ExpedienteLeido } from "@/lib/expediente-papel";
import { CamposExpediente, type TextosFormulario } from "./formulario-expediente";
import { CamposOrigen, type OpcionesDeOrigen } from "./campos-origen";
import { LectorPapel } from "./lector-papel";

/**
 * Edición del expediente: la ficha completa, precargada y con guardado real.
 *
 * Abre siempre en modo VISTA —previsualización sin tocar nada—, aunque quien
 * mira pueda escribir en él. Entrar a editar es un paso aparte, con su
 * propio botón: así abrir un expediente para consultarlo no arriesga escribir
 * encima de un campo por accidente. `key={modo}` en `CamposExpediente` fuerza
 * un remonte al cambiar de modo, que es también cómo "Cancelar" descarta lo
 * que se haya tecleado: los campos vuelven a nacer con el valor original de
 * `expediente`, no con lo que había en pantalla. El remonte es solo de los
 * campos: el `FormularioGuiado` de fuera conserva el paso en el que se estaba,
 * así que pasar de ver a editar no devuelve a la primera sección.
 *
 * `puedeEditar` llega ya resuelto por la página: es `false` cuando quien mira
 * el expediente no tiene `expedientes.escribir`.
 * En ese caso no hay botón de "Editar" que mostrar: la vista es lo único que
 * hay.
 */

type TextosEdicion = TextosFormulario & {
  guardando: string;
  savedEdit: string;
  notOwner: string;
  readOnlyNote: string;
  photoInvalid: string;
  origenInvalido: string;
  motivoSituacion: string;
  cedulaRepetida: string;
  cambio: string;
  grupoInvalido: string;
  correoDeAcceso: string;
  photoTooLarge: string;
  error: string;
  verExpediente: string;
  editarExpediente: string;
};

export function FormularioEdicionExpediente({
  expediente,
  fotoActual,
  puedeEditar,
  editarInicial = false,
  textos,
  catalogo,
  origen,
  papel,
}: {
  expediente: ExpedienteCompleto;
  /** URL pública de la foto actual, o `null` para dibujar la inicial. */
  fotoActual: string | null;
  puedeEditar: boolean;
  /** Abre ya en modo edición, para cuando se llega con `?editar=1` desde la vista rápida. */
  editarInicial?: boolean;
  textos: TextosEdicion;
  /** Opciones del catálogo para los desplegables; sin él, el texto antiguo en solo lectura. */
  catalogo?: CatalogoDelFormulario;
  /** Liceos y profesores de la lista. */
  origen?: OpcionesDeOrigen;
  /** Un expediente en papel de la cola (0244) que completa esta ficha: al guardar, sus páginas quedan aquí. */
  papel?: { borradorId: string; leido: ExpedienteLeido };
}) {
  // Tras guardar, la foto ya subida se borra del bucket temporal: el campo se vuelve a montar vacío para que
  // un segundo guardado no mande una referencia que ya no existe.
  const [vueltaFoto, setVueltaFoto] = useState(0);
  const [estado, enviarAccion, enviandoAccion] = useActionState<EstadoExpediente, FormData>(
    async (previo, datos) => {
      const r = await actualizarExpediente(previo, datos);

      if (r.estado === "ok") setVueltaFoto((v) => v + 1);
      return r;
    },
    { estado: "inicial" },
  );
  const [, iniciar] = useTransition();
  const enviando = enviandoAccion;

  /**
   * El envío NO usa `<form action>`: React 19 reinicia el formulario al terminar
   * una acción y deja en blanco los campos controlados que no vuelve a
   * sincronizar —el pénsum y la carrera aparecían vacíos recién guardados—. Con
   * `onSubmit` y una transición el formulario conserva lo que escribió quien
   * edita, y si el guardado falla no pierde nada. La validación nativa
   * (`required`) corre antes del `onSubmit`.
   */
  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const datos = new FormData(ev.currentTarget, (ev.nativeEvent as SubmitEvent).submitter);

    iniciar(() => enviarAccion(datos));
  };

  const [editando, setEditando] = useState(editarInicial);
  // La foto sube directo a Storage (`CampoArchivo`): mientras sube no se guarda, o se guardaría sin ella.
  const [subiendo, setSubiendo] = useState(false);

  const inicial = expediente.nombre.trim().charAt(0).toUpperCase() || "?";
  const soloLectura = !editando;

  // Expediente en papel: lo leído rellena SOLO lo vacío y los campos se remontan con ello.
  const tp = useTranslations("listas.expedientes.papel");
  const formulario = useRef<HTMLFormElement>(null);
  const [delPapel, setDelPapel] = useState<{ valores: ExpedienteCompleto; rellenados: string[]; version: number } | null>(null);
  const [avisoPapel, setAvisoPapel] = useState<{ texto: string; error: boolean } | null>(null);

  const aplicarPapel = (leido: ExpedienteLeido) => {
    const { valores, rellenados } = completarVacios(delPapel?.valores ?? expediente, leido);

    setDelPapel((d) => ({ valores, rellenados: [...(d?.rellenados ?? []), ...rellenados], version: (d?.version ?? 0) + 1 }));
    setAvisoPapel({
      texto: rellenados.length > 0 ? tp("rellenados", { n: rellenados.length, confianza: leido.confianza }) : tp("nadaNuevo"),
      error: false,
    });
  };

  // Llegó del alta con la lectura ya hecha: se aplica una vez y se olvida. Fuera del render y
  // tras montar: sessionStorage no existe en el servidor y leerlo antes desajustaría la hidratación.
  useEffect(() => {
    if (!editando) return;

    const temporizador = window.setTimeout(() => {
      if (papel) return aplicarPapel(papel.leido);
      const clave = clavePapelPendiente(expediente.id);
      const guardado = window.sessionStorage.getItem(clave);

      if (!guardado) return;
      window.sessionStorage.removeItem(clave);
      try {
        aplicarPapel(JSON.parse(guardado) as ExpedienteLeido);
      } catch {
        /* lectura dañada: se ignora, el expediente queda como estaba */
      }
    }, 0);

    return () => window.clearTimeout(temporizador);
    // Solo al montar: la lectura pendiente se consume una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Se marcan los campos que vinieron del papel, para revisarlos antes de guardar.
  useEffect(() => {
    const raiz = formulario.current;

    if (!raiz || !delPapel) return;
    for (const nombre of delPapel.rellenados) {
      raiz.querySelectorAll<HTMLElement>(`[name="${CSS.escape(nombre)}"]`).forEach((el) => el.setAttribute(papel?.leido.dudosos?.includes(nombre) ? "data-dudoso" : "data-del-papel", ""));
    }
  }, [delPapel, papel]);

  const salirDeEdicion = () => {
    setEditando(false);
    setDelPapel(null);
    setAvisoPapel(null);
  };

  return (
    <form ref={formulario} onSubmit={enviar} className="space-y-4">
      <input type="hidden" name="id" value={expediente.id} />
      <input type="hidden" name="version" value={expediente.version} />
      {papel && <input type="hidden" name="borrador_id" value={papel.borradorId} />}

      {!puedeEditar && (
        <div className="flex items-center gap-2 rounded-control border border-linea bg-surface-2 p-3 text-xs font-medium text-tinta">
          <Eye className="size-4 shrink-0" />
          {textos.notOwner}
        </div>
      )}

      {/* Foto: mismo bucket `avatares` que el perfil propio (formulario-perfil.tsx). La vista previa
          de la foto nueva la pinta `CampoArchivo`; el recuadro enseña la que hay guardada. */}
      <div className="flex flex-wrap items-center gap-5 rounded-card border border-linea/80 bg-muted/80 p-4 transition-colors dark:border-linea dark:bg-surface-2">
        <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-card bg-marca-50 text-2xl font-semibold text-marca-700 shadow-card ring-4 ring-marca-500/20">
          {fotoActual ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fotoActual} alt="" className="size-full object-cover" />
          ) : (
            <span>{inicial}</span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{textos.campos.photo}</span>

            {puedeEditar && (
              <Button
                type="button"
                variant={editando ? "outline" : "default"}
                size="sm"
                onClick={() => (editando ? salirDeEdicion() : setEditando(true))}
                className="gap-1.5 px-2.5"
              >
                {editando ? (
                  <>
                    <X className="size-4" />
                    {textos.cancelar}
                  </>
                ) : (
                  <>
                    <PencilLine className="size-4" />
                    {textos.editarExpediente}
                  </>
                )}
              </Button>
            )}
          </div>

          {editando ? (
            <CampoArchivo
              key={vueltaFoto}
              name="foto"
              tipo="imagen"
              maxMb={2}
              onSubiendoCambio={setSubiendo}
            />
          ) : (
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <Eye className="size-4 shrink-0" />
              {textos.verExpediente}
            </p>
          )}
        </div>
      </div>

      {/* La elección Normal/Guiado y el "paso N de 6" van ARRIBA de los
          campos, puestos por `FormularioGuiado`: quien abre la ficha para
          mirar un dato concreto ve de entrada cuántas secciones hay. */}
      {editando && (
        <div className="space-y-2 rounded-card border border-linea p-3">
          <LectorPapel
            estudianteId={expediente.id}
            alLeer={(r) => aplicarPapel(r.leido)}
            alFallar={(texto) => setAvisoPapel({ texto, error: true })}
          />
          {avisoPapel && (
            <p role={avisoPapel.error ? "alert" : "status"} className="text-label flex items-center gap-2 text-tinta">
              {avisoPapel.error ? <AlertCircle className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 shrink-0 text-marca-700" />}
              {avisoPapel.texto}
            </p>
          )}
        </div>
      )}

      <FormularioGuiado pasos={editando}>
      <CamposExpediente
        key={`${editando ? "editando" : "viendo"}-${delPapel?.version ?? 0}`}
        textos={textos}
        valores={delPapel?.valores ?? expediente}
        soloLectura={soloLectura}
        catalogo={catalogo}
        origen={
          origen && (
            <CamposOrigen
              valores={delPapel?.valores ?? expediente}
              opciones={origen}
              soloLectura={soloLectura}
              etiquetas={{ liceo: textos.campos.school, profesor: textos.campos.facilitator }}
            />
          )
        }
      />

      {estado.estado !== "inicial" && (
        <div
          role="alert"
          className={cn(
            "animate-in fade-in slide-in-from-top-1 flex items-center gap-2.5 rounded-control p-3.5 text-xs font-medium duration-200",
            estado.estado === "ok"
              ? "border border-marca-500/30 bg-marca-500/15 text-marca-700"
              : "border border-linea-fuerte bg-tinta text-background",
          )}
        >
          {estado.estado === "ok" ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span>
            {estado.estado === "ok"
              ? `${textos.savedEdit}${estado.correoDeAcceso ? ` ${textos.correoDeAcceso}` : ""}`
              : estado.estado === "invalido"
                ? textos.faltaNombre
                : estado.estado === "faltan_datos_universidad" && catalogo
                ? catalogo.textos.incompleteActive
                : estado.estado === "motivo_requerido"
                ? textos.motivoSituacion
                : estado.estado === "cedula_repetida"
                ? textos.cedulaRepetida
                : estado.estado === "cambio"
                ? textos.cambio
                : estado.estado === "grupo_invalido"
                ? textos.grupoInvalido
                : estado.estado === "catalogo_invalido" && catalogo
                ? catalogo.textos.invalid
                : estado.estado === "origen_invalido"
                ? textos.origenInvalido
                : estado.estado === "foto_invalida"
                ? textos.photoInvalid
                : estado.estado === "foto_grande"
                  ? textos.photoTooLarge
                  : estado.estado === "no_encontrado" || estado.estado === "no_permitido"
                    ? textos.notOwner
                    : textos.error}
          </span>
        </div>
      )}

      {/* Guardar y Cancelar solo aparecen si se está editando: en modo vista no
          hay nada que guardar ni que cancelar, y una barra vacía solo añadía un
          borde al final de la página. En guiado, Anterior/Siguiente sí están
          también en la vista, para poder recorrer la ficha sección a sección. */}
      <AccionesFormulario>
      {editando && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={salirDeEdicion}
          >
            <X className="size-4" />
            {textos.cancelar}
          </Button>

          <Button
            type="submit"
            size="sm"
            cargando={enviando}
            disabled={subiendo}
          >
            {enviando ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {enviando ? textos.guardando : textos.guardar}
          </Button>
        </div>
      )}
      </AccionesFormulario>
      </FormularioGuiado>
    </form>
  );
}
