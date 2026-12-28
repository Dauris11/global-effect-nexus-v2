import { claveDia } from "@/lib/fechas";
import { esEstadoEstudiante, FAMILIA_FIJA, GENEROS, llevaCuenta } from "@/lib/expedientes";
import { estaEnLaVega } from "@/lib/la-vega-geografia";
import { datosDeActivo, resolverCatalogo } from "@/server/universidades/catalogo-estudiante";

import type { ClienteSql } from "./cuenta-estudiante";
import { cedulaRepetida } from "./duplicado";

/**
 * El alta de un expediente, sin sesión ni pantalla: la usan `crearExpediente` y la confirmación de un expediente en
 * papel (`acciones-borradores.ts`), cada una con su puerta y dentro de SU transacción.
 */

/**
 * Lector de un campo de texto del formulario.
 *
 * Vacío devuelve `null` y no `""`: en la base son cosas distintas —una cadena
 * vacía es un dato que dice "no hay", `NULL` es "no se sabe"— y setenta campos
 * opcionales guardados como cadena vacía llenarían la ficha de datos falsos.
 *
 * Lo comparten el alta y la edición. Estaba escrito dentro de la edición y
 * duplicarlo en el alta era duplicar esa decisión, que es justo la que no puede
 * diferir entre las dos.
 */
export function lectorDeTexto(datos: FormData) {
  return (clave: string): string | null => {
    const valor = String(datos.get(clave) ?? "").trim();

    return valor ? valor : null;
  };
}

/** Lo mismo para los enteros. Lo que no sea número cuenta como ausente. */
export function lectorDeNumero(datos: FormData) {
  return (clave: string): number | null => {
    const valor = String(datos.get(clave) ?? "").trim();

    if (!valor) return null;

    const numero = Number(valor);

    return Number.isFinite(numero) ? Math.trunc(numero) : null;
  };
}

export type Alta = { nombre: string; estado: string; genero: string | null; grupo: number | null };

/** Lo que se comprueba antes de abrir la transacción. `null`: el formulario no se puede guardar. */
export function validarAlta(datos: FormData): Alta | null {
  const texto = lectorDeTexto(datos);
  const numero = lectorDeNumero(datos);
  // Se comprueba contra el ciclo en curso al guardar (`grupoPermitido`), para poder decirlo en vez de perderlo en silencio.
  const grupo = numero("grupo");

  const nombre = String(datos.get("nombre") ?? "").trim();

  // Lo único obligatorio, como promete el subtítulo del formulario: "solo el
  // nombre es obligatorio, el resto se completa con el tiempo".
  if (!nombre) return null;

  const estado = String(datos.get("estado") ?? "activo");
  const genero = texto("genero");

  if (!esEstadoEstudiante(estado)) {
    return null;
  }
  if (genero && !(GENEROS as readonly string[]).includes(genero)) {
    return null;
  }
  // El `max` del campo se salta fácil: nadie nace mañana.
  if ((texto("fecha_nacimiento") ?? "") > claveDia()) return null;

  return { nombre, estado, genero, grupo };
}

/**
 * `yaEstabaEnPapel`: a quien ya pertenece a la Fundación se le pasa el expediente aunque el papel no traiga universidad,
 * carrera, plan y matrícula. Es la ÚNICA vía que crea un activo sin esos datos, y sale en Inicio como incompleto. En el
 * alta normal siguen siendo obligatorios.
 */
