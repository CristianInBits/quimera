import { fechaDeInstante, horaDeInstante } from '@/datos/fechas';

import {
  MAXIMO_MEDIDO_MS,
  anadirCarrera,
  anadirEjercicio,
  anadirVuelta,
  carreraVaciaDeDatos,
  desdeCuandoSeMide,
  minutosDeCarrera,
  quitarMarca,
  serieVaciaDeDatos,
  tieneMarcas,
  ultimaMarca,
  type BloqueDeEjercicios,
  type BloqueEnEdicion,
  type CampoDeSerie,
  type EntrenoEnEdicion,
  type NombreDeBloque,
  type SerieEnEdicion,
} from './editor';

// Las reglas de «Entrenar», que lleva el entreno serie a serie. Como las del
// editor, son funciones sin efectos: reciben el entreno y devuelven otro.
//
// El entreno va por pasos. Un paso es una vuelta de un ejercicio, que en uno
// suelto es una serie, o una carrera en cinta. Lo que no está marcado como hecho
// ni saltado falta, tenga números o no, porque en la lista se preparan.
//
// Primero se acaba el ejercicio en el que se está. Si al empezarlo tenía una
// sola serie, no se sabe cuántas se harán, y al acabar cada una elige la
// persona; si tenía varias, detrás viene lo primero que falte de la lista.

/** Sin haber hecho nada, el entreno deja de estar en marcha a la media hora de tocar «Entrenar»: se tocó en casa, al prepararlo. */
const MAXIMO_SIN_HACER_NADA_MS = 30 * 60_000;

/** Lo más que se espera, sin haber hecho nada, si lo que toca es una carrera, que no se marca hasta acabarla. */
const MAXIMO_CORRIENDO_MS = 2 * 3_600_000;

/** El sitio de un paso: el de su bloque en la lista y el de la vuelta en su bloque, que en una carrera es 0. */
type Sitio = { b: number; v: number };

/** Un paso del entreno: una vuelta de un bloque de ejercicios, o una carrera. */
export type Paso = Sitio & {
  /** Una serie de la vuelta, que es la primera que falta si falta alguna, o el bloque de la carrera. */
  id: string;
  /** Si está hecho: si tiene algo marcado y no le falta nada. */
  hecho: boolean;
  /** Si falta por hacer, entero o a medias. Lo que ni está hecho ni falta se ha saltado. */
  falta: boolean;
  /** Cuándo se marcó, o cuándo se marcó lo último de la vuelta, o null. */
  marcado: number | null;
};

/** Lo que tienen en común una serie y una carrera. */
type Marcable = { id: string; hecha: number | null; saltada: boolean };

const faltaPorHacer = (x: Marcable): boolean => x.hecha === null && !x.saltada;

/** Los pasos del entreno, en el orden de la lista. */
export function pasos(e: EntrenoEnEdicion): Paso[] {
  return e.bloques.flatMap((bloque, b): Paso[] => {
    const vueltas: Marcable[][] = bloque.tipo === 'carrera' ? [[bloque]] : bloque.vueltas.map((vuelta) => vuelta.series);
    return vueltas.map((series, v) => {
      const primera = series.find(faltaPorHacer);
      const marcas = series.flatMap((serie) => (serie.hecha === null ? [] : [serie.hecha]));
      return {
        id: (primera ?? series[0]).id,
        b,
        v,
        hecho: primera === undefined && marcas.length > 0,
        falta: primera !== undefined,
        marcado: marcas.length === 0 ? null : Math.max(...marcas),
      };
    });
  });
}

/** Los identificadores de un paso: los de las series de su vuelta, o el de la carrera. */
function idsDe(e: EntrenoEnEdicion, { b, v }: Sitio): string[] {
  const bloque = e.bloques[b];
  return bloque.tipo === 'carrera' ? [bloque.id] : bloque.vueltas[v].series.map((serie) => serie.id);
}

/** El paso de una serie o de una carrera, o null si ya no está. */
export function pasoDe(e: EntrenoEnEdicion, id: string | null): Paso | null {
  return pasos(e).find((p) => id !== null && idsDe(e, p).includes(id)) ?? null;
}

