# Las copias de los datos

Quimera guarda los datos solo en el móvil: no hay servidor ni cuentas. La copia es un archivo JSON que se hace y se importa en la pantalla «Tus datos». Es la única vía que da Quimera para pasar los datos de un móvil a otro, también entre un iPhone y un Android, y su única protección si se pierde el móvil o se borra la app. La copia de seguridad del móvil, la de Google en Android y la de iCloud en el iPhone, puede guardar además los datos de la app por su cuenta, como se explica en «Límites conocidos», pero Quimera no cuenta con ella.

Este documento explica qué lleva una copia, cómo se hace, cuándo la recuerda Inicio, todo lo que puede pasar al importarla y la pantalla de rescate, que sale si la base no se puede abrir o preparar. Las reglas del formato, de la persona y de cómo se juntan los datos, con sus razones, están también en el comentario del principio de `src/datos/copia.ts`; las demás, en los comentarios de las funciones y de las pantallas que se listan en «Dónde está en el código». Si cambia la copia, el recordatorio, la importación o la pantalla de rescate, este documento cambia con ellos.

## Palabras que se usan aquí

- **Sello:** la hora del último cambio de un entreno, de un ejercicio propio o de un ajuste, en milisegundos desde 1970 (la columna `modificado`). Nunca baja: si el reloj del móvil va hacia atrás, el cambio lleva el sello anterior más uno. Nunca es menor que el sello mínimo (`SELLO_MINIMO`, el 14 de noviembre de 2023 a las 22:13:20 UTC), que es también el sello que lleva lo que entra de la copia de otra persona. Al juntar dos versiones de lo mismo, gana la del sello mayor.
- **Marca de borrado:** la columna `borrado`. Un entreno borrado no desaparece de la base: se queda marcado, para que el borrado viaje en las copias y el entreno no reaparezca al importar en otro móvil.
- **Persona:** el identificador que dice de quién son los datos de una instalación de Quimera. Se explica en «De quién es la copia».
- **Transacción:** un grupo de escrituras en la base que entra entero o no entra nada.
- **El -wal:** `quimera.db-wal`, el archivo donde el modo WAL (write-ahead log) de SQLite guarda los cambios de la base hasta pasarlos al archivo principal. Por eso, sin su -wal, el archivo principal puede no llevar parte de los datos, o ninguno: SQLite solo los pasa al principal cada 1000 páginas de cambios o al cerrar la base, que en el móvil casi no se cierra. SQLite usa además `quimera.db-shm`, un índice del -wal que rehace solo y que no hace falta guardar.
- **VACUUM INTO:** la orden de SQLite que escribe la base entera en un archivo nuevo, también con lo que todavía está en el -wal, sin cambiar la base.
- **El archivo de tus datos:** el que guarda la pantalla de rescate cuando la base no se puede abrir o preparar: la base entera en un solo archivo de SQLite, hecho con VACUUM INTO. No es una copia, como se explica en «La pantalla de rescate».

## Para qué sirve

| Caso | Qué se hace | Qué pasa |
|---|---|---|
| Guardar los datos fuera del móvil | «Hacer una copia» y guardarla fuera del móvil y solo para ti, en Drive o en el correo, por ejemplo | La copia solo protege si queda fuera del móvil. Con «Sí, la he guardado» cuenta como la última copia: Quimera no puede saber dónde se guardó |
| Recuperar los datos en un móvil nuevo, o después de reinstalar Quimera | «Importar una copia» y contestar «Sí, es mía» | Entra todo y, si el móvil no tenía ningún entreno sin borrar, la copia cuenta como su última copia, con la hora en que se hizo |
| Juntar dos móviles propios, como el móvil y la tableta | Importar en cada uno la copia del otro y contestar «Sí, es mía» la primera vez | De cada entreno queda su versión más reciente, y desde entonces no se pregunta en ningún sentido |
| Llevar los entrenos de un móvil a otro que solo los recibe, como del móvil a la tableta | Importar en la tableta cada copia nueva del móvil y contestar «Sí, es mía» la primera vez | Cada copia trae lo que cambió en el móvil, también lo borrado; lo que la tableta tenga más reciente se queda, y desde la segunda copia no pregunta |
| Importar otra vez una copia ya importada como propia, o una de este mismo móvil | «Importar una copia» | No pregunta y no cambia nada de lo que se ve |
| Volver atrás con una copia anterior, o recuperar con ella un entreno borrado después de hacerla | «Importar una copia» | No sirve: lo que se corrigió o se borró después en el móvil tiene un sello mayor y se queda como está |
| Juntar con los tuyos los entrenos de otra persona | Importar su copia y contestar «No, es de otra persona» | Sus entrenos se mezclan con los tuyos, y lo tuyo no cambia |

## Qué lleva una copia

- **El nombre:** `quimera-2026-11-25-1830.json`, con la fecha y la hora locales en que se hizo. Con la hora, dos copias del mismo día, como la del móvil y la de la tableta, no se llaman igual, salvo que se hagan en el mismo minuto.
- **La cabecera:** `formato` («quimera»), `version` (la del formato, hoy 2), `app` (la versión de Quimera que la hizo), `base` (la versión del esquema de la base), `catalogo` (la versión del catálogo de ejercicios), `exportado` y `persona`. `exportado` es la hora del reloj del móvil al hacerla, en milisegundos. No es un sello y no decide qué versión gana al importar: vale cualquier hora desde 1970, para que una copia hecha con el reloj atrasado se pueda leer igual, y solo se usa para la línea de la copia y para la última copia.
- **Los entrenos**, también los borrados, con su sello y su marca. Cada uno lleva dentro sus bloques, en orden, y las series de cada bloque, con los nombres y las unidades enteras de la base: gramos, metros y milisegundos. Cada bloque y cada serie llevan dos descansos: `descanso_ms`, el que vale, que es el de verdad si se midió o se corrigió y, si no, el escrito; y `descanso_escrito_ms`, el que tenía escrito el ejercicio. El de una serie es el de detrás de ella, y el de un bloque, el de antes del bloque siguiente. Hoy la app no mide ningún descanso, así que los dos son iguales, salvo en la última serie de cada bloque: su `descanso_ms` va vacío, porque detrás de ella se descansa lo del bloque, y su `descanso_escrito_ms` lleva el que hubiera escrito entre series. En los entrenos guardados antes de la versión 2 de la base, o llegados con una copia de la versión 1, ese escrito también va vacío, porque no se guardaba. De un entreno borrado no viajan sus notas ni sus bloques, porque para juntar móviles bastan su identificador, su sello y su marca; su disciplina, su fecha, su hora, su duración y su esfuerzo sí viajan, porque el formato los pide. Dejar fuera las notas y los bloques no cambió el formato: una copia con los borrados enteros, como `copia-v1.json` o `copia-v2.json`, también se importa.
- **Los ejercicios propios**, los que crea la persona, también los borrados, enteros y con su nombre, porque los entrenos que los usan los siguen nombrando. Los ejercicios del catálogo no viajan: las series los nombran por su clave, que es la misma en todos los móviles.
- **Los ajustes que viajan**, con su clave, su valor y su sello. Un ajuste que viaja no se borra nunca: para volver a su valor por defecto se guarda null, porque nada se borra porque falte en la copia y el valor viejo volvería con la siguiente importación. Los ajustes «local.*» son de cada móvil y no viajan nunca, como la última copia, las personas recordadas o el entreno a medias del editor. La persona va en la cabecera, no entre los ajustes.

