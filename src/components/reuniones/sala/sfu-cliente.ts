import type { TipoPista } from "@/lib/reuniones";

/**
 * El lado del navegador del servidor de video (`server/reuniones/sfu.ts`). Dos conexiones por persona: `Publicador` sube
 * su voz, su cámara y su pantalla UNA vez; `Suscriptor` baja la voz de todos y solo el video que se está viendo.
 *
 * - Separadas, un fallo al recibir no corta lo que se envía (ni obliga a los demás a volver a pedirlo).
 * - El servidor no admite dos cambios a la vez en una misma sesión: cada una lleva su cola.
 * - Una pista que deja de enviar 30 s la borra el servidor. Con la cámara apagada se manda un cuadro negro por segundo
 *   (nadie lo pide, así que no gasta): encenderla de nuevo es inmediato. El micrófono apagado envía silencio.
 */

export type Publicado = { sesion: string; ver: string; pistas: Partial<Record<TipoPista, string>> };
export type Deseada = { persona: string; tipo: TipoPista; sesion: string; ver: string; nombre: string; capa?: "a" | "b" };

/**
 * Dos tamaños de cada cámara: `a` (480p) para quien se ve en grande y `b` (180p) para la cuadrícula. No se sube 720p a
 * propósito: medido con una subida de 0,4 Mbps, normal en una casa, a 720p solo le tocaban 4 cuadros por segundo.
 */
const CAPAS: RTCRtpEncodingParameters[] = [
  { rid: "a", maxBitrate: 700_000, scaleResolutionDownBy: 1.5 },
  { rid: "b", maxBitrate: 140_000, scaleResolutionDownBy: 4 },
];
const PISTAS_POR_PETICION = 30;
/** Cada video que se deja de ver ocupa un hueco en la negociación; pasado esto se empieza una conexión limpia. */
const HUECOS_MAXIMOS = 150;

type Respuesta = {
  sesion?: string;
  dueno?: string;
  ver?: string;
  segunda?: string;
  sessionDescription?: RTCSessionDescriptionInit;
  requiresImmediateRenegotiation?: boolean;
  tracks?: { mid?: string; trackName?: string; sessionId?: string; errorCode?: string; errorDescription?: string }[];
};

const espera = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** El silencio se envía como silencio (DTX) y no como audio normal: con cuarenta micrófonos apagados se nota. */
const conSilencio = (d: RTCSessionDescriptionInit): RTCSessionDescriptionInit => {
  const opus = d.sdp?.match(/a=rtpmap:(\d+) opus\/48000/i)?.[1];

  return opus && d.sdp ? { ...d, sdp: d.sdp.replace(new RegExp(`(a=fmtp:${opus} (?!.*usedtx)[^\\r\\n]*)`, "g"), "$1;usedtx=1") } : d;
};

abstract class Conexion {
  protected pc: RTCPeerConnection | null = null;
  protected sesion = "";
  protected ver = "";
  private dueno = "";
  /** El pase de un minuto que da la primera sesión: con él, la segunda no vuelve a consultar los permisos en la base. */
  private static abierta: { reunion: string; sesion: string; pase: string } | null = null;
  private cola: Promise<void> = Promise.resolve();
  private corte: ReturnType<typeof setTimeout> | undefined;
  private fallos = 0;
  protected cerrada = false;

  constructor(
    private readonly reunionId: string,
    private readonly ice: RTCIceServer[],
  ) {}

  protected enCola(tarea: () => Promise<void>): Promise<void> {
    const hecha = this.cola.then(() => (this.cerrada ? undefined : tarea()));

    this.cola = hecha.catch(() => undefined);

    return hecha;
  }

