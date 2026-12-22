# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

## Tercera entrega: objetivos específicos, marco teórico y vulnerabilidad del sistema

Universidad Católica del Cibao (UCATECI) · ISC 109 Proyecto Integrador de Conocimientos

**Fuentes en el repositorio:** `docs/tesis/fuentes/guia-entregas.pdf` (guía oficial de la materia),
`docs/historico/borrador-tesis-nov-2026.md` (objetivo general de la segunda entrega), `CLAUDE.md`,
`docs/02-arquitectura-tecnica.md`, `docs/estado/bitacora-tesis.md`, `docs/estado/servicios-externos.md`,
`src/lib/auth.ts`, `src/lib/rbac.ts`, `src/lib/segundo-paso.ts`, `src/lib/db.ts`, `src/lib/auditoria.ts`,
`src/lib/frecuencia.ts`, `src/lib/ia.ts`, `src/lib/modelo-ia.ts`, `src/lib/ia-seguridad.ts`, `src/lib/solicitudes.ts`,
`src/server/ia/` (`motor.ts`, `aprobaciones.ts`, `cadena.ts`, `conocimiento.ts`, `ocr.ts`, `voz.ts`),
`src/components/ia/use-voz.ts`, `src/proxy.ts`, `next.config.mjs`, `scripts/probar-seguridad.ts` (`npm run audit:seguridad`),
`scripts/probar-ia-seguridad.mjs`, `scripts/probar-elly-ai.ts`, `scripts/probar-menu-por-permisos.ts` y las migraciones
`db/migrations/0002`, `0033`, `0035`, `0046`, `0144` y `0176`, entre otras citadas en el texto. Los conteos de tablas
salen del catálogo de la base de datos real (ver el anexo `anexo-diccionario-de-datos.md`).

---

## 1. Objetivos específicos

### 1.1 Objetivo general de referencia

Los objetivos específicos de esta entrega desglosan el objetivo general formulado en la segunda entrega:

> Diseñar, desarrollar e implementar el sistema web inteligente de planificación de recursos empresariales (ERP) y
> gestión académica «Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global
> Effect», sustentado en una arquitectura Next.js 16 y PostgreSQL 17 sin intermediación de ORM, con control de
> acceso basado en roles (RBAC), módulo de contabilidad formal homologado a la normativa de la DGII, trazabilidad
> física de activos mediante códigos QR y herramientas colaborativas de docencia y productividad, con el propósito
> de centralizar las operaciones de la Fundación Global Effect, blindar la rendición de cuentas financiera y
> optimizar el acompañamiento integral de los beneficiarios en La Vega, República Dominicana.

Cada objetivo específico responde a la guía de la materia: es medible, tiene un plazo dentro del calendario del
proyecto (julio de 2026 a enero de 2027), es realista con los recursos disponibles (dos sustentantes y servicios en
la nube con planes gratuitos o de bajo costo), se apoya en un módulo real del Portal GlobalEffect y deja un indicador
que puede comprobarse en el repositorio o en la base de datos.

### 1.2 Enunciado de los objetivos

**OE1. Modelo de datos relacional.** Diseñar e implementar, a más tardar al cierre del proyecto (enero de 2027), el
modelo de datos del sistema en PostgreSQL 17 mediante migraciones SQL versionadas e idempotentes, de modo que el
100 % de las tablas del esquema `public` (125 al momento de esta entrega) y del esquema `contabilidad` (82) tengan
llaves primarias, integridad referencial declarada y descripción en el diccionario de datos.

**OE2. Control de acceso y autenticación.** Implementar, antes de la fase de pruebas de aceptación, un control de
acceso basado en roles con nueve roles (`owner`, `developer`, `admin`, `docente`, `estudiante`, `contabilidad`,
`habitudes`, `dir_habitudes` y `chofer`), un catálogo de permisos con forma `modulo.accion` y excepciones por
persona, y la verificación en dos pasos para los roles `owner`, `developer` y `contabilidad`, de forma que el
guardián automático `npm run audit:seguridad` encuentre cero acciones de servidor, páginas o rutas sin puerta de
autorización.

**OE3. Gestión del expediente y del seguimiento académico.** Desarrollar, dentro de la fase de desarrollo
(sprints S2 a S11), el expediente administrativo del becado y su seguimiento académico (universidad, carrera,
pénsum, historial de calificaciones, índice y alertas, programa Global Effect 360, aula virtual con tareas, entregas
y exámenes, y asistencia), de modo que el 100 % de los estudiantes activos tengan su expediente y su historial
consultables desde el portal según su rol.

**OE4. Programa Habitudes y reclutamiento.** Implementar, dentro de la misma fase, la gestión del programa
Habitudes en liceos públicos (liceos, profesores asignados, horario, recursos compartidos y evidencias de visitas)
y el recorrido del reclutado hasta becado activo, de forma que cada estudiante reclutado quede ligado a su liceo y a
la persona que lo reclutó, y cada cambio de etapa del expediente quede registrado con fecha, autor y motivo.

**OE5. Contabilidad formal y rendición de cuentas.** Construir, antes del cierre del proyecto, el módulo de
contabilidad con el catálogo de 137 cuentas de la Fundación, asientos automáticos generados por códigos de
transacción, cajas con arqueo, conciliación bancaria, nómina, presupuesto y los archivos de los formatos 606 y 607
de la DGII, de manera que ningún registro contable pueda borrarse (solo anularse con motivo) y que la bitácora
contable permita verificar su integridad mediante una cadena de hash SHA-256.

**OE6. Operaciones institucionales.** Implementar, dentro de la fase de desarrollo, los procesos operativos de la
Fundación: proyectos y tareas con diagrama de Gantt, agenda de reuniones y eventos, solicitudes con flujo de
aprobación y separación de funciones, rendición de gastos, inventario de activos con código QR, transporte para las
cinco zonas que lo usan (Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo) con seguimiento GPS y la inscripción
diaria al comedor, con una entrada única (`/inicio`) que muestre a cada persona lo que le toca según su rol y sus
responsabilidades.

**OE7. Asistente inteligente Elly AI.** Integrar, antes de la fase de pruebas de aceptación, el asistente Elly AI
con agentes por rol, herramientas sujetas a los mismos permisos que las pantallas, aprobación humana obligatoria de
toda escritura, registro encadenado de sus acciones, lectura de documentos (OCR) con nivel de confianza visible,
entrevista de ingreso por voz y síntesis de voz, de forma que el 100 % de las acciones de escritura del asistente
pasen por una propuesta aprobada por una persona y que las pruebas automáticas de seguridad del asistente
(`scripts/probar-ia-seguridad.mjs` y `scripts/probar-elly-ai.ts`) se ejecuten sin fallos.