Hoy no hay ninguna pantalla para crear ejercicios propios ni ajustes que viajen, así que una copia hecha con la app lleva, en la práctica, la cabecera y los entrenos.

## Hacer una copia

1. Inicio lleva el botón «Tus datos» junto al nombre de la app, o debajo del lema si no cabe. Abre la pantalla encima de las pestañas.
2. Sin ningún entreno sin borrar, la tarjeta «Hacer una copia» dice «Todavía no tienes entrenos que copiar.», sin botón y sin nada de la última copia; entonces «Importar una copia» pasa a ser el botón principal.
3. «Hacer una copia» prepara el archivo en la caché de la app, en la carpeta `copias`, y abre la hoja de compartir del sistema para guardarlo donde se quiera. Hasta que se cierra la hoja, el botón dice «Preparando la copia» y está desactivado. Al preparar un archivo, borra los de otros días; los de hoy se quedan, porque la app con la que se compartió uno puede estar leyéndolo todavía.
4. Al cerrarse la hoja, la tarjeta pregunta «¿Has guardado la copia?», con «Quimera no puede saber si la guardaste o cerraste la hoja sin guardarla.», porque ni Android ni el iPhone dicen si se guardó. Solo «Sí, la he guardado» apunta la copia como la última; «No» deja todo como estaba. Mientras se apunta, «Sí, la he guardado» y «No» están desactivados. Con la pregunta a la vista se puede salir de la pantalla, pero entonces la copia no se apunta, igual que con «No». Mientras pregunta, la tarjeta quita su explicación y no dice «Todavía no has hecho ninguna copia en este móvil.», que parecería decir que la copia ha fallado; si ya había una última copia apuntada, la sigue enseñando.
5. La tarjeta dice cuándo se hizo la última copia que se sabe guardada fuera del móvil, por días del calendario y no por horas: «Última copia: hoy.», «Última copia: ayer.», «Última copia: hace 12 días.» o «Todavía no has hecho ninguna copia en este móvil.».

Si algo falla, la tarjeta lo dice y deja probar otra vez:

- «No se pudo hacer la copia. Prueba otra vez. (detalle)», por ejemplo si no se puede abrir la hoja de compartir.
- «No se pudo hacer la copia: algo guardado no cabe en ella. (detalle)». Antes de compartirla, la copia pasa por las mismas comprobaciones que el archivo de una copia al importarlo, todas menos la comparación con el móvil que la reciba: si algo de la base no cabe en el formato, falla al hacerla, con el móvil delante, y no al restaurarla, cuando quizá el móvil ya no está. Entonces no deja nada escrito, ni siquiera la persona, y no abre la hoja de compartir. El detalle dice dónde está el problema, como «entrenos[3].notas no es válido».
- «No se pudo apuntar que la has guardado. Prueba otra vez. (detalle)», y deja contestar otra vez.

### La última copia

Se guarda en el ajuste local `local.ultima_copia`, en milisegundos, y no viaja: cada móvil sabe de sus copias. La usa también el recordatorio de Inicio, que se explica en «El recordatorio». Sus reglas:

- La apunta «Sí, la he guardado», con la hora en que se hizo la copia. También la apunta importar una copia propia en un móvil sin ningún entreno sin borrar, como se explica en «De quién es la copia». Si ese móvil tenía entrenos borrados que la copia trae vivos, con un sello anterior, en el móvil siguen borrados y la copia cuenta igual como la última, aunque esos entrenos volverían si la copia se restaurara en otro móvil.
- No retrocede: una copia más antigua que la apuntada no la cambia. La excepción es una apuntada que va por delante del reloj: la siguiente la sustituye, aunque sea anterior.
- Una copia hecha a una hora posterior a la de este móvil, porque el reloj del móvil que la hizo iba adelantado, cuenta con la hora de este móvil.
- Si la hora de la copia o la de este móvil es anterior al sello mínimo, que solo da un reloj atrasado, no se apunta nada. Si el reloj está atrasado pero la hora es posterior al sello mínimo, se apunta esa hora atrasada.
- Una apuntada que va más de un día por delante del reloj, porque se apuntó con el reloj adelantado, no cuenta, y la pantalla dice que no hay ninguna copia. Una que va como mucho un día por delante sigue contando y se dice como de hoy.

### El recordatorio

Inicio recuerda hacer una copia cuando el móvil tiene algún entreno sin borrar y lleva más de 30 días sin copia, contados por días del calendario, como «Última copia: hace 12 días.» en «Tus datos». Lo que cuenta es la última copia, con las reglas de arriba. Si nunca se ha hecho una, cuenta la fecha del entreno sin borrar más antiguo: así, como mucho, un mes de entrenos va sin copia. Un entreno con la fecha por delante de hoy no lo adelanta.

- **Dónde:** una línea debajo del nombre y del botón «Tus datos», encima de «Esta semana», sobre el fondo suave, con el icono de «Tus datos» delante y una flecha detrás. Al tocarla se abre «Tus datos». Para el lector de pantalla es un botón que lee el texto.
- **Qué dice:** con una copia, «Tu última copia es de hace 34 días. Haz otra en Tus datos para no perder tus entrenos.»; sin ninguna, «Todavía no tienes ninguna copia de tus entrenos. Haz una en Tus datos para no perderlos.».
- **No se cierra.** Se va cuando deja de cumplirse lo que lo saca: al contestar «Sí, la he guardado» después de hacer una copia, si se borran todos los entrenos o, sin ninguna copia, si ya no queda ningún entreno sin borrar de hace más de 30 días, porque se han borrado o se les ha cambiado la fecha. Importar una copia no lo quita por contar como la última: eso solo pasa con una copia propia importada en un móvil sin entrenos sin borrar, y en ese móvil el recordatorio no sale. Al revés, puede sacarlo: en un móvil recién estrenado, sin datos, esa copia cuenta como la última, con la hora en que se hizo, así que, si trae entrenos sin borrar y tiene más de 30 días, el recordatorio sale nada más volver a Inicio. Tanto ahí como al contestar «Sí, la he guardado», la copia se apunta con las reglas de «La última copia»: por ejemplo, si la hora de la copia o la del móvil es anterior al sello mínimo, que solo da un reloj atrasado, no se apunta nada, y el recordatorio sigue como si esa copia no existiera.
- **Cuándo se mira:** Inicio lo lee cada vez que se enseña, como al volver de «Tus datos», y lo calcula con el día de hoy, que cambia solo a medianoche. Si no se puede leer, no sale, y la carga de la semana se ve igual.

## Importar una copia, paso a paso

1. «Importar una copia» abre el selector de archivos del sistema, sin filtrar por tipo, porque Drive puede dar una copia como `application/octet-stream`. Si se cierra sin elegir nada, la tarjeta vuelve a su principio, con «Importar una copia», sin el error ni el resultado de la importación anterior que tuviera a la vista. Si el selector falla, expo-file-system lo da como cerrado sin elegir; si un día el selector lanzara un error, la tarjeta diría «No se pudo leer el archivo. Prueba otra vez. (detalle)».
2. Con «Leyendo la copia» a la vista, Quimera lee el archivo entero y lo comprueba antes de tocar nada:
   - un archivo de más de 50 MB no se lee, porque no es una copia: diez años de entrenos diarios, con 20 series cada uno, no llegan a la mitad;
   - el texto se saca de los bytes como UTF-8, igual en Android y en el iPhone, y vale también con la marca de orden de bytes delante, como lo guardan algunos editores de texto; lo que no es UTF-8 no falla al leerlo, pero una foto, por ejemplo, deja de ser JSON;
   - una base de SQLite o su -wal, como los archivos que guarda la pantalla de rescate, se reconocen por su cabecera y no se leen como copia;
   - tiene que ser JSON con `"formato": "quimera"`; una versión del formato más nueva pide actualizar Quimera, y una anterior se pasa a la de ahora antes de seguir;
   - cada campo pasa las comprobaciones de la base y algunas más, sin campos desconocidos ni identificadores repetidos; los casos están en «Archivos que no se importan»;
   - después, todavía con «Leyendo la copia», se compara con el móvil: cada disciplina de los entrenos tiene que existir en el móvil, y cada ejercicio de las series, en el móvil o entre los ejercicios propios de la copia.
