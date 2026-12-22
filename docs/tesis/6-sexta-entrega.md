# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

## Sexta Entrega — Introducción, conclusión y bibliografía

Universidad Católica del Cibao (UCATECI) · Escuela de Ingeniería en Sistemas y Computación · ISC 109 Proyecto Integrador de Conocimientos

Fuentes en el repositorio: `CLAUDE.md`, `docs/tesis/fuentes/guia-entregas.pdf`, `docs/estado/bitacora-tesis.md`, `docs/estado/pendientes.md` (incluido «Resumen de lo abierto»), `docs/estado/por-entregar.md`, `docs/referencia/exportaciones.md`, `docs/referencia/estandar-graficos.md`, `docs/tesis/5-quinta-entrega.md`, `package.json`, `db/migrations/`, `src/lib/rbac.ts`, `src/lib/segundo-paso.ts`, `src/lib/modelo-ia.ts`, `src/server/ia/` (`conocimiento.ts`, `aprobaciones.ts`, `cadena.ts`, `herramientas/tipos.ts`), `scripts/probar-seguridad.ts`, `e2e/`.

---

## 1. Introducción

La Fundación Global Effect es una organización sin fines de lucro con sede en La Vega, República Dominicana, que acompaña a jóvenes de comunidades de la provincia en su formación: los becados universitarios, a quienes la Fundación sostiene durante la carrera con beca, transporte, comida y formación complementaria; el programa Global Effect 360, de clases propias; y el programa Habitudes, que visita liceos y recluta a los futuros becados. A esa labor se suman la relación con patrocinadores nacionales e internacionales y una contabilidad que debe rendir cuentas ante ellos y ante la Dirección General de Impuestos Internos. [Dato a completar por el autor: año de fundación, número de becados y de personal al inicio del proyecto, según datos oficiales de la Fundación.]

El problema que motivó este trabajo fue la dispersión de la información. Expedientes en papel, calificaciones en hojas de cálculo, asistencia y servicio mensual anotados por separado, solicitudes y aprobaciones por mensajería y una contabilidad sin vínculo con los programas hacían difícil saber, en un momento dado, cuántos becados activos había, cuánto costaba cada uno, quién estaba en riesgo académico o qué se había aprobado y por quién. La consecuencia era doble: trabajo administrativo que restaba tiempo al acompañamiento de los jóvenes y dificultad para demostrar a los patrocinadores el uso de su aporte.

La propuesta fue el Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect, cuyo producto se llama Portal GlobalEffect: una sola aplicación web que reúne la parte administrativa (expedientes, reclutamiento, becas, académico, solicitudes, operaciones, transporte, comedor, contabilidad y reportes) con el portal del estudiante y el del docente, y que integra un asistente de inteligencia artificial, Elly AI, capaz de consultar información, ayudar a llenar expedientes y proponer acciones que una persona aprueba. Se construyó entre el 3 de octubre y el 12 de diciembre de 2026 con Next.js 16, React 19 y TypeScript, Tailwind CSS 4, PostgreSQL gestionado por Supabase (autenticación incluida) con acceso por `pg` sin ORM, internacionalización español e inglés con `next-intl`, gráficos con Apache ECharts y despliegue en Vercel. El modelo de datos quedó definido en 206 archivos de migración y el control de acceso en nueve roles: owner, developer, admin, docente, estudiante, contabilidad, habitudes, dir_habitudes y chofer.

Este documento consolida el trabajo presentado en las seis entregas que pide la guía de la asignatura. La Primera Entrega describió el proyecto, planteó el problema, fijó el alcance con criterio SMART, lo justificó y lo posicionó. La Segunda estableció las limitaciones, la planificación, el plan de visualización y el objetivo general. La Tercera presentó los objetivos específicos, el marco teórico y el análisis de vulnerabilidad del sistema. La Cuarta documentó el modelo de datos con el diagrama entidad-relación, el diagrama de flujo de datos y el diccionario de datos. La Quinta recogió los estándares del sistema, las reglas de negocio verificadas en el código y el diseño de los reportes. Esta Sexta Entrega cierra con esta introducción, la conclusión —organizada por objetivos y por enfoques técnico, operativo, de seguridad y de inteligencia artificial, con las limitaciones encontradas y el trabajo futuro— y la bibliografía en formato APA 7.ª edición (American Psychological Association [APA], 2020).

