import type { Ejercicio } from '@/datos/ejercicios';
import {
  acabar,
  ajustar,
  alDia,
  apuntarCarrera,
  cambiarLoQueToca,
  cualEs,
  entrenar,
  estaAbierto,
  hacerAhora,
  hecha,
  loQueToca,
  loUltimo,
  numerosQueSeVen,
  opciones,
  otraCarrera,
  otraSerie,
  otroEjercicio,
  pasoDe,
  pasos,
  saltar,
  saltarDeLoHecho,
  sePuedeEntrenar,
  sinLoQueNoSeMarco,
  sinMarcar,
  type Opcion,
  type Paso,
} from '@/gimnasio/directo';
import {
  MAXIMO_MEDIDO_MS,
  anadirCarrera,
  anadirEjercicio,
  anadirVuelta,
  cambiarCarrera,
  cambiarEntreno,
  cambiarSerie,
  carrerasFueraDeLoMedido,
  elegirDia,
  elegirHora,
  enlazar,
  entrenoNuevo,
  leerBorrador,
  minutosMedidos,
  nombresDeLosBloques,
  pasoDeSerie,
  quitarBloque,
  quitarMarca,
  quitarMarcaDeCarrera,
  quitarVuelta,
  separar,
  ultimaMarca,
  validar,
  type BloqueDeCarrera,
  type BloqueDeEjercicios,
  type BloqueEnEdicion,
  type EntrenoEnEdicion,
  type SerieEnEdicion,
} from '@/gimnasio/editor';
import { marcarHecha } from '@/pruebas/marcar';

/** El lunes 14 de diciembre de 2026 a las 18:05, en la hora del móvil. */
const T = new Date(2026, 11, 14, 18, 5).getTime();
const HOY = '2026-12-14';
const s = (n: number) => T + n * 1000;
const min = (n: number) => T + n * 60_000;
/** Una hora de un día de diciembre de 2026, si no se dice otro, el 14: cuándo elige o toca algo la persona. */
const alas = (h: number, m = 0, dia = 14) => new Date(2026, 11, dia, h, m).getTime();

const nombrado = (id: string, nombre: string): [string, Ejercicio] => [
  id,
  { id, nombre, grupo: 'pecho', mide: ['repeticiones', 'peso'], porMancuerna: false },
];
const EJERCICIOS = new Map([nombrado('press', 'Press banca'), nombrado('remo', 'Remo con barra'), nombrado('curl', 'Curl')]);
EJERCICIOS.set('plancha', { id: 'plancha', nombre: 'Plancha', grupo: 'core', mide: ['tiempo'], porMancuerna: false });

let contador = 0;
const nuevoId = () => `nuevo-${++contador}`;

type Numeros = Partial<Pick<SerieEnEdicion, 'peso' | 'repeticiones' | 'segundos'>>;

/**
 * Un ejercicio con esas series, que se llaman press-1, press-2 y así. Con dos
 * identificadores, una superserie: ss-1a, ss-1b, ss-2a y así.
 */
function ejercicio(id: string, cuantas: number, numeros: Numeros = {}, ejercicioIds = [id]): BloqueDeEjercicios {
  const letra = (c: number) => (ejercicioIds.length > 1 ? 'ab'[c] : '');
  return {
    tipo: 'ejercicios',
    id,
    ejercicioIds,
    vueltas: Array.from({ length: cuantas }, (_, v) => ({
      series: ejercicioIds.map((_id, c) => ({
        id: `${id}-${v + 1}${letra(c)}`,
        repeticiones: '',
        peso: '',
        segundos: '',
        hecha: null,
        saltada: false,
        ...numeros,
      })),
      descansoDeVerdad: '',
    })),
    descansoEntreSeries: '',
    descansoDespues: '',
    abierto: null,
  };
}
const superserie = (cuantas: number, numeros: Numeros = {}) => ejercicio('ss', cuantas, numeros, ['press', 'remo']);
const cinta = (cambios: Partial<BloqueDeCarrera> = {}): BloqueDeCarrera => ({
  tipo: 'carrera',
  id: 'cinta',
  kilometros: '',
  minutos: '',
  descansoDespues: '',
  hecha: null,
  saltada: false,
  ...cambios,
});
/** Un entreno con esos bloques, abierto a las cinco de la tarde. */
const lista = (...bloques: BloqueEnEdicion[]): EntrenoEnEdicion => ({ ...entrenoNuevo(nuevoId, new Date(2026, 11, 14, 17, 0)), bloques });

const toca = (e: EntrenoEnEdicion) => loQueToca(e)?.id ?? null;
function ej(e: EntrenoEnEdicion, b: number): BloqueDeEjercicios {
  const bloque = e.bloques[b];
  if (bloque?.tipo !== 'ejercicios') throw new Error(`El bloque ${b} no es de ejercicios.`);
  return bloque;
}
const series = (e: EntrenoEnEdicion) => e.bloques.flatMap((x) => (x.tipo === 'carrera' ? [] : x.vueltas.flatMap((vuelta) => vuelta.series)));
function serie(e: EntrenoEnEdicion, id: string): SerieEnEdicion {
  const suya = series(e).find((x) => x.id === id);
  if (suya === undefined) throw new Error(`No está la serie ${id}.`);
  return suya;
}
function paso(e: EntrenoEnEdicion, id: string): Paso {
  const p = pasoDe(e, id);
  if (p === null) throw new Error(`No está el paso ${id}.`);
  return p;
}
/** Los botones que salen, dichos en corto: el grande y los de encima. */
function botones(e: EntrenoEnEdicion): string[] {
  if (loQueToca(e) !== null) return ['hecha'];
  const dicho = (o: Opcion) => {
    if (o.que === 'otra serie') return `otra serie de ${o.bloque.id}`;
    if (o.que === 'pasar a') return `pasar a ${o.paso.id}`;
    return o.que;
  };
  const { grande, otras } = opciones(e);
  return [dicho(grande), ...otras.map(dicho)];
}
/** «Empezar otra serie», del ejercicio de lo último que se hizo. */
function otra(e: EntrenoEnEdicion): EntrenoEnEdicion {
  const ultimo = loUltimo(e);
  return ultimo === null ? e : otraSerie(e, ej(e, ultimo.b), nuevoId);
}
/** Toca «Serie hecha» mientras toque algo, una vez por minuto desde el que se diga, y devuelve lo que se fue haciendo. */
function seguirElBoton(e: EntrenoEnEdicion, desde = 1) {
  const hecho: string[] = [];
  let x = e;
  for (let m = desde; loQueToca(x) !== null && hecho.length < 50; m++) {
    hecho.push(loQueToca(x)?.id ?? '');
    x = hecha(x, min(m));
  }
  return { x, hecho };
}
const enUnaLista = (e: EntrenoEnEdicion) => e.bloques.map((x) => (x.tipo === 'carrera' ? 1 : x.vueltas.length));