3. Arriba sale la línea de la copia, para reconocerla: «Copia hecha el viernes 20 de noviembre, con 52 entrenos.», con «hoy» o «ayer» cuando toca. Cuenta solo los entrenos sin borrar. Si la copia es de otro año, la fecha lleva el año: «Copia hecha el viernes 7 de noviembre de 2025, con 52 entrenos.». Si no trae ningún entreno sin borrar, dice «sin entrenos», como en «Copia hecha hoy, sin entrenos.». Va sin la fecha, como en «Copia con 52 entrenos.» o «Copia sin entrenos.», si la hora de la copia es anterior al sello mínimo o de 2100 en adelante, que solo dan un reloj atrasado o una copia editada a mano.
4. Si hace falta, pregunta «¿Esta copia es tuya?», como se explica en «De quién es la copia».
5. Enseña lo que va a cambiar, sin haber escrito nada todavía, como se explica en «Lo que enseña antes de importar».
6. Solo «Importar» escribe, en una sola transacción. Mientras importa, el botón dice «Importando» y todo está desactivado, también «Cancelar». Si algo falla a medias, no entra nada, ni siquiera la persona que el móvil iba a estrenar, y la tarjeta dice «No se pudo importar la copia. No ha cambiado nada: prueba otra vez. (detalle)», con lo que va a cambiar todavía a la vista; «Importar» vuelve a responder pasado medio segundo.
7. Al acabar, la tarjeta vuelve a su principio y dice encima lo que ha cambiado, solo con lo que no es cero: «Copia importada. Han entrado 12 entrenos, se han actualizado 3 y se ha borrado 1.», o «Copia importada. No ha cambiado nada de lo que ves.». Después de los entrenos van los ejercicios propios y los ajustes, y los ajustes que no estaban cuentan como actualizados, como en «Copia importada. Han entrado 2 entrenos, ha entrado 1 ejercicio, se han borrado 3 y se han actualizado 2 ajustes.». A la vez se pone al día la tarjeta «Hacer una copia»: si la copia ha contado como la última, dice cuándo se hizo, como «Última copia: hoy.».

«Cancelar», en la pregunta o en lo que va a cambiar, devuelve la tarjeta a su principio, con «Importar una copia», sin tocar nada: tampoco recuerda la persona de la copia, aunque se hubiera contestado «sí».

## De quién es la copia

Cada instalación de Quimera tiene su persona, un identificador que nace la primera vez que hace falta, al hacer o al importar una copia, y que no cambia nunca: un móvil nunca toma la persona de una copia. Por eso la persona identifica, en realidad, una instalación: el móvil, la tableta y cada reinstalación de una misma persona tienen una distinta. Así, un móvil nuevo o reinstalado que restaura una copia estrena una persona nueva, y los demás móviles propios preguntan una vez por sus copias. La excepción es un móvil que recupera la base desde su copia de seguridad, la de Google en Android o la de iCloud en el iPhone, como se cuenta en «Límites conocidos»: con la base vuelve también la persona de antes.

Además, cada móvil recuerda, en el ajuste local `local.personas`, las otras personas a las que contestó «sí». Ese ajuste no viaja y no se olvida.

**Cuándo pregunta.** Pregunta «¿Esta copia es tuya?» si la persona de la copia no es la del móvil ni una que el móvil ya aceptó como suya. También pregunta en un móvil recién estrenado, sin datos: si no lo hiciera, recordaría como suya la persona de la copia de un amigo, tomaría sus ajustes, y las copias siguientes del amigo entrarían sin preguntar. No pregunta con una copia del propio móvil ni con la de un móvil al que ya se contestó «sí». Debajo de la pregunta, la tarjeta explica: «Viene de otro móvil, o de antes de reinstalar Quimera. Si la hizo otra persona en su móvil, contesta que no.». Las dos respuestas pesan lo mismo, y cada una dice debajo lo que pasa: bajo «Sí, es mía», «Se junta con lo que tienes: de cada entreno queda su última versión. Con las próximas copias de ese móvil, Quimera ya no lo preguntará.»; bajo «No, es de otra persona», «Sus entrenos se mezclan con los tuyos: salen en tu historial, cuentan en tu semana y van en tus copias, y solo se quitan borrándolos uno a uno. Lo tuyo no cambia.». Al final va «Cancelar».

**Si la copia es tuya**, porque se contesta «Sí, es mía» o porque no hace falta preguntar:

- los datos se juntan con las reglas de «Cómo se juntan los datos»: de cada entreno queda su versión más reciente;
- el móvil toma los ajustes más recientes de la copia;
- con «sí», recuerda la persona de la copia, y sus copias siguientes ya no preguntan, aunque vayan siempre en el mismo sentido, como de un móvil a una tableta que solo las recibe;
- si el móvil no tenía ningún entreno sin borrar, como uno recién estrenado, la copia cuenta como su última copia, con la hora de la copia y con las reglas de «La última copia»: no hace retroceder una última copia más reciente, y no se apunta nada si la hora de la copia o la de este móvil es anterior al sello mínimo.

**Si es de otra persona**, con «No, es de otra persona»:

- solo entran los entrenos y los ejercicios propios que el móvil no tiene, también los borrados, que entran con su marca y sin aparecer; lo que ya tiene, también lo borrado, no cambia ni se borra, aunque la copia lo traiga corregido o borrado;
- no toma ningún ajuste ni recuerda la persona, así que la siguiente copia de esa persona vuelve a preguntar;
- lo que entra lleva el sello mínimo, así que pierde frente a cualquier versión de los móviles propios, también al juntarlos después: lo que otra persona haga con tus entrenos no gana nunca a los tuyos;
- sus entrenos salen en el historial, cuentan en la semana y viajan en tus copias, y solo se quitan borrándolos uno a uno;
- la copia no cuenta como tu última copia.

En los dos casos, un móvil que aún no tenía persona estrena la suya. Si había que preguntar y no se contestó, no se importa nada: `importarCopiaEn` lanza un error sin escribir. La pantalla siempre pregunta antes.

## Cómo se juntan los datos

Con una copia propia:

- **Entreno a entreno**, gana la versión con el sello mayor, entera, con sus bloques y sus series: un entreno nunca queda mezcla de dos móviles. Si el móvil tiene una versión igual o más reciente, se queda la suya.
- **Nada se borra porque falte en la copia:** lo que tengas y no esté en la copia se queda.
- **Un borrado más reciente** en la copia, sobre un entreno que el móvil tiene, se aplica como un borrado hecho en el móvil: cambian su marca y su sello, y lo que el móvil guarda de él se queda, sin vaciarlo. Si ya estaba borrado, solo cambia su sello. Un borrado que llega con una copia no se puede deshacer desde la app: «Deshacer» solo sale unos segundos en el Historial, después de borrar un entreno en su detalle.
- **Un entreno borrado que el móvil no tenía** entra borrado, sin aparecer.
- **Un entreno borrado en el móvil vuelve a aparecer** si la copia trae una versión sin borrar más reciente que el borrado: porque en el otro móvil se restauró después, o porque allí se corrigió después de borrarlo aquí. Vuelve con la versión de la copia, y el resumen lo cuenta en «Entran».
- **Los ejercicios propios** siguen la regla del sello mayor, enteros también cuando llegan borrados: entran, también borrados, cambian enteros si son más recientes y vuelven si se restauran. Como los borrados viajan con su nombre, un borrado más reciente no cambia solo la marca y el sello, como en los entrenos: sustituye entero al ejercicio del móvil, con el nombre, el grupo y lo que mide en la copia.
- **Los ajustes** que viajan entran si son más recientes. La copia nunca trae ajustes locales, así que no cambia los del móvil; solo los escribe la propia importación: `local.personas`, al contestar «sí», y `local.ultima_copia`, al importar una copia propia en un móvil sin ningún entreno sin borrar.
- **Importar dos veces la misma copia** no cambia nada la segunda vez, ni vuelve a preguntar.

Importar no comprueba que cada serie lleve solo lo que mide su ejercicio, como hace el editor al guardar: la copia viene de otra Quimera que ya lo comprobó, y si un ejercicio propio cambió entre medias, es mejor recuperar los entrenos que no poder importar ninguno.

## Lo que enseña antes de importar

Antes de «Importar», la tarjeta dice, bajo «Esto es lo que va a cambiar», qué cambia, con una fila por cada cosa que no es cero. Van primero los entrenos, después los ejercicios propios y al final los ajustes, y en cada uno, primero lo que se borra, para que no pase sin verse:

- «Se borra 1 entreno que se borró después en el otro móvil.»
- «Entran 12 entrenos en tu historial.»
- «Se actualizan 3 entrenos que se cambiaron después en el otro móvil.»
- Lo mismo con los ejercicios propios: «Se borra 1 ejercicio que se borró después en el otro móvil.», «Entran 2 ejercicios creados en el otro móvil.» y «Se actualiza 1 ejercicio que se cambió después en el otro móvil.».
- Y con los ajustes, que nunca se borran y, si no estaban, cuentan como actualizados: «Se actualiza 1 ajuste que se cambió después en el otro móvil.».

Cada fila cuenta por los sellos, no por lo que se ve. «Entran» cuenta lo que no estaba y lo que aquí estaba borrado y llega sin borrar con un sello más reciente. «Se actualizan» cuenta lo que se ve aquí y llega sin borrar con un sello más reciente, aunque se vea igual, como un entreno que en el otro móvil se borró y se recuperó con «Deshacer». «Se borra» cuenta lo que se ve aquí y llega borrado con un sello más reciente. No cuenta lo que el móvil tiene igual o más reciente, ni lo que llega borrado y aquí no estaba o ya estaba borrado, aunque entre borrado o le cambie el sello.

Con la copia de otra persona, cuenta solo los entrenos y los ejercicios propios sin borrar que el móvil no tiene, y ningún ajuste, y encima de las filas avisa: «Es de otra persona: sus entrenos se mezclarán con los tuyos.».

Si no cambia nada a la vista, en lugar del título y las filas dice:

- «Esta copia no cambia nada de lo que ves: ya tienes todo lo que trae, y lo que has borrado sigue borrado.»;
- con la copia de otra persona, «Esta copia no trae ningún entreno que no tengas.», sin el aviso;
- si se contestó «sí», además, «Si la importas, Quimera recordará ese móvil como tuyo y no volverá a preguntar por sus copias.».

## Archivos que no se importan

Cada caso sale en rojo en la tarjeta, sin tocar nada, con el botón «Importar otra copia» para elegir otro archivo:

| Qué pasa | Qué dice la tarjeta |
|---|---|
| No es JSON, es JSON de otra cosa o pasa de 50 MB; también lo que no es texto, como una foto elegida por error, que al sacar su texto como UTF-8 deja de ser JSON, salvo una base de SQLite o su -wal, que tienen su propia fila | «Este archivo no es una copia de Quimera, o está dañado. Prueba con otro.» |
| Es una copia, pero algo no vale | «La copia está dañada y no se puede importar. Prueba con otra. (detalle)», con dónde está el primer problema |
| Es de una versión del formato más nueva, o usa una disciplina o un ejercicio que este móvil no conoce y viene de una base o de un catálogo más nuevos | «La copia es de una Quimera más nueva que esta. Actualiza Quimera para importarla.» |
| Es una base de SQLite o su -wal, como el archivo de tus datos y los archivos de la base tal cual que guarda la pantalla de rescate: se reconocen por su cabecera, «SQLite format 3» o los bytes 37 7f 06 | «Este archivo es el de la pantalla de rescate, no una copia: Quimera no lo puede importar.» |
| No se puede leer el archivo, por ejemplo por falta de permiso, o falla otra cosa al leerlo o al compararlo con el móvil, como la lectura de la base del móvil | «No se pudo leer el archivo. Prueba otra vez. (detalle)», con el error en el detalle |

Una copia está dañada si tiene, por ejemplo:

- un campo fuera de sus límites, como una fecha que no existe («entrenos[0].fecha no es válido»), unas notas vacías o de más de 4000 caracteres, un nombre de ejercicio vacío o de más de 80 caracteres, una serie sin repeticiones, tiempo, distancia ni calorías, un ejercicio que no mide nada, o un sello anterior al sello mínimo o con decimales;
- un campo de la cabecera que no vale o que falta, que se nombra como los demás, como «persona no es válido» o «entrenos no es válido»;
- un campo que el formato no conoce, en cualquier sitio: si está en la cabecera, el detalle dice «su cabecera no es válida», y si está dentro de un entreno, un bloque, una serie, un ejercicio o un ajuste, dice qué objeto lo lleva, como «entrenos[0] no es válido». Un descanso escrito en una copia de la versión 1, que no lo conocía, se nombra entero, como «entrenos[0].bloques[0].descanso_escrito_ms no es válido»;
- un identificador repetido, un ajuste que sale dos veces o dos series en el mismo sitio de un bloque;
- un ajuste que no viaja, como uno «local.*» o la persona;
- algo que la base guardaría pero el móvil no leería igual: textos con caracteres nulos o con medio carácter de UTF-16, números que no caben en un ajuste, ajustes con más de 32 niveles de listas u objetos, o sellos mayores que 9.007.199.254.740.991, el mayor entero que JavaScript guarda exacto;
- una disciplina que no existe en este móvil, o un ejercicio que no existe ni en este móvil ni entre los ejercicios propios de la copia, cuando ni la base ni el catálogo de la copia son más nuevos que los del móvil («la disciplina remo no existe», «el ejercicio remo-nuevo no existe»). Como salvaguarda, también un ejercicio propio de la copia que en este móvil es del catálogo, aunque hoy no puede darse: la base obliga a que los ejercicios propios lleven un UUID y los del catálogo no.

Hay un caso que las comprobaciones no ven y que solo sale al tocar «Importar»: un bloque o una serie de la copia con el identificador de uno que el móvil ya tiene en otro entreno, que solo da una copia editada a mano. La copia pasa la pregunta y lo que va a cambiar, y al importar la tarjeta dice «No se pudo importar la copia. No ha cambiado nada: prueba otra vez. (detalle)», con el error de SQLite en el detalle; probar otra vez falla igual.

