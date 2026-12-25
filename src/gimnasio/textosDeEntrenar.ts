import type { Ejercicio } from '@/datos/ejercicios';
import { conMayuscula, deQueDia } from '@/datos/fechas';
import { resumenDelContenido } from '@/historial/textos';

import {
  cualEs,
  loQueToca,
  loUltimo,
  opciones,
  pasoDe,
  sePuedeEntrenar,
  sinLoQueNoSeMarco,
  sinMarcar,
  ultimaEntrenando,
  type Opcion,
  type Paso,
} from './directo';
import {
  MAXIMO_MEDIDO_MS,
  MINUTOS_MEDIDOS_MINIMOS,
  carrerasDeLaDuracion,
  desdeCuandoSeMide,
  hayHechoSinNumeros,
  minutosMedidos,
  nombresDeLosBloques,
  textoDeMinutos,
  tieneNumeros,
  ultimaMarca,
  validar,
  type BloqueDeCarrera,
  type BloqueDeEjercicios,
  type BloqueEnEdicion,
  type EntrenoEnEdicion,
  type NombreDeBloque,
} from './editor';

// Lo que dicen «Entrenar», la lista mientras se entrena y la página de Gimnasio.
// Como las reglas, son funciones sin efectos: reciben el entreno y devuelven el texto.

/** Lo que dicen «Entrenar» y la lista mientras el móvil no deje guardar el borrador. */
export const SIN_BORRADOR = 'No se ha podido guardar el borrador: si cierras la app, se perderá lo último.';

/** «serie» o, en una superserie, «vuelta». */
const comoSeLlama = (bloque: BloqueDeEjercicios) => (bloque.ejercicioIds.length > 1 ? 'vuelta' : 'serie');

/** «Press banca, serie 2 de 3», «La superserie de Press banca y Remo con barra, vuelta 1 de 3» o «Carrera en cinta». */
export function queEs(e: EntrenoEnEdicion, nombres: NombreDeBloque[], { b, v }: Pick<Paso, 'b' | 'v'>): string {
  const bloque = e.bloques[b];
  if (bloque.tipo === 'carrera') return nombres[b].alEmpezar;
  return `${nombres[b].alEmpezar}, ${cualEs(bloque, v).toLowerCase()}`;
}

/** Lo que dice el lector de pantalla al cambiar lo que sale: lo que toca o, si no toca nada, que hay que elegir. */
export function loQueSale(e: EntrenoEnEdicion, nombres: NombreDeBloque[]): string {
  const p = loQueToca(e);
  if (p !== null) return `${queEs(e, nombres, p)}.`;
  return opciones(e).grande.que === 'acabar' ? 'No queda nada por hacer.' : 'Elige qué haces ahora.';
}

/** Lo que pone el botón grande de lo que toca: «Serie hecha», «Vuelta hecha» o «Carrera hecha». */
export function textoDeHecha(bloque: BloqueEnEdicion): string {
  return `${conMayuscula(bloque.tipo === 'carrera' ? 'carrera' : comoSeLlama(bloque))} hecha`;
}

/** El aviso al marcar lo que toca: «Serie 2 hecha», «Vuelta 2 hecha» o «Carrera en cinta hecha». */
export function avisoDeHecha(e: EntrenoEnEdicion, nombres: NombreDeBloque[], { b, v }: Paso): string {
  const bloque = e.bloques[b];
  return bloque.tipo === 'carrera' ? `${nombres[b].alEmpezar} hecha` : `${conMayuscula(comoSeLlama(bloque))} ${v + 1} hecha`;
}

/**
 * El aviso al saltar: «Serie 3 saltada: no se guardará» o, si es uno de los
 * ejercicios de una vuelta, «Has saltado Press banca en la vuelta 2: no se guardará».
 */