**OE8. Calidad, internacionalización y accesibilidad.** Asegurar, de forma continua hasta la entrega final, que la
interfaz esté disponible en español e inglés con diccionarios simétricos (`npm run i18n:check` sin diferencias),
que respete la identidad visual de la Fundación (`npm run audit:ui` sin hallazgos) y las pautas de accesibilidad
del proyecto (objetivos táctiles de al menos 44 px, foco visible, navegación con `aria-current`), y validar el
sistema con usuarios reales de la Fundación en pruebas de aceptación con
[Dato a completar por el autor: número de usuarios y roles que participaron en las pruebas de aceptación].

### 1.3 Relación de los objetivos con el objetivo general, los módulos y los indicadores

| Objetivo | Parte del objetivo general que atiende | Módulos del Portal GlobalEffect | Indicador verificable | Plazo |
|---|---|---|---|---|
| OE1 | «PostgreSQL 17 sin intermediación de ORM» | Todos (capa de datos `src/lib/db.ts`, `db/migrations/`) | 100 % de las tablas con PK y descripción en el anexo del diccionario; `npm run db:migrate` idempotente | Enero de 2027 |
| OE2 | «control de acceso basado en roles (RBAC)» | Usuarios, Configuración, Mi perfil | `npm run audit:seguridad` sin hallazgos; `npx tsx scripts/probar-menu-por-permisos.ts` sin entradas de menú sin permiso declarado | Antes de las pruebas de aceptación |
| OE3 | «optimizar el acompañamiento integral de los beneficiarios» | Estudiantes, Expedientes, Académico, Global Effect 360, Aula virtual, Exámenes | Porcentaje de estudiantes activos con expediente e historial completos: [Dato a completar por el autor: porcentaje medido en producción] | Sprints S2 a S11 |
| OE4 | «herramientas colaborativas de docencia» | Habitudes, Reclutamiento | Cada reclutado con liceo y reclutador; cada cambio de etapa en `estudiante_etapa` | Sprints S2 a S11 |
| OE5 | «contabilidad formal homologado a la normativa de la DGII», «blindar la rendición de cuentas» | Contabilidad (esquema `contabilidad`) | 137 cuentas del catálogo cargadas; función de verificación de la bitácora sin eslabones rotos; archivos 606 y 607 generados | Enero de 2027 |
| OE6 | «centralizar las operaciones», «trazabilidad física de activos mediante códigos QR» | Inicio, Proyectos, Tareas, Agenda, Solicitudes, Rendiciones, Inventario, Transporte, Comedor | Ninguna solicitud aprobada por quien la pidió; activos con código QR y custodio | Sprints S8 a S12 |
| OE7 | «sistema web inteligente» | Elly AI (chat, acciones, OCR, entrevista, voz) | 100 % de escrituras del asistente como propuesta aprobada (`ai_accion`); pruebas de seguridad del asistente sin fallos | Antes de las pruebas de aceptación |
| OE8 | Calidad transversal del producto | Interfaz completa | `npm run i18n:check` y `npm run audit:ui` sin hallazgos; resultado de las pruebas de aceptación | Continuo hasta la entrega final |

---

## 2. Marco teórico

### 2.1 Antecedentes y marco referencial

**Antecedentes internacionales.** La gestión de organizaciones sin fines de lucro mediante sistemas integrados es
un campo con soluciones consolidadas. Los sistemas de planificación de recursos empresariales (ERP) de código
abierto, como Odoo y ERPNext, ofrecen módulos de contabilidad, inventario y proyectos adaptables a fundaciones; las
plataformas de gestión de relaciones con donantes, como Salesforce Nonprofit Cloud, cubren la captación y el
seguimiento de donaciones; y los sistemas de gestión del aprendizaje (LMS), como Moodle, resuelven el aula virtual.
Estas soluciones tienen en común que cada una atiende una parte del problema: una fundación educativa que necesita
a la vez expediente del becado, seguimiento de su universidad, programa formativo propio, contabilidad ajustada a
la DGII, transporte y comedor termina operando varias herramientas desconectadas o adaptando un ERP genérico con un
costo de configuración y de licencias difícil de sostener para una ONG pequeña.

**Antecedentes nacionales y locales.** [Dato a completar por el autor: tesis o proyectos previos de UCATECI u otras
universidades dominicanas sobre sistemas de gestión para fundaciones, ONG o centros educativos, con autor, año,
institución y aporte de cada uno.] En la propia Fundación Global Effect el antecedente inmediato es la operación
previa al sistema: hojas de cálculo, documentos en papel y un prototipo anterior (documentado en
`docs/historico/prototipo-base44/`, de valor histórico y no normativo).

**Aporte del proyecto frente a los antecedentes.** El Portal GlobalEffect se diferencia en tres aspectos: (a) integra
en una sola base de datos relacional el ciclo completo del becado, desde su reclutamiento en un liceo hasta su
egreso universitario, con la contabilidad que financia ese ciclo (el costo por estudiante se calcula sobre los
mismos datos); (b) incorpora un asistente de inteligencia artificial cuyas acciones están sujetas al mismo control
de acceso que las pantallas y a la aprobación humana; y (c) está diseñado para la realidad normativa dominicana
(comprobantes fiscales, formatos 606 y 607 de la DGII y protección de datos personales de menores).

### 2.2 Consideraciones teóricas

#### 2.2.1 Sistemas ERP para organizaciones sin fines de lucro

Un ERP es un sistema que integra en una base de datos común los procesos de una organización (finanzas, compras,
inventario, personal, proyectos), de modo que un dato se registra una sola vez y lo consumen todos los procesos que
lo necesitan. En una ONG el objetivo no es el lucro sino la rendición de cuentas: el donante y el regulador exigen
saber en qué se usó cada peso. Por eso la contabilidad de fondos (gastos asociados a un fondo, programa o
beneficiario) y la trazabilidad de las decisiones pesan más que en un ERP comercial. En el Portal GlobalEffect ese
principio se materializa en el esquema `contabilidad` (82 tablas), en los asientos automáticos que se arman con
códigos de transacción y no con cuentas escritas a mano (`src/lib/contabilidad/codigos-transaccion.ts`), y en la
regla de que en contabilidad nada se borra: se anula con motivo.

#### 2.2.2 Gestión académica y seguimiento del estudiante