---

## 2. Conclusión

### 2.1 Conclusión por objetivos

El objetivo general planteado en la Segunda Entrega fue diseñar, desarrollar e implementar una plataforma integral de gestión académica y administrativa para la Fundación, sustentada en una arquitectura Next.js y PostgreSQL con control de acceso basado en roles, base de datos relacional y asistentes de inteligencia artificial, para centralizar la información institucional, optimizar los procesos administrativos y fortalecer la transparencia ante patrocinadores y beneficiarios. Se considera alcanzado en lo que respecta al diseño y al desarrollo; la implementación en la operación diaria de la Fundación está en curso y no se ha medido formalmente (ver 2.3).

Los objetivos específicos de la Tercera Entrega se evalúan a continuación. Durante el desarrollo, la Fundación tomó dos decisiones que modificaron el alcance: retiró el módulo de atención clínica (migración `0030`, octubre de 2026) y los cursos técnicos (migración `0047`), de modo que los programas vigentes son los becados y Global Effect 360. Además, la autenticación se implementó con Supabase Auth en lugar de la biblioteca prevista inicialmente.

| Objetivo específico | Resultado |
|---|---|
| 1. Diseñar y normalizar el modelo de datos relacional. | Cumplido y ampliado. El esquema creció por migraciones numeradas e idempotentes hasta 206 archivos (`0001` a `0201`), con restricciones físicas para las reglas críticas (p. ej. una beca activa por estudiante) y seguridad de filas en todas las tablas desde la migración `0186`. |
| 2. Implementar la autenticación y el control de acceso basado en roles. | Cumplido con cambio de tecnología: Supabase Auth en lugar de la biblioteca de sesiones prevista. Nueve roles, permisos granulares en `rol_permiso` con excepciones por persona, permisos técnicos exclusivos del developer y verificación en dos pasos para owner, developer y contabilidad. |
| 3. Desarrollar el módulo de expedientes con extracción asistida por IA. | Cumplido en código: expediente por pestañas, alta desde papel (lectura de PDF o fotos con IA que solo llena campos vacíos), entrevista de ingreso con Elly y tablero de reclutamiento. La lectura real con la IA y la entrevista no se han probado en producción. |
| 4. Desarrollar el módulo académico y los portales del estudiante y del profesor. | Cumplido para universidad y Global Effect 360: materias, períodos, prematrícula con tope de créditos por universidad, calificaciones, asistencia, tareas, exámenes y portales. Los cursos técnicos salieron del alcance por decisión de la Fundación. |
| 5. Desarrollar patrocinio, asignación de becas y contabilidad con sus reportes. | Cumplido: patrocinadores, becas, catálogo contable de 137 cuentas, bancos, recibos, nómina, cuentas por pagar, conciliación, cierre, códigos de transacción para asientos automáticos y formatos DGII. |
| 6. Implementar el módulo de atención clínica con aislamiento de confidencialidad. | Retirado del alcance por decisión de la Fundación (migración `0030`). El principio de aislamiento se aplicó a otros datos sensibles, como el costo por estudiante (RN-11). |
| 7. Implementar operaciones (tareas, proyectos, calendario) con automatizaciones. | Cumplido: proyectos, tareas con tablero, calendario y Gantt únicos, solicitudes y aprobaciones de dos niveles y un inicio único por persona con lo que le toca. |
| 8. Integrar asistentes de IA con contexto institucional y búsqueda. | Cumplido parcialmente: Elly AI con agentes por rol, base de conocimiento editable, herramientas con aprobación y bitácora encadenada. La recuperación es léxica (texto completo en español), no semántica (ver 2.2.4). |
| 9. Desplegar en producción y validar con pruebas de aceptación de usuario. | Despliegue en Vercel realizado y revisiones en producción por rol (8 de diciembre de 2026). [Dato a completar por el autor: fecha, participantes y resultado de las pruebas de aceptación con personal de la Fundación, si se realizaron.] |

### 2.2 Conclusión por enfoques

#### 2.2.1 Enfoque técnico

