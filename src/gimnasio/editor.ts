import type { Medida } from '@/datos/catalogo';
import type { Ejercicio } from '@/datos/ejercicios';
import { descansoMedido, huellaDelEntreno, type Bloque, type Entreno, type EntrenoGuardado, type Serie } from '@/datos/entrenos';
import { esFecha, fechaLocal, horaLocal } from '@/datos/fechas';
import { gramosATexto, metrosATexto, textoAGramos, textoAMetros } from '@/datos/unidades';

// El entreno de gimnasio mientras se apunta. Los números van como texto
// mientras se escriben, tal cual los teclea la persona, y solo se convierten
// al guardar: así un «62,» a medio escribir no se pierde ni se redondea.
//
// Todo lo de aquí son funciones sin efectos: reciben el entreno y devuelven
// otro. La pantalla las usa y guarda el resultado como borrador. Las reglas de
// «Entrenar», que lo lleva serie a serie, están en directo.ts.

export type SerieEnEdicion = {
  id: string;
  repeticiones: string;
  peso: string;
  segundos: string;
  /** Cuándo se marcó como hecha, en milisegundos, o null. Con las marcas se mide la duración. */
  hecha: number | null;
  /**
   * Si se ha saltado al entrenar, o si es el hueco que queda al enlazar un
   * ejercicio con otro que tiene más series: ni falta por hacer ni se guarda.
   * Escribirle números la recupera. Una marcada nunca está saltada.
   */
  saltada: boolean;
};

/** Una vuelta: una serie de cada ejercicio del bloque, en su orden, y lo que se descansó detrás. */
export type VueltaEnEdicion = {
  /** series[c] es la del ejercicio c. En un ejercicio suelto hay una sola. */
  series: SerieEnEdicion[];
  /**
   * Los segundos que se descansó de verdad detrás de la vuelta, o '' si vale lo
   * previsto, que es lo escrito en los descansos del bloque (descansoPrevisto).
   */
  descansoDeVerdad: string;
};

/**
 * Uno o más ejercicios con sus vueltas. Con uno, cada vuelta es una serie. Con
 * dos o más es una superserie: cada vuelta lleva una serie de cada ejercicio,
 * en el orden de ejercicioIds, hechas seguidas y sin descanso entre ellas.
 */
export type BloqueDeEjercicios = {
  tipo: 'ejercicios';
  id: string;
  ejercicioIds: string[];
  vueltas: VueltaEnEdicion[];
  /** Los segundos de descanso entre series, o entre vueltas en una superserie, o '' si no se apuntan. */
  descansoEntreSeries: string;
  /** Los segundos de descanso hasta el bloque siguiente, o ''. */
  descansoDespues: string;
  /**
   * Si no se sabe cuántas vueltas se harán, y al acabar cada una elige la
   * persona. Se decide al marcar la primera y ya no cambia: queda abierto el que
   * entonces tenía solo esa, que es como lo deja «Añadir ejercicio». Null
   * mientras no se haya marcado ninguna entrenando.
   */
  abierto: boolean | null;
};

/**
 * Un bloque de carrera, como el calentamiento en cinta. Lo corrido se guarda
 * en el bloque, sin series, y contará para las zapatillas.
 */
export type BloqueDeCarrera = {
  tipo: 'carrera';
  id: string;
  /** La distancia en kilómetros, como se escribe: «2,5». */
  kilometros: string;
  /** Los minutos enteros que duró. */
  minutos: string;
  /** Los segundos de descanso hasta el bloque siguiente, o ''. */
  descansoDespues: string;
  /** Cuándo se marcó como hecha, en milisegundos, o null. */
  hecha: number | null;
  /** Si se ha saltado al entrenar, como una serie. */
  saltada: boolean;
};

export type BloqueEnEdicion = BloqueDeEjercicios | BloqueDeCarrera;

/** Un entreno en marcha: por dónde va «Entrenar». */
export type Directo = {
  /** Cuándo se tocó «Entrenar», o «Seguir entrenando» después de acabar, por última vez. */
  desde: number;
  /**
   * Lo que toca: una serie de la vuelta, que es la primera que le falta, o el
   * bloque de la carrera. Null si elige la persona o si ya no falta nada.
   */
  toca: string | null;
  /**
   * Si la persona ha cambiado los números de lo que toca: desde entonces salen
   * los suyos aunque los borre, para poder borrar «8» y escribir «10».
   */
  editada: boolean;
};

export type EntrenoEnEdicion = {
  /**
   * La forma del borrador. Los de la forma 1, de antes de las superseries, y los
   * de la 2, de antes del descanso de cada serie, se convierten al leerlos; uno
   * de una forma desconocida se aparta. Lo que trajo «Entrenar» no cambia la
   * forma: si falta, tiene un valor de partida.
   */
  formato: 3;
  id: string;
  /** El sello del entreno guardado que se corrige, o null si es nuevo. */
  selloLeido: number | null;
  fecha: string;
  hora: string | null;
  /**
   * Si la persona ha elegido el día o la hora, o son los de un entreno guardado.
   * Entonces no cambian solos; si no, los de un entreno vacío se ponen al día (empezarAhoraSiVacio).
   */
  fechaElegida: boolean;
  /**
   * Cuándo eligió la persona la hora, o null si no la ha elegido: elegir solo el
   * día no es elegir la hora. Con eso se sabe si ya había pasado: entonces dice
   * cuándo se empezó, y «Entrenar» la respeta si es de hoy. Una que no había
   * llegado es un plan.
   */
  horaElegida: number | null;
  /**
   * Si la persona ha elegido un día que ya había pasado: es un entreno que se
   * apunta después, y no se puede empezar a entrenar. Uno preparado la víspera
   * no lo es.
   */
  deOtroDia: boolean;
  /**
   * Cuándo se tocó «Entrenar» por última vez sin haber hecho nada todavía, o
   * null. Desde ahí se mide la duración, y no se borra al acabar. Es también la
   * hora que lleva la carrera que se apunta en la lista, que no cuenta como algo
   * hecho.
   */
  empezado: number | null;
  /** Por dónde va «Entrenar», o null si el entreno no está en marcha. */
  directo: Directo | null;
  bloques: BloqueEnEdicion[];
  /** Los minutos tecleados, o '' si no se han tecleado. */
  minutos: string;
  /**
   * Al corregir, la duración guardada y los minutos con que se enseña. Si los
   * minutos no se tocan, se guarda la de antes con sus milisegundos, porque el
   * editor solo escribe minutos enteros. Null en un entreno nuevo.
   */
  duracionLeida: { minutos: string; ms: number } | null;
  /**
   * Al corregir, la huella del entreno tal como se leyó. Si al guardar su sello
   * ha cambiado pero lo apuntado sigue igual, como después de borrarlo y
   * deshacer el borrado, la corrección se guarda encima. Null en uno nuevo.
   */
  huellaLeida: string | null;
  esfuerzo: number | null;
  notas: string;
};

export type CampoDeSerie = 'repeticiones' | 'peso' | 'segundos';
export type CampoDeDescanso = 'descansoEntreSeries' | 'descansoDespues';
export type CampoDeCarrera = 'kilometros' | 'minutos';

/** Dónde se guarda el entreno de gimnasio a medias, en este móvil. */
export const CLAVE_DEL_BORRADOR = 'local.borrador.gimnasio';

/**
 * Dónde se guarda, en este móvil, la corrección a medias de un entreno ya
 * guardado: una por entreno, aparte del entreno nuevo a medias. Sin guiones,
 * para que quepa en la clave de un ajuste con «.ilegible» detrás.
 */
export function claveDeCorreccion(id: string): string {
  return `local.correccion.${id.replace(/-/g, '')}`;
}

/** Si hay algo que guardar como borrador; uno recién abierto no lo tiene. */
export function tieneAlgo(e: EntrenoEnEdicion): boolean {
  return e.bloques.length > 0 || e.esfuerzo !== null || e.minutos.trim() !== '' || e.notas.trim() !== '';
}

/** Los ejercicios que lleva, por su clave y en su orden: uno que sale en dos sitios, dos veces. */
export function ejerciciosDe(e: EntrenoEnEdicion): string[] {
  return e.bloques.flatMap((bloque) => (bloque.tipo === 'ejercicios' ? bloque.ejercicioIds : []));
}

/** El paso de los botones: un disco por lado, una repetición, cinco segundos. */
export const PASOS: Record<CampoDeSerie, number> = { peso: 2.5, repeticiones: 1, segundos: 5 };

/** El paso de los botones del descanso, en segundos. */
export const PASO_DEL_DESCANSO = 15;

/** El paso de los botones de la carrera: medio kilómetro, en metros, y un minuto. */
const PASOS_DE_CARRERA: Record<CampoDeCarrera, number> = { kilometros: 500, minutos: 1 };

/** Hasta dónde llegan los botones, que son los límites de la base: 1000 kg, 10000 repeticiones y un día. */
const MAXIMOS: Record<CampoDeSerie, number> = { peso: 1000, repeticiones: 10_000, segundos: 86_400 };

/** El peso más alto que admite la base, en gramos. */
const PESO_MAXIMO_G = MAXIMOS.peso * 1000;

/** El descanso más largo que admite la base: un día, en segundos. */
const DESCANSO_MAXIMO_S = 86_400;

/**
 * La carrera más larga que se admite: 100 km, en metros, y 48 horas, en
 * minutos. La base admite hasta 1000 km, pero más de 100 dentro de un entreno
 * de gimnasio es casi siempre una distancia escrita en metros.
 */
const MAXIMOS_DE_CARRERA: Record<CampoDeCarrera, number> = { kilometros: 100_000, minutos: 2880 };

/** Ni en cinta ni fuera se corre durante minutos a más de esto: una carrera más rápida es una distancia escrita en metros. */
const VELOCIDAD_MAXIMA_KMH = 30;