/** Lo que toca hacer, o null si no se está entrenando, si elige la persona o si ya no falta nada. */
export function loQueToca(e: EntrenoEnEdicion): Paso | null {
  const p = pasoDe(e, e.directo?.toca ?? null);
  return p !== null && p.falta ? p : null;
}

/** Lo último que se marcó, o null. */
export function loUltimo(e: EntrenoEnEdicion): Paso | null {
  let ultimo: Paso | null = null;
  for (const p of pasos(e)) {
    if (p.marcado !== null && p.marcado >= (ultimo?.marcado ?? -Infinity)) ultimo = p;
  }
  return ultimo;
}

/** Si no se sabe cuántas series se harán de un ejercicio ya empezado, porque al empezarlo tenía una sola. */
export function estaAbierto(bloque: BloqueEnEdicion): boolean {
  return bloque.tipo === 'ejercicios' && bloque.abierto === true && tieneMarcas(bloque);
}

/**
 * Lo que viene detrás de un sitio: lo que falte de su ejercicio, desde ahí hacia
 * abajo y luego desde arriba; si ese ejercicio está abierto, nada, porque elige
 * la persona; y si no, lo primero que falte de la lista.
 */
function loSiguiente(e: EntrenoEnEdicion, desde: Sitio | null): Paso | null {
  const faltan = pasos(e).filter((p) => p.falta);
  if (desde !== null) {
    const suyos = faltan.filter((p) => p.b === desde.b);
    if (suyos.length > 0) return suyos.find((p) => p.v > desde.v) ?? suyos[0];
    if (estaAbierto(e.bloques[desde.b])) return null;
  }
  return faltan[0] ?? null;
}

/** Desde dónde se mira lo que viene: desde donde se estaba, mientras a ese ejercicio le falte algo, y si no, desde lo último que se marcó. */
function desdeDonde(e: EntrenoEnEdicion, sitio: Sitio | null): Sitio | null {
  return sitio !== null && pasos(e).some((p) => p.b === sitio.b && p.falta) ? sitio : loUltimo(e);
}

/** Pone lo que toca. Los números que ha cambiado la persona solo cuentan mientras siga tocando lo mismo. */
function conLoQueToca(e: EntrenoEnEdicion, p: Paso | null): EntrenoEnEdicion {
  if (e.directo === null) return e;
  const tocaba = pasoDe(e, e.directo.toca);
  const esLoMismo = p !== null && tocaba !== null && tocaba.b === p.b && tocaba.v === p.v;
  return { ...e, directo: { ...e.directo, toca: p?.id ?? null, editada: e.directo.editada && esLoMismo } };
}

/** Cambia las series de un paso, o su carrera. */
function cambiarPaso(e: EntrenoEnEdicion, { b, v }: Sitio, cambio: <T extends Marcable>(x: T) => T): EntrenoEnEdicion {
  return {
    ...e,
    bloques: e.bloques.map((bloque, i) => {
      if (i !== b) return bloque;
      if (bloque.tipo === 'carrera') return cambio(bloque);
      return { ...bloque, vueltas: bloque.vueltas.map((vuelta, j) => (j === v ? { ...vuelta, series: vuelta.series.map((serie) => cambio(serie)) } : vuelta)) };
    }),
  };
}

/**
 * Cuándo se marcó lo último entrenando, o null si todavía no se ha hecho nada. La
 * carrera que se apunta en la lista lleva la hora en que se empezó, y sola no
 * dice que se esté entrenando: puede ser parte del plan.
 */
export function ultimaEntrenando(e: EntrenoEnEdicion): number | null {
  const ultima = ultimaMarca(e);
  return ultima !== null && e.empezado !== null && ultima <= e.empezado ? null : ultima;
}

/**
 * «Entrenar», o «Seguir entrenando» después de acabar. Si no se ha hecho nada, el
 * entreno empieza ahora, también uno preparado otro día, salvo que la persona
 * eligiera una hora de hoy que ya había pasado cuando la eligió; y la carrera que
 * se apuntó en la lista en un intento anterior vuelve a faltar, porque no se sabe
 * si se corrió o era parte del plan. En marcha no cambia nada.
 */