  protected async pedir(op: string, cuerpo: object = {}): Promise<Respuesta> {
    const r = await fetch(`/api/reuniones/${this.reunionId}/sfu`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, ...(op !== "sesion" && { sesion: this.sesion, pase: this.dueno }), ...cuerpo }),
    });
    const datos = (await r.json().catch(() => ({}))) as Respuesta & { errorCode?: string };

    if (!r.ok) throw new Error(`${op}: ${r.status} ${datos.errorCode ?? ""}`);

    return datos;
  }

  /** La conexión se abre con el primer envío o la primera recepción: vacía, el servidor la cerraría a los 30 s. */
  protected async abrir(): Promise<RTCPeerConnection> {
    if (this.pc) return this.pc;
    const { sesion, dueno, ver, segunda } = await this.pedir("sesion", Conexion.abierta?.reunion === this.reunionId ? { sesion: Conexion.abierta.sesion, pase: Conexion.abierta.pase } : {});

    if (!sesion || !dueno || !ver) throw new Error("sesion");
    Object.assign(this, { sesion, dueno, ver });
    if (segunda) Conexion.abierta = { reunion: this.reunionId, sesion, pase: segunda };
    const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: "max-bundle" });

    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      clearTimeout(this.corte);
      if (pc.connectionState === "connected") this.fallos = 0;
      // `disconnected` suele arreglarse solo en segundos; `failed` no.
      if (pc.connectionState === "failed") this.recuperar();
      if (pc.connectionState === "disconnected") this.corte = setTimeout(() => this.recuperar(), 6000);
      this.alCambiar();
    };

    return pc;
  }

  get estado(): RTCPeerConnectionState {
    return this.pc?.connectionState ?? "new";
  }

  /** Empieza de cero: sesión nueva y todo otra vez. Con el servidor o la red caídos espera cada vez más, hasta 15 s. */
  protected recuperar(): void {
    if (this.cerrada) return;
    this.fallos += 1;
    const ms = Math.min(15_000, 500 * 2 ** this.fallos);

    this.soltarPc();
    void this.enCola(async () => {
      await espera(ms);
      if (!this.cerrada) await this.rehacer();
    }).catch((error) => {
      console.warn("[sala] servidor de video", error);
      this.recuperar();
    });
  }

  private soltarPc() {
    clearTimeout(this.corte);
    const viejo = this.pc;

    this.pc = null;
    this.alSoltar();
    viejo?.close();
  }

  cerrar(): void {
    this.cerrada = true;
    this.soltarPc();
  }

  protected abstract rehacer(): Promise<void>;
  protected abstract alSoltar(): void;
  protected abstract alCambiar(): void;
}

/** Un cuadro negro por segundo: mantiene viva la pista de una cámara apagada. */
function pistaNegra(): { pista: MediaStreamTrack; parar: () => void } {
  const lienzo = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
  const g = lienzo.getContext("2d")!;
  const pintar = () => g.fillRect(0, 0, 320, 180);

  pintar();
  const pista = lienzo.captureStream(1).getVideoTracks()[0];
  const reloj = setInterval(pintar, 1000);

  return { pista, parar: () => (clearInterval(reloj), pista.stop()) };
}

export class Publicador extends Conexion {
  private pistas: Partial<Record<TipoPista, MediaStreamTrack | null>> = {};
  private envios = new Map<TipoPista, { envio: RTCRtpSender; nombre: string }>();
  private negra: ReturnType<typeof pistaNegra> | null = null;

  constructor(
    reunionId: string,
    ice: RTCIceServer[],
    private readonly alPublicar: (p: Publicado) => void,
  ) {
    super(reunionId, ice);
  }

  /** Lo que se envía de cada tipo. `null` lo apaga sin quitar la pista. */
  poner(cambios: Partial<Record<TipoPista, MediaStreamTrack | null>>): Promise<void> {
    Object.assign(this.pistas, cambios);

    return this.enCola(() => this.igualar()).catch((error) => {
      console.warn("[sala] publicar", error);
      this.recuperar();
    });
  }

  private relleno(tipo: TipoPista): MediaStreamTrack | null {
    if (tipo === "audio") return null;

    return (this.negra ??= pistaNegra()).pista;
  }