/** Más de esto sin marcar nada, o de principio a fin, no es un entreno, es un borrador retomado otro día. */
export const MAXIMO_MEDIDO_MS = 4 * 3_600_000;

export function entrenoNuevo(nuevoId: () => string, ahora: Date): EntrenoEnEdicion {
  return {
    formato: 3,
    id: nuevoId(),
    selloLeido: null,
    fecha: fechaLocal(ahora),
    hora: horaLocal(ahora),
    fechaElegida: false,
    horaElegida: null,
    deOtroDia: false,
    empezado: null,
    directo: null,
    bloques: [],
    minutos: '',
    duracionLeida: null,
    huellaLeida: null,
    esfuerzo: null,
    notas: '',
  };
}

const serieVacia = (id: string): SerieEnEdicion => ({ id, repeticiones: '', peso: '', segundos: '', hecha: null, saltada: false });
/** Una serie que nadie ha puesto, donde un ejercicio de una superserie tiene menos que los otros. */
const huecoDe = (id: string): SerieEnEdicion => ({ ...serieVacia(id), saltada: true });
const vueltaDe = (series: SerieEnEdicion[]): VueltaEnEdicion => ({ series, descansoDeVerdad: '' });

/**
 * Si todavía no se ha apuntado nada, el entreno empieza ahora: un editor que
 * se abrió ayer y se quedó vacío no apunta el entreno de hoy con la fecha de
 * ayer. La pantalla la llama al volver a la app y al añadir el primer ejercicio
 * o la primera carrera. El día o la hora que ha elegido la persona no se tocan,
 * ni los de un entreno en marcha, que los puso «Entrenar».
 */
export function empezarAhoraSiVacio(e: EntrenoEnEdicion, ahora: Date): EntrenoEnEdicion {
  return tieneAlgo(e) || e.fechaElegida || e.directo !== null ? e : { ...e, fecha: fechaLocal(ahora), hora: horaLocal(ahora) };
}

/**
 * La persona elige el día: desde entonces, ni el día ni la hora cambian solos.
 * Aceptar el que ya estaba puesto no dice cuándo se hizo: si se preparó la
 * víspera, sigue siendo un plan.
 */
export function elegirDia(e: EntrenoEnEdicion, fecha: string, hoy: string): EntrenoEnEdicion {
  return { ...e, fecha, fechaElegida: true, deOtroDia: fecha === e.fecha ? e.deOtroDia : fecha < hoy };
}

/**
 * La persona elige la hora: desde entonces, ni el día ni la hora cambian solos.
 * Se recuerda cuándo la eligió, y no si ya había pasado, porque el día se puede
 * cambiar después.
 */
export function elegirHora(e: EntrenoEnEdicion, hora: string, ahora: number): EntrenoEnEdicion {
  return { ...e, hora, fechaElegida: true, horaElegida: ahora };
}

/** Añade un ejercicio al final, con una serie vacía para empezar a apuntar. */
export function anadirEjercicio(
  e: EntrenoEnEdicion,
  ejercicioId: string,
  idDelBloque: string,
  idDeLaSerie: string,
): EntrenoEnEdicion {
  const bloque: BloqueDeEjercicios = {
    tipo: 'ejercicios',
    id: idDelBloque,
    ejercicioIds: [ejercicioId],
    vueltas: [vueltaDe([serieVacia(idDeLaSerie)])],
    descansoEntreSeries: '',
    descansoDespues: '',
    abierto: null,
  };
  return { ...e, bloques: [...e.bloques, bloque] };
}

/** Añade al final una carrera, como el calentamiento en cinta, vacía. */
export function anadirCarrera(e: EntrenoEnEdicion, idDelBloque: string): EntrenoEnEdicion {
  const bloque: BloqueDeCarrera = {
    tipo: 'carrera',
    id: idDelBloque,
    kilometros: '',
    minutos: '',
    descansoDespues: '',
    hecha: null,
    saltada: false,
  };
  return { ...e, bloques: [...e.bloques, bloque] };
}

function cambiarBloque(
  e: EntrenoEnEdicion,
  bloqueId: string,
  cambio: (bloque: BloqueEnEdicion) => BloqueEnEdicion,
): EntrenoEnEdicion {
  return { ...e, bloques: e.bloques.map((bloque) => (bloque.id === bloqueId ? cambio(bloque) : bloque)) };
}

function cambiarEjercicios(
  e: EntrenoEnEdicion,
  bloqueId: string,
  cambio: (bloque: BloqueDeEjercicios) => BloqueDeEjercicios,
): EntrenoEnEdicion {
  return cambiarBloque(e, bloqueId, (bloque) => (bloque.tipo === 'ejercicios' ? cambio(bloque) : bloque));
}

/** Cambia la vuelta de una serie, que es la vuelta v de su bloque. */
function cambiarLaVuelta(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  cambio: (vuelta: VueltaEnEdicion, v: number, bloque: BloqueDeEjercicios) => VueltaEnEdicion,
): EntrenoEnEdicion {
  return cambiarEjercicios(e, bloqueId, (bloque) => ({
    ...bloque,
    vueltas: bloque.vueltas.map((vuelta, v) =>
      vuelta.series.some((serie) => serie.id === serieId) ? cambio(vuelta, v, bloque) : vuelta,
    ),
  }));
}

/** Cambia una serie. Su anterior es la del mismo ejercicio en la vuelta de antes. */
function cambiarLaSerie(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  cambio: (serie: SerieEnEdicion, anterior: SerieEnEdicion | undefined) => SerieEnEdicion,
): EntrenoEnEdicion {
  return cambiarLaVuelta(e, bloqueId, serieId, (vuelta, v, bloque) => ({
    ...vuelta,
    series: vuelta.series.map((serie, c) => (serie.id === serieId ? cambio(serie, bloque.vueltas[v - 1]?.series[c]) : serie)),
  }));
}

/**
 * Añade una vuelta al final, con una serie vacía de cada ejercicio: en un
 * ejercicio suelto, una serie más. Lleva un identificador por ejercicio, en su
 * orden; si no son tantos como ejercicios, no hace nada.
 */
export function anadirVuelta(e: EntrenoEnEdicion, bloqueId: string, ids: string[]): EntrenoEnEdicion {
  return cambiarEjercicios(e, bloqueId, (bloque) =>
    ids.length === bloque.ejercicioIds.length ? { ...bloque, vueltas: [...bloque.vueltas, vueltaDe(ids.map(serieVacia))] } : bloque,
  );
}

/** Cambia los números de una serie, o nada si el cambio es null. Una saltada deja de estarlo si queda algo escrito. */
function cambiarNumeros(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  cambio: (serie: SerieEnEdicion, anterior: SerieEnEdicion | undefined) => Partial<Record<CampoDeSerie, string>> | null,
): EntrenoEnEdicion {
  return cambiarLaSerie(e, bloqueId, serieId, (serie, anterior) => {
    const cambios = cambio(serie, anterior);
    if (cambios === null) return serie;
    const nueva = { ...serie, ...cambios };
    return { ...nueva, saltada: serie.saltada && serieVaciaDeDatos(nueva) };
  });
}

export function cambiarSerie(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  cambios: Partial<Record<CampoDeSerie, string>>,
): EntrenoEnEdicion {
  return cambiarNumeros(e, bloqueId, serieId, () => cambios);
}

/**
 * Copia en una serie los números de la anterior del mismo ejercicio, que en
 * una superserie es la de la vuelta de antes: lo que se repite casi siempre.
 */
export function igualQueLaAnterior(e: EntrenoEnEdicion, bloqueId: string, serieId: string): EntrenoEnEdicion {
  return cambiarNumeros(e, bloqueId, serieId, (_serie, anterior) =>
    anterior === undefined
      ? null
      : { repeticiones: anterior.repeticiones, peso: anterior.peso, segundos: anterior.segundos },
  );
}

/**
 * Sube o baja un campo un paso, sin bajar de cero. Desde un campo vacío, el
 * primer toque de «más» pone el paso.
 */
export function pasoDeSerie(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  campo: CampoDeSerie,
  sentido: 1 | -1,
): EntrenoEnEdicion {
  return cambiarNumeros(e, bloqueId, serieId, (serie) => {
    const nuevo =
      campo === 'peso'
        ? pasoConDecimales(serie.peso, PASOS.peso * 1000, PESO_MAXIMO_G, sentido, textoAGramos, gramosATexto)
        : pasoEntero(serie[campo], PASOS[campo], MAXIMOS[campo], sentido);
    return nuevo === null ? null : { [campo]: nuevo };
  });
}

/** Un entero un paso arriba o abajo, entre 0 y el máximo; el 0 se deja vacío. Null si el texto no es un entero. */
function pasoEntero(texto: string, paso: number, maximo: number, sentido: 1 | -1): string | null {
  const actual = texto.trim() === '' ? 0 : Number(texto);
  if (!Number.isInteger(actual)) {
    return null;
  }
  const nuevo = Math.min(maximo, Math.max(0, actual + sentido * paso));
  return nuevo === 0 ? '' : String(nuevo);
}

/** Lo mismo con un número con decimales, que se lee y se escribe en milésimas. */
function pasoConDecimales(
  texto: string,
  paso: number,
  maximo: number,
  sentido: 1 | -1,
  leer: (texto: string) => number | null,
  escribir: (milesimas: number) => string,
): string | null {
  const actual = texto.trim() === '' ? 0 : leer(texto);
  if (actual === null) {
    return null;
  }
  const nuevo = Math.min(maximo, Math.max(0, actual + sentido * paso));
  return nuevo === 0 ? '' : escribir(nuevo);
}