export function entrenar(e: EntrenoEnEdicion, ahora: number): EntrenoEnEdicion {
  if (e.directo !== null) return e;
  const sinEmpezar = ultimaEntrenando(e) === null;
  const [hoy, hora] = [fechaDeInstante(ahora), horaDeInstante(ahora)];
  const empezoAntes =
    e.fecha === hoy &&
    e.hora !== null &&
    e.horaElegida !== null &&
    `${hoy} ${e.hora}` <= `${fechaDeInstante(e.horaElegida)} ${horaDeInstante(e.horaElegida)}`;
  const x: EntrenoEnEdicion = {
    ...e,
    // La hora que pone «Entrenar» no la ha elegido nadie: si se vuelve a empezar, se pone otra.
    ...(sinEmpezar && !empezoAntes ? { fecha: hoy, hora, horaElegida: null } : {}),
    empezado: sinEmpezar ? ahora : e.empezado,
    bloques: sinEmpezar ? e.bloques.map((bloque) => (bloque.tipo === 'carrera' ? { ...bloque, hecha: null } : bloque)) : e.bloques,
    directo: { desde: ahora, toca: null, editada: false },
  };
  return conLoQueToca(x, loSiguiente(x, loUltimo(x)));
}

/**
 * Si se puede entrenar: no al corregir uno guardado, ni si la persona dijo que
 * era de un día ya pasado, ni si lo último se hizo hace más de cuatro horas. Lo
 * que está en marcha, o tiene algo hecho hace menos, se está haciendo ahora, diga
 * lo que diga el día.
 */
export function sePuedeEntrenar(e: EntrenoEnEdicion, ahora: number): boolean {
  if (e.selloLeido !== null) return false;
  if (e.directo !== null) return true;
  const ultima = ultimaEntrenando(e);
  return ultima === null ? !e.deOtroDia : ahora - ultima <= MAXIMO_MEDIDO_MS;
}

/**
 * Lo que se espera desde que se tocó «Entrenar» si no se ha hecho nada: media hora
 * o, si lo que toca es una carrera, los minutos que tenga escritos y media hora
 * más, hasta dos horas, que son también las que se esperan si no los tiene.
 */
function esperaSinHacerNada(e: EntrenoEnEdicion): number {
  const p = loQueToca(e);
  const bloque = p === null ? null : e.bloques[p.b];
  if (bloque?.tipo !== 'carrera') return MAXIMO_SIN_HACER_NADA_MS;
  const corriendo = (minutosDeCarrera(bloque) || Infinity) * 60_000;
  return Math.min(corriendo + MAXIMO_SIN_HACER_NADA_MS, MAXIMO_CORRIENDO_MS);
}

/**
 * Deja de estar en marcha lo que se quedó a medias: a las cuatro horas de lo
 * último que se hizo, o de «Seguir entrenando», y si no se ha hecho nada, antes.
 * Hay que llamarla al abrir el entreno y al volver a la app.
 */
export function alDia(e: EntrenoEnEdicion, ahora: number): EntrenoEnEdicion {
  if (e.directo === null) return e;
  const ultima = ultimaEntrenando(e);
  if (ultima !== null) return ahora - Math.max(e.directo.desde, ultima) > MAXIMO_MEDIDO_MS ? acabar(e) : e;
  return ahora - e.directo.desde > esperaSinHacerNada(e) ? { ...e, directo: null } : e;
}

/**
 * «Acabar»: el entreno deja de estar en marcha. Los números que se ven de lo que
 * tocaba se quedan apuntados, sin marcarlo: si la persona hizo esa serie y no
 * tocó «Serie hecha», al guardar se le pregunta.
 */
export function acabar(e: EntrenoEnEdicion): EntrenoEnEdicion {
  const p = loQueToca(e);
  return { ...(p === null ? e : conLosNumerosQueSeVen(e, p)), directo: null };
}

export type Numeros = Record<CampoDeSerie, string>;

const numerosDe = ({ repeticiones, peso, segundos }: SerieEnEdicion): Numeros => ({ repeticiones, peso, segundos });

/**
 * Los números con los que sale cada serie de una vuelta: los suyos o, si le falta
 * hacerse y no tiene ninguno, los de la última vuelta de antes que los tenga y no
 * se saltara. Esos no se apuntan en ella hasta marcarla, cambiar alguno o acabar.
 * Desde que la persona cambia alguno de lo que toca, salen los suyos aunque los
 * borre.
 */
