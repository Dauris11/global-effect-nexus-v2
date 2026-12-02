-- 0165_nomina_configuracion.sql
-- Nómina, Etapa #1 (Configuración).
--
-- Las tasas de la TSS y la escala del ISR NO se duplican aquí: siguen en
-- `contabilidad.parametro` (claves `tss.*` e `isr.escala`, con vigencias), que es
-- lo que ya lee el cálculo de nómina. La pantalla de Nómina > Configuración las
-- edita en ese mismo sitio.
--
-- Nuevo:
-- 1) `contabilidad.nomina_tipo`: los tipos de nómina del sistema (Normal y
--    Pascual) con sus parámetros básicos. Sin cuentas contables: los asientos de
--    nómina se arman con los códigos de transacción NOM_* que se configuran en
--    Configuración contable (regla 18), así que aquí no hay nada que enlazar.
--    Correspondencia con `contabilidad.nomina.periodo_tipo` para la Etapa #2:
--      normal  → mensual | primera_quincena | segunda_quincena (según frecuencia)
--      pascual → regalia_pascual
-- 2) Escala ISR 2026 con la tabla de referencia de la Fundación. Cada tramo
--    guarda además `excedente_desde` (desde dónde se cobra el excedente); el
--    cálculo actual sigue usando `desde`, `tasa` (fracción) y `cuota_fija`.

DO $migracion$
DECLARE
  v_actor_id text;
BEGIN
  IF COALESCE(NULLIF(current_setting('app.usuario_id', true), ''), '') = '' THEN
    SELECT id::text INTO v_actor_id
      FROM public.usuario
     ORDER BY (email = 'sistema@globaleffect.org') DESC,
              (email = 'admin@globaleffect.org') DESC,
              id ASC
     LIMIT 1;
    PERFORM set_config('app.usuario_id', COALESCE(v_actor_id, '00000000-0000-0000-0000-000000000000'), true);
  END IF;
END
$migracion$;

CREATE TABLE IF NOT EXISTS contabilidad.nomina_tipo (
  codigo          text PRIMARY KEY CHECK (codigo IN ('normal', 'pascual')),
  activo          boolean NOT NULL DEFAULT true,
  -- Solo Normal: cada cuánto se paga.
  frecuencia      text CHECK (frecuencia IN ('mensual', 'quincenal')),
  -- Solo Pascual: mes de pago y día límite (Código de Trabajo, art. 219: a más
  -- tardar el 20 de diciembre).
  mes_pago        smallint CHECK (mes_pago BETWEEN 1 AND 12),
  dia_limite_pago smallint CHECK (dia_limite_pago BETWEEN 1 AND 31),
  actualizado_por uuid REFERENCES public.usuario(id),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nomina_tipo_campos CHECK (
    (codigo = 'normal'  AND frecuencia IS NOT NULL AND mes_pago IS NULL AND dia_limite_pago IS NULL)
    OR
    (codigo = 'pascual' AND frecuencia IS NULL AND mes_pago IS NOT NULL AND dia_limite_pago IS NOT NULL)
  )
);

COMMENT ON TABLE contabilidad.nomina_tipo IS
  'Tipos de nómina (Normal, Pascual) y sus parámetros básicos. Sin cuentas: los asientos usan los códigos NOM_*.';

-- Cada cambio de configuración queda en la bitácora contable, como los parámetros.
DROP TRIGGER IF EXISTS tg_bitacora_contabilidad_nomina_tipo ON contabilidad.nomina_tipo;
CREATE TRIGGER tg_bitacora_contabilidad_nomina_tipo
  AFTER INSERT OR UPDATE OR DELETE ON contabilidad.nomina_tipo
  FOR EACH ROW EXECUTE FUNCTION contabilidad._fn_bitacora();

INSERT INTO contabilidad.nomina_tipo (codigo, activo, frecuencia, mes_pago, dia_limite_pago)
VALUES
  ('normal',  true, 'mensual', NULL, NULL),
  ('pascual', true, NULL,      12,   20)
ON CONFLICT (codigo) DO NOTHING;

-- Escala 2026: la fila existente se actualiza en su sitio (es la misma vigencia).
-- La de 2027 (Ley 30-26) no se toca.
UPDATE contabilidad.parametro
   SET valor = jsonb_build_object(
         'anio', 2026,
         'tramos', jsonb_build_array(
           jsonb_build_object('desde', 0,         'hasta', 416220.01, 'tasa', 0,    'cuota_fija', 0,        'excedente_desde', 0),
           jsonb_build_object('desde', 416220.01, 'hasta', 624329.01, 'tasa', 0.15, 'cuota_fija', 0,        'excedente_desde', 416220.01),
           jsonb_build_object('desde', 624329.01, 'hasta', 867123.00, 'tasa', 0.20, 'cuota_fija', 31216.00, 'excedente_desde', 624329.01),
           jsonb_build_object('desde', 867123.01, 'hasta', NULL,      'tasa', 0.25, 'cuota_fija', 79776.00, 'excedente_desde', 867123.01)
         )
       ),
       fuente = 'Tabla de referencia de la Fundación — Escala ISR 2026',
       nota = 'Escala anual del ISR de personas físicas 2026 en DOP (Nómina > Configuración).'
 WHERE clave = 'isr.escala'
   AND vigente_desde = DATE '2026-01-01';
