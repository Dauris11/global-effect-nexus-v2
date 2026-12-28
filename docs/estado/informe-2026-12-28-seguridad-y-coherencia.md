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


## 2. Seguridad del portal

Se revisaron las acciones, las rutas, las páginas, la base y el almacenamiento. **Ya estaba bien:** todas las tablas con la seguridad por fila activa y sin acceso directo desde fuera, archivos privados con enlace que vence, consultas sin texto interpolado, dependencias sin fallos conocidos (`npm audit`), y tareas automáticas y avisos de terceros con firma.

**Corregido:**

- **Acceso.** Topes de intentos también por cuenta y por dirección, no solo por la pareja; la recuperación de contraseña no puede llenarle el buzón a nadie; el código del segundo paso cuenta cada intento aunque lleguen varios a la vez, tiene un tope por hora y avisa a la persona.
- **Ver o cambiar lo de otro.** Un docente solo convoca a sus estudiantes y solo baja la lista de sus clases; una tarea a la vista de todos solo la mueve quien la tiene o quien gestiona tareas; nadie audita su propia visita si hay otra persona que pueda.
- **Pantallas por dirección.** Los reportes académicos, los períodos, las clases y los materiales de la institución ya no los abre un estudiante.
- **«Ver como».** Tampoco escribe con un formulario ni gasta IA a nombre de otro, y las descargas quedan a nombre de quien las hizo.
- **Lo público.** El seguimiento de la guagua no dice quién maneja ni lo que escribió; las fotos de estudiantes se vuelven a dibujar y salen sin los datos del teléfono.
- **Código sin uso** con acceso al servidor: borrado.
- **Lecturas con IA.** Cada persona tiene un tope de documentos por día (Configuración › Parámetros), para que una cuenta tomada no gaste el presupuesto de todos.
- **Bitácora contable.** Con «Ver como», queda el nombre de quien miró de verdad.
- **Conexión con la base.** Va cifrada; para que además verifique el certificado falta poner el de Supabase en la variable `DATABASE_CA` (el código ya lo usa).

Pruebas: `probar-alcance-bd.ts` (nueva), `probar-segundo-paso-bd.ts` (ampliada) y la verificación completa.

## 3. Situación del estudiante y patrocinio

Antes había siete sitios que cambiaban la situación, cada uno a su manera. Ahora todos usan el mismo camino: piden motivo al salir o al volver a una etapa anterior, dejan historial, ajustan la cuenta y revisan el patrocinio. La beca directa por excepción sigue valiendo.

El patrocinio de un suspendido espera al dueño en Patrocinadores › Por decidir, con la explicación de qué pasa en cada caso. También están ahí los que quedaron abiertos de antes; ninguno se cerró. La regla se cambia por situación en Configuración › Parámetros, y solo la ve un dueño.

Pruebas: `probar-situacion-y-patrocinio-bd.ts` (nueva), `probar-coherencia-fundacion-bd.ts` y `probar-registro-grupo-bd.ts`.

## 4. Notas de 360, funciones por persona y cartas

- **Nota final ya cerrada de Global Effect 360.** Administración la cambia solo con un motivo, que queda en la auditoría, y el docente de la clase recibe un aviso. El docente corrige la suya sin motivo. Fuera de la clase no se puede aprobar por debajo de la nota mínima configurada.
- **Asistencia a las clases de 360** en el seguimiento del estudiante: fue, llegó tarde, faltó o no respondió al pasar lista. Una clase en la que nadie pasó lista no cuenta para nadie.
- **Otras funciones**, en los permisos de cada persona: un botón habilita a un profesor de Habitudes para dar 360, a un docente como profesor de Habitudes, o a alguien para las cartas. «Dejar solo esto» deja la cuenta únicamente con las cartas, sus reuniones y Elly.
- **Cartas a patrocinadores** con cuatro permisos propios (ver, corregir, revisar, aprobar). Quien ya podía llevarlas las sigue llevando (migración `0251`, solo añade).
- **Sin cambios:** Administración no se toca a sí misma, ni a dueños, developer o contables; lo contable y lo técnico siguen cerrados.
- El reparto de fábrica del código no coincidía con el de la base en dos roles; se igualó a lo que ya mandaba la base, así que nadie gana ni pierde nada.

Prueba: `probar-nota-y-funciones-bd.ts` (nueva). Además, las pruebas de acciones ahora comprueban de verdad el permiso de cada puerta; antes lo daban por bueno. Y `probar-menu-por-permisos.ts` exige que cada función dada a una persona se vea en su menú y que su Inicio no ofrezca lo que no puede abrir.
