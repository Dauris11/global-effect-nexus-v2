"use client";

import { AvisoSalida } from "@/components/expedientes/aviso-salida";
import { CamposCatalogo, type CatalogoDelFormulario } from "@/components/expedientes/campos-catalogo";
import { useEffect, useRef, useState } from "react";
import { MapPin } from "@/components/ui/icon";

import { useTranslations } from "next-intl";

import { MapaLaVega } from "@/components/mapa/mapa-la-vega";

import { PasoFormulario } from "@/components/ui/formulario-guiado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ASISTIO_REUNION,
  BANO,
  CASA_PROPIA,
  ESTADOS_ESTUDIANTE,
  FAMILIA_FIJA,
  GENEROS, pideMotivo } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";

/**
 * Formulario de expediente: seis secciones y unos setenta campos.
 *
 * Las seis secciones son las seis tablas del expediente —`estudiante` y los cinco
 * perfiles de las migraciones 0005 y 0008—, no las seis del prototipo. Es la
 * división que ya usaban las claves de `messages` (`records.tab.*`) y la que
 * hace que guardar sea una escritura por pestaña en vez de un `UPDATE` de setenta
 * columnas.
 *
 * `CamposExpediente` es el cuerpo —las seis secciones— de la página de edición
 * (`formulario-edicion-expediente.tsx`). El alta NO lo usa: es el panel lateral de
 * `nuevo-expediente.tsx`, con solo lo mínimo (docs/ux-rules.md §6, menos de 12
 * campos), y el resto se completa aquí, en la ficha ya creada. El diálogo de alta
 * con las seis secciones (`FormularioExpediente`) se retiró en dic 2026: no lo
 * montaba ninguna pantalla desde que el alta pasó al panel.
 *
 * Cada sección es un `PasoFormulario`, la sección con barra de color que aprobó el
 * sistema visual.
 */

/** Valores con los que precargar el formulario. `undefined` en cada campo = vacío. */
export type ValoresExpediente = Partial<ExpedienteCompleto>;

export type TextosFormulario = {
  nuevo: string;
  titulo: string;
  guardar: string;
  guardando: string;
  error: string;
  faltaNombre: string;
  cancelar: string;
  opcional: string;
  pestanas: Record<string, string>;
  campos: Record<string, string>;
  familia: Record<string, string>;
  parentescos: Record<string, string>;
  estados: Record<string, string>;
  generos: Record<string, string>;
  casa: Record<string, string>;
  bano: Record<string, string>;
  seguimiento: Record<string, string>;
};

/**
 * El cuerpo del formulario: las seis secciones de campos, una por paso.
 *
 * Va DENTRO de un `FormularioGuiado`, que pone quien lo use junto con sus
 * botones: los pasos ocultos siguen montados (`hidden`), así que el `FormData`
 * lleva siempre las seis secciones, sea cual sea el modo y el paso en el que
 * se pulse Guardar.
 *
 * Sin `<form>` ni botones propios: los pone la página de edición, que es quien
 * sabe a qué Server Action enviar.
 *
 * `valores` precarga cada campo con `defaultValue`; sin él, todo nace vacío,
 * que es el caso del alta. `soloLectura` deshabilita cada control, para cuando
 * quien mira el expediente no tiene `expedientes.escribir` y solo puede
 * consultarlo.
 * `campoFoto` es un hueco al principio de la pestaña de identidad: la foto solo
 * la pinta la página de edición, que es la única que la puede subir.
 *
 * El lector de papel NO está aquí: el del alta es `LectorPapel`, en el panel de
 * `nuevo-expediente.tsx`.
 */
