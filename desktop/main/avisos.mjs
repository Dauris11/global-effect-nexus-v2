/**
 * Los avisos del portal como notificaciones del sistema. La app pregunta cada minuto (y al volver a ella): Electron no tiene
 * el servicio push de los navegadores. Recuerda cuáles enseñó, así que ni se repiten al reabrir ni se pierden los que
 * llegaron con la app cerrada. Sin Electron, para poder probarlo.
 */
const SEPARACION = 8_000;
const RECORDAR = 300;
/** Más de estos a la vez (al volver de una noche cerrada) salen en uno solo. */
const SUELTOS = 3;

export class Avisos {
  #o;
  #ultima = 0;
  #enCurso = null;

  /** `mostrar(aviso | número)` y `insignia(sinLeer)`. */
  constructor({ base, pedir, mostrar, insignia, ahora = Date.now }) {
    this.#o = { base, pedir, mostrar, insignia, ahora };
  }

  mirar() {
    if (this.#enCurso) return this.#enCurso;
    if (this.#o.ahora() - this.#ultima < SEPARACION) return Promise.resolve();
    this.#ultima = this.#o.ahora();
    // Sin internet o sin sesión no hay nada que enseñar: se vuelve a preguntar en la siguiente.
    return (this.#enCurso = this.#preguntar().catch(() => {}).finally(() => (this.#enCurso = null)));
  }

  async #preguntar() {
    const { base, pedir, mostrar, insignia } = this.#o;
    const { codigo, json } = await pedir("/api/escritorio/avisos");
    if (codigo === 401) insignia(0);
    if (codigo !== 200 || !json) return;
    const clave = `avisos:${json.usuarioId}`;
    const antes = base.ajuste(clave);
    const vistos = antes ? JSON.parse(antes) : [];
    const nuevos = json.avisos.filter((a) => !vistos.includes(a.id));
    insignia(json.sinLeer);
    if (antes && !nuevos.length) return;
    // Antes de enseñarlos: si algo fallara al mostrarlos, repetirlos cada minuto sería peor.
    base.ponerAjuste(clave, JSON.stringify([...nuevos.map((a) => a.id), ...vistos].slice(0, RECORDAR)));
    // La primera vez en este equipo, lo que ya estaba en la campana no es nuevo.
    if (!antes) return;
    if (nuevos.length > SUELTOS) mostrar(nuevos.length);
    else for (const a of nuevos.reverse()) mostrar(a);
  }
}