La gestión académica abarca la planificación de períodos, la oferta de materias, la inscripción, la evaluación y el
historial del estudiante. La Fundación no es una universidad: sus becados estudian en universidades distintas, cada
una con su escala de calificación y su reglamento. Por eso el modelo separa el catálogo de universidades, carreras y
pénsum (`universidad`, `carrera`, `pensum`, `pensum_materia`) del resultado de cada intento de una materia
(`resultado_materia`), a partir del cual se recalculan el índice y las alertas. El programa formativo propio de la
Fundación, Global Effect 360, y el aula virtual (tareas, entregas, exámenes y asistencia) siguen el modelo de un LMS
como Moodle, que se tomó como referencia de experiencia de usuario y no como dependencia técnica.

#### 2.2.3 Next.js App Router y Server Actions frente a una SPA

Una aplicación de página única (SPA) descarga al navegador la lógica de presentación y consume una API (REST o
GraphQL) que debe protegerse por separado. Next.js con App Router adopta un modelo distinto: los React Server
Components se ejecutan en el servidor y envían al navegador el resultado ya renderizado, y las Server Actions
permiten que un formulario invoque una función del servidor sin escribir una API explícita. Las ventajas para este
proyecto son que las credenciales de la base de datos nunca llegan al navegador, que la consulta a la base se hace
en el mismo lugar donde se valida el permiso y que el paquete de JavaScript del cliente es menor. La contrapartida,
documentada en el propio código, es que una Server Action es un punto de entrada público: cualquiera puede
invocarla con una petición POST aunque el botón no se muestre. Por eso cada acción comienza con una puerta de
autorización (`requerirUsuario`, `requerirPermiso`, `requerirRol`) y el script `scripts/probar-seguridad.ts` falla
si alguna no la tiene.

#### 2.2.4 Modelo relacional en PostgreSQL frente a bases NoSQL

El modelo relacional, formulado por Codd (1970), organiza los datos en relaciones (tablas) con claves y restricciones
de integridad, y permite consultarlos con un lenguaje declarativo. Las bases NoSQL (documentales, clave-valor, de
grafos) relajan el esquema y, en muchos casos, las garantías transaccionales para ganar flexibilidad o escala
horizontal. Para la Fundación se eligió PostgreSQL porque sus datos son fuertemente relacionales (un estudiante
tiene familia, beca, patrocinador, materias, asistencia, costos y asientos contables que lo referencian), porque la
contabilidad exige transacciones ACID (un asiento cuadra o no se guarda) y porque PostgreSQL ofrece, en el mismo
motor, búsqueda de texto completo, tipos JSON para datos semiestructurados, disparadores para la bitácora y la
extensión `pgvector` para vectores. La base real usa PostgreSQL 17.6 con las extensiones `pgcrypto`, `pg_trgm`,
`citext`, `uuid-ossp` y `vector`, entre otras.

#### 2.2.5 SQL parametrizado sin ORM

Un mapeador objeto-relacional (ORM) traduce objetos del lenguaje de programación a tablas y genera el SQL. El
proyecto prescinde de él y escribe el SQL a mano con el cliente `pg`, a través de tres funciones de
`src/lib/db.ts`: `consultar`, `consultarUna` y `enTransaccion`. La defensa contra la inyección SQL (OWASP, 2021,
categoría A03) no depende de escapar texto sino de enviar los valores por separado del texto de la consulta
(marcadores `$1, $2…`), de modo que el motor nunca los interpreta como código. La regla se vigila de forma
automática: `npm run audit:seguridad` falla si una consulta interpola `${…}` en el texto, salvo una lista cerrada
de fragmentos fijos revisados a mano y justificados uno por uno en el propio script.

#### 2.2.6 Control de acceso basado en roles y permisos por persona

El control de acceso basado en roles (RBAC) asigna permisos a roles y roles a personas, en lugar de asignar permisos
directamente a cada persona (Sandhu, Ferraiolo y Kuhn, 2000). Simplifica la administración y facilita el principio
de mínimo privilegio. El Portal GlobalEffect implementa un RBAC con nueve roles, un catálogo de permisos con forma
`modulo.accion` (58 en el reparto de fábrica de `src/lib/rbac.ts`) y un reparto real que vive en la base de datos
(`rol_permiso`). Añade dos extensiones al modelo básico: las **excepciones por persona** (`usuario_permiso`), que
conceden o retiran un permiso a alguien concreto sin cambiar su rol, y los **permisos técnicos** (`tecnico.*`,
migración 0144), que solo puede tener el rol `developer` aunque alguien intente concederlos. Para decidir qué puede
hacer una persona el código usa `usuarioTienePermiso(usuario, permiso)`, que combina el rol con las excepciones;
esconder un botón no se considera control de acceso. La separación de funciones se aplica en la lógica: quien pide
una solicitud no puede revisarla ni aprobarla (`src/lib/solicitudes.ts`).

#### 2.2.7 Autenticación y verificación en dos pasos

La autenticación confirma la identidad de quien entra; la autorización decide qué puede hacer. El sistema delega la
autenticación en Supabase Auth (correo y contraseña, inicio con Google), que guarda las credenciales en
`auth.users` y mantiene la sesión en cookies; la tabla `usuario` guarda el perfil y el rol enlazados por
`auth_user_id`. Las guías de identidad digital del NIST (SP 800-63B) recomiendan un segundo factor para cuentas con
privilegios. Para los roles `owner`, `developer` y `contabilidad` el sistema ofrece dos métodos (migración 0176): un
código temporal de una aplicación de autenticación según el algoritmo TOTP (RFC 6238), cuyo secreto guarda Supabase
Auth, o un código enviado por correo, que se almacena solo como hash, caduca pronto y cuenta los intentos. La
opción «Confiar en este dispositivo» guarda en la base solo el hash de un token aleatorio. Por decisión de la
Fundación, activar el segundo paso es voluntario; una vez activado, se exige en todas las pantallas y acciones
porque la comprobación vive en `requerirUsuario` y no en la presentación.

#### 2.2.8 Generación aumentada por recuperación (RAG) y embeddings con pgvector

