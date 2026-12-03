/**
 * De dónde sale la foto de una persona en cualquier consulta (pedido de la
 * Fundación, 3 dic 2026: la foto junto a cada nombre).
 *
 * Son fragmentos de SQL y no valores: lo que se interpola es un ALIAS de tabla
 * o una expresión escrita en el código, nunca algo que venga del usuario. Todos
 * devuelven la RUTA del bucket `avatares`; la URL se arma con `urlDeAvatar` al
 * mapear la fila, porque depende de la variable de entorno y no se guarda.
 */

/**
 * Foto de una cuenta. Si la cuenta es de un estudiante que no subió foto en su
 * perfil, se usa la de su expediente: es la misma persona.
 */
export const fotoDeUsuario = (alias: string) =>
  `COALESCE(${alias}.foto_url,
            (SELECT fe.foto_url FROM estudiante fe
              WHERE fe.usuario_id = ${alias}.id AND fe.foto_url IS NOT NULL
              LIMIT 1))`;

/**
 * Foto de un estudiante: la del expediente manda (la sube la Fundación, es la
 * oficial); si no hay, la de su cuenta del portal.
 */
export const fotoDeEstudiante = (alias: string) =>
  `COALESCE(${alias}.foto_url,
            (SELECT fu.foto_url FROM usuario fu WHERE fu.id = ${alias}.usuario_id))`;

/**
 * Foto para un campo que guarda el NOMBRE en texto y no un id (p. ej.
 * `proyecto.responsable`). Se busca una cuenta con ese nombre exacto, sin
 * distinguir mayúsculas; si hay homónimos gana la activa, y si no hay ninguna
 * el componente pinta el avatar por defecto. Es una aproximación honesta: un
 * nombre escrito distinto no encuentra foto, pero nunca pone la cara de otro
 * con un nombre parecido.
 */
export const fotoPorNombre = (expresion: string) =>
  `(SELECT fn.foto_url FROM usuario fn
     WHERE lower(btrim(fn.nombre)) = lower(btrim(${expresion}))
       AND fn.foto_url IS NOT NULL
     ORDER BY fn.activo DESC
     LIMIT 1)`;