export function avisoDeSaltar(e: EntrenoEnEdicion, nombres: NombreDeBloque[], { b, v }: Paso, serieId: string): string {
  const bloque = e.bloques[b];
  if (bloque.tipo === 'carrera') return `${nombres[b].alEmpezar} saltada: no se guardará`;
  if (bloque.ejercicioIds.length === 1) return `Serie ${v + 1} saltada: no se guardará`;
  const c = bloque.vueltas[v].series.findIndex((serie) => serie.id === serieId);
  return `Has saltado ${nombres[b].ejercicios[c]} en la vuelta ${v + 1}: no se guardará`;
}

/** El aviso al añadir una serie o una vuelta más: «Serie 4 añadida». */
export function avisoDeOtra(bloque: BloqueDeEjercicios): string {
  return `${conMayuscula(comoSeLlama(bloque))} ${bloque.vueltas.length + 1} añadida`;
}

/**
 * El aviso al pasar a otra serie o a otro ejercicio con «Hacer ahora», o null si
 * ya era lo que tocaba y no hay nada que deshacer.
 */
export function avisoDeHacerAhora(e: EntrenoEnEdicion, id: string): string | null {
  const p = pasoDe(e, id);
  const toca = loQueToca(e);
  if (p === null || (toca !== null && toca.b === p.b && toca.v === p.v)) return null;
  const bloque = e.bloques[p.b];
  const enElMismo = (toca ?? loUltimo(e))?.b === p.b;
  return enElMismo && bloque.tipo === 'ejercicios' ? `Has cambiado de ${comoSeLlama(bloque)}` : 'Has cambiado de ejercicio';
}

/** Lo que pone el botón de cada cosa que se puede hacer cuando no toca nada. El grande dice «Empezar otra serie», sin decir de qué. */
export function textoDeOpcion(
  opcion: Opcion,
  esElGrande: boolean,
  e: EntrenoEnEdicion,
  nombres: NombreDeBloque[],
): string {
  switch (opcion.que) {
    case 'otra serie': {
      const otra = `otra ${comoSeLlama(opcion.bloque)}`;
      if (esElGrande) return `Empezar ${otra}`;
      return `${conMayuscula(otra)} de ${nombres[e.bloques.indexOf(opcion.bloque)].ejercicios.join(' + ')}`;
    }
    case 'pasar a': {
      const { enFrase, ejercicios } = nombres[opcion.paso.b];
      return `Pasar a ${ejercicios.length === 0 ? enFrase : ejercicios.join(' + ')}`;
    }
    case 'otro ejercicio':
      return 'Otro ejercicio';
    case 'acabar':
      return 'Acabar el entreno';
  }
}

/** Lo que se corrió: «2,5 km en 20 minutos», «2,5 km», «20 minutos» o «Sin apuntar». */
export function resumenDeCarrera({ kilometros, minutos }: Pick<BloqueDeCarrera, 'kilometros' | 'minutos'>): string {
  const distancia = kilometros.trim() === '' ? null : `${kilometros.trim()} km`;
  const tiempo = minutos.trim() === '' ? null : textoDelTiempo(minutos.trim());
  if (distancia !== null && tiempo !== null) return `${distancia} en ${tiempo}`;
  return distancia ?? tiempo ?? 'Sin apuntar';
}

/** «20 minutos», o lo escrito y «minutos» si no es un número. */
function textoDelTiempo(minutos: string): string {
  return `${minutos} ${Number(minutos) === 1 ? 'minuto' : 'minutos'}`;
}

/** Los minutos que se llevan entrenando, para la cabecera: desde donde se mide la duración. */
export function minutosEntrenando(e: EntrenoEnEdicion, ahora: number): number {
  const desde = desdeCuandoSeMide(e) ?? e.directo?.desde ?? ahora;
  return Math.max(0, Math.floor((ahora - desde) / 60_000));
}

/**
 * Lo que se sabe de la duración: los minutos medidos y los de carrera, fuera y
 * dentro. Si se ha tocado «Entrenar», lo que sigue sin marcar no cuenta, porque
 * todavía no se ha hecho: si al guardar la persona dice que sí, se suma entonces.
 */
function loMedido(e: EntrenoEnEdicion) {
  const hecho = e.empezado === null ? e : sinLoQueNoSeMarco(e);
  return { medidos: minutosMedidos(hecho), ...carrerasDeLaDuracion(hecho) };
}