Un modelo de lenguaje responde con lo que aprendió en su entrenamiento; para que responda con información propia de
una institución se usa la generación aumentada por recuperación (RAG): antes de preguntar al modelo se recuperan
los fragmentos de documentos más pertinentes y se le entregan como contexto (Lewis et al., 2020). La recuperación
puede hacerse por palabras (búsqueda de texto completo) o por significado: en el segundo caso cada fragmento se
convierte en un vector numérico (embedding) y se buscan los vectores más cercanos al de la pregunta; `pgvector` es
la extensión de PostgreSQL que almacena esos vectores y calcula esa cercanía. En el estado actual del Portal
GlobalEffect, la base de conocimiento de Elly AI (`fragmento_conocimiento`) recupera por texto completo en español
(`tsvector`) y similitud de palabras (`pg_trgm`), con el filtro por agente dentro de la propia consulta; la extensión
`vector` está instalada y la columna `embedding` existe, pero no se usa hasta elegir un proveedor de embeddings
(`src/server/ia/conocimiento.ts`). Cada fragmento lleva fecha de verificación humana, y los que superan el plazo se
marcan como no verificados.

#### 2.2.9 Asistentes con herramientas y aprobación humana

Un asistente con herramientas (tool use) es un modelo de lenguaje al que se le describen funciones que puede pedir
ejecutar; un programa intermedio recibe la petición, la ejecuta y le devuelve el resultado hasta que el modelo
responde con texto. El riesgo de este patrón es que el modelo actúe sobre datos reales a partir de instrucciones
maliciosas escondidas en lo que lee (inyección de instrucciones, primer riesgo del OWASP Top 10 for LLM
Applications, 2025). El motor de Elly AI (`src/server/ia/motor.ts`) responde con garantías estructurales: el agente
lo elige el servidor según el rol de la sesión; el modelo solo ve las herramientas de ese rol y el permiso se vuelve
a comprobar al ejecutar; las herramientas de lectura se ejecutan, pero las de escritura solo se **proponen**, y la
aprobación es otra petición hecha por la persona con su sesión (`src/server/ia/aprobaciones.ts`), por lo que el
modelo nunca puede aprobarse a sí mismo; todo lo que devuelve una herramienta viaja marcado como dato no confiable
(`src/lib/ia-seguridad.ts`); y cada acción queda en `ai_accion` con una cadena de hash SHA-256 que delata cualquier
alteración posterior (`src/server/ia/cadena.ts`).

#### 2.2.10 Reconocimiento y síntesis de voz

El reconocimiento automático del habla convierte audio en texto; la síntesis de voz (text-to-speech) hace lo
inverso. En el Portal GlobalEffect el reconocimiento lo hace el navegador mediante la Web Speech API
(`src/components/ia/use-voz.ts`), que se usa para dictar preguntas a Elly AI y para la entrevista de ingreso, donde
la transcripción se envía al modelo para proponer los datos de la ficha que una persona revisa antes de guardar
(`src/server/ia/entrevista-nucleo.ts`). La síntesis usa la API de ElevenLabs con un modelo multilingüe que habla
español e inglés con la misma voz (`src/server/ia/voz.ts`); si falta la clave, el servicio falla o tarda, habla la
voz del navegador, de modo que el portal no depende del proveedor para funcionar. El consumo por caracteres queda en
`ai_uso_voz`.

#### 2.2.11 OCR con modelos de visión

El reconocimiento óptico de caracteres (OCR) clásico identifica letras en una imagen; los modelos de lenguaje con
visión van más allá y pueden devolver los campos ya estructurados (nombre, cédula, fecha). Su riesgo es que
«completen» lo que no ven. El sistema los usa solo para **precargar** campos que una persona confirma
(`src/server/ia/ocr.ts`): el modelo debe transcribir sin corregir ni adivinar, devuelve un nivel de confianza que la
pantalla muestra, cada campo se valida por separado (una cédula sin forma de cédula se descarta) y cada lectura deja
rastro en `extraccion_ocr` con el modelo y la confianza. El archivo leído no se conserva salvo decisión expresa. Los
modelos se invocan a través de una cadena de proveedores configurable (`IA_PROVEEDOR`, `src/lib/modelo-ia.ts`) que
admite Groq, Gemini y OpenAI y pasa al siguiente si uno falla.

#### 2.2.12 Internacionalización

La internacionalización (i18n) prepara el software para varios idiomas sin cambiar el código. El sistema usa
`next-intl` con el idioma como primer segmento de la ruta (`/es/…`, `/en/…`) y diccionarios `messages/es.json` y
`messages/en.json`. Ningún texto visible se escribe en el código: todo va en ambos diccionarios, y
`npm run i18n:check` falla si una clave falta en uno de ellos. Los valores codificados (estados, tipos) se guardan en
la base como código y se traducen solo en la interfaz. El idioma de entrada lo decide el navegador o la elección
guardada; solo si faltan, el país de origen de la petición.

#### 2.2.13 Accesibilidad

La accesibilidad web busca que las personas con discapacidad puedan percibir, comprender, navegar e interactuar con
el sistema. La referencia es WCAG 2.2 (W3C, 2023). Las reglas del proyecto (`docs/ux-rules.md` y
`.claude/rules/design-system.md`) incorporan criterios de esa norma: objetivos táctiles de al menos 44 px, foco
visible, `aria-current="page"` en la navegación, estados que nunca se comunican solo por color (siempre con icono,
para que se distingan en escala de grises) y textos en el idioma de la persona. [Dato a completar por el autor:
resultado de una evaluación de accesibilidad con herramienta automática o con usuarios, si se realiza.]

#### 2.2.14 Protección de datos personales

La Fundación trata datos de menores de edad (estudiantes reclutados en liceos) y datos sensibles de familias en
situación vulnerable. El marco legal dominicano relevante es la Ley 172-13 sobre protección integral de los datos
personales y la Ley 136-03 (Código para el Sistema de Protección y los Derechos Fundamentales de Niños, Niñas y
Adolescentes). De ahí se derivan decisiones de diseño como el expediente estrictamente administrativo (sin notas
clínicas desde la migración 0030), el almacenamiento de archivos en un espacio privado con rutas construidas por el
servidor y la advertencia, en el propio código, de que lo que se envía a un proveedor de IA es un tratamiento por un
tercero (`src/lib/ia.ts`).

### 2.3 Glosario