/**
 * Quita la marca de hecha de una serie. Si era la única de su vuelta, se va con
 * ella lo que se descansó detrás: una vuelta sin hacer no tiene descanso. En una
 * superserie, mientras quede otro ejercicio marcado, la vuelta sigue hecha y su
 * descanso se queda. Al corregir un entreno guardado se queda siempre, porque
 * sus series no llevan marca.
 */
export function quitarMarca(e: EntrenoEnEdicion, bloqueId: string, serieId: string): EntrenoEnEdicion {
  return cambiarLaVuelta(e, bloqueId, serieId, (vuelta) => {
    const series = vuelta.series.map((serie) => (serie.id === serieId ? { ...serie, hecha: null } : serie));
    const sigueHecha = e.selloLeido !== null || series.some((serie) => serie.hecha !== null);
    return { series, descansoDeVerdad: sigueHecha ? vuelta.descansoDeVerdad : '' };
  });
}

/** Quita la marca de hecha de una carrera. */
export function quitarMarcaDeCarrera(e: EntrenoEnEdicion, bloqueId: string): EntrenoEnEdicion {
  return cambiarBloque(e, bloqueId, (bloque) => (bloque.tipo === 'carrera' ? { ...bloque, hecha: null } : bloque));
}

/** Si en un bloque hay algo marcado como hecho: alguna serie, o la carrera. */
export function tieneMarcas(bloque: BloqueEnEdicion): boolean {
  return marcasDe([bloque]).length > 0;
}

/** Quita la vuelta de una serie: en un ejercicio suelto, la serie; en una superserie, la vuelta entera. */
export function quitarVuelta(e: EntrenoEnEdicion, bloqueId: string, serieId: string): EntrenoEnEdicion {
  return cambiarEjercicios(e, bloqueId, (bloque) => ({
    ...bloque,
    vueltas: bloque.vueltas.filter((vuelta) => !vuelta.series.some((serie) => serie.id === serieId)),
  }));
}

export function quitarBloque(e: EntrenoEnEdicion, bloqueId: string): EntrenoEnEdicion {
  return { ...e, bloques: e.bloques.filter((bloque) => bloque.id !== bloqueId) };
}

/**
 * Une un bloque de ejercicios con el siguiente en una superserie. Las vueltas
 * se emparejan por posición, con huecos donde falten: enlazar no pierde ninguna
 * serie, y dos ejercicios que se van a encadenar rara vez llevan las mismas
 * series apuntadas. Los huecos nacen saltados, porque nadie los ha puesto. El
 * descanso entre vueltas es el del primero y, si no tiene, el del segundo; el de
 * después es el del segundo, que es el que lleva al bloque siguiente. Lo que se
 * descansó de verdad detrás de cada vuelta es lo del segundo, que ahora va justo
 * antes, y si no tiene, lo del primero. Queda abierta si lo estaban los que ya
 * tienen algo marcado; sin ninguno, se decide al marcar su primera vuelta.
 */
export function enlazar(e: EntrenoEnEdicion, bloqueId: string, nuevoId: () => string): EntrenoEnEdicion {
  const i = e.bloques.findIndex((bloque) => bloque.id === bloqueId);
  const primero = e.bloques[i];
  const segundo = e.bloques[i + 1];
  if (primero?.tipo !== 'ejercicios' || segundo?.tipo !== 'ejercicios') {
    return e;
  }
  const huecos = (bloque: BloqueDeEjercicios) => bloque.ejercicioIds.map(() => huecoDe(nuevoId()));
  const empezados = [primero, segundo].filter(tieneMarcas);
  const cuantas = Math.max(primero.vueltas.length, segundo.vueltas.length);
  const superserie: BloqueDeEjercicios = {
    tipo: 'ejercicios',
    id: primero.id,
    ejercicioIds: [...primero.ejercicioIds, ...segundo.ejercicioIds],
    vueltas: Array.from({ length: cuantas }, (_, v): VueltaEnEdicion => {
      const una = primero.vueltas[v] ?? vueltaDe(huecos(primero));
      const otra = segundo.vueltas[v] ?? vueltaDe(huecos(segundo));
      return {
        series: [...una.series, ...otra.series],
        descansoDeVerdad: otra.descansoDeVerdad.trim() === '' ? una.descansoDeVerdad : otra.descansoDeVerdad,
      };
    }),
    descansoEntreSeries: primero.descansoEntreSeries.trim() === '' ? segundo.descansoEntreSeries : primero.descansoEntreSeries,
    descansoDespues: segundo.descansoDespues,
    abierto: empezados.length === 0 ? null : empezados.every((bloque) => bloque.abierto === true),
  };
  return { ...e, bloques: [...e.bloques.slice(0, i), superserie, ...e.bloques.slice(i + 2)] };
}

/**
 * De qué ejercicio de una vuelta es lo que se descansó detrás de ella: del
 * último hecho, que es el que va justo antes del descanso. Hecho es el que
 * lleva la marca y, al corregir un entreno guardado, también el que tiene algo
 * apuntado, porque sus series se hicieron aunque no la lleven. Si no hay
 * ninguno hecho, es del último con algo apuntado.
 */
function deQuienEsElDescanso(vuelta: VueltaEnEdicion, corrigiendo: boolean): number {
  const apuntado = vuelta.series.map((serie) => !serieVaciaDeDatos(serie));
  const hecho = vuelta.series.map((serie, c) => serie.hecha !== null || (corrigiendo && apuntado[c]));
  const ultimoHecho = hecho.lastIndexOf(true);
  return Math.max(0, ultimoHecho === -1 ? apuntado.lastIndexOf(true) : ultimoHecho);
}

/**
 * Deshace una superserie en un bloque por ejercicio, cada uno con sus series y
 * sus identificadores. Al final de cada uno se quitan los huecos, que son las
 * series saltadas y sin números, como las que puso el enlace, hasta una que
 * lleve lo que se descansó, y siempre queda al menos una serie. Los de en medio
 * se quedan, para que al enlazar otra vez cada vuelta siga con la suya, y las
 * vacías que faltan por hacer, también. Todos se quedan con el descanso entre
 * vueltas de la superserie, y el último, con el de después: los descansos que
 * había antes de enlazar no se recuerdan, y por eso enlazar y separar se pueden
 * deshacer desde el aviso. Lo que se descansó de verdad detrás de cada vuelta es
 * de uno solo (deQuienEsElDescanso). El que no tenga nada marcado vuelve a no
 * saber si está abierto.
 */
export function separar(e: EntrenoEnEdicion, bloqueId: string, nuevoId: () => string): EntrenoEnEdicion {
  const i = e.bloques.findIndex((bloque) => bloque.id === bloqueId);
  const superserie = e.bloques[i];
  if (superserie?.tipo !== 'ejercicios' || superserie.ejercicioIds.length < 2) {
    return e;
  }
  const ultimo = superserie.ejercicioIds.length - 1;
  const partes = superserie.ejercicioIds.map((ejercicioId, c): BloqueDeEjercicios => {
    const vueltas = superserie.vueltas.map((vuelta): VueltaEnEdicion => ({
      series: [vuelta.series[c]],
      descansoDeVerdad: deQuienEsElDescanso(vuelta, e.selloLeido !== null) === c ? vuelta.descansoDeVerdad : '',
    }));
    const esUnHueco = ({ series: [serie], descansoDeVerdad }: VueltaEnEdicion) =>
      serie.saltada && serieVaciaDeDatos(serie) && descansoDeVerdad.trim() === '';
    let cuantas = vueltas.length;
    while (cuantas > 1 && esUnHueco(vueltas[cuantas - 1])) cuantas -= 1;
    const quedan = vueltas.slice(0, cuantas);
    return {
      tipo: 'ejercicios',
      id: c === 0 ? superserie.id : nuevoId(),
      ejercicioIds: [ejercicioId],
      vueltas: quedan,
      descansoEntreSeries: superserie.descansoEntreSeries,
      descansoDespues: c === ultimo ? superserie.descansoDespues : '',
      abierto: quedan.some(({ series: [serie] }) => serie.hecha !== null) ? superserie.abierto : null,
    };
  });
  return { ...e, bloques: [...e.bloques.slice(0, i), ...partes, ...e.bloques.slice(i + 1)] };
}

/** Escribe un descanso. Un bloque de carrera solo tiene el de después. */
export function cambiarDescanso(
  e: EntrenoEnEdicion,
  bloqueId: string,
  campo: CampoDeDescanso,
  texto: string,
): EntrenoEnEdicion {
  return cambiarBloque(e, bloqueId, (bloque) => {
    if (campo === 'descansoDespues') {
      return { ...bloque, descansoDespues: texto };
    }
    return bloque.tipo === 'ejercicios' ? { ...bloque, descansoEntreSeries: texto } : bloque;
  });
}

/**
 * Un descanso quince segundos arriba o abajo. Al bajar llega a 0, «sin parar»,
 * y de 0, a vacío, que es no apuntar ninguno: no son lo mismo. Null si el texto
 * no es un entero.
 */
function pasoDelDescanso(texto: string, sentido: 1 | -1): string | null {
  const nuevo = pasoEntero(texto, PASO_DEL_DESCANSO, DESCANSO_MAXIMO_S, sentido);
  return nuevo === '' && Number(texto) > 0 ? '0' : nuevo;
}

/** Sube o baja un descanso escrito quince segundos. */
export function pasoDeDescanso(
  e: EntrenoEnEdicion,
  bloqueId: string,
  campo: CampoDeDescanso,
  sentido: 1 | -1,
): EntrenoEnEdicion {
  const bloque = e.bloques.find((b) => b.id === bloqueId);
  const actual =
    bloque === undefined
      ? null
      : campo === 'descansoDespues'
        ? bloque.descansoDespues
        : bloque.tipo === 'ejercicios'
          ? bloque.descansoEntreSeries
          : null;
  const nuevo = actual === null ? null : pasoDelDescanso(actual, sentido);
  return nuevo === null ? e : cambiarDescanso(e, bloqueId, campo, nuevo);
}