  private async igualar(): Promise<void> {
    const nuevas: { tipo: TipoPista; nombre: string; tr: RTCRtpTransceiver }[] = [];

    for (const tipo of ["audio", "video", "pantalla"] as const) {
      const pista = this.pistas[tipo];
      const envio = this.envios.get(tipo);

      if (envio) {
        await envio.envio.replaceTrack(pista ?? this.relleno(tipo));
        continue;
      }
      if (!pista) continue;
      const pc = await this.abrir();
      const tr = pc.addTransceiver(pista, { direction: "sendonly", sendEncodings: tipo === "video" ? CAPAS : tipo === "pantalla" ? [{ maxBitrate: 1_800_000 }] : [{ maxBitrate: 40_000 }] });

      nuevas.push({ tipo, nombre: `${tipo}-${crypto.randomUUID().slice(0, 8)}`, tr });
    }
    if (nuevas.length === 0 || !this.pc) return;
    const pc = this.pc;

    await pc.setLocalDescription();
    const r = await this.pedir("publicar", { sdp: pc.localDescription!.sdp, pistas: nuevas.map((n) => ({ mid: n.tr.mid, nombre: n.nombre })) });
    const mala = r.tracks?.find((t) => t.errorCode);

    if (mala || !r.sessionDescription) throw new Error(mala?.errorDescription ?? "sin respuesta");
    await pc.setRemoteDescription(conSilencio(r.sessionDescription));
    for (const n of nuevas) this.envios.set(n.tipo, { envio: n.tr.sender, nombre: n.nombre });
    this.alPublicar({ sesion: this.sesion, ver: this.ver, pistas: Object.fromEntries([...this.envios].map(([tipo, e]) => [tipo, e.nombre])) });
  }

  protected rehacer = () => this.igualar();
  protected alSoltar() {
    this.envios.clear();
  }
  protected alCambiar() {}

  cerrar() {
    super.cerrar();
    this.negra?.parar();
    this.negra = null;
  }
}

type Recibida = Deseada & { mid: string; pista: MediaStreamTrack; perdidos: number; recibidos: number; energia: number; duracion: number };

export class Suscriptor extends Conexion {
  private deseadas = new Map<string, Deseada>();
  private recibidas = new Map<string, Recibida>();
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private intentos = 0;

  constructor(
    reunionId: string,
    ice: RTCIceServer[],
    private readonly avisar: () => void,
  ) {
    super(reunionId, ice);
  }

  private static clave = (d: Deseada) => `${d.sesion}/${d.nombre}`;

  /** La lista completa de lo que se quiere recibir ahora; la diferencia se pide en un solo viaje. */
  querer(lista: Deseada[]): void {
    this.deseadas = new Map(lista.map((d) => [Suscriptor.clave(d), d]));
    this.programar(150);
  }

