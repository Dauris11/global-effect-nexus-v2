# Informe del 28 de diciembre de 2026: seguridad, coherencia y diseño

Trabajo hecho sin supervisión durante la noche. Este archivo es público: no lleva claves, datos personales ni detalles de fallos abiertos.

## 1. Lo sensible en el repositorio

Se revisaron todos los archivos y se quitaron de `main` los datos que no debían estar. La lista archivo por archivo, con lo que sigue pendiente, se entregó aparte porque el repositorio es público. Se buscaron claves de servicios en todas las versiones de los archivos de texto y no apareció ninguna.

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

## 5. Incoherencias entre pantallas

- **Documento repetido.** La misma cédula escrita con otros guiones ya no abre un segundo expediente, ni al crear, ni al editar, ni desde Habitudes. No dice de quién es.
- **Dos personas editando la misma ficha.** La segunda recibe un aviso; antes borraba sin saberlo lo que guardó la primera.
- **Candidatos de cada profesor de Habitudes.** Los decide su cuenta, no el nombre escrito: dos profesores con el mismo nombre ya no ven lo del otro. Una ficha vieja sin profesor asignado la ve la dirección, y Administración se lo pone desde el expediente.
- **Patrocinio e historial.** Un expediente que tuvo patrocinio no se puede borrar, aunque esté cerrado.
- **Becas.** «Sin asignar» cuenta lo mismo en la cifra, en la lista y en Inicio: solo becados activos. Lo comprometido suma todos los patrocinios abiertos, también los que esperan la decisión del dueño.
- **Reunión mensual.** Su porcentaje sale de su propia lista (también convoca a la Academia) y no de la del servicio; quien tiene excusa no baja el porcentaje.
- **«En proceso», liceos y clases de 360** cuentan igual en cada pantalla. Una clase no suma a los de un período ya terminado.
- **Inicio** dejó de pedir universidad y cuenta a quien todavía no es becado.
- **Nombre y correo.** Lo que se corrige en Usuarios llega al expediente, y el nombre del expediente a su cuenta. Cambiar el correo en el expediente no cambia el de entrada: lo avisa. Una carta escrita desde cualquiera de los dos se reconoce.
- **Grupo.** El mismo límite en todas partes (el grupo en curso, en Configuración); uno que no existe se avisa, antes se perdía en silencio.
- **Formulario del expediente.** Fuera «asistió a la reunión», «amonestaciones» y «solicitudes pendientes», que ya llevan Reuniones, Sanciones y Solicitudes. Lo escrito antes se conserva y se puede corregir.

Pruebas: `probar-expediente-choques-bd.ts`, `probar-cifras-iguales-bd.ts`, y ampliadas `probar-cuentas-acciones-bd.ts` y `probar-registro-grupo-bd.ts`.

## 6. Reportes agrupados por tipo

El submenú tenía 18 entradas seguidas. Ahora tiene seis grupos y cada grupo reúne sus reportes en pestañas:

| Grupo | Reportes |
|---|---|
| Resumen | Resumen |
| Estudiantes | Becados · Costo por estudiante · Entradas y salidas de la beca · Clases y servicios · Transporte |
| Clases y notas | Notas por período · Global Effect 360 · Materias |
| Patrocinio y Habitudes | Patrocinadores · Habitudes |
| Equipo y trabajo | Proyectos y tareas · Solicitudes · Reuniones · Cuentas del equipo · Inventario |
| Uso del portal | Uso de IA · Registro de actividad |

- **Quién ve cada reporte no cambió.** El costo por estudiante sigue siendo solo del contable y los dueños; a los demás no les sale ni la pestaña. Un grupo aparece si la persona abre alguno de sus reportes.
- **Los enlaces de siempre siguen abriendo**: ninguna dirección cambió.
- «Ingresos y salidas» eran personas, no dinero: ahora se llama «Entradas y salidas de la beca».

**Del ejemplo pedido, todavía no existe como reporte:** el gasto por mes (de todos o de un estudiante), el gasto de transporte por estudiante, y la entrada y salida de dinero por estudiante. Lo que sí hay hoy: el costo acumulado por carrera, el costo de cada becado en el archivo «Exportar estudiantes», el detalle en la pestaña Costos de su expediente y el total del pasaje en Transporte.

Prueba: `probar-roles.ts` comprueba que cada reporte conserva su dirección, su permiso y su nombre en los dos idiomas.