| Término | Definición en el contexto del proyecto |
|---|---|
| ACID | Propiedades de una transacción de base de datos: atomicidad, consistencia, aislamiento y durabilidad. |
| Agente (Elly AI) | Configuración del asistente para un rol: instrucciones, herramientas permitidas, modelo y límites (`ai_agente`). |
| Asiento contable | Registro de partida doble con líneas de débito y crédito que deben cuadrar. |
| Auditoría (bitácora) | Registro de quién hizo qué y cuándo: `audit_log` (general) y `contabilidad.bitacora` (encadenada). |
| Cadena de hash | Secuencia de registros donde cada uno guarda el hash del anterior; alterar uno rompe la cadena. |
| Código de transacción | Clave que define qué cuentas mueve un asiento automático, en lugar de escribir cuentas literales. |
| DGII | Dirección General de Impuestos Internos de la República Dominicana. |
| Embedding | Representación de un texto como vector numérico que permite comparar significados. |
| Excepción de permiso | Concesión o retiro de un permiso a una persona concreta, por encima del reparto de su rol (`usuario_permiso`). |
| Formato 606 / 607 | Reportes mensuales de compras (606) e ingresos (607) que se remiten a la DGII. |
| Global Effect 360 | Programa formativo propio de la Fundación, con materias, asistencia y nota final. |
| Habitudes | Programa de la Fundación en liceos públicos, del que salen los estudiantes reclutados. |
| Idempotente | Operación que puede repetirse sin cambiar el resultado; así son las migraciones del proyecto. |
| Inyección de instrucciones | Ataque que esconde órdenes para un modelo de lenguaje dentro de un texto que el modelo lee como dato. |
| Inyección SQL | Ataque que introduce código SQL a través de un valor que la aplicación inserta en una consulta. |
| Migración | Archivo SQL numerado que cambia el esquema de la base de forma versionada (`db/migrations/`). |
| NCF | Número de Comprobante Fiscal emitido conforme a la normativa de la DGII. |
| OCR | Reconocimiento óptico de caracteres: lectura de texto en imágenes o documentos escaneados. |
| ORM | Mapeador objeto-relacional; el proyecto no lo usa. |
| pgvector | Extensión de PostgreSQL para almacenar vectores y buscar los más cercanos. |
| Puerta (de autorización) | Función que exige sesión, rol o permiso antes de ejecutar algo: `requerirUsuario`, `requerirPermiso`, `requerirRol`, `usuarioVerificado`. |
| RAG | Generación aumentada por recuperación: se recupera contexto pertinente antes de consultar al modelo. |
| RBAC | Control de acceso basado en roles. |
| RLS | Row Level Security: políticas de PostgreSQL que filtran filas según quién consulta. |
| Server Action | Función del servidor de Next.js que un formulario o componente invoca directamente. |
| Supabase | Plataforma que provee PostgreSQL gestionado, autenticación y almacenamiento de archivos. |
| TOTP | Contraseña de un solo uso basada en el tiempo (RFC 6238), generada por una aplicación de autenticación. |
| «Ver como» | Función de `owner` y `developer` para ver el portal como otra persona; las escrituras quedan bloqueadas y registradas. |

### 2.4 Referencias del marco teórico

- Codd, E. F. (1970). A relational model of data for large shared data banks. *Communications of the ACM, 13*(6), 377-387.
- Lewis, P., Pérez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., et al. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. *Advances in Neural Information Processing Systems, 33*.
- M'Raihi, D., Machani, S., Pei, M. y Rydell, J. (2011). *TOTP: Time-Based One-Time Password Algorithm* (RFC 6238). IETF.
- National Institute of Standards and Technology. (2017). *Digital Identity Guidelines: Authentication and Lifecycle Management* (SP 800-63B).
- OWASP Foundation. (2021). *OWASP Top 10: 2021*.
- OWASP Foundation. (2025). *OWASP Top 10 for LLM Applications 2025*.
- Sandhu, R., Ferraiolo, D. y Kuhn, R. (2000). The NIST model for role-based access control: towards a unified standard. *Proceedings of the Fifth ACM Workshop on Role-Based Access Control*, 47-63.
- World Wide Web Consortium. (2023). *Web Content Accessibility Guidelines (WCAG) 2.2*.
- República Dominicana. (2013). Ley núm. 172-13 que tiene por objeto la protección integral de los datos personales.
- República Dominicana. (2003). Ley núm. 136-03, Código para el Sistema de Protección y los Derechos Fundamentales de Niños, Niñas y Adolescentes.
- Documentación oficial consultada: Next.js (App Router y Server Actions), PostgreSQL 17, Supabase Auth, pgvector, next-intl y Web Speech API. [Dato a completar por el autor: URL y fecha de consulta de cada documentación, según el formato de citas exigido por UCATECI.]

---

## 3. Vulnerabilidad del sistema

Se sigue el procedimiento de cinco pasos de la guía de la materia: levantamiento de amenazas, matriz de probabilidad
por impacto, ranking de importancia con responsables, medidas de corrección y evaluación continua. Cada medida que
se presenta como implementada indica el archivo o la migración donde puede comprobarse; lo que no está resuelto se
declara como riesgo residual.

### 3.1 Levantamiento de amenazas

| ID | Amenaza | Vector o causa | Activo en riesgo |
|---|---|---|---|
| A01 | Acceso no autorizado por control de acceso roto | Escribir la URL de una pantalla ajena o invocar directamente una Server Action o una ruta de la API | Expedientes, datos financieros, datos de menores |
| A02 | Toma de una cuenta con privilegios | Robo o reutilización de la contraseña de una cuenta `owner`, `developer` o `contabilidad` | Todo el sistema; dinero de la Fundación |
| A03 | Inyección SQL | Valores manipulados en formularios, filtros o argumentos del asistente | Integridad y confidencialidad de toda la base |
| A04 | Inyección de instrucciones contra Elly AI | Órdenes escondidas en una pregunta, un documento de la base de conocimiento o un dato que el asistente lee | Datos que el asistente puede consultar o modificar |
| A05 | Fuga de datos personales hacia proveedores de IA | Envío de cédulas, notas, cartas y expedientes a un modelo de un tercero | Datos personales de estudiantes y familias |
| A06 | Alteración o borrado de registros contables | Error humano o fraude interno que modifica un asiento ya registrado o un período cerrado | Rendición de cuentas ante donantes y DGII |
| A07 | Autoaprobación y fraude en solicitudes y gastos | Una persona aprueba su propia compra, pasaje o rendición | Fondos de la Fundación |
| A08 | Abuso de la función «Ver como» | Un `developer` u `owner` escribe datos haciéndose pasar por otra persona | Atribución de las acciones; confianza en la auditoría |
| A09 | Acceso directo a la base por la API pública de Supabase | Uso de la clave publicable contra la API REST automática (PostgREST) | Todas las tablas |
| A10 | Ataques del lado del navegador | Secuencias de comandos inyectadas (XSS), incrustar el portal en otro sitio (clickjacking), subir archivos maliciosos | Sesiones de usuarios; almacenamiento de archivos |
| A11 | Abuso de los formularios públicos | Scripts que llenan la inscripción al comedor o al transporte, o envían posiciones GPS falsas | Disponibilidad y veracidad de las listas |
| A12 | Falsificación de webhooks y tareas programadas | Llamadas falsas a `/api/correo/*` o `/api/cron/*` | Cola de correos; cartas a patrocinadores |
| A13 | Pérdida de datos o indisponibilidad | Falla del proveedor, desastre natural, borrado accidental, caída de un servicio externo | Toda la información; continuidad de la operación |
| A14 | Agotamiento del presupuesto de IA | Uso excesivo o automatizado del asistente y de la voz | Presupuesto mensual de la Fundación |
| A15 | Datos incorrectos leídos por la IA | Un OCR o una entrevista que el modelo interpreta mal y alguien guarda sin revisar | Calidad del expediente |
| A16 | Software anticuado o con vulnerabilidades conocidas | Dependencias de npm sin actualizar | Servidor y navegador |
| A17 | Escalada de privilegios o pérdida del control administrativo | Quitar el rol al último `owner` activo o asignarse el rol `developer` | Gobierno del sistema |