## «Tus datos», en detalle

- **Si no puede leer el móvil.** Si al abrirse no puede leer lo que hay en el móvil, la pantalla dice «No se pudo leer lo que hay en este móvil. (detalle)», sin las tarjetas.
- **Cuándo no se puede salir.** Mientras se prepara la copia y sigue abierta la hoja de compartir, o mientras se importa, no se puede salir de la pantalla: la hoja se abriría encima de Inicio, sin preguntar después si se guardó la copia, y lo importado no se vería. Quien lo intenta con el lector de pantalla oye lo que está haciendo: «Preparando la copia» o «Importando». Mientras lee la copia, con la pregunta «¿Esta copia es tuya?» o con lo que va a cambiar a la vista, sí se puede salir, porque todavía no se ha escrito nada. También con la pregunta «¿Has guardado la copia?»: entonces la copia no se apunta como la última, igual que con «No».
- **Una cosa cada vez.** Mientras una tarjeta prepara la copia, con la hoja de compartir abierta, elige o lee un archivo, o importa, la otra no puede empezar nada: «Hacer una copia», «Importar una copia», «Importar otra copia» e «Importar» están desactivados. «Sí, la he guardado» y «No» siguen activos, y mientras se apunta que la copia se guardó, la tarjeta de importar no se desactiva.
- **Sin dobles toques.** «Importar», «Hacer una copia» e «Importar una copia» no responden durante medio segundo cada vez que aparecen o vuelven a estar disponibles, también después de un fallo al hacer la copia o al importar, porque pueden salir donde estaba el botón que se acaba de pulsar. Un doble toque en «Sí, es mía» importaría sin dejar ver lo que cambia; uno en «Sí, la he guardado» o en «No» abriría otra vez la hoja de compartir; uno en «Cancelar» o en «Importar», otra vez el selector de archivos, y uno en «Hacer una copia» o en «Importar» que acaba de fallar volvería a probar enseguida. El medio segundo se cuenta con `performance.now()`, que no retrocede aunque cambie la hora del móvil. Al cerrar el selector sin elegir no hay espera, porque no hay ningún dedo encima.
- **«Leyendo la copia», antes de leer.** Leer y comprobar una copia grande ocupa el hilo de JavaScript, y mientras tanto la pantalla no responde. Por eso, antes de leerla, espera a que se pinte «Leyendo la copia»: así se ve qué está haciendo, en vez de quedarse quieta con lo de antes.
- **La lista sigue a la tarjeta.** Al leer una copia, al contestar la pregunta, si el archivo no vale y al acabar de importar, la lista sube hasta la tarjeta «Importar una copia».
- **Con el lector de pantalla** (TalkBack en Android; en el iPhone, VoiceOver, todavía sin probar), cada estado nuevo de una tarjeta se anuncia. Al volver una tarjeta a su principio, con «No», con «Cancelar» o al cerrar el selector sin elegir, el foco pasa a su botón, «Hacer una copia» o «Importar una copia». El botón «No» se lee «No la he guardado».
- **En Inicio sin entrenos**, debajo del bocadillo, una pista: «¿Tienes una copia de tus entrenos? Recupérala en Tus datos.».

## La pantalla de rescate

Si al abrir la app la base no se puede abrir o preparar, Quimera enseña la pantalla de rescate en vez de la app. Sin ella, una compilación de producción se cerraría sin ningún mensaje cada vez que se abre, y en desarrollo saldría la pantalla roja de error. Los demás fallos de la app siguen como siempre. La pantalla no escribe nada en la base, y la base no se borra nunca. En desarrollo, como en Expo Go, React Native abriría además su ventana de errores (LogBox) a pantalla completa, encima de la pantalla de rescate: con este fallo no la abre (`LogBox.ignoreLogs` en `BaseConRescate`), para que la pantalla se vea como en la app de verdad. El fallo sale en la terminal del servidor de desarrollo, con el error de la base en su mensaje, porque la terminal solo escribe el mensaje.

**Cómo sale.** El `SQLiteProvider` de la raíz va dentro de `BaseConRescate`, con un `onError` que lanza un error propio, `FalloDeLaBase`, con el de la base dentro, y con un límite de errores (error boundary) de React justo alrededor, que recoge ese error y vuelve a lanzar cualquier otro. Sale con cualquier fallo al abrir la base o al prepararla, como una migración que falla.

**Los cuatro casos**, que se miran en este orden. El caso se calcula una sola vez por fallo, al recibirlo, con el sitio libre de ese momento: el propio archivo de tus datos gasta sitio, y el título y los botones no cambian a mitad del rescate.

| Caso | Cómo se reconoce | Título | Botones |
|---|---|---|---|
| La base es de una Quimera más nueva | El error `BaseMasNueva`, por su clase, también dentro de otro error | «Tus datos son de una Quimera más nueva» | «Guardar el archivo de tus datos» |
| El archivo de la base, dañado | «Error code 11» o «Error code 26», «database disk image is malformed», «malformed database schema», «file is not a database» o «unsupported file format» | «El archivo de tus datos está dañado» | «Guardar el archivo de tus datos» |
| El móvil sin sitio | «database or disk is full» o «Error code 13», o menos sitio libre que lo que miden la base y su -wal | «El móvil no tiene sitio para abrir tus datos» | «Volver a intentarlo», el principal, y después «Guardar el archivo de tus datos» |
| Cualquier otro fallo | Lo demás | «Quimera no puede abrir tus datos» | «Guardar el archivo de tus datos», el principal, y después «Volver a intentarlo» |

Debajo del título, un párrafo de frases cortas dice que los entrenos siguen en el móvil, cuál es el remedio (esperar a una versión nueva, actualizar Quimera o liberar espacio y volver a intentarlo) y que no hay que borrar Quimera ni sus datos, porque se podrían perder. Con el archivo dañado, dice que Quimera no lo borra ni lo cambia, y el párrafo del archivo, que con él quizá se puedan recuperar los entrenos.

**El archivo de tus datos.** «Guardar el archivo de tus datos» hace con `VACUUM INTO` un solo archivo de SQLite con todo lo que hay en la base, también lo que todavía está en el -wal, y abre la hoja de compartir del sistema para guardarlo fuera del móvil; mientras, el botón dice «Preparando el archivo». La base no cambia: el archivo se hace por una conexión nueva, que solo lee y se cierra al acabar. El archivo se hace en la caché de la app, en la carpeta `rescate`, con un nombre como `rescate-quimera-2026-11-29-2151.db`, con la fecha y la hora locales, que no empieza por «quimera-», como las copias. Se comparte como `application/octet-stream`, para que el iPhone no le añada «.json» al nombre. Lleva todo lo que hay en las tablas de la base, sin cifrar, también los entrenos borrados y los ajustes locales; no lleva las páginas libres, donde SQLite deja restos de lo que se cambió o se quitó. Por eso, salvo con el móvil sin sitio o sin datos que guardar, un párrafo aconseja guardarlo donde solo lo vea quien lo guarda, como su Drive o su correo, porque lleva todos los entrenos.

**No es una copia.** «Importar una copia» no lo importa: lo reconoce por su cabecera y dice «Este archivo es el de la pantalla de rescate, no una copia: Quimera no lo puede importar.». Tampoco cuenta como la última copia, ni en «Tus datos» ni para el recordatorio de Inicio, que se explica en «El recordatorio». Sirve para no perder nada mientras llega el arreglo: en el ordenador, SQLite lo abre como cualquier base.

