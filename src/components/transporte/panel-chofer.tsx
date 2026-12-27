"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AlertCircle, ChevronDown } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { BotonViaje } from "@/components/transporte/boton-viaje";
import { DialogoIncidenciaChofer } from "@/components/transporte/dialogo-incidencia-chofer";
import { OpcionesChofer } from "@/components/transporte/opciones-chofer";
import { PasajerosChofer } from "@/components/transporte/pasajeros-chofer";
import { TarjetaEspera } from "@/components/transporte/tarjeta-espera";
import { ViajesSinCerrar } from "@/components/transporte/viajes-sin-cerrar";
import { useRouter } from "@/i18n/navigation";
import {
  fechaHoyRD,
  minutosActualesRD,
  seActivaALas,
  siguienteHorario,
} from "@/lib/transporte";
import type {
  TipoIncidenciaTransporte,
  TransporteHorario,
  TransporteParada,
  TransporteViaje,
} from "@/lib/transporte";
import type { EstadoEspera } from "@/lib/transporte-espera";
import {
  actualizarParadaViaje,
  actualizarPosicionViaje,
  cargarPasajerosHorario,
  finalizarViaje,
  iniciarViaje,
  reportarIncidencia,
} from "@/server/transporte/acciones";
import { leerEspera } from "@/server/transporte/acciones-espera";
import type { PasajeroEnLista } from "@/server/transporte/consultas";

/**
 * La pantalla del chofer (decisión del usuario, 23 dic 2026): UN botón grande, Iniciar o Terminar, con el viaje que
 * toca ya puesto. Todo lo demás (otro viaje, pasajeros, parada, odómetro, avería) queda plegado en «Más opciones».
 */
