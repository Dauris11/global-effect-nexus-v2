# Revisión de filtros de búsqueda, estados de estudiantes y flujo de datos

Creado: 2026-12-20 10:20:19
Última actualización: 2026-12-20 10:20:19



## Filtros de búsqueda en la interfaz

Se discutió el funcionamiento y la optimización de los filtros de búsqueda que manejan los registros de estudiantes. Se observó que el filtro por nombre se está comportando de forma poco precisa: en lugar de buscar coincidencias exactas al inicio del nombre, al parecer busca las letras "A" y "S" en cualquier posición, por lo que aparecen registros que no corresponden (nombres que no empiezan con "AS"). Un ejemplo citado es el filtro por "Ashley", que devuelve resultados de Fernando, Luis Miguel Perata y otros nombres que no guardan relación. Se concluye que el filtro es más preciso cuando se usa otra vista, donde el único nombre con tres letras que empieza así es el correcto; se contabilizaron aproximadamente 12 resultados en un caso.

Se coincide en mejorar la precisión del filtro para que funcione por coincidencia al inicio del nombre y no por aparición de letras dispersas.

Sobre los campos que pueden usarse para filtrar, se mencionó que se puede filtrar por nombre, por estado, por universidad y por código. Se recomendó agregar el filtro por estado, que actualmente no está visible en el filtro principal. Se propuso que el filtro por estado sea un desplegable y que el ordenamiento esté disponible en la tabla mediante una flecha doble para ordenar de mayor a menor, similar al comportamiento de las ventanas.

Se discutió la redundancia de información en pantalla: hay demasiada información repetida entre el filtro y los datos mostrados, aunque un participante aclara que la redundancia fue consciente y deliberada para facilitar el uso a las personas que administrarán el sistema; otro participante interviene señalando que las personas serán capacitadas con ayudas visuales, por lo que no es un problema. Se aclara que Marilyn podría ser una de las administradoras.

Se observó que los filtros deberían ser más específicos y que la base de datos no tiene la cantidad suficiente de registros (se menciona "seis" y uno más como resultado filtrado).

## Estados de los estudiantes en la fundación

Se explicó la secuencia de estados por los que pasa un estudiante dentro de la fundación:

- **Recrutamiento (reclutamiento):** inicia cuando el profesor de hábitudes (Aristides) llena la ficha del expediente durante la entrevista con el estudiante en los liceos. El expediente llega casi completo porque la mayor parte de la información la obtiene el profesor de hábitudes.
- **Postulado:** es el filtro que aplica la fundación (el "Peto Global" / efecto global) para decidir si el estudiante entra a la Academia de Liderazgo. Es el segundo filtro del proceso.
- **Estudiante activo / graduado / suspendido:** estados posteriores; **suspendido** y **en prueba académica** se llenan automáticamente.
- Se señaló **en rojo / en prueba académica** como un filtro que se llena automáticamente en caso de que un estudiante caiga en prueba académica.

Se aclaró la diferencia entre reclutamiento y postulación: reclutar es lo que hace Aristides en los liceos; postular es el filtro que aplica la fundación para decidir si el estudiante va a la Academia de Liderazgo. Un estudiante que no pasa la primera etapa (entrevista) no pasa a postulado; si no califica se descarta.

## Módulo de entrevista y configuración de estados

Se propuso agregar un nuevo estado de **"Entrevistado"**, porque no todos los entrevistados resultan reclutados; incluso los descalificados deben tener un informe de la entrevista. La primera fase es la entrevista; el estado de reclutado se asigna después si el estudiante aprueba la entrevista.

Se especificó que la aprobación de la entrevista depende de varias condiciones: la **condición de vida** y el **índice académico**. Aunque el estudiante tenga buen índice académico, si la condición de vida no es buena, no califica. Por eso debe indicarse el motivo de la no calificación (índice académico o condición de vida). Se propuso agregar un **pop-up de descalificación** que solicite el motivo para que el administrador lo seleccione, y la posibilidad de agregar **notas** con la razón del rechazo. Se enfatizó que esto es muy importante porque es la primera fase y se debe entregar un informe con el motivo al estudiante.

## Cambio automático de estados y flujo de datos entre módulos