La decisión de escribir el acceso a datos a mano, con consultas parametrizadas y sin ORM, resultó adecuada para un proyecto académico y para un dominio con reglas exigentes: permitió llevar varias reglas de negocio a la base de datos (disparadores que impiden borrar en contabilidad, índices únicos parciales, funciones que crean movimiento y asiento en una sola transacción) y explicar cada consulta. La arquitectura por dominio (`src/server/<dominio>/{consultas,acciones}.ts`) y los componentes de servidor de Next.js mantuvieron la lógica y la autorización fuera del navegador. Las comprobaciones automáticas (`lint`, `build`, `i18n:check`, `audit:ui`, `audit:seguridad`) sostuvieron la consistencia en un repositorio en el que trabajaron varias personas y asistentes de programación a la vez. Una lección registrada en la bitácora es que una compilación sin errores no demuestra que una pantalla funcione: hubo defectos de zona horaria, de control de acceso y de traducciones que solo se encontraron leyendo el código o usando la aplicación.

#### 2.2.2 Enfoque operativo

El sistema reemplaza registros dispersos por una sola fuente: el estado de cada becado, su récord, su costo, su uso de transporte y comida, las solicitudes y su historial, y la contabilidad conectada a los programas. Decisiones como un inicio único por persona, formularios en panel lateral con lo mínimo a la vista y reportes con tablas exportables a PDF, Word, Excel y CSV buscan que el personal administrativo dedique menos tiempo a recopilar información. Sin embargo, el efecto operativo no se ha medido: no hay una línea base de tiempos ni una comparación antes y después. [Dato a completar por el autor: indicadores de adopción, por ejemplo cuántas personas usan el portal semanalmente y qué procesos ya no se hacen en papel.]

#### 2.2.3 Enfoque de seguridad