**Si el archivo no se puede hacer**, por ejemplo con la base dañada o sin sitio, Quimera comparte los archivos de la base tal cual, desde su carpeta y sin copiarlos, porque así no hace falta sitio:

- Con el -wal, son dos: «Quimera no ha podido juntar tus datos en un archivo: van en dos. Guárdalos en el mismo sitio y sin cambiarles el nombre.», con «Guardar el primer archivo». Al cerrarse su hoja, «Falta el segundo archivo: sin él pueden faltar muchos de tus entrenos, incluso todos. Guárdalo donde el primero.», con «Guardar el segundo archivo»: el -wal puede llevar todos los entrenos, porque SQLite solo los pasa al principal de vez en cuando. Al cerrarse la hoja del segundo, vuelve al principio, porque la hoja no dice si se guardaron.
- Sin -wal, o con el -wal a cero, es uno: «Quimera no ha podido preparar el archivo de tus datos, pero puede guardarlos tal cual: van en un solo archivo.», con «Guardar tus datos tal cual».
- Si no hay ningún archivo tal cual que compartir, la pantalla dice «No hay sitio para preparar el archivo. Libera espacio y prueba otra vez.» si falta sitio, que se mira con el archivo a medias ya borrado, y si no, «Quimera no ha podido preparar el archivo de tus datos, y en este móvil no puede guardarlos de otra forma. Prueba otra vez más tarde.». Dice lo segundo también si falla la hoja de un archivo tal cual. En los dos casos, «Guardar el archivo de tus datos» sigue ahí, para probar otra vez.

Si el archivo de tus datos se hace, pero no se abre la hoja de compartir, la pantalla dice «Quimera no ha podido abrir la hoja para guardar el archivo. Prueba otra vez.». No ofrece los archivos tal cual, que irían por la misma hoja, ni mira el sitio libre, que el propio archivo ha gastado.

En Expo Go de Android, expo-sqlite abre la base en una carpeta de Expo Go, fuera de las del proyecto, y expo-file-system no deja leerla (comprobado con el SDK 58): allí no hay archivos tal cual que compartir. En la app compilada, la base está en su propia carpeta, y sí se pueden compartir (comprobado en Android con el SDK 58, con uno y con dos archivos).

**Sin datos que guardar.** Si la base no tiene nada, que es lo que deja un primer arranque que falla antes de guardar ninguna migración, en lugar del botón y del párrafo que aconseja guardar el archivo sale «En este móvil no hay datos de Quimera que guardar.», y el párrafo se queda solo con el remedio: «Si el fallo es de Quimera, una versión nueva lo arreglará.» o, con el móvil sin sitio, «Libera espacio y, después, toca «Volver a intentarlo».». Lo mira SQLite, con `PRAGMA page_count`: con una página, la de la cabecera, o con ninguna, no hay datos. Si SQLite no lo pudo mirar, se dan por buenos los datos, y si después el botón descubre que no hay ninguno, la pantalla cambia igual. Con una base más nueva o dañada, la pantalla no cambia, porque esas bases siempre tienen datos; si alguna no los tuviera, lo diría el botón al tocarlo, y el párrafo seguiría igual.

**Volver a intentarlo.** Monta un `SQLiteProvider` nuevo, porque el de antes se queda con su error, y la pantalla sigue encima, con «Volviendo a intentarlo», hasta que la base se abre o vuelve a fallar. Si abre, sale la app. Si vuelve a fallar, la pantalla empieza de cero con el caso del fallo nuevo, y debajo del título dice «Quimera sigue sin poder abrir tus datos.». Mientras SQLite mira si hay datos que guardar, sigue la pantalla del fallo anterior, con «Volviendo a intentarlo»; al abrir la app, la pantalla tampoco sale hasta saberlo, para que su párrafo no cambie después de salir, y mientras tanto sigue la pantalla de carga. La conexión del intento que falló se queda como la deja expo-sqlite.

**Una cosa cada vez.** Mientras se prepara el archivo o está abierta una hoja de compartir, «Volver a intentarlo» está desactivado, y mientras se vuelve a intentar, los botones de guardar también. Como en «Tus datos», los botones no responden durante medio segundo después de cada cambio, porque pueden aparecer donde estaba el que se acaba de pulsar; la primera vez que sale la pantalla responden enseguida.

**Con el lector de pantalla**, el foco pasa al título al aparecer la pantalla, y cada cambio se anuncia, como «Preparando el archivo». Si vuelve a fallar después de «Volver a intentarlo», se anuncia «Quimera sigue sin poder abrir tus datos.» con el título del fallo nuevo, y el foco no va al título, porque el anuncio y el foco a la vez se pisarían. Si abre, como el botón que tenía el foco se va con la pantalla, se anuncia «Quimera ya ha abierto tus datos.». El botón de guardar es siempre el mismo y no pierde el foco cuando cambia lo que dice. La pantalla va fuera de la pila, sin cabecera, y sus márgenes respetan las barras del móvil: al desplazarla, nada pasa por debajo de la barra de estado.

**Al final, el detalle del error.** Bajo «Detalle del error» va el error tal cual, con los que lleva dentro, cada uno en su línea, también el de SQLite. Si guardar ha fallado, va después, tras una línea en blanco, el error de hacer el archivo de tus datos o el de abrir su hoja y, si después falla también la hoja de un archivo tal cual, debajo, tras otra línea en blanco, el de esa hoja. El texto se puede seleccionar para copiarlo. Debajo, «Para que se arregle, manda una captura de esta pantalla a quien te pasó Quimera.».

**La limpieza.** Los archivos de los datos que queden en la caché se borran cada vez que la base se abre bien, en un efecto de un componente que solo se pinta con la base abierta, y no en la preparación de la base: un fallo de la caché ahí sacaría la pantalla de rescate con la base sana. Al hacer uno nuevo se borran los de otros días; los del mismo día se quedan, porque la app con la que se compartió uno puede estar leyéndolo todavía.

## Límites conocidos

