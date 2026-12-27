import { createHash, randomUUID } from "node:crypto";
import { cajasAlMomento, proveedoresAlMomento, revisar } from "./reglas.mjs";

/**
 * La sincronización: siempre al día mientras hay internet, y sin parar el trabajo cuando falla.
 *
 * Con conexión, cada registro sube en cuanto se guarda y la copia se refresca cada poco. Sin ella, todo queda en la PC y
 * sube solo al volver. Reintentar no duplica: cada operación lleva su identificador y el portal recuerda las que ya tiene.
 */

const DIA = 86_400_000;
const EN_LINEA = 45_000;
const SIN_LINEA = 10_000;
const LOTE = 25;
/** Tras tantos fallos que no son de conexión, se le muestra a la persona en vez de insistir en silencio. */
const INTENTOS = 8;

/** Qué hacer con cada negativa del portal. */
const NEGATIVA = { sin_sesion: "sin_sesion", ver_como: "ver_como", sin_permiso: "sin_permiso", equipo_retirado: "equipo_retirado" };

class RespuestaRara extends Error {}

export class Motor {
  #base;
  #pedir;
  #avisar;
  #ahora;
  #dias;
  #conexion = "comprobando";
  #enCurso = null;
  #siguiente = null;
  #enviando = new Set();
  /** Fotos que el portal ya confirmó en esta sesión: no se vuelven a mandar en cada intento. */
  #fotos = new Set();
  #reloj = null;
  #apagado = false;

  /** `pedir(ruta, { metodo, cabeceras, cuerpo })` → `{ codigo, cabeceras, json }`; lanza si no hay conexión. */
  constructor({ base, pedir, avisar = () => {}, ahora = Date.now, dias = 14 }) {
    this.#base = base;
    this.#pedir = pedir;
    this.#avisar = avisar;
    this.#ahora = ahora;
    this.#dias = dias;
  }