/** Los minutos que se ponen solos en la duración, o null si no hay nada que medir o son muy pocos. */
export function duracionMedida(e: EntrenoEnEdicion): number | null {
  const { medidos, fuera } = loMedido(e);
  return medidos === null || medidos < MINUTOS_MEDIDOS_MINIMOS ? null : medidos + fuera;
}

/** Si desde donde se mide hasta lo último que se marcó hay demasiado rato para que sea un entreno seguido. */
function pasaDelMaximo(e: EntrenoEnEdicion): boolean {
  const desde = desdeCuandoSeMide(e);
  const hasta = ultimaMarca(e);
  return desde !== null && hasta !== null && hasta - desde > MAXIMO_MEDIDO_MS;
}

/**
 * De dónde sale la duración, debajo de su campo. «conEntrenar» es si se ve el
 * botón «Entrenar» o «Seguir entrenando».
 */
export function explicacionDeLaDuracion(e: EntrenoEnEdicion, conEntrenar: boolean): string {
  if (e.minutos.trim() !== '') return e.minutos === e.duracionLeida?.minutos ? 'La que está guardada.' : 'La que has escrito.';
  const { medidos, fuera, dentro } = loMedido(e);
  if (medidos === null || medidos < MINUTOS_MEDIDOS_MINIMOS) {
    if (pasaDelMaximo(e)) {
      const maximo = `más de ${MAXIMO_MEDIDO_MS / 3_600_000} horas: escribe la duración.`;
      return e.empezado === null
        ? `Las series marcadas cubren ${maximo}`
        : `Desde que tocaste «Entrenar» hasta lo último que marcaste hay ${maximo}`;
    }
    if (e.directo !== null) return 'Se mide sola mientras entrenas. También puedes escribirla.';
    if (medidos === null) {
      return conEntrenar && ultimaEntrenando(e) === null ? 'Escríbela, o toca «Entrenar» y se medirá sola.' : 'Escríbela.';
    }
    return e.empezado === null
      ? `Las series marcadas solo cubren ${textoDeMinutos(medidos)}: escribe la duración.`
      : `Desde que tocaste «Entrenar» hasta lo último que marcaste solo hay ${textoDeMinutos(medidos)}: escribe la duración.`;
  }
  const total = textoDeMinutos(medidos + fuera);
  // De la que se apunta en la lista no se sabe cuándo se corrió. Si se ha dado por corrida dentro, se dice, porque no siempre es así.
  const van = dentro > 0 ? `, con ${textoDeMinutos(dentro)} de carrera en cinta dentro` : '';
  // Lo que se corrió fuera de lo medido, como el calentamiento antes de tocar «Entrenar», se suma. De una carrera que empezó
  // antes y acabó después, solo se suma lo de antes: por eso se dice que son más, y no que se corrió eso.
  const sumados = fuera > 0 ? `, y ${fuera} más de carrera en cinta` : '';
  if (e.empezado === null) {
    // Un entreno de antes de que existiera «Entrenar»: de la primera marca a la última.
    return `${total}${sumados && `: ${medidos}`} entre la primera serie hecha y la última${van}${sumados}. Si fue más, escríbelo.`;
  }
  return `${total}${sumados ? `: ${medidos}` : ','} desde que tocaste «Entrenar» hasta lo último que marcaste${van}${sumados}. Si no fue así, escríbelo.`;
}

/** Si ya se ha hecho algo y el entreno no está en marcha. */
export const estaAcabado = (e: EntrenoEnEdicion): boolean => e.directo === null && ultimaEntrenando(e) !== null;

/** Si lleva lo que se apunta al final: el esfuerzo o la duración. */
const llevaElFinal = (e: EntrenoEnEdicion): boolean => e.esfuerzo !== null || e.minutos.trim() !== '';

/**
 * Si lo que queda es guardarlo: está acabado, o se ha apuntado en la lista como uno ya hecho, con lo
 * del final y con números o algo marcado, como la carrera que se añade ya corrida. Con solo lo del
 * final se está preparando: se ha escrito lo que durará o se ha tocado el esfuerzo sin querer.
 */