Se pidió verificar cómo viajan los datos de un módulo a otro. Cuando el profesor completa el formulario de entrevista, los datos caen en el expediente. El cambio de estado debe ser automático según el módulo en que se encuentre el registro: al dar "Aprobado" en el módulo de entrevista, el estado debe cambiar automáticamente a **Reclutado** y pasar a administración. De igual forma, en la etapa de reclutados, al seleccionarlos automáticamente deben pasar a **Postulación**, porque no se deben estar cambiando datos manualmente. Se insistió en verificar que la información llegue completa y correcta (nombre, apellido, código y otros datos no deben mezclarse con los de otro estudiante), ya que a la gente no le interesa la data y se pueden cometer errores.

Se aclaró que el módulo de entrevista debe aparecer solo al profesor reclutador, no a todos.

## Kanban de reclutamiento y organización de estados

Se explicó que existe una vista de **Kanban** para cambiar los estados de los estudiantes reclutados. Arístides recluta a un estudiante, su expediente llega aquí y se aplican los filtros de aprobación; cuando aprueba, pasa de reclutado a postulado y de ahí a la Academia de Liderazgo. El Kanban funciona como cuando se organiza un proyecto: dando clic se mueve al estudiante a la Academia.

Se advirtió que actualmente la Academia de Liderazgo (efecto global) tiene **más de cien estudiantes**, por lo que hacer ese cambio manualmente sería muy largo. Se sugiere tener una opción de lista similar a la de expedientes o algún mecanismo automático. Se reconoce una debilidad en el diseño actual en cuanto a esa transición.

## Vista del administrador y vistas personalizadas

Se mencionó que el administrador debería poder ver todas las vistas y hacer cualquier función, aunque actualmente el acceso está dividido en "ver como" para poder ver la interfaz de los otros usuarios. Se explicó que se quitaron funciones del rol administrador porque había demasiada información, y se prefiere dividir la vista para visualizar como otros usuarios. Cada vista tiene cosas personalizadas; por ejemplo, la vista de liceos muestra el registro de visitas que los profesores deben hacer cada vez que van a un liceo.

También se mencionó que la configuración es **modular**: el administrador, el developer y los dueños pueden habilitar o deshabilitar módulos según lo que el usuario esté haciendo. Por ejemplo, si a un profesor de hábitudes se le asigna una clase en el portal de efecto global, se le habilitan automáticamente los módulos de clase, materia y docente.

## Integración de inteligencia artificial en el formulario del expediente

Se explicó que el formulario de reclutamiento es guiado y que, mediante IA, se puede ir llenando la información del estudiante a partir de la conversación entre Arístides y el estudiante. La IA escucha la conversación y llena los campos automáticamente al finalizar; no son comandos de voz, sino que a partir de la transcripción genera una historia de vida. El ejemplo dado fue el campo de "información básica del liceo" y otros campos del expediente.

Se aclaró que los campos del formulario salen de una lista de requisitos que Mayra proporcionó al equipo, y que toda la información del expediente proviene de esa lista. También se indicó que el expediente es el centro de todo el sistema: todo se vincula al expediente, y en él se asigna la universidad, una cuenta dentro del portal de efecto global y las clases de 360 grados, aunque esto ocurre después de la aprobación, cuando los estudiantes están finalizando la academia y se arrastra el récord de notas para calcular el promedio mediante inteligencia artificial.

## Problemas y consideraciones de la IA

Se planteó un problema: las preguntas de las entrevistas varían según el profesor; por ejemplo, Fausto habla demasiado y puede hacer una entrevista de dos horas. La IA tiene que tener reglas de conocimiento para que, al encontrar palabras similares en la conversación, las asocie con la pregunta correspondiente y coloque la información en el campo correcto; de lo contrario, el robot "se va a cansar" y no sabrá dónde poner cada dato.

Se señaló como riesgo que profesores que hablan mucho consuman demasiados tokens y memoria, y que los dispositivos no tengan capacidad suficiente. Se mencionó que se están usando APIs de ChatGPT y de Gemini para probar, además de una API de Anthropic que se estaba por adquirir; el consumo de tokens no se considera excesivamente elevado porque se tienen métricas. Se mencionó también un API gratuito de Gemini que se consiguió.

Se propuso una solución: ofrecer a los profesores una **guía de preguntas** y que, mientras el asistente de IA (Eli) va escuchando, marque en verde las palabras clave y preguntas captadas. Se vio como una solución viable.