### 3.2 Matriz de riesgo (probabilidad por impacto)

Escalas de la guía. Probabilidad: casi cierto (5), alta (4), media (3), baja (2), rara (1). Impacto: gravísimo (5),
grave (4), medio (3), leve (2), sin impacto (1). Nivel = probabilidad × impacto: crítico (20 a 25), alto (12 a 16),
moderado (6 a 10), bajo (1 a 5). La probabilidad y el impacto se valoran **sin** las medidas (riesgo inherente); la
columna final estima el nivel con las medidas ya implementadas (riesgo residual). La valoración es del equipo de
desarrollo y debe revisarse con la Fundación.

| ID | Amenaza | Probabilidad | Impacto | Nivel inherente | Nivel residual |
|---|---|---|---|---|---|
| A01 | Control de acceso roto | Alta (4) | Gravísimo (5) | Crítico (20) | Bajo |
| A02 | Toma de cuenta con privilegios | Media (3) | Gravísimo (5) | Alto (15) | Moderado (segundo paso voluntario) |
| A03 | Inyección SQL | Media (3) | Gravísimo (5) | Alto (15) | Bajo |
| A04 | Inyección de instrucciones contra Elly AI | Alta (4) | Grave (4) | Alto (16) | Moderado |
| A05 | Fuga de datos hacia proveedores de IA | Casi cierto (5) | Grave (4) | Crítico (20) | Alto (el envío ocurre por diseño) |
| A06 | Alteración de registros contables | Media (3) | Gravísimo (5) | Alto (15) | Bajo |
| A07 | Autoaprobación en solicitudes y gastos | Media (3) | Grave (4) | Alto (12) | Bajo |
| A08 | Abuso de «Ver como» | Baja (2) | Grave (4) | Moderado (8) | Bajo |
| A09 | Acceso directo por la API pública de Supabase | Media (3) | Gravísimo (5) | Alto (15) | Bajo |
| A10 | XSS, clickjacking, archivos maliciosos | Media (3) | Grave (4) | Alto (12) | Moderado |
| A11 | Abuso de formularios públicos | Alta (4) | Medio (3) | Alto (12) | Moderado |
| A12 | Webhooks falsificados | Baja (2) | Medio (3) | Moderado (6) | Bajo |
| A13 | Pérdida de datos o indisponibilidad | Baja (2) | Gravísimo (5) | Moderado (10) | Moderado (respaldos por confirmar) |
| A14 | Agotamiento del presupuesto de IA | Media (3) | Medio (3) | Moderado (9) | Bajo |
| A15 | Datos incorrectos leídos por la IA | Alta (4) | Medio (3) | Alto (12) | Bajo |
| A16 | Dependencias con vulnerabilidades | Media (3) | Grave (4) | Alto (12) | Moderado (sin integración continua) |
| A17 | Escalada de privilegios o pérdida del control | Baja (2) | Gravísimo (5) | Moderado (10) | Bajo |

### 3.3 Ranking de importancia y responsables

El orden combina el nivel residual (lo que queda por atender) con la gravedad inherente. Los responsables se
expresan como funciones; [Dato a completar por el autor: nombre de la persona de la Fundación o del equipo de
desarrollo que asume cada función].

| Puesto | ID | Amenaza | Motivo del puesto | Responsable |
|---|---|---|---|---|
| 1 | A05 | Fuga de datos hacia proveedores de IA | Ocurre en cada uso del OCR y del asistente; datos de menores | Dirección de la Fundación (decisión de proveedor y plan de pago) y equipo de desarrollo |
| 2 | A02 | Toma de cuenta con privilegios | Impacto gravísimo y segundo paso aún voluntario | Dirección (política de cuentas) y cada titular de cuenta `owner`, `developer` y `contabilidad` |
| 3 | A04 | Inyección de instrucciones contra Elly AI | Los filtros por patrón pueden eludirse | Equipo de desarrollo (rol `developer`) |
| 4 | A13 | Pérdida de datos o indisponibilidad | Respaldos y restauración no verificados | Equipo de desarrollo y Dirección (plan del proveedor) |
| 5 | A16 | Dependencias con vulnerabilidades | No hay integración continua | Equipo de desarrollo |
| 6 | A10 | Ataques del lado del navegador | La política de contenido aún admite scripts en línea | Equipo de desarrollo |
| 7 | A11 | Abuso de formularios públicos | Limitador en memoria por instancia | Equipo de desarrollo; administración del comedor y del transporte |
| 8 | A01 | Control de acceso roto | Crítico inherente, controlado por puertas y guardián automático | Equipo de desarrollo |
| 9 | A06 | Alteración de registros contables | Gravísimo, controlado por la base | Departamento de Contabilidad y equipo de desarrollo |
| 10 | A03 | Inyección SQL | Gravísimo, controlado por parametrización y guardián | Equipo de desarrollo |
| 11 | A09 | Acceso por la API pública de Supabase | Gravísimo, controlado por RLS | Equipo de desarrollo |
| 12 | A07 | Autoaprobación | Controlado en la lógica de solicitudes | Contabilidad y Dirección |
| 13 | A15 | Datos incorrectos leídos por la IA | Controlado por revisión humana obligatoria | Personal administrativo que confirma los datos |
| 14 | A17 | Escalada de privilegios | Controlado en la aplicación y en la base | Dirección (titulares `owner`) |
| 15 | A14 | Agotamiento del presupuesto de IA | Controlado por cuotas y presupuesto | Equipo de desarrollo (rol `developer`) |
| 16 | A08 | Abuso de «Ver como» | Escrituras bloqueadas y registradas | Equipo de desarrollo |
| 17 | A12 | Webhooks falsificados | Secretos y firmas comparados en tiempo constante | Equipo de desarrollo |