export function CamposExpediente({
  textos,
  valores,
  soloLectura = false,
  campoFoto,
  catalogo,
  origen,
  soloBasico = false,
}: {
  textos: TextosFormulario;
  valores?: ValoresExpediente;
  soloLectura?: boolean;
  campoFoto?: React.ReactNode;
  /** Universidades, carreras y pénsums elegibles; sin él, el texto antiguo en solo lectura. */
  catalogo?: CatalogoDelFormulario;
  /** Los desplegables de liceo y profesor (`CamposOrigen`); sin ellos (revisión de un papel), el texto. */
  origen?: React.ReactNode;
  /** Alta rápida: solo identidad y universidad; familia, vivienda, salud y entorno se completan después. */
  soloBasico?: boolean;
}) {
  const familiares = valores?.familiares;

  const [latitud, setLatitud] = useState<number | null>(valores?.latitud ?? null);
  const [longitud, setLongitud] = useState<number | null>(valores?.longitud ?? null);
  const [municipio, setMunicipio] = useState<string>(valores?.municipio ?? "Concepción de La Vega");
  const [situacion, setSituacion] = useState<string>(valores?.estado ?? "activo");
  const tMapa = useTranslations("common.mapa.vivienda");

  return (
    <>
        {/* ── Identidad: tabla `estudiante` ───────────────────── */}
        <PasoFormulario titulo={textos.pestanas.identity}>
          {campoFoto}

          <Rejilla>
            <Campo
              nombre="nombre"
              etiqueta={textos.campos.name}
              requerido
              ancho
              valorPredeterminado={valores?.nombre}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="cedula"
              etiqueta={textos.campos.idCard}
              valorPredeterminado={valores?.cedula}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="email"
              etiqueta={textos.campos.email}
              tipo="email"
              valorPredeterminado={valores?.email}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="telefono"
              etiqueta={textos.campos.phone}
              valorPredeterminado={valores?.telefono}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="fecha_nacimiento"
              etiqueta={textos.campos.birthDate}
              tipo="date"
              maximo={claveDia()}
              valorPredeterminado={valores?.fecha_nacimiento}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="lugar_nacimiento"
              etiqueta={textos.campos.birthPlace}
              valorPredeterminado={valores?.lugar_nacimiento}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="nacionalidad"
              etiqueta={textos.campos.nationality}
              valorPredeterminado={valores?.nacionalidad}
              soloLectura={soloLectura}
            />
            <Selector
              nombre="genero"
              etiqueta={textos.campos.gender}
              opciones={GENEROS.map((v) => ({ valor: v, texto: textos.generos[v] }))}
              vacio={textos.opcional}
              predeterminado={valores?.genero ?? undefined}
              disabled={soloLectura}
            />
            <Campo
              nombre="sexo_documento"
              etiqueta={textos.campos.sexDocument}
              valorPredeterminado={valores?.sexo_documento}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="religion"
              etiqueta={textos.campos.religion}
              valorPredeterminado={valores?.religion}
              soloLectura={soloLectura}
            />
          </Rejilla>
        </PasoFormulario>

        {/* ── Académico: tabla `estudiante` ───────────────────── */}
        <PasoFormulario titulo={textos.pestanas.academic}>
          <Rejilla>
            <Selector
              nombre="estado"
              etiqueta={textos.campos.status}
              predeterminado={valores?.estado ?? "activo"}
              alCambiar={setSituacion}
              opciones={ESTADOS_ESTUDIANTE.map((v) => ({ valor: v, texto: textos.estados[v] }))}
              disabled={soloLectura}
            />
            {valores?.id && !soloLectura && <AvisoSalida estudianteId={valores.id} actual={valores.estado} nuevo={situacion} />}
            {valores?.id && !soloLectura && pideMotivo(valores.estado ?? "", situacion) && (
              <Area nombre="motivo_situacion" etiqueta={textos.campos.statusReason} filas={2} ancho requerida />
            )}
            {/* Con catálogo, universidad, carrera y pénsum son desplegables; sin él
                (vista previa de solo lectura) se enseña el texto antiguo. */}
            {catalogo ? (
              <CamposCatalogo catalogo={catalogo} valores={valores} soloLectura={soloLectura} />
            ) : (
              <>
                <Campo
                  nombre="programa"
                  etiqueta={textos.campos.program}
                  valorPredeterminado={valores?.programa}
                  soloLectura
                />
                <Campo
                  nombre="universidad"
                  etiqueta={textos.campos.university}
                  valorPredeterminado={valores?.universidad}
                  soloLectura
                />
              </>
            )}
            <Campo
              nombre="donde_estudia"
              etiqueta={textos.campos.whereStudies}
              valorPredeterminado={valores?.donde_estudia}
              soloLectura={soloLectura}
            />

            <Campo
              nombre="fecha_ingreso"
              etiqueta={textos.campos.entryDate}
              tipo="date"
              valorPredeterminado={valores?.fecha_ingreso}
              soloLectura={soloLectura}
            />

            <Campo
              nombre="grupo"
              etiqueta={textos.campos.group}
              tipo="number"
              valorPredeterminado={valores?.grupo != null ? String(valores.grupo) : undefined}
              soloLectura={soloLectura}
            />
            {origen ?? (
              <>
                <Campo
                  nombre="centro_educativo"
                  etiqueta={textos.campos.school}
                  valorPredeterminado={valores?.centro_educativo}
                  soloLectura={soloLectura}
                />
                <Campo
                  nombre="facilitador_habitudes"
                  etiqueta={textos.campos.facilitator}
                  valorPredeterminado={valores?.facilitador_habitudes}
                  soloLectura={soloLectura}
                />
              </>
            )}
            <Campo
              nombre="director_centro"
              etiqueta={textos.campos.schoolDirector}
              valorPredeterminado={valores?.director_centro}
              soloLectura={soloLectura}
            />
            <Area
              nombre="breve_historia_habitudes"
              etiqueta={textos.campos.habitudesStory}
              filas={4}
              valorPredeterminado={valores?.breve_historia_habitudes}
              soloLectura={soloLectura}
            />
          </Rejilla>
        </PasoFormulario>

        {/* Las cuatro últimas secciones se llenan después si se hizo el registro rápido. */}
        {!soloBasico && (
        <>
        {/* ── Familia: tabla `familiar` (una fila por bloque) ─── */}
        <PasoFormulario titulo={textos.pestanas.family} className="space-y-3">
          {FAMILIA_FIJA.map((parentesco) => (
            <fieldset
              key={parentesco}
              className="rounded-card border p-3"
              name={`familiar_${parentesco}`}
            >
              <legend className="px-1 text-xs font-semibold">
                {textos.parentescos[parentesco]}
              </legend>

              <div className="grid gap-3 sm:grid-cols-4">
                <Campo
                  nombre={`${parentesco}_nombre`}
                  etiqueta={textos.familia.name}
                  ancho
                  valorPredeterminado={familiares?.[parentesco]?.nombre}
                  soloLectura={soloLectura}
                />
                <Campo
                  nombre={`${parentesco}_edad`}
                  etiqueta={textos.familia.age}
                  tipo="number"
                  valorPredeterminado={familiares?.[parentesco]?.edad ?? undefined}
                  soloLectura={soloLectura}
                />
                <Campo
                  nombre={`${parentesco}_telefono`}
                  etiqueta={textos.familia.phone}
                  valorPredeterminado={familiares?.[parentesco]?.telefono}
                  soloLectura={soloLectura}
                />
                <Campo
                  nombre={`${parentesco}_profesion`}
                  etiqueta={textos.familia.occupation}
                  ancho
                  valorPredeterminado={familiares?.[parentesco]?.profesion}
                  soloLectura={soloLectura}
                />
              </div>
            </fieldset>
          ))}

          <Rejilla>
            <Campo
              nombre="con_quien_vive"
              etiqueta={textos.campos.livesWith}
              valorPredeterminado={valores?.con_quien_vive}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="por_que_vive_con_esa_persona"
              etiqueta={textos.campos.whyLivesWith}
              valorPredeterminado={valores?.por_que_vive_con_esa_persona}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="hermanos_cantidad"
              etiqueta={textos.campos.siblings}
              tipo="number"
              valorPredeterminado={valores?.hermanos_cantidad ?? undefined}
              soloLectura={soloLectura}
            />
          </Rejilla>
        </PasoFormulario>

        {/* ── Vivienda: tabla `perfil_vivienda` ───────────────── */}
        <PasoFormulario titulo={textos.pestanas.housing}>
          <Rejilla>
            <Selector
              nombre="casa_propia"
              etiqueta={textos.campos.ownHouse}
              opciones={CASA_PROPIA.map((v) => ({ valor: v, texto: textos.casa[v] }))}
              vacio={textos.opcional}
              predeterminado={valores?.casa_propia ?? undefined}
              disabled={soloLectura}
            />
            <Selector
              nombre="bano_dentro"
              etiqueta={textos.campos.bathroom}
              opciones={BANO.map((v) => ({ valor: v, texto: textos.bano[v] }))}
              vacio={textos.opcional}
              predeterminado={valores?.bano_dentro ?? undefined}
              disabled={soloLectura}
            />
            <Campo
              nombre="habitaciones"
              etiqueta={textos.campos.rooms}
              tipo="number"
              valorPredeterminado={valores?.habitaciones ?? undefined}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="camas"
              etiqueta={textos.campos.beds}
              tipo="number"
              valorPredeterminado={valores?.camas ?? undefined}
              soloLectura={soloLectura}
            />
            <Area
              nombre="tipo_casa"
              etiqueta={textos.campos.houseType}
              filas={2}
              valorPredeterminado={valores?.tipo_casa}
              soloLectura={soloLectura}
            />
            <Area
              nombre="quienes_duermen_cama"
              etiqueta={textos.campos.whoSleeps}
              filas={2}
              valorPredeterminado={valores?.quienes_duermen_cama}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="direccion"
              etiqueta={textos.campos.address}
              ancho
              valorPredeterminado={valores?.direccion}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="comunidad"
              etiqueta={textos.campos.community}
              valorPredeterminado={valores?.comunidad}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="ciudad_residencia"
              etiqueta={textos.campos.city}
              valorPredeterminado={valores?.ciudad_residencia}
              soloLectura={soloLectura}
            />

            <input type="hidden" name="latitud" value={latitud != null ? String(latitud) : ""} />
            <input type="hidden" name="longitud" value={longitud != null ? String(longitud) : ""} />
            <input type="hidden" name="municipio" value={municipio} />

            <div className="col-span-1 md:col-span-2 space-y-2 pt-3 border-t border-linea dark:border-linea">
              <span className="flex items-center gap-1.5 text-sm font-medium text-tinta">
                <MapPin className="size-4 text-marca-600" />
                {tMapa("titulo")}
              </span>
              <CuandoSeVea>
                <MapaLaVega
                  modo={soloLectura ? "vista_vivienda" : "seleccion"}
                  lat={latitud}
                  lng={longitud}
                  alCambiarCoordenadas={(newLat, newLng, meta) => {
                    setLatitud(newLat);
                    setLongitud(newLng);
                    if (meta?.municipio) setMunicipio(meta.municipio);
                  }}
                  altura="320px"
                  soloLectura={soloLectura}
                />
              </CuandoSeVea>
            </div>
          </Rejilla>
        </PasoFormulario>

        {/* ── Salud: tabla `perfil_salud` ─────────────────────── */}
        <PasoFormulario titulo={textos.pestanas.health}>
          <Rejilla>
            <Area
              nombre="enfermedades"
              etiqueta={textos.campos.illnesses}
              filas={2}
              valorPredeterminado={valores?.enfermedades}
              soloLectura={soloLectura}
            />
            <Area
              nombre="alergias"
              etiqueta={textos.campos.allergies}
              filas={2}
              valorPredeterminado={valores?.alergias}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="contacto_emergencia_nombre"
              etiqueta={textos.campos.emergencyName}
              valorPredeterminado={valores?.contacto_emergencia_nombre}
              soloLectura={soloLectura}
            />
            <Campo
              nombre="contacto_emergencia_telefono"
              etiqueta={textos.campos.emergencyPhone}
              valorPredeterminado={valores?.contacto_emergencia_telefono}
              soloLectura={soloLectura}
            />
          </Rejilla>
        </PasoFormulario>

        {/* ── Situación: `perfil_socioeconomico` + seguimiento ─ */}
        <PasoFormulario titulo={textos.pestanas.social}>
          <Rejilla>
            <Area
              nombre="historia_de_vida"
              etiqueta={textos.campos.lifeStory}
              filas={4}
              ancho
              valorPredeterminado={valores?.historia_de_vida}
              soloLectura={soloLectura}
            />
            <Area
              nombre="situacion_familiar"
              etiqueta={textos.campos.familySituation}
              filas={3}
              valorPredeterminado={valores?.situacion_familiar}
              soloLectura={soloLectura}
            />
            <Area
              nombre="situacion_economica"
              etiqueta={textos.campos.economicSituation}
              filas={3}
              valorPredeterminado={valores?.situacion_economica}
              soloLectura={soloLectura}
            />

            <Area
              nombre="motivo_beca"
              etiqueta={textos.campos.scholarshipReason}
              filas={3}
              ancho
              valorPredeterminado={valores?.motivo_beca}
              soloLectura={soloLectura}
            />

            <Area
              nombre="metas_academicas"
              etiqueta={textos.campos.academicGoals}
              filas={3}
              ancho
              valorPredeterminado={valores?.metas_academicas}
              soloLectura={soloLectura}
            />

            {/* La carta mensual al patrocinador ya no se marca a mano: el sistema la deriva de los correos recibidos. */}
            <Selector
              nombre="asistio_reunion_mensual"
              etiqueta={textos.campos.monthlyMeeting}
              predeterminado={valores?.asistio_reunion_mensual ?? "no"}
              opciones={ASISTIO_REUNION.map((v) => ({ valor: v, texto: textos.seguimiento[v] ?? v }))}
              disabled={soloLectura}
            />
            <Area
              nombre="amonestaciones"
              etiqueta={textos.campos.warnings}
              filas={2}
              valorPredeterminado={valores?.amonestaciones}
              soloLectura={soloLectura}
            />
            <Area
              nombre="solicitudes_pendientes"
              etiqueta={textos.campos.pendingRequests}
              filas={2}
              valorPredeterminado={valores?.solicitudes_pendientes}
              soloLectura={soloLectura}
            />
            <Area
              nombre="notas_adicionales"
              etiqueta={textos.campos.notes}
              filas={2}
              ancho
              valorPredeterminado={valores?.notas_adicionales}
              soloLectura={soloLectura}
            />
          </Rejilla>
        </PasoFormulario>
        </>
        )}
    </>
  );
}