Se indicó que Eli (el asistente) tiene una base de conocimiento para cada rol y usuario, que le indica qué hacer con las solicitudes. Tiene también un modo de acción para usuarios administrativos: se le puede pedir que cree una tarea, que suba calificaciones de estudiantes, etc.

## Automatización de correos y servicios mensuales

Se explicó que los correos funcionan así: el estudiante envía un correo, este pasa al correo de efecto global y de ahí al patrocinador del estudiante. Actualmente hay una muchacha encargada de recibir los correos de los estudiantes, traducirlos y pasárselos a los patrocinadores; ella funciona como filtro para evitar que los estudiantes pidan cosas directamente a los patrocinadores. La automatización se puede hacer de forma automática o guiada. Se aclara que la automatización no elimina su puesto: solo le facilita el trabajo; ella puede seguir revisando y aprobando manualmente si se mantiene la opción de aprobación manual y de revisión.

En el modo automático, Eli recibe, traduce y responde; tiene una base de conocimiento que avisa a la administración si un estudiante está insinuando o pidiendo algo indebido, indica qué estudiante es, lo quita del correo y reajusta el correo.

También se mencionó que hay tres tareas obligatorias mensuales que se quieren automatizar: limpiar la oficina, ir a la reunión mensual y enviar un correo mensual. Ya está conectada la automación de notificaciones al correo de estudiantes y personal interno.

## Módulo de contabilidad, hábitudes y operaciones

Se indicó que el módulo de contabilidad completo ya se desarrolló con la contable de la fundación y está adaptado. El módulo de hábitudes ya cuenta con el espacio para que compartan diapositivas y otros materiales. En operaciones, los módulos que se usarán principalmente son comida y transporte; el transporte necesita optimizarse mucho.

## Pruebas y validación del sistema

Se explicó que el expediente es el centro del sistema y que el desarrollo llevó aproximadamente un mes por la cantidad de lógica detrás. Se trabajó con datos de prueba tomados del propio expediente, el récord de notas y el pensum de la universidad. Se fusionó el pensum con el expediente para que las calificaciones aparezcan al lado de cada materia.

Se distingue entre **pruebas unitarias** (de componentes, como el expediente) y **pruebas de sistema o integrales**, que deben cubrir desde el inicio hasta el final para ver cómo viaja el dato y cómo funcionan las APIs.

Para validar el sistema con datos reales, se acordó conseguir con Arístides **dos registros de entrevistas**: una aprobada y una no aprobada, para hacer la prueba positiva y negativa. Se propuso hablar con Mairena para que consiga la hoja de preguntas que Arístides usa, y luego hacer que Arístides venga a simular la entrevista.

## Action Items and Follow-up Plans

- **Mejorar el filtro de búsqueda por nombre** para que funcione por coincidencia al inicio y no por aparición de letras dispersas; responsabilidad del desarrollador, pendiente.
- **Agregar filtro por estado** en la interfaz, como desplegable, y colocar el ordenamiento en la tabla con flecha de mayor a menor; responsabilidad del desarrollador, pendiente.
- **Agregar el estado "Entrevistado"** al flujo de estados; responsabilidad del desarrollador, pendiente.
- **Agregar pop-up de descalificación con motivo** (índice académico o condición de vida) y campo de notas en el módulo de entrevista; responsabilidad del desarrollador, pendiente.
- **Verificar el cambio automático de estados** al aprobar la entrevista (pasar a Reclutado) y al seleccionar reclutados (pasar a Postulación); responsabilidad del desarrollador, pendiente.
- **Verificar la integración y el flujo de datos entre módulos**, asegurando que lleguen completos y correctos; responsabilidad del desarrollador, pendiente.
- **Conseguir dos registros de entrevistas reales de Arístides** (una aprobada y una no aprobada) para realizar pruebas positivas y negativas; responsabilidad de Mairena/Arístides, pendiente.
- **Solicitar a Mairena la hoja de preguntas** que use Arístides; pendiente.
- **Probar el sistema en ambiente de prueba** con datos reales, incluyendo la funcionalidad de IA para llenar campos y la captura de palabras clave; pendiente.
- **Optimizar el módulo de transporte**; pendiente.