export const quedaGuardarlo = (e: EntrenoEnEdicion): boolean =>
  estaAcabado(e) || (e.directo === null && llevaElFinal(e) && (tieneNumeros(e) || ultimaMarca(e) !== null));

/** Lo que pone el botón que abre «Entrenar», en la lista y en la página de Gimnasio. */
export function textoDeEntrenar(e: EntrenoEnEdicion): string {
  return e.directo !== null || estaAcabado(e) ? 'Seguir entrenando' : 'Entrenar';
}

/** Los ejercicios de un entreno a medias, cada uno una vez: «Carrera en cinta, Press banca y 3 más». */
export function ejerciciosQueLleva(e: EntrenoEnEdicion, ejercicios: ReadonlyMap<string, Ejercicio>): string {
  const nombres = e.bloques.flatMap((bloque) =>
    bloque.tipo === 'carrera' ? ['Carrera en cinta'] : bloque.ejercicioIds.map((id) => ejercicios.get(id)?.nombre ?? id),
  );
  return resumenDelContenido([...new Set(nombres)], 0) ?? 'Todavía sin ejercicios';
}

/** Lo que pone en el sitio del botón «Entrenar» si lo último se marcó hace más de cuatro horas. */
export function yaNoSeEntrena(e: EntrenoEnEdicion, hoy: string): string {
  return `Este entreno es ${deQueDia(e.fecha, hoy)}. Guárdalo o descártalo para empezar otro.`;
}

/** Lo primero que se dice al guardar una lista que parece que todavía no se ha hecho. */
const TODAVIA_NO = 'Si todavía no lo has hecho, no hace falta guardarlo: se queda aquí hasta que toques «Entrenar».';

/** Lo que pasa al tocar «Guardar»: se dice lo que falta, se pregunta algo, o se guarda ya. */
export type AntesDeGuardar =
  | { que: 'decir lo que falta'; errores: string[] }
  | { que: 'preguntar por lo que no se marcó'; cuales: string[] }
  | { que: 'preguntar el día' }
  | { que: 'guardar' };

/**
 * Qué hacer al tocar «Guardar». Si hay algo marcado y quedan series o carreras
 * con números y sin marcar, se comprueba primero el entreno sin ellas, para
 * decir ya lo que falte sin pedir números de lo que no se hizo, y luego se
 * pregunta si también se hicieron. Y una lista de otro día en la que no se ha
 * hecho nada entrenando tiene la fecha de cuando se preparó: se pregunta cuándo
 * se hizo. Al corregir uno guardado no se pregunta nada: lo que tiene se hizo ese
 * día. «preguntadas» es si ya se ha preguntado por las series sin marcar.
 */
export function antesDeGuardar(
  e: EntrenoEnEdicion,
  ejercicios: ReadonlyMap<string, Ejercicio>,
  hoy: string,
  ahora: number,
  preguntadas = false,
): AntesDeGuardar {
  const sinHacer = ultimaEntrenando(e) === null;
  const cuales = e.selloLeido === null && !preguntadas ? sinMarcar(e, nombresDeLosBloques(e, ejercicios)) : [];
  const { errores } = validar(cuales.length > 0 ? sinLoQueNoSeMarco(e) : e, ejercicios, hoy);
  if (errores !== undefined) {
    // Si ya se dice que algo está marcado como hecho y le faltan los números, las dos frases se contradirían.
    const pareceSinHacer =
      e.bloques.length > 0 && !quedaGuardarlo(e) && !hayHechoSinNumeros(e) && sePuedeEntrenar(e, ahora);
    return { que: 'decir lo que falta', errores: pareceSinHacer ? [TODAVIA_NO, ...errores] : errores };
  }
  if (cuales.length > 0) return { que: 'preguntar por lo que no se marcó', cuales };
  if (sinHacer && e.selloLeido === null && !e.deOtroDia && e.fecha !== hoy) return { que: 'preguntar el día' };
  return { que: 'guardar' };
}
