import type { Ejercicio } from '@/datos/ejercicios';
import { acabar, apuntarCarrera, entrenar, hacerAhora, hecha, loQueToca, opciones, saltar, sinLoQueNoSeMarco } from '@/gimnasio/directo';
import {
  anadirCarrera,
  anadirEjercicio,
  anadirVuelta,
  cambiarCarrera,
  cambiarEntreno,
  cambiarSerie,
  enlazar,
  entrenoNuevo,
  nombresDeLosBloques,
  quitarMarcaDeCarrera,
  type BloqueDeEjercicios,
  type EntrenoEnEdicion,
} from '@/gimnasio/editor';
import {
  antesDeGuardar,
  avisoDeHacerAhora,
  avisoDeHecha,
  avisoDeOtra,
  avisoDeSaltar,
  duracionMedida,
  ejerciciosQueLleva,
  estaAcabado,
  explicacionDeLaDuracion,
  loQueSale,
  minutosEntrenando,
  quedaGuardarlo,
  queEs,
  resumenDeCarrera,
  textoDeEntrenar,
  textoDeHecha,
  textoDeOpcion,
  yaNoSeEntrena,
} from '@/gimnasio/textosDeEntrenar';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** El 15 de noviembre de 2026 a las 18:05, un domingo. */
const LAS_SEIS = new Date(2026, 10, 15, 18, 5);
const AHORA = LAS_SEIS.getTime();
const HOY = '2026-11-15';

const ejercicio = (id: string, nombre: string): Ejercicio => ({
  id,
  nombre,
  grupo: 'pecho',
  mide: ['peso', 'repeticiones'],
  porMancuerna: false,
});
const EJERCICIOS = new Map([ejercicio('press', 'Press banca'), ejercicio('remo', 'Remo con barra')].map((e) => [e.id, e]));
const nombresDe = (e: EntrenoEnEdicion) => nombresDeLosBloques(e, EJERCICIOS);

let n = 0;
const nuevoId = () => `x${(n += 1)}`;

/** Un entreno con estos ejercicios y sus series, y con «cinta» para una carrera. Los bloques se llaman b0, b1… y las series, b0-0, b0-1… */
function lista(...bloques: ('cinta' | [ejercicioId: string, series: number])[]): EntrenoEnEdicion {
  return bloques.reduce<EntrenoEnEdicion>((e, bloque, i) => {
    if (bloque === 'cinta') return anadirCarrera(e, `b${i}`);
    const [ejercicioId, series] = bloque;
    let x = anadirEjercicio(e, ejercicioId, `b${i}`, `b${i}-0`);
    for (let s = 1; s < series; s += 1) x = anadirVuelta(x, `b${i}`, [`b${i}-${s}`]);
    return x;
  }, entrenoNuevo(() => 'entreno', LAS_SEIS));
}
/** Los mismos dos ejercicios, enlazados en una superserie de dos vueltas: b0-0 con b1-0, y b0-1 con b1-1. */
const superserie = () => enlazar(lista(['press', 2], ['remo', 2]), 'b0', nuevoId);
const bloque = (e: EntrenoEnEdicion, b: number) => e.bloques[b] as BloqueDeEjercicios;
/** Lo que toca, que tiene que haber algo. */
const toca = (e: EntrenoEnEdicion) => {
  const p = loQueToca(e);
  if (p === null) throw new Error('No toca nada');
  return p;
};