/**
 * Lo que está previsto descansar detrás de la vuelta v de un bloque, que es lo
 * que vale si no se escribe lo que se descansó de verdad: lo de entre series o,
 * detrás de la última vuelta de la lista, lo de antes del siguiente, que el
 * último bloque no tiene. '' si no hay nada escrito.
 */
export function descansoPrevisto(bloque: BloqueDeEjercicios, v: number, ultimoBloque: boolean): string {
  if (v < bloque.vueltas.length - 1) return bloque.descansoEntreSeries;
  return ultimoBloque ? '' : bloque.descansoDespues;
}

/** Escribe lo que se descansó de verdad detrás de la vuelta de una serie. */
export function cambiarDescansoDeVerdad(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  texto: string,
): EntrenoEnEdicion {
  return cambiarLaVuelta(e, bloqueId, serieId, (vuelta) => ({ ...vuelta, descansoDeVerdad: texto }));
}

/**
 * Sube o baja quince segundos lo que se descansó de verdad. Vacío, parte de lo
 * previsto, que es lo que vale. Al bajar se para en 0, «sin parar»: vaciarlo lo
 * subiría otra vez a lo previsto.
 */
export function pasoDeDescansoDeVerdad(
  e: EntrenoEnEdicion,
  bloqueId: string,
  serieId: string,
  sentido: 1 | -1,
): EntrenoEnEdicion {
  const ultimoBloque = e.bloques[e.bloques.length - 1]?.id === bloqueId;
  return cambiarLaVuelta(e, bloqueId, serieId, (vuelta, v, bloque) => {
    const vale = vuelta.descansoDeVerdad.trim() === '' ? descansoPrevisto(bloque, v, ultimoBloque) : vuelta.descansoDeVerdad;
    return { ...vuelta, descansoDeVerdad: pasoDelDescanso(vale, sentido) || vuelta.descansoDeVerdad };
  });
}

/** Una carrera sin nada escrito: no se guarda. */
export function carreraVaciaDeDatos(bloque: BloqueDeCarrera): boolean {
  return bloque.kilometros.trim() === '' && bloque.minutos.trim() === '';
}

/** Cambia los números de una carrera. Una saltada deja de estarlo si queda algo escrito. */
export function cambiarCarrera(
  e: EntrenoEnEdicion,
  bloqueId: string,
  cambios: Partial<Record<CampoDeCarrera, string>>,
): EntrenoEnEdicion {
  return cambiarBloque(e, bloqueId, (bloque) => {
    if (bloque.tipo !== 'carrera') return bloque;
    const nueva = { ...bloque, ...cambios };
    return { ...nueva, saltada: bloque.saltada && carreraVaciaDeDatos(nueva) };
  });
}

/** Sube o baja la distancia medio kilómetro, o el tiempo un minuto, sin bajar de cero. */
export function pasoDeCarrera(
  e: EntrenoEnEdicion,
  bloqueId: string,
  campo: CampoDeCarrera,
  sentido: 1 | -1,
): EntrenoEnEdicion {
  const bloque = e.bloques.find((b) => b.id === bloqueId);
  if (bloque?.tipo !== 'carrera') {
    return e;
  }
  const nuevo =
    campo === 'kilometros'
      ? pasoConDecimales(bloque.kilometros, PASOS_DE_CARRERA.kilometros, MAXIMOS_DE_CARRERA.kilometros, sentido, textoAMetros, metrosATexto)
      : pasoEntero(bloque.minutos, PASOS_DE_CARRERA.minutos, MAXIMOS_DE_CARRERA.minutos, sentido);
  return nuevo === null ? e : cambiarCarrera(e, bloqueId, { [campo]: nuevo });
}

/** Cambia la duración, el esfuerzo o las notas. El día y la hora se cambian con elegirDia y elegirHora. */
export function cambiarEntreno(
  e: EntrenoEnEdicion,
  cambios: Partial<Pick<EntrenoEnEdicion, 'minutos' | 'esfuerzo' | 'notas'>>,
): EntrenoEnEdicion {
  return { ...e, ...cambios };
}

/** Las horas de todo lo marcado como hecho en esos bloques, de series y de carreras, en milisegundos. */
function marcasDe(bloques: BloqueEnEdicion[]): number[] {
  return bloques
    .flatMap((bloque) =>
      bloque.tipo === 'carrera' ? [bloque.hecha] : bloque.vueltas.flatMap((vuelta) => vuelta.series.map((serie) => serie.hecha)),
    )
    .filter((hecha): hecha is number => hecha !== null);
}

/** Cuándo se marcó lo último, sea una serie o una carrera, o null si no hay nada marcado. */
export function ultimaMarca(e: EntrenoEnEdicion): number | null {
  const marcas = marcasDe(e.bloques);
  return marcas.length === 0 ? null : Math.max(...marcas);
}

/** Desde cuándo se mide la duración: desde que se tocó «Entrenar» o, si no se tocó, desde la primera marca. */
export function desdeCuandoSeMide(e: EntrenoEnEdicion): number | null {
  if (e.empezado !== null) return e.empezado;
  const marcas = marcasDe(e.bloques);
  return marcas.length === 0 ? null : Math.min(...marcas);
}

/**
 * Los minutos que van de tocar «Entrenar» a lo último que se marcó, si no pasan
 * de cuatro horas. En un entreno marcado sin tocar «Entrenar», como los de antes
 * de que existiera, van de la primera marca a la última. Lo que se corrió fuera
 * de ese rato, como el calentamiento, lo suma carrerasFueraDeLoMedido.
 */
export function minutosMedidos(e: EntrenoEnEdicion): number | null {
  const desde = desdeCuandoSeMide(e);
  const hasta = ultimaMarca(e);
  if (desde === null || hasta === null || hasta <= desde || hasta - desde > MAXIMO_MEDIDO_MS) {
    return null;
  }
  return Math.max(1, Math.round((hasta - desde) / 60_000));
}

/** Los minutos de una carrera, si se han escrito bien, o 0. */
export function minutosDeCarrera(bloque: BloqueDeCarrera): number {
  const minutos = leerEntero(bloque.minutos, 1, MAXIMOS_DE_CARRERA.minutos);
  return typeof minutos === 'number' ? minutos : 0;
}

/**
 * Los ratos que se estuvo sin marcar nada desde que se empezó a medir, en
 * minutos y descontando lo que se corrió en cada uno, si acaba con una carrera.
 * Si no se sabe cuánto se corrió, el rato está ocupado entero.
 */
function ratosSinMarcas(e: EntrenoEnEdicion, desde: number): number[] {
  const marcas = e.bloques
    .flatMap((bloque) => marcasDe([bloque]).map((hecha) => ({ hecha, corridos: bloque.tipo === 'carrera' ? minutosDeCarrera(bloque) || Infinity : 0 })))
    .filter(({ hecha }) => hecha > desde)
    .sort((a, b) => a.hecha - b.hecha);
  return marcas.map(({ hecha, corridos }, i) => (hecha - (i === 0 ? desde : marcas[i - 1].hecha)) / 60_000 - corridos);
}

/**
 * Los minutos de carrera que minutosMedidos no ve, para sumarlos aparte, y los de
 * las que se dan por corridas dentro sin saberlo, para decirlo.
 *
 * Una carrera marcada al acabarla terminó en su marca: quedan fuera los minutos
 * que caen antes de empezar a medir, si se empezó a correr antes de tocar
 * «Entrenar». De la que se apunta en la lista, que lleva la hora en que se
 * empezó, no se sabe cuándo se corrió, y tampoco de una sin marcar que va antes
 * de lo primero que se marcó: si cabe en un rato sin marcas, fue entonces y ya
 * está contada, y si no, fue antes de empezar o después de acabar, y queda fuera
 * entera. En un entreno marcado sin tocar «Entrenar», la de antes de lo primero
 * se corrió antes, porque se mide desde ahí. Una sin marcar que va después de lo
 * último se corrió después; una que va en medio, en medio, y una saltada no se
 * corrió. Sin nada marcado a su hora, 0.
 */
export function carrerasDeLaDuracion(e: EntrenoEnEdicion): { fuera: number; dentro: number } {
  const desde = desdeCuandoSeMide(e);
  if (desde === null) return { fuera: 0, dentro: 0 };
  const conHora = e.bloques.map((bloque) => (bloque.tipo === 'carrera' ? bloque.hecha !== null && bloque.hecha > desde : tieneMarcas(bloque)));
  const primero = conHora.indexOf(true);
  const ultimo = conHora.lastIndexOf(true);
  if (primero === -1) return { fuera: 0, dentro: 0 };
  let fuera = 0;
  let dentro = 0;
  const sinHora: number[] = [];
  for (const [i, bloque] of e.bloques.entries()) {
    if (bloque.tipo !== 'carrera' || bloque.saltada) continue;
    const minutos = minutosDeCarrera(bloque);
    if (bloque.hecha !== null && bloque.hecha > desde) {
      fuera += Math.max(0, minutos - Math.round((bloque.hecha - desde) / 60_000));
    } else if (bloque.hecha === null && (i > ultimo || (i < primero && e.empezado === null))) {
      fuera += minutos;
    } else if (bloque.hecha !== null || i < primero) {
      sinHora.push(minutos);
    }
  }
  // Cada rato vale para una sola carrera, y de lo que sobre, para otra. Primero las largas, que caben en menos.
  const ratos = ratosSinMarcas(e, desde);
  for (const minutos of sinHora.sort((a, b) => b - a)) {
    const rato = ratos.findIndex((libre) => libre >= minutos);
    if (rato === -1) {
      fuera += minutos;
    } else {
      ratos[rato] -= minutos;
      dentro += minutos;
    }
  }
  return { fuera, dentro };
}