export function numerosQueSeVen(e: EntrenoEnEdicion, { b, v }: Sitio): Numeros[] {
  const bloque = e.bloques[b];
  if (bloque.tipo === 'carrera') return [];
  const toca = loQueToca(e);
  const editada = toca !== null && toca.b === b && toca.v === v && e.directo?.editada === true;
  return bloque.vueltas[v].series.map((serie, c) => {
    if (editada || !faltaPorHacer(serie) || !serieVaciaDeDatos(serie)) return numerosDe(serie);
    const deAntes = bloque.vueltas
      .slice(0, v)
      .map((vuelta) => vuelta.series[c])
      .filter((otra) => !otra.saltada && !serieVaciaDeDatos(otra));
    return numerosDe(deAntes[deAntes.length - 1] ?? serie);
  });
}

/** Apunta en cada serie de una vuelta los números que se ven, que en lo marcado y lo saltado son los suyos. */
function conLosNumerosQueSeVen(e: EntrenoEnEdicion, p: Sitio): EntrenoEnEdicion {
  const vistos = numerosQueSeVen(e, p);
  const ids = idsDe(e, p);
  return cambiarPaso(e, p, (x) => ({ ...x, ...vistos[ids.indexOf(x.id)] }));
}

/** La persona cambia los números de lo que toca: se apuntan todos los que se ven, con ese cambio. */
export function cambiarLoQueToca(e: EntrenoEnEdicion, cambio: (e: EntrenoEnEdicion) => EntrenoEnEdicion): EntrenoEnEdicion {
  const p = loQueToca(e);
  if (e.directo === null || p === null) return e;
  return { ...cambio(conLosNumerosQueSeVen(e, p)), directo: { ...e.directo, editada: true } };
}

/**
 * «Serie hecha», «Vuelta hecha» o «Carrera hecha»: marca todo lo que faltaba de lo
 * que toca, a la misma hora y con los números que se ven, sin tocar lo que ya
 * estaba marcado ni lo saltado, y pasa a lo que viene.
 */
export function hecha(e: EntrenoEnEdicion, ahora: number): EntrenoEnEdicion {
  const p = loQueToca(e);
  if (p === null) return e;
  const conNumeros = conLosNumerosQueSeVen(e, p);
  const x: EntrenoEnEdicion = {
    ...conNumeros,
    bloques: conNumeros.bloques.map((bloque, b) =>
      b === p.b && bloque.tipo === 'ejercicios' ? { ...bloque, abierto: bloque.abierto ?? bloque.vueltas.length === 1 } : bloque,
    ),
  };
  const marcado = cambiarPaso(x, p, (y) => (faltaPorHacer(y) ? { ...y, hecha: ahora } : y));
  return conLoQueToca(marcado, loSiguiente(marcado, p));
}

/**
 * «Saltar»: lo que toca, o una sola de sus series, se queda en la lista sin
 * hacer y no vuelve a tocar solo. Si de la vuelta no queda nada por hacer, se
 * pasa a lo que viene.
 */
export function saltar(e: EntrenoEnEdicion, serieId?: string): EntrenoEnEdicion {
  const p = loQueToca(e);
  if (p === null) return e;
  const x = cambiarPaso(e, p, (y) => (faltaPorHacer(y) && (serieId === undefined || y.id === serieId) ? { ...y, saltada: true } : y));
  return conLoQueToca(x, loQueToca(x) ?? loSiguiente(x, desdeDonde(x, p)));
}

/**
 * «Saltar» en «Corregir»: de la vuelta que se acaba de marcar, uno de los
 * ejercicios no se hizo. La vuelta sigue hecha con los demás.
 */
export function saltarDeLoHecho(e: EntrenoEnEdicion, serieId: string): EntrenoEnEdicion {
  const p = pasoDe(e, serieId);
  if (p === null || e.bloques[p.b].tipo === 'carrera') return e;
  const sinMarca = quitarMarca(e, e.bloques[p.b].id, serieId);
  return ajustar(e, cambiarPaso(sinMarca, p, (y) => (y.id === serieId ? { ...y, saltada: true } : y)));
}

/**
 * «Hacer ahora», en la lista, y «Pasar a Remo con barra»: una serie o una carrera
 * pasa a ser lo que toca. Si estaba saltada, se recupera y, si se saltó la vuelta
 * entera, vuelven también las que se saltaron enteras detrás en ese ejercicio.
 */