describe('Entrenar, serie a serie', () => {
  it('con todo preparado, lleva por todas las series en orden, y al final toca acabar', () => {
    const { x, hecho } = seguirElBoton(entrenar(lista(ejercicio('press', 3), ejercicio('remo', 3), ejercicio('curl', 2)), s(0)));
    expect(hecho).toEqual(['press-1', 'press-2', 'press-3', 'remo-1', 'remo-2', 'remo-3', 'curl-1', 'curl-2']);
    expect(botones(x)).toEqual(['acabar', 'otro ejercicio', 'otra serie de curl']);
    // Si entonces se hace algo más, pasa a tocar, y al acabarlo vuelve a estar entero.
    const mas = otra(x);
    expect([enUnaLista(mas), botones(mas)]).toEqual([[3, 3, 3], ['hecha']]);
    expect(paso(mas, toca(mas) ?? '')).toMatchObject({ b: 2, v: 2 });
    expect(botones(hecha(mas, min(20)))).toEqual(['acabar', 'otro ejercicio', 'otra serie de curl']);
    const fondos = otroEjercicio(x, 'fondos', 'bloque-fondos', 'fondos-1');
    expect(toca(fondos)).toBe('fondos-1');
    expect(ej(fondos, 3)).toMatchObject({ id: 'bloque-fondos', ejercicioIds: ['fondos'] });
  });

  it('con una sola serie en cada ejercicio, al acabar cada una elige la persona: otra, o pasar al siguiente', () => {
    let e = entrenar(lista(ejercicio('press', 1), ejercicio('remo', 1), ejercicio('curl', 1)), s(0));
    const hecho: string[] = [];
    for (const [i, que] of ['press', 'remo', 'curl'].entries()) {
      for (let k = 0; k < 3; k++) {
        hecho.push(ej(e, paso(e, toca(e) ?? '').b).id);
        e = hecha(e, min(10 * i + k + 1));
        expect(estaAbierto(e.bloques[i])).toBe(true);
        expect(botones(e)).toEqual([`otra serie de ${que}`, ['pasar a remo-1', 'pasar a curl-1', 'otro ejercicio'][i]]);
        if (k < 2) e = otra(e);
      }
      const { otras } = opciones(e);
      if (otras[0].que === 'pasar a') e = hacerAhora(e, otras[0].paso.id);
    }
    expect(hecho).toEqual(['press', 'press', 'press', 'remo', 'remo', 'remo', 'curl', 'curl', 'curl']);
    expect(enUnaLista(e)).toEqual([3, 3, 3]);
  });

  it('un ejercicio queda abierto por las series que tenía al marcar la primera, y no por las que tenga después', () => {
    // Con dos preparadas no está abierto, aunque luego se quite la que no se ha hecho.
    const e = hecha(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 1)), s(0)), min(1));
    expect(estaAbierto(e.bloques[0])).toBe(false);
    const sinLaDos = ajustar(e, quitarVuelta(e, 'press', 'press-2'));
    expect([estaAbierto(sinLaDos.bloques[0]), toca(sinLaDos)]).toEqual([false, 'remo-1']);
    // Tampoco si a la única que queda le falta uno de los ejercicios al marcarla otra vez.
    const unaVuelta = hecha(entrenar(lista(superserie(2)), s(0)), min(1));
    const sinRemo = quitarMarca(quitarVuelta(unaVuelta, 'ss', 'ss-2a'), 'ss', 'ss-1b');
    expect(estaAbierto(hecha(ajustar(unaVuelta, sinRemo), min(2)).bloques[0])).toBe(false);
    // Y el abierto lo sigue estando con más series, también si se quita su marca y se vuelve a marcar.
    let x = otra(hecha(entrenar(lista(ejercicio('press', 1)), s(0)), min(1)));
    expect(estaAbierto(x.bloques[0])).toBe(true);
    x = ajustar(x, quitarMarca(x, 'press', 'press-1'));
    // Sin ninguna marcada no se dice nada de él.
    expect([estaAbierto(x.bloques[0]), toca(x)]).toEqual([false, 'press-1']);
    x = seguirElBoton(x).x;
    expect(botones(x)).toEqual(['otra serie de press', 'otro ejercicio']);
  });

  it('marcar una serie no dice nada de los demás ejercicios, aunque tengan una sola', () => {
    let e = hecha(entrenar(lista(ejercicio('press', 1), ejercicio('remo', 1), ejercicio('curl', 1)), s(0)), min(1));
    expect(e.bloques.map((bloque) => bloque.tipo === 'ejercicios' && bloque.abierto)).toEqual([true, null, null]);
    // El remo pasa a tener tres antes de empezarlo: no está abierto, dice el total y al acabarlo toca el curl.
    e = ajustar(e, anadirVuelta(anadirVuelta(e, 'remo', ['remo-2']), 'remo', ['remo-3']));
    e = hecha(hacerAhora(e, 'remo-1'), min(3));
    expect([estaAbierto(e.bloques[1]), cualEs(ej(e, 1), 1), toca(e)]).toEqual([false, 'Serie 2 de 3', 'remo-2']);
    expect(toca(hecha(hecha(e, min(5)), min(7)))).toBe('curl-1');
  });

  it('al separar una superserie abierta, el ejercicio que no se ha empezado cuenta como nuevo', () => {
    let e = hecha(entrenar(lista(ejercicio('curl', 1), ejercicio('press', 3), ejercicio('remo', 2)), s(0)), min(1));
    e = ajustar(e, enlazar(e, 'curl', nuevoId));
    e = ajustar(e, separar(e, 'curl', () => 'press'));
    expect(e.bloques.map((bloque) => bloque.tipo === 'ejercicios' && bloque.abierto)).toEqual([true, null, null]);
    const { x, hecho } = seguirElBoton(hacerAhora(e, 'press-1'), 3);
    // Con sus tres series no está abierto, y detrás viene el remo.
    expect([hecho, estaAbierto(x.bloques[1])]).toEqual([['press-1', 'press-2', 'press-3', 'remo-1', 'remo-2'], false]);
  });

  it('una superserie de una sola vuelta que quedó a medias antes de que existiera «Entrenar» deja elegir al acabarla', () => {
    const aMedias = superserie(1);
    aMedias.vueltas[0].series[0] = { ...aMedias.vueltas[0].series[0], repeticiones: '8', hecha: s(0) };
    const e = hecha(entrenar(lista(aMedias, ejercicio('curl', 1)), min(1)), min(2));
    expect([estaAbierto(e.bloques[0]), toca(e), botones(e)]).toEqual([true, null, ['otra serie de ss', 'pasar a curl-1']]);
  });

  it('un ejercicio que se empezó con dos series no está abierto aunque se quede con una y se vuelva a marcar', () => {
    const e = hecha(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 1)), s(0)), min(1));
    const x = ajustar(e, quitarMarca(quitarVuelta(e, 'press', 'press-2'), 'press', 'press-1'));
    expect([toca(x), ej(x, 0).vueltas.length]).toEqual(['press-1', 1]);
    const otraVez = hecha(x, min(2));
    expect([estaAbierto(otraVez.bloques[0]), toca(otraVez)]).toEqual([false, 'remo-1']);
  });

  it('sin preparar nada, se empieza por el ejercicio que se elige, y detrás de cada serie se elige', () => {
    let e = entrenar(anadirEjercicio(lista(), 'press', 'press', 'press-1'), s(0));
    expect(toca(e)).toBe('press-1');
    e = hecha(e, min(1));
    expect(botones(e)).toEqual(['otra serie de press', 'otro ejercicio']);
    e = hecha(otroEjercicio(e, 'remo', 'remo', 'remo-1'), min(3));
    expect(botones(e)).toEqual(['otra serie de remo', 'otro ejercicio']);
  });

  it('con la máquina ocupada se hace otro ejercicio antes, y al acabarlo vuelve el que faltaba', () => {
    const e = hacerAhora(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 2), ejercicio('curl', 2)), s(0)), 'remo-1');
    expect(seguirElBoton(e).hecho).toEqual(['remo-1', 'remo-2', 'press-1', 'press-2', 'curl-1', 'curl-2']);
    // Por una serie de en medio, sigue hacia abajo y luego desde arriba.
    const enLaDos = hacerAhora(entrenar(lista(ejercicio('press', 3), ejercicio('remo', 1)), s(0)), 'press-2');
    expect(seguirElBoton(enLaDos).hecho).toEqual(['press-2', 'press-3', 'press-1', 'remo-1']);
    // Y acaba el ejercicio antes de volver a otro que esté más arriba.
    const enRemo = hacerAhora(entrenar(lista(ejercicio('press', 1), ejercicio('remo', 2)), s(0)), 'remo-2');
    expect(seguirElBoton(enRemo).hecho).toEqual(['remo-2', 'remo-1', 'press-1']);
  });

  it('seguir entrenando después de acabar sigue en el ejercicio de lo último que se marcó', () => {
    const enRemo = hecha(hacerAhora(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 3)), s(0)), 'remo-1'), min(1));
    const acabado = acabar(enRemo);
    expect([acabado.directo, toca(acabado)]).toEqual([null, null]);
    const otraVez = entrenar(acabado, min(3));
    expect(toca(otraVez)).toBe('remo-2');
    // La duración sigue contando desde la primera vez.
    expect(otraVez).toMatchObject({ empezado: s(0), directo: { desde: min(3), editada: false } });
  });

  describe('saltar', () => {
    it('lo que se salta se queda en la lista y no vuelve solo, y «Hacer ahora» lo recupera', () => {
      let e = entrenar(lista(ejercicio('press', 3, { peso: '80', repeticiones: '8' }), ejercicio('remo', 2)), s(0));
      e = saltar(hecha(hecha(e, min(1)), min(2)));
      expect([serie(e, 'press-3').saltada, toca(e)]).toEqual([true, 'remo-1']);
      e = seguirElBoton(e, 3).x;
      expect(botones(e)).toEqual(['acabar', 'otro ejercicio', 'otra serie de remo']);
      const recuperada = hacerAhora(e, 'press-3');
      expect([serie(recuperada, 'press-3').saltada, toca(recuperada)]).toEqual([false, 'press-3']);
      // Saltar la que se está haciendo pasa a la siguiente del mismo ejercicio.
      expect(toca(saltar(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 2)), s(0))))).toBe('press-2');
    });

    it('sigue en el ejercicio que se está haciendo aunque otro esté a medias, y si no le queda nada, vuelve al de antes', () => {
      // El curl espera arriba, el press se dejó a medias y se pasó al remo.
      const preparado = entrenar(lista(ejercicio('curl', 1), ejercicio('press', 2), ejercicio('remo', 2)), s(0));
      const enRemo = hacerAhora(hecha(hacerAhora(preparado, 'press-1'), min(1)), 'remo-1');
      const unaMenos = saltar(enRemo);
      expect(toca(unaMenos)).toBe('remo-2');
      expect(toca(saltar(unaMenos))).toBe('press-2');
      // Si el de antes está abierto, vuelve a elegir la persona.
      const abierto = hecha(hacerAhora(entrenar(lista(ejercicio('curl', 1), ejercicio('press', 1), ejercicio('remo', 1)), s(0)), 'press-1'), min(1));
      expect(botones(saltar(hacerAhora(abierto, 'remo-1')))).toEqual(['otra serie de press', 'pasar a curl-1']);
    });

    it('si se saltaron varias seguidas, «Hacer ahora» en una recupera también las de detrás, y no las de delante', () => {
      let e = entrenar(lista(ejercicio('press', 4), ejercicio('curl', 4), ejercicio('remo', 1)), s(0));
      for (let k = 0; k < 8; k++) e = saltar(e);
      expect(toca(e)).toBe('remo-1');
      e = hacerAhora(e, 'press-2');
      expect(['press-1', 'press-2', 'press-3', 'press-4'].map((id) => serie(e, id).saltada)).toEqual([true, false, false, false]);
      // Las de otro ejercicio siguen saltadas.
      expect(['curl-1', 'curl-2', 'curl-3', 'curl-4'].map((id) => serie(e, id).saltada)).toEqual([true, true, true, true]);
      expect(seguirElBoton(e).hecho).toEqual(['press-2', 'press-3', 'press-4', 'remo-1']);
    });

    it('en una superserie, «Hacer ahora» recupera la vuelta entera, y no lo que se saltó suelto en otra', () => {
      // La primera vuelta, saltada entera; de la segunda, solo el remo.
      let e = saltar(saltar(entrenar(lista(superserie(3), ejercicio('curl', 1)), s(0))), 'ss-2b');
      const saltadas = (x: EntrenoEnEdicion) => ej(x, 0).vueltas.map((vuelta) => vuelta.series.map((x2) => x2.saltada));
      expect([toca(e), saltadas(e)]).toEqual(['ss-2a', [[true, true], [false, true], [false, false]]]);
      e = hacerAhora(e, 'ss-1a');
      expect([toca(e), saltadas(e)]).toEqual(['ss-1a', [[false, false], [false, true], [false, false]]]);
    });

    it('saltar la serie de un ejercicio recién puesto pasa a lo siguiente, y saltarlo todo no acaba el entreno', () => {
      let e = entrenar(lista(ejercicio('press', 1), ejercicio('remo', 1)), s(0));
      e = saltar(e);
      expect(toca(e)).toBe('remo-1');
      e = saltar(e);
      expect(botones(e)).toEqual(['otro ejercicio']);
      // En uno abierto, saltar la serie que se acaba de añadir vuelve a dar a elegir.
      const abierto = saltar(otra(hecha(entrenar(lista(ejercicio('press', 1), ejercicio('remo', 1)), s(0)), min(1))));
      expect(botones(abierto)).toEqual(['otra serie de press', 'pasar a remo-1']);
    });

    it('en una superserie se salta un ejercicio de la vuelta, o los dos, que es saltar la vuelta', () => {
      let e = entrenar(lista(superserie(3, { repeticiones: '10' })), s(0));
      e = saltar(e, 'ss-1b');
      expect([toca(e), serie(e, 'ss-1b').saltada]).toEqual(['ss-1a', true]);
      e = hecha(e, min(1));
      expect([serie(e, 'ss-1a').hecha, serie(e, 'ss-1b').hecha, toca(e)]).toEqual([min(1), null, 'ss-2a']);
      e = saltar(e, 'ss-2a');
      expect(toca(e)).toBe('ss-2b');
      e = saltar(e, 'ss-2b');
      expect(toca(e)).toBe('ss-3a');
      // Una vuelta con un ejercicio marcado y el otro sin hacer está a medias: saltarlo la da por hecha.
      const entera = hecha(e, min(3));
      const aMedias = ajustar(entera, quitarMarca(entera, 'ss', 'ss-3b'));
      expect(toca(aMedias)).toBe('ss-3b');
      const acabada = saltar(aMedias, 'ss-3b');
      expect([serie(acabada, 'ss-3a').hecha, paso(acabada, 'ss-3a').hecho, toca(acabada)]).toEqual([min(3), true, null]);
      // Saltar la vuelta entera, cuando está a medias, salta solo lo que faltaba.
      expect(saltar(aMedias)).toEqual(acabada);
    });

    it('el ejercicio saltado de una vuelta ya hecha se recupera solo, y uno ya marcado no cambia nada', () => {
      const e = hecha(saltar(entrenar(lista(superserie(2)), s(0)), 'ss-1b'), min(1));
      const x = hacerAhora(e, 'ss-1b');
      expect([toca(x), serie(x, 'ss-1b').saltada]).toEqual(['ss-1b', false]);
      const y = hecha(x, min(2));
      expect([serie(y, 'ss-1a').hecha, serie(y, 'ss-1b').hecha]).toEqual([min(1), min(2)]);
      expect(hacerAhora(e, 'ss-1a')).toBe(e);
      expect(hacerAhora(e, 'no-esta')).toBe(e);
      expect(hacerAhora(acabar(e), 'ss-2a').directo).toBeNull();
    });

    it('en «Corregir», saltar quita la marca de ese ejercicio y la vuelta sigue hecha con el otro', () => {
      const e = hecha(entrenar(lista(superserie(3, { repeticiones: '10' })), s(0)), min(1));
      const x = saltarDeLoHecho(e, 'ss-1b');
      expect([serie(x, 'ss-1a'), serie(x, 'ss-1b')]).toMatchObject([{ hecha: min(1), saltada: false }, { hecha: null, saltada: true }]);
      expect([paso(x, 'ss-1a').hecho, toca(x), loUltimo(x)?.id]).toEqual([true, 'ss-2a', 'ss-1a']);
      // Sin el otro, la vuelta queda saltada, y no vuelve a tocar.
      const nada = saltarDeLoHecho(x, 'ss-1a');
      expect([paso(nada, 'ss-1a'), toca(nada)]).toMatchObject([{ hecho: false, falta: false }, 'ss-2a']);
      expect(saltarDeLoHecho(e, 'no-esta')).toBe(e);
      // Una carrera no tiene otro ejercicio con el que seguir hecha.
      const corrida = hecha(entrenar(lista(cinta({ kilometros: '2' }), ejercicio('press', 1)), s(0)), min(12));
      expect(saltarDeLoHecho(corrida, 'cinta')).toBe(corrida);
    });
  });

  describe('los números', () => {
    const e = hecha(entrenar(lista(ejercicio('press', 4)), s(0)), min(1));
    /** La primera serie hecha con 60 × 8. */
    const conUna = cambiarSerie(e, 'press', 'press-1', { peso: '60', repeticiones: '8' });
    const vistos = (x: EntrenoEnEdicion, id = toca(x) ?? '') => numerosQueSeVen(x, paso(x, id)).map((n) => `${n.peso} × ${n.repeticiones}`);

    it('salen los de la serie de antes, y no se apuntan hasta marcarla', () => {
      expect(vistos(conUna)).toEqual(['60 × 8']);
      expect(serie(conUna, 'press-2')).toMatchObject({ peso: '', repeticiones: '' });
      expect(serie(hecha(conUna, min(3)), 'press-2')).toMatchObject({ peso: '60', repeticiones: '8', hecha: min(3) });
      // De las de antes, los de la última.
      const conDos = hecha(cambiarLoQueToca(conUna, (x) => cambiarSerie(x, 'press', 'press-2', { peso: '65' })), min(3));
      expect([toca(conDos), vistos(conDos)]).toEqual(['press-3', ['65 × 8']]);
      // Los suyos van primero, aunque solo tenga uno.
      const conPlan = cambiarSerie(conUna, 'press', 'press-2', { peso: '62,5' });
      expect(vistos(conPlan)).toEqual(['62,5 × ']);
      // Los de una saltada no valen: se miran los de antes. Y los de detrás, tampoco.
      const saltada = saltar(cambiarSerie(conUna, 'press', 'press-2', { peso: '100', repeticiones: '1' }));
      expect([toca(saltada), vistos(saltada)]).toEqual(['press-3', ['60 × 8']]);
      expect(vistos(cambiarSerie(e, 'press', 'press-4', { peso: '70' }), 'press-2')).toEqual([' × ']);
    });

    it('al cambiar uno se apuntan los que se ven, y desde entonces salen los suyos aunque se borren', () => {
      const x = cambiarLoQueToca(conUna, (y) => cambiarSerie(y, 'press', 'press-2', { repeticiones: '' }));
      expect([serie(x, 'press-2'), x.directo]).toMatchObject([{ peso: '60', repeticiones: '' }, { toca: 'press-2', editada: true }]);
      const borrados = cambiarLoQueToca(x, (y) => cambiarSerie(y, 'press', 'press-2', { peso: '' }));
      expect(vistos(borrados)).toEqual([' × ']);
      // En otra que no es la que toca siguen saliendo los de antes.
      expect(vistos(borrados, 'press-3')).toEqual(['60 × 8']);
      expect(vistos(cambiarLoQueToca(borrados, (y) => cambiarSerie(y, 'press', 'press-2', { peso: '65' })))).toEqual(['65 × ']);
      // Los botones parten del número que se ve.
      expect(vistos(cambiarLoQueToca(conUna, (y) => pasoDeSerie(y, 'press', 'press-2', 'peso', 1)))).toEqual(['62,5 × 8']);
      // Solo cuenta mientras toque la misma: al pasar a la siguiente vuelven a salir los de antes.
      const siguiente = hecha(borrados, min(3));
      expect([toca(siguiente), siguiente.directo?.editada, vistos(siguiente)]).toEqual(['press-3', false, ['60 × 8']]);
      const deVuelta = hacerAhora(hacerAhora(borrados, 'press-4'), 'press-2');
      expect([deVuelta.directo?.editada, vistos(deVuelta)]).toEqual([false, ['60 × 8']]);
      // Tampoco cuenta en la misma serie de otro ejercicio, que enseña los de su primera.
      const conRemo = { ...borrados, bloques: [...borrados.bloques, ejercicio('remo', 2)] };
      const enRemo = hacerAhora(cambiarSerie(conRemo, 'remo', 'remo-1', { peso: '50', repeticiones: '10' }), 'remo-2');
      expect([toca(enRemo), enRemo.directo?.editada, vistos(enRemo)]).toEqual(['remo-2', false, ['50 × 10']]);
      // Sin nada que toque no cambia nada.
      const acabado = acabar(conUna);
      expect(cambiarLoQueToca(acabado, (y) => cambiarSerie(y, 'press', 'press-2', { peso: '1' }))).toBe(acabado);
    });

    it('en una superserie, cambiar los de un ejercicio apunta también los del otro, y lo marcado o saltado no se toca', () => {
      let x = hecha(entrenar(lista(superserie(3)), s(0)), min(1));
      x = cambiarSerie(cambiarSerie(x, 'ss', 'ss-1a', { peso: '60', repeticiones: '8' }), 'ss', 'ss-1b', { peso: '50', repeticiones: '12' });
      expect(vistos(x)).toEqual(['60 × 8', '50 × 12']);
      const cambiada = cambiarLoQueToca(x, (y) => cambiarSerie(y, 'ss', 'ss-2a', { repeticiones: '7' }));
      expect([serie(cambiada, 'ss-2a'), serie(cambiada, 'ss-2b')]).toMatchObject([{ peso: '60', repeticiones: '7' }, { peso: '50', repeticiones: '12' }]);
      const sinRemo = hecha(saltar(x, 'ss-2b'), min(3));
      expect(serie(sinRemo, 'ss-2b')).toMatchObject({ peso: '', repeticiones: '', hecha: null, saltada: true });
      // Una marcada sin números en una vuelta a medias enseña los suyos, que son ninguno.
      const aMedias = marcarHecha(x, 'ss', 'ss-2a', min(2));
      expect([toca(aMedias), vistos(aMedias)]).toEqual(['ss-2b', [' × ', '50 × 12']]);
      expect(serie(hecha(aMedias, min(4)), 'ss-2a')).toMatchObject({ peso: '', hecha: min(2) });
    });

    it('en un ejercicio por tiempo, los segundos se quedan al marcar y salen en la serie siguiente', () => {
      const plancha = cambiarSerie(entrenar(lista(ejercicio('plancha', 3)), s(0)), 'plancha', 'plancha-1', { segundos: '45' });
      const conUnaHecha = hecha(plancha, min(1));
      expect(serie(conUnaHecha, 'plancha-1')).toMatchObject({ segundos: '45', hecha: min(1) });
      expect(numerosQueSeVen(conUnaHecha, paso(conUnaHecha, 'plancha-2'))).toEqual([{ repeticiones: '', peso: '', segundos: '45' }]);
      expect(serie(hecha(conUnaHecha, min(3)), 'plancha-2')).toMatchObject({ segundos: '45', hecha: min(3) });
    });

    it('«Acabar» deja apuntados los que se ven de lo que tocaba, sin marcarlo', () => {
      const x = acabar(conUna);
      expect([x.directo, x.empezado]).toEqual([null, s(0)]);
      expect(serie(x, 'press-2')).toMatchObject({ peso: '60', repeticiones: '8', hecha: null });
      expect(serie(x, 'press-3')).toMatchObject({ peso: '', repeticiones: '' });
      // Una vez entero, no hay nada que apuntar.
      const entero = seguirElBoton(conUna, 2).x;
      expect(acabar(entero)).toEqual({ ...entero, directo: null });
    });
  });

  describe('la carrera en cinta', () => {
    it('es un paso más, y después de calentar falta elegir el primer ejercicio', () => {
      const e = hecha(entrenar(lista(cinta({ kilometros: '2' }), ejercicio('press', 2)), s(0)), min(12));
      expect([e.bloques[0], toca(e)]).toMatchObject([{ hecha: min(12), kilometros: '2' }, 'press-1']);
      const calentado = hecha(entrenar(anadirCarrera(lista(), 'cinta'), s(0)), min(12));
      expect(botones(calentado)).toEqual(['otro ejercicio']);
      // Al final, elegida en «Entrenar», y al acabarla el entreno está entero.
      const alFinal = otraCarrera(hecha(entrenar(lista(ejercicio('press', 1)), s(0)), min(1)), 'final');
      expect(toca(alFinal)).toBe('final');
      expect(botones(hecha(alFinal, min(20)))).toEqual(['acabar', 'otro ejercicio']);
      // Se salta y se recupera como una serie.
      const saltada = saltar(entrenar(lista(cinta(), ejercicio('press', 1)), s(0)));
      expect([saltada.bloques[0], toca(saltada)]).toMatchObject([{ saltada: true }, 'press-1']);
      expect(hacerAhora(saltada, 'cinta').bloques[0]).toMatchObject({ saltada: false });
    });

    it('la que se añade en la lista entrenando nace marcada, a la hora de empezar, y no cambia lo que toca', () => {
      const conAbierto = hecha(entrenar(lista(ejercicio('press', 1), ejercicio('remo', 2)), s(0)), min(1));
      const haciendo = otra(conAbierto);
      for (const antes of [conAbierto, haciendo]) {
        const x = ajustar(antes, apuntarCarrera(antes, 'calentar'));
        expect(x.bloques[2]).toMatchObject({ tipo: 'carrera', id: 'calentar', hecha: s(0), saltada: false });
        expect([toca(x), botones(x)]).toEqual([toca(antes), botones(antes)]);
      }
      // Cuenta como corrida antes de empezar, y así entra en la duración.
      const seguido = [4, 7, 10].reduce((x, m) => otra(hecha(x, min(m))), haciendo);
      const y = cambiarCarrera(apuntarCarrera(seguido, 'calentar'), 'calentar', { kilometros: '2', minutos: '12' });
      expect([minutosMedidos(y), carrerasFueraDeLoMedido(y)]).toEqual([10, 12]);
      // Si no: se tocó «Entrenar» y lo primero fue correr. Los doce minutos ya están en el rato de antes de la primera serie.
      const trasCorrer = hecha(entrenar(lista(ejercicio('press', 1)), s(0)), min(15));
      const z = cambiarCarrera(apuntarCarrera(trasCorrer, 'calentar'), 'calentar', { kilometros: '2', minutos: '12' });
      expect([minutosMedidos(z), carrerasFueraDeLoMedido(z)]).toEqual([15, 0]);
      // En un entreno marcado antes de que existiera «Entrenar», a su primera marca.
      const deAntes = entrenar(marcarHecha(lista(ejercicio('press', 2)), 'press', 'press-1', min(-10)), s(0));
      expect([deAntes.empezado, apuntarCarrera(deAntes, 'calentar').bloques[1]]).toMatchObject([null, { hecha: min(-10) }]);
    });

    it('la que se apunta después de «Acabar» cuenta igual que antes; si no se ha empezado, se añade para hacerla', () => {
      // Veinte minutos nada más tocar «Entrenar», y la primera serie, a los veintidós.
      const plan = lista(ejercicio('press', 3));
      const e = [22, 25, 28].reduce((x, m) => hecha(x, min(m)), entrenar(plan, s(0)));
      for (const antes of [e, acabar(e)]) {
        const x = cambiarCarrera(apuntarCarrera(antes, 'cinta'), 'cinta', { kilometros: '4', minutos: '20' });
        expect([x.bloques[1], minutosMedidos(x), carrerasFueraDeLoMedido(x)]).toMatchObject([{ hecha: s(0) }, 28, 0]);
        // Y no se pregunta si se hizo.
        expect(sinMarcar(x, nombresDeLosBloques(x, EJERCICIOS))).toEqual([]);
      }
      // Sin tocar «Entrenar» es parte del plan, y en uno marcado antes de que existiera va por su sitio en la lista.
      const aMano = marcarHecha(plan, 'press', 'press-1', s(0));
      for (const x of [plan, aMano]) expect(apuntarCarrera(x, 'cinta').bloques[1]).toMatchObject({ hecha: null });
      // Si ese se sigue con «Seguir entrenando», ya se está entrenando.
      expect(apuntarCarrera(entrenar(aMano, min(5)), 'cinta').bloques[1]).toMatchObject({ hecha: s(0) });
    });

    it('el día en que solo se corre también nace marcada, y se pregunta por las series, se apunte antes o después de acabar', () => {
      const enMarcha = entrenar(lista(ejercicio('press', 3, { repeticiones: '8', peso: '60' })), s(0));
      // Se vuelve de correr y se apunta, se toca antes «Acabar», o se ha corrido tanto que el entreno se ha parado solo.
      const parado = alDia(enMarcha, min(31));
      expect([parado.directo, parado.empezado]).toEqual([null, s(0)]);
      for (const antes of [enMarcha, acabar(enMarcha), parado]) {
        const x = cambiarCarrera(apuntarCarrera(antes, 'cinta'), 'cinta', { kilometros: '4', minutos: '27' });
        expect(x.bloques[1]).toMatchObject({ hecha: s(0) });
        expect(sinMarcar(x, nombresDeLosBloques(x, EJERCICIOS))).toEqual(['Press banca, serie 1', 'Press banca, serie 2', 'Press banca, serie 3']);
        const { entreno } = validar(cambiarEntreno(sinLoQueNoSeMarco(x), { minutos: '27', esfuerzo: 7 }), EJERCICIOS, HOY);
        expect(entreno?.bloques).toMatchObject([{ metrosCorridos: 4000, series: [] }]);
      }
    });

    it('quitarle la marca a una recién apuntada, sin haber hecho nada, no cambia lo que toca', () => {
      const e = entrenar(lista(ejercicio('press', 3)), s(0));
      const conCinta = ajustar(e, apuntarCarrera(e, 'cinta'));
      const sinMarca = ajustar(conCinta, quitarMarcaDeCarrera(conCinta, 'cinta'));
      expect([toca(conCinta), toca(sinMarca), sinMarca.bloques[1]]).toMatchObject(['press-1', 'press-1', { hecha: null }]);
      // Con una serie hecha, igual.
      const conUna = hecha(conCinta, min(1));
      expect(toca(ajustar(conUna, quitarMarcaDeCarrera(conUna, 'cinta')))).toBe('press-2');
    });

    it('una añadida al plan en la lista, sin haber hecho nada, no dice que se esté entrenando, y al empezar otra vez falta', () => {
      // Se toca «Entrenar» en casa y, preparando la lista, se añade la cinta, que nace marcada.
      const enCasa = entrenar({ ...lista(ejercicio('press', 3)), fecha: '2026-12-13', hora: '21:00' }, min(-60));
      const conCinta = cambiarCarrera(apuntarCarrera(enCasa, 'cinta'), 'cinta', { kilometros: '3', minutos: '20' });
      expect(ultimaMarca(conCinta)).toBe(min(-60));
      // A la media hora se para, y se puede empezar otra vez, también al día siguiente, desde entonces.
      expect(alDia(conCinta, min(-30))).toBe(conCinta);
      const parado = alDia(conCinta, min(-29));
      expect([parado.directo, sePuedeEntrenar(parado, min(24 * 60))]).toEqual([null, true]);
      const enElGimnasio = entrenar(parado, s(0));
      expect(enElGimnasio).toMatchObject({ fecha: HOY, hora: '18:05', empezado: s(0), directo: { toca: 'press-1' } });
      // Da igual cuánto haya pasado, y que se parara solo o con «Acabar».
      expect(entrenar(acabar(conCinta), min(-55)).bloques[1]).toMatchObject({ hecha: null });
      // En casa no se corrió: toca detrás de las series, y si se acaba sin correrla se pregunta por ella.
      const x = [5, 10, 15].reduce((y, m) => hecha(y, min(m)), enElGimnasio);
      expect([toca(x), sinMarcar(x, nombresDeLosBloques(x, EJERCICIOS))]).toEqual(['cinta', ['Carrera en cinta']]);
      const sinCorrerla = sinLoQueNoSeMarco(acabar(x));
      expect([minutosMedidos(sinCorrerla), carrerasFueraDeLoMedido(sinCorrerla)]).toEqual([15, 0]);
      // Con algo hecho después, sí se está entrenando: aguanta las cuatro horas, y seguir no cambia la hora.
      const empezado = hecha(conCinta, min(-50));
      expect(alDia(empezado, min(-50) + MAXIMO_MEDIDO_MS)).toBe(empezado);
      expect(entrenar(acabar(empezado), s(0))).toMatchObject({ hora: '17:05', empezado: min(-60) });
    });

    it('la que ya estaba en la lista y se corrió fuera de su sitio cuenta una sola vez', () => {
      let e = hacerAhora(entrenar(lista(cinta({ kilometros: '3', minutos: '20' }), ejercicio('press', 2), ejercicio('remo', 2)), s(0)), 'press-1');
      e = hecha(hecha(e, min(3)), min(6));
      expect(toca(e)).toBe('cinta');
      e = hecha(hecha(hecha(e, min(28)), min(32)), min(35));
      expect([minutosMedidos(e), carrerasFueraDeLoMedido(e)]).toEqual([35, 0]);
    });
  });

  describe('los cambios en la lista mientras se entrena', () => {
    const e = hecha(entrenar(lista(ejercicio('press', 3), ejercicio('remo', 2)), s(0)), min(1));
    const quitar = (x: EntrenoEnEdicion, bloque: string, id: string) => ajustar(x, quitarVuelta(x, bloque, id));

    it('quitar lo que tocaba sigue en su ejercicio, y quitar el ejercicio entero pasa a lo que falte', () => {
      expect(toca(e)).toBe('press-2');
      expect(toca(quitar(e, 'press', 'press-2'))).toBe('press-3');
      expect(toca(quitar(e, 'press', 'press-3'))).toBe('press-2');
      expect(toca(quitar(e, 'press', 'press-1'))).toBe('press-2');
      expect(toca(ajustar(e, quitarBloque(e, 'press')))).toBe('remo-1');
      // Con el press a medias, quitar la serie de remo que tocaba sigue en el remo.
      const enRemo = hacerAhora(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 3)), s(0)), 'remo-1');
      expect(toca(quitar(enRemo, 'remo', 'remo-1'))).toBe('remo-2');
      const enLaDos = hacerAhora(enRemo, 'remo-2');
      expect(toca(quitar(enLaDos, 'remo', 'remo-2'))).toBe('remo-3');
      // Y quitar otra cosa no cambia lo que toca ni borra que se estaban cambiando sus números.
      const editando = cambiarLoQueToca(enLaDos, (y) => cambiarSerie(y, 'remo', 'remo-2', { peso: '50' }));
      expect(ajustar(editando, quitarBloque(editando, 'press')).directo).toMatchObject({ toca: 'remo-2', editada: true });
    });

    it('si se quita la marca de lo último que se hizo, vuelve a tocar; la de otra serie espera su turno', () => {
      const x = ajustar(e, quitarMarca(e, 'press', 'press-1'));
      expect(toca(x)).toBe('press-1');
      const conDos = hecha(e, min(2));
      const sinLaUno = ajustar(conDos, quitarMarca(conDos, 'press', 'press-1'));
      expect(toca(sinLaUno)).toBe('press-3');
      expect(toca(hecha(sinLaUno, min(3)))).toBe('press-1');
      const corrida = hecha(entrenar(lista(cinta({ kilometros: '2' }), ejercicio('press', 1)), s(0)), min(12));
      expect(toca(ajustar(corrida, quitarMarcaDeCarrera(corrida, 'cinta')))).toBe('cinta');
    });

    it('al enlazar, lo que queda a medias vuelve a tocar, y marcarlo no cambia la hora de lo ya hecho', () => {
      const x = ajustar(e, enlazar(e, 'press', nuevoId));
      expect(toca(x)).toBe('remo-1');
      const y = hecha(x, min(3));
      expect([serie(y, 'press-1').hecha, serie(y, 'remo-1').hecha, toca(y)]).toEqual([min(1), min(3), 'press-2']);
      // La vuelta se acabó cuando se marcó lo último.
      expect(loUltimo(y)).toMatchObject({ b: 0, v: 0, hecho: true, marcado: min(3) });
      // El press tenía una serie más: el hueco del remo no toca, y al separar se va.
      const z = hecha(hecha(y, min(5)), min(7));
      expect(ej(z, 0).vueltas.map((vuelta) => vuelta.series.map((x2) => x2.hecha !== null))).toEqual([[true, true], [true, true], [true, false]]);
      expect(botones(z)[0]).toBe('acabar');
      const sueltos = ajustar(z, separar(z, 'press', nuevoId));
      expect([enUnaLista(sueltos), botones(sueltos)[0]]).toEqual([[3, 2], 'acabar']);
    });

    it('lo que se dejó a medias para hacer otra cosa espera su turno, aunque se cambie la lista', () => {
      const conDos = hecha(entrenar(lista(superserie(1), ejercicio('press', 1), ejercicio('curl', 1)), s(0)), min(1));
      const enCurl = hacerAhora(ajustar(conDos, quitarMarca(conDos, 'ss', 'ss-1b')), 'curl-1');
      expect(toca(enCurl)).toBe('curl-1');
      expect(toca(ajustar(enCurl, quitarBloque(enCurl, 'press')))).toBe('curl-1');
    });

    it('al separar una superserie entera, lo último que se hizo es el segundo ejercicio', () => {
      const entera = seguirElBoton(entrenar(lista(superserie(2)), s(0))).x;
      const sueltos = ajustar(entera, separar(entera, 'ss', () => 'el-remo'));
      expect(sueltos.bloques.map((bloque) => bloque.id)).toEqual(['ss', 'el-remo']);
      expect(botones(sueltos)).toEqual(['acabar', 'otro ejercicio', 'otra serie de el-remo']);
    });

    it('al separar a mitad de una vuelta, sigue tocando lo mismo', () => {
      const x = entrenar(lista(superserie(2)), s(0));
      const soloRemo = saltar(x, 'ss-1a');
      expect(toca(soloRemo)).toBe('ss-1b');
      expect(toca(ajustar(soloRemo, separar(soloRemo, 'ss', nuevoId)))).toBe('ss-1b');
    });

    it('con el entreno entero, lo que se añade en la lista pasa a tocar; con uno abierto, elige la persona', () => {
      const entero = seguirElBoton(e, 2).x;
      expect(botones(entero)[0]).toBe('acabar');
      expect(toca(ajustar(entero, anadirVuelta(entero, 'press', ['press-4'])))).toBe('press-4');
      expect(toca(ajustar(entero, anadirEjercicio(entero, 'curl', 'curl', 'curl-1')))).toBe('curl-1');
      const abierto = hecha(entrenar(lista(ejercicio('press', 1)), s(0)), min(1));
      expect(botones(ajustar(abierto, anadirEjercicio(abierto, 'curl', 'curl', 'curl-1')))).toEqual(['otra serie de press', 'pasar a curl-1']);
      expect(toca(ajustar(abierto, anadirVuelta(abierto, 'press', ['press-2'])))).toBe('press-2');
      // Sin entrenar no toca nada.
      const parado = acabar(entero);
      expect(ajustar(parado, anadirVuelta(parado, 'press', ['press-4'])).directo).toBeNull();
    });
  });

  describe('empezar y dejar de estar en marcha', () => {
    it('«Entrenar» pone el día y la hora de ahora, también en lo preparado otro día o con la hora cambiada', () => {
      const deAyer = { ...lista(ejercicio('press', 1)), fecha: '2026-12-13', hora: '22:00' };
      expect(entrenar(deAyer, s(0))).toMatchObject({ fecha: HOY, hora: '18:05', empezado: s(0), directo: { desde: s(0), toca: 'press-1', editada: false } });
      expect(entrenar(elegirHora(deAyer, '18:00', alas(18)), s(0))).toMatchObject({ fecha: HOY, hora: '18:05' });
      const deHoy = lista(ejercicio('press', 1));
      // Una hora de hoy que ya había pasado al elegirla dice cuándo se empezó: se queda, también si después se acepta el día.
      const alasCincoYMedia = elegirHora(deHoy, '17:30', alas(18));
      expect(entrenar(alasCincoYMedia, s(0))).toMatchObject({ hora: '17:30', horaElegida: alas(18) });
      expect(entrenar(elegirDia(alasCincoYMedia, HOY, HOY), s(0))).toMatchObject({ hora: '17:30' });
      expect(entrenar({ ...alasCincoYMedia, hora: null }, s(0))).toMatchObject({ hora: '18:05' });
      expect(entrenar(deHoy, s(0))).toMatchObject({ fecha: HOY, hora: '18:05' });
      // Con algo ya marcado no se toca: el entreno empezó entonces.
      const empezado = acabar(hecha(entrenar(alasCincoYMedia, s(0)), min(1)));
      expect(entrenar(empezado, min(5))).toMatchObject({ fecha: HOY, hora: '17:30', empezado: s(0) });
      const sinElegir = acabar(hecha(entrenar(deHoy, s(0)), min(1)));
      expect(entrenar(sinElegir, min(5))).toMatchObject({ fecha: HOY, hora: '18:05', empezado: s(0) });
      // Y con el entreno en marcha no cambia nada.
      const enMarcha = hacerAhora(entrenar(lista(ejercicio('press', 1), ejercicio('remo', 1)), s(0)), 'remo-1');
      expect(entrenar(enMarcha, min(5))).toBe(enMarcha);
    });

    it('elegir el día no es elegir la hora: la de preparar la lista, o la de un toque anterior, no se queda', () => {
      // Preparado la víspera a las cuatro de la tarde, y hoy se le cambia el día.
      const deAyer = { ...lista(ejercicio('press', 1)), fecha: '2026-12-13', hora: '16:00' };
      expect(entrenar(elegirDia(deAyer, HOY, HOY), s(0))).toMatchObject({ fecha: HOY, hora: '18:05' });
      // Preparado hoy por la mañana, se abre el calendario y se acepta el día.
      const deHoy = { ...lista(ejercicio('press', 1)), hora: '09:00' };
      expect(entrenar(elegirDia(deHoy, HOY, HOY), s(0))).toMatchObject({ hora: '18:05' });
      // La que eligió ayer la persona la cambia «Entrenar», y esa ya no la ha elegido nadie: se toca en casa, se para solo y se vuelve a tocar en el gimnasio.
      const enCasa = entrenar(elegirHora(deAyer, '16:30', alas(17, 0, 13)), min(-120));
      expect(enCasa).toMatchObject({ fecha: HOY, hora: '16:05', horaElegida: null });
      expect(entrenar(alDia(enCasa, s(0)), s(0))).toMatchObject({ fecha: HOY, hora: '18:05', empezado: s(0) });
      // La que se elige después, con el entreno en marcha, sí se queda.
      const corregida = elegirHora(enCasa, '15:50', alas(16, 10));
      expect(entrenar(alDia(corregida, s(0)), s(0))).toMatchObject({ hora: '15:50', empezado: s(0) });
    });

    it('una hora que no había llegado al elegirla era un plan: si se empieza más tarde, se pone la de ahora', () => {
      const deHoy = lista(ejercicio('press', 1));
      expect(entrenar(elegirHora(deHoy, '17:30', alas(10)), s(0))).toMatchObject({ hora: '18:05', horaElegida: null });
      expect(entrenar(elegirHora(deHoy, '19:00', alas(10)), s(0))).toMatchObject({ hora: '18:05' });
      // La del minuto en que se elige ya ha llegado, y la del siguiente, no.
      expect(entrenar(elegirHora(deHoy, '18:05', alas(18, 5)), alas(18, 7))).toMatchObject({ hora: '18:05' });
      expect(entrenar(elegirHora(deHoy, '18:06', alas(18, 5)), alas(18, 7))).toMatchObject({ hora: '18:07' });
      // Si se elige otra vez, cuenta la última.
      const cambiada = elegirHora(elegirHora(deHoy, '19:00', alas(10)), '17:50', alas(18));
      expect(entrenar(cambiada, s(0))).toMatchObject({ hora: '17:50', horaElegida: alas(18) });
      const otroPlan = elegirHora(elegirHora(deHoy, '09:00', alas(10)), '17:50', alas(10, 1));
      expect(entrenar(otroPlan, s(0))).toMatchObject({ hora: '18:05', horaElegida: null });
    });

    it('en una lista de la víspera da igual elegir antes la hora o el día', () => {
      const deAyer = { ...lista(ejercicio('press', 1)), fecha: '2026-12-13', hora: '21:00' };
      const planes = [
        // Hoy a las diez, para las cinco de la tarde.
        elegirDia(elegirHora(deAyer, '17:00', alas(10)), HOY, HOY),
        elegirHora(elegirDia(deAyer, HOY, HOY), '17:00', alas(10)),
        // La víspera, para las ocho de la mañana o para esa misma tarde, sin ir, y hoy solo se le cambia el día.
        elegirDia(elegirHora(deAyer, '08:00', alas(21, 2, 13)), HOY, HOY),
        elegirDia(elegirHora(deAyer, '16:00', alas(10, 0, 13)), HOY, HOY),
        // Hoy a las tres, ayer a las cinco por error, y se vuelve a poner hoy.
        elegirDia(elegirHora(elegirDia(deAyer, '2026-12-13', HOY), '17:00', alas(15)), HOY, HOY),
      ];
      expect(planes.map((plan) => entrenar(plan, s(0)))).toMatchObject(planes.map(() => ({ fecha: HOY, hora: '18:05', horaElegida: null })));
      // A las seis se dice que se empezó a las cinco y media: se queda, en los dos órdenes.
      const dichas = [elegirDia(elegirHora(deAyer, '17:30', alas(18)), HOY, HOY), elegirHora(elegirDia(deAyer, HOY, HOY), '17:30', alas(18))];
      expect(dichas.map((dicha) => entrenar(dicha, s(0)))).toMatchObject(dichas.map(() => ({ fecha: HOY, hora: '17:30', horaElegida: alas(18) })));
    });

    it('se puede entrenar lo preparado la víspera; no lo de un día pasado, lo que se corrige ni lo que se marcó hace más de cuatro horas', () => {
      const preparado = { ...lista(ejercicio('press', 1)), fecha: '2026-12-13' };
      expect(sePuedeEntrenar(preparado, s(0))).toBe(true);
      expect(sePuedeEntrenar({ ...preparado, fechaElegida: true }, s(0))).toBe(true);
      expect(sePuedeEntrenar({ ...preparado, fechaElegida: true, deOtroDia: true }, s(0))).toBe(false);
      expect(sePuedeEntrenar({ ...preparado, selloLeido: T }, s(0))).toBe(false);
      const empezado = acabar(hecha(entrenar(lista(ejercicio('press', 2)), s(0)), min(1)));
      expect(sePuedeEntrenar(empezado, min(1) + MAXIMO_MEDIDO_MS)).toBe(true);
      expect(sePuedeEntrenar(empezado, min(1) + MAXIMO_MEDIDO_MS + 1)).toBe(false);
      // Lo que se está haciendo ahora se puede seguir, aunque se le ponga el día de ayer pasada la medianoche.
      expect(sePuedeEntrenar({ ...empezado, deOtroDia: true }, min(5))).toBe(true);
      // Si se sigue cerca de las cuatro horas, mientras esté en marcha se puede, aunque lo último que se marcó sea de hace más.
      const seguido = entrenar(empezado, min(231));
      expect([sePuedeEntrenar(seguido, min(250)), alDia(seguido, min(250))]).toEqual([true, seguido]);
      expect(sePuedeEntrenar({ ...seguido, selloLeido: T }, min(250))).toBe(false);
    });

    it('sin marcar nada deja de estar en marcha a la media hora, y con algo marcado, a las cuatro horas', () => {
      const enCasa = entrenar(lista(ejercicio('press', 2)), s(0));
      expect(alDia(enCasa, min(30))).toBe(enCasa);
      expect(alDia(enCasa, min(30) + 1).directo).toBeNull();
      // Al volver a tocarlo en el gimnasio, se cuenta desde entonces, y la hora es esa.
      expect(entrenar(alDia(enCasa, min(90)), min(90))).toMatchObject({ fecha: HOY, hora: '19:35', empezado: min(90) });
      // Al pararse no se apuntan los números que se veían en una serie sin hacer.
      const enLaSegunda = hacerAhora(cambiarSerie(enCasa, 'press', 'press-1', { repeticiones: '8' }), 'press-2');
      expect(numerosQueSeVen(enLaSegunda, paso(enLaSegunda, 'press-2'))).toMatchObject([{ repeticiones: '8' }]);
      expect(alDia(enLaSegunda, min(31))).toEqual({ ...enLaSegunda, directo: null });
      // Si se sigue más tarde y se quita la marca de lo único hecho, la media hora va desde que se siguió.
      const denuevo = entrenar(acabar(hecha(enCasa, min(1))), min(40));
      const sinNada = ajustar(denuevo, quitarMarca(denuevo, 'press', 'press-1'));
      expect(alDia(sinNada, min(70))).toBe(sinNada);
      expect(alDia(sinNada, min(70) + 1).directo).toBeNull();

      const e = cambiarSerie(hecha(enCasa, min(10)), 'press', 'press-1', { repeticiones: '8' });
      expect(alDia(e, min(10) + MAXIMO_MEDIDO_MS)).toBe(e);
      const pasadas = alDia(e, min(10) + MAXIMO_MEDIDO_MS + 1);
      // Es como tocar «Acabar»: los números que se veían se quedan apuntados.
      expect([pasadas.directo, serie(pasadas, 'press-2').repeticiones]).toEqual([null, '8']);
      // Si se sigue después de acabar, cuenta desde entonces.
      const seguido = entrenar(acabar(e), min(200));
      expect(alDia(seguido, min(200) + MAXIMO_MEDIDO_MS)).toBe(seguido);
      expect(alDia(seguido, min(200) + MAXIMO_MEDIDO_MS + 1).directo).toBeNull();
      expect(alDia(acabar(e), min(9999)).directo).toBeNull();
    });

    it('si lo primero es la cinta, que no se marca hasta acabarla, espera sus minutos y media hora más, hasta dos horas', () => {
      const corriendo = (minutos: string) => entrenar(lista(cinta({ kilometros: '7', minutos }), ejercicio('press', 2)), s(0));
      for (const [minutos, espera] of [['10', 40], ['40', 70], ['100', 120], ['', 120]] as const) {
        const e = corriendo(minutos);
        expect([minutos, alDia(e, min(espera)), alDia(e, min(espera) + 1).directo]).toEqual([minutos, e, null]);
      }
      // Con cuarenta minutos de cinta, el entreno cuenta desde que se tocó «Entrenar».
      const x = hecha(hecha(alDia(corriendo('40'), min(40)), min(40)), min(55));
      expect([x.hora, minutosMedidos(x), carrerasFueraDeLoMedido(x)]).toEqual(['18:05', 55, 0]);
      // Con diez de calentamiento preparados en casa, en el gimnasio se empieza otra vez.
      expect(entrenar(alDia(corriendo('10'), min(90)), min(90))).toMatchObject({ hora: '19:35', empezado: min(90) });
      // Si se deja para luego, lo que toca es una serie, y vuelve a ser media hora.
      expect(alDia(hacerAhora(corriendo('40'), 'press-1'), min(30) + 1).directo).toBeNull();
    });

    it('si el reloj del móvil se atrasa a mitad, siempre hay por dónde seguir', () => {
      const e = hecha(entrenar(lista(ejercicio('press', 2), ejercicio('remo', 1)), s(0)), min(25));
      // El remo se marca con una hora anterior a la del press, así que lo último sigue siendo el press.
      const x = hecha(hacerAhora(e, 'remo-1'), min(16));
      expect([toca(x), botones(x)]).toEqual([null, ['pasar a press-2', 'otro ejercicio']]);
    });
  });

  describe('al guardar', () => {
    const nombres = (e: EntrenoEnEdicion) => nombresDeLosBloques(e, EJERCICIOS);
    const conEsfuerzo = (e: EntrenoEnEdicion) => cambiarEntreno(e, { esfuerzo: 7, minutos: '60' });
    const guardadas = (e: EntrenoEnEdicion) => {
      const { entreno, errores } = validar(conEsfuerzo(e), EJERCICIOS, HOY);
      return errores ?? entreno.bloques.flatMap((bloque) => (bloque.series.length === 0 ? [bloque.id] : bloque.series.map((x) => x.id)));
    };

    it('se pregunta por lo que tiene números y no se marcó, y con un no se queda fuera solo eso', () => {
      const plan = lista(ejercicio('press', 3, { peso: '60', repeticiones: '8' }), cinta({ kilometros: '2' }));
      // Sin nada marcado es un entreno apuntado a mano, y se guarda entero.
      expect([sinMarcar(plan, nombres(plan)), guardadas(sinLoQueNoSeMarco(plan))]).toEqual([[], ['press-1', 'press-2', 'press-3', 'cinta']]);
      const e = acabar(hecha(entrenar(plan, s(0)), min(1)));
      expect(sinMarcar(e, nombres(e))).toEqual(['Press banca, serie 2', 'Press banca, serie 3', 'Carrera en cinta']);
      expect(guardadas(e)).toEqual(['press-1', 'press-2', 'press-3', 'cinta']);
      expect(guardadas(sinLoQueNoSeMarco(e))).toEqual(['press-1']);
      // Por lo saltado no se pregunta, ni se guarda.
      const saltado = saltar(saltar(hecha(entrenar(plan, s(0)), min(1))));
      expect([sinMarcar(saltado, nombres(saltado)), guardadas(saltado)]).toEqual([['Carrera en cinta'], ['press-1', 'cinta']]);
      const sinCinta = acabar(saltar(saltado));
      expect([sinMarcar(sinCinta, nombres(sinCinta)), guardadas(sinCinta)]).toEqual([[], ['press-1']]);
    });

    it('con solo una carrera apuntada en la lista, ya hay algo marcado: se pregunta por las series', () => {
      const e = entrenar(lista(ejercicio('press', 3, { peso: '60', repeticiones: '8' })), s(0));
      const x = acabar(cambiarCarrera(apuntarCarrera(e, 'cinta'), 'cinta', { kilometros: '2', minutos: '10' }));
      expect(sinMarcar(x, nombres(x))).toEqual(['Press banca, serie 1', 'Press banca, serie 2', 'Press banca, serie 3']);
      expect(guardadas(sinLoQueNoSeMarco(x))).toEqual(['cinta']);
    });

    it('lo que falta sin números no se pregunta, y lo que no se hizo no pide los que le falten', () => {
      const e = acabar(hecha(entrenar(lista(ejercicio('press', 3), cinta()), s(0)), min(1)));
      expect(sinMarcar(e, nombres(e))).toEqual([]);
      const aMedias = cambiarSerie(cambiarSerie(e, 'press', 'press-1', { repeticiones: '8' }), 'press', 'press-2', { peso: '60' });
      expect(sinMarcar(aMedias, nombres(aMedias))).toEqual(['Press banca, serie 2']);
      expect(guardadas(sinLoQueNoSeMarco(aMedias))).toEqual(['press-1']);
      expect(guardadas(aMedias)).toEqual(['Press banca, serie 2: faltan las repeticiones.']);
    });

    it('acabar con una serie en la pantalla, sin tocar «Serie hecha», deja apuntados sus números y se pregunta por ella', () => {
      const e = cambiarSerie(hecha(entrenar(lista(ejercicio('press', 3)), s(0)), min(1)), 'press', 'press-1', { repeticiones: '8' });
      const x = acabar(e);
      expect(sinMarcar(x, nombres(x))).toEqual(['Press banca, serie 2']);
      expect(guardadas(x)).toEqual(['press-1', 'press-2']);
    });

    it('en una superserie dice el ejercicio y la vuelta, y la vuelta a medias se guarda con lo que se hizo', () => {
      const e = hecha(entrenar(lista(superserie(2, { repeticiones: '10' })), s(0)), min(1));
      const x = acabar(ajustar(e, quitarMarca(e, 'ss', 'ss-1b')));
      expect(sinMarcar(x, nombres(x))).toEqual(['Remo con barra, vuelta 1', 'Press banca, vuelta 2', 'Remo con barra, vuelta 2']);
      expect(guardadas(sinLoQueNoSeMarco(x))).toEqual(['ss-1a']);
    });
  });

  it('la cuenta de series dice el total solo si se sabe', () => {
    const e = entrenar(lista(ejercicio('press', 3), ejercicio('remo', 1), superserie(2)), s(0));
    expect([cualEs(ej(e, 0), 1), cualEs(ej(e, 1), 0), cualEs(ej(e, 2), 1)]).toEqual(['Serie 2 de 3', 'Serie 1', 'Vuelta 2 de 2']);
    const abierto = otra(hecha(entrenar(lista(ejercicio('press', 1)), s(0)), min(1)));
    expect(cualEs(ej(abierto, 0), 1)).toBe('Serie 2');
  });

  it('4000 entrenos al azar: siempre hay algo que tocar, lo hecho no cambia, lo saltado no vuelve solo y nada se pierde', () => {
    // El producto cabe entero en un número de JavaScript: si se pasa, la serie de números se repite enseguida, y los entrenos, con ella.
    let semilla = 7;
    const azar = (n: number) => Math.floor(((semilla = (semilla * 48_271) % 2_147_483_647) / 2_147_483_647) * n);
    const semillas = new Set<number>();
    const uno = <X>(de: X[]): X => de[azar(de.length)];
    const visto: Record<string, number> = {};
    const apuntar = (que: string) => (visto[que] = (visto[que] ?? 0) + 1);
    const marcables = (e: EntrenoEnEdicion) => [...series(e), ...e.bloques.flatMap((x) => (x.tipo === 'carrera' ? [x] : []))];
    const NUMEROS = ['repeticiones', 'peso', 'segundos', 'kilometros', 'minutos'] as const;
    const numerosDe = (x: SerieEnEdicion | BloqueDeCarrera): Partial<Record<(typeof NUMEROS)[number], string>> => x;
    // Se mira más de un millón de cosas, y con expect tardaría medio minuto.
    const cumple = (que: string, si: boolean, antes: EntrenoEnEdicion, e: EntrenoEnEdicion) => {
      if (!si) throw new Error(`No se cumple: ${que}.\nAntes: ${JSON.stringify(antes)}\nDespués: ${JSON.stringify(e)}`);
    };

    for (let vez = 0; vez < 4000; vez++) {
      semillas.add(semilla);
      let e = lista(
        ...Array.from({ length: azar(4) }, (_, b): BloqueEnEdicion => {
          if (azar(6) === 0) return cinta({ id: `cinta${b}`, kilometros: azar(2) === 0 ? '2' : '', minutos: azar(2) === 0 ? '12' : '' });
          const escritos = uno<Numeros>([{}, {}, { repeticiones: '8' }, { segundos: '45' }]);
          return ejercicio(`e${b}`, 1 + azar(3), escritos, azar(4) === 0 ? ['press', 'remo'] : ['curl']);
        }),
      );
      e = entrenar(e, s(0));
      let t = 0;
      for (let vuelta = 0; vuelta < 25; vuelta++) {
        t += 1 + azar(400);
        e = alDia(e, s(t));
        if (e.directo === null) e = entrenar(e, s(t));
        const antes = e;
        const suToca = loQueToca(antes);
        const alguna = uno(marcables(e));
        const bloque = uno(e.bloques);
        /** Lo que esta acción puede marcar o desmarcar, y lo que puede saltar o recuperar; lo demás tiene que seguir igual. */
        let marcan: string[] = [];
        let saltan: string[] = [];
        /** Las carreras que con esta acción tienen que volver a faltar. */
        let vuelvenAFaltar: string[] = [];
        /** Lo que esta acción puede quitar de la lista, y la serie en la que se escribe un peso. */
        let seVan: string[] = [];
        let escrita: string | null = null;
        const deAntes = new Map(marcables(antes).map((x) => [x.id, x]));
        const deLoQueToca = suToca === null ? [] : marcablesDe(e, suToca);
        const leFaltaba = deLoQueToca.filter((id) => deAntes.get(id)?.hecha === null && !deAntes.get(id)?.saltada);
        const accion = azar(20);
        if (accion < 7 && suToca !== null) {
          e = hecha(e, s(t));
          marcan = leFaltaba;
          apuntar('hecha');
        } else if (accion === 7 && suToca !== null) {
          const una = azar(2) === 0 ? uno(deLoQueToca) : undefined;
          e = saltar(e, una);
          saltan = una === undefined ? leFaltaba : leFaltaba.filter((id) => id === una);
          apuntar('saltar');
        } else if (accion === 8 && alguna) {
          e = hacerAhora(e, alguna.id);
          // Recupera la que se toca y, si su vuelta se saltó entera, las que se saltaron enteras detrás en su ejercicio. No marca ni desmarca nada.
          const p = paso(antes, alguna.id);
          const seSalto = (q: Paso) => !q.falta && !q.hecho;
          const vuelven = seSalto(p) ? pasos(antes).filter((q) => q.b === p.b && q.v >= p.v && seSalto(q)) : [];
          saltan = [alguna.id, ...vuelven.flatMap((q) => marcablesDe(antes, q))];
          apuntar('hacer ahora');
        } else if (accion === 9 && series(e).some((x) => x.hecha !== null)) {
          const deLaMarcada = uno(series(e).filter((x) => x.hecha !== null)).id;
          e = saltarDeLoHecho(e, deLaMarcada);
          marcan = saltan = [deLaMarcada];
          apuntar('saltar de lo hecho');
        } else if (accion === 10) {
          e = azar(4) === 0 ? otraCarrera(e, nuevoId()) : otroEjercicio(e, 'curl', nuevoId(), nuevoId());
          apuntar('otro ejercicio');
        } else if (accion === 11 && bloque?.tipo === 'ejercicios') {
          e = otraSerie(e, bloque, nuevoId);
          apuntar('otra serie');
        } else if (accion === 12) {
          e = ajustar(e, apuntarCarrera(e, nuevoId()));
          apuntar('apuntar carrera');
        } else if (accion === 13 && alguna && alguna.hecha !== null) {
          const b = paso(e, alguna.id).b;
          const x = e.bloques[b].tipo === 'carrera' ? quitarMarcaDeCarrera(e, alguna.id) : quitarMarca(e, e.bloques[b].id, alguna.id);
          e = ajustar(e, x);
          marcan = [alguna.id];
          apuntar('quitar la marca');
        } else if (accion === 14 && bloque) {
          const laPrimera = bloque.tipo === 'ejercicios' && azar(2) === 0 ? bloque.vueltas[0]?.series.map((x) => x.id) : undefined;
          seVan = laPrimera ?? marcables({ ...e, bloques: [bloque] }).map((x) => x.id);
          e = ajustar(e, laPrimera === undefined ? quitarBloque(e, bloque.id) : quitarVuelta(e, bloque.id, laPrimera[0]));
          apuntar('quitar');
        } else if (accion === 15 && bloque) {
          const x = enlazar(e, bloque.id, nuevoId);
          if (x !== e) apuntar('enlazar');
          e = ajustar(e, x);
        } else if (accion === 16 && bloque) {
          const x = separar(e, bloque.id, nuevoId);
          if (x !== e) apuntar('separar');
          // Solo se quitan los huecos del final de cada ejercicio de esa superserie, menos el primero si todo son huecos.
          const esUnHueco = (y: SerieEnEdicion) => y.saltada && `${y.repeticiones}${y.peso}${y.segundos}` === '';
          seVan = (bloque.tipo === 'carrera' ? [] : bloque.ejercicioIds).flatMap((_id, c) => {
            const suyas = bloque.tipo === 'carrera' ? [] : bloque.vueltas.map((vuelta) => vuelta.series[c]);
            const laUltima = suyas.map((y) => !esUnHueco(y)).lastIndexOf(true);
            return suyas.slice(Math.max(laUltima, 0) + 1).map((y) => y.id);
          });
          e = ajustar(e, x);
        } else if (accion === 17 && suToca !== null && e.bloques[suToca.b].tipo === 'ejercicios') {
          const suBloque = e.bloques[suToca.b].id;
          e = cambiarLoQueToca(e, (x) => cambiarSerie(x, suBloque, suToca.id, { peso: String(azar(100)) }));
          escrita = suToca.id;
          apuntar('cambiar los números');
        } else if (accion === 18) {
          e = entrenar(acabar(e), s(t));
          // Si no se ha hecho nada, se empieza otra vez: la carrera que se apuntó en la lista vuelve a faltar.
          const sinHacerNada = marcables(antes).every((x) => x.hecha === null || x.hecha === antes.empezado);
          if (sinHacerNada) marcan = vuelvenAFaltar = antes.bloques.flatMap((x) => (x.tipo === 'carrera' ? [x.id] : []));
          apuntar('acabar y seguir');
        } else if (accion === 19 && bloque?.tipo === 'ejercicios') {
          e = ajustar(e, anadirVuelta(e, bloque.id, bloque.ejercicioIds.map(() => nuevoId())));
          apuntar('añadir en la lista');
        }

        // Lo que toca existe, le falta algo y es lo primero que falta de su vuelta.
        const p = loQueToca(e);
        cumple('lo que toca es lo primero que falta de su vuelta', (e.directo?.toca ?? null) === (p?.id ?? null), antes, e);
        const { grande } = opciones(e);
        const ultimo = loUltimo(e);
        if (p !== null) {
          const suya = marcables(e).find((x) => x.id === p.id);
          cumple('a lo que toca le falta hacerse', suya?.hecha === null && !suya.saltada, antes, e);
        } else if (ultimo !== null && estaAbierto(e.bloques[ultimo.b])) {
          // Si no toca nada, o elige la persona en un ejercicio abierto que ya no tiene nada pendiente...
          cumple('a un ejercicio abierto no le falta nada si elige la persona', !pasos(e).some((q) => q.b === ultimo.b && q.falta), antes, e);
          cumple('se puede empezar otra serie', grande.que === 'otra serie', antes, e);
          apuntar('elige la persona');
        } else {
          // ... o no falta nada en toda la lista.
          cumple('no falta nada si no toca nada', !pasos(e).some((q) => q.falta), antes, e);
          cumple('se puede acabar o poner otro ejercicio', grande.que === 'acabar' || grande.que === 'otro ejercicio', antes, e);
          apuntar('entero');
        }

        const deAhora = marcables(e);
        const quedan = new Set(deAhora.map((x) => x.id));
        for (const id of deAntes.keys()) cumple(`${id} sigue en la lista`, quedan.has(id) || seVan.includes(id), antes, e);
        for (const x of deAhora) {
          const suya = deAntes.get(x.id);
          // Los números escritos no se pierden ni cambian: solo el peso de la serie en la que se escribe.
          for (const campo of suya === undefined ? [] : NUMEROS) {
            const habia = numerosDe(suya ?? x)[campo] ?? '';
            cumple(`${x.id} conserva lo suyo de ${campo}`, habia === '' || numerosDe(x)[campo] === habia || (campo === 'peso' && x.id === escrita), antes, e);
          }
          // Nada está a la vez marcado y saltado, y ninguna marca es de después de ahora.
          cumple('nada está marcado y saltado', x.hecha === null || !x.saltada, antes, e);
          cumple('ninguna marca es de después de ahora', x.hecha === null || x.hecha <= s(t), antes, e);
          if (suya === undefined) continue;
          // Lo que no era de esta acción sigue marcado a la misma hora, y saltado si lo estaba.
          cumple(`${x.id} sigue marcada como estaba`, x.hecha === suya.hecha || marcan.includes(x.id), antes, e);
          cumple(`${x.id} sigue saltada como estaba`, x.saltada === suya.saltada || saltan.includes(x.id), antes, e);
          cumple(`${x.id} vuelve a faltar`, x.hecha === null || !vuelvenAFaltar.includes(x.id), antes, e);
        }
      }
      // Lo que se guarda como borrador se lee igual, y medir no falla.
      if (vez % 50 === 0) expect(leerBorrador(JSON.parse(JSON.stringify(e)))).toEqual(e);
      const minutos = minutosMedidos(e) ?? 0;
      cumple('no se mide más de lo que ha pasado', minutos <= Math.max(1, Math.round((s(t) - (e.empezado ?? 0)) / 60_000)), e, e);
      cumple('lo último que se hizo es la última marca', ultimaMarca(e) === (loUltimo(e)?.marcado ?? null), e, e);
    }
    // Y los entrenos al azar son distintos, porque cada uno sale de una semilla distinta, y pasan de verdad por todos los casos.
    expect(semillas.size).toBe(4000);
    expect(Object.keys(visto)).toHaveLength(16);
    for (const [que, veces] of Object.entries(visto)) expect([que, veces > 200]).toEqual([que, true]);
  });
});

/** Los identificadores de las series de un paso, o el de su carrera. */
function marcablesDe(e: EntrenoEnEdicion, { b, v }: Paso): string[] {
  const bloque = e.bloques[b];
  return bloque.tipo === 'carrera' ? [bloque.id] : bloque.vueltas[v].series.map((x) => x.id);
}