### 3.4 Medidas de corrección implementadas y riesgo residual

| ID | Medida implementada (dónde se comprueba) | Riesgo residual y acción propuesta |
|---|---|---|
| A01 | Toda pantalla, acción y ruta pasa por una puerta: `requerirUsuario`, `requerirPermiso`, `requerirRol`, `requerirDocencia`, `requerirBeneficiosBeca` y, en las rutas de la API, `usuarioVerificado` (`src/lib/auth.ts`). El permiso se evalúa por persona con `usuarioTienePermiso` (`src/lib/rbac.ts`), con el reparto real en `rol_permiso`. El proxy no decide accesos (`src/proxy.ts`): lo hace cada pantalla contra la base. El guardián `npm run audit:seguridad` (`scripts/probar-seguridad.ts`) falla si una acción `"use server"`, una página del portal o una ruta queda sin puerta; las excepciones (inicio de sesión, formularios públicos, webhooks) están listadas con su justificación. El menú se deriva del permiso de cada entrada y `scripts/probar-menu-por-permisos.ts` falla si alguna no lo declara. | El guardián comprueba que la puerta existe, no que sea la correcta: una pantalla podría pedir un permiso más amplio de lo debido. Acción: revisión por pares del permiso exigido en cada módulo nuevo. |
| A02 | Credenciales gestionadas por Supabase Auth (no se guardan contraseñas en la tabla `usuario`). Verificación en dos pasos para `owner`, `developer` y `contabilidad` según el rol real (migración 0176; `src/lib/segundo-paso.ts`), con TOTP o código por correo almacenado como hash, caducidad e intentos contados; dispositivos de confianza guardados como hash. Se exige en `requerirUsuario`, por lo que alcanza a pantallas y acciones; las rutas de la API usan `usuarioVerificado`, que responde como sin sesión si falta el segundo paso. | Activar el segundo paso es voluntario por decisión de la Fundación: sin método configurado solo se muestra un aviso. Acción: volverlo obligatorio para los tres roles. [Dato a completar por el autor: límites de intentos de inicio de sesión configurados en el panel de Supabase Auth.] |
| A03 | Toda consulta se hace con `consultar`, `consultarUna` o `enTransaccion` y marcadores `$n` (`src/lib/db.ts`). El guardián rechaza cualquier `${…}` en el texto de una consulta salvo una lista cerrada de fragmentos fijos revisados el 8 de diciembre de 2026, cada uno con su porqué (`scripts/probar-seguridad.ts`). Las acciones validan a mano uuid, enumerados, rangos y tamaños de lo que llega. | Bajo. La lista de excepciones debe revisarse cada vez que crece. |
| A04 | Capas estructurales en `src/server/ia/motor.ts`: agente elegido por el servidor según el rol; herramientas cerradas por rol con el permiso vuelto a comprobar; escrituras solo como propuesta aprobada por la persona (`src/server/ia/aprobaciones.ts`), buscada por id y por usuario. Primera línea en `src/lib/ia-seguridad.ts`: normalización NFKC, rechazo de caracteres invisibles usados para ocultar texto, de patrones de código y de órdenes al modelo; datos de herramientas y fragmentos envueltos como no confiables; bloque fijo de alcance y seguridad al final del prompt. Pruebas en `scripts/probar-ia-seguridad.mjs` y `scripts/probar-elly-ai.ts`. | El propio código reconoce que los filtros por patrón pueden eludirse con suficiente imaginación; la garantía son las capas estructurales. Acción: pruebas adversariales periódicas con textos nuevos y revisión de las herramientas de cada rol. |
| A05 | El OCR no conserva el archivo leído y solo precarga campos para revisión (`src/server/ia/ocr.ts`); la carga de calificaciones tampoco guarda el archivo (migración 0102). Los argumentos que se archivan en `ai_accion` se sanean y nunca guardan claves, tokens ni contraseñas (`src/server/ia/cadena.ts`). El riesgo está documentado en `src/lib/ia.ts` y en `docs/estado/servicios-externos.md`. | Alto: cédulas, notas, cartas y expedientes llegan a un tercero por diseño, y en la capa gratuita de Gemini el proveedor puede usar lo enviado para mejorar sus productos. Acción: contratar planes de pago sin uso de datos para entrenamiento, informar y obtener el consentimiento conforme a la Ley 172-13, y minimizar los datos enviados. [Dato a completar por el autor: proveedor y plan de IA usados en producción y decisión de la Fundación sobre el consentimiento.] |
| A06 | `contabilidad.bitacora` con cadena SHA-256: un disparador asigna un correlativo sin huecos bajo un bloqueo consultivo global y calcula el hash sobre la fila canónica completa; la función `contabilidad.verificar_bitacora()` recorre la cadena (migraciones 0033 y 0035). En contabilidad nada se borra (se anula con motivo), los períodos cerrados no se modifican y se impide `TRUNCATE` (migración 0035). Los asientos automáticos se arman con códigos de transacción (`src/lib/contabilidad/codigos-transaccion.ts`). | Bajo. Quien tenga acceso de superusuario a la base podría recalcular la cadena completa; acción: guardar periódicamente el último hash fuera de la base (por ejemplo, en el informe mensual). |
| A07 | Separación de funciones en `src/lib/solicitudes.ts`: si la solicitud es propia, la persona solo puede cancelarla, no revisarla ni aprobarla; la decisión exige `contabilidad.aprobar` y nunca la toma quien pidió (`src/server/solicitudes/acciones.ts`). Cada paso queda en `solicitud_paso` y en `audit_log`. | Bajo. Acción: reporte periódico de aprobaciones por persona para detectar patrones. |
| A08 | `exigirSinSuplantacion` (`src/lib/auth.ts`) bloquea toda acción de escritura durante «Ver como», salvo confirmación expresa con el parámetro técnico activo; cada bloqueo se registra en `audit_log` a nombre del developer real, y `registrar` (`src/lib/auditoria.ts`) atribuye al autor real cualquier acción hecha mientras suplanta. | Bajo. |
| A09 | Row Level Security habilitado en todas las tablas de `public` y `contabilidad` (migración 0046), lo que cierra la API REST automática a la clave publicable. El acceso a los datos de negocio se hace solo desde el servidor. | La aplicación se conecta como rol con `BYPASSRLS`, por lo que RLS no protege contra un fallo de la propia aplicación; además la conexión usa TLS sin verificar la cadena del certificado (`ssl: { rejectUnauthorized: false }` en `src/lib/db.ts`). Acción: usar un rol de base con privilegios mínimos y verificar el certificado con la CA de Supabase. |
| A10 | Cabeceras de seguridad en `next.config.mjs`: política de contenido (CSP) con `frame-ancestors 'none'` contra clickjacking, HSTS de dos años, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `Permissions-Policy`. Subidas con lista cerrada de formatos, tamaño validado contra el archivo real y ruta construida por el servidor con identificadores, en buckets privados (bitácora del 1 de noviembre de 2026). La salida de Elly AI se pinta como texto plano. | La CSP admite `'unsafe-inline'` en scripts, lo que reduce su protección contra XSS. Acción: migrar a nonces o hashes. |
| A11 | Limitador de frecuencia por IP en la inscripción al comedor, la inscripción puntual al transporte y la recepción de posiciones GPS (`src/lib/frecuencia.ts`); identificadores de viaje imposibles de adivinar. | El limitador vive en memoria de cada instancia; en un despliegue sin servidor varias instancias no comparten el conteo. Acción: mover el conteo a la base o a un almacén compartido. |
| A12 | Los webhooks verifican un secreto (`CORREO_ENTRANTE_SECRET`, `CRON_SECRET`) o una firma Svix (HMAC) comparados con `timingSafeEqual` (excepciones justificadas en `scripts/probar-seguridad.ts`). | Bajo. |
| A13 | Base gestionada por Supabase; migraciones versionadas e idempotentes que reconstruyen el esquema (`npm run db:migrate`); cadena de proveedores de IA con respaldo (`src/lib/modelo-ia.ts`); voz del navegador si falla ElevenLabs; cola de correos con reintentos (`correo_cola`, `/api/cron/correos`). | [Dato a completar por el autor: política de respaldos del plan de Supabase contratado, frecuencia, retención y fecha de la última prueba de restauración.] Acción: ensayar una restauración al menos una vez por cuatrimestre. |
| A14 | Consumo medido por llamada en `ai_uso` y por carácter de voz en `ai_uso_voz`; cuotas mensuales de tokens por persona o rol con umbral de aviso (`ai_cuota`); presupuesto mensual configurable (`asistente.presupuesto_mensual_usd`). | Bajo. |
| A15 | Confianza visible y validación campo por campo en el OCR; la IA solo propone y una persona confirma (OCR, carga de calificaciones, entrevista de ingreso); rastro en `extraccion_ocr` y en `entrevista_ingreso`. | Bajo. |
| A16 | Versiones recientes de las dependencias principales (Next.js 16, React 19, `pg` 8). | No hay integración continua (el repositorio no ejecuta pruebas al subir cambios, según `docs/estado/servicios-externos.md`). Acción: activar alertas de dependencias y ejecutar `npm audit` y los guardianes del proyecto en cada cambio. |
| A17 | Solo `owner` o `developer` pueden tocar cuentas `developer`, y siempre debe quedar un `owner` activo (`validarCambioDeCuenta`); un disparador en la base impide quitar el rol, desactivar o borrar al último `owner` activo aunque se intente por SQL (migración 0144). Los permisos técnicos se niegan a todo rol distinto de `developer` (`src/lib/rbac.ts`). | Bajo. |