/** Los minutos de carrera que hay que sumar a los medidos. */
export const carrerasFueraDeLoMedido = (e: EntrenoEnEdicion): number => carrerasDeLaDuracion(e).fuera;

/** Una serie sin nada escrito: no se guarda, porque un ejercicio saltado no es una serie de 0 kg. */
export function serieVaciaDeDatos(serie: SerieEnEdicion): boolean {
  return serie.repeticiones.trim() === '' && serie.peso.trim() === '' && serie.segundos.trim() === '';
}

/** Una serie que no se guarda: la vacía y la saltada, que no se hizo aunque tenga números. */
const quedaFuera = (serie: SerieEnEdicion): boolean => serie.saltada || serieVaciaDeDatos(serie);

/** Si lleva algo que se guardaría: alguna serie o alguna carrera con números y sin saltar. */
export function tieneNumeros(e: EntrenoEnEdicion): boolean {
  return e.bloques.some((bloque) =>
    bloque.tipo === 'carrera'
      ? !bloque.saltada && !carreraVaciaDeDatos(bloque)
      : bloque.vueltas.some((vuelta) => vuelta.series.some((serie) => !quedaFuera(serie))),
  );
}

/**
 * Si a algo marcado como hecho le faltan los números: una serie sin nada escrito, o una carrera sin
 * la distancia. Al guardar, «validar» pide escribirlos o quitar la marca.
 */
export function hayHechoSinNumeros(e: EntrenoEnEdicion): boolean {
  return e.bloques.some((bloque) =>
    bloque.tipo === 'carrera'
      ? bloque.hecha !== null && !bloque.saltada && bloque.kilometros.trim() === ''
      : bloque.vueltas.some((vuelta) => vuelta.series.some((serie) => serie.hecha !== null && quedaFuera(serie))),
  );
}

/**
 * Menos minutos medidos que estos no se dan por buenos como duración: es lo que
 * pasa al apuntar después y marcar las series seguidas. Entonces se pide
 * escribirla.
 */
export const MINUTOS_MEDIDOS_MINIMOS = 10;

/** «1 minuto» o «N minutos». */
export function textoDeMinutos(minutos: number): string {
  return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
}

/** «1 rep» o «N reps», también con lo escrito sin arreglar, como «01». */
export function textoDeRepeticiones(repeticiones: number | string): string {
  const cuantas = String(repeticiones).trim();
  return `${cuantas} ${Number(cuantas) === 1 ? 'rep' : 'reps'}`;
}

/** Unos segundos como minutos y segundos: 90 da «1:30». */
export function textoDeSegundos(segundos: number): string {
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}