/**
 * Monta su contenido la primera vez que tiene tamaño en pantalla.
 *
 * En modo guiado la sección de vivienda nace escondida (`hidden`), y Leaflet
 * mide su contenedor al crearse: con cero píxeles de ancho dibuja las teselas
 * mal y no se corrige al aparecer. Esperar a que el paso se vea evita tocar el
 * mapa; una vez montado se queda, porque el tamaño ya no cambia.
 */
function CuandoSeVea({ children }: { children: React.ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(false);

  useEffect(() => {
    const elemento = caja.current;
    if (visto || !elemento) return;

    const observador = new ResizeObserver(([entrada]) => {
      if (entrada && entrada.contentRect.width > 0) setVisto(true);
    });
    observador.observe(elemento);

    return () => observador.disconnect();
  }, [visto]);

  return (
    <div ref={caja} className="min-h-[320px]">
      {visto && children}
    </div>
  );
}

/**
 * La rejilla de campos de una sección.
 *
 * Tres columnas en pantalla ancha y no dos. Con dos, la sección de identidad
 * —quince campos— medía más de una pantalla y había que hacer scroll dentro del
 * diálogo para llegar a los botones; con tres cabe entera. Un campo marcado como
 * `ancho` ocupa toda la fila, que es lo que necesitan el nombre y las direcciones.
 */
function Rejilla({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
  );
}

function Campo({
  nombre,
  etiqueta,
  tipo = "text",
  requerido = false,
  ancho = false,
  maximo,
  valorPredeterminado,
  soloLectura = false,
}: {
  nombre: string;
  etiqueta: string;
  tipo?: string;
  /** Última fecha admitida (YYYY-MM-DD). */
  maximo?: string;
  requerido?: boolean;
  /** Ocupa las dos columnas de la rejilla. */
  ancho?: boolean;
  valorPredeterminado?: string | number | null;
  soloLectura?: boolean;
}) {
  return (
    <div className={cn("space-y-1.5", ancho && "sm:col-span-2")}>
      <Label htmlFor={nombre} className="text-xs">
        {etiqueta}
        {requerido && <span className="text-destructive ml-0.5">*</span>}
      </Label>
      <Input
        id={nombre}
        name={nombre}
        type={tipo}
        max={maximo}
        required={requerido}
        defaultValue={valorPredeterminado ?? undefined}
        disabled={soloLectura}
      />
    </div>
  );
}

function Area({
  nombre,
  etiqueta,
  filas,
  ancho = false,
  valorPredeterminado,
  soloLectura = false,
  requerida = false,
}: {
  nombre: string;
  etiqueta: string;
  requerida?: boolean;
  filas: number;
  ancho?: boolean;
  valorPredeterminado?: string | null;
  soloLectura?: boolean;
}) {
  return (
    <div className={cn("space-y-1.5", ancho && "sm:col-span-2")}>
      <Label htmlFor={nombre} className="text-xs">
        {etiqueta}
      </Label>
      <Textarea
        id={nombre}
        name={nombre}
        rows={filas}
        required={requerida}
        maxLength={requerida ? 500 : undefined}
        defaultValue={valorPredeterminado ?? undefined}
        disabled={soloLectura}
      />
    </div>
  );
}

/**
 * Desplegable nativo, no el de Radix: este formulario se enviará a una Server
 * Action y el valor tiene que viajar en el `FormData` sin JavaScript de por
 * medio. Es la misma razón por la que lo hace el formulario de cita.
 */
function Selector({
  nombre,
  etiqueta,
  opciones,
  vacio,
  predeterminado,
  disabled = false,
  alCambiar,
}: {
  nombre: string;
  etiqueta: string;
  opciones: readonly { valor: string; texto: string }[];
  /** Texto de la opción en blanco. Sin él, el campo es obligatorio de hecho. */
  vacio?: string;
  predeterminado?: string;
  disabled?: boolean;
  alCambiar?: (valor: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nombre} className="text-xs">
        {etiqueta}
      </Label>
      <select
        id={nombre}
        name={nombre}
        defaultValue={predeterminado ?? ""}
        onChange={alCambiar && ((e) => alCambiar(e.target.value))}
        disabled={disabled}
        className="campo w-full"
      >
        {vacio && <option value="">{vacio}</option>}
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
    </div>
  );
}