### 3.5 Plan de evaluación continua

La evaluación continua se apoya en comprobaciones que ya existen en el repositorio y en revisiones periódicas que
dependen de las personas.

**Comprobaciones automáticas antes de cada cambio** (regla del proyecto en `CLAUDE.md`, sección «Antes de
terminar»):

| Comprobación | Qué detecta |
|---|---|
| `npm run audit:seguridad` | Las cinco reglas de `scripts/probar-seguridad.ts`: acciones de servidor sin puerta, páginas del portal sin puerta, rutas sin puerta ni secreto, SQL interpolado y componentes de cliente que leen variables de entorno secretas. |
| `npx tsx scripts/probar-menu-por-permisos.ts` | Entradas del menú sin permiso declarado. |
| `node --test scripts/probar-ia-seguridad.mjs` | Regresiones del saneamiento de entradas, la neutralización de datos y el orden del prompt. |
| `npx tsx scripts/probar-elly-ai.ts` | El bucle del agente sin red: herramientas fuera del rol rechazadas, escrituras solo propuestas. |
| `npm run lint`, `npm run build`, `npm run i18n:check`, `npm run audit:ui` | Errores de tipos y de estilo, textos sin traducir y colores fuera de la identidad visual. |

**Revisiones periódicas propuestas:**

| Frecuencia | Actividad | Responsable |
|---|---|---|
| Mensual | Ejecutar `contabilidad.verificar_bitacora()` y conservar el último hash fuera de la base | Contabilidad con el equipo de desarrollo |
| Mensual | Revisar en `audit_log` los bloqueos de «Ver como», los intentos de herramientas fuera del rol y las aprobaciones por persona | Equipo de desarrollo y Dirección |
| Mensual | Revisar el consumo y el presupuesto de IA (Reportes › Uso de IA) | Equipo de desarrollo |
| Cuatrimestral | Revisar el reparto de `rol_permiso` y las excepciones de `usuario_permiso`; desactivar cuentas de personas que salieron | Dirección |
| Cuatrimestral | Ensayar la restauración de un respaldo de la base | Equipo de desarrollo |
| Cuatrimestral | Pruebas adversariales contra Elly AI con textos nuevos de inyección de instrucciones | Equipo de desarrollo |
| Con cada dependencia nueva o actualización mayor | `npm audit` y revisión de avisos de seguridad del proveedor | Equipo de desarrollo |
| Anual | Revisar esta matriz de riesgos con la Fundación y actualizar probabilidades, impactos y responsables | Dirección y equipo de desarrollo |

Las mejoras pendientes señaladas como riesgo residual (segundo paso obligatorio, rol de base con privilegios
mínimos y verificación del certificado, CSP sin `'unsafe-inline'`, limitador compartido, integración continua y
plan de IA sin uso de datos para entrenamiento) forman el plan de corrección priorizado para después de esta
entrega.
