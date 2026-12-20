-- Buscador por nombre que busca al inicio de cada palabra (reunión del 20 dic 2026).
--
-- Antes la lista de expedientes buscaba `nombre ILIKE '%texto%'` y además en la
-- carrera y la universidad: «As» traía a quien tuviera «as» en cualquier parte
-- (Fernando por «Sistemas»). Ahora cada palabra escrita tiene que ser el COMIENZO
-- de alguna palabra del nombre, en cualquier orden: «luis per» y «perata luis»
-- encuentran a Luis Miguel Perata; «ash» ya no encuentra a nadie que no tenga una
-- palabra que empiece por «ash». Sin acentos ni mayúsculas, porque así se teclea.

-- Minúsculas y sin tildes. `translate` y no la extensión unaccent: no está
-- instalada en la base compartida y para el español basta con estas letras.
CREATE OR REPLACE FUNCTION normalizar_busqueda(texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT translate(lower(coalesce(texto, '')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc')
$$;

-- Verdadero si cada palabra de `busqueda` empieza alguna palabra de `nombre`.
-- Una búsqueda vacía o nula no filtra. Los comodines de LIKE (`%`, `_`, `\`) que
-- escriba la persona se escapan: se buscan como letras, no como patrón.
CREATE OR REPLACE FUNCTION coincide_nombre(nombre text, busqueda text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT NOT EXISTS (
    SELECT 1
      FROM regexp_split_to_table(btrim(normalizar_busqueda(busqueda)), '\s+') AS palabra
     WHERE palabra <> ''
       AND NOT (' ' || regexp_replace(normalizar_busqueda(nombre), '[\s\-]+', ' ', 'g'))
               LIKE '% ' || replace(replace(replace(palabra, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  )
$$;