/** «A», «A y B», «A, B y C». */
export function unirConY(nombres: string[]): string {
  return nombres.length <= 1 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/** Lo que conviene saber de un ejercicio al apuntarlo o al leerlo: «peso por mancuerna», «en segundos» o null. */
export function notaDelEjercicio(ejercicio: Ejercicio | undefined): string | null {
  if (ejercicio?.porMancuerna) return 'peso por mancuerna';
  return ejercicio?.mide.includes('tiempo') ? 'en segundos' : null;
}

/**
 * Las notas de un bloque, debajo de su nombre, en el editor y en el detalle:
 * en un ejercicio suelto, la suya, «Peso por mancuerna»; en una superserie, la
 * de cada ejercicio que la lleve, con su nombre delante: «Zancadas: peso por
 * mancuerna». Cada una lleva la columna de su ejercicio.
 */
export function notasDelBloque(
  ejercicios: readonly (Ejercicio | undefined)[],
  nombres: readonly string[],
): { c: number; texto: string }[] {
  const superserie = nombres.length > 1;
  return ejercicios.flatMap((ejercicio, c) => {
    const nota = notaDelEjercicio(ejercicio);
    if (nota === null) return [];
    return [{ c, texto: superserie ? `${nombres[c]}: ${nota}` : nota.charAt(0).toUpperCase() + nota.slice(1) }];
  });
}

export type NombreDeBloque = {
  /** Para meterlo en una frase: «Press banca», «la superserie de Press banca y Remo con barra», «la carrera en cinta». */
  enFrase: string;
  /** Para empezar un aviso: «Press banca», «La superserie de…», «Carrera en cinta». */
  alEmpezar: string;
  /** Los ejercicios del bloque, en su orden; ninguno en una carrera. */
  ejercicios: string[];
};

/**
 * Cómo se nombra cada bloque en los avisos y para el lector de pantalla. Si un
 * ejercicio sale más de una vez, o hay más de una carrera, llevan su ordinal
 * para que se sepa cuál es: «Press banca (el 2.º)», «la carrera en cinta (la
 * 2.ª)».
 */
export function nombresDeLosBloques(e: EntrenoEnEdicion, ejercicios: ReadonlyMap<string, Ejercicio>): NombreDeBloque[] {
  const veces = new Map<string, number>();
  for (const bloque of e.bloques) {
    if (bloque.tipo === 'ejercicios') for (const id of bloque.ejercicioIds) veces.set(id, (veces.get(id) ?? 0) + 1);
  }
  const carreras = e.bloques.filter((bloque) => bloque.tipo === 'carrera').length;
  const vistos = new Map<string, number>();
  let carrera = 0;
  return e.bloques.map((bloque) => {
    if (bloque.tipo === 'carrera') {
      carrera += 1;
      const cual = carreras > 1 ? ` (la ${carrera}.ª)` : '';
      return { enFrase: `la carrera en cinta${cual}`, alEmpezar: `Carrera en cinta${cual}`, ejercicios: [] };
    }
    const cuales = bloque.ejercicioIds.map((id) => {
      const nombre = ejercicios.get(id)?.nombre ?? id;
      const visto = (vistos.get(id) ?? 0) + 1;
      vistos.set(id, visto);
      return (veces.get(id) ?? 1) > 1 ? `${nombre} (el ${visto}.º)` : nombre;
    });
    if (cuales.length === 1) {
      return { enFrase: cuales[0], alEmpezar: cuales[0], ejercicios: cuales };
    }
    const superserie = `superserie de ${unirConY(cuales)}`;
    return { enFrase: `la ${superserie}`, alEmpezar: `La ${superserie}`, ejercicios: cuales };
  });
}

export type ResultadoDeValidar = { entreno: Entreno; errores?: undefined } | { entreno?: undefined; errores: string[] };

/**
 * El entreno listo para guardar, o la lista de lo que falta para poder
 * guardarlo, dicho para la persona. Lo saltado, las series vacías, las vueltas
 * sin nada y los bloques sin nada escrito se quedan fuera, menos una serie o una
 * carrera marcada como hecha y sin números, que se hizo y por eso se pide
 * completarla. Los avisos numeran las series y las vueltas como la pantalla,
 * contando también las vacías, y comprueban los mismos límites que la base, para
 * que nunca llegue a ella un dato que vaya a rechazar.
 *
 * Los descansos van en la serie que los tiene detrás: entre los ejercicios de
 * una vuelta de una superserie no se para (0), y detrás de cada vuelta va el de
 * entre series. Detrás de la última vuelta que se guarda, el que vale va en el
 * bloque, porque es el que lleva al siguiente; su serie solo lleva el escrito
 * entre series, que en un ejercicio de una sola serie no tiene otro sitio donde
 * guardarse. Detrás del último bloque no hay ninguno escrito: la pantalla no lo
 * enseña.
 *
 * El que vale es el que se descansó de verdad, si se apuntó, y si no, el
 * escrito.
 */
export function validar(
  e: EntrenoEnEdicion,
  ejercicios: ReadonlyMap<string, Ejercicio>,
  hoy: string,
): ResultadoDeValidar {
  const errores: string[] = [];
  /** Cada bloque que se guarda, y lo que se descansó de verdad detrás de él, o null si no se apuntó. */
  const guardados: { bloque: Bloque; descansadoMs: number | null }[] = [];
  let hechasSinNumeros = 0;
  const nombresDeBloques = nombresDeLosBloques(e, ejercicios);

  e.bloques.forEach((bloque, b) => {
    const ultimo = b === e.bloques.length - 1;
    if (bloque.tipo === 'carrera') {
      const leido = bloque.saltada ? null : leerCarrera(bloque, nombresDeBloques[b].alEmpezar, ultimo, errores);
      if (leido !== null) guardados.push({ bloque: leido, descansadoMs: null });
      return;
    }

    const nombres = bloque.ejercicioIds.map((id) => ejercicios.get(id)?.nombre ?? id);
    const cuales = nombresDeBloques[b].ejercicios;
    const superserie = bloque.ejercicioIds.length > 1;
    const delBloque = nombresDeBloques[b].alEmpezar;
    const entre = leerDescanso(
      bloque.descansoEntreSeries,
      `${delBloque}: el descanso entre ${superserie ? 'vueltas' : 'series'}`,
      errores,
    );
    const despues = ultimo ? null : leerDescanso(bloque.descansoDespues, `${delBloque}: el descanso antes del siguiente`, errores);

    // El orden es el sitio del ejercicio en la vuelta, aunque en una vuelta falte
    // la serie de antes. Un ejercicio sin nada en todo el bloque no ocupa sitio,
    // igual que una vuelta vacía no cuenta: así, al corregir, vuelve igual.
    const conAlgo = bloque.ejercicioIds.map((_, c) => bloque.vueltas.some((vuelta) => !quedaFuera(vuelta.series[c])));
    const ordenDe = (c: number) => conAlgo.slice(0, c + 1).filter(Boolean).length;
    const series: Serie[] = [];
    /** Lo que se descansó de verdad detrás de cada vuelta que se guarda, o null si no se apuntó. */
    const descansados: (number | null)[] = [];
    bloque.vueltas.forEach((vuelta, v) => {
      const donde = (c: number) => `${cuales[c]}, ${superserie ? 'vuelta' : 'serie'} ${v + 1}`;
      vuelta.series.forEach((serie, c) => {
        if (quedaFuera(serie)) {
          if (serie.hecha === null) return;
          hechasSinNumeros += 1;
          errores.push(`${donde(c)}: está marcada como hecha, pero no tiene números. Escríbelos o quita la marca.`);
          return;
        }
        const medido = leerSerie(serie, ejercicios.get(bloque.ejercicioIds[c]), nombres[c], donde(c), errores);
        series.push({
          id: serie.id,
          ronda: descansados.length + 1,
          orden: ordenDe(c),
          ejercicioId: bloque.ejercicioIds[c],
          ...medido,
          distanciaM: null,
          calorias: null,
          descansoMs: null,
          descansoEscritoMs: null,
        });
      });
      if (vuelta.series.every(quedaFuera)) return;
      // Su campo sale en la última serie de la vuelta, y el aviso la nombra a ella.
      const despuesDeLaVuelta = `${donde(vuelta.series.length - 1)}: el descanso de después`;
      descansados.push(leerDescanso(vuelta.descansoDeVerdad, despuesDeLaVuelta, errores));
    });
    if (descansados.length > 1000) errores.push(`${delBloque}: no caben más de 1000 ${superserie ? 'vueltas' : 'series'}.`);
    if (series.length > 0) {
      const descansadoMs = descansados[descansados.length - 1];
      guardados.push({
        bloque: {
          id: bloque.id,
          metrosCorridos: null,
          tiempoMs: null,
          descansoMs: descansadoMs ?? despues,
          descansoEscritoMs: despues,
          series: series.map((serie, i) => {
            if (i === series.length - 1) return { ...serie, descansoMs: null, descansoEscritoMs: entre };
            if (series[i + 1].ronda === serie.ronda) return { ...serie, descansoMs: 0, descansoEscritoMs: 0 };
            return { ...serie, descansoMs: descansados[serie.ronda - 1] ?? entre, descansoEscritoMs: entre };
          }),
        },
        descansadoMs,
      });
    }
  });

  // Detrás del último bloque que se guarda no hay otro: de lo previsto no queda nada.
  const bloques = guardados.map(({ bloque, descansadoMs }, i) =>
    i === guardados.length - 1 ? { ...bloque, descansoMs: descansadoMs, descansoEscritoMs: null } : bloque,
  );

  if (bloques.length === 0 && hechasSinNumeros === 0) errores.push('Apunta al menos una serie o una carrera.');
  if (bloques.length > 1000) errores.push('No caben más de 1000 ejercicios y carreras en un entreno.');
  if (e.fecha < '2000-01-01') errores.push('La fecha es anterior al año 2000.');
  if (e.fecha > hoy) errores.push('La fecha es de un día que todavía no ha llegado.');
  if (e.esfuerzo === null) errores.push('Falta el esfuerzo, del 1 al 10.');
  if (e.esfuerzo !== null && !(Number.isInteger(e.esfuerzo) && e.esfuerzo >= 1 && e.esfuerzo <= 10)) {
    errores.push('El esfuerzo va del 1 al 10.');
  }

  let duracionMs: number | null = null;
  if (e.duracionLeida !== null && e.minutos === e.duracionLeida.minutos) {
    // Al corregir, la duración que no se toca se queda como estaba, con sus milisegundos.
    duracionMs = e.duracionLeida.ms;
  } else if (e.minutos.trim() === '') {
    const medidos = minutosMedidos(e);
    if (medidos !== null && medidos >= MINUTOS_MEDIDOS_MINIMOS) {
      const total = medidos + carrerasFueraDeLoMedido(e);
      if (total > 2880) errores.push('La duración va de 1 minuto a 48 horas (2880 minutos).');
      else duracionMs = total * 60_000;
    } else {
      errores.push(
        medidos === null
          ? 'Falta la duración, en minutos.'
          : e.empezado === null
            ? `Falta la duración: las series marcadas como hechas solo cubren ${textoDeMinutos(medidos)}. Escríbela.`
            : `Falta la duración: desde que tocaste «Entrenar» hasta lo último que marcaste solo hay ${textoDeMinutos(medidos)}. Escríbela.`,
      );
    }
  } else {
    const escritos = leerEntero(e.minutos, 1, 2880);
    if (escritos === 'no se entiende') errores.push(`La duración «${e.minutos}» no se entiende: van minutos enteros.`);
    else if (escritos === 'fuera') errores.push('La duración va de 1 minuto a 48 horas (2880 minutos).');
    else if (escritos !== null) duracionMs = escritos * 60_000;
  }

  // Un entreno no dura menos que lo que se corrió en él. Si la duración es la medida, o la de uno guardado que no se ha tocado,
  // se deja un minuto por carrera, porque la persona redondea los de cada una: dos seguidas de 9:40, apuntadas como 10, son 20
  // minutos en un rato de 19.
  const carreras = e.bloques
    .flatMap((bloque) => (bloque.tipo === 'carrera' && !bloque.saltada ? [minutosDeCarrera(bloque)] : []))
    .filter((minutos) => minutos > 0);
  const corridos = carreras.reduce((suma, n) => suma + n, 0);
  const sinEscribirla = e.minutos.trim() === '' || e.minutos === e.duracionLeida?.minutos;
  const porRedondeo = sinEscribirla ? carreras.length : 0;
  if (duracionMs !== null && duracionMs < (corridos - porRedondeo) * 60_000) {
    errores.push(
      `La duración (${textoDeMinutos(Math.round(duracionMs / 60_000))}) es menor que ${carreras.length > 1 ? 'las carreras en cinta' : 'la carrera en cinta'} (${textoDeMinutos(corridos)}).`,
    );
  }

  if (errores.length > 0 || e.esfuerzo === null || duracionMs === null) {
    return { errores };
  }
  return {
    entreno: {
      id: e.id,
      disciplina: 'gimnasio',
      fecha: e.fecha,
      hora: e.hora,
      duracionMs,
      esfuerzo: e.esfuerzo,
      notas: e.notas.trim() === '' ? null : e.notas,
      bloques,
    },
  };
}

/** Lo medido en una serie con algo escrito, con sus avisos. «donde» dice qué serie es. */
function leerSerie(
  serie: SerieEnEdicion,
  ejercicio: Ejercicio | undefined,
  nombre: string,
  donde: string,
  errores: string[],
): Pick<Serie, 'repeticiones' | 'pesoG' | 'tiempoMs'> {
  const mide = (medida: Medida) => ejercicio?.mide.includes(medida) ?? false;
  const repeticiones = leerEntero(serie.repeticiones, 1, 10_000);
  const segundos = leerEntero(serie.segundos, 1, 86_400);
  const pesoG = serie.peso.trim() === '' ? null : textoAGramos(serie.peso);
  if (repeticiones === 'no se entiende') errores.push(`${donde}: las repeticiones «${serie.repeticiones}» no se entienden.`);
  if (repeticiones === 'fuera') errores.push(`${donde}: las repeticiones van de 1 a 10000.`);
  if (segundos === 'no se entiende') errores.push(`${donde}: los segundos «${serie.segundos}» no se entienden.`);
  if (segundos === 'fuera') errores.push(`${donde}: los segundos van de 1 a 86400.`);
  if (pesoG === null && serie.peso.trim() !== '') errores.push(`${donde}: el peso «${serie.peso}» no se entiende.`);
  if (pesoG === 0) errores.push(`${donde}: un peso de 0 se deja vacío.`);
  if (pesoG !== null && pesoG > PESO_MAXIMO_G) errores.push(`${donde}: el peso «${serie.peso}» pasa de 1000 kg.`);
  const reps = typeof repeticiones === 'number' ? repeticiones : null;
  const segs = typeof segundos === 'number' ? segundos : null;
  if (reps !== null && !mide('repeticiones')) errores.push(`${donde}: ${nombre} no lleva repeticiones.`);
  if (pesoG && !mide('peso')) errores.push(`${donde}: ${nombre} no lleva peso.`);
  if (segs !== null && !mide('tiempo')) errores.push(`${donde}: ${nombre} no lleva segundos.`);
  if (repeticiones === null && segundos === null) {
    errores.push(mide('tiempo') ? `${donde}: faltan los segundos.` : `${donde}: faltan las repeticiones.`);
  }
  return { repeticiones: reps, pesoG: pesoG || null, tiempoMs: segs === null ? null : segs * 1000 };
}

/**
 * Una carrera lista para guardar, con sus avisos, o null si está vacía y sin
 * marcar. La distancia es obligatoria, porque es lo que cuenta para las
 * zapatillas; los minutos, no. Una distancia de más de 100 km, o una carrera a
 * más de 30 km/h, es casi siempre una distancia escrita en metros, y contaría
 * entera para las zapatillas: se pide revisarla.
 */
function leerCarrera(bloque: BloqueDeCarrera, nombre: string, ultimo: boolean, errores: string[]): Bloque | null {
  const kilometros = bloque.kilometros.trim();
  if (carreraVaciaDeDatos(bloque) && bloque.hecha === null) {
    return null;
  }
  const metros = kilometros === '' ? null : textoAMetros(kilometros);
  // Un entero de 100 o más seguramente eran metros: se dice cuántos kilómetros son.
  const pista =
    /^[0-9]+$/.test(kilometros) && Number(kilometros) >= 100 ? `, y ${kilometros} m son ${metrosATexto(Number(kilometros))} km` : '';
  if (kilometros === '' && bloque.hecha !== null) {
    errores.push(`${nombre}: está marcada como hecha, pero no tiene distancia. Escríbela o quita la marca.`);
  } else if (kilometros === '') errores.push(`${nombre}: falta la distancia.`);
  else if (metros === null) errores.push(`${nombre}: la distancia «${bloque.kilometros}» no se entiende.`);
  else if (metros === 0) errores.push(`${nombre}: la distancia tiene que ser mayor que 0.`);
  else if (metros > MAXIMOS_DE_CARRERA.kilometros) errores.push(`${nombre}: ${kilometros} km no puede ser: la distancia va en kilómetros${pista}.`);
  const minutos = leerEntero(bloque.minutos, 1, MAXIMOS_DE_CARRERA.minutos);
  if (minutos === 'no se entiende') errores.push(`${nombre}: los minutos «${bloque.minutos}» no se entienden: van minutos enteros.`);
  if (minutos === 'fuera') errores.push(`${nombre}: los minutos van de 1 a 2880.`);
  if (typeof minutos === 'number' && metros !== null && metros > 0 && metros <= MAXIMOS_DE_CARRERA.kilometros) {
    const kmh = metros / 1000 / (minutos / 60);
    if (kmh > VELOCIDAD_MAXIMA_KMH) {
      errores.push(
        `${nombre}: ${metrosATexto(metros)} km en ${textoDeMinutos(minutos)} son ${Math.round(kmh)} km/h: revisa la distancia, que va en kilómetros${pista}, o los minutos.`,
      );
    }
  }
  const despues = ultimo ? null : leerDescanso(bloque.descansoDespues, `${nombre}: el descanso antes del siguiente`, errores);
  return {
    id: bloque.id,
    metrosCorridos: metros,
    tiempoMs: typeof minutos === 'number' ? minutos * 60_000 : null,
    descansoMs: despues,
    descansoEscritoMs: despues,
    series: [],
  };
}

/** Un descanso escrito en segundos, en milisegundos, o null si no se apuntó. «que» dice cuál es. */
function leerDescanso(texto: string, que: string, errores: string[]): number | null {
  const segundos = leerEntero(texto, 0, DESCANSO_MAXIMO_S);
  if (segundos === 'no se entiende') errores.push(`${que} «${texto}» no se entiende: van segundos.`);
  if (segundos === 'fuera') errores.push(`${que} pasa de un día (86400 segundos).`);
  return typeof segundos === 'number' ? segundos * 1000 : null;
}

/**
 * Un entero escrito entre dos límites: null si está vacío, «no se entiende» si
 * no es un entero y «fuera» si se sale de los límites.
 */
function leerEntero(texto: string, minimo: number, maximo: number): number | null | 'no se entiende' | 'fuera' {
  const limpio = texto.trim();
  if (limpio === '') {
    return null;
  }
  if (!/^[0-9]+$/.test(limpio)) {
    return 'no se entiende';
  }
  const n = Number(limpio);
  return n >= minimo && n <= maximo ? n : 'fuera';
}

const esTexto = (x: unknown): x is string => typeof x === 'string';
const esNumeroONulo = (x: unknown): x is number | null => x === null || (typeof x === 'number' && Number.isFinite(x));
/** Un campo de sí o no que un borrador de antes puede no llevar: si falta, es que no. */
const esSiONoOFalta = (x: unknown): x is boolean | undefined => x === undefined || typeof x === 'boolean';
/** Una hora que un borrador de antes puede no llevar. */
const esHoraOFalta = (x: unknown): x is number | null | undefined => x === undefined || esNumeroONulo(x);
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Un borrador guardado, de la forma de ahora o de las dos de antes, que se
 * convierten. Se reconstruye campo a campo en vez de fiarse del JSON: lo que no
 * casa lo descarta entero, para no abrir el editor con un entreno a medio leer.
 */
export function leerBorrador(valor: unknown): EntrenoEnEdicion | null {
  if (!esObjeto(valor)) return null;
  const b = valor;
  if (b.formato !== 1 && b.formato !== 2 && b.formato !== 3) return null;
  if (!esTexto(b.id) || !esNumeroONulo(b.selloLeido) || !esTexto(b.fecha) || !esFecha(b.fecha)) return null;
  if (!(b.hora === null || (esTexto(b.hora) && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(b.hora)))) return null;
  if (!esTexto(b.minutos) || !esTexto(b.notas) || !esNumeroONulo(b.esfuerzo)) return null;
  if (!Array.isArray(b.bloques)) return null;
  // Los borradores de antes no dicen si la fecha se eligió, ni llevan nada de «Entrenar».
  if (!esSiONoOFalta(b.fechaElegida) || !esHoraOFalta(b.horaElegida) || !esSiONoOFalta(b.deOtroDia) || !esHoraOFalta(b.empezado)) return null;
  let directo: Directo | null = null;
  if (b.directo !== undefined && b.directo !== null) {
    const d = b.directo;
    if (!esObjeto(d) || typeof d.desde !== 'number' || !Number.isFinite(d.desde)) return null;
    if (!(d.toca === null || esTexto(d.toca)) || typeof d.editada !== 'boolean') return null;
    directo = { desde: d.desde, toca: d.toca, editada: d.editada };
  }
  // Los de antes de corregir no llevan ni la duración ni la huella leídas.
  let duracionLeida: EntrenoEnEdicion['duracionLeida'] = null;
  if (b.duracionLeida !== undefined && b.duracionLeida !== null) {
    const d = b.duracionLeida;
    if (!esObjeto(d) || !esTexto(d.minutos) || typeof d.ms !== 'number' || !Number.isInteger(d.ms) || d.ms <= 0) return null;
    duracionLeida = { minutos: d.minutos, ms: d.ms };
  }
  if (b.huellaLeida !== undefined && b.huellaLeida !== null && !esTexto(b.huellaLeida)) return null;
  const huellaLeida = esTexto(b.huellaLeida) ? b.huellaLeida : null;
  const bloques: BloqueEnEdicion[] = [];
  for (const crudo of b.bloques) {
    const bloque = b.formato === 1 ? bloqueDeLaForma1(crudo) : bloqueGuardado(crudo, b.formato);
    if (bloque === null) return null;
    bloques.push(bloque);
  }
  return {
    formato: 3,
    id: b.id,
    selloLeido: b.selloLeido,
    fecha: b.fecha,
    hora: b.hora,
    fechaElegida: b.fechaElegida ?? false,
    horaElegida: b.horaElegida ?? null,
    deOtroDia: b.deOtroDia ?? false,
    empezado: b.empezado ?? null,
    directo,
    bloques,
    minutos: b.minutos,
    duracionLeida,
    huellaLeida,
    esfuerzo: b.esfuerzo,
    notas: b.notas,
  };
}

/**
 * El mismo entreno, para guardarlo aparte, como uno nuevo: con identificadores
 * nuevos, el suyo y los de todos sus bloques y series, porque los de antes
 * siguen siendo del otro en la base, aunque esté borrado.
 */
export function comoEntrenoNuevo(e: EntrenoEnEdicion, nuevoId: () => string): EntrenoEnEdicion {
  return {
    ...e,
    id: nuevoId(),
    selloLeido: null,
    huellaLeida: null,
    bloques: e.bloques.map((bloque): BloqueEnEdicion => {
      if (bloque.tipo === 'carrera') return { ...bloque, id: nuevoId() };
      const vueltas = bloque.vueltas.map((vuelta) => ({
        ...vuelta,
        series: vuelta.series.map((serie) => ({ ...serie, id: nuevoId() })),
      }));
      return { ...bloque, id: nuevoId(), vueltas };
    }),
  };
}

/** Unos milisegundos como segundos escritos, '' si no hay, o null si no son segundos enteros. */
function segundosExactos(ms: number | null): string | null {
  if (ms === null) return '';
  return ms % 1000 === 0 ? String(ms / 1000) : null;
}

/**
 * Un entreno de gimnasio guardado, en el editor para corregirlo, o null si
 * tiene algo que el editor no sabe enseñar sin perderlo al guardar: otra
 * disciplina, medidas que el gimnasio no apunta (distancia o calorías en una
 * serie), tiempos o descansos con fracciones de segundo, o de minuto en una
 * carrera, descansos que no siguen la forma del editor (el mismo escrito detrás
 * de cada vuelta, sin parar dentro de ella y, detrás de la última, el que vale
 * en el bloque), uno medido detrás de una carrera, o vueltas que no van seguidas
 * desde la 1. Todo lo que guarda este editor se puede corregir, también lo que
 * guardaba antes de la migración 2, cuando el descanso escrito no iba detrás de
 * la última vuelta. Las series no llevan su marca de hecha, que no se guarda, y
 * lo que no se hizo en una vuelta de una superserie sale como un hueco. Si un
 * sitio de la vuelta no tiene ninguna serie en todo el bloque, como lo guardaba
 * el editor del commit 2b con un ejercicio vacío en una superserie, ese ejercicio
 * no vuelve y los órdenes de los demás se cierran: lo apuntado es lo mismo.
 */
export function paraCorregir(guardado: EntrenoGuardado, nuevoId: () => string): EntrenoEnEdicion | null {
  if (guardado.disciplina !== 'gimnasio') {
    return null;
  }
  const bloques: BloqueEnEdicion[] = [];
  for (const [i, bloque] of guardado.bloques.entries()) {
    const despues = segundosExactos(bloque.descansoEscritoMs);
    const descansado = segundosExactos(descansoMedido(bloque));
    // El editor no enseña el descanso escrito de después del último bloque, y no
    // lo guarda; y con uno escrito, siempre hay uno que vale.
    const escritoEnElUltimo = i === guardado.bloques.length - 1 && bloque.descansoEscritoMs !== null;
    const escritoSinElQueVale = bloque.descansoEscritoMs !== null && bloque.descansoMs === null;
    if (despues === null || descansado === null || escritoEnElUltimo || escritoSinElQueVale) {
      return null;
    }
    if (bloque.metrosCorridos !== null) {
      // Detrás de una carrera, el editor no enseña lo que se descansó de verdad.
      if (bloque.series.length > 0 || descansado !== '' || (bloque.tiempoMs !== null && bloque.tiempoMs % 60_000 !== 0)) {
        return null;
      }
      bloques.push({
        tipo: 'carrera',
        id: bloque.id,
        kilometros: metrosATexto(bloque.metrosCorridos),
        minutos: bloque.tiempoMs === null ? '' : String(bloque.tiempoMs / 60_000),
        descansoDespues: despues,
        hecha: null,
        saltada: false,
      });
      continue;
    }
    const deEjercicios = ejerciciosParaCorregir(bloque, { despues, descansado }, nuevoId);
    if (deEjercicios === null) {
      return null;
    }
    bloques.push(deEjercicios);
  }
  const minutos = String(Math.max(1, Math.round(guardado.duracionMs / 60_000)));
  return {
    formato: 3,
    id: guardado.id,
    selloLeido: guardado.modificado,
    fecha: guardado.fecha,
    hora: guardado.hora,
    fechaElegida: true,
    horaElegida: null,
    deOtroDia: false,
    empezado: null,
    directo: null,
    bloques,
    minutos,
    duracionLeida: { minutos, ms: guardado.duracionMs },
    huellaLeida: huellaDelEntreno(guardado),
    esfuerzo: guardado.esfuerzo,
    notas: guardado.notas ?? '',
  };
}

/** Un bloque de ejercicios, para corregirlo. «despues» y «descansado» son el escrito y el medido de detrás del bloque. */
function ejerciciosParaCorregir(
  bloque: Bloque,
  { despues, descansado }: { despues: string; descansado: string },
  nuevoId: () => string,
): BloqueDeEjercicios | null {
  if (bloque.tiempoMs !== null || bloque.series.length === 0) {
    return null;
  }
  // Cada sitio de la vuelta es un ejercicio. Si en un sitio hay dos, no lo escribió el editor.
  const columnas: { orden: number; ejercicioId: string }[] = [];
  for (const serie of bloque.series) {
    const columna = columnas.find((c) => c.orden === serie.orden);
    if (columna === undefined) columnas.push({ orden: serie.orden, ejercicioId: serie.ejercicioId });
    else if (columna.ejercicioId !== serie.ejercicioId) return null;
  }
  columnas.sort((a, b) => a.orden - b.orden);
  const ordenadas = [...bloque.series].sort((a, b) => a.ronda - b.ronda || a.orden - b.orden);
  const rondas = [...new Set(ordenadas.map((serie) => serie.ronda))];
  // El editor numera las vueltas guardadas 1, 2, 3 y así, sin huecos.
  if (!rondas.every((ronda, i) => ronda === i + 1)) {
    return null;
  }
  const vueltas: VueltaEnEdicion[] = [];
  for (const ronda of rondas) {
    const series: SerieEnEdicion[] = [];
    // Lo que se descansó de verdad detrás de una vuelta va en su última serie y, detrás de la última
    // vuelta, en el bloque.
    let descansoDeVerdad: string | null = descansado;
    for (const columna of columnas) {
      const serie = ordenadas.find((s) => s.ronda === ronda && s.orden === columna.orden);
      if (serie === undefined) {
        series.push(huecoDe(nuevoId()));
        continue;
      }
      if (serie.distanciaM !== null || serie.calorias !== null || (serie.tiempoMs !== null && serie.tiempoMs % 1000 !== 0)) {
        return null;
      }
      series.push({
        id: serie.id,
        repeticiones: serie.repeticiones === null ? '' : String(serie.repeticiones),
        peso: serie.pesoG === null ? '' : gramosATexto(serie.pesoG),
        segundos: serie.tiempoMs === null ? '' : String(serie.tiempoMs / 1000),
        hecha: null,
        saltada: false,
      });
      if (ronda < rondas.length) descansoDeVerdad = segundosExactos(descansoMedido(serie));
    }
    if (descansoDeVerdad === null) {
      return null;
    }
    vueltas.push({ series, descansoDeVerdad });
  }
  // Los descansos tienen que ser los que escribe validar: 0 entre los ejercicios de una vuelta, el
  // mismo escrito detrás de cada una, con el que vale en todas menos en la última, y en esa ninguno,
  // porque va en el bloque. El escrito de la última vuelta falta en los entrenos de antes de la
  // migración 2: con una sola vuelta, se perdió.
  const finDeVuelta = (i: number) => ordenadas[i + 1]?.ronda !== ordenadas[i].ronda;
  const entreMs = ordenadas.find((_, i) => finDeVuelta(i))?.descansoEscritoMs ?? null;
  const entre = segundosExactos(entreMs);
  const comoElEditor = ordenadas.every((serie, i) => {
    if (i === ordenadas.length - 1) {
      return serie.descansoMs === null && (serie.descansoEscritoMs === entreMs || serie.descansoEscritoMs === null);
    }
    if (!finDeVuelta(i)) return serie.descansoMs === 0 && serie.descansoEscritoMs === 0;
    return serie.descansoEscritoMs === entreMs && (entreMs === null || serie.descansoMs !== null);
  });
  if (entre === null || !comoElEditor) {
    return null;
  }
  return {
    tipo: 'ejercicios',
    id: bloque.id,
    ejercicioIds: columnas.map((columna) => columna.ejercicioId),
    vueltas,
    descansoEntreSeries: entre,
    descansoDespues: despues,
    abierto: null,
  };
}

/** Las series de un borrador, o null si alguna no tiene su forma. Una marcada nunca está saltada. */
function seriesGuardadas(crudas: unknown[]): SerieEnEdicion[] | null {
  const series: SerieEnEdicion[] = [];
  for (const cruda of crudas) {
    if (!esObjeto(cruda) || !esTexto(cruda.id)) return null;
    if (!esTexto(cruda.repeticiones) || !esTexto(cruda.peso) || !esTexto(cruda.segundos)) return null;
    if (!esNumeroONulo(cruda.hecha) || !esSiONoOFalta(cruda.saltada)) return null;
    const { id, repeticiones, peso, segundos, hecha } = cruda;
    series.push({ id, repeticiones, peso, segundos, hecha, saltada: hecha === null && cruda.saltada === true });
  }
  return series;
}

/** Un bloque de la forma 1, que era siempre un ejercicio suelto con sus series. */
function bloqueDeLaForma1(crudo: unknown): BloqueDeEjercicios | null {
  if (!esObjeto(crudo) || !esTexto(crudo.id) || !esTexto(crudo.ejercicioId) || !Array.isArray(crudo.series)) return null;
  const series = seriesGuardadas(crudo.series);
  if (series === null) return null;
  return {
    tipo: 'ejercicios',
    id: crudo.id,
    ejercicioIds: [crudo.ejercicioId],
    vueltas: series.map((serie) => vueltaDe([serie])),
    descansoEntreSeries: '',
    descansoDespues: '',
    abierto: null,
  };
}

/**
 * Una vuelta de un borrador, con una serie de cada ejercicio, ni una más ni una
 * menos. En la forma 2 era solo la lista de sus series, sin su descanso.
 */
function vueltaGuardada(cruda: unknown, forma: 2 | 3, ejercicios: number): VueltaEnEdicion | null {
  const { series: crudas, descansoDeVerdad } = forma === 2 ? { series: cruda, descansoDeVerdad: '' } : esObjeto(cruda) ? cruda : {};
  if (!Array.isArray(crudas) || crudas.length !== ejercicios || !esTexto(descansoDeVerdad)) return null;
  const series = seriesGuardadas(crudas);
  return series === null ? null : { series, descansoDeVerdad };
}

/** Un bloque de la forma 2 o de la 3, que solo se diferencian en sus vueltas. */
function bloqueGuardado(crudo: unknown, forma: 2 | 3): BloqueEnEdicion | null {
  if (!esObjeto(crudo) || !esTexto(crudo.id) || !esTexto(crudo.descansoDespues)) return null;
  if (crudo.tipo === 'carrera') {
    const { id, kilometros, minutos, descansoDespues, hecha = null, saltada } = crudo;
    if (!esTexto(kilometros) || !esTexto(minutos) || !esNumeroONulo(hecha) || !esSiONoOFalta(saltada)) return null;
    return { tipo: 'carrera', id, kilometros, minutos, descansoDespues, hecha, saltada: hecha === null && saltada === true };
  }
  const { abierto = null } = crudo;
  if (crudo.tipo !== 'ejercicios' || !esTexto(crudo.descansoEntreSeries) || !(abierto === null || typeof abierto === 'boolean')) return null;
  if (!Array.isArray(crudo.ejercicioIds) || !Array.isArray(crudo.vueltas)) return null;
  const ejercicioIds = crudo.ejercicioIds.filter(esTexto);
  if (ejercicioIds.length === 0 || ejercicioIds.length !== crudo.ejercicioIds.length) return null;
  const vueltas: VueltaEnEdicion[] = [];
  for (const cruda of crudo.vueltas) {
    const vuelta = vueltaGuardada(cruda, forma, ejercicioIds.length);
    if (vuelta === null) return null;
    vueltas.push(vuelta);
  }
  return {
    tipo: 'ejercicios',
    id: crudo.id,
    ejercicioIds,
    vueltas,
    descansoEntreSeries: crudo.descansoEntreSeries,
    descansoDespues: crudo.descansoDespues,
    abierto,
  };
}

/** Las palabras del esfuerzo, por tramos, como en Quimera-web. */
export function palabraDelEsfuerzo(esfuerzo: number): string {
  if (esfuerzo <= 2) return 'muy suave';
  if (esfuerzo <= 4) return 'suave';
  if (esfuerzo <= 6) return 'moderado';
  if (esfuerzo <= 8) return 'duro';
  if (esfuerzo === 9) return 'muy duro';
  return 'máximo';
}
