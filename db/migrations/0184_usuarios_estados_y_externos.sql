-- ============================================================
-- 0184_usuarios_estados_y_externos.sql
-- Configuración › Usuarios (3 dic 2026): estados de cuenta y estudiantes externos.
--
-- 1. Suspensión con motivo, quién y cuándo. Suspender ES `activo = false`: así el login
--    (`obtenerUsuarioActual`), el trigger `proteger_ultimo_owner` y `validarCambioDeCuenta`
--    siguen funcionando sin otra bandera que alguien olvide revisar. Estas columnas solo
--    dicen por qué; al reactivar se vacían.
-- 2. «Sin uso» NO se guarda: se deriva del último acceso (Auth) y de la última acción en
--    `audit_log`. El índice es para ese máximo por persona.
-- 3. Estudiante externo: quien toma clases de Global Effect 360 sin ser becado. Necesita
--    fila en `estudiante` porque `inscripcion` y las entregas van por `estudiante_id`; el
--    tipo `externo` lo deja fuera de becas, costos, patrocinios, comida, transporte y
--    servicio mensual. No resucita los cursos técnicos (0047): es 360, nada más.
-- 4. Permiso `beca.beneficios` (comida, transporte y servicio mensual del portal): lo trae
--    el rol estudiante; a un externo la sesión se lo niega sola (`src/lib/auth.ts`).
--
-- El valor nuevo del ENUM no se USA en este archivo: Postgres no deja usarlo dentro de la
-- misma transacción en la que se agrega.
-- ============================================================

ALTER TYPE tipo_estudiante ADD VALUE IF NOT EXISTS 'externo';

ALTER TABLE usuario
  ADD COLUMN IF NOT EXISTS suspendido_motivo TEXT,
  ADD COLUMN IF NOT EXISTS suspendido_por UUID REFERENCES usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS suspendido_en TIMESTAMPTZ;

COMMENT ON COLUMN usuario.suspendido_motivo IS
  'Por qué se suspendió la cuenta (activo = false). Se vacía al reactivarla.';

CREATE INDEX IF NOT EXISTS idx_audit_log_usuario_creado
  ON audit_log (usuario_id, created_at DESC);

INSERT INTO permiso (codigo, descripcion) VALUES
  ('beca.beneficios',
   'Comida, transporte y servicio mensual del portal del estudiante. Solo los becados: un estudiante externo de 360 no lo tiene.')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion;

INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
  FROM rol r
  JOIN permiso p ON p.codigo = 'beca.beneficios'
 WHERE r.nombre IN ('owner', 'developer', 'estudiante')
ON CONFLICT DO NOTHING;