export function hacerAhora(e: EntrenoEnEdicion, id: string): EntrenoEnEdicion {
  const p = pasoDe(e, id);
  if (e.directo === null || p === null) return e;
  const seSalto = ({ falta, hecho }: Paso) => !falta && !hecho;
  const vuelven = seSalto(p) ? pasos(e).filter((q) => q.b === p.b && q.v >= p.v && seSalto(q)) : [];
  let x = cambiarPaso(e, p, (y) => (y.id === id ? { ...y, saltada: false } : y));
  for (const q of vuelven) x = cambiarPaso(x, q, (y) => ({ ...y, saltada: false }));
  const ahora = pasoDe(x, id);
  return ahora?.falta ? conLoQueToca(x, ahora) : e;
}

/** «Empezar otra serie», «Empezar otra vuelta» y «Otra serie de Press banca»: una más de un ejercicio, que pasa a ser lo que toca. */
export function otraSerie(e: EntrenoEnEdicion, bloque: BloqueDeEjercicios, nuevoId: () => string): EntrenoEnEdicion {
  const ids = bloque.ejercicioIds.map(() => nuevoId());
  const x = anadirVuelta(e, bloque.id, ids);
  return conLoQueToca(x, pasoDe(x, ids[0]));
}

/** «Otro ejercicio»: uno al final de la lista, que pasa a ser lo que toca. */
export function otroEjercicio(
  e: EntrenoEnEdicion,
  ejercicioId: string,
  idDelBloque: string,
  idDeLaSerie: string,
): EntrenoEnEdicion {
  const x = anadirEjercicio(e, ejercicioId, idDelBloque, idDeLaSerie);
  return conLoQueToca(x, pasoDe(x, idDeLaSerie));
}

/** «Carrera en cinta», elegida en «Entrenar»: una al final de la lista, que pasa a ser lo que toca. */
export function otraCarrera(e: EntrenoEnEdicion, idDelBloque: string): EntrenoEnEdicion {
  const x = anadirCarrera(e, idDelBloque);
  return conLoQueToca(x, pasoDe(x, idDelBloque));
}

/** Si la carrera que se añada en la lista se da por corrida: si ya se ha tocado «Entrenar», aunque el entreno ya no esté en marcha. */
export const seDaPorCorrida = (e: EntrenoEnEdicion): boolean => e.directo !== null || e.empezado !== null;

/**
 * «Carrera en cinta», añadida en la lista. Si se da por corrida, nace marcada, a
 * la hora en que se empezó, y no cambia lo que toca. Si no, es parte del plan, y
 * se añade para hacerla.
 */
export function apuntarCarrera(e: EntrenoEnEdicion, idDelBloque: string): EntrenoEnEdicion {
  const x = anadirCarrera(e, idDelBloque);
  if (!seDaPorCorrida(e)) return x;
  const cuando = desdeCuandoSeMide(e) ?? e.directo?.desde ?? null;
  return cambiarPaso(x, { b: x.bloques.length - 1, v: 0 }, (y) => ({ ...y, hecha: cuando }));
}

/** El sitio en el que estaba lo que tocaba, en la lista de ahora, para seguir en su ejercicio aunque se haya quitado. */
function dondeEstaba(antes: EntrenoEnEdicion, e: EntrenoEnEdicion): Sitio | null {
  const p = pasoDe(antes, antes.directo?.toca ?? null);
  const b = p === null ? -1 : e.bloques.findIndex((bloque) => bloque.id === antes.bloques[p.b].id);
  return p === null || b === -1 ? null : { b, v: p.v - 1 };
}

/**
 * Vuelve a mirar lo que toca después de cambiar algo en la lista. Si lo último
 * que se hizo ya no está entero, porque se quitó la marca o se enlazó con otro
 * ejercicio, toca acabarlo; y si lo que tocaba ya no está o ya no falta, toca lo
 * que venga. La carrera que se apunta en la lista no es lo último que se hizo.
 */