export async function insertarExpediente(
  cliente: ClienteSql,
  datos: FormData,
  { nombre, estado, genero, grupo }: Alta,
  usuarioId: string,
  yaEstabaEnPapel = false,
): Promise<string> {
  const texto = lectorDeTexto(datos);
  const numero = lectorDeNumero(datos);
  const catalogo = await resolverCatalogo(cliente, datos);

  if (!catalogo) throw new Error("CATALOGO_INVALIDO");
  if (await cedulaRepetida(cliente, texto("cedula"))) throw new Error("CEDULA_REPETIDA");

  if (estado === "activo" && !yaEstabaEnPapel && !datosDeActivo(catalogo, texto("matricula"))) throw new Error("FALTAN_DATOS_UNIVERSIDAD");

  const fila = await cliente.query(
    `INSERT INTO estudiante (
       nombre, cedula, email, telefono, fecha_nacimiento, lugar_nacimiento,
       nacionalidad, genero, sexo_documento, religion, estado,
       programa, donde_estudia, universidad, fecha_ingreso,
       centro_educativo, director_centro, facilitador_habitudes,
       breve_historia_habitudes, amonestaciones, solicitudes_pendientes,
       envio_correo_patrocinador, asistio_reunion_mensual,
       notas_adicionales, grupo, universidad_id, carrera_id, pensum_id, matricula
     ) VALUES (
       $1, $2, $3, $4, $5::date, $6, $7, $8::genero, $9, $10,
       $11::estado_estudiante, $12, $13, $14,
       $15::date, $16, $17, $18, $19, $20, $21,
       coalesce($22, 'pendiente'), coalesce($23, 'no'), $24, $25,
       $26::uuid, $27::uuid, $28::uuid, $29
     )
     RETURNING id`,
    // Los dos `coalesce` de la sentencia repiten los DEFAULT de la 0005
    // ('pendiente' y 'no'). Un DEFAULT solo se aplica si la columna NO
    // aparece en el INSERT, y aquí aparecen las veinticuatro: sin el
    // `coalesce`, un formulario que no toque esos dos desplegables
    // guardaría NULL y la ficha enseñaría un hueco donde la base prometía
    // un valor.
    //
    // `tipo` no va: desde la 0047 su único valor es `becado` y lo pone el
    // DEFAULT de la columna.
    [
      nombre,
      texto("cedula"),
      texto("email"),
      texto("telefono"),
      texto("fecha_nacimiento"),
      texto("lugar_nacimiento"),
      texto("nacionalidad"),
      genero,
      texto("sexo_documento"),
      texto("religion"),
      estado,
      catalogo.carrera,
      texto("donde_estudia"),
      catalogo.siglas,
      texto("fecha_ingreso"),
      texto("centro_educativo"),
      texto("director_centro"),
      texto("facilitador_habitudes"),
      texto("breve_historia_habitudes"),
      texto("amonestaciones"),
      texto("solicitudes_pendientes"),
      texto("envio_correo_patrocinador"),
      texto("asistio_reunion_mensual"),
      texto("notas_adicionales"),
      grupo,
      catalogo.universidadId,
      catalogo.carreraId,
      catalogo.pensumId,
      texto("matricula"),
    ],
  );

  const id = fila.rows[0]?.id as string | undefined;

  if (!id) throw new Error("el expediente no devolvió id");

  await cliente.query(
    `INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, fecha_efectiva)
     VALUES ($1, NULL, $2::estado_estudiante, $3, $4::date)`,
    // Quien ya está dentro lo está desde su ingreso, no desde el día en que se pasó su ficha. De los demás no se sabe:
    // fechado hoy, taparía una validación registrada con fecha anterior.
    [id, estado, usuarioId, llevaCuenta(estado) ? (texto("fecha_ingreso") ?? claveDia()) : null],
  );

  const rawLat = datos.get("latitud");
  const rawLng = datos.get("longitud");
  const latitud = rawLat ? parseFloat(String(rawLat)) : null;
  const longitud = rawLng ? parseFloat(String(rawLng)) : null;

  if (latitud != null && longitud != null && !estaEnLaVega(latitud, longitud)) {
    throw new Error("UBICACION_FUERA_DE_LA_VEGA");
  }

  await cliente.query(
    `INSERT INTO perfil_vivienda (
       estudiante_id, con_quien_vive, por_que_vive_con_esa_persona,
       hermanos_cantidad, casa_propia, tipo_casa, bano_dentro,
       habitaciones, camas, quienes_duermen_cama, direccion, comunidad,
       ciudad_residencia, municipio, distrito_municipal, sector, calle,
       numero_casa, referencia_ubicacion, latitud, longitud
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
    [
      id,
      texto("con_quien_vive"),
      texto("por_que_vive_con_esa_persona"),
      numero("hermanos_cantidad") ?? 0,
      texto("casa_propia"),
      texto("tipo_casa"),
      texto("bano_dentro"),
      numero("habitaciones") ?? 0,
      numero("camas") ?? 0,
      texto("quienes_duermen_cama"),
      texto("direccion"),
      texto("comunidad"),
      texto("ciudad_residencia"),
      texto("municipio") || "Concepción de La Vega",
      texto("distrito_municipal"),
      texto("sector"),
      texto("calle"),
      texto("numero_casa"),
      texto("referencia_ubicacion"),
      latitud,
      longitud,
    ],
  );

  await cliente.query(
    `INSERT INTO perfil_salud (
       estudiante_id, enfermedades, alergias,
       contacto_emergencia_nombre, contacto_emergencia_telefono
     ) VALUES ($1, $2, $3, $4, $5)`,
    [
      id,
      texto("enfermedades"),
      texto("alergias"),
      texto("contacto_emergencia_nombre"),
      texto("contacto_emergencia_telefono"),
    ],
  );

  await cliente.query(
    `INSERT INTO perfil_socioeconomico (
       estudiante_id, historia_de_vida, situacion_familiar,
       situacion_economica, motivo_beca, metas_academicas
     ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      texto("historia_de_vida"),
      texto("situacion_familiar"),
      texto("situacion_economica"),
      texto("motivo_beca"),
      texto("metas_academicas"),
    ],
  );

  // Solo los bloques que traen nombre. Un familiar sin nombre es una fila
  // que después nadie puede identificar, y el formulario deja los cinco
  // bloques a la vista aunque se rellene uno.
  for (const parentesco of FAMILIA_FIJA) {
    const nombreFamiliar = texto(`${parentesco}_nombre`);
    if (!nombreFamiliar) continue;

    await cliente.query(
      `INSERT INTO familiar (estudiante_id, parentesco, nombre, edad, telefono, profesion)
       VALUES ($1, $2::parentesco, $3, $4, $5, $6)`,
      [
        id,
        parentesco,
        nombreFamiliar,
        numero(`${parentesco}_edad`),
        texto(`${parentesco}_telefono`),
        texto(`${parentesco}_profesion`),
      ],
    );
  }

  return id;
}