  private programar(ms: number) {
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => {
      void this.enCola(() => this.igualar()).catch((error) => {
        console.warn("[sala] recibir", error);
        this.recuperar();
      });
    }, ms);
  }

  pistaDe(persona: string, tipo: TipoPista): MediaStreamTrack | null {
    for (const r of this.recibidas.values()) if (r.persona === persona && r.tipo === tipo) return r.pista;

    return null;
  }

  /** Falta algo que se pidió de esta persona. */
  esperando(persona: string): boolean {
    for (const [k, d] of this.deseadas) if (d.persona === persona && !this.recibidas.has(k)) return true;

    return false;
  }

  private async igualar(): Promise<void> {
    // La lista puede cambiar mientras se espera al servidor: esta vuelta trabaja con la que había al empezar.
    const deseadas = this.deseadas;
    const sobran = [...this.recibidas].filter(([k]) => !deseadas.has(k));

    if (sobran.length > 0) {
      for (const [k] of sobran) this.recibidas.delete(k);
      this.avisar();
      if ((this.pc?.getTransceivers().length ?? 0) > HUECOS_MAXIMOS) throw new Error("demasiados huecos");
      await this.pedir("cerrar", { pistas: sobran.map(([, r]) => ({ mid: r.mid })) });
    }
    const cambian = [...this.recibidas].filter(([k, r]) => r.capa !== deseadas.get(k)?.capa);

    if (cambian.length > 0) {
      await this.pedir("capa", { pistas: cambian.map(([k, r]) => ({ mid: r.mid, capa: deseadas.get(k)!.capa })) });
      for (const [k, r] of cambian) r.capa = deseadas.get(k)?.capa;
    }
    const faltan = [...deseadas].filter(([k]) => !this.recibidas.has(k)).slice(0, PISTAS_POR_PETICION);

    if (faltan.length === 0) return;
    const pc = await this.abrir();
    const r = await this.pedir("suscribir", { pistas: faltan.map(([, d]) => ({ sesion: d.sesion, nombre: d.nombre, ver: d.ver, capa: d.capa })) });

    if (r.sessionDescription) {
      await pc.setRemoteDescription(r.sessionDescription);
      await pc.setLocalDescription();
      await this.pedir("responder", { sdp: pc.localDescription!.sdp });
    }
    let logradas = 0;

    for (const t of r.tracks ?? []) {
      const k = `${t.sessionId}/${t.trackName}`;
      const d = faltan.find(([x]) => x === k)?.[1];
      // Por el `mid` y no por el evento `track`: si el servidor reutiliza un hueco, el evento no vuelve a sonar.
      const pista = pc.getTransceivers().find((x) => x.mid === t.mid)?.receiver.track;

      if (t.errorCode || !d || !t.mid || !pista) continue;
      this.recibidas.set(k, { ...d, mid: t.mid, pista, perdidos: 0, recibidos: 0, energia: 0, duracion: 0 });
      logradas += 1;
    }
    this.avisar();
    // Quien acaba de entrar puede no estar enviando todavía: se reintenta, cada vez más despacio.
    this.intentos = logradas === faltan.length ? 0 : this.intentos + 1;
    if (logradas < faltan.length) this.programar(Math.min(10_000, 500 * 2 ** this.intentos));
    else if ([...this.deseadas.keys()].some((k) => !this.recibidas.has(k))) this.programar(0);
  }

  /** Volumen y pérdida de cada quien, medidos en esta conexión. */
  async medir(): Promise<Map<string, { nivel: number; debil: boolean; llega: boolean }>> {
    const salida = new Map<string, { nivel: number; debil: boolean; llega: boolean }>();
    const porMid = new Map([...this.recibidas.values()].map((r) => [r.mid, r]));

    for (const s of (await this.pc?.getStats().catch(() => null))?.values() ?? []) {
      if (s.type !== "inbound-rtp") continue;
      const r = porMid.get(s.mid);

      if (!r) continue;
      const perdidos = (s.packetsLost ?? 0) - r.perdidos;
      const recibidos = (s.packetsReceived ?? 0) - r.recibidos;
      const antes = salida.get(r.persona) ?? { nivel: 0, debil: false, llega: false };

      // El volumen medio desde la última medida, no el del instante: entre dos sílabas el instante da cero.
      const energia = (s.totalAudioEnergy ?? 0) - r.energia;
      const duracion = (s.totalSamplesDuration ?? 0) - r.duracion;

      r.energia = s.totalAudioEnergy ?? 0;
      r.duracion = s.totalSamplesDuration ?? 0;
      r.perdidos = s.packetsLost ?? 0;
      r.recibidos = s.packetsReceived ?? 0;
      salida.set(r.persona, {
        nivel: r.tipo === "audio" ? (duracion > 0 ? Math.sqrt(Math.max(0, energia) / duracion) : 0) : antes.nivel,
        debil: antes.debil || (perdidos + recibidos > 20 && perdidos / (perdidos + recibidos) > 0.08),
        llega: antes.llega || recibidos > 0,
      });
    }

    return salida;
  }

  protected rehacer = async () => {
    this.intentos = 0;
    await this.igualar();
  };
  protected alSoltar() {
    this.recibidas.clear();
    this.avisar();
  }
  protected alCambiar() {
    this.avisar();
  }

  cerrar() {
    clearTimeout(this.reloj);
    super.cerrar();
  }
}