- La persona identifica una instalación, no a una persona: comparar entrenos con amigos necesitará otro dato, con otra versión del formato.
- Un «sí» por error no se olvida sin borrar los datos de la app: las copias siguientes de esa persona entran sin preguntar, con sus ajustes más recientes. El error se queda en el móvil donde se contestó, pero lo que ese móvil tomó de ellas viaja en sus copias como cualquier cambio suyo.
- Con «no», las correcciones y los borrados que la otra persona haga después en sus propios entrenos ya importados no llegan. Si dos móviles propios importan con «no» copias distintas de esa persona, sus entrenos se quedan distintos en cada uno, y sus sellos ya no dicen cuándo cambiaron.
- Si un ejercicio propio cambia lo que mide, los entrenos con él que lleguen en una copia pueden traer medidas que el ejercicio de este móvil no mide, y el editor no deja corregirlos tal cual. Con «no», pasa siempre que la otra persona haya cambiado el ejercicio, porque este móvil se queda con el suyo; con «sí», cuando el ejercicio se cambió en los dos móviles y el de este es más reciente. Lo tendrá que resolver la pantalla de crear ejercicios.
- Los sellos salen del reloj de cada móvil. Si dos móviles cambian el mismo entreno sin haberse importado entre medias, se queda entero el cambio con la hora mayor, y el otro se pierde: con el reloj de un móvil adelantado, un cambio suyo gana a otro hecho después en el otro móvil, y el resumen lo cuenta con «Se actualiza 1 entreno que se cambió después en el otro móvil.» aunque se cambiara antes.
- Un sello en el máximo, 9.007.199.254.740.991, solo llega con una copia editada a mano y ya no distingue versiones: esa fila gana en todos los móviles que importen como suyas esa copia o las siguientes, y desde entonces sus cambios, también borrarla, ya no viajan entre ellos.
- El nombre de un ejercicio propio borrado viaja para siempre en las copias, porque los entrenos que lo usan lo siguen nombrando, también en otros móviles. La pantalla de crear ejercicios tendrá que decirlo, o pedir otra versión del formato.
- Una copia de la versión 1 del formato lleva un solo descanso en cada sitio, que entonces era siempre el escrito: entra como el que vale y como el escrito. Le falta el escrito de detrás de la última vuelta de cada bloque, que no se guardaba, así que un ejercicio de una sola serie llega sin su descanso entre series. Por eso, si una copia de la versión 1 se importa como tuya, trae sin borrar un entreno que el móvil ya tiene y le gana, el entreno pierde los descansos de verdad que llevara, medidos o corregidos, y ese escrito. Pasa con la copia de otro móvil tuyo sin actualizar en el que el mismo entreno se cambió después. También puede pasar con una copia más antigua, si el entreno lleva el sello mínimo, que es con el que entra al contestar «no».
- El «peso por mancuerna» todavía no está en la base ni en el formato. Hoy no se pierde nada, porque solo lo llevan ejercicios del catálogo, que viajan por su clave y lo toman del catálogo de cada Quimera. Llegará con la pantalla de crear ejercicios, con una migración y una versión nueva del formato, y las copias de antes se seguirán pudiendo importar.
- Lo que no es UTF-8 no se rechaza por serlo: cada byte que no vale se cambia por el carácter de sustitución (U+FFFD). Por eso, una copia que un editor de texto volvió a guardar en otra codificación, como Latin-1, sigue siendo JSON y se importa con ese carácter en lugar de las letras con tilde, la eñe y los demás caracteres que no son ASCII de sus notas y de los nombres de sus ejercicios propios.
- La copia es JSON sin cifrar: quien tenga el archivo lee todos los entrenos, con sus notas, también los de otras personas que se importaron. De los entrenos borrados viajan para siempre su disciplina, su fecha, su hora, su duración y su esfuerzo, porque el formato los pide; solo se quedan fuera sus notas y sus bloques. Por eso la pantalla aconseja guardarla fuera del móvil y solo para ti.
- Android guarda por su cuenta los datos de la app en la copia de seguridad de Google (`android.allowBackup`, que Expo deja activado) y puede devolverlos con la base entera al reinstalar Quimera o al estrenar otro Android con esa copia de seguridad. Entonces vuelven también la persona del móvil y sus ajustes locales, como las personas recordadas y la última copia: ese móvil no estrena persona, los móviles que ya lo conocían no vuelven a preguntar por sus copias y un «sí» por error tampoco se olvida al reinstalar. En el iPhone pasa lo mismo al estrenar otro con la copia de seguridad de iCloud o con la del ordenador, porque la base está en la carpeta Documents de la app, que entra en ellas (sin probar). Falta decidir si la de Android se apaga.

## Lo que falta

- **Probarlo en un iPhone:** en un móvil, las copias solo se han probado en Android, también con TalkBack. Falta probar en un iPhone la hoja de compartir, el selector de archivos, la lectura del archivo, la pantalla de rescate, también con los archivos tal cual, el recordatorio y VoiceOver.
- **«Tus datos» y el recordatorio de Inicio con la letra más grande del iPhone:** con los tamaños de letra de accesibilidad, en los iPhone de 375 puntos de ancho, algunas palabras de «Tus datos» se parten por dentro, como «Preparando» de «Preparando la copia» desde el 214 %, y más palabras desde el 264 %. En el recordatorio, cuyos dos iconos crecen con la letra sin tope, se parten palabras como «perderlos.» al 357 % en todos los iPhone y, al 314 %, en los más estrechos, como los de 375 a 420 puntos de ancho; en el de 375 se parten más, como «Todavía» y «ninguna» al 314 % y «perder» al 357 %. Falta una pasada de diseño antes de publicar en el iPhone; en Android, al 200 %, no se parte nada desde Android 14.

## Dónde está en el código

| Qué | Dónde |
|---|---|
| El formato, crear la copia y su nombre, leerla, compararla con el móvil, importarla, la persona, la última copia y lo que lee el recordatorio | `src/datos/copia.ts` |
| Los sellos: el mínimo, el máximo y cómo crecen | `src/datos/sellos.ts` |
| Los ajustes que viajan y los «local.*» | `src/datos/ajustes.ts` |
| Las claves del catálogo y su versión | `src/datos/catalogo.ts` |
| El nombre de la base y su preparación al abrirla, con el error de la base de una Quimera más nueva | `src/datos/movil.ts` y `src/datos/preparar.ts` |
| Lo que la pantalla de rescate necesita de la base: el caso de cada fallo, el archivo de tus datos y los archivos tal cual | `src/datos/rescate.ts` |
| El límite de errores alrededor del `SQLiteProvider`, volver a intentarlo, la limpieza al abrir la base y el aviso para quitar la pantalla de carga | `src/rescate/BaseConRescate.tsx` |
| La pantalla de rescate | `src/rescate/PantallaDeRescate.tsx` |
| Preparar, compartir y elegir los archivos | `src/copias/archivos.ts` |
| Los textos que dependen de los datos, y cuándo sale el recordatorio y qué dice | `src/copias/textos.ts` |
| La pantalla «Tus datos» | `src/app/tus-datos.tsx` |
| El botón, la pista y el recordatorio de Inicio | `src/app/(pestanas)/index.tsx` y, la línea del recordatorio, `src/inicio/RecordatorioDeCopia.tsx` |
| Las pruebas | `src/datos/__tests__/copia.test.ts`, `src/datos/__tests__/sellos.test.ts`, `src/datos/__tests__/rescate.test.ts`, `src/copias/__tests__/`, `src/__tests__/tus-datos.test.tsx` y, para el botón, la pista y el recordatorio de Inicio, `src/__tests__/inicio.test.tsx`; para la pantalla de rescate, `src/__tests__/pantalla-de-rescate.test.tsx`, con el `SQLiteProvider` de verdad; para la base de una Quimera más nueva, `src/datos/__tests__/migraciones.test.ts`; para el nombre de la base, `src/datos/__tests__/movil.test.ts` y `src/__tests__/raiz.test.tsx`; y para que nadie borre la base ni use su nombre fuera de `NOMBRE_DE_LA_BASE`, que el `SQLiteProvider`, que abre la base de la app, solo esté en `BaseConRescate` y que la pantalla de rescate no comparta con `compartir()`, `src/__tests__/reglas-del-codigo.test.ts` |
| Las copias fijadas de las versiones 1 y 2, que no cambian nunca | `src/datos/__tests__/copia-v1*.json` y `src/datos/__tests__/copia-v2*.json` |

## Al cambiar el formato

