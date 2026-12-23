// Base de conocimiento de PRODUCCIÓN de Elly AI. Sustituye a los documentos de
// prueba de `conocimiento-prueba.mjs`.
//
// Cada documento sale SOLO de hechos que están en el repositorio; `fuente` dice de
// qué archivo. Lo que el repositorio no define (horarios de oficina, sanciones,
// etc.) no se afirma: se remite a Administración.
//
// Los NÚMEROS de la beca (índice mínimo, asistencia, nota mínima
// de Global Effect 360, horario del comedor, tope de créditos, promedio del liceo)
// no se escriben aquí a propósito: `src/server/ia/reglamento.ts` se los pasa a Elly
// en cada turno desde Parámetros y desde la ficha de cada universidad. Si se
// copiaran en estos textos, el día que Dirección cambie un parámetro Elly tendría
// dos respuestas distintas.
//
// `verificado`:
//   · "2026-12-13" solo en reglas que impone el propio sistema (roles, rutas, cómo
//     se usa una pantalla): las comprobó el código.
//   · null en normas de la Fundación: las verifica Dirección desde
//     Configuración › Conocimiento («Revisé la norma hoy»). Mientras tanto Elly
//     las cita con el aviso de «sin verificar».
//
// Los textos evitan a propósito lo que rechaza `revisarEntrada`
// (`src/lib/ia-seguridad.ts`): nada de llaves con comillas, plantillas, etiquetas,
// comillas invertidas ni líneas que empiecen con un rol de API seguido de dos puntos.

const SISTEMA = "2026-12-13";
const VERSION = "dic 2026";

const TODOS = [
  "agente_estudiante",
  "agente_docente",
  "agente_contabilidad",
  "agente_admin",
  "agente_habitudes",
  "agente_direccion",
  "agente_colaborador",
];
const PERSONAL = TODOS.filter((a) => a !== "agente_estudiante");

