# Informe del 28 de diciembre de 2026: seguridad, coherencia y diseño

Trabajo hecho sin supervisión durante la noche. Este archivo es público: no lleva claves, datos personales ni detalles de fallos abiertos.

## 1. Lo sensible en el repositorio

**Quitado de `main`** (sigue en el historial):

| Archivo | Qué se quitó |
|---|---|
| Extracto del banco (`Transactions-export…csv`) | El archivo entero; queda en `.gitignore` |
| `Catalogo Contable.xlsx` | Número de cuenta y nombre del autor en las propiedades |
| `docs/estado/pendientes.md` | Número de cuenta y nombres |
| `docs/estado/reunion-2026-12-20-…md`, `docs/historico/estado/pendientes-por-prioridad-…html` | Nombres de personas del equipo |
| `docs/historico/borrador-tesis-nov-2026.md`, dos `.docx` de `docs/tesis/fuentes` | Matrículas |
| `scripts/crear-admin-maestro.mjs`, `scripts/probar-gradua.mjs`, `scripts/probar-carga-calificaciones.mjs`, `src/lib/gradua.ts` | Correo personal, matrícula y nombre |

**Sigue a la vista:**

| Archivo | Qué | Por qué |
|---|---|---|
| `usuarios_prueba.txt`, `README.md`, `scripts/seed-usuarios.mjs`, `scripts/probar-webkit.mjs`, `db/seed.sql` | Cuentas y claves de prueba | Decisión del usuario: se quedan hasta la entrega |
| Migraciones `0135`, `0148`, `0154` y `0166` | Número de una cuenta bancaria | Ya aplicadas: no se editan sin su sí |
| Historial de git | Todo lo anterior | Limpiarlo reescribe el historial: espera su sí |
| Video de la portada | Personas reales, algún menor | Hay que confirmar que existe permiso para publicarlo |

Se buscaron claves de servicios en todas las versiones de todos los archivos de texto y no apareció ninguna.

