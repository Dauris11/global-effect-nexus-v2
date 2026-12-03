-- 0179_habitudes_horario_clases.sql
-- Horario semanal de los profesores de Habitudes, períodos sin clases y evidencia por clase.
--
-- La Fundación quiere saber, en cada bloque de clase, si el profesor está en el liceo y
-- que suba la evidencia de ESA clase. Hasta ahora solo existía la visita suelta
-- (`habitudes_visita_evidencia`) sin días ni horas.

-- 1. Bloques del horario: un liceo, un día de la semana (ISO: lunes = 1) y un rango de horas.
--    Se desactivan en vez de borrarse: la evidencia de una clase apunta a su bloque y el
--    director tiene que poder ver qué horario tenía el profesor ese día.
CREATE TABLE IF NOT EXISTS public.habitudes_horario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profesor_id UUID NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
    liceo_id UUID NOT NULL REFERENCES public.habitudes_liceo(id) ON DELETE RESTRICT,
    dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true,
    creado_por UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_habitudes_horario_rango CHECK (hora_fin > hora_inicio)
);

CREATE INDEX IF NOT EXISTS idx_habitudes_horario_profesor
    ON public.habitudes_horario (profesor_id, dia_semana) WHERE activo;
CREATE INDEX IF NOT EXISTS idx_habitudes_horario_dia
    ON public.habitudes_horario (dia_semana) WHERE activo;

-- 2. Períodos sin clases (entre cuatrimestres, feriados, vacaciones). `profesor_id` nulo
--    = vale para todos: lo pone la dirección cuando el calendario escolar cierra para todos.
CREATE TABLE IF NOT EXISTS public.habitudes_periodo_sin_clases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profesor_id UUID REFERENCES public.usuario(id) ON DELETE CASCADE,
    desde DATE NOT NULL,
    hasta DATE NOT NULL,
    motivo TEXT,
    creado_por UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_habitudes_periodo_rango CHECK (hasta >= desde)
);

CREATE INDEX IF NOT EXISTS idx_habitudes_periodo_fechas
    ON public.habitudes_periodo_sin_clases (desde, hasta);

-- 3. La evidencia de una clase ES una visita al liceo: misma galería, misma auditoría y mismo
--    reporte de impacto. Por eso no se crea una tabla paralela; se agregan columnas nulas que
--    solo llena la marca de clase. `distancia_m` y `en_liceo` los calcula el SERVIDOR con las
--    coordenadas del liceo; `en_liceo` queda nulo si el liceo aún no tiene ubicación (no se
--    puede afirmar que estaba fuera).
ALTER TABLE public.habitudes_visita_evidencia
    ADD COLUMN IF NOT EXISTS horario_id UUID REFERENCES public.habitudes_horario(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS hora_registro TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS distancia_m INTEGER,
    ADD COLUMN IF NOT EXISTS en_liceo BOOLEAN;

-- Una marca por bloque y día: una segunda subida de la misma clase agrega fotos a la misma fila.
CREATE UNIQUE INDEX IF NOT EXISTS uq_habitudes_visita_horario_fecha
    ON public.habitudes_visita_evidencia (horario_id, fecha_visita)
    WHERE horario_id IS NOT NULL;