export function PanelChofer({
  viajeActivoInicial,
  horariosDisponibles,
  pasajerosIniciales,
  paradasIniciales = [],
  hoy,
  minutosIniciales,
  hechosIniciales,
  esperas,
}: {
  viajeActivoInicial: TransporteViaje | null;
  horariosDisponibles: TransporteHorario[];
  pasajerosIniciales: PasajeroEnLista[];
  paradasIniciales?: TransporteParada[];
  hoy: string;
  /** La hora de La Vega al pintar en el servidor, para que el navegador arranque igual. */
  minutosIniciales: number;
  hechosIniciales: string[];
  /** Viajes de la noche que esperan a que todos marquen «Terminé». */
  esperas: EstadoEspera[];
}) {
  const t = useTranslations("transport");
  const router = useRouter();

  const [viajeActivo, setViajeActivo] = useState(viajeActivoInicial);
  const [hechos, setHechos] = useState(hechosIniciales);
  const [minutos, setMinutos] = useState(minutosIniciales);
  /** El que eligió a mano en «Más opciones»; sin él, el que toca por la hora. */
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const horario =
    horariosDisponibles.find((h) => h.id === (viajeActivo?.horario_id ?? elegidoId)) ??
    siguienteHorario(horariosDisponibles, hechos, minutos);
  const horarioId = horario?.id ?? "";
  const [espera, setEspera] = useState(esperas.find((e) => e.horarioId === horarioId) ?? null);
  const [pasajeros, setPasajeros] = useState<PasajeroEnLista[]>(pasajerosIniciales);
  const [paradas] = useState<TransporteParada[]>(paradasIniciales);
  const [errorGps, setErrorGps] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  // Odómetro opcional al salir y al llegar (0211): vacío no se manda.
  const [odometro, setOdometro] = useState("");
  const odometroNumero = odometro.trim() ? Number(odometro) : null;
  const mensajeError = (codigo?: string) =>
    codigo === "viaje_no_encontrado"
      ? t("tripNotFoundError")
      : codigo === "esperando_listos"
        ? t("espera.error.esperandoListos")
        : codigo === "odometro_invalido"
          ? t("combustible.error.odometro_retrocede")
          : t("actionError");

  const [dialogoIncidenciaAbierto, setDialogoIncidenciaAbierto] = useState(false);
  const [dialogoPasajeroAbierto, setDialogoPasajeroAbierto] = useState(false);
  const [tipoIncidencia, setTipoIncidencia] =
    useState<TipoIncidenciaTransporte>("averia_mecanica");
  const [descripcionIncidencia, setDescripcionIncidencia] = useState("");

  const [cargando, iniciarTransicion] = useTransition();
  const [posicionGps, setPosicionGps] = useState<{
    lat: number;
    lng: number;
    rumbo: number;
    velocidad: number;
  } | null>(null);

  // El teléfono se queda con la pantalla abierta todo el día: la hora avanza sola y, al cambiar de día, se recarga.
  useEffect(() => {
    const alDia = () => {
      setMinutos(minutosActualesRD());
      if (fechaHoyRD() !== hoy) router.refresh();
    };
    const id = setInterval(alDia, 30_000);

    document.addEventListener("visibilitychange", alDia);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alDia);
    };
  }, [hoy, router]);

  // De noche el botón se activa solo cuando el último marca «Terminé».
  const esperaTodos = !viajeActivo && esperas.some((e) => e.horarioId === horarioId);

  useEffect(() => {
    if (!esperaTodos) return;
    let vigente = true;
    const leer = async () => {
      const nueva = await leerEspera(horarioId).catch(() => null);

      if (vigente && nueva) setEspera(nueva);
    };
    const id = setInterval(leer, 8000);

    void leer();

    return () => {
      vigente = false;
      clearInterval(id);
    };
  }, [esperaTodos, horarioId]);

  // La lista de pasajeros es la del viaje a la vista; al pasar solo al siguiente hay que traer la suya.
  const listaDe = useRef(horarioId);

  useEffect(() => {
    if (!horarioId || listaDe.current === horarioId) return;
    listaDe.current = horarioId;
    void cargarPasajerosHorario(horarioId).then((res) => {
      if (res.ok && listaDe.current === horarioId) setPasajeros(res.pasajeros);
    });
  }, [horarioId]);

  const recargarPasajeros = async () => {
    const res = await cargarPasajerosHorario(horarioId);

    if (res.ok) setPasajeros(res.pasajeros);
  };

  const watchIdRef = useRef<number | null>(null);
  const ultimaTransmisionRef = useRef<number>(0);

  // Activación del rastreador GPS mediante Geolocation API
  useEffect(() => {
    if (!viajeActivo || viajeActivo.estado !== "en_curso") {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!("geolocation" in navigator)) {
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setErrorGps(null);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const rumbo = pos.coords.heading ?? 0;
        const velocidad = (pos.coords.speed ?? 0) * 3.6;

        setPosicionGps({ lat, lng, rumbo, velocidad });

        const ahora = Date.now();
        if (ahora - ultimaTransmisionRef.current >= 4000) {
          ultimaTransmisionRef.current = ahora;
          actualizarPosicionViaje({
            viajeId: viajeActivo.id,
            lat,
            lng,
            rumbo,
            velocidadKmh: velocidad,
            precisionM: pos.coords.accuracy,
          });
        }
      },
      (error) => {
        console.error("Error al obtener posición GPS del chofer:", error);
        if (error.code === error.PERMISSION_DENIED) {
          setErrorGps(t("gpsErrorDesc"));
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setErrorGps(t("gpsUnavailableDesc"));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 2000,
      },
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [viajeActivo, t]);

  // Screen Wake Lock API: mantiene la pantalla encendida durante el viaje
  useEffect(() => {
    if (!viajeActivo || viajeActivo.estado !== "en_curso") return;
    if (typeof window === "undefined" || !("wakeLock" in navigator)) return;

    let bloqueo: WakeLockSentinel | null = null;
    let cancelado = false;

    async function solicitarBloqueo() {
      try {
        if (
          !cancelado &&
          "wakeLock" in navigator &&
          document.visibilityState === "visible"
        ) {
          bloqueo = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Ahorro de batería o permisos restringidos no bloquean la cabina
      }
    }

    solicitarBloqueo();

    const alCambiarVisibilidad = () => {
      if (
        document.visibilityState === "visible" &&
        (!bloqueo || bloqueo.released)
      ) {
        solicitarBloqueo();
      }
    };

    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      if (bloqueo && !bloqueo.released) {
        bloqueo.release().catch(() => {});
      }
    };
  }, [viajeActivo]);

  const manejarIniciarViaje = () => {
    if (!horarioId) return;
    setErrorAccion(null);

    iniciarTransicion(async () => {
      const res = await iniciarViaje({
        horarioId,
        lat: posicionGps?.lat,
        lng: posicionGps?.lng,
        odometro: odometroNumero,
      });

      if (res.ok && res.viajeId) {
        setOdometro("");
        const horarioViaje = res.horarioId ?? horarioId;
        const horario = horariosDisponibles.find((h) => h.id === horarioViaje);
        setViajeActivo({
          id: res.viajeId,
          horario_id: horarioViaje,
          horario_nombre: horario?.nombre ?? "",
          hora_salida: horario?.hora_salida ?? "",
          chofer_id: "",
          chofer_nombre: "",
          fecha: hoy,
          estado: "en_curso",
          lat_actual: posicionGps?.lat ?? null,
          lng_actual: posicionGps?.lng ?? null,
          rumbo: posicionGps?.rumbo ?? 0,
          velocidad_kmh: posicionGps?.velocidad ?? 0,
          parada_actual_id: null,
          iniciado_en: new Date().toISOString(),
          finalizado_en: null,
        });
      } else {
        setErrorAccion(mensajeError(res.mensaje));
      }
    });
  };

  const manejarFinalizarViaje = () => {
    if (!viajeActivo) return;

    setErrorAccion(null);
    iniciarTransicion(async () => {
      const res = await finalizarViaje({ viajeId: viajeActivo.id, odometro: odometroNumero });
      if (res.ok || res.mensaje === "viaje_no_encontrado") {
        setHechos((previos) => [...previos, viajeActivo.horario_id]);
        setElegidoId(null);
        setViajeActivo(null);
        setOdometro("");
      } else {
        setErrorAccion(mensajeError(res.mensaje));
      }
    });
  };

  const manejarEnviarIncidencia = () => {
    if (!viajeActivo || !descripcionIncidencia.trim()) return;

    iniciarTransicion(async () => {
      const res = await reportarIncidencia({
        viajeId: viajeActivo.id,
        tipo: tipoIncidencia,
        descripcion: descripcionIncidencia,
        lat: posicionGps?.lat,
        lng: posicionGps?.lng,
      });

      if (res.ok) {
        setDialogoIncidenciaAbierto(false);
        setDescripcionIncidencia("");
        if (tipoIncidencia === "averia_mecanica") {
          setViajeActivo((prev) =>
            prev ? { ...prev, estado: "averiado" } : null,
          );
        }
      } else {
        setErrorAccion(mensajeError(res.mensaje));
        setDialogoIncidenciaAbierto(false);
      }
    });
  };

  const manejarCambioParadaManual = (paradaId: string) => {
    if (!viajeActivo) return;
    const parada = paradas.find((p) => p.id === paradaId);
    setViajeActivo((prev) =>
      prev
        ? {
            ...prev,
            parada_actual_id: paradaId,
            parada_actual_nombre: parada?.nombre ?? null,
          }
        : null,
    );
    iniciarTransicion(async () => {
      const res = await actualizarParadaViaje({
        viajeId: viajeActivo.id,
        paradaId,
      });
      if (!res.ok) setErrorAccion(mensajeError(res.mensaje));
    });
  };

  return (
    <div className="space-y-6">
      {errorGps && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-card bg-tinta p-4 text-sm text-background"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">{t("gpsErrorTitle")}</p>
            <p className="mt-0.5 text-background/80">{errorGps}</p>
          </div>
        </div>
      )}

      {errorAccion && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-card bg-tinta p-4 text-sm text-background"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" />
          <p>{errorAccion}</p>
        </div>
      )}

      <BotonViaje
        viaje={viajeActivo}
        horario={horario}
        faltan={esperaTodos && espera?.horarioId === horarioId ? espera.pasajeros.filter((p) => !p.salio && !p.listo).map((p) => p.nombre) : []}
        // Elegido a mano ya no espera a la hora: hay días en que la guagua sale antes.
        activaA={horario && !elegidoId ? seActivaALas(horario, minutos) : null}
        cargando={cargando}
        alIniciar={manejarIniciarViaje}
        alTerminar={manejarFinalizarViaje}
      />

      <ViajesSinCerrar />

      <details className="group rounded-card border border-linea bg-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-card px-4 font-semibold text-tinta-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          {t("moreOptions")}
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-6 border-t border-linea p-4 lg:grid-cols-2 lg:items-start">
          <OpcionesChofer
            viajeActivo={viajeActivo}
            horarioId={horarioId}
            horariosDisponibles={horariosDisponibles}
            paradas={paradas}
            cargando={cargando}
            alCambiarHorario={setElegidoId}
            alCambiarParadaManual={manejarCambioParadaManual}
            odometro={odometro}
            alCambiarOdometro={setOdometro}
            alAbrirIncidencia={() => setDialogoIncidenciaAbierto(true)}
          />

          {horarioId && (
            <PasajerosChofer
              pasajeros={pasajeros}
              horarioId={horarioId}
              alMarcar={(clave, subio) => setPasajeros((lista) => lista.map((p) => (p.clave === clave ? { ...p, presente: subio } : p)))}
              hoy={hoy}
              horariosDisponibles={horariosDisponibles}
              paradas={paradas}
              dialogoAbierto={dialogoPasajeroAbierto}
              alCambiarDialogo={setDialogoPasajeroAbierto}
              alRecargarPasajeros={recargarPasajeros}
            />
          )}

          {esperas.map((e) => (
            <TarjetaEspera key={e.horarioId} inicial={e} chofer />
          ))}
        </div>
      </details>

      <DialogoIncidenciaChofer
        abierto={dialogoIncidenciaAbierto}
        tipoIncidencia={tipoIncidencia}
        descripcionIncidencia={descripcionIncidencia}
        cargando={cargando}
        alCambiarAbierto={setDialogoIncidenciaAbierto}
        alCambiarTipo={setTipoIncidencia}
        alCambiarDescripcion={setDescripcionIncidencia}
        alEnviar={manejarEnviarIncidencia}
      />
    </div>
  );
}