describe('Los textos de «Entrenar»', () => {
  beforeEach(() => {
    n = 0;
  });

  it('lo que toca se dice con su ejercicio y cuál es, y el total solo si se sabe', () => {
    const varias = entrenar(lista(['press', 3], 'cinta'), AHORA);
    expect(queEs(varias, nombresDe(varias), toca(varias))).toBe('Press banca, serie 1 de 3');
    expect(queEs(varias, nombresDe(varias), { b: 1, v: 0 })).toBe('Carrera en cinta');
    const una = entrenar(lista(['press', 1]), AHORA);
    expect(queEs(una, nombresDe(una), toca(una))).toBe('Press banca, serie 1');
    const dos = entrenar(superserie(), AHORA);
    expect(queEs(dos, nombresDe(dos), toca(dos))).toBe('La superserie de Press banca y Remo con barra, vuelta 1 de 2');
    // Con el mismo ejercicio dos veces, se nombra con su ordinal.
    const repetido = entrenar(lista(['press', 1], ['press', 1]), AHORA);
    expect(queEs(repetido, nombresDe(repetido), { b: 1, v: 0 })).toBe('Press banca (el 2.º), serie 1');
  });

  it('el lector de pantalla dice lo que toca, que hay que elegir o que ya no queda nada', () => {
    const una = entrenar(lista(['press', 1]), AHORA);
    expect(loQueSale(una, nombresDe(una))).toBe('Press banca, serie 1.');
    const elegir = hecha(una, AHORA + MINUTO);
    expect(loQueSale(elegir, nombresDe(elegir))).toBe('Elige qué haces ahora.');
    const entero = hecha(hecha(entrenar(lista(['press', 2]), AHORA), AHORA + MINUTO), AHORA + 2 * MINUTO);
    expect(loQueSale(entero, nombresDe(entero))).toBe('No queda nada por hacer.');
    // Después de solo calentar falta el entreno: se elige un ejercicio.
    const calentado = hecha(entrenar(lista('cinta'), AHORA), AHORA + MINUTO);
    expect(loQueSale(calentado, nombresDe(calentado))).toBe('Elige qué haces ahora.');
  });

  it('el botón grande y su aviso hablan de la serie, de la vuelta o de la carrera', () => {
    const e = entrenar(lista(['press', 3], 'cinta'), AHORA);
    expect(textoDeHecha(e.bloques[0])).toBe('Serie hecha');
    expect(textoDeHecha(e.bloques[1])).toBe('Carrera hecha');
    expect(textoDeHecha(superserie().bloques[0])).toBe('Vuelta hecha');
    expect(avisoDeHecha(e, nombresDe(e), toca(e))).toBe('Serie 1 hecha');
    const segunda = hecha(e, AHORA);
    expect(avisoDeHecha(segunda, nombresDe(segunda), toca(segunda))).toBe('Serie 2 hecha');
    const cinta = hacerAhora(e, 'b1');
    expect(avisoDeHecha(cinta, nombresDe(cinta), toca(cinta))).toBe('Carrera en cinta hecha');
    const dos = entrenar(superserie(), AHORA);
    expect(avisoDeHecha(dos, nombresDe(dos), toca(dos))).toBe('Vuelta 1 hecha');
  });

  it('al saltar se dice qué, y que no se guardará', () => {
    const e = entrenar(lista(['press', 3], 'cinta'), AHORA);
    expect(avisoDeSaltar(e, nombresDe(e), toca(e), 'b0-0')).toBe('Serie 1 saltada: no se guardará');
    const cinta = hacerAhora(e, 'b1');
    expect(avisoDeSaltar(cinta, nombresDe(cinta), toca(cinta), 'b1')).toBe('Carrera en cinta saltada: no se guardará');
    const dos = hecha(entrenar(superserie(), AHORA), AHORA);
    expect(avisoDeSaltar(dos, nombresDe(dos), toca(dos), 'b0-1')).toBe('Has saltado Press banca en la vuelta 2: no se guardará');
    expect(avisoDeSaltar(dos, nombresDe(dos), toca(dos), 'b1-1')).toBe('Has saltado Remo con barra en la vuelta 2: no se guardará');
  });

  it('al añadir una más se dice cuál es', () => {
    expect(avisoDeOtra(bloque(lista(['press', 3]), 0))).toBe('Serie 4 añadida');
    expect(avisoDeOtra(bloque(superserie(), 0))).toBe('Vuelta 3 añadida');
  });

  it('«Hacer ahora» avisa si cambia de serie, de vuelta o de ejercicio, y calla si ya era lo que tocaba', () => {
    const e = entrenar(lista(['press', 3], ['remo', 1], 'cinta'), AHORA);
    expect(avisoDeHacerAhora(e, 'b0-0')).toBeNull();
    expect(avisoDeHacerAhora(e, 'b0-2')).toBe('Has cambiado de serie');
    expect(avisoDeHacerAhora(e, 'b1-0')).toBe('Has cambiado de ejercicio');
    expect(avisoDeHacerAhora(e, 'b2')).toBe('Has cambiado de ejercicio');
    expect(avisoDeHacerAhora(e, 'ninguna')).toBeNull();
    const dos = entrenar(superserie(), AHORA);
    expect(avisoDeHacerAhora(dos, 'b1-0')).toBeNull();
    expect(avisoDeHacerAhora(dos, 'b1-1')).toBe('Has cambiado de vuelta');
    // Si no tocaba nada, cuenta el ejercicio de lo último que se marcó.
    const eligiendo = hecha(entrenar(lista(['press', 1], ['remo', 1]), AHORA), AHORA);
    expect(loQueToca(eligiendo)).toBeNull();
    expect(avisoDeHacerAhora(eligiendo, 'b1-0')).toBe('Has cambiado de ejercicio');
    expect(avisoDeHacerAhora(anadirVuelta(eligiendo, 'b0', ['b0-1']), 'b0-1')).toBe('Has cambiado de serie');
    // De una carrera a la misma carrera, saltada, se vuelve a ella.
    const soloCinta = saltar(entrenar(lista('cinta', ['press', 1]), AHORA));
    expect(avisoDeHacerAhora(soloCinta, 'b0')).toBe('Has cambiado de ejercicio');
  });

  it('cada opción tiene su botón: el grande no dice de qué es la otra serie, y los de encima sí', () => {
    const abierto = hecha(entrenar(lista(['press', 1], ['remo', 2]), AHORA), AHORA);
    const textos = (e: EntrenoEnEdicion) => {
      const { grande, otras } = opciones(e);
      return [...otras.map((o) => textoDeOpcion(o, false, e, nombresDe(e))), textoDeOpcion(grande, true, e, nombresDe(e))];
    };
    expect(textos(abierto)).toEqual(['Pasar a Remo con barra', 'Empezar otra serie']);
    expect(textos(hecha(entrenar(lista(['press', 1]), AHORA), AHORA))).toEqual(['Otro ejercicio', 'Empezar otra serie']);
    expect(textos(hecha(entrenar(lista(['press', 1], 'cinta'), AHORA), AHORA))).toEqual([
      'Pasar a la carrera en cinta',
      'Empezar otra serie',
    ]);
    const acabado = hecha(hecha(entrenar(superserie(), AHORA), AHORA), AHORA);
    expect(textos(acabado)).toEqual(['Otro ejercicio', 'Otra vuelta de Press banca + Remo con barra', 'Acabar el entreno']);
    const despuesDeUna = hecha(entrenar(lista(['press', 1], ['remo', 1]), AHORA), AHORA);
    const conSuperserie = enlazar({ ...lista(['press', 1], ['press', 1], ['remo', 1]) }, 'b1', nuevoId);
    const conDirecto = hecha(entrenar(conSuperserie, AHORA), AHORA);
    expect(textos(despuesDeUna)[0]).toBe('Pasar a Remo con barra');
    expect(textos(conDirecto)[0]).toBe('Pasar a Press banca (el 2.º) + Remo con barra');
    const vueltaAbierta = hecha(entrenar(enlazar(lista(['press', 1], ['remo', 1]), 'b0', nuevoId), AHORA), AHORA);
    expect(textos(vueltaAbierta)).toEqual(['Otro ejercicio', 'Empezar otra vuelta']);
  });

  it('una carrera se resume con lo que tenga', () => {
    expect(resumenDeCarrera({ kilometros: '2,5', minutos: '20' })).toBe('2,5 km en 20 minutos');
    expect(resumenDeCarrera({ kilometros: ' 2,5 ', minutos: '1' })).toBe('2,5 km en 1 minuto');
    expect(resumenDeCarrera({ kilometros: '2,5', minutos: '01' })).toBe('2,5 km en 01 minuto');
    expect(resumenDeCarrera({ kilometros: '2,5', minutos: ' ' })).toBe('2,5 km');
    expect(resumenDeCarrera({ kilometros: '', minutos: '20' })).toBe('20 minutos');
    expect(resumenDeCarrera({ kilometros: '', minutos: '' })).toBe('Sin apuntar');
  });

  it('los minutos de la cabecera van desde donde se mide la duración, sin pasar de cero hacia abajo', () => {
    const e = entrenar(lista(['press', 3]), AHORA);
    expect(minutosEntrenando(e, AHORA)).toBe(0);
    expect(minutosEntrenando(e, AHORA + 25 * MINUTO - 1)).toBe(24);
    expect(minutosEntrenando(e, AHORA + 25 * MINUTO)).toBe(25);
    // Si el reloj del móvil se atrasa.
    expect(minutosEntrenando(e, AHORA - HORA)).toBe(0);
    // Al seguir después de acabar, siguen desde el principio.
    const seguido = entrenar(acabar(hecha(e, AHORA + 10 * MINUTO)), AHORA + 30 * MINUTO);
    expect(minutosEntrenando(seguido, AHORA + 31 * MINUTO)).toBe(31);
    // Un entreno marcado antes de que existiera «Entrenar», desde su primera marca.
    const deAntes = entrenar({ ...hecha(e, AHORA + 10 * MINUTO), empezado: null }, AHORA + 20 * MINUTO);
    expect(minutosEntrenando(deAntes, AHORA + 20 * MINUTO)).toBe(10);
    // Y sin nada marcado ni medido, desde que se entrena.
    expect(minutosEntrenando({ ...e, empezado: null }, AHORA + 5 * MINUTO)).toBe(5);
    expect(minutosEntrenando({ ...e, empezado: null, directo: null }, AHORA + 5 * MINUTO)).toBe(0);
  });

  it('debajo de la duración se dice de dónde sale', () => {
    const vacio = lista(['press', 3]);
    expect(explicacionDeLaDuracion(vacio, true)).toBe('Escríbela, o toca «Entrenar» y se medirá sola.');
    expect(explicacionDeLaDuracion(vacio, false)).toBe('Escríbela.');
    expect(explicacionDeLaDuracion(cambiarEntreno(vacio, { minutos: '45' }), true)).toBe('La que has escrito.');
    // Al corregir, la guardada pudo medirse sola: solo la ha escrito quien la cambia.
    const guardado = { ...cambiarEntreno(vacio, { minutos: '45' }), duracionLeida: { minutos: '45', ms: 2_712_000 } };
    expect(explicacionDeLaDuracion(guardado, false)).toBe('La que está guardada.');
    expect(explicacionDeLaDuracion(cambiarEntreno(guardado, { minutos: '50' }), false)).toBe('La que has escrito.');
    // Entrenando, mientras no haya diez minutos, no se pide nada.
    const e = entrenar(vacio, AHORA);
    const MIENTRAS = 'Se mide sola mientras entrenas. También puedes escribirla.';
    expect(explicacionDeLaDuracion(e, true)).toBe(MIENTRAS);
    const pronto = hecha(e, AHORA + 9 * MINUTO);
    expect(explicacionDeLaDuracion(pronto, true)).toBe(MIENTRAS);
    // Acabado, con menos de diez, hay que escribirla.
    expect(explicacionDeLaDuracion(acabar(pronto), true)).toBe(
      'Desde que tocaste «Entrenar» hasta lo último que marcaste solo hay 9 minutos: escribe la duración.',
    );
    expect(explicacionDeLaDuracion({ ...acabar(hecha(pronto, AHORA + 12 * MINUTO)), empezado: null }, true)).toBe(
      'Las series marcadas solo cubren 3 minutos: escribe la duración.',
    );
    const medido = hecha(e, AHORA + 29 * MINUTO);
    const TOCASTE = 'desde que tocaste «Entrenar» hasta lo último que marcaste. Si no fue así, escríbelo.';
    expect(explicacionDeLaDuracion(medido, true)).toBe(`29 minutos, ${TOCASTE}`);
    expect(explicacionDeLaDuracion(acabar(medido), true)).toBe(`29 minutos, ${TOCASTE}`);
    // Con diez justos ya basta.
    expect(explicacionDeLaDuracion(acabar(hecha(e, AHORA + 10 * MINUTO)), true)).toBe(`10 minutos, ${TOCASTE}`);
    // Con más de cuatro horas no se mide: se dice, también entrenando.
    const largo = hecha(hecha(e, AHORA + 4 * HORA), AHORA + 4 * HORA + 1);
    const DEMASIADO = 'Desde que tocaste «Entrenar» hasta lo último que marcaste hay más de 4 horas: escribe la duración.';
    for (const x of [largo, acabar(largo)]) expect([duracionMedida(x), explicacionDeLaDuracion(x, true)]).toEqual([null, DEMASIADO]);
    expect(explicacionDeLaDuracion(hecha(e, AHORA + 4 * HORA), true)).toBe(`240 minutos, ${TOCASTE}`);
    const largoDeAntes = { ...hecha(hecha(e, AHORA), AHORA + 5 * HORA), empezado: null };
    expect(explicacionDeLaDuracion(largoDeAntes, true)).toBe('Las series marcadas cubren más de 4 horas: escribe la duración.');
    // Uno de antes de «Entrenar» con una sola serie marcada no tiene nada que medir, y el botón ya no lo arregla.
    expect(explicacionDeLaDuracion({ ...acabar(hecha(e, AHORA + MINUTO)), empezado: null }, true)).toBe('Escríbela.');
    // Y con más de una, de la primera a la última.
    const deAntes = { ...acabar(hecha(medido, AHORA + 60 * MINUTO)), empezado: null };
    expect(explicacionDeLaDuracion(deAntes, true)).toBe('31 minutos entre la primera serie hecha y la última. Si fue más, escríbelo.');
  });

  /** «N minutos», lo que se pone solo en la duración, con lo que se dice debajo. */
  const duracion = (e: EntrenoEnEdicion) => [duracionMedida(e), explicacionDeLaDuracion(e, true)];
  const HASTA = 'desde que tocaste «Entrenar» hasta lo último que marcaste';
  const conMinutos = (e: EntrenoEnEdicion, id: string, minutos: string) => cambiarCarrera(e, id, { kilometros: '2,5', minutos });
  const apuntada = (e: EntrenoEnEdicion, id: string, minutos: string) => conMinutos(apuntarCarrera(e, id), id, minutos);

  it('las carreras que se suman a lo medido se dicen aparte', () => {
    // Veinte minutos corridos antes, y marcados nada más tocar «Entrenar».
    const conCinta = entrenar(conMinutos(lista('cinta', ['press', 3]), 'b0', '20'), AHORA);
    const e = hecha(hecha(conCinta, AHORA + 5000), AHORA + 13 * MINUTO);
    expect(duracion(e)).toEqual([33, `33 minutos: 13 ${HASTA}, y 20 más de carrera en cinta. Si no fue así, escríbelo.`]);
    // De la que empezó un minuto antes de tocar «Entrenar» solo se suma ese minuto: los otros 19 ya van dentro.
    const aMedias = hecha(hecha(conCinta, AHORA + 19 * MINUTO), AHORA + 32 * MINUTO);
    expect(duracion(aMedias)).toEqual([33, `33 minutos: 32 ${HASTA}, y 1 más de carrera en cinta. Si no fue así, escríbelo.`]);
    // O apuntados en la lista: no caben en lo medido.
    const luego = apuntada(hecha(entrenar(lista(['press', 3]), AHORA), AHORA + 13 * MINUTO), 'c1', '20');
    expect(duracion(luego)).toEqual(duracion(e));
    const deAntes = { ...acabar(hecha(hecha(hacerAhora(conCinta, 'b1-0'), AHORA + 13 * MINUTO), AHORA + 30 * MINUTO)), empezado: null };
    expect(duracion(deAntes)).toEqual([
      37,
      '37 minutos: 17 entre la primera serie hecha y la última, y 20 más de carrera en cinta. Si fue más, escríbelo.',
    ]);
  });

  it('una carrera apuntada en la lista que cabe en un rato sin marcas se dice que va dentro, porque no se sabe', () => {
    const e = hecha(entrenar(lista(['press', 3]), AHORA), AHORA + 25 * MINUTO);
    for (const x of [e, acabar(e)]) {
      expect(duracion(apuntada(x, 'c1', '20'))).toEqual([
        25,
        `25 minutos, ${HASTA}, con 20 minutos de carrera en cinta dentro. Si no fue así, escríbelo.`,
      ]);
    }
    expect(duracion(apuntada(e, 'c1', '1'))[1]).toBe(
      `25 minutos, ${HASTA}, con 1 minuto de carrera en cinta dentro. Si no fue así, escríbelo.`,
    );
    // Con dos, una puede ir dentro y la otra no.
    expect(duracion(apuntada(apuntada(e, 'c1', '20'), 'c2', '8'))).toEqual([
      33,
      `33 minutos: 25 ${HASTA}, con 20 minutos de carrera en cinta dentro, y 8 más de carrera en cinta. Si no fue así, escríbelo.`,
    ]);
    // La que se marca al acabarla se sabe cuándo se corrió: va dentro sin decirlo.
    const marcada = hecha(hecha(entrenar(conMinutos(lista('cinta', ['press', 1]), 'b0', '20'), AHORA), AHORA + 20 * MINUTO), AHORA + 25 * MINUTO);
    expect(duracion(marcada)).toEqual([25, `25 minutos, ${HASTA}. Si no fue así, escríbelo.`]);
    // Un entreno de antes de «Entrenar» que se sigue.
    const deAntes = { ...acabar(hecha(hecha(entrenar(lista(['press', 3]), AHORA), AHORA), AHORA + 17 * MINUTO)), empezado: null };
    expect(duracion(apuntada(entrenar(deAntes, AHORA + 18 * MINUTO), 'c1', '15'))).toEqual([
      17,
      '17 minutos entre la primera serie hecha y la última, con 15 minutos de carrera en cinta dentro. Si fue más, escríbelo.',
    ]);
  });

  it('una carrera que se dejó para luego no cuenta mientras no se marque, esté donde esté en la lista', () => {
    const delante = entrenar(conMinutos(lista('cinta', ['press', 3]), 'b0', '20'), AHORA);
    const detras = entrenar(conMinutos(lista(['press', 3], 'cinta'), 'b1', '20'), AHORA);
    for (const [e, id] of [[hacerAhora(delante, 'b1-0'), 'b0'], [detras, 'b1']] as const) {
      const x = hecha(e, AHORA + 13 * MINUTO);
      expect(duracion(x)).toEqual([13, `13 minutos, ${HASTA}. Si no fue así, escríbelo.`]);
      expect(duracion(acabar(x))).toEqual(duracion(x));
      expect(duracionMedida(hecha(hacerAhora(x, id), AHORA + 34 * MINUTO))).toBe(34);
    }
  });

  it('sin diez minutos medidos no se pone ninguna duración', () => {
    const e = entrenar(lista(['press', 3]), AHORA);
    expect([e, hecha(e, AHORA + 9 * MINUTO), hecha(e, AHORA + 10 * MINUTO)].map(duracionMedida)).toEqual([null, null, 10]);
    // Aunque se corriera veinte antes: con tan poco medido, se pide escribirla.
    expect(duracionMedida(apuntada(hecha(e, AHORA + 9 * MINUTO), 'c1', '20'))).toBeNull();
  });

  it('un entreno que ya no se puede seguir dice de qué día es', () => {
    expect(yaNoSeEntrena(lista(['press', 1]), HOY)).toBe('Este entreno es de hoy. Guárdalo o descártalo para empezar otro.');
    expect(yaNoSeEntrena(lista(['press', 1]), '2026-11-16')).toBe('Este entreno es de ayer. Guárdalo o descártalo para empezar otro.');
    expect(yaNoSeEntrena(lista(['press', 1]), '2026-11-18')).toBe(
      'Este entreno es del domingo 15 de noviembre. Guárdalo o descártalo para empezar otro.',
    );
  });

  it('el botón dice «Seguir entrenando» si está en marcha o si ya se ha hecho algo; acabado es con algo hecho y sin estar en marcha', () => {
    const que = (e: EntrenoEnEdicion) => [textoDeEntrenar(e), estaAcabado(e)];
    const e = lista(['press', 2]);
    expect(que(e)).toEqual(['Entrenar', false]);
    const enMarcha = entrenar(e, AHORA);
    expect(que(enMarcha)).toEqual(['Seguir entrenando', false]);
    // Tocado «Entrenar» y vuelto a parar sin hacer nada, se empieza otra vez.
    expect(que(acabar(enMarcha))).toEqual(['Entrenar', false]);
    const conUna = hecha(enMarcha, AHORA + MINUTO);
    expect(que(conUna)).toEqual(['Seguir entrenando', false]);
    expect(que(acabar(conUna))).toEqual(['Seguir entrenando', true]);
    // Una carrera apuntada en la lista, sola, no es haber entrenado.
    expect(que(apuntarCarrera(e, 'c1'))).toEqual(['Entrenar', false]);
  });

  it('los ejercicios que lleva, cada uno una vez y en su orden, con la carrera en cinta y las superseries', () => {
    const lleva = (e: EntrenoEnEdicion) => ejerciciosQueLleva(e, EJERCICIOS);
    expect(lleva(lista())).toBe('Todavía sin ejercicios');
    expect(lleva(lista(['press', 3]))).toBe('Press banca');
    expect(lleva(superserie())).toBe('Press banca y Remo con barra');
    expect(lleva(lista('cinta', ['press', 1], ['remo', 1], ['press', 2], 'cinta'))).toBe('Carrera en cinta, Press banca y Remo con barra');
    // Con más de tres, los dos primeros y cuántos más. Del que no está en el móvil sale su clave.
    expect(lleva(lista('cinta', ['press', 1], ['remo', 1], ['sentadilla', 1]))).toBe('Carrera en cinta, Press banca y 2 más');
    expect(lleva(lista(['sentadilla', 1]))).toBe('sentadilla');
  });

  it('lo que queda es guardarlo si está acabado, o si se ha apuntado en la lista, con números y con lo que se pone al final', () => {
    const e = cambiarSerie(lista(['press', 2]), 'b0', 'b0-0', { peso: '60', repeticiones: '8' });
    expect(quedaGuardarlo(e)).toBe(false);
    expect(quedaGuardarlo(cambiarEntreno(e, { minutos: '45' }))).toBe(true);
    expect(quedaGuardarlo(cambiarEntreno(e, { esfuerzo: 7 }))).toBe(true);
    // Unos espacios no son una duración, ni unas notas, el final de nada.
    expect(quedaGuardarlo(cambiarEntreno(e, { minutos: ' ', notas: 'Con prisa' }))).toBe(false);
    // En marcha se sigue, aunque ya tenga la duración escrita.
    const enMarcha = hecha(entrenar(e, AHORA), AHORA + MINUTO);
    expect(quedaGuardarlo(cambiarEntreno(enMarcha, { minutos: '45' }))).toBe(false);
    expect(quedaGuardarlo(acabar(enMarcha))).toBe(true);
  });

  it('sin ningún número ni nada marcado se está preparando: lo que durará, o un esfuerzo tocado sin querer, no dicen que quede guardarlo', () => {
    const preparado = cambiarEntreno(lista('cinta', ['press', 2]), { esfuerzo: 7, minutos: '45' });
    expect(quedaGuardarlo(preparado)).toBe(false);
    expect(quedaGuardarlo(cambiarCarrera(preparado, 'b0', { minutos: '20' }))).toBe(true);
    // Acabado sí queda, aunque lo hecho no tenga números: al guardarlo se dirá lo que falta.
    expect(quedaGuardarlo(acabar(hecha(entrenar(preparado, AHORA), AHORA + MINUTO)))).toBe(true);
  });

  it('una carrera apuntada como ya corrida cuenta como algo hecho aunque le falten los números; sin la marca vuelve a ser un plan', () => {
    const enMarcha = apuntarCarrera(entrenar(lista(['press', 2]), AHORA), 'c1');
    expect(quedaGuardarlo(acabar(enMarcha))).toBe(false);
    for (const loDelFinal of [{ esfuerzo: 7 }, { minutos: '45' }]) {
      const e = cambiarEntreno(enMarcha, loDelFinal);
      expect(quedaGuardarlo(e)).toBe(false);
      expect(quedaGuardarlo(acabar(e))).toBe(true);
      expect(quedaGuardarlo(quitarMarcaDeCarrera(acabar(e), 'c1'))).toBe(false);
    }
  });
});