La seguridad se trató como requisito de cada pantalla y no como capa final. Cada página, acción y ruta exige su puerta en el servidor, lo vigila un guardián automático, y el permiso se resuelve por persona siguiendo el modelo RBAC (Ferraiolo & Kuhn, 1992; Ferraiolo et al., 2001; Sandhu et al., 1996). La revisión del 8 de diciembre de 2026 encontró que la API pública de Supabase permitía leer 37 tablas sin sesión; la migración `0186` activó la seguridad de filas en todas las tablas y retiró los privilegios públicos. La contabilidad no permite borrar y bloquea los períodos cerrados; los roles sensibles disponen de verificación en dos pasos (Grassi et al., 2017; M'Raihi et al., 2011), voluntaria hasta que la persona la activa; las exportaciones quedan registradas. Estas medidas responden también a las obligaciones de la Ley núm. 172-13 (2013) sobre protección de datos personales, relevantes porque el sistema guarda datos de menores, familias y salud.

#### 2.2.4 Enfoque de inteligencia artificial

Elly AI se diseñó con una premisa: la IA propone y la persona decide. Las herramientas que escriben solo se ejecutan con aprobación de la misma persona y dentro de sus permisos reales; hay acciones prohibidas aun con aprobación; cada acción queda en una cadena de *hash* que permite detectar alteraciones; y los textos de la Fundación que se entregan al modelo se tratan como datos y no como instrucciones, para mitigar la inyección de instrucciones (OWASP Foundation, 2024). El motor admite varios proveedores intercambiables (OpenAI, Groq y Gemini, en el orden configurado, con respaldo si uno falla). El marco de generación aumentada por recuperación (Lewis et al., 2020) inspiró la base de conocimiento por agente, pero conviene precisar que la recuperación implementada es léxica, por búsqueda de texto completo en español y similitud de palabras: la columna de vectores existe en el esquema, pero no se usa mientras no se elija un proveedor de *embeddings*.

### 2.3 Limitaciones encontradas

- **Validación en producción incompleta.** La lectura de expedientes en papel con IA y la entrevista de ingreso con Elly no se han probado con datos reales en producción (en el entorno local no había clave de IA; al 12 de diciembre de 2026 no había entrevistas registradas en la base). El correo entrante por Resend tampoco se ha probado con un correo real, y la vista en tableta no se ha probado en un dispositivo físico.
- **Pruebas automatizadas parciales.** Hay pruebas de extremo a extremo con Playwright para interfaz, roles e inicio de sesión, y guiones de prueba por dominio, pero no una batería unitaria de las reglas de negocio ni una orden `test` unificada.
- **Pruebas de aceptación de usuario.** [Dato a completar por el autor: si se realizaron, con quién y con qué resultado; si no, indicarlo.]
- **Decisiones pendientes de la Fundación** que limitan reglas ya construidas: cómo se calcula el índice en cada universidad (hoy se usa un mínimo global), los filtros entre postulado y Academia y lo que se exige al salir de ella, el prorrateo del costo del transporte y algunas cuentas del catálogo contable (`docs/estado/pendientes.md`, `docs/estado/por-entregar.md`).
- **Reportes no alineados del todo** con el principio de tablas exportables y barras horizontales (Habitudes, Equipo, Uso de IA y partes de Académico y Global Effect 360; ver la Quinta Entrega, 3.4).
- **Recuperación de conocimiento léxica**, no semántica (ver 2.2.4).
- **Rendimiento:** la vista rápida tarda de uno a dos segundos por consulta y está pendiente de medir.
- **Migración de datos históricos.** [Dato a completar por el autor: porcentaje de expedientes y registros históricos ya cargados frente a la meta del alcance.]

### 2.4 Trabajo futuro

1. Probar en producción la lectura de expedientes en papel, la entrevista con Elly y el correo entrante, y documentar sus resultados.
2. Realizar y documentar pruebas de aceptación con cada rol de la Fundación, con una línea base de tiempos para medir el efecto operativo.
3. Incorporar pruebas automatizadas de las reglas de negocio de la Quinta Entrega, empezando por las de contabilidad, reclutamiento y solicitudes.
4. Alinear las secciones de Reportes pendientes con el principio vigente y añadir los documentos exportables aún por hacer (constancia de récord, informe mensual al patrocinador, carnet del estudiante; `docs/referencia/exportaciones.md`).
5. Elegir un proveedor de *embeddings* y activar la búsqueda semántica en la base de conocimiento de Elly AI, comparándola con la búsqueda léxica actual.
6. Completar las reglas que esperan una decisión de la Fundación (índice por universidad, requisitos de la Academia, prorrateo del transporte).

En síntesis, el proyecto demuestra que una organización social de tamaño pequeño puede contar con un sistema de gestión propio, seguro y auditable, construido con herramientas de uso general, en el que las reglas de la institución quedan escritas y verificadas en el código. Su valor final dependerá de la adopción por el personal y de la validación en la operación real, que es la tarea que queda abierta.

---

## 3. Bibliografía

American Psychological Association. (2020). *Publication manual of the American Psychological Association* (7th ed.). https://doi.org/10.1037/0000165-000

Apache Software Foundation. (s. f.). *Apache ECharts documentation*. Recuperado el 12 de diciembre de 2026, de https://echarts.apache.org/en/index.html

Cleveland, W. S., & McGill, R. (1984). Graphical perception: Theory, experimentation, and application to the development of graphical methods. *Journal of the American Statistical Association, 79*(387), 531–554. https://doi.org/10.1080/01621459.1984.10478080

Codd, E. F. (1970). A relational model of data for large shared data banks. *Communications of the ACM, 13*(6), 377–387. https://doi.org/10.1145/362384.362685

Ferraiolo, D. F., & Kuhn, D. R. (1992). Role-based access controls. En *Proceedings of the 15th National Computer Security Conference* (pp. 554–563). National Institute of Standards and Technology. https://csrc.nist.gov/pubs/conference/1992/10/13/rolebased-access-controls/final

Ferraiolo, D. F., Sandhu, R., Gavrila, S., Kuhn, D. R., & Chandramouli, R. (2001). Proposed NIST standard for role-based access control. *ACM Transactions on Information and System Security, 4*(3), 224–274. https://doi.org/10.1145/501978.501980

Few, S. (2012). *Show me the numbers: Designing tables and graphs to enlighten* (2nd ed.). Analytics Press.

Fowler, M. (2002). *Patterns of enterprise application architecture*. Addison-Wesley.

Google. (s. f.). *Gemini API documentation*. Recuperado el 12 de diciembre de 2026, de https://ai.google.dev/gemini-api/docs

Grassi, P. A., Fenton, J. L., Newton, E. M., Perlner, R. A., Regenscheid, A. R., Burr, W. E., Richer, J. P., Lefkovitz, N. B., Danker, J. M., Choong, Y.-Y., Greene, K. K., & Theofanos, M. F. (2017). *Digital identity guidelines: Authentication and lifecycle management* (NIST Special Publication 800-63B). National Institute of Standards and Technology. https://doi.org/10.6028/NIST.SP.800-63b

Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., Lewis, M., Yih, W., Rocktäschel, T., Riedel, S., & Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. *Advances in Neural Information Processing Systems, 33*. https://papers.nips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html

Ley núm. 172-13. Sobre la protección integral de los datos personales asentados en archivos, registros públicos, bancos de datos u otros medios técnicos de tratamiento de datos destinados a dar informes, sean estos públicos o privados. 13 de diciembre de 2013 (República Dominicana).

Meta Platforms. (s. f.). *React documentation*. Recuperado el 12 de diciembre de 2026, de https://react.dev

M'Raihi, D., Machani, S., Pei, M., & Rydell, J. (2011). *TOTP: Time-based one-time password algorithm* (RFC 6238). Internet Engineering Task Force. https://doi.org/10.17487/RFC6238

Microsoft. (s. f.). *TypeScript documentation*. Recuperado el 12 de diciembre de 2026, de https://www.typescriptlang.org/docs/

next-intl. (s. f.). *next-intl documentation*. Recuperado el 12 de diciembre de 2026, de https://next-intl.dev/docs

node-postgres. (s. f.). *node-postgres documentation: Queries*. Recuperado el 12 de diciembre de 2026, de https://node-postgres.com/features/queries

OWASP Foundation. (2021). *OWASP Top 10:2021*. https://owasp.org/Top10/

OWASP Foundation. (2024). *OWASP Top 10 for LLM applications 2025*. https://genai.owasp.org/llm-top-10/

OWASP Foundation. (s. f.). *SQL injection prevention cheat sheet*. OWASP Cheat Sheet Series. Recuperado el 12 de diciembre de 2026, de https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

PostgreSQL Global Development Group. (s. f.-a). *PostgreSQL documentation*. Recuperado el 12 de diciembre de 2026, de https://www.postgresql.org/docs/

PostgreSQL Global Development Group. (s. f.-b). *Row security policies*. En *PostgreSQL documentation*. Recuperado el 12 de diciembre de 2026, de https://www.postgresql.org/docs/current/ddl-rowsecurity.html

Pressman, R. S., & Maxim, B. R. (2020). *Software engineering: A practitioner's approach* (9th ed.). McGraw-Hill Education.

Ross, R. G. (2003). *Principles of the business rule approach*. Addison-Wesley.

Sandhu, R. S., Coyne, E. J., Feinstein, H. L., & Youman, C. E. (1996). Role-based access control models. *Computer, 29*(2), 38–47. https://doi.org/10.1109/2.485845

Sommerville, I. (2016). *Software engineering* (10th ed.). Pearson.

Supabase. (s. f.-a). *Auth*. Supabase Docs. Recuperado el 12 de diciembre de 2026, de https://supabase.com/docs/guides/auth

Supabase. (s. f.-b). *Multi-factor authentication*. Supabase Docs. Recuperado el 12 de diciembre de 2026, de https://supabase.com/docs/guides/auth/auth-mfa

Tailwind Labs. (s. f.). *Tailwind CSS documentation*. Recuperado el 12 de diciembre de 2026, de https://tailwindcss.com/docs

Universidad Católica del Cibao. (2024). *ISC 109 Proyecto Integrador de Conocimientos I: Contenido del programa* [Guía de entregas]. Plataforma Virtual UCATECI.

Vercel. (s. f.-a). *Next.js documentation*. Recuperado el 12 de diciembre de 2026, de https://nextjs.org/docs

Vercel. (s. f.-b). *Vercel documentation*. Recuperado el 12 de diciembre de 2026, de https://vercel.com/docs

World Wide Web Consortium. (2023). *Web Content Accessibility Guidelines (WCAG) 2.2* (W3C Recommendation). https://www.w3.org/TR/WCAG22/
