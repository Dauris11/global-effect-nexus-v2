-- 0153_presupuesto_etapa1.sql
-- Limpieza previa total del módulo de Presupuesto antiguo y construcción desde
-- cero de la Etapa #1 del módulo de Presupuesto (Configuración contable de
-- tipos de presupuesto, Presupuesto General, Presupuestos Gasto/Ingreso con
-- inmutabilidad, y Presupuesto Mensual de 12 meses con bloqueo tras primer guardado).

-- 0) Limpieza previa total de tablas antiguas de presupuesto
DROP TABLE IF EXISTS contabilidad.presupuesto_linea CASCADE;
DROP TABLE IF EXISTS contabilidad.presupuesto CASCADE;

-- 1) Tipos / áreas de presupuesto configurados en Contabilidad
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto_tipo (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria      text NOT NULL CHECK (categoria IN ('gasto', 'ingreso')),
  nombre         text NOT NULL CHECK (length(trim(nombre)) >= 2 AND length(trim(nombre)) <= 120),
  activo         boolean NOT NULL DEFAULT true,
  orden          integer NOT NULL DEFAULT 0,
  creado_por     uuid REFERENCES public.usuario(id),
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_presupuesto_tipo_cat_nombre
  ON contabilidad.presupuesto_tipo (categoria, lower(trim(nombre)));

-- 2) Cuentas contables asignadas a cada tipo de presupuesto (1 o varias)
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto_tipo_cuenta (
  tipo_id   uuid NOT NULL REFERENCES contabilidad.presupuesto_tipo(id) ON DELETE CASCADE,
  cuenta_id uuid NOT NULL REFERENCES contabilidad.cuenta_contable(id),
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tipo_id, cuenta_id)
);

CREATE INDEX IF NOT EXISTS ix_presupuesto_tipo_cuenta_cuenta
  ON contabilidad.presupuesto_tipo_cuenta (cuenta_id);

-- 3) Presupuesto general (jerarquía superior: Título + Año, inmutable)
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto_general (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo     text NOT NULL CHECK (length(trim(titulo)) >= 2 AND length(trim(titulo)) <= 160),
  anio       integer NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  creado_por uuid NOT NULL REFERENCES public.usuario(id),
  creado_en  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_presupuesto_general_anio
  ON contabilidad.presupuesto_general (anio DESC, creado_en DESC);

-- 4) Presupuesto específico dentro de un Presupuesto general
--    Máximo UNO de 'gasto' y UNO de 'ingreso' por presupuesto general; inmutable.
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  presupuesto_general_id uuid NOT NULL REFERENCES contabilidad.presupuesto_general(id),
  tipo                   text NOT NULL CHECK (tipo IN ('gasto', 'ingreso')),
  creado_por             uuid NOT NULL REFERENCES public.usuario(id),
  creado_en              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_presupuesto_general_tipo UNIQUE (presupuesto_general_id, tipo)
);

-- 5) Estado de bloqueo por área (tipo) dentro de un presupuesto tras primer guardado
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto_area_estado (
  presupuesto_id uuid NOT NULL REFERENCES contabilidad.presupuesto(id),
  tipo_id        uuid NOT NULL REFERENCES contabilidad.presupuesto_tipo(id),
  bloqueado      boolean NOT NULL DEFAULT false,
  guardado_por   uuid REFERENCES public.usuario(id),
  guardado_en    timestamptz,
  PRIMARY KEY (presupuesto_id, tipo_id)
);

-- 6) Montos presupuestados por mes (1 = Enero .. 12 = Diciembre)
CREATE TABLE IF NOT EXISTS contabilidad.presupuesto_mensual (
  presupuesto_id uuid NOT NULL REFERENCES contabilidad.presupuesto(id),
  tipo_id        uuid NOT NULL REFERENCES contabilidad.presupuesto_tipo(id),
  mes            smallint NOT NULL CHECK (mes BETWEEN 1 AND 12),
  presupuestado  numeric(14,2) NOT NULL DEFAULT 0 CHECK (presupuestado >= 0),
  PRIMARY KEY (presupuesto_id, tipo_id, mes)
);

-- 7) Reglas duras de inmutabilidad en base de datos

-- 7a) Prohibir eliminar presupuestos generales o presupuestos una vez creados
CREATE OR REPLACE FUNCTION contabilidad._fn_presupuesto_no_borrar()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  RAISE EXCEPTION 'contabilidad: un presupuesto no se puede eliminar una vez creado.';
END;
$fn$;

DROP TRIGGER IF EXISTS tg_no_borrar_presupuesto_general ON contabilidad.presupuesto_general;
CREATE TRIGGER tg_no_borrar_presupuesto_general
  BEFORE DELETE ON contabilidad.presupuesto_general
  FOR EACH ROW EXECUTE FUNCTION contabilidad._fn_presupuesto_no_borrar();

DROP TRIGGER IF EXISTS tg_no_borrar_presupuesto ON contabilidad.presupuesto;
CREATE TRIGGER tg_no_borrar_presupuesto
  BEFORE DELETE ON contabilidad.presupuesto
  FOR EACH ROW EXECUTE FUNCTION contabilidad._fn_presupuesto_no_borrar();

-- 7b) Prohibir modificar los montos presupuestados mensuales una vez bloqueados tras primer guardado
CREATE OR REPLACE FUNCTION contabilidad._fn_presupuesto_mensual_bloqueado()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_presupuesto_id uuid;
  v_tipo_id        uuid;
  v_bloqueado      boolean;
BEGIN
  v_presupuesto_id := COALESCE(NEW.presupuesto_id, OLD.presupuesto_id);
  v_tipo_id := COALESCE(NEW.tipo_id, OLD.tipo_id);

  SELECT bloqueado INTO v_bloqueado
    FROM contabilidad.presupuesto_area_estado
   WHERE presupuesto_id = v_presupuesto_id
     AND tipo_id = v_tipo_id;

  IF COALESCE(v_bloqueado, false) THEN
    RAISE EXCEPTION 'contabilidad: el presupuesto mensual de esta área ya fue guardado y quedó bloqueado.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS tg_bloquear_presupuesto_mensual ON contabilidad.presupuesto_mensual;
CREATE TRIGGER tg_bloquear_presupuesto_mensual
  BEFORE INSERT OR UPDATE OR DELETE ON contabilidad.presupuesto_mensual
  FOR EACH ROW EXECUTE FUNCTION contabilidad._fn_presupuesto_mensual_bloqueado();