export function ajustar(antes: EntrenoEnEdicion, e: EntrenoEnEdicion): EntrenoEnEdicion {
  if (e.directo === null) return e;
  const ultimo = ultimaEntrenando(antes) === null ? null : loUltimo(antes);
  if (ultimo?.hecho) {
    const aMedias = idsDe(antes, ultimo)
      .map((id) => pasoDe(e, id))
      .find((p) => p?.falta);
    if (aMedias) return conLoQueToca(e, aMedias);
  }
  return conLoQueToca(e, loQueToca(e) ?? loSiguiente(e, desdeDonde(e, dondeEstaba(antes, e))));
}

/** Lo que puede hacer la persona cuando no toca nada. */
export type Opcion =
  | { que: 'otra serie'; bloque: BloqueDeEjercicios }
  | { que: 'pasar a'; paso: Paso }
  | { que: 'otro ejercicio' }
  | { que: 'acabar' };

/**
 * Los botones de cuando no toca nada: el grande, y los que van encima. Con el
 * ejercicio abierto elige la persona: otra serie, u otra cosa. Si no falta nada,
 * el entreno está entero y lo grande es acabar, menos si todavía no se ha hecho
 * ninguna serie, como después de calentar en la cinta. Si falta algo y el
 * ejercicio no está abierto, tendría que tocar solo: solo pasa si el reloj del
 * móvil se atrasa a mitad, y entonces se ofrece pasar a lo que falte.
 */
export function opciones(e: EntrenoEnEdicion): { grande: Opcion; otras: Opcion[] } {
  const ultimo = loUltimo(e);
  const bloque = ultimo === null ? null : e.bloques[ultimo.b];
  const falta = pasos(e).find((p) => p.falta);
  const otra: Opcion[] = bloque?.tipo === 'ejercicios' ? [{ que: 'otra serie', bloque }] : [];
  const pasar: Opcion = falta === undefined ? { que: 'otro ejercicio' } : { que: 'pasar a', paso: falta };
  if (bloque !== null && estaAbierto(bloque)) return { grande: otra[0], otras: [pasar] };
  if (falta !== undefined) return { grande: pasar, otras: [{ que: 'otro ejercicio' }] };
  const algunaSerie = e.bloques.some((x) => x.tipo === 'ejercicios' && tieneMarcas(x));
  if (!algunaSerie) return { grande: { que: 'otro ejercicio' }, otras: [] };
  return { grande: { que: 'acabar' }, otras: [{ que: 'otro ejercicio' }, ...otra] };
}

/** «Serie 2 de 3», o «Vuelta 2 de 3» en una superserie. Sin el total si no se sabe cuántas serán, o si solo hay una. */
export function cualEs(bloque: BloqueDeEjercicios, v: number): string {
  const cual = `${bloque.ejercicioIds.length > 1 ? 'Vuelta' : 'Serie'} ${v + 1}`;
  return estaAbierto(bloque) || bloque.vueltas.length === 1 ? cual : `${cual} de ${bloque.vueltas.length}`;
}

/**
 * Lo que tiene números y ni se marcó ni se saltó en un entreno con algo marcado,
 * dicho para la persona: «Press banca, serie 3», «Carrera en cinta». Al guardar
 * se pregunta si también se hizo.
 */
export function sinMarcar(e: EntrenoEnEdicion, nombres: NombreDeBloque[]): string[] {
  if (ultimaMarca(e) === null) return [];
  return e.bloques.flatMap((bloque, b) => {
    if (bloque.tipo === 'carrera') {
      return faltaPorHacer(bloque) && !carreraVaciaDeDatos(bloque) ? [nombres[b].alEmpezar] : [];
    }
    const que = bloque.ejercicioIds.length > 1 ? 'vuelta' : 'serie';
    return bloque.vueltas.flatMap(({ series }, v) =>
      series.flatMap((serie, c) =>
        faltaPorHacer(serie) && !serieVaciaDeDatos(serie) ? [`${nombres[b].ejercicios[c]}, ${que} ${v + 1}`] : [],
      ),
    );
  });
}

/** El entreno sin lo que se quedó sin marcar, si hay algo marcado: se da por saltado, y no se guarda. */
export function sinLoQueNoSeMarco(e: EntrenoEnEdicion): EntrenoEnEdicion {
  if (ultimaMarca(e) === null) return e;
  return pasos(e).reduce((x, p) => cambiarPaso(x, p, (y) => (faltaPorHacer(y) ? { ...y, saltada: true } : y)), e);
}
