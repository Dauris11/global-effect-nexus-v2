"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { PreguntaPatrocinio } from "@/components/expedientes/pregunta-patrocinio";
import { CamposSancion } from "@/components/sanciones/campos-sancion";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ICONOS_DE_ACCION } from "@/lib/acciones/iconos-de-accion";
import type { AccionEntidad } from "@/lib/acciones/registro";
import { ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { marcarServicio } from "@/server/bienestar/acciones";
import { cambiarSituacionExpediente } from "@/server/expedientes/acciones";
import { operarActivo } from "@/server/inventario/acciones";
import { crearTarea } from "@/server/operaciones/acciones";
import { asignarBeca } from "@/server/patrocinadores/acciones";
import { crearSancion } from "@/server/sanciones/acciones";
import { opcionesDeAccion, type OpcionAccion, type VistaRapida } from "@/server/vista-rapida/acciones";

type Resultado = { estado: string };
type Accion = (previo: Resultado, datos: FormData) => Promise<Resultado>;

const SELECT = "campo w-full";

/** Qué server action llama cada acción del registro (todas existían; el panel solo arma el FormData). */
function serverActionDe(id: AccionEntidad["id"]): Accion {
  if (id === "estudiante.requisitos") return marcarServicio as Accion;
  if (id === "estudiante.situacion") return cambiarSituacionExpediente as Accion;
  if (id === "estudiante.patrocinador") return asignarBeca as Accion;
  if (id === "estudiante.sancion") return crearSancion as Accion;
  if (id.endsWith(".tarea")) return crearTarea as Accion;

  return operarActivo as Accion;
}

function Lista({ nombre, opciones, requerido = true }: { nombre: string; opciones: readonly OpcionAccion[]; requerido?: boolean }) {
  const t = useTranslations("entidades.form");

  return (
    <select id={nombre} name={nombre} required={requerido} defaultValue="" className={SELECT}>
      <option value="" disabled>
        {t("elegir")}
      </option>
      {opciones.map((o) => (
        <option key={o.id} value={o.id}>
          {o.nombre}
        </option>
      ))}
    </select>
  );
}

/**
 * El panel lateral de UNA acción del registro sobre la entidad de la vista rápida. Se queda en la misma URL:
 * al terminar avisa (`alTerminar`) para que la vista rápida se recargue con el dato nuevo.
 */
export function FormularioAccion({
  accion,
  vista,
  onOpenChange,
  alTerminar,
}: {
  accion: AccionEntidad;
  vista: VistaRapida;
  onOpenChange: (abierto: boolean) => void;
  alTerminar: () => void;
}) {
  const t = useTranslations("entidades");
  const tEstados = useTranslations("estados");
  const [estado, enviar, enviando] = useActionState(serverActionDe(accion.id), { estado: "inicial" });
  const [opciones, setOpciones] = useState<OpcionAccion[]>([]);
  const [situacion, setSituacion] = useState(String(vista.contexto.estado ?? ""));
  const operacion = accion.id.startsWith("activo.") && !accion.id.endsWith(".tarea") ? accion.id.split(".")[1] : null;
  const necesitaPersonas = accion.id.endsWith(".tarea") || operacion === "prestar" || operacion === "custodio";
  const necesitaPatrocinadores = accion.id === "estudiante.patrocinador";
  const Icono = ICONOS_DE_ACCION[accion.icono];

  useEffect(() => {
    if (!necesitaPersonas && !necesitaPatrocinadores) return;
    let vivo = true;

    void opcionesDeAccion(necesitaPatrocinadores ? "patrocinadores" : "personas").then((o) => vivo && setOpciones(o));

    return () => {
      vivo = false;
    };
  }, [necesitaPersonas, necesitaPatrocinadores]);

  useEffect(() => {
    if (estado.estado === "ok") alTerminar();
  }, [estado, alTerminar]);

  const mes = String(vista.contexto.mes ?? "");

  return (
    <SidePanelForm
      open
      onOpenChange={onOpenChange}
      title={t(`accion.${accion.id}` as never)}
      description={t("form.sobre", { name: vista.nombre })}
      submitLabel={t("form.guardar")}
      submitIcon={<Icono aria-hidden />}
      pending={enviando}
      action={enviar}
    >
      {accion.id === "estudiante.requisitos" && (
        <>
          <input type="hidden" name="estudiante" value={vista.id} />
          <input type="hidden" name="mes" value={mes} />
          <p className="text-meta">{t("form.mes", { mes })}</p>
          {/* Cómo estaban al abrir: `marcarServicio` escribe solo la casilla que cambió y no pisa la otra. */}
          <input type="hidden" name="servicio_antes" value={vista.contexto.servicio === true ? "1" : "0"} />
          <input type="hidden" name="reunion_antes" value={vista.contexto.reunion === true ? "1" : "0"} />
          <label className="flex min-h-11 items-center gap-2.5 text-sm text-tinta">
            <input type="checkbox" name="servicio" value="1" defaultChecked={vista.contexto.servicio === true} className="size-4 accent-marca-500" />
            {t("form.servicio")}
          </label>
          <label className="flex min-h-11 items-center gap-2.5 text-sm text-tinta">
            <input type="checkbox" name="reunion" value="1" defaultChecked={vista.contexto.reunion === true} className="size-4 accent-marca-500" />
            {t("form.reunion")}
          </label>
        </>
      )}

      {accion.id === "estudiante.situacion" && (
        <>
          <input type="hidden" name="estudiante" value={vista.id} />
          <div className="space-y-1.5">
            <Label htmlFor="nuevo_estado">{t("form.situacion")}</Label>
            <select id="nuevo_estado" name="nuevo_estado" required value={situacion} onChange={(e) => setSituacion(e.target.value)} className={SELECT}>
              {ESTADOS_ESTUDIANTE.map((e) => (
                <option key={e} value={e}>
                  {tEstados(e)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="motivo">{t("form.motivo")}</Label>
            <Textarea id="motivo" name="motivo" maxLength={500} rows={3} />
            <p className="text-meta">{t("form.motivoAyuda")}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fecha">{t("form.fecha")}</Label>
            <Input id="fecha" name="fecha" type="date" />
          </div>
          <PreguntaPatrocinio estudianteId={vista.id} nuevo={situacion} />
        </>
      )}

      {accion.id === "estudiante.patrocinador" && (
        <>
          <input type="hidden" name="estudiante" value={vista.id} />
          <div className="space-y-1.5">
            <Label htmlFor="patrocinador">{t("form.patrocinador")}</Label>
            <Lista nombre="patrocinador" opciones={opciones} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="monto">{t("form.monto")}</Label>
            <Input id="monto" name="monto" inputMode="decimal" required />
          </div>
        </>
      )}

      {accion.id === "estudiante.sancion" && (
        <>
          <input type="hidden" name="estudiante" value={vista.id} />
          <CamposSancion conCuenta={vista.contexto.conCuenta === true} />
        </>
      )}

      {accion.id.endsWith(".tarea") && (
        <>
          <input type="hidden" name="entidad_tipo" value={vista.tipo} />
          <input type="hidden" name="entidad_id" value={vista.id} />
          <div className="space-y-1.5">
            <Label htmlFor="titulo">{t("form.titulo")}</Label>
            <Input id="titulo" name="titulo" required maxLength={160} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asignado">{t("form.asignado")}</Label>
            <Lista nombre="asignado" opciones={opciones} requerido={false} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="limite">{t("form.limite")}</Label>
            <Input id="limite" name="limite" type="date" />
          </div>
        </>
      )}

      {operacion && (
        <>
          <input type="hidden" name="id" value={vista.id} />
          <input type="hidden" name="operacion" value={operacion} />
          {(operacion === "prestar" || operacion === "custodio") && (
            <div className="space-y-1.5">
              <Label htmlFor="responsable">{t("form.persona")}</Label>
              <Lista nombre="responsable" opciones={opciones} />
            </div>
          )}
          {(operacion === "prestar" || operacion === "mantenimiento") && (
            <div className="space-y-1.5">
              <Label htmlFor="devolucion">{t("form.devolucion")}</Label>
              <Input id="devolucion" name="devolucion" type="date" min={claveDia()} />
              <p className="text-meta">{t("form.devolucionAyuda")}</p>
            </div>
          )}
          {operacion === "baja" && <p className="text-sm text-tinta">{t("form.confirmarBaja", { name: vista.nombre })}</p>}
          <div className="space-y-1.5">
            <Label htmlFor="nota">{t("form.nota")}</Label>
            <Textarea id="nota" name="nota" maxLength={400} rows={2} />
          </div>
        </>
      )}

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className="rounded-control bg-tinta px-3 py-2 text-sm text-background">
          {t.has(`resultado.${estado.estado}`) ? t(`resultado.${estado.estado}` as never) : t("resultado.error")}
        </p>
      )}
    </SidePanelForm>
  );
}