## 7. Accesos que ya estaban aprobados

- **Dirección de Habitudes:** en la ficha de su becado, un resumen de cómo va en la universidad (índice, último período, materias aprobadas y por repetir).
- **Profesor de Habitudes:** solo si su estudiante necesita apoyo, sin cifras, y solo de los que trajo.
- **Docente:** el correo, el teléfono y la situación de quien está cursando su clase; al terminar, ya no los ve.
- **Contabilidad:** la situación del estudiante junto a su nombre al elegirlo en una factura, una orden de compra o una solicitud por pagar.

Prueba: `probar-accesos-aprobados-bd.ts`. Queda por decidir si hay siempre una academia por grupo: hoy el portal guarda las dos cosas por separado.

## 8. Portada

- **Accesos rápidos:** comida (con su horario) y transporte pasan de tres tarjetas a dos enlaces sobre una línea fina, siempre en la primera pantalla. «Entrar al portal» ya era el botón principal y no se repite debajo.
- **Fondos:** las secciones claras van en hojas de esquinas redondeadas que se posan sobre las oscuras.
- **Pie:** correo y ubicación a la izquierda; a la derecha tres listas: el portal, esta página y lo legal. Se quitó la frase que repetía el titular.
- **Movimiento:** el titular terminaba de entrar a los 2,5 segundos y ahora en cerca de uno; las entradas al bajar son más cortas, los enlaces responden al pasar el ratón y al teclado, y con «reducir movimiento» nada se anima.
- **Quitado por repetido:** la etiqueta «Qué puedes hacer» sobre su propia pregunta y el enlace «Accesos», que llevaba a la misma pantalla. En el teléfono, los iconos de comida y guagua de la barra salen al bajar.
- **La sección de descargas no se tocó.**
- La portada siempre se ve clara, también con el teléfono en oscuro: es una regla anterior de las páginas públicas y se mantuvo.

Revisada en teléfono y computadora, en español e inglés y desde 320 px de ancho.

## 9. Otros retoques de diseño

Los períodos, las materias, las ventanas y el catálogo de 360, el horario del profesor de Habitudes y el revisor de entregas mostraban una frase gris suelta cuando no había nada. Ahora usan el estado vacío del portal, con su icono.

## 10. Limpieza del historial del repositorio (preparada, sin hacer)

Limpiar las versiones anteriores reescribe la historia y no se puede deshacer en las copias de los demás. Los pasos serían:

1. Avisar a quienes tienen copia y que suban lo pendiente.
2. Hacer una copia completa del repositorio y guardarla fuera de GitHub.
3. Reescribir la historia sobre esa copia y comprobar que el proyecto compila igual.
4. Reemplazar `main` y las etiquetas. Los instaladores publicados se conservan.
5. Cada persona borra su copia y vuelve a descargar.
6. Pedir a GitHub que elimine las versiones viejas que guarda en su caché.

Las copias que alguien haya descargado antes no se pueden borrar: lo que estuvo público se trata como ya visto. En el historial no se encontró ninguna clave ni token de servicio.

## 11. Qué se probó y qué no

**Probado:** la verificación completa (estilo, compilación, textos, seguridad y pruebas) antes de cada publicación, y las pruebas contra la base, dentro de transacciones que se deshacen. La portada, en un navegador, antes y después de publicarla.

**Sin probar:** las pantallas con sesión iniciada, el GPS y la cámara en un teléfono real, iPhone y Safari, la verificación en dos pasos de un dueño, el envío real de correos y las lecturas con IA (no hay saldo).

**No se tocó:** ningún dato de la base, las cuentas de prueba ni sus claves, la historia ni la visibilidad del repositorio, y nada que cueste dinero. Las dos migraciones de la noche (`0250` y `0251`) solo añaden.

## 12. Qué toca decidir

- Si se hace la limpieza del historial.
- Los patrocinios que esperan en Patrocinadores › Por decidir.
- Si hay siempre una academia por grupo.
- Si se construyen los reportes de dinero por estudiante que faltan (sección 6).
- Si un docente debe seguir viendo los servicios mensuales.
- Si Administración también audita evidencias de Habitudes, y si cada evidencia nueva envía un aviso.
- Si el video de la portada tiene el permiso de las personas que salen.

Lo que hay que configurar en Vercel, Supabase y GitHub está en `por-entregar.md`.