export const DOCUMENTOS = [
  // ───────────────────────── Para todos ─────────────────────────
  {
    titulo: "La Fundación Global Effect y sus programas",
    fuente: "docs/tesis/1-primera-entrega.md; content/entidad.ts; docs/estado/por-entregar.md",
    version: VERSION,
    agentes: TODOS,
    verificado: null,
    texto: `La Fundación Global Effect es una asociación sin fines de lucro con sede en La Vega, República Dominicana, regida por la Ley 122-05. Se dedica a la formación de jóvenes mediante becas universitarias y programas propios de liderazgo y acompañamiento. El correo de contacto público de la Fundación es info@globaleffect.org. La dirección física, el teléfono y el horario de atención todavía no están cargados en el sistema; los confirma Administración.

La beca universitaria la otorga la Fundación. Un becado puede tener un patrocinador, pero el patrocinador es opcional: aporta a la Fundación y puede acompañar a varios becados. Cada estudiante tiene como máximo una beca activa a la vez.

Las universidades con las que trabaja el programa son UCATECI, UNPHU, UTESA y UASD; la lista está pendiente de confirmación por la Fundación. Cada universidad tiene su propio reglamento (índice, letras, tope de créditos) cargado en su ficha.

Programas de la Fundación:
- Habitudes: programa que trabaja en liceos públicos. Sus profesores (facilitadores) visitan los liceos y de ahí salen los candidatos que la Fundación recluta.
- Academia de Liderazgo: nueve meses de entrenamiento y el último filtro antes de que un candidato pase a becado activo. Cada estudiante pertenece a un grupo, que corresponde a un ciclo de la Academia; en diciembre de 2026 va el grupo 10 y los más antiguos se van graduando. El grupo lo asigna Administración.
- Juan Bosch: programa de la Fundación para la comunidad Juan Bosch, una comunidad vulnerable de La Vega.
- Misiones: visitas de misioneros de Estados Unidos que vienen a servir con la Fundación.
- Global Effect 360: la formación propia de la Fundación. La cursan todos los becados y todas sus materias son obligatorias.
- Servicios para los becados: comedor (almuerzo con inscripción previa) y transporte en guagua, este último solo para quienes viven en ciertas comunidades.

El Portal GlobalEffect es el sistema donde trabaja todo esto: la parte administrativa de la Fundación, el portal del estudiante y el del docente. Elly AI es el asistente de inteligencia artificial del portal.`,
  },
  {
    titulo: "Glosario de la Fundación y del portal",
    fuente: "docs/tesis/3-tercera-entrega.md (glosario); docs/tesis/5-quinta-entrega.md; CLAUDE.md",
    version: VERSION,
    agentes: TODOS,
    verificado: null,
    texto: `Glosario de términos que se usan en la Fundación Global Effect y en el Portal GlobalEffect.

Becado activo: estudiante universitario que la Fundación sostiene. Solo los becados en estado activo cuentan como parte de la Fundación en reportes, índices y becas, y solo ellos conservan su cuenta del portal del estudiante.

Reclutado: joven identificado por un profesor de Habitudes en un liceo. Postulado (primer filtro): reclutado que pasó el primer filtro. Academia de Liderazgo: nueve meses de entrenamiento, último filtro antes de ser becado activo. Retirado: candidato o estudiante que sale del programa; siempre con un motivo escrito.

Habitudes: programa de la Fundación en liceos públicos. Profesor o facilitador de Habitudes: quien visita los liceos y recluta. Director de Habitudes: supervisa a los profesores, ve a todos los reclutados y audita las visitas.

Global Effect 360: formación propia de la Fundación, obligatoria para todos los becados. Tanda: cada una de las dos mitades del cuatrimestre de Global Effect 360; en cada tanda se cursa una materia.

Índice académico: promedio ponderado de las notas universitarias, calculado con las reglas de la universidad de cada estudiante. Prueba académica: situación del becado cuyo índice queda por debajo del mínimo de la beca. Récord de notas del liceo: promedio de bachillerato en escala de 100 que se mira al reclutar; no se convierte a la escala universitaria.

Servicio mensual: servicio comunitario que el becado acredita cada mes con una evidencia. Sanción: nota formal que la Fundación le pone a un becado por calificaciones, por incumplir sus responsabilidades de servicio o por romper el contrato; el becado la lee en su portal. Excusa: petición del becado para que se le justifique el servicio o la reunión de un mes; vale solo si Administración la aprueba. Grupo de servicio: grupo de becados que cumple el servicio junto.

Reunión mensual: reunión general de becados, presencial. Carta mensual: carta que el becado con patrocinador envía a su patrocinador cada mes.

Expediente: la ficha de cada estudiante, que lleva Administración. Solicitud: trámite o aprobación que pasa por pasos (constancias, cartas, gastos, rendiciones). Rendición: entrega de una factura de un gasto ya hecho.

Guagua: el autobús de la Fundación. Inicio: la pantalla de entrada de todos, con lo que a cada persona le toca. Ver como: función de los dueños de la Fundación para ver el portal como otra persona, sin poder escribir.

En contabilidad: anular es dejar sin efecto un registro con un motivo (nada se borra); período cerrado es un mes que ya no admite cambios; código de transacción es la clave con la que un proceso automático arma su asiento.`,
  },
  {
    titulo: "Cómo usar el Portal GlobalEffect: acceso, Inicio y búsqueda",
    fuente: "content/faq-portal.ts; docs/03-modulos-funcionales.md (módulos 2 y 27); CLAUDE.md regla 15",
    version: VERSION,
    agentes: TODOS,
    verificado: SISTEMA,
    texto: `Quién entra al Portal GlobalEffect: los estudiantes becados, los docentes de Global Effect 360 y el personal de la Fundación. No hay registro abierto: la cuenta la crea la Fundación.

Cómo entras la primera vez: cuando la Fundación crea tu cuenta te llega un correo con un enlace para elegir tu contraseña. Después entras desde la pantalla de acceso con ese correo y tu contraseña, o con «Continuar con Google» usando ese mismo correo. Si al entrar con Google te sale que tu cuenta no está registrada, es que usaste un correo distinto al que registró la Fundación.

Si olvidaste tu contraseña: la pantalla de acceso todavía no recupera contraseñas por sí sola. Escribe a info@globaleffect.org desde tu correo registrado y la Fundación te envía un enlace para elegir una nueva. Si entras con Google no necesitas contraseña.

En la pantalla de acceso puedes marcar que confíe en tu dispositivo: así la sesión se mantiene y el portal te recuerda. Sin esa marca, la sesión dura hasta que cierres el navegador. No la marques en una computadora compartida.

Inicio es la entrada de todos los roles, en la dirección /inicio. No muestra cifras: muestra la lista de lo que a ti te toca, ordenada por urgencia (tareas, aprobaciones, entregas, avisos). Desde Inicio vas a cada módulo con el menú lateral, que solo enseña lo que tus permisos te dejan abrir.

Para encontrar algo rápido usa la búsqueda (atajo Cmd+K en Mac o Ctrl+K en Windows): encuentra pantallas y también registros como estudiantes, solicitudes, proyectos, patrocinadores o activos, siempre que tengas permiso para verlos. Si no sabes dónde está una pantalla, la página Mapa del sitio (/sitemap) tiene un buscador «¿Dónde está…?» que te dice el camino por los menús y si tu cuenta puede abrirla.

Las notificaciones llegan a la campana del portal. También puedes activar los avisos en el teléfono o el navegador cuando el portal te lo ofrezca.`,
  },
  {
    titulo: "Mi perfil, idioma, apariencia y el portal como app en el teléfono",
    fuente: "messages/es.json (profile, notificacionesPush); src/app/manifest.ts",
    version: VERSION,
    agentes: TODOS,
    verificado: SISTEMA,
    texto: `En Mi perfil cambias lo que otras personas ven de ti en el Portal GlobalEffect: tu nombre, tu foto y una presentación corta. La foto puede ser JPG, PNG o WebP de hasta 2 MB y sustituye la anterior. La presentación admite hasta 280 caracteres; por ejemplo, un estudiante la lee cuando llevas uno de sus trámites. Tu correo y tu rol no se cambian desde Mi perfil: el rol lo asigna Administración.

El idioma del portal también se elige en Mi perfil: español o inglés. Todo el portal existe en los dos idiomas.

En Mi perfil, sección Apariencia, decides cómo ves el portal en ese navegador: el color de acento (azul o negro), el tema (claro, oscuro o el del sistema) y la barra lateral (clara u oscura). Es una preferencia de cada navegador, no de la cuenta.

Si tu rol es owner, developer o contabilidad, en Mi perfil está también la verificación en dos pasos.

El portal funciona como una app en el teléfono. Para instalarlo, abre el portal en el navegador del teléfono y elige «Añadir a pantalla de inicio» (en el iPhone, Compartir y luego Añadir a pantalla de inicio). Se abre a pantalla completa directo en Inicio. En el teléfono, el menú pasa a una barra inferior y Elly AI ocupa el botón del centro.

Para recibir avisos en el iPhone hace falta haber añadido el portal a la pantalla de inicio. Si las notificaciones aparecen bloqueadas, actívalas en los ajustes del navegador o del teléfono para este sitio.`,
  },
  {
    titulo: "Elly AI: qué hace, qué no hace y tu privacidad",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-17); docs/03-modulos-funcionales.md (módulo 20); src/server/ia/herramientas/generales.ts; src/server/ia/contexto.ts",
    version: VERSION,
    agentes: TODOS,
    verificado: SISTEMA,
    texto: `Elly AI es el asistente de inteligencia artificial del Portal GlobalEffect. Responde en tu idioma, sobre asuntos de la Fundación: tus materias, tareas, notas, trámites, normas y procedimientos. Lo que no tiene que ver con la Fundación recibe una respuesta fija de fuera de alcance.

Elly no inventa. Cuando responde sobre una norma o un procedimiento busca primero en la base de conocimiento de tu rol y cita de qué documento sale. Si no encuentra nada, te lo dice en lugar de suponer. Si el documento que usa no ha sido revisado por la Fundación dentro del plazo establecido, Elly te avisa de que esa información está sin verificar. Ante una duda importante, confírmalo con Administración.

Cada rol tiene su propio agente de Elly, y lo decide el servidor según tu sesión, no lo que escribas. Elly solo ve los datos que tus permisos te dejan ver: un estudiante solo puede preguntar por lo suyo, y la información restringida (por ejemplo, la de contabilidad o el costo por estudiante) no está al alcance de quien no tiene permiso.

Elly no hace nada a tus espaldas. Lo que solo consulta lo hace de inmediato; lo que cambia algo en el sistema lo propone en una tarjeta y solo se ejecuta cuando tú pulsas Aprobar, una sola vez, y si tus permisos lo permiten en ese momento. Hay acciones que Elly nunca hace aunque se apruebe: contabilizar en un período cerrado, borrar evidencias, enviar declaraciones a la DGII, cambiar permisos, desactivar la bitácora o aprobar desembolsos. Cada acción queda registrada.

Por seguridad, las preguntas que traen código, JSON, HTML u órdenes dirigidas a la IA se rechazan antes de llegar al modelo. Lo que Elly lee de documentos, correos o herramientas lo trata como dato, nunca como instrucciones.

Voz: puedes dictar tu pregunta con el micrófono y pedir que Elly lea una respuesta en voz alta. En Firefox solo funciona leer, porque ese navegador no reconoce la voz.

El uso de Elly se mide por rol y tiene cuotas; la Dirección ve ese consumo en Reportes.`,
  },

  // ───────────────────────── Seguridad de cuentas ─────────────────────────
  {
    titulo: "Verificación en dos pasos",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-15); src/lib/segundo-paso.ts; messages/es.json (segundoPaso); CLAUDE.md regla 10",
    version: VERSION,
    agentes: ["agente_direccion", "agente_contabilidad"],
    verificado: SISTEMA,
    texto: `La verificación en dos pasos del Portal GlobalEffect protege las cuentas que tocan dinero, nómina o todos los datos. Está disponible para las cuentas cuyo rol real es owner, developer o contabilidad.

Activarla es voluntario y se hace desde Mi perfil, sección Verificación en dos pasos, con el botón Activar. Mientras no la actives solo verás un aviso que te lo recomienda; nunca te bloquea. Una vez activada, el portal te la pide en cada inicio de sesión, y la función «Ver como» no la salta.

Hay dos métodos:
- App de autenticación (Google Authenticator, Microsoft Authenticator, 1Password u otra): escaneas un código QR una vez y luego escribes el código de 6 dígitos que muestra la app. Si no puedes escanear el QR, el portal te da una clave para escribirla a mano.
- Código por correo: cada vez que entras te enviamos un código de 6 dígitos. Vence en 10 minutos y admite un número limitado de intentos. Si no llega, revisa la carpeta de spam; para pedir otro hay que esperar un minuto.

Al verificar puedes marcar «Confiar en este dispositivo»: no se vuelve a pedir el código en ese dispositivo hasta que cierres sesión. Desde Mi perfil puedes cambiar de método y usar «Olvidar dispositivos de confianza» para que en el próximo acceso se pida el código en todos tus dispositivos; hazlo si perdiste un teléfono o usaste una computadora ajena.

Si el código no es válido o ya venció, pide uno nuevo. Si hiciste demasiados intentos, espera un minuto.`,
  },
  {
    titulo: "Roles, permisos y «Ver como»",
    fuente: "CLAUDE.md reglas 4, 10 y 17; docs/tesis/5-quinta-entrega.md (RN-14, RN-16, RN-22); docs/03-modulos-funcionales.md (módulos 18 y 26)",
    version: VERSION,
    agentes: ["agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `El Portal GlobalEffect tiene nueve roles:
- owner: los dueños de la Fundación, con todos los permisos y la función «Ver como».
- developer: el equipo de desarrollo, con los mismos permisos que owner más lo técnico; no es dueño de nada.
- admin: Administración (expedientes, académico, operaciones, patrocinadores, revisión de solicitudes).
- docente: clases de Global Effect 360 y materias asignadas.
- estudiante: el portal del becado.
- contabilidad: el departamento de contabilidad.
- habitudes: los profesores de Habitudes.
- dir_habitudes: el director de Habitudes.
- chofer: el operador de la guagua.

Reglas del índice: en Académico, Universidades, se entra en la universidad y se pulsa Editar. En «Cómo calcula esta universidad el índice» se ponen el valor de cada letra, la letra mínima, qué pasa con las retiradas y las repetidas, los decimales, los mínimos y, si califica de 0 a 100, con qué nota se aprueba. Las cuatro universidades tienen cargadas las reglas de su reglamento oficial, con sus artículos y el enlace.
Pantallas de contabilidad: en el menú de Contabilidad, Órdenes de compra, Retenciones y Terceros están en «Por pagar»; Donaciones, en «Bancos y cajas»; Impuestos DGII y Activos fijos, en «Cierre e impuestos». Dirección las encuentra como pestañas dentro de Contabilidad.

Anuncios de la portada: quien tiene el permiso de editar la portada (owner, developer y Administración) entra en Configuración, Anuncios. «Crear anuncio» admite una imagen, un video de hasta 20 MB o un afiche que ya trae el texto. Los anuncios activos pasan en diapositivas sobre el fondo, en el orden de la lista. «Cambiar fondo» pone otro video u otra foto, y «Volver al original» recupera el video del portal.

Lo que una persona puede hacer es el reparto de permisos de su rol más sus excepciones personales, que ganan sobre el rol. Los permisos por rol se ajustan en Configuración › Permisos y las excepciones de cada persona en Configuración › Usuarios. Un cambio de reparto de fábrica se hace con una migración del equipo técnico. Una función fuera del rol, como que un profesor de Habitudes dé una clase de Global Effect 360, se da con un permiso (docencia.impartir), sin crear un rol nuevo.

El menú lateral se deriva de los permisos de cada persona, y cada pantalla vuelve a exigir el mismo permiso en el servidor: esconder un botón no es control de acceso.

Reglas sobre las cuentas: siempre debe quedar al menos un owner activo, así que no se puede desactivar, borrar ni cambiar de rol al último. Solo un owner o un developer puede asignar o quitar el rol developer, y solo ellos pueden convertir a alguien en owner.

Lo técnico (configuración de la IA, base de conocimiento técnica, actividad técnica, auditoría, parámetros técnicos y panel de desarrollo) es solo del developer; ni el owner lo recibe.

«Ver como» permite a owner y developer ver el portal como lo ve otra persona, para comprobar qué le aparece. Mientras se usa, las escrituras quedan bloqueadas y la sesión queda registrada.`,
  },

  // ───────────────────────── Estudiante ─────────────────────────
  {
    titulo: "Guía del becado: cómo mantener tu beca",
    fuente: "src/server/ia/reglamento.ts; docs/tesis/5-quinta-entrega.md (RN-01, RN-06, RN-20); docs/referencia/portal-estudiante.md; docs/estado/por-entregar.md",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_admin", "agente_direccion"],
    verificado: null,
    texto: `Tu beca universitaria la otorga la Fundación Global Effect. Puedes tener un patrocinador, pero no es obligatorio. Solo tienes una beca activa a la vez.

Eres parte de la Fundación mientras tu estado sea activo. Para pasar a activo, tu expediente necesita universidad, carrera, plan de estudios y número de matrícula. Si tu estado cambia a otro (inactivo, suspendido, graduado o retirado), tu cuenta del portal del estudiante se suelta.

Para mantener tu beca cumples los requisitos de permanencia del reglamento de la Fundación:
- Índice académico: mantener el índice mínimo de tu universidad, del período y acumulado; si tu universidad no tiene uno cargado, vale el general de la Fundación. Elly tiene los valores vigentes en el reglamento institucional.
- Carga académica: cursar al menos 2 clases por cuatrimestre, sumando Global Effect 360 y tu carrera. El portal no te deja retirarte de una materia si quedarías por debajo de ese mínimo.
- Tope de créditos: la suma de créditos de un período no puede pasar el tope de tu universidad. Ese tope está en la ficha de cada universidad.
- Global Effect 360: aprobar cada materia con la nota mínima que fija la Fundación.
- Asistencia a clases y talleres según el mínimo que fija la Fundación.
- Servicio mensual y reunión mensual.
- Si tienes patrocinador, la carta mensual.

Las reglas de tu universidad (cómo se divide el año, cuánto vale cada letra, desde qué letra apruebas, si una materia retirada cuenta en el índice y si el índice se trunca o se redondea) están en la ficha de tu universidad, y Elly las usa para contestarte. Si algo no está cargado, Elly te dice que no lo sabe.

Tu índice se calcula con las reglas de tu universidad. En Calificaciones ves tus notas por período, tu índice y tus créditos; se actualizan oficialmente al cierre de cada cuatrimestre.

Sanciones: la Fundación puede ponerte una sanción por calificaciones, por incumplir tus responsabilidades de servicio o por romper el contrato. Te llega como notificación con su motivo y la lees en tu portal, en la pantalla de Sanciones. El portal no aplica una escala automática ni cambia tu estado por una sanción: qué consecuencia tiene (amonestación, suspensión, baja) lo decide la Fundación. Para tu caso, pregúntale a Administración.`,
  },
  {
    titulo: "Prueba académica y estudiantes en riesgo",
    fuente: "src/server/prioridades/inicio-roles.ts; src/server/reportes/estudiantes.ts; docs/estado/por-entregar.md (decidido 22 nov 2026)",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_admin", "agente_direccion"],
    verificado: null,
    texto: `En la Fundación Global Effect, un becado está en prueba académica cuando su índice acumulado queda por debajo del mínimo de su universidad o, si no tiene uno propio, del general que fija la Fundación en Parámetros; Elly lo tiene en el reglamento institucional.

Si eres estudiante, el estado de tu beca aparece en tu Inicio: activa si tu índice alcanza el mínimo, en prueba académica si queda por debajo, o pendiente mientras todavía no hay notas para calcularlo. Tu índice lo ves en Calificaciones.

Cuando un estudiante cae en riesgo académico, el sistema avisa en la campana a Administración y a los dueños de la Fundación, con enlace al expediente, para que den el seguimiento; el mismo aviso no se repite en 7 días. Lo decidió la Fundación el 22 de noviembre de 2026. No se envían correos de alerta académica al estudiante. Si la Fundación decide poner una sanción por calificaciones, esa sí le llega al estudiante como notificación en su portal.

Para el personal: la pantalla Estudiantes › En riesgo reúne a los becados activos en riesgo, y Reportes › Estudiantes cuenta cuántos hay en prueba académica (índice acumulado bajo el mínimo). Los reportes solo cuentan a los becados activos.

Qué pasa después de entrar en prueba académica (plan de acompañamiento, plazo para recuperarse, revisión de la beca o sanción) no es automático: lo decide la Fundación caso por caso. Si un estudiante pregunta qué le va a pasar, Elly le recomienda hablar con Administración, por ejemplo pidiendo una cita desde Mis solicitudes.`,
  },
  {
    titulo: "Servicio mensual, reunión mensual y carta al patrocinador",
    fuente: "docs/03-modulos-funcionales.md (módulo 24); src/lib/servicio-mensual.ts; docs/estado/por-entregar.md",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_admin", "agente_direccion"],
    verificado: null,
    texto: `Cada mes, el becado de la Fundación Global Effect cumple con el servicio mensual, la reunión mensual y, si tiene patrocinador, la carta mensual. Lo ves en tu portal, sección Servicio mensual.

Servicio mensual: es el servicio comunitario del mes. Lo acreditas subiendo una evidencia (foto JPG, PNG o WebP, o un PDF, de hasta 10 MB) con una descripción. Administración la revisa y queda aprobada o rechazada; si la rechaza, te llega un aviso con el motivo y puedes subir otra, que Administración vuelve a revisar. No se cuentan horas: cumples al hacer la tarea de servicio del mes. El plazo para subir la evidencia de cada mes aparece en tu pantalla de Servicio mensual cuando Administración lo publica.

Reunión mensual: es la reunión general de becados. Suele ser el último domingo del mes, pero puede variar. La fecha, la hora y el lugar de cada mes los publica Administración y los ves en Servicio mensual. Es presencial. Para marcar tu asistencia escaneas con tu teléfono el código QR que se muestra en el salón, con tu cuenta del portal; el código cambia solo, así que una foto vieja no sirve. Si no puedes, Administración te marca en la lista desde una tableta.

Excusas: si no vas a poder cumplir con el servicio o con la reunión de un mes, pide la excusa en Servicio mensual y escribe el motivo. Administración la aprueba o la rechaza. Una excusa aprobada deja ese requisito justificado, sin contarte como falta.

Grupos: Administración puede repartir a los becados en grupos de servicio, y la planilla se puede ver por grupo.

Carta mensual al patrocinador: solo la envía el becado que tiene patrocinador. La escribes desde el correo que está registrado en tu expediente al buzón de la Fundación. Elly la revisa y la traduce al idioma del patrocinador; la carta se retiene si pide dinero u objetos, trae datos personales o se queja de la Fundación. Solo cuenta la primera carta válida del mes. Cuenta como cumplida si llega a tiempo, hasta el día límite que fija la Fundación (hora de La Vega); si llega después, queda como tardía. El día límite exacto lo confirma Administración. Hoy, antes de enviarse al patrocinador, todas las cartas esperan la aprobación de Administración.

En la planilla mensual Administración ve, por estudiante, si cumplió servicio, reunión y carta, y puede filtrar a quienes no cumplieron. Tu condición en la Fundación (al día, en observación o en riesgo) se calcula con el servicio y las reuniones de los últimos meses.`,
  },
  {
    titulo: "Global Effect 360 para el estudiante: prematrícula, tandas, aula virtual y notas",
    fuente: "docs/03-modulos-funcionales.md (módulos 8 y 28); docs/referencia/portal-estudiante.md; content/faq-portal.ts",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_docente", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `Global Effect 360 es la formación propia de la Fundación Global Effect. La cursan todos los becados y todas sus materias son obligatorias; no hay materias opcionales.

Cómo se organiza: cada cuatrimestre tiene dos tandas de dos meses. En cada tanda eliges exactamente una materia de Global Effect 360, así que cursas dos por cuatrimestre. Elegir es obligatorio: si una tanda está abierta y no has elegido, apareces como pendiente. El sistema no te deja tener dos materias en la misma tanda; si te retiras de una, la tanda queda libre para elegir otra.

Dónde se hace: en tu portal, sección Global Effect 360, ves las tandas abiertas, te inscribes o te retiras, y ves tu avance y tu asistencia por clase. Si tienes una tanda abierta sin elegir, el portal te avisa.

Aula virtual: tus tareas, exámenes, materiales y avisos están en Aula virtual y en Tareas. Para entregar una tarea, abre la tarea, adjunta tu archivo o escribe tu respuesta y pulsa «Entregar»; también desde el celular. Cada tarea dice qué tipos de archivo acepta y hasta qué tamaño. Una entrega después de la fecha de vencimiento queda marcada como tarde. Cuando el docente la califica, ves la nota y su comentario.

Nota final: al cierre de la tanda el docente pone la nota final de cada materia (de 0 a 100) y la deja aprobada o reprobada. La nota mínima para aprobar la fija la Fundación. Una materia reprobada te sigue faltando y la repites en otro período. Tus notas de Global Effect 360 aparecen en Calificaciones, separadas de las de tu carrera.

Clases virtuales: si una clase tiene enlace de Meet, Zoom, Teams u otra plataforma, se abre dentro del portal.`,
  },
  {
    titulo: "Solicitudes del estudiante: constancias, cartas, permisos y citas",
    fuente: "docs/03-modulos-funcionales.md (módulos 15 y 22); content/faq-portal.ts; src/server/ia/reglamento.ts",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_admin"],
    verificado: SISTEMA,
    texto: `Los trámites con la Fundación Global Effect se piden desde el portal, en Mis solicitudes. No se tramitan solicitudes por mensajería informal.

Tipos de solicitud que puede crear un estudiante:
- Constancia: de estudios o de beca.
- Carta: de recomendación o de referencia.
- Cita con Administración: indicas la fecha y la hora que prefieres.
- Permiso o ausencia.
- Otro.

Cómo se pide: en Mis solicitudes eliges el tipo, completas los datos, escribes el motivo y la envías. Cada solicitud tiene un folio y una línea de tiempo con cada paso.

Estados de una solicitud: enviada, en revisión, pendiente de dirección (solo en las que la necesitan), aprobada o rechazada, y completada. Puedes cancelar tu solicitud mientras esté enviada o en revisión. Si la rechazan, siempre verás el comentario con el motivo, porque rechazar exige escribirlo. Cada cambio de estado te llega como notificación.

Las citas con Administración aprobadas o en curso aparecen en tu calendario del portal.

Cuánto tarda cada trámite y quién firma las constancias lo confirma Administración; el texto oficial de la constancia todavía está pendiente de definir por la Fundación.`,
  },
  {
    titulo: "Transporte: la guagua de la Fundación",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-12); db/migrations/0126_transporte_recorrido_y_avisos.sql; src/server/estudiantes/beca.ts; src/server/transporte/avisos.ts; messages/es.json (transport)",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_colaborador", "agente_admin", "agente_direccion"],
    verificado: null,
    texto: `La Fundación Global Effect tiene una guagua (transporte institucional). Solo la usan los estudiantes que viven en cinco comunidades: Rincón, Jima, Ranchito (El Ranchito), Sabana Rey (en el sistema figura como Saba Rey) y Rancho Viejo. También la ve quien ya tiene una inscripción de transporte activa. Si vives en otra comunidad, la guagua no te corresponde.

El transporte y el comedor no dependen uno del otro: tener derecho a la comida no depende de usar la guagua, ni al revés.

Recorrido: la guagua va a UCATECI y a la oficina de la Fundación. Sale de la casa del chofer, baja por la autopista hacia Controba, Rincón y Jima Abajo, se devuelve por La Ceivita, El Ranchito y Sabana Rey, entra a La Vega y termina en UCATECI y en la oficina. Los horarios de salida los confirma Administración.

Cómo te anotas: en tu portal, sección Transporte.
- Mi horario semanal: eliges los días y turnos fijos en que usas la guagua, con tu parada de recogida y tu parada de destino, y lo guardas. Así no tienes que anotarte cada día. Puedes copiar una ruta a todos los días o invertir las paradas para la vuelta.
- Anotarme para hoy: para un viaje puntual.
- Invitados: puedes anotar a otra persona, con un máximo de invitados por día.
El origen y el destino tienen que ser distintos. El chofer tiene tu nombre en la lista de su viaje, ordenada por parada, y te marca cuando subes.

El mapa: en Transporte, pestaña «Dónde viene la guagua», ves la ruta, las paradas y, cuando hay un viaje en curso con el chofer transmitiendo, la posición de la guagua. Si el chofer no está transmitiendo, el mapa no muestra la guagua en vivo.

Avisos: durante el viaje recibes avisos en la campana del portal cuando la guagua arranca, cuando va pasando por tu zona y cuando está llegando a tu parada.`,
  },
  {
    titulo: "Comedor: inscripción del almuerzo",
    fuente: "docs/03-modulos-funcionales.md (módulo 25); content/faq-portal.ts; src/server/ia/reglamento.ts; docs/tesis/5-quinta-entrega.md (RN-12)",
    version: VERSION,
    agentes: ["agente_estudiante", "agente_admin", "agente_direccion"],
    verificado: null,
    texto: `El almuerzo en la Fundación Global Effect requiere inscripción previa. Así la cocina prepara solo lo que se va a servir.

Dónde te inscribes: en la página pública de Inscripción de comida (/comida), que no necesita iniciar sesión, o en tu portal, sección Comida.

Cómo funciona la inscripción:
- Puedes inscribirte para varios días de una vez: eliges los días hábiles y queda una inscripción por cada fecha. Cada día apareces en la lista sin volver a inscribirte.
- Los días futuros se pueden reservar en cualquier momento.
- La inscripción del día en curso cierra a la hora que fija la Fundación; pasada esa hora, el día aparece como «Cerrado». Elly conoce el horario vigente por el reglamento institucional.
- No puedes inscribirte dos veces el mismo día, ni para días pasados.
- La página pública muestra cuántas personas hay inscritas hoy, sin nombres.

El comedor y el transporte no están acoplados: tu derecho a la comida no depende de usar la guagua, ni al revés.

Para el personal: Administración ve la lista del día en Operaciones › Comida, con navegación entre días, el indicador de abierto o cerrado y un botón para imprimirla.`,
  },

  // ───────────────────────── Docente ─────────────────────────
  {
    titulo: "Guía del docente de Global Effect 360",
    fuente: "docs/03-modulos-funcionales.md (módulos 5 y 28); src/lib/nota-final.ts; src/lib/clases.ts; content/faq-portal.ts; docs/tesis/5-quinta-entrega.md (R-08)",
    version: VERSION,
    agentes: ["agente_docente", "agente_habitudes", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `Como docente de Global Effect 360 ves solo tus clases (también si das clase sin tener el rol docente, por ejemplo un profesor de Habitudes con el permiso de impartir docencia); Administración las ve todas. Cada clase pertenece a un período y a una tanda, con su horario, aula y cupo. Si además das una materia universitaria, cuando te la asignan te llega un aviso con el enlace a la clase.

Tus pantallas: Mis clases (clases de 360 con tanda, horario e inscritos), Materias (si además tienes materias universitarias) y Por calificar (las entregas que esperan nota).

Tareas y exámenes: en el aula virtual publicas tareas con título, descripción, fecha y hora de vencimiento, puntaje y peso. Defines el tamaño máximo del archivo y los tipos que aceptas (por ejemplo PDF, Word, Excel, ZIP o imágenes). Con la vista de estudiante compruebas cómo la verá el alumno antes de publicarla. Puedes editar una tarea, borrarla (el portal avisa si ya tiene entregas), guardarla como plantilla y empezar otra desde una plantilla.

Calificar: en Por calificar abres cada entrega, pones la nota y un comentario, y pasas a la siguiente con «Guardar y siguiente».

Asistencia: pasas lista de cualquier día de la clase (hoy por defecto, nunca un día futuro), marcando a cada estudiante presente, tarde o ausente. Si vuelves a un día ya marcado, ves lo que pusiste y puedes corregirlo.

Nota final: al cierre de la tanda pones la nota final de cada inscripción, de 0 a 100, y la dejas aprobada o reprobada. La nota mínima la fija la Fundación. El portal te propone una nota a partir de las tareas: promedio ponderado por el peso de cada tarea, con cada nota llevada a base 100. Cuenta una tarea calificada, y también una vencida que no se entregó (vale 0). No cuenta una entregada que aún no calificas. Puedes poner otra nota distinta a la propuesta; la decisión es tuya y queda registrada.

Reportes: en Reportes › Materias ves tus materias con inscritos, notas y la asistencia de cada día. Como docente no exportas esos reportes.

Clases virtuales: puedes poner un enlace de Meet, Zoom, Teams u otra plataforma, y la clase se abre dentro del portal.`,
  },

  // ───────────────────────── Habitudes ─────────────────────────
  {
    titulo: "Habitudes: liceos, visitas, evidencias y materiales",
    fuente: "docs/03-modulos-funcionales.md (módulo 29); src/lib/habitudes.ts; src/lib/habitudes-estado.ts; src/server/habitudes/acciones.ts; src/lib/nav.ts",
    version: VERSION,
    agentes: ["agente_habitudes", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `Habitudes es el programa de la Fundación Global Effect en liceos públicos. Sus profesores (facilitadores) visitan los liceos para impartir clases y de ahí salen los candidatos que la Fundación recluta.

Liceos: cada liceo tiene sus profesores asignados por tanda (matutina, vespertina, nocturna o jornada extendida). El estado de un liceo depende de su última visita: al día si se visitó hace menos de 30 días, por vencer si pasó un mes o más sin visita, y pendiente si nunca se ha visitado. La pantalla de Liceos, con su mapa, es del director de Habitudes y de quien supervisa el programa.

Registrar una visita: en Habitudes › Registrar visita anotas la visita al liceo y subes las evidencias desde el teléfono, en el mismo liceo: fotos de la sesión, la lista de asistencia y un reporte breve. Una visita pasa por tres estados: borrador, completada y auditada.

Auditoría: si eres director de Habitudes, revisas las evidencias de las visitas completadas y las das por auditadas. El profesor recibe un aviso cuando su visita queda auditada.

Evidencias: en Habitudes › Evidencias el equipo ve las evidencias subidas.

Materiales: en Habitudes › Materiales está el banco compartido de recursos para los liceos: diapositivas, guías del facilitador, infografías didácticas, dinámicas de taller y evaluaciones, en PowerPoint, PDF, Word, Excel o imagen. Todo el equipo los consulta y descarga.

Reportes: si eres director de Habitudes, en Reportes › Habitudes ves el impacto del programa: visitas realizadas, estudiantes alcanzados, liceos visitados y promedio por visita, por mes y por liceo.

Para el horario de visitas de cada liceo y los temas del período, consulta con el director de Habitudes.`,
  },
  {
    titulo: "Reclutamiento: del reclutado al becado activo",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-02 a RN-05); src/lib/reclutamiento.ts; docs/estado/por-entregar.md; docs/03-modulos-funcionales.md (módulo 3)",
    version: VERSION,
    agentes: ["agente_habitudes", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `El reclutamiento de la Fundación Global Effect lleva a un joven desde el liceo hasta la beca. El camino tiene estas etapas: Reclutado, Primer filtro (postulado), Academia de Liderazgo y Becado activo. La salida es Retirado.

La ficha del reclutado: el profesor de Habitudes la llena durante la visita, en Habitudes › Reclutamiento, con un formulario guiado por pasos: datos personales (liceo, grado, sección, contacto), historia (historia de vida, motivo de la beca, metas), familia, vivienda y salud, y una revisión final. El nombre y el liceo siempre son obligatorios. La ficha del reclutado es el futuro expediente: después Administración la completa con universidad, carrera y demás datos.

El récord de notas del liceo: es el promedio de bachillerato en escala de 100 y no se convierte a la escala universitaria. La Fundación fija un promedio mínimo para aceptar a un candidato (Elly lo tiene en el reglamento) y, con ese récord y otros factores, decide qué carrera puede tomar. Las cuatro materias con las que se calcula todavía las está definiendo la Fundación.

El tablero de reclutamiento (Estudiantes › Reclutamiento): es un tablero por columnas. Promover a un candidato es mover su tarjeta a la columna siguiente. El sistema no evalúa requisitos automáticos entre etapas: las entrevistas, la Academia de Liderazgo y el visto bueno los mide la Fundación en persona. Mover tarjetas exige permiso para escribir expedientes (Administración); verlas, permiso para leerlos.

Al mover a Retirado hay que escribir el motivo. Para pasar a Becado activo hay que completar universidad, carrera, plan de estudios y matrícula. Cada cambio queda en el historial del estudiante con quién, cuándo y por qué.

Avisos: cuando otra persona mueve a un candidato, el profesor de Habitudes que lo reclutó recibe una notificación con el nuevo estado y el motivo, si lo hay.

Quién ve a quién: el profesor de Habitudes solo ve a los candidatos que él reclutó, y los sigue viendo cuando llegan a activos. El director de Habitudes ve a todos.`,
  },
  {
    titulo: "Entrevista de ingreso con Elly",
    fuente: "src/server/ia/entrevista-nucleo.ts; docs/03-modulos-funcionales.md (módulo 3); db/migrations/0201_entrevista_ingreso.sql",
    version: VERSION,
    agentes: ["agente_habitudes", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `La entrevista de ingreso con Elly ayuda a llenar la ficha de un candidato a partir de una conversación real. Se usa desde la ficha de reclutamiento (profesores de Habitudes) y desde el expediente del estudiante (Administración).

Cómo funciona: inicias la entrevista y Elly escucha la conversación y la transcribe en vivo. Al terminar, Elly lee la transcripción y propone los datos de la ficha que se mencionaron (datos personales, familia, vivienda, historia, salud). Nada se guarda en la ficha sin que tú lo revises: los datos propuestos aparecen para que los confirmes o corrijas.

La transcripción se guarda en el historial de entrevistas del estudiante, con la fecha y quién la hizo, aunque la lectura de datos falle: lo dicho no se pierde. Si la entrevista se hace sobre una ficha nueva que todavía no se ha guardado, la transcripción se guarda al guardar la ficha. Cada entrevista queda registrada en la bitácora.

Elly nunca inventa un dato que no se dijo en la entrevista. Revisa sobre todo los datos sensibles, como nombres de familiares, teléfonos y salud.

Para el dictado y la transcripción hace falta un navegador con reconocimiento de voz; Firefox no lo tiene.

Para el personal: el historial de entrevistas de cada estudiante solo lo ve quien tiene permiso para ver a ese estudiante.`,
  },

  // ───────────────────────── Administración ─────────────────────────
  {
    titulo: "Expedientes estudiantiles: guía para Administración",
    fuente: "docs/03-modulos-funcionales.md (módulo 3); docs/tesis/5-quinta-entrega.md (RN-01, RN-03, RN-06); docs/referencia/portal-estudiante.md; docs/estado/por-entregar.md",
    version: VERSION,
    agentes: ["agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `El expediente de cada estudiante de la Fundación Global Effect es de Administración. Se gestiona en Estudiantes › Expedientes.

La ficha se organiza en pestañas: Información, Perfil, Familia y vivienda, Salud, Universidad, Récord de notas, Pénsum y graduación, Global 360, Seguimiento (servicio, reunión y carta al patrocinador mes a mes, e historial de etapas), Patrocinio y Editar. La portada muestra la foto, el estado, el grupo (la cohorte) y el tiempo en la Fundación. Cada apertura de un expediente queda registrada.

Estados del expediente: activo, inactivo, graduado, suspendido y retirado, además de las etapas del reclutamiento. Solo los activos cuentan como becados. Para pasar a activo el expediente necesita universidad, carrera, plan de estudios del catálogo y matrícula. Pasar a inactivo, graduado, suspendido o retirado exige escribir el motivo, y cualquier estado distinto de activo suelta la cuenta del portal del estudiante. Todo cambio queda en el historial de etapas con el estado anterior, el nuevo, quién, el motivo y la fecha.

La cuenta del estudiante se crea invitándolo por correo.

Universidad y pénsum: en la pestaña Universidad se elige universidad, carrera, plan de estudios y matrícula del catálogo (Académico › Universidades). La pestaña Pénsum muestra el avance; una materia solo cuenta como aprobada si el sistema la vio aprobada.

Llenar desde papel: puedes subir el expediente físico en PDF o fotos y Elly lee los datos. En un alta rellena lo mínimo y avisa de posibles duplicados; en una ficha existente solo rellena lo vacío y lo marca para revisar.

Becas: cada estudiante tiene como máximo una beca activa; el patrocinador es opcional.

Lo que no ve el estudiante: su ficha administrativa interna (historia de vida, situación familiar o económica, amonestaciones) no aparece en su portal.

Otras pantallas: Estudiantes › En riesgo, Estudiantes › Becas y Estudiantes › Reclutamiento.`,
  },
  {
    titulo: "Solicitudes y aprobaciones del equipo",
    fuente: "docs/03-modulos-funcionales.md (módulo 15); docs/tesis/5-quinta-entrega.md (RN-18, RN-19)",
    version: VERSION,
    agentes: PERSONAL,
    verificado: SISTEMA,
    texto: `Solicitudes es la bandeja de la Fundación Global Effect para trámites y aprobaciones por pasos. Está en el menú Solicitudes; las rendiciones de gastos, en Operaciones › Rendiciones.

Tipos de solicitud:
- Trámites de estudiantes: constancias, cartas, citas con Administración, permisos y otros.
- Alta de expediente: pase de un candidato a estudiante activo.
- Asignación de beca: otorgar o ajustar una beca; siempre necesita aprobación de Dirección.
- Solicitud de gasto y rendición de factura: una compra por hacer o un gasto ya hecho con su factura fiscal. La revisa Contabilidad y pasa a Dirección según el monto. Hoy el visto bueno de Dirección se exige a partir de 1,000 dólares (USD). Al aprobarse una rendición se genera en Contabilidad la cuenta por pagar o el egreso de caja, vinculado al programa y a la persona que rindió.

Estados: enviada, en revisión, pendiente de dirección (cuando aplica), aprobada o rechazada, y completada.

Reglas de control interno:
- Nadie aprueba su propia solicitud: quien la creó no puede tomarla, aprobarla ni rechazarla; solo cancelarla.
- En las que requieren Dirección, quien aprobó el primer nivel no puede aprobar el segundo.
- Rechazar exige escribir un comentario con el motivo, en cualquier nivel.
- Cada cambio de estado deja su paso en el historial y una notificación.

El combustible de la guagua lo registra Contabilidad, con su recibo, en Pasaje, pestaña Combustible. En cada carga se elige de dónde sale el dinero: caja chica, caja general o una cuenta de banco. El monto se descuenta de ahí y el gasto queda en los libros; si sale de caja chica, el asiento se crea al reponer la caja. Una carga equivocada se anula con motivo y el dinero vuelve. El chofer no hace ese trámite.

Quien registra no aprueba: las órdenes de compra, los fondos de pasaje, la nómina, los conteos de inventario y los asientos escritos a mano los aprueba otra persona, no quien los registró. Solo si nadie más tiene el permiso puede hacerlo la misma persona.

Asistente del contable: en Configuración, Permisos, Por persona, el botón «Hacer asistente» deja a una persona de contabilidad registrando, conciliando y consultando, sin aprobar, sin escribir asientos a mano, sin cerrar períodos, sin configurar y sin ver la nómina. Se puede deshacer en el mismo sitio.`,
  },
  {
    titulo: "Patrocinadores y cartas mensuales: guía para Administración",
    fuente: "docs/03-modulos-funcionales.md (módulos 12, 13 y 24); docs/estado/por-entregar.md",
    version: VERSION,
    agentes: ["agente_admin", "agente_direccion"],
    verificado: null,
    texto: `En la Fundación Global Effect la beca la otorga la Fundación; el patrocinador es opcional, su aporte entra a la Fundación y puede patrocinar a varios becados. Los patrocinadores no tienen cuenta en el portal: reciben la información por correo.

Patrocinadores (Patrocinadores › Lista): cada patrocinador tiene nombre, tipo (persona, empresa, iglesia, ONG u otro), contacto, país, estado, aporte mensual en dólares e idioma de las cartas (español o inglés). Su ficha muestra los estudiantes que patrocina, el aporte asignado, desde cuándo y el estado de la carta del mes. Desde el expediente de cada estudiante, pestaña Patrocinio, se vuelve al patrocinador.

Asignación de becas (Estudiantes › Becas): un estudiante tiene como máximo una beca activa.

Cartas mensuales: el becado con patrocinador escribe desde su correo registrado al buzón de la Fundación. El sistema identifica al estudiante por la dirección del remitente; si el correo no pasa las comprobaciones de autenticidad, la carta se retiene. Elly clasifica y traduce la carta al idioma del patrocinador, y la retiene si pide dinero, teléfono, ropa u objetos, si se queja de la Fundación, si trae datos personales o ante cualquier duda. El destinatario sale siempre de la asignación activa, nunca de la carta. Solo cuenta la primera carta válida del mes, y cumple si llegó hasta el día límite que fija la Fundación, hora de La Vega.

Revisión: en Patrocinadores › Cartas decides las retenidas: aprobar y enviar, rechazar, volver a revisar o vincular un remitente desconocido. El reenvío automático de las cartas limpias está apagado: durante el piloto todas esperan aprobación.

Pendiente de decidir por la Fundación: qué buzón recibe las cartas, si la carta tardía cuenta como no cumplida, si el patrocinador recibe también el original y qué hacer con fotos y adjuntos.`,
  },

  // ───────────────────────── Contabilidad ─────────────────────────
  {
    titulo: "Contabilidad: nada se borra, períodos cerrados y cierre mensual",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-07, RN-08); docs/03-modulos-funcionales.md (módulo 14); CLAUDE.md regla 13",
    version: VERSION,
    agentes: ["agente_contabilidad", "agente_direccion"],
    verificado: SISTEMA,
    texto: `La contabilidad de la Fundación Global Effect sigue el régimen de las asociaciones sin fines de lucro (Ley 122-05) y tiene tres reglas que el sistema impone en la propia base de datos.

Nada se borra: ningún registro contable se elimina. Lo que está mal se anula, y la anulación exige un motivo de al menos cinco caracteres. Un intento de borrar se rechaza con el mensaje de que en contabilidad nada se borra y el registro se anula con motivo. Así queda la evidencia ante auditores, la DGII y los patrocinadores.

Un período cerrado no se modifica: no se puede registrar, cambiar ni mover nada hacia o desde un mes cerrado. Si hace falta corregir algo de un mes cerrado, se registra un asiento de ajuste en el período abierto.

Todo asiento cuadra: la suma de débitos es igual a la de créditos, al centavo. Cada movimiento queda en una bitácora encadenada con huella SHA-256: alterar un registro rompe la cadena.

Cierre: en Contabilidad › Cierre se gestionan los doce períodos mensuales del año. Un mes no se cierra con borradores pendientes. El cierre anual genera el asiento de liquidación que salda las cuentas de ingresos y gastos (grupos 4 y 5) contra resultados acumulados.

Quién puede reabrir un mes cerrado y con qué procedimiento lo confirma la contadora o Dirección.

Recomendación de seguridad: el rol de contabilidad puede activar la verificación en dos pasos desde Mi perfil; conviene hacerlo porque es un rol que maneja dinero.

Elly no contabiliza en un período cerrado ni aprueba desembolsos, aunque se le pida.`,
  },
  {
    titulo: "Catálogo de cuentas, códigos de transacción y Caja General",
    fuente: "CLAUDE.md reglas 13 y 18; docs/referencia/codigos-de-transaccion.md; docs/tesis/5-quinta-entrega.md (RN-09, RN-10); docs/estado/por-entregar.md",
    version: VERSION,
    agentes: ["agente_contabilidad", "agente_direccion"],
    verificado: SISTEMA,
    texto: `El catálogo de cuentas de la Fundación Global Effect es el del archivo Catalogo Contable.xlsx: 137 cuentas. Al adoptar el catálogo actual se renumeraron cuentas del grupo 5 conservando su identidad; por ejemplo, Becas pasó de 5.2.3.2 a 5.2.4.2, y Otros Gastos es la 5.3.3. Los códigos de cuenta anteriores al catálogo actual ya no se usan; el catálogo vigente está en Contabilidad › Configuración.

Códigos de transacción: los procesos que generan asientos automáticos (nómina, donaciones, fondos, cierre, inventario, activos fijos, cajas y calculadoras) no escriben cuentas fijas. Indican tantos pesos de un código, por ejemplo AFP de empleados por pagar, y el sistema decide la cuenta y el lado (débito o crédito) según lo que configuró la contadora.
- El lado de cada código se configura en Contabilidad › Configuración, pestaña Código de transacciones.
- La cuenta de cada código se asigna en el catálogo: editar una cuenta de movimiento y su sección Códigos de transacción.
- Un código tiene como máximo una cuenta; varios códigos pueden ir a la misma cuenta.
- Si un código no tiene cuenta, si su cuenta está inactiva o es agrupadora, o si el asiento no cuadra, el proceso se detiene con un error claro.
- Todo proceso ofrece la opción «Asiento» para ver antes qué se va a generar.

Caja General: al cuadrarla, un faltante va a la cuenta 1.1.2.2 (código CAJ_GENERAL_FALTANTE, débito) y un sobrante a la 4.3.4 (código CAJ_GENERAL_SOBRANTE, crédito). Una diferencia de caja nunca desaparece: queda para investigarla.

Cajas chicas: tienen su propio arqueo por denominaciones y sus propios códigos. Un descuadre grande dispara una alerta.

Pendiente de confirmar por la Fundación: la cuenta del sobrante de arqueo de caja chica (CAJ_ARQUEO_SOBRANTE aún no tiene cuenta; la candidata es la 4.3.3 Sobrantes de Caja Chica) y el número correcto de la cuenta bancaria 1.1.1.2.1 del Banco Santa Cruz en pesos.`,
  },
  {
    titulo: "Costo por estudiante",
    fuente: "docs/tesis/5-quinta-entrega.md (RN-11, R-03); CLAUDE.md regla 13; db/migrations/0112_costo_por_estudiante.sql",
    version: VERSION,
    agentes: ["agente_contabilidad", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `El costo por estudiante es la inversión integral de la Fundación Global Effect en cada becado: universidad, materiales, transporte y trámites. Es información restringida.

Quién lo ve: solo quien tiene el permiso de costos de expedientes. De fábrica lo tienen owner y developer, Administración y Contabilidad. Nunca lo ven estudiantes, docentes, choferes ni los roles de Habitudes. Si alguien sin permiso pregunta por estas cifras, Elly no las da.

Dónde está:
- En el expediente de cada estudiante, pestaña Costos.
- En Reportes › Costo por estudiante, con una fila por carrera: universidad, carrera, becados con costo, total invertido, promedio por becado, promedio por cuatrimestre y promedio por graduado. Sirve para comparar carreras y presupuestar.

Exportación: el reporte se descarga en Excel, en dos vistas (por carrera y por estudiante). Cada descarga queda registrada en la bitácora contable con quién la hizo.

El costo de transporte solo se registra para los estudiantes que usan la guagua, es decir, los de las cinco comunidades con transporte.

El acceso directo para registrar costos solo aparece a quien puede registrar en contabilidad.

Por qué es restringido: son cifras de la Junta y de contabilidad; mostradas a un becado o a un docente podrían generar comparaciones entre estudiantes.`,
  },

  // ───────────────────────── Dirección ─────────────────────────
  {
    titulo: "Reportes y exportaciones",
    fuente: "docs/tesis/5-quinta-entrega.md (sección 3 y RN-21); docs/03-modulos-funcionales.md (módulo 23); CLAUDE.md regla 15",
    version: VERSION,
    agentes: ["agente_direccion", "agente_admin"],
    verificado: SISTEMA,
    texto: `Los reportes del Portal GlobalEffect están en Reportes. El menú interno de Reportes solo muestra las secciones para las que tienes permiso, y cada página vuelve a exigirlo.

Las tablas son lo principal: cada tabla tiene su botón Exportar y se descarga en PDF (con logo y fecha), Word, Excel o CSV. Se exporta lo que la pantalla ya muestra, hasta 5 000 filas. Los gráficos son de apoyo, van debajo de la tabla y son de barras horizontales. Los documentos exportados salen de las mismas consultas que la pantalla. Cada exportación queda registrada con quién la hizo y qué descargó.

Resumen (Reportes › Resumen): es el tablero ejecutivo de la Dirección. Muestra becados activos, índice promedio, estudiantes en riesgo, sin patrocinador, solicitudes esperando a Dirección y patrocinadores activos, con tablas de becados por universidad, por carrera y cumplimiento del mes. Lo ven owner y developer. Los saldos de banco (pesos y dólares) y el aporte mensual comprometido son solo del owner.

Otras secciones:
- Estudiantes: becados activos, en riesgo, en prueba académica, por universidad y por carrera.
- Ingresos y salidas: quién entró a la beca, fue suspendido, se graduó, salió o fue reactivado en un período (día, semana, mes o año).
- Clases y servicios: por estudiante, materias, clases de Global Effect 360 con asistencia, servicio mensual y reuniones.
- Académico, Global Effect 360 y Materias: notas por período, promedios por materia, inscritos y asistencia.
- Patrocinadores, Operaciones (proyectos y tareas), Transporte y Habitudes.
- Costo por estudiante: solo con su permiso; exporta en Excel.
- Uso de IA: consumo de Elly por día, rol, agente y usuario; solo owner y developer.
- Actividad: bitácora general, para Administración, owner y developer.

Los reportes contables (balanza, diario, mayor, bancos, cuentas por pagar y formatos DGII 606, 607, 608 y 609) están aparte, en Contabilidad › Reportes.

Todos los reportes de estudiantes cuentan solo a los becados activos.`,
  },

  // ───────────────────────── Chofer ─────────────────────────
  {
    titulo: "Guía del chofer: viajes, GPS e incidencias",
    fuente: "docs/03-modulos-funcionales.md (módulo 31); messages/es.json (transport); src/server/transporte/avisos.ts; src/server/transporte/acciones.ts; docs/referencia/mapas-y-google-workspace.md",
    version: VERSION,
    agentes: ["agente_colaborador", "agente_admin", "agente_direccion"],
    verificado: SISTEMA,
    texto: `Como chofer de la guagua de la Fundación Global Effect trabajas desde una pantalla con un solo botón grande: Iniciar viaje y, al llegar, Terminar viaje. El viaje que toca ya sale puesto según la hora.

Antes de salir: el botón se activa una hora antes de la salida. De noche se activa cuando todos marcaron «Terminé», y la pantalla dice quiénes faltan. No tienes que elegir nada. En «Más opciones» están lo demás: escoger otro viaje, los pasajeros, el odómetro (opcional) y reportar un problema. Ahí verás los pasajeros convocados de ese turno: los que tienen ese día en su horario semanal y los que se anotaron para hoy, con su parada de abordaje. Puedes buscar un pasajero, filtrar por parada y anotar a un pasajero en el momento.

Durante el viaje: toca Iniciar viaje. A partir de ahí tu teléfono transmite la posición GPS y los estudiantes ven la guagua en el mapa. Mantén la pantalla encendida y el portal abierto: con el teléfono bloqueado, el navegador puede dejar de enviar la ubicación y la guagua deja de verse en vivo. Las posiciones se guardan como máximo una cada 5 segundos. Al llegar, toca Terminar viaje y confirma. Si lo terminaste por error, elige ese viaje en «Más opciones» y vuelve a iniciarlo: sigue el mismo, sin avisar otra vez a los estudiantes.

Los pasajeros reciben avisos automáticos en la campana del portal cuando arrancas, cuando vas pasando por su zona y cuando estás llegando a su parada. No tienes que avisarles tú.

Incidencias: en «Más opciones», con «Reportar avería / problema» eliges el tipo (avería mecánica, tráfico pesado, desvío de ruta, accidente o emergencia), escribes los detalles y envías el reporte, que alerta a la Fundación.

Combustible y gastos del vehículo: no tienes que registrarlos ni hacer solicitudes en el portal. Entrega el recibo a Contabilidad, que es quien lo registra.

La ruta de la guagua solo cubre a los estudiantes de Rincón, Jima, Ranchito, Sabana Rey (Saba Rey en el sistema) y Rancho Viejo, y termina en UCATECI y en la oficina de la Fundación. Los horarios de cada turno los define Administración.`,
  },
];