  get #persona() {
    return this.#base.ajuste("persona");
  }

  /** La hora más alta que se ha visto: atrasar el reloj de la PC no alarga los días sin conexión. */
  #hora() {
    const t = Math.max(this.#ahora(), Number(this.#base.ajuste("hora") ?? 0));
    this.#base.ponerAjuste("hora", t);
    return t;
  }

  #acceso() {
    const s = this.#persona && this.#base.situacion(this.#persona);
    if (!s?.tiene) return { abierto: false, motivo: "sin_copia" };
    if (s.cerrada) return { abierto: false, motivo: "cerrada" };
    if (this.#hora() - s.sincronizada > this.#dias * DIA) return { abierto: false, motivo: "vencida" };
    return { abierto: true, sincronizada: s.sincronizada };
  }

  /** Lo que ve la pantalla. */
  async estado() {
    const acceso = this.#acceso();
    const cola = this.#persona ? await this.#base.cola(this.#persona) : [];
    const cuenta = { pendientes: cola.filter((o) => o.estado === "pendiente").length, atencion: cola.filter((o) => o.estado === "atencion").length };
    const comun = { conexion: this.#conexion, sincronizando: Boolean(this.#enCurso), acceso, cuenta };
    if (!acceso.abierto) return comun;
    const copia = await this.#base.copia(this.#persona);
    return { ...comun, copia: { ...copia, cajas: cajasAlMomento(copia, cola), proveedores: proveedoresAlMomento(copia, cola) }, cola };
  }

  #cambio() {
    this.#avisar();
  }

  #exigirAbierto() {
    if (!this.#acceso().abierto) throw new Error("cerrado");
    return this.#persona;
  }

  /** `foto`: `{ bytes, mime, nombre }`. Sus bytes se guardan aparte; con el registro solo viaja su huella. */
  #conFoto(datos, foto) {
    const { adjunto, ...resto } = datos;
    if (foto === undefined) return { datos: adjunto ? datos : resto };
    if (foto === null) return { datos: resto, bytes: null };
    const bytes = Buffer.from(foto.bytes);
    return { bytes, datos: { ...resto, adjunto: { sha256: createHash("sha256").update(bytes).digest("hex"), mime: String(foto.mime), nombre: String(foto.nombre).slice(0, 200) } } };
  }

  async registrar({ tipo, datos: crudos, foto }) {
    const persona = this.#exigirAbierto();
    const { datos, bytes } = this.#conFoto(crudos, foto ?? null);
    const [copia, cola] = [await this.#base.copia(persona), await this.#base.cola(persona)];
    const error = revisar({ tipo, datos }, copia, cola);
    if (error) return { ok: false, error };
    const operacion = { id: randomUUID(), tipo, datos, registradaEn: new Date(this.#ahora()).toISOString(), provisional: this.#base.siguienteProvisional(), intentos: 0 };
    await this.#base.agregar(persona, operacion, this.#ahora(), bytes);
    this.#cambio();
    void this.sincronizar();
    return { ok: true, provisional: operacion.provisional };
  }

  async corregir(id, crudos, foto) {
    const persona = this.#exigirAbierto();
    const [copia, cola] = [await this.#base.copia(persona), await this.#base.cola(persona)];
    const actual = cola.find((o) => o.id === id);
    if (!actual || actual.estado === "subida" || this.#enviando.has(id)) return { ok: false, error: "ya_subio" };
    // La huella de la foto que ya había la pone la app, no el formulario.
    const { datos, bytes } = this.#conFoto({ ...crudos, adjunto: actual.datos.adjunto }, foto);
    const error = revisar({ tipo: actual.tipo, datos }, copia, cola, id);
    if (error) return { ok: false, error };
    const { estado: _e, incluida: _i, error: _x, ...resto } = actual;
    await this.#base.cambiar(persona, { ...resto, datos, intentos: 0 }, "pendiente", this.#ahora(), bytes);
    this.#cambio();
    void this.sincronizar();
    return { ok: true, provisional: actual.provisional };
  }

  async descartar(id) {
    const persona = this.#exigirAbierto();
    // Una factura anotada con ese proveedor se quedaría sin nadie a quien señalar.
    if ((await this.#base.cola(persona)).some((o) => o.tipo === "factura_borrador" && o.datos.proveedor === id && o.estado !== "subida")) return { ok: false, error: "proveedor_en_uso" };
    if (this.#enviando.has(id) || !this.#base.quitar(persona, id)) return { ok: false, error: "ya_subio" };
    this.#cambio();
    return { ok: true };
  }

  /** Una vuelta completa. Si ya hay una en marcha, se encadena otra al terminar en vez de solaparse. */
  sincronizar() {
    if (this.#apagado) return Promise.resolve();
    if (this.#enCurso) {
      return (this.#siguiente ??= this.#enCurso.then(() => {
        this.#siguiente = null;
        return this.sincronizar();
      }));
    }
    clearTimeout(this.#reloj);
    this.#enCurso = this.#vuelta()
      .catch((error) => {
        // Sin red, con el portal caído o con una respuesta que no se entiende: en los tres casos se sigue trabajando aquí.
        // Contestó, pero no lo esperado: hay internet y el problema es del portal. No se le echa la culpa a la red.
        this.#conexion = error instanceof RespuestaRara ? "sin_servicio" : "sin_conexion";
      })
      .finally(() => {
        this.#enCurso = null;
        this.#enviando.clear();
        this.#cambio();
        if (this.#apagado) return;
        this.#reloj = setTimeout(() => void this.sincronizar(), this.#conexion === "sin_conexion" ? SIN_LINEA : EN_LINEA);
        this.#reloj.unref?.();
      });
    return this.#enCurso;
  }

  async apagar() {
    this.#apagado = true;
    clearTimeout(this.#reloj);
    await this.#enCurso;
  }

  async #vuelta() {
    if (!(await this.#bajar())) return;
    if (await this.#subir()) await this.#bajar();
  }

  /** Trae la copia si cambió. Devuelve `false` si el portal no deja seguir. */
  async #bajar() {
    const persona = this.#persona;
    const previa = persona ? this.#base.situacion(persona) : null;
    const r = await this.#pedir("/api/escritorio/copia", { cabeceras: previa?.tiene && previa.version ? { "x-version-copia": previa.version } : {} });
    if (r.codigo === 204 && persona) this.#base.marcarAlDia(persona, this.#hora());
    else if (r.codigo === 200 && r.json?.formato === 1) await this.#base.guardarCopia(r.json, r.cabeceras.get("x-version-copia"), this.#hora());
    else return this.#negar(r);
    this.#conexion = "en_linea";
    return true;
  }

  #negar(r) {
    const motivo = NEGATIVA[r.json?.error];
    if (!motivo) throw new RespuestaRara(`respuesta ${r.codigo}`);
    const persona = this.#persona;
    if (persona && motivo === "sin_sesion") this.#base.cerrarPersona(persona);
    if (persona && (motivo === "sin_permiso" || motivo === "equipo_retirado")) this.#base.borrarCopia(persona);
    this.#conexion = motivo;
    return false;
  }

  /** Sube lo pendiente en orden. Devuelve si algo entró. */
  async #subir() {
    const persona = this.#persona;
    const cola = await this.#base.cola(persona);
    // La factura de un proveedor anotado aquí espera a que él entre: antes, el portal no lo conocería.
    const sinSubir = new Set(cola.filter((o) => o.tipo === "proveedor" && o.estado !== "subida").map((o) => o.id));
    const pendientes = cola.filter((o) => o.estado === "pendiente" && !sinSubir.has(o.datos.proveedor));
    let entro = false;
    let proveedor = false;
    for (let i = 0; i < pendientes.length; i += LOTE) {
      // Se vuelve a leer: mientras subía el lote anterior alguien pudo corregir o descartar algo de este.
      const ids = new Set(pendientes.slice(i, i + LOTE).map((o) => o.id));
      const cola = await this.#base.cola(persona);
      const lote = cola.filter((o) => ids.has(o.id) && o.estado === "pendiente");
      if (!lote.length) continue;
      for (const o of lote) this.#enviando.add(o.id);
      this.#cambio();
      const listas = [];
      for (const o of lote) {
        const foto = await this.#subirFoto(persona, o);
        if (foto.negada) return this.#negar(foto.negada);
        if (foto.error) {
          const { estado: _e, incluida: _i, ...op } = o;
          await this.#base.cambiar(persona, { ...op, error: foto.error }, "atencion", this.#ahora());
          this.#enviando.delete(o.id);
        } else listas.push(o);
      }
      if (!listas.length) continue;
      const r = await this.#pedir("/api/escritorio/operaciones", {
        metodo: "POST",
        cuerpo: { usuarioId: persona, operaciones: listas.map(({ id, tipo, datos, registradaEn }) => ({ id, tipo, datos, registradaEn })) },
      });
      // Entró otra persona entre la descarga y la subida: la próxima vuelta usará su copia y su cola.
      if (r.json?.error === "otra_persona") return false;
      if (r.codigo !== 200 || !Array.isArray(r.json?.respuestas)) return this.#negar(r);
      for (const respuesta of r.json.respuestas) {
        const previa = lote.find((o) => o.id === respuesta.id);
        if (!previa) continue;
        const { estado: _e, incluida: _i, ...op } = previa;
        if (respuesta.estado === "aplicada") {
          await this.#base.cambiar(persona, { ...op, error: undefined, resultado: respuesta.resultado, distinta: respuesta.distinta }, "subida", this.#ahora());
          entro = true;
          proveedor ||= op.tipo === "proveedor";
        } else if (respuesta.estado === "rechazada") {
          this.#fotos.delete(op.datos.adjunto?.sha256);
          await this.#base.cambiar(persona, { ...op, error: respuesta.error }, "atencion", this.#ahora());
        } else {
          const intentos = (op.intentos ?? 0) + 1;
          await this.#base.cambiar(persona, { ...op, intentos, ...(intentos >= INTENTOS && { error: "error" }) }, intentos >= INTENTOS ? "atencion" : "pendiente", this.#ahora());
        }
        this.#enviando.delete(op.id);
      }
      this.#cambio();
    }
    if (proveedor) await this.#subir();
    return entro;
  }

  /** La foto va antes que su registro y sola. Si se corta, la vuelta siguiente la repite: el portal pisa los mismos bytes. */
  async #subirFoto(persona, { id, tipo, datos: { adjunto } }) {
    if (!adjunto || this.#fotos.has(adjunto.sha256)) return {};
    const bytes = await this.#base.adjunto(persona, id);
    if (!bytes) return { error: "foto_perdida" };
    const r = await this.#pedir("/api/escritorio/adjunto", { metodo: "POST", cabeceras: { "x-operacion": id, "x-operacion-tipo": tipo }, bytes });
    if (r.codigo === 200 && r.json?.sha256 === adjunto.sha256) {
      this.#fotos.add(adjunto.sha256);
      return {};
    }
    return r.codigo === 422 ? { error: r.json?.error ?? "foto_invalida" } : { negada: r };
  }
}