describe('Lo que pasa al tocar «Guardar»', () => {
  beforeEach(() => {
    n = 0;
  });

  const CON_TODO = { esfuerzo: 7, minutos: '45' } as const;
  /** Tres series de press con números. */
  const apuntado = () =>
    ['b0-0', 'b0-1', 'b0-2'].reduce((e, id) => cambiarSerie(e, 'b0', id, { peso: '60', repeticiones: '8' }), lista(['press', 3]));
  const antes = (e: EntrenoEnEdicion, hoy = HOY, ahora = AHORA, preguntadas = false) =>
    antesDeGuardar(e, EJERCICIOS, hoy, ahora, preguntadas);
  const TODAVIA_NO = 'Si todavía no lo has hecho, no hace falta guardarlo: se queda aquí hasta que toques «Entrenar».';

  it('con todo puesto y nada marcado, se guarda', () => {
    expect(antes(cambiarEntreno(apuntado(), CON_TODO))).toEqual({ que: 'guardar' });
  });

  it('sin nada marcado y sin duración ni esfuerzo, lo primero es que no hace falta guardarlo', () => {
    const dicho = antes(apuntado());
    expect(dicho).toMatchObject({ que: 'decir lo que falta' });
    const errores = dicho.que === 'decir lo que falta' ? dicho.errores : [];
    expect(errores[0]).toBe(TODAVIA_NO);
    expect(errores).toContain('Falta el esfuerzo, del 1 al 10.');
  });

  it.each([
    ['con el esfuerzo puesto', cambiarEntreno(apuntado(), { esfuerzo: 7 })],
    ['con la duración puesta', cambiarEntreno(apuntado(), { minutos: '45' })],
    ['de un día ya pasado', { ...apuntado(), deOtroDia: true }],
    ['sin ningún ejercicio', lista()],
    ['con algo marcado', acabar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO))],
    ['al corregir uno guardado', { ...apuntado(), selloLeido: AHORA }],
  ])('%s, solo se dice lo que falta', (_cual, e) => {
    const dicho = antes(e);
    expect(dicho.que).toBe('decir lo que falta');
    expect(dicho.que === 'decir lo que falta' && dicho.errores).not.toContain(TODAVIA_NO);
  });

  it.each([
    ['el esfuerzo', { esfuerzo: 7 }],
    ['la duración', { minutos: '45' }],
    ['los dos', CON_TODO],
  ])('sin ningún número ni nada marcado, aunque ya tenga %s, lo primero sigue siendo que no hace falta guardarlo', (_cual, loDelFinal) => {
    const dicho = antes(cambiarEntreno(lista(['press', 3]), loDelFinal));
    expect(dicho.que === 'decir lo que falta' && dicho.errores.slice(0, 2)).toEqual([
      TODAVIA_NO,
      'Apunta al menos una serie o una carrera.',
    ]);
  });

  it('con solo una carrera apuntada en la lista, y con su distancia, todavía no se ha hecho nada: se dice que no hace falta guardarlo', () => {
    const e = acabar(cambiarCarrera(apuntarCarrera(entrenar(apuntado(), AHORA), 'c1'), 'c1', { kilometros: '2,5', minutos: '20' }));
    const dicho = antes(e);
    expect(dicho.que === 'decir lo que falta' && dicho.errores[0]).toBe(TODAVIA_NO);
    expect(explicacionDeLaDuracion(e, true)).toBe('Escríbela, o toca «Entrenar» y se medirá sola.');
  });

  it.each([
    ['sin lo del final', {}, ['Falta el esfuerzo, del 1 al 10.', 'Falta la duración, en minutos.']],
    ['con el esfuerzo', { esfuerzo: 7 }, ['Falta la duración, en minutos.']],
    ['con la duración', { minutos: '45' }, ['Falta el esfuerzo, del 1 al 10.']],
    ['con los dos', CON_TODO, []],
  ])('con una carrera apuntada como ya corrida y sin distancia, %s, no se dice además que todavía no se ha hecho', (_cual, loDelFinal, loDemas) => {
    const errores = [
      'Carrera en cinta: está marcada como hecha, pero no tiene distancia. Escríbela o quita la marca.',
      ...loDemas,
    ];
    const e = cambiarEntreno(acabar(apuntarCarrera(entrenar(lista(['press', 3]), AHORA), 'c1')), loDelFinal);
    expect(antes(e)).toEqual({ que: 'decir lo que falta', errores });
    expect(antes(cambiarCarrera(e, 'c1', { minutos: '20' }))).toEqual({ que: 'decir lo que falta', errores });
    // Sin la marca, lo que hay es un plan.
    const dicho = antes(quitarMarcaDeCarrera(e, 'c1'));
    expect(dicho.que === 'decir lo que falta' && dicho.errores.slice(0, 2)).toEqual([
      TODAVIA_NO,
      'Apunta al menos una serie o una carrera.',
    ]);
  });

  it('con algo marcado, pregunta por lo que tiene números y se quedó sin marcar, pero antes dice lo que falta', () => {
    const e = acabar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO));
    expect(antes(e).que).toBe('decir lo que falta');
    expect(antes(cambiarEntreno(e, CON_TODO))).toEqual({
      que: 'preguntar por lo que no se marcó',
      cuales: ['Press banca, serie 2', 'Press banca, serie 3'],
    });
  });

  it('lo que falta en una serie sin marcar no se pide antes de preguntar si se hizo', () => {
    const e = cambiarSerie(acabar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO)), 'b0', 'b0-2', { repeticiones: '' });
    expect(antes(cambiarEntreno(e, CON_TODO))).toMatchObject({ que: 'preguntar por lo que no se marcó' });
  });

  it('todo marcado o saltado, se guarda sin preguntar', () => {
    const e = saltar(saltar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO)));
    expect(antes(cambiarEntreno(acabar(e), CON_TODO))).toEqual({ que: 'guardar' });
  });

  it('una lista de otro día sin nada marcado pregunta cuándo se hizo, salvo que ese día lo eligiera la persona', () => {
    const e = cambiarEntreno(apuntado(), CON_TODO);
    const MANANA = '2026-11-16';
    expect(antes(e, MANANA)).toEqual({ que: 'preguntar el día' });
    expect(antes({ ...e, deOtroDia: true }, MANANA)).toEqual({ que: 'guardar' });
    expect(antes({ ...e, selloLeido: AHORA }, MANANA)).toEqual({ que: 'guardar' });
    // Con algo marcado, el día es el de «Entrenar».
    const entrenado = cambiarEntreno(acabar(saltar(saltar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO)))), CON_TODO);
    expect(antes(entrenado, MANANA)).toEqual({ que: 'guardar' });
  });

  it('después de preguntar por lo que no se marcó se dice lo que le falte y, si ese día solo se apuntó una carrera, se pregunta cuándo fue', () => {
    const conCarrera = cambiarCarrera(apuntarCarrera(entrenar(apuntado(), AHORA), 'c1'), 'c1', { kilometros: '2,5', minutos: '20' });
    const e = cambiarEntreno(acabar(conCarrera), CON_TODO);
    const MANANA = '2026-11-16';
    expect(antes(e, MANANA)).toMatchObject({ que: 'preguntar por lo que no se marcó' });
    expect(antes(e, MANANA, AHORA, true)).toEqual({ que: 'preguntar el día' });
    expect(antes(sinLoQueNoSeMarco(e), MANANA, AHORA, true)).toEqual({ que: 'preguntar el día' });
    expect(antes(e, HOY, AHORA, true)).toEqual({ que: 'guardar' });
    const sinRepeticiones = cambiarSerie(e, 'b0', 'b0-2', { repeticiones: '' });
    expect(antes(sinRepeticiones, MANANA, AHORA, true)).toMatchObject({ que: 'decir lo que falta' });
  });

  it('al corregir uno guardado no se pregunta por lo que no lleva marca: se hizo', () => {
    const e = { ...cambiarEntreno(acabar(hecha(entrenar(apuntado(), AHORA), AHORA + MINUTO)), CON_TODO), selloLeido: AHORA };
    expect(antes(e)).toEqual({ que: 'guardar' });
  });
});