- Cualquier campo nuevo o distinto sube la versión del formato, y una Quimera no importa copias de una versión más nueva que la suya.
- Una Quimera nueva tiene que seguir leyendo las copias de todas las versiones de antes que ya estén guardadas: las copias fijadas no cambian nunca, y sus pruebas solo añaden lo que pongan las migraciones nuevas.
- Cada versión lleva su función, que pasa a ella una copia de la anterior antes de comprobarla, como `pasarALaVersion2`: así, las comprobaciones y el resumen solo conocen la de ahora. Y lleva sus copias fijadas: una hecha a mano, con cada medida en sus límites, y otra escrita por las funciones de la app.
- Una copia de una versión anterior nunca borra lo que no conoce: si una columna nueva viaja, importar una copia vieja conserva el valor que tiene el móvil. Para eso, la importación tendrá que saber de qué versión venía, porque, al pasarla a la de ahora, lo que la copia no decía parece vacío. La excepción es el descanso escrito de la versión 2, porque la 1 ya lo decía, como se explica en «Límites conocidos».
- Las pruebas avisan si la base gana una columna o una tabla, y obligan a decidir si entra en la copia, con otra versión del formato.
- El esquema de la copia repite los límites de la base. Si una migración cambia lo que acepta una columna que viaja, como el largo de las notas, cambia también el formato, con otra versión. Si la base aceptara más que el esquema, la copia fallaría al hacerla en cuanto algo guardado no cupiera; si aceptara menos, las copias ya guardadas dejarían de importarse. Las copias fijadas, que llevan cada medida en su mínimo y en su máximo y unas notas de 4000 caracteres, avisan del segundo caso.
- Una clave del catálogo ya publicada y una disciplina no se cambian ni se quitan nunca, porque las copias guardadas las siguen nombrando. Para retirar un ejercicio del catálogo, se marca como retirado.
- Un ejercicio nuevo del catálogo llega con una `CATALOGO_VERSION` mayor, y una disciplina nueva, con una migración: así, una Quimera más vieja que reciba una copia que los usa dice que es de una Quimera más nueva, y no que está dañada.

## Cómo probarlo en un móvil

En Jest, la hoja de compartir y el selector de archivos van simulados, y el lector de pantalla no se oye. Por eso, en el móvil se mira sobre todo que la hoja guarda el archivo donde se elige, que el selector lo encuentra allí, también en Drive, y, con el lector de pantalla, que cada anuncio se oye entero y que el foco vuelve a «Hacer una copia» después de «No», y a «Importar una copia» después de «Cancelar» y al cerrar el selector sin elegir.

Lo que entra al importar solo se puede borrar, y sus marcas de borrado viajan para siempre en las copias. Por eso, en la base de verdad, que es la de la app compilada, solo se prueba lo que no cambia nada: hacer la copia, guardarla e importarla otra vez.

Lo demás se prueba en Expo Go, que es otra app con su propia base, y también allí en una base aparte. Durante la prueba, y sin hacer commit, `NOMBRE_DE_LA_BASE`, en `src/datos/movil.ts`, pasa de `quimera.db` a `quimera-pruebas.db`; la abren el `SQLiteProvider` de la raíz y `src/datos/rescate.ts`, para la pantalla de rescate. Mientras dura el cambio, `src/datos/__tests__/movil.test.ts` falla, así que `npm test`, que se lanza antes de cada commit, avisa si el cambio se ha quedado puesto. En `quimera-pruebas.db` se restaura la copia de verdad, como en un móvil nuevo, y se importan copias inventadas: una de otra persona, una de otro móvil propio, la misma después de corregir, borrar y añadir entrenos, una de cada versión anterior del formato y archivos que no valen. Al acabar, `NOMBRE_DE_LA_BASE` vuelve a `quimera.db`.

La pantalla de rescate se prueba también en `quimera-pruebas.db` y, para «En este móvil no hay datos de Quimera que guardar.», en otra base vacía, con cambios temporales sin commit que fuerzan cada fallo al preparar la base, al hacer el archivo de tus datos y al abrir su hoja de compartir: el error de cada caso, la base de una Quimera más nueva, sin escribir nada en ella, un fallo que solo pasa la primera vez, para «Volver a intentarlo», el archivo que falla, con sitio y sin él, y el archivo hecho cuya hoja de compartir no se abre. Sin archivos tal cual, como en Expo Go de Android, el fallo del archivo dice que no puede guardarlos de otra forma o, sin sitio, que no hay sitio para prepararlo, y el de la hoja, que no ha podido abrirla. El archivo de tus datos se guarda en Drive y, en el ordenador, se abre con SQLite para ver que trae todos los entrenos, también el último, que puede estar todavía en el -wal. Al acabar, en «Tus datos», «Importar una copia» con ese archivo tiene que decir «Este archivo es el de la pantalla de rescate, no una copia: Quimera no lo puede importar.». Se mira con TalkBack, también al abrir la app después de «Volver a intentarlo», con la letra al 200 %, desplazando la pantalla, y en claro y en oscuro.

En Android, los archivos tal cual solo se pueden probar en la app compilada, y antes de que tenga ningún entreno de verdad. Un APK no se recarga, así que el fallo no puede ir fijo en el código: un control temporal en «Tus datos», sin commit, deja escrito en la caché de la app qué caso toca la próxima vez, y la app lo lee y lo borra al preparar la base. Entonces fallan a propósito dos cosas: la preparación de la base, para que salga la pantalla de rescate, y el archivo de tus datos, para que salgan los archivos tal cual. Primero va el caso de dos archivos: la app guarda un entreno inventado justo antes de fallar, porque el -wal podría estar a cero. Después, el de uno: la app pasa antes al principal lo que lleva el -wal. Lo de cada caso se guarda en su propia carpeta, porque el principal se llama igual en los dos. En el ordenador se abre siempre una copia, porque SQLite, si se abre el principal con su -wal al lado, al cerrarlo mete dentro lo que lleva el -wal y lo borra. El principal de los dos archivos, solo, no trae el entreno inventado, y puede no llevar ni las tablas; con su -wal sí lo trae, y el que sale solo, también. «Importar una copia» con el -wal tiene que decir «Este archivo es el de la pantalla de rescate, no una copia: Quimera no lo puede importar.». Al acabar, los datos de la app se borran en los ajustes de Android, para que el entreno inventado no deje su marca de borrado en las copias.

El recordatorio se prueba en otra base aparte, porque necesita un móvil sin copia y con entrenos de hace más de 30 días: un entreno con esa fecha lo saca, y al hacer la copia y contestar «Sí, la he guardado», se va al volver a Inicio. El texto con la última copia se ve sin esperar un mes, con `DIAS_SIN_COPIA`, en `src/copias/textos.ts`, más corto durante la prueba y sin hacer commit; mientras tanto falla `src/copias/__tests__/textos.test.ts`, que avisa si el cambio se ha quedado puesto, como `movil.test.ts` con el nombre de la base. Se mira con TalkBack, que lo lee entero como un botón y lo abre con dos toques, y con la letra al 200 %, en claro y en oscuro, con el texto partido en líneas entre el icono y la flecha.

Las copias inventadas no están en el repositorio. Se hacen con las funciones de la app sobre una base de prueba de node:sqlite, como `copiaDeOtroMovil` en `src/__tests__/tus-datos.test.tsx`, con ejercicios del catálogo y notas inventadas, sin datos de nadie. Las de una versión anterior del formato ya no las sabe hacer la app: sirve una que hiciera la Quimera de entonces o una de las fijadas, como `copia-v1-de-la-app.json`. Los archivos que no valen salen de las inventadas: una copia con un campo estropeado, como una fecha que no existe, otra con una versión del formato más nueva y un archivo que no es JSON.
