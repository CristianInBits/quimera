import type { Ejercicio } from '@/datos/ejercicios';
import {
  anadirCarrera,
  anadirEjercicio,
  anadirVuelta,
  cambiarCarrera,
  cambiarDescanso,
  cambiarDescansoDeVerdad,
  cambiarEntreno,
  cambiarSerie,
  carrerasFueraDeLoMedido,
  descansoPrevisto,
  ejerciciosDe,
  elegirDia,
  elegirHora,
  empezarAhoraSiVacio,
  enlazar,
  entrenoNuevo,
  hayHechoSinNumeros,
  igualQueLaAnterior,
  leerBorrador,
  minutosMedidos,
  nombresDeLosBloques,
  notaDelEjercicio,
  notasDelBloque,
  palabraDelEsfuerzo,
  pasoDeCarrera,
  pasoDeDescanso,
  pasoDeDescansoDeVerdad,
  pasoDeSerie,
  quitarBloque,
  quitarMarca,
  quitarMarcaDeCarrera,
  quitarVuelta,
  separar,
  tieneAlgo,
  tieneMarcas,
  tieneNumeros,
  ultimaMarca,
  unirConY,
  validar,
  type BloqueDeCarrera,
  type BloqueDeEjercicios,
  type EntrenoEnEdicion,
  type SerieEnEdicion,
  type VueltaEnEdicion,
} from '@/gimnasio/editor';
import { T0, generadorDeIds } from '@/pruebas/datos';
import { marcarHecha } from '@/pruebas/marcar';

const HOY = '2026-11-15';

const EJERCICIOS = new Map<string, Ejercicio>([
  ['press-banca', { id: 'press-banca', nombre: 'Press banca', grupo: 'pecho', mide: ['repeticiones', 'peso'], porMancuerna: false }],
  ['remo-barra', { id: 'remo-barra', nombre: 'Remo con barra', grupo: 'espalda', mide: ['repeticiones', 'peso'], porMancuerna: false }],
  ['plancha', { id: 'plancha', nombre: 'Plancha', grupo: 'core', mide: ['tiempo'], porMancuerna: false }],
  ['curl-mancuernas', { id: 'curl-mancuernas', nombre: 'Curl con mancuernas', grupo: 'brazo', mide: ['repeticiones', 'peso'], porMancuerna: true }],
]);

/** El bloque de ejercicios en esa posición; falla si es otra cosa. */
function ejercicios(e: EntrenoEnEdicion, b: number): BloqueDeEjercicios {
  const bloque = e.bloques[b];
  if (bloque?.tipo !== 'ejercicios') throw new Error(`El bloque ${b} no es de ejercicios.`);
  return bloque;
}

/** La carrera en esa posición; falla si es otra cosa. */
function carrera(e: EntrenoEnEdicion, b: number): BloqueDeCarrera {
  const bloque = e.bloques[b];
  if (bloque?.tipo !== 'carrera') throw new Error(`El bloque ${b} no es una carrera.`);
  return bloque;
}

/** La serie del ejercicio c en la vuelta v del bloque b. */
const serieDe = (e: EntrenoEnEdicion, b: number, v: number, c = 0): SerieEnEdicion => ejercicios(e, b).vueltas[v].series[c];
/** Lo que se descansó de verdad detrás de cada vuelta del bloque b. */
const deVerdad = (e: EntrenoEnEdicion, b: number): string[] => ejercicios(e, b).vueltas.map((vuelta) => vuelta.descansoDeVerdad);

const vacia = (id: string): SerieEnEdicion => ({ id, repeticiones: '', peso: '', segundos: '', hecha: null, saltada: false });
/** Una vuelta con esa serie, o esas, y sin su descanso de verdad. */
const vueltaCon = (...series: SerieEnEdicion[]): VueltaEnEdicion => ({ series, descansoDeVerdad: '' });

describe('El editor de gimnasio', () => {
  let nuevoId: () => string;
  let e: EntrenoEnEdicion;
  beforeEach(() => {
    nuevoId = generadorDeIds();
    e = entrenoNuevo(nuevoId, new Date(2026, 10, 15, 18, 30));
  });

  /** Añade un ejercicio y devuelve el entreno, el bloque y su primera serie. */
  const conEjercicio = (entreno: EntrenoEnEdicion, ejercicioId: string) => {
    const bloque = nuevoId();
    const serie = nuevoId();
    return { e: anadirEjercicio(entreno, ejercicioId, bloque, serie), bloque, serie };
  };

  it('empieza vacío, con la fecha y la hora locales de ahora', () => {
    expect(e).toMatchObject({ formato: 3, selloLeido: null, fecha: '2026-11-15', hora: '18:30', bloques: [], minutos: '', esfuerzo: null, notas: '' });
    expect(e).toMatchObject({ fechaElegida: false, horaElegida: null, deOtroDia: false, empezado: null, directo: null });
    expect(tieneAlgo(e)).toBe(false);
  });

  it('añade un ejercicio con una serie vacía, y series detrás', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    const otra = nuevoId();
    const despues = anadirVuelta(con, bloque, [otra]);
    expect(despues.bloques).toEqual([
      {
        tipo: 'ejercicios',
        id: bloque,
        ejercicioIds: ['press-banca'],
        vueltas: [vueltaCon(vacia(serie)), vueltaCon(vacia(otra))],
        descansoEntreSeries: '',
        descansoDespues: '',
        abierto: null,
      },
    ]);
    expect(tieneAlgo(despues)).toBe(true);
    // Sin un identificador por ejercicio, no añade nada.
    expect(anadirVuelta(con, bloque, [])).toEqual(con);
  });

  it('los ejercicios que lleva, por su clave y en su orden, también los de una superserie, y sin las carreras', () => {
    expect(ejerciciosDe(e)).toEqual([]);
    let x = anadirCarrera(e, nuevoId());
    for (const id of ['press-banca', 'remo-barra', 'plancha', 'press-banca']) x = conEjercicio(x, id).e;
    x = enlazar(x, x.bloques[1].id, nuevoId);
    expect(x.bloques).toHaveLength(4);
    expect(ejerciciosDe(x)).toEqual(['press-banca', 'remo-barra', 'plancha', 'press-banca']);
  });

  it('tiene números si alguna serie o alguna carrera lleva algo escrito y no está saltada', () => {
    expect(tieneNumeros(e)).toBe(false);
    const { e: una, bloque, serie } = conEjercicio(anadirCarrera(e, 'cinta'), 'press-banca');
    const otra = nuevoId();
    const x = cambiarEntreno(anadirVuelta(una, bloque, [otra]), { esfuerzo: 7, minutos: '45', notas: 'Con prisa' });
    // Un entreno preparado, con sus ejercicios y sin un solo número en ellos.
    expect(tieneNumeros(x)).toBe(false);
    expect(tieneNumeros(cambiarSerie(x, bloque, serie, { peso: '60' }))).toBe(true);
    expect(tieneNumeros(cambiarSerie(x, bloque, otra, { repeticiones: '8' }))).toBe(true);
    expect(tieneNumeros(cambiarCarrera(x, 'cinta', { kilometros: '2,5' }))).toBe(true);
    // Lo saltado no se guarda, aunque los lleve.
    const saltado = (y: EntrenoEnEdicion): EntrenoEnEdicion => ({
      ...y,
      bloques: y.bloques.map((b) =>
        b.tipo === 'carrera'
          ? { ...b, saltada: true }
          : { ...b, vueltas: b.vueltas.map((vuelta) => ({ ...vuelta, series: vuelta.series.map((s) => ({ ...s, saltada: true })) })) },
      ),
    });
    expect(tieneNumeros(saltado(cambiarSerie(x, bloque, serie, { peso: '60' })))).toBe(false);
    expect(tieneNumeros(saltado(cambiarCarrera(x, 'cinta', { kilometros: '2,5' })))).toBe(false);
  });

  it('en una superserie, basta con los números de uno de sus ejercicios', () => {
    let x = conEjercicio(conEjercicio(e, 'press-banca').e, 'remo-barra').e;
    x = enlazar(x, x.bloques[0].id, nuevoId);
    expect(x.bloques).toHaveLength(1);
    expect(tieneNumeros(x)).toBe(false);
    expect(tieneNumeros(cambiarSerie(x, x.bloques[0].id, serieDe(x, 0, 0, 1).id, { repeticiones: '10' }))).toBe(true);
  });

  it('los botones suben y bajan un disco, una repetición o cinco segundos, sin bajar de cero', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    let x = pasoDeSerie(con, bloque, serie, 'peso', 1);
    expect(serieDe(x, 0, 0).peso).toBe('2,5');
    x = cambiarSerie(x, bloque, serie, { peso: '60' });
    x = pasoDeSerie(x, bloque, serie, 'peso', 1);
    expect(serieDe(x, 0, 0).peso).toBe('62,5');
    x = pasoDeSerie(x, bloque, serie, 'repeticiones', 1);
    x = pasoDeSerie(x, bloque, serie, 'repeticiones', -1);
    x = pasoDeSerie(x, bloque, serie, 'repeticiones', -1);
    expect(serieDe(x, 0, 0).repeticiones).toBe('');
    x = pasoDeSerie(x, bloque, serie, 'segundos', 1);
    expect(serieDe(x, 0, 0).segundos).toBe('5');
    // Un texto que no se entiende no se toca.
    x = cambiarSerie(x, bloque, serie, { peso: 'mucho' });
    expect(pasoDeSerie(x, bloque, serie, 'peso', 1)).toEqual(x);
  });

  it('copia los números de la serie anterior, y en la primera no hace nada', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    const segunda = nuevoId();
    let x = cambiarSerie(con, bloque, serie, { peso: '60', repeticiones: '8' });
    x = anadirVuelta(x, bloque, [segunda]);
    x = igualQueLaAnterior(x, bloque, segunda);
    expect(serieDe(x, 0, 1)).toMatchObject({ peso: '60', repeticiones: '8' });
    expect(igualQueLaAnterior(x, bloque, serie)).toEqual(x);
    // En un ejercicio por tiempo, los segundos.
    const plancha = conEjercicio(e, 'plancha');
    const otra = nuevoId();
    const conDos = anadirVuelta(cambiarSerie(plancha.e, plancha.bloque, plancha.serie, { segundos: '45' }), plancha.bloque, [otra]);
    expect(serieDe(igualQueLaAnterior(conDos, plancha.bloque, otra), 0, 1)).toMatchObject({ segundos: '45' });
  });

  it('quita series y ejercicios', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    expect(ejercicios(quitarVuelta(con, bloque, serie), 0).vueltas).toEqual([]);
    expect(quitarBloque(con, bloque).bloques).toEqual([]);
  });

  it('mide la duración entre la primera serie hecha y la última, si hay dos y no pasan de 4 horas', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    const segunda = nuevoId();
    let x = anadirVuelta(con, bloque, [segunda]);
    x = marcarHecha(x, bloque, serie, T0);
    expect(minutosMedidos(x)).toBeNull();
    x = marcarHecha(x, bloque, segunda, T0 + 47 * 60_000 + 20_000);
    expect(minutosMedidos(x)).toBe(47);
    x = marcarHecha(x, bloque, segunda, T0 + 5 * 3_600_000);
    expect(minutosMedidos(x)).toBeNull();
  });

  it('valida un entreno completo y lo deja listo para guardar, sin las series vacías', () => {
    let { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
    x = cambiarSerie(x, bloque, serie, { peso: '62,5', repeticiones: '8' });
    x = anadirVuelta(x, bloque, [nuevoId()]);
    const plancha = conEjercicio(x, 'plancha');
    x = cambiarSerie(plancha.e, plancha.bloque, plancha.serie, { segundos: '90' });
    const vacio = conEjercicio(x, 'curl-mancuernas');
    x = cambiarEntreno(vacio.e, { esfuerzo: 7, minutos: '45', notas: '  ' });

    const resultado = validar(x, EJERCICIOS, HOY);
    expect(resultado.errores).toBeUndefined();
    expect(resultado.entreno).toEqual({
      id: x.id,
      disciplina: 'gimnasio',
      fecha: '2026-11-15',
      hora: '18:30',
      duracionMs: 45 * 60_000,
      esfuerzo: 7,
      notas: null,
      bloques: [
        {
          id: bloque,
          metrosCorridos: null,
          tiempoMs: null,
          descansoMs: null,
          descansoEscritoMs: null,
          series: [
            { id: serie, ronda: 1, orden: 1, ejercicioId: 'press-banca', repeticiones: 8, pesoG: 62500, tiempoMs: null, distanciaM: null, calorias: null, descansoMs: null, descansoEscritoMs: null },
          ],
        },
        {
          id: plancha.bloque,
          metrosCorridos: null,
          tiempoMs: null,
          descansoMs: null,
          descansoEscritoMs: null,
          series: [
            { id: plancha.serie, ronda: 1, orden: 1, ejercicioId: 'plancha', repeticiones: null, pesoG: null, tiempoMs: 90_000, distanciaM: null, calorias: null, descansoMs: null, descansoEscritoMs: null },
          ],
        },
      ],
    });
  });

  it('usa la duración medida si no se ha escrito ninguna', () => {
    let { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
    const segunda = nuevoId();
    x = cambiarSerie(x, bloque, serie, { repeticiones: '8' });
    x = anadirVuelta(x, bloque, [segunda]);
    x = cambiarSerie(x, bloque, segunda, { repeticiones: '8' });
    x = marcarHecha(marcarHecha(x, bloque, serie, T0), bloque, segunda, T0 + 30 * 60_000);
    x = cambiarEntreno(x, { esfuerzo: 5 });
    expect(validar(x, EJERCICIOS, HOY).entreno?.duracionMs).toBe(30 * 60_000);
  });

  it.each([
    ['sin ninguna serie', (x: EntrenoEnEdicion) => x, 'Apunta al menos una serie o una carrera.'],
    ['sin esfuerzo', (x: EntrenoEnEdicion) => conSerie(x, { repeticiones: '8' }, { esfuerzo: null }), 'Falta el esfuerzo, del 1 al 10.'],
    ['sin duración', (x: EntrenoEnEdicion) => conSerie(x, { repeticiones: '8' }, { minutos: '' }), 'Falta la duración, en minutos.'],
    ['con una duración que no se entiende', (x: EntrenoEnEdicion) => conSerie(x, { repeticiones: '8' }, { minutos: '45,5' }), 'La duración «45,5» no se entiende: van minutos enteros.'],
    ['con peso y sin repeticiones', (x: EntrenoEnEdicion) => conSerie(x, { peso: '60' }), 'Press banca, serie 1: faltan las repeticiones.'],
    ['con un peso que no se entiende', (x: EntrenoEnEdicion) => conSerie(x, { peso: '60 kg', repeticiones: '8' }), 'Press banca, serie 1: el peso «60 kg» no se entiende.'],
    ['con un peso de 0', (x: EntrenoEnEdicion) => conSerie(x, { peso: '0', repeticiones: '8' }), 'Press banca, serie 1: un peso de 0 se deja vacío.'],
    ['con repeticiones que no se entienden', (x: EntrenoEnEdicion) => conSerie(x, { repeticiones: '8,5' }), 'Press banca, serie 1: las repeticiones «8,5» no se entienden.'],
    ['con segundos en un press banca', (x: EntrenoEnEdicion) => conSerie(x, { segundos: '40' }), 'Press banca, serie 1: Press banca no lleva segundos.'],
  ])('no deja guardar un entreno %s', (_, preparar, error) => {
    expect(validar(preparar(e), EJERCICIOS, HOY).errores).toContain(error);
  });

  /** Un press banca con una serie y el resto bien, salvo lo que se cambie. */
  function conSerie(
    x: EntrenoEnEdicion,
    serie: Partial<Record<'peso' | 'repeticiones' | 'segundos', string>>,
    entreno: Partial<Pick<EntrenoEnEdicion, 'esfuerzo' | 'minutos'>> = {},
  ): EntrenoEnEdicion {
    const { e: con, bloque, serie: id } = conEjercicio(x, 'press-banca');
    return cambiarEntreno(cambiarSerie(con, bloque, id, serie), { esfuerzo: 7, minutos: '45', ...entreno });
  }

  it('lee un borrador bien formado tal cual, y descarta uno roto entero', () => {
    const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
    const borrador = anadirCarrera(cambiarSerie(con, bloque, serie, { peso: '60' }), nuevoId());
    expect(leerBorrador(JSON.parse(JSON.stringify(borrador)))).toEqual(borrador);
    expect(leerBorrador(null)).toBeNull();
    expect(leerBorrador({ ...borrador, formato: 4 })).toBeNull();
    expect(leerBorrador({ ...borrador, bloques: [{ id: 'x', ejercicioId: 'y', series: [{ id: 'z' }] }] })).toBeNull();
    expect(leerBorrador({ ...borrador, esfuerzo: 'siete' })).toBeNull();
  });

  it('descarta un borrador con un bloque que no tiene su forma', () => {
    const { e: con } = conEjercicio(e, 'press-banca');
    const bloque = ejercicios(con, 0);
    const con2 = (otro: unknown) => leerBorrador({ ...con, bloques: [otro] });
    expect(con2(bloque)).not.toBeNull();
    expect(con2({ ...bloque, tipo: 'cinta' })).toBeNull();
    // Sin ejercicios no hay bloque, aunque tampoco tenga vueltas.
    expect(con2({ ...bloque, ejercicioIds: [], vueltas: [] })).toBeNull();
    expect(con2({ ...bloque, ejercicioIds: ['press-banca', 7] })).toBeNull();
    // Cada vuelta lleva una serie de cada ejercicio, ni más ni menos, y su descanso escrito como texto.
    expect(con2({ ...bloque, ejercicioIds: ['press-banca', 'remo-barra'] })).toBeNull();
    const [vuelta] = bloque.vueltas;
    expect(con2({ ...bloque, vueltas: [{ ...vuelta, descansoDeVerdad: '102' }] })).not.toBeNull();
    for (const rota of [
      vuelta.series,
      { series: vuelta.series },
      { ...vuelta, descansoDeVerdad: 102 },
      { ...vuelta, descansoDeVerdad: null },
      { descansoDeVerdad: '' },
      { ...vuelta, series: [{ id: 'z' }] },
      null,
      'vuelta',
    ]) {
      expect([rota, con2({ ...bloque, vueltas: [rota] })]).toEqual([rota, null]);
    }
    expect(con2({ ...bloque, descansoEntreSeries: 90 })).toBeNull();
    expect(con2({ ...bloque, descansoDespues: 90 })).toBeNull();
    const carreraBien = { tipo: 'carrera', id: 'c', kilometros: '2', minutos: '12', descansoDespues: '' };
    expect(con2(carreraBien)).not.toBeNull();
    expect(con2({ ...carreraBien, minutos: 12 })).toBeNull();
    expect(con2({ ...carreraBien, kilometros: 2 })).toBeNull();
    expect(con2({ ...carreraBien, descansoDespues: 90 })).toBeNull();
  });

  it('un borrador con una superserie, una carrera y descansos va y vuelve igual', () => {
    const press = conEjercicio(e, 'press-banca');
    let y = cambiarSerie(press.e, press.bloque, press.serie, { peso: '60', repeticiones: '8' });
    const remo = conEjercicio(y, 'remo-barra');
    y = cambiarSerie(remo.e, remo.bloque, remo.serie, { repeticiones: '10' });
    y = marcarHecha(y, remo.bloque, remo.serie, T0);
    y = enlazar(y, press.bloque, nuevoId);
    y = cambiarDescanso(cambiarDescanso(y, press.bloque, 'descansoEntreSeries', '90'), press.bloque, 'descansoDespues', '120');
    y = cambiarDescansoDeVerdad(y, press.bloque, remo.serie, '102');
    expect(deVerdad(y, 0)).toEqual(['102']);
    const cinta = nuevoId();
    y = cambiarCarrera(anadirCarrera(y, cinta), cinta, { kilometros: '2,5', minutos: '12' });
    y = cambiarDescanso(y, cinta, 'descansoDespues', '60');
    // El sello de un entreno que se corrige, que hará falta para corregir.
    y = cambiarEntreno({ ...y, selloLeido: 1_763_000_000_000 }, { minutos: '50', esfuerzo: 7, notas: 'Bien' });
    expect(leerBorrador(JSON.parse(JSON.stringify(y)))).toEqual(y);
  });

  it('convierte un borrador de la forma 1, de antes de las superseries, sin perder nada', () => {
    const serie = { id: nuevoId(), repeticiones: '8', peso: '60', segundos: '', hecha: T0 };
    const otra = { id: nuevoId(), repeticiones: '', peso: '', segundos: '', hecha: null };
    const deLaForma1 = {
      formato: 1,
      id: e.id,
      selloLeido: null,
      fecha: '2026-11-14',
      hora: '19:05',
      bloques: [{ id: 'bloque-1', ejercicioId: 'press-banca', series: [serie, otra] }],
      minutos: '45',
      esfuerzo: 7,
      notas: 'Bien',
    };
    expect(leerBorrador(deLaForma1)).toEqual({
      formato: 3,
      id: e.id,
      selloLeido: null,
      fecha: '2026-11-14',
      hora: '19:05',
      fechaElegida: false,
      horaElegida: null,
      deOtroDia: false,
      empezado: null,
      directo: null,
      bloques: [
        {
          tipo: 'ejercicios',
          id: 'bloque-1',
          ejercicioIds: ['press-banca'],
          vueltas: [vueltaCon({ ...serie, saltada: false }), vueltaCon({ ...otra, saltada: false })],
          descansoEntreSeries: '',
          descansoDespues: '',
          abierto: null,
        },
      ],
      minutos: '45',
      duracionLeida: null,
      huellaLeida: null,
      esfuerzo: 7,
      notas: 'Bien',
    });
    expect(leerBorrador({ ...deLaForma1, bloques: [{ id: 'b', ejercicioId: 'press-banca', series: [{ id: 's' }] }] })).toBeNull();
  });

  it('convierte un borrador de la forma 2, de antes del descanso de cada serie, sin perder nada', () => {
    const deEntonces = (hecha: number | null, repeticiones = '', peso = '') => ({ id: nuevoId(), repeticiones, peso, segundos: '', hecha });
    const [press, remo, otroPress, otroRemo] = [deEntonces(T0, '8', '60'), deEntonces(T0 + 60_000, '10', '50'), deEntonces(null), deEntonces(null)];
    const deAhora = (serie: typeof press) => ({ ...serie, saltada: false });
    const cinta = { tipo: 'carrera', id: 'cinta', kilometros: '2,5', minutos: '12', descansoDespues: '120' };
    const superserie = {
      tipo: 'ejercicios',
      id: 'superserie',
      ejercicioIds: ['press-banca', 'remo-barra'],
      vueltas: [[press, remo], [otroPress, otroRemo]],
      descansoEntreSeries: '90',
      descansoDespues: '0',
    };
    const deLaForma2 = {
      formato: 2,
      id: e.id,
      selloLeido: 1_763_000_000_000,
      fecha: '2026-11-14',
      hora: null,
      fechaElegida: true,
      bloques: [cinta, superserie],
      minutos: '45',
      duracionLeida: { minutos: '45', ms: 2_712_000 },
      huellaLeida: 'huella',
      esfuerzo: 7,
      notas: 'Bien',
    };
    const leido = leerBorrador(deLaForma2);
    expect(leido).toEqual({
      ...deLaForma2,
      formato: 3,
      horaElegida: null,
      deOtroDia: false,
      empezado: null,
      directo: null,
      bloques: [
        { ...cinta, hecha: null, saltada: false },
        {
          ...superserie,
          vueltas: [vueltaCon(deAhora(press), deAhora(remo)), vueltaCon(deAhora(otroPress), deAhora(otroRemo))],
          abierto: null,
        },
      ],
    });
    // Y, guardado con la forma de ahora, vuelve igual.
    expect(leerBorrador(JSON.parse(JSON.stringify(leido)))).toEqual(leido);
    // Sus vueltas eran listas, con una serie de cada ejercicio.
    for (const vuelta of [{ series: [press, remo], descansoDeVerdad: '' }, [press], [press, remo, otroPress], [press, { id: 's' }]]) {
      const conOtra = { ...deLaForma2, bloques: [{ ...superserie, vueltas: [vuelta] }] };
      expect([vuelta, leerBorrador(conOtra)]).toEqual([vuelta, null]);
    }
  });

  describe('lo que trae «Entrenar»', () => {
    /** Cambia a mano una serie, por su identificador. */
    const conLaSerie = (x: EntrenoEnEdicion, id: string, cambios: Partial<SerieEnEdicion>): EntrenoEnEdicion => ({
      ...x,
      bloques: x.bloques.map((bloque) =>
        bloque.tipo !== 'ejercicios'
          ? bloque
          : {
              ...bloque,
              vueltas: bloque.vueltas.map((vuelta) => ({ ...vuelta, series: vuelta.series.map((s) => (s.id === id ? { ...s, ...cambios } : s)) })),
            },
      ),
    });
    /** Cambia a mano una carrera, por su identificador. */
    const conLaCarrera = (x: EntrenoEnEdicion, id: string, cambios: Partial<BloqueDeCarrera>): EntrenoEnEdicion => ({
      ...x,
      bloques: x.bloques.map((bloque) => (bloque.tipo === 'carrera' && bloque.id === id ? { ...bloque, ...cambios } : bloque)),
    });
    const min = (n: number) => T0 + n * 60_000;

    it('escribir los números de una serie saltada la recupera, y dejarla vacía no', () => {
      const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
      const segunda = nuevoId();
      const x = conLaSerie(cambiarSerie(anadirVuelta(con, bloque, [segunda]), bloque, serie, { peso: '60', repeticiones: '8' }), segunda, { saltada: true });
      const saltada = (y: EntrenoEnEdicion) => serieDe(y, 0, 1).saltada;
      expect(saltada(x)).toBe(true);
      expect(saltada(cambiarSerie(x, bloque, segunda, { repeticiones: '6' }))).toBe(false);
      expect(saltada(pasoDeSerie(x, bloque, segunda, 'repeticiones', 1))).toBe(false);
      expect(saltada(igualQueLaAnterior(x, bloque, segunda))).toBe(false);
      // Nada escrito: sigue saltada.
      expect(saltada(pasoDeSerie(x, bloque, segunda, 'repeticiones', -1))).toBe(true);
      expect(saltada(cambiarSerie(x, bloque, segunda, { repeticiones: ' ' }))).toBe(true);
      // Saltada con sus números, al borrar uno sigue teniendo el otro; al borrarlos todos, sigue saltada.
      const conNumeros = conLaSerie(x, segunda, { peso: '60', repeticiones: '8' });
      expect(saltada(cambiarSerie(conNumeros, bloque, segunda, { peso: '' }))).toBe(false);
      expect(saltada(cambiarSerie(conNumeros, bloque, segunda, { peso: '', repeticiones: '' }))).toBe(true);
      // Y escribir en otra no la recupera.
      expect(saltada(cambiarSerie(x, bloque, serie, { peso: '70' }))).toBe(true);
    });

    it('con la carrera pasa lo mismo, y su marca se quita como la de una serie', () => {
      const id = nuevoId();
      const x = conLaCarrera(anadirCarrera(e, id), id, { saltada: true });
      expect(carrera(cambiarCarrera(x, id, { kilometros: '2' }), 0).saltada).toBe(false);
      expect(carrera(pasoDeCarrera(x, id, 'minutos', 1), 0).saltada).toBe(false);
      expect(carrera(pasoDeCarrera(x, id, 'minutos', -1), 0).saltada).toBe(true);
      expect(carrera(cambiarCarrera(x, id, { kilometros: ' ' }), 0).saltada).toBe(true);
      const marcada = conLaCarrera(anadirCarrera(e, id), id, { kilometros: '2', hecha: T0 });
      expect([ultimaMarca(marcada), tieneMarcas(marcada.bloques[0])]).toEqual([T0, true]);
      const sinMarca = quitarMarcaDeCarrera(marcada, id);
      expect(carrera(sinMarca, 0)).toMatchObject({ kilometros: '2', hecha: null, saltada: false });
      expect([ultimaMarca(sinMarca), tieneMarcas(sinMarca.bloques[0])]).toEqual([null, false]);
    });

    it('elegir un día ya pasado dice que es de otro día; aceptar el que ya estaba, o cambiar la hora, no', () => {
      const manana = '2026-11-16';
      // Preparado el 15 y abierto el 16.
      expect(elegirDia(e, '2026-11-15', manana).deOtroDia).toBe(false);
      expect(elegirHora(e, '07:30', new Date(2026, 10, 16, 9, 5).getTime()).deOtroDia).toBe(false);
      expect(elegirDia(e, '2026-11-14', manana).deOtroDia).toBe(true);
      expect(elegirDia(e, manana, manana).deOtroDia).toBe(false);
      // Aceptar otra vez el día pasado que se eligió no lo cambia, y volver a hoy, sí.
      const deOtro = elegirDia(e, '2026-11-14', manana);
      expect(elegirDia(deOtro, '2026-11-14', manana).deOtroDia).toBe(true);
      expect(elegirDia(deOtro, manana, manana).deOtroDia).toBe(false);
      // Un día pasado lo es aunque venga después del que estaba puesto.
      expect(elegirDia(deOtro, '2026-11-15', manana).deOtroDia).toBe(true);
    });

    it('se sabe si hay algo marcado mirando todas las series de todas las vueltas', () => {
      const press = conEjercicio(e, 'press-banca');
      const [remo, segunda, segundoRemo] = [conEjercicio(press.e, 'remo-barra'), nuevoId(), nuevoId()];
      const superserie = anadirVuelta(enlazar(remo.e, press.bloque, nuevoId), press.bloque, [segunda, segundoRemo]);
      expect(tieneMarcas(superserie.bloques[0])).toBe(false);
      for (const id of [press.serie, remo.serie, segunda, segundoRemo]) {
        expect(tieneMarcas(conLaSerie(superserie, id, { hecha: T0 }).bloques[0])).toBe(true);
      }
    });

    describe('la duración', () => {
      /** Un press de dos series, marcadas en esos minutos, y «Entrenar» tocado en el minuto 0. */
      const entrenado = (primera: number | null, segunda: number | null, empezado: number | null = min(0)) => {
        const { e: con, bloque, serie } = conEjercicio(e, 'press-banca');
        const otra = nuevoId();
        let x = cambiarSerie(anadirVuelta(con, bloque, [otra]), bloque, serie, { repeticiones: '8' });
        x = cambiarSerie(x, bloque, otra, { repeticiones: '8' });
        if (primera !== null) x = marcarHecha(x, bloque, serie, min(primera));
        if (segunda !== null) x = marcarHecha(x, bloque, otra, min(segunda));
        return { ...x, empezado };
      };
      /** Una carrera de esos minutos, detrás de todo, marcada a esa hora. */
      const conCinta = (x: EntrenoEnEdicion, minutos: string, hecha: number | null, saltada = false) => {
        const id = nuevoId();
        return conLaCarrera(cambiarCarrera(anadirCarrera(x, id), id, { kilometros: '2', minutos }), id, { hecha, saltada });
      };
      const duracion = (x: EntrenoEnEdicion) => [minutosMedidos(x), carrerasFueraDeLoMedido(x)];

      it('va de «Entrenar» a lo último que se marcó, aunque solo haya una marca', () => {
        expect(duracion(entrenado(12, 40))).toEqual([40, 0]);
        expect(duracion(entrenado(12, null))).toEqual([12, 0]);
        // Sin «Entrenar», de la primera marca a la última, como antes de que existiera.
        expect(duracion(entrenado(12, 40, null))).toEqual([28, 0]);
        expect(duracion(entrenado(12, null, null))).toEqual([null, 0]);
        // Sin nada marcado no se mide nada, y con más de cuatro horas, tampoco.
        expect(duracion(entrenado(null, null))).toEqual([null, 0]);
        expect(duracion(entrenado(12, 4 * 60))).toEqual([4 * 60, 0]);
        expect(duracion(entrenado(12, 4 * 60 + 1))).toEqual([null, 0]);
      });

      it('una carrera hecha entrenando ya va dentro, y cuenta como lo último que se marcó', () => {
        expect(duracion(conCinta(entrenado(5, 10), '20', min(31)))).toEqual([31, 0]);
        // Aunque en la lista esté la primera, porque la cinta estaba ocupada y se hizo en medio.
        const cinta = nuevoId();
        const primera = conLaCarrera(cambiarCarrera(anadirCarrera(e, cinta), cinta, { kilometros: '3', minutos: '20' }), cinta, { hecha: min(28) });
        expect(duracion({ ...entrenado(3, 35), bloques: [...primera.bloques, ...entrenado(3, 35).bloques] })).toEqual([35, 0]);
      });

      it('una carrera corrida antes de tocar «Entrenar» suma los minutos que caen antes', () => {
        // Marcada nada más empezar, o apuntada en la lista, que nace a la hora de «Entrenar».
        expect(duracion(conCinta(entrenado(5, 13), '20', min(0) + 20_000))).toEqual([13, 20]);
        expect(duracion(conCinta(entrenado(5, 13), '20', min(0)))).toEqual([13, 20]);
        // «Entrenar» se tocó a los cinco minutos de empezar a correr.
        expect(duracion(conCinta(entrenado(20, 30), '20', min(15)))).toEqual([30, 5]);
        // Dos corridas antes suman las dos, apuntadas en la lista o marcadas nada más empezar.
        expect(duracion(conCinta(conCinta(entrenado(5, 13), '20', min(0)), '12', min(0)))).toEqual([13, 32]);
        expect(duracion(conCinta(conCinta(entrenado(5, 13), '20', min(0) + 20_000), '12', min(0) + 25_000))).toEqual([13, 32]);
        // Sin minutos escritos no se sabe cuánto se corrió.
        expect(duracion(conCinta(entrenado(5, 13), '', min(0)))).toEqual([13, 0]);
      });

      it('una apuntada en la lista que cabe en un rato sin marcas se corrió entonces, y no se cuenta dos veces', () => {
        // Se tocó «Entrenar», se corrieron doce minutos y la primera serie se marcó a los quince.
        expect(duracion(conCinta(entrenado(15, 22), '12', min(0)))).toEqual([22, 0]);
        // También entre dos series, y justo lo que dura el rato.
        expect(duracion(conCinta(entrenado(5, 22), '12', min(0)))).toEqual([22, 0]);
        expect(duracion(conCinta(entrenado(5, 22), '17', min(0)))).toEqual([22, 0]);
        expect(duracion(conCinta(entrenado(5, 22), '18', min(0)))).toEqual([22, 18]);
        // En cada rato cabe lo que cabe: dos de ocho minutos en uno de veinte, y la tercera ya no.
        const conDos = conCinta(conCinta(entrenado(5, 25), '8', min(0)), '8', min(0));
        expect(duracion(conDos)).toEqual([25, 0]);
        expect(duracion(conCinta(conDos, '8', min(0)))).toEqual([25, 8]);
        // Y no vale el rato en el que se corrió otra, que lleva su marca.
        expect(duracion(conCinta(conCinta(entrenado(5, 13), '20', min(35)), '10', min(0)))).toEqual([35, 10]);
        // Los ratos van por la hora, no por la lista: si el segundo ejercicio se hizo antes, son de cinco y de quince minutos.
        expect(duracion(conCinta(entrenado(20, 5), '14', min(0)))).toEqual([20, 0]);
        expect(duracion(conCinta(entrenado(20, 5), '18', min(0)))).toEqual([20, 18]);
        // Lo que se corrió antes se suma todo: una apuntada, y lo que otra, marcada a los cuatro minutos, tenía de antes.
        expect(duracion(conCinta(conCinta(entrenado(15, 23), '20', min(0)), '15', min(4)))).toEqual([23, 31]);
        // En un entreno marcado sin tocar «Entrenar», la apuntada lleva la hora de la primera serie.
        expect(duracion(conCinta(entrenado(0, 13, null), '20', min(0)))).toEqual([13, 20]);
        expect(duracion(conCinta(entrenado(0, 13, null), '10', min(0)))).toEqual([13, 0]);
        // Con el reloj del móvil atrasado, una marca de antes de empezar tampoco dice cuándo se corrió.
        expect(duracion(conCinta(entrenado(15, 22), '12', min(-1440)))).toEqual([22, 0]);
        expect(duracion(conCinta(entrenado(5, 13), '20', min(-1440)))).toEqual([13, 20]);
      });

      it('los ratos se reparten empezando por la carrera más larga, en cualquier orden que se apunten', () => {
        // Ocho minutos antes de «Entrenar» y dieciocho nada más tocarlo, con las series a los veinte y a los veintitrés.
        expect(duracion(conCinta(conCinta(entrenado(20, 23), '8', min(0)), '18', min(0)))).toEqual([23, 8]);
        expect(duracion(conCinta(conCinta(entrenado(20, 23), '18', min(0)), '8', min(0)))).toEqual([23, 8]);
      });

      it('el rato de una carrera marcada sin minutos está ocupado: no se sabe cuánto se corrió en él', () => {
        const conLaDelFinal = (minutos: string) => conCinta(conCinta(entrenado(3, 9), minutos, min(31)), '15', min(0));
        expect(duracion(conLaDelFinal('20'))).toEqual([31, 15]);
        expect(duracion(conLaDelFinal(''))).toEqual([31, 15]);
      });

      it('una carrera sin marcar se suma por su sitio en la lista, y una saltada no se suma', () => {
        expect(duracion(conCinta(entrenado(5, 13), '20', null))).toEqual([13, 20]);
        expect(duracion(conCinta(entrenado(5, 13), '20', null, true))).toEqual([13, 0]);
        // Detrás de lo último que se marcó se corrió después, aunque quepa en un rato sin marcas.
        expect(duracion(conCinta(entrenado(5, 13), '6', null))).toEqual([13, 6]);
        // Entre dos bloques marcados ya va dentro. Una apuntada en la lista no cuenta como marcada a su hora.
        expect(duracion(conCinta(conCinta(entrenado(5, 13), '20', null), '10', min(40)))).toEqual([40, 0]);
        expect(duracion(conCinta(conCinta(entrenado(5, 13), '20', null), '10', min(0)))).toEqual([13, 30]);
        // Sin nada marcado no hay nada a lo que sumarla.
        expect(duracion(conCinta(entrenado(null, null), '20', null))).toEqual([null, 0]);
        expect(duracion(conCinta(entrenado(null, null), '20', min(0)))).toEqual([null, 0]);
      });

      it('una sin marcar que va delante de todo, si cabe antes de la primera serie, se corrió entonces', () => {
        const delante = (x: EntrenoEnEdicion, minutos: string) => {
          const [cinta] = conCinta(e, minutos, null).bloques;
          return duracion({ ...x, bloques: [cinta, ...x.bloques] });
        };
        // Preparada delante y corrida después de tocar «Entrenar», sin tocar «Carrera hecha».
        expect(delante(entrenado(15, 22), '12')).toEqual([22, 0]);
        // No cabe: se corrió antes de tocarlo.
        expect(delante(entrenado(5, 13), '12')).toEqual([13, 12]);
        // Sin tocar «Entrenar» se mide desde la primera serie, así que fue antes, aunque quepa.
        expect(delante(entrenado(5, 22, null), '12')).toEqual([17, 12]);
      });

      it('se guarda la suma, y si «Entrenar» se tocó al final para apuntarlo todo seguido, se pide escribirla', () => {
        const conEsfuerzo = (x: EntrenoEnEdicion) => validar(cambiarEntreno(x, { esfuerzo: 7 }), EJERCICIOS, HOY);
        expect(conEsfuerzo(conCinta(entrenado(5, 13), '20', min(0))).entreno?.duracionMs).toBe(33 * 60_000);
        expect(conEsfuerzo(entrenado(1, 3)).errores).toEqual([
          'Falta la duración: desde que tocaste «Entrenar» hasta lo último que marcaste solo hay 3 minutos. Escríbela.',
        ]);
        expect(conEsfuerzo(entrenado(null, null)).errores).toEqual(['Falta la duración, en minutos.']);
        // Los diez minutos que hacen falta para darla por buena son los medidos: los de cinta no cuentan.
        expect(conEsfuerzo(conCinta(entrenado(1, 5), '20', min(0))).errores).toEqual([
          'Falta la duración: desde que tocaste «Entrenar» hasta lo último que marcaste solo hay 5 minutos. Escríbela.',
        ]);
      });

      it('dos carreras seguidas, redondeadas cada una por su lado, no dejan el entreno sin guardar', () => {
        // Diez minutos en la pantalla de la cinta, marcada a los 9:40, y otros diez, a los 19:20.
        const dos = cambiarEntreno(conCinta(conCinta(e, '10', min(0) + 580_000), '10', min(0) + 1_160_000), { esfuerzo: 7 });
        const guardado = (cambios: Partial<EntrenoEnEdicion>) => validar({ ...dos, empezado: min(0), ...cambios }, EJERCICIOS, HOY);
        expect(guardado({}).entreno?.duracionMs).toBe(19 * 60_000);
        // Escrita a mano, sí se avisa.
        const AVISO = 'La duración (19 minutos) es menor que las carreras en cinta (20 minutos).';
        expect(guardado({ minutos: '19' }).errores).toEqual([AVISO]);
        // Y si la diferencia no es de redondeo, como con una sin marcar en medio, también al medirla.
        const [una, otra] = dos.bloques;
        const [larga] = conCinta(e, '30', null).bloques;
        expect(guardado({ bloques: [una, larga, otra] }).errores).toEqual([
          'La duración (19 minutos) es menor que las carreras en cinta (50 minutos).',
        ]);
      });

      it('lo que se perdona es un minuto por cada carrera con minutos escritos, y ninguno más', () => {
        const errores = (x: EntrenoEnEdicion) => validar(cambiarEntreno({ ...x, empezado: min(0) }, { esfuerzo: 7 }), EJERCICIOS, HOY).errores;
        const dos = (hasta: number) => conCinta(conCinta(e, '10', min(10)), '10', min(hasta));
        expect(errores(dos(18))).toBeUndefined();
        expect(errores(dos(17))).toEqual(['La duración (17 minutos) es menor que las carreras en cinta (20 minutos).']);
        // Una tarjeta vacía no se redondea ni cuenta como otra carrera: aquí se perdona solo el minuto de la de en medio.
        const conDosVacias = (hasta: number) => {
          const conUna = conCinta(entrenado(1, null), '14', null);
          const entera = { ...conUna, bloques: [...conUna.bloques, ...entrenado(hasta, null).bloques] };
          return anadirCarrera(anadirCarrera(entera, nuevoId()), nuevoId());
        };
        expect(errores(conDosVacias(13))).toBeUndefined();
        expect(errores(conDosVacias(12))).toEqual(['La duración (12 minutos) es menor que la carrera en cinta (14 minutos).']);
      });
    });

    it('lo saltado no se guarda aunque tenga números, ni se le pide nada, y la vuelta se guarda con lo demás', () => {
      const press = conEjercicio(e, 'press-banca');
      const remo = conEjercicio(press.e, 'remo-barra');
      let x = cambiarSerie(cambiarSerie(remo.e, press.bloque, press.serie, { peso: '60', repeticiones: '8' }), remo.bloque, remo.serie, { peso: '50' });
      x = enlazar(x, press.bloque, nuevoId);
      const cinta = nuevoId();
      x = cambiarEntreno(cambiarCarrera(anadirCarrera(x, cinta), cinta, { minutos: '50' }), { esfuerzo: 7, minutos: '45' });
      // Sin saltar nada: al remo le faltan las repeticiones, a la carrera, la distancia, y dura más que el entreno.
      expect(validar(x, EJERCICIOS, HOY).errores).toHaveLength(3);
      const conSaltos = conLaCarrera(conLaSerie(x, remo.serie, { saltada: true }), cinta, { saltada: true });
      const { entreno } = validar(conSaltos, EJERCICIOS, HOY);
      expect(entreno?.bloques).toHaveLength(1);
      expect(entreno?.bloques[0].series.map((s) => [s.id, s.ronda, s.orden])).toEqual([[press.serie, 1, 1]]);
      // Con el primero saltado, el segundo ocupa el primer sitio, y no lleva «sin parar» delante.
      const soloRemo = conLaSerie(cambiarSerie(conSaltos, press.bloque, remo.serie, { repeticiones: '10' }), press.serie, { saltada: true });
      expect(validar(soloRemo, EJERCICIOS, HOY).entreno?.bloques[0].series).toEqual([
        expect.objectContaining({ id: remo.serie, ronda: 1, orden: 1, descansoMs: null, descansoEscritoMs: null }),
      ]);
      // Con la vuelta entera saltada no queda nada que guardar.
      const nada = conLaSerie(soloRemo, remo.serie, { saltada: true });
      expect(validar(nada, EJERCICIOS, HOY).errores).toEqual(['Apunta al menos una serie o una carrera.']);
      // Y una saltada en medio no deja un hueco en la cuenta de las vueltas.
      const [segunda, tercera] = [nuevoId(), nuevoId()];
      let tres = anadirVuelta(anadirVuelta(cambiarEntreno(press.e, { esfuerzo: 7, minutos: '45' }), press.bloque, [segunda]), press.bloque, [tercera]);
      for (const id of [press.serie, segunda, tercera]) tres = cambiarSerie(tres, press.bloque, id, { repeticiones: '8' });
      const guardado = validar(conLaSerie(tres, segunda, { saltada: true }), EJERCICIOS, HOY).entreno;
      expect(guardado?.bloques[0].series.map((s) => [s.id, s.ronda])).toEqual([[press.serie, 1], [tercera, 2]]);
    });

    it('una carrera marcada y sin distancia no se queda fuera en silencio', () => {
      const AVISO = 'Carrera en cinta: está marcada como hecha, pero no tiene distancia. Escríbela o quita la marca.';
      const id = nuevoId();
      const x = cambiarEntreno(conLaCarrera(anadirCarrera(e, id), id, { hecha: T0 }), { esfuerzo: 7, minutos: '45' });
      expect(validar(x, EJERCICIOS, HOY).errores).toEqual([AVISO]);
      expect(validar(cambiarCarrera(x, id, { minutos: '12' }), EJERCICIOS, HOY).errores).toEqual([AVISO]);
      expect(validar(cambiarCarrera(x, id, { kilometros: '2' }), EJERCICIOS, HOY).entreno?.bloques).toHaveLength(1);
      expect(validar(quitarMarcaDeCarrera(x, id), EJERCICIOS, HOY).errores).toEqual(['Apunta al menos una serie o una carrera.']);
    });

    it('sabe si a algo marcado como hecho le faltan los números, que es lo que se pide completar al guardar', () => {
      const cinta = nuevoId();
      const press = conEjercicio(anadirCarrera(e, cinta), 'press-banca');
      const [delPress, delRemo] = [nuevoId(), nuevoId()];
      // Una carrera y una superserie de dos vueltas. La serie que se marca es la del segundo ejercicio, en la segunda.
      const x = anadirVuelta(enlazar(conEjercicio(press.e, 'remo-barra').e, press.bloque, nuevoId), press.bloque, [delPress, delRemo]);
      const laSerie = marcarHecha(x, press.bloque, delRemo, T0);
      const laCarrera = conLaCarrera(x, cinta, { hecha: T0 });
      const casos: [cual: string, e: EntrenoEnEdicion, faltan: boolean][] = [
        ['nada marcado', x, false],
        ['una carrera sin marcar, con solo los minutos', cambiarCarrera(x, cinta, { minutos: '20' }), false],
        ['una serie', laSerie, true],
        ['una serie con sus números', cambiarSerie(laSerie, press.bloque, delRemo, { repeticiones: '8' }), false],
        ['una carrera', laCarrera, true],
        ['una carrera con solo los minutos', cambiarCarrera(laCarrera, cinta, { minutos: '20' }), true],
        ['una carrera con un espacio por distancia', cambiarCarrera(laCarrera, cinta, { kilometros: ' ' }), true],
        ['una carrera con la distancia', cambiarCarrera(laCarrera, cinta, { kilometros: '2,5' }), false],
        ['una carrera saltada', conLaCarrera(laCarrera, cinta, { saltada: true }), false],
      ];
      for (const [cual, caso, faltan] of casos) {
        const sePide = validar(caso, EJERCICIOS, HOY).errores?.some((error) => error.includes('está marcada como hecha'));
        expect([cual, hayHechoSinNumeros(caso), sePide]).toEqual([cual, faltan, faltan]);
      }
    });

    it('el borrador lo guarda y lo lee, y uno de antes lo lee con su valor de partida', () => {
      const cinta = nuevoId();
      const { e: con, bloque, serie } = conEjercicio(anadirCarrera(e, cinta), 'press-banca');
      const segunda = nuevoId();
      const tercera = nuevoId();
      let x = conLaSerie(anadirVuelta(anadirVuelta(con, bloque, [segunda]), bloque, [tercera]), segunda, { saltada: true });
      x = conLaCarrera(marcarHecha(x, bloque, serie, min(5)), cinta, { kilometros: '2', hecha: min(1) });
      const entrenando: EntrenoEnEdicion = {
        ...x,
        horaElegida: min(-3),
        deOtroDia: true,
        empezado: T0,
        directo: { desde: T0, toca: tercera, editada: true },
        bloques: x.bloques.map((b) => (b.tipo === 'ejercicios' ? { ...b, abierto: true } : b)),
      };
      const ida = JSON.parse(JSON.stringify(entrenando));
      expect(leerBorrador(ida)).toEqual(entrenando);
      expect(leerBorrador({ ...ida, directo: { ...ida.directo, toca: null } })?.directo).toEqual({ desde: T0, toca: null, editada: true });
      expect(leerBorrador({ ...ida, directo: null })?.directo).toBeNull();
      for (const abierto of [true, false, null]) {
        const leido = leerBorrador({ ...ida, bloques: [ida.bloques[0], { ...ida.bloques[1], abierto }] });
        expect(leido === null ? null : ejercicios(leido, 1).abierto).toBe(abierto);
      }
      const conSaltada = leerBorrador(JSON.parse(JSON.stringify(conLaCarrera(entrenando, cinta, { hecha: null, saltada: true }))));
      expect(conSaltada === null ? null : carrera(conSaltada, 0)).toMatchObject({ hecha: null, saltada: true });

      // Uno de antes no lleva nada de esto.
      const { horaElegida, deOtroDia, empezado, directo, ...deAntes } = ida;
      expect([horaElegida, deOtroDia, empezado, directo.toca]).toEqual([min(-3), true, T0, tercera]);
      const [suCarrera, suyos] = ida.bloques;
      const sinNada = {
        ...deAntes,
        bloques: [
          { tipo: 'carrera', id: suCarrera.id, kilometros: '2', minutos: '', descansoDespues: '' },
          {
            tipo: 'ejercicios',
            id: suyos.id,
            ejercicioIds: suyos.ejercicioIds,
            vueltas: suyos.vueltas.map((vuelta: VueltaEnEdicion) => ({
              ...vuelta,
              series: vuelta.series.map(({ id, repeticiones, peso, segundos, hecha }) => ({ id, repeticiones, peso, segundos, hecha })),
            })),
            descansoEntreSeries: '',
            descansoDespues: '',
          },
        ],
      };
      expect(leerBorrador(sinNada)).toEqual({ ...conLaCarrera(conLaSerie(x, segunda, { saltada: false }), cinta, { hecha: null }) });
    });

    it('un borrador con algo de «Entrenar» que no tiene su forma se descarta, y una marcada nunca está saltada', () => {
      const cinta = nuevoId();
      const { e: con, bloque, serie } = conEjercicio(anadirCarrera(e, cinta), 'press-banca');
      const [suCarrera, suyos] = con.bloques;
      const directo = { desde: T0, toca: serie, editada: false };
      expect(leerBorrador({ ...con, directo })).toEqual({ ...con, directo });
      const conBloques = (deCarrera: object, deEjercicios: object) => ({ ...con, bloques: [{ ...suCarrera, ...deCarrera }, { ...suyos, ...deEjercicios }] });
      const conSerie = (cambios: object) => conBloques({}, { vueltas: [vueltaCon({ ...vacia(serie), ...cambios })] });
      expect(leerBorrador(conSerie({}))).toEqual(con);
      for (const roto of [
        { ...con, horaElegida: 'sí' },
        { ...con, deOtroDia: 'sí' },
        { ...con, empezado: 'ahora' },
        { ...con, directo: true },
        { ...con, directo: { ...directo, desde: null } },
        { ...con, directo: { ...directo, toca: 7 } },
        { ...con, directo: { desde: T0, toca: serie } },
        conBloques({ hecha: 'sí' }, {}),
        conBloques({ saltada: 1 }, {}),
        conBloques({}, { abierto: 'sí' }),
        conSerie({ saltada: 'sí' }),
      ]) {
        expect([roto, leerBorrador(roto)]).toEqual([roto, null]);
      }
      const marcada = leerBorrador(conSerie({ hecha: T0, saltada: true }));
      expect(marcada === null ? null : serieDe(marcada, 1, 0)).toMatchObject({ hecha: T0, saltada: false });
      const corrida = leerBorrador(conBloques({ hecha: T0, saltada: true }, {}));
      expect(corrida === null ? null : carrera(corrida, 0)).toMatchObject({ hecha: T0, saltada: false });
      expect(bloque).toBe(suyos.id);
    });
  });

  it('dice el esfuerzo con las palabras de Quimera-web', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(palabraDelEsfuerzo)).toEqual([
      'muy suave', 'muy suave', 'suave', 'suave', 'moderado', 'moderado', 'duro', 'duro', 'muy duro', 'máximo',
    ]);
  });

  it('une los nombres con comas y una y', () => {
    expect([[], ['A'], ['A', 'B'], ['A', 'B', 'C']].map(unirConY)).toEqual(['', 'A', 'A y B', 'A, B y C']);
  });

  it('dice lo que conviene saber de cada ejercicio: el peso por mancuerna, o que va en segundos', () => {
    expect(notaDelEjercicio(EJERCICIOS.get('curl-mancuernas'))).toBe('peso por mancuerna');
    expect(notaDelEjercicio(EJERCICIOS.get('plancha'))).toBe('en segundos');
    expect(notaDelEjercicio(EJERCICIOS.get('press-banca'))).toBeNull();
    // Un ejercicio que no se encuentra no dice nada.
    expect(notaDelEjercicio(undefined)).toBeNull();
  });

  it('las notas de un bloque: la suya, con mayúscula, o en una superserie, cada una con el nombre de su ejercicio', () => {
    const curl = EJERCICIOS.get('curl-mancuernas');
    const plancha = EJERCICIOS.get('plancha');
    const press = EJERCICIOS.get('press-banca');
    expect(notasDelBloque([curl], ['Curl con mancuernas'])).toEqual([{ c: 0, texto: 'Peso por mancuerna' }]);
    expect(notasDelBloque([plancha], ['Plancha'])).toEqual([{ c: 0, texto: 'En segundos' }]);
    expect(notasDelBloque([press], ['Press banca'])).toEqual([]);
    expect(notasDelBloque([press, curl, plancha], ['Press banca', 'Curl con mancuernas', 'Plancha'])).toEqual([
      { c: 1, texto: 'Curl con mancuernas: peso por mancuerna' },
      { c: 2, texto: 'Plancha: en segundos' },
    ]);
  });

  it('nombra cada bloque, con su ordinal si un ejercicio se repite o hay varias carreras', () => {
    const una = nuevoId();
    let x = anadirCarrera(e, una);
    const press = conEjercicio(x, 'press-banca');
    const remo = conEjercicio(press.e, 'remo-barra');
    const otroPress = conEjercicio(remo.e, 'press-banca');
    x = anadirCarrera(enlazar(otroPress.e, press.bloque, nuevoId), nuevoId());
    expect(nombresDeLosBloques(x, EJERCICIOS)).toEqual([
      { enFrase: 'la carrera en cinta (la 1.ª)', alEmpezar: 'Carrera en cinta (la 1.ª)', ejercicios: [] },
      {
        enFrase: 'la superserie de Press banca (el 1.º) y Remo con barra',
        alEmpezar: 'La superserie de Press banca (el 1.º) y Remo con barra',
        ejercicios: ['Press banca (el 1.º)', 'Remo con barra'],
      },
      { enFrase: 'Press banca (el 2.º)', alEmpezar: 'Press banca (el 2.º)', ejercicios: ['Press banca (el 2.º)'] },
      { enFrase: 'la carrera en cinta (la 2.ª)', alEmpezar: 'Carrera en cinta (la 2.ª)', ejercicios: [] },
    ]);
    expect(nombresDeLosBloques(anadirCarrera(e, una), EJERCICIOS)[0].enFrase).toBe('la carrera en cinta');
  });

  it('no deja pasar más vueltas de las que caben en la base', () => {
    const { e: x } = conEjercicio(e, 'press-banca');
    const llena = {
      ...x,
      bloques: x.bloques.map((b) =>
        b.tipo === 'ejercicios'
          ? { ...b, vueltas: Array.from({ length: 1001 }, () => vueltaCon({ ...vacia(nuevoId()), repeticiones: '5' })) }
          : b,
      ),
    };
    expect(validar(cambiarEntreno(llena, { esfuerzo: 9, minutos: '600' }), EJERCICIOS, HOY).errores).toEqual([
      'Press banca: no caben más de 1000 series.',
    ]);
  });

  describe('las superseries', () => {
    /** Un press banca con estas series y un remo con estas otras, uno detrás del otro. */
    function dosEjercicios(press: Partial<SerieEnEdicion>[], remo: Partial<SerieEnEdicion>[]) {
      const a = nuevoId();
      const b = nuevoId();
      let x = anadirEjercicio(anadirEjercicio(e, 'press-banca', a, nuevoId()), 'remo-barra', b, nuevoId());
      x = {
        ...x,
        bloques: x.bloques.map((bloque) =>
          bloque.tipo !== 'ejercicios'
            ? bloque
            : { ...bloque, vueltas: (bloque.id === a ? press : remo).map((s) => vueltaCon({ ...vacia(nuevoId()), ...s })) },
        ),
      };
      return { x, a, b };
    }

    it('enlazar une un ejercicio con el siguiente, vuelta a vuelta, con huecos donde faltan', () => {
      const { x, a, b } = dosEjercicios([{ peso: '60', repeticiones: '8' }, { peso: '60', repeticiones: '8' }, { repeticiones: '6' }], [{ peso: '50', repeticiones: '10' }]);
      const press = ejercicios(x, 0).vueltas.map(({ series: [serie] }) => serie);
      const remo = ejercicios(x, 1).vueltas.map(({ series: [serie] }) => serie);
      const y = enlazar(x, a, nuevoId);

      expect(y.bloques).toHaveLength(1);
      const superserie = ejercicios(y, 0);
      expect(superserie).toMatchObject({ tipo: 'ejercicios', id: a, ejercicioIds: ['press-banca', 'remo-barra'] });
      expect(superserie.vueltas.map((vuelta) => vuelta.series.map((serie) => serie.id))).toEqual([
        [press[0].id, remo[0].id],
        [press[1].id, expect.any(String)],
        [press[2].id, expect.any(String)],
      ]);
      // Los huecos nacen saltados, porque nadie los ha puesto; lo demás, no.
      expect(superserie.vueltas[1].series[1]).toMatchObject({ repeticiones: '', peso: '', segundos: '', hecha: null });
      expect(superserie.vueltas.map((vuelta) => vuelta.series.map((serie) => serie.saltada))).toEqual([[false, false], [false, true], [false, true]]);
      // Los huecos nuevos tienen identificadores propios.
      expect(new Set(superserie.vueltas.flatMap((vuelta) => vuelta.series.map((serie) => serie.id))).size).toBe(6);
      // Con lo que venga detrás que no sea de ejercicios, o sin nada detrás, no hace nada.
      expect(enlazar(x, b, nuevoId)).toEqual(x);
      expect(enlazar(anadirCarrera(quitarBloque(x, b), nuevoId()), a, nuevoId).bloques).toHaveLength(2);
    });

    it('separar deshace la superserie en un bloque por ejercicio, sin perder nada', () => {
      const { x, a } = dosEjercicios([{ peso: '60', repeticiones: '8' }], [{ peso: '50', repeticiones: '10' }, { repeticiones: '9' }]);
      const conDescansos = cambiarDescanso(cambiarDescanso(x, a, 'descansoEntreSeries', '90'), ejercicios(x, 1).id, 'descansoDespues', '120');
      const superserie = enlazar(conDescansos, a, nuevoId);
      expect(ejercicios(superserie, 0)).toMatchObject({ descansoEntreSeries: '90', descansoDespues: '120' });

      const separados = separar(superserie, a, nuevoId);
      expect(separados.bloques).toHaveLength(2);
      expect(ejercicios(separados, 0)).toMatchObject({ id: a, ejercicioIds: ['press-banca'], descansoEntreSeries: '90', descansoDespues: '' });
      expect(ejercicios(separados, 1)).toMatchObject({ ejercicioIds: ['remo-barra'], descansoEntreSeries: '90', descansoDespues: '120' });
      expect(ejercicios(separados, 1).id).not.toBe(a);
      // Las series escritas siguen ahí, con sus identificadores, y el hueco que puso el enlace se va.
      expect(ejercicios(separados, 1).vueltas).toEqual(ejercicios(x, 1).vueltas);
      expect(ejercicios(separados, 0).vueltas).toEqual(ejercicios(x, 0).vueltas);
      // Un ejercicio suelto no se separa.
      expect(separar(x, a, nuevoId)).toEqual(x);
    });

    it('al separar se van los huecos del final, y se quedan las series vacías que faltan por hacer', () => {
      const { x, a } = dosEjercicios([{}, {}], [{ repeticiones: '10' }, {}, { hecha: T0 }, {}]);
      const separados = separar(enlazar(x, a, nuevoId), a, nuevoId);
      // El press se queda con sus dos series preparadas, sin los huecos de la tercera y la cuarta vuelta.
      expect(ejercicios(separados, 0).vueltas).toEqual(ejercicios(x, 0).vueltas);
      expect(ejercicios(separados, 1).vueltas).toEqual(ejercicios(x, 1).vueltas);
      // Una que se saltó entrenando con sus números puestos también se queda, saltada.
      const saltadas = dosEjercicios([{ repeticiones: '8' }, { repeticiones: '8' }], [{ repeticiones: '10' }, { peso: '50', saltada: true }]);
      const sueltos = separar(enlazar(saltadas.x, saltadas.a, nuevoId), saltadas.a, nuevoId);
      expect(ejercicios(sueltos, 1).vueltas).toEqual(ejercicios(saltadas.x, 1).vueltas);
    });

    it('los huecos de en medio se quedan, y separar y enlazar otra vez deja las mismas parejas con sus descansos', () => {
      // En la segunda vuelta falta el remo, y detrás de cada una se descansó.
      const { x, a } = dosEjercicios(
        [{ repeticiones: '10' }, { repeticiones: '9' }, { repeticiones: '8' }],
        [{ repeticiones: '12' }, { saltada: true }, { repeticiones: '11' }],
      );
      let y = { ...enlazar(x, a, nuevoId), selloLeido: T0 };
      ['90', '100', '110'].forEach((texto, v) => {
        y = cambiarDescansoDeVerdad(y, a, serieDe(y, 0, v).id, texto) as typeof y;
      });
      const separados = separar(y, a, nuevoId);
      expect(ejercicios(separados, 1).vueltas.map(({ series: [serie] }) => serie.repeticiones)).toEqual(['12', '', '11']);
      expect([deVerdad(separados, 0), deVerdad(separados, 1)]).toEqual([['', '100', ''], ['90', '', '110']]);
      expect(enlazar(separados, a, nuevoId)).toEqual(y);
    });

    it('al separar, un ejercicio con todo saltado conserva una serie, y lo que se descansó no se pierde con lo saltado', () => {
      const { x, a } = dosEjercicios([], [{ repeticiones: '10' }, {}, {}]);
      const enlazados = enlazar(x, a, nuevoId);
      const separados = separar(enlazados, a, nuevoId);
      expect(ejercicios(separados, 0).vueltas).toEqual([{ series: [serieDe(enlazados, 0, 0, 0)], descansoDeVerdad: '' }]);
      // La segunda vuelta no tiene nada apuntado, y lo que se descansó va con el primero, que está saltado: se queda hasta ahí.
      const conDescanso = cambiarDescansoDeVerdad(enlazados, a, serieDe(enlazados, 0, 1).id, '95');
      expect(deVerdad(separar(conDescanso, a, nuevoId), 0)).toEqual(['', '95']);
    });

    it('una superserie queda abierta si lo estaban los ejercicios que ya se habían empezado', () => {
      type Abierto = BloqueDeEjercicios['abierto'];
      const con = (bloque: BloqueDeEjercicios, abierto: Abierto) => ({ ...bloque, abierto });
      const abierta = (uno: [Partial<SerieEnEdicion>, Abierto], otro: [Partial<SerieEnEdicion>, Abierto]) => {
        const { x, a } = dosEjercicios([uno[0]], [otro[0], {}]);
        const y = enlazar({ ...x, bloques: [con(ejercicios(x, 0), uno[1]), con(ejercicios(x, 1), otro[1])] }, a, nuevoId);
        return ejercicios(y, 0).abierto;
      };
      const [hecha, sinHacer] = [{ hecha: T0 }, {}];
      expect(abierta([hecha, true], [sinHacer, null])).toBe(true);
      expect(abierta([sinHacer, null], [hecha, true])).toBe(true);
      expect(abierta([hecha, true], [hecha, true])).toBe(true);
      expect(abierta([hecha, true], [hecha, false])).toBe(false);
      expect(abierta([hecha, false], [sinHacer, null])).toBe(false);
      // Una marcada antes de que existiera «Entrenar» no dice que esté abierto.
      expect(abierta([hecha, null], [sinHacer, null])).toBe(false);
      // Sin empezar ninguno no se sabe todavía: se verá al marcar la primera vuelta.
      expect(abierta([sinHacer, null], [sinHacer, null])).toBeNull();
      expect(abierta([sinHacer, true], [sinHacer, true])).toBeNull();
      // Al separar, los que tienen algo marcado siguen como estaba la superserie, y de los demás no se sabe.
      const alSeparar = (abierto: boolean, remo: Partial<SerieEnEdicion>, masVueltas: Partial<SerieEnEdicion>[] = []) => {
        const { x, a } = dosEjercicios([hecha, ...masVueltas], [remo, ...masVueltas]);
        const enlazados = enlazar({ ...x, bloques: [con(ejercicios(x, 0), abierto), con(ejercicios(x, 1), abierto)] }, a, nuevoId);
        return separar(enlazados, a, nuevoId).bloques.map((bloque) => (bloque.tipo === 'ejercicios' ? bloque.abierto : 'carrera'));
      };
      expect([alSeparar(true, hecha), alSeparar(true, sinHacer), alSeparar(false, hecha)]).toEqual([[true, true], [true, null], [false, false]]);
      // También con otra vuelta añadida y por hacer.
      expect(alSeparar(true, hecha, [sinHacer])).toEqual([true, true]);
    });

    it('al enlazar, lo que se descansó detrás de cada vuelta es lo del segundo ejercicio y, si no tiene, lo del primero', () => {
      const { x, a, b } = dosEjercicios([{ repeticiones: '8' }, { repeticiones: '8' }, { repeticiones: '6' }], [{ repeticiones: '10' }, { repeticiones: '9' }]);
      let y = cambiarDescansoDeVerdad(x, a, serieDe(x, 0, 0).id, '95');
      y = cambiarDescansoDeVerdad(y, a, serieDe(x, 0, 1).id, '100');
      y = cambiarDescansoDeVerdad(y, a, serieDe(x, 0, 2).id, '105');
      y = cambiarDescansoDeVerdad(y, b, serieDe(x, 1, 1).id, '0');
      // Unos espacios no son un descanso, y no tapan el del primero.
      y = cambiarDescansoDeVerdad(y, b, serieDe(x, 1, 0).id, ' ');
      // El 0 del segundo es suyo: «sin parar» no es lo mismo que no tener nada.
      expect(deVerdad(enlazar(y, a, nuevoId), 0)).toEqual(['95', '0', '105']);
    });

    it('al separar, lo que se descansó detrás de cada vuelta es del último ejercicio hecho y, sin ninguno, del último apuntado', () => {
      const { x, a } = dosEjercicios(
        // El press de la primera vuelta se marcó después que el remo: manda el sitio, no la hora.
        [{ repeticiones: '8', hecha: T0 + 60_000 }, { repeticiones: '8', hecha: T0 }, { repeticiones: '6' }, { repeticiones: '6' }, { repeticiones: '5' }, {}],
        [{ repeticiones: '10', hecha: T0 }, { repeticiones: '9' }, { repeticiones: '9' }, {}, { hecha: T0 }, {}],
      );
      let y = enlazar(x, a, nuevoId);
      ['91', '92', '93', '94', '95', '96'].forEach((texto, v) => {
        y = cambiarDescansoDeVerdad(y, a, serieDe(y, 0, v, 1).id, texto);
      });
      const separados = separar(y, a, nuevoId);
      // Vuelta 1: los dos marcados. 2: solo el press. 3: los dos apuntados, sin marcas. 4: solo el press, sin marca.
      // 5: el press sin marca y el remo marcado sin números. 6: nada.
      expect(deVerdad(separados, 0)).toEqual(['', '92', '', '94', '', '96']);
      expect(deVerdad(separados, 1)).toEqual(['91', '', '93', '', '95', '']);
      // Al corregir un entreno guardado, sus series se hicieron aunque no lleven marca: la segunda vuelta es del remo.
      const alCorregir = separar({ ...y, selloLeido: T0 }, a, nuevoId);
      expect(deVerdad(alCorregir, 0)).toEqual(['', '', '', '94', '', '96']);
      expect(deVerdad(alCorregir, 1)).toEqual(['91', '92', '93', '', '95', '']);
    });

    it('un ejercicio enlazado y separado se queda con sus descansos si el otro no tenía', () => {
      const { x, a } = dosEjercicios([{ repeticiones: '8', hecha: T0 }, { repeticiones: '8', hecha: T0 }], [{}]);
      let y = cambiarDescansoDeVerdad(x, a, serieDe(x, 0, 0).id, '95');
      y = cambiarDescansoDeVerdad(y, a, serieDe(x, 0, 1).id, '100');
      expect(separar(enlazar(y, a, nuevoId), a, nuevoId).bloques.map((bloque) => (bloque.tipo === 'ejercicios' ? bloque.vueltas : null))).toEqual(
        y.bloques.map((bloque) => (bloque.tipo === 'ejercicios' ? bloque.vueltas : null)),
      );
    });

    it('enlazar y separar dejan en su sitio los bloques de alrededor', () => {
      const cinta = nuevoId();
      const conCinta = cambiarCarrera(anadirCarrera(e, cinta), cinta, { kilometros: '2' });
      const press = conEjercicio(conCinta, 'press-banca');
      const remo = conEjercicio(press.e, 'remo-barra');
      const plancha = conEjercicio(remo.e, 'plancha');
      const y = enlazar(plancha.e, press.bloque, nuevoId);
      expect(y.bloques.map((b) => b.id)).toEqual([cinta, press.bloque, plancha.bloque]);
      const z = separar(y, press.bloque, nuevoId);
      expect(z.bloques.map((b) => (b.tipo === 'ejercicios' ? b.ejercicioIds.join('+') : 'cinta'))).toEqual([
        'cinta',
        'press-banca',
        'remo-barra',
        'plancha',
      ]);
      expect([z.bloques[0].id, z.bloques[1].id, z.bloques[3].id]).toEqual([cinta, press.bloque, plancha.bloque]);
    });

    it('una superserie se enlaza con un tercer ejercicio, con huecos del tamaño de cada parte', () => {
      const press = conEjercicio(e, 'press-banca');
      const remo = conEjercicio(press.e, 'remo-barra');
      const plancha = conEjercicio(remo.e, 'plancha');
      const conDos = anadirVuelta(plancha.e, plancha.bloque, [nuevoId()]);
      const tri = ejercicios(enlazar(enlazar(conDos, press.bloque, nuevoId), press.bloque, nuevoId), 0);
      expect(tri.ejercicioIds).toEqual(['press-banca', 'remo-barra', 'plancha']);
      expect(tri.vueltas.map((vuelta) => vuelta.series.length)).toEqual([3, 3]);
    });

    it('si el primero no tiene descanso entre series, la superserie toma el del segundo', () => {
      const { x, a, b } = dosEjercicios([{ repeticiones: '8' }], [{ repeticiones: '10' }]);
      const y = cambiarDescanso(x, b, 'descansoEntreSeries', '90');
      expect(ejercicios(enlazar(y, a, nuevoId), 0).descansoEntreSeries).toBe('90');
    });

    it('en una superserie, la anterior es la del mismo ejercicio en la vuelta de antes, y quitar quita la vuelta', () => {
      const { x, a } = dosEjercicios([{ peso: '60', repeticiones: '8' }, {}], [{ peso: '50', repeticiones: '10' }, {}]);
      const y = enlazar(x, a, nuevoId);
      const remoDeLaSegunda = serieDe(y, 0, 1, 1).id;
      const z = igualQueLaAnterior(y, a, remoDeLaSegunda);
      expect(serieDe(z, 0, 1, 1)).toMatchObject({ peso: '50', repeticiones: '10' });
      expect(ejercicios(quitarVuelta(z, a, remoDeLaSegunda), 0).vueltas).toHaveLength(1);
      // Añadir una vuelta pide un identificador por ejercicio.
      expect(ejercicios(anadirVuelta(z, a, [nuevoId(), nuevoId()]), 0).vueltas).toHaveLength(3);
      expect(anadirVuelta(z, a, [nuevoId()])).toEqual(z);
    });

    it('se guarda como un bloque con las vueltas en orden, sin parar entre ejercicios y con el descanso entre vueltas', () => {
      const { x, a } = dosEjercicios(
        [{ peso: '60', repeticiones: '8' }, { peso: '60', repeticiones: '8' }, {}, {}],
        [{ peso: '50', repeticiones: '10' }, { peso: '50', repeticiones: '10' }, {}, { peso: '50', repeticiones: '9' }],
      );
      let y = enlazar(cambiarDescanso(x, a, 'descansoEntreSeries', '90'), a, nuevoId);
      y = cambiarDescanso(y, a, 'descansoDespues', '120');
      const plancha = conEjercicio(y, 'plancha');
      y = cambiarEntreno(cambiarSerie(plancha.e, plancha.bloque, plancha.serie, { segundos: '60' }), { esfuerzo: 8, minutos: '50' });

      const resultado = validar(y, EJERCICIOS, HOY);
      expect(resultado.errores).toBeUndefined();
      const [superserie, ultimo] = resultado.entreno?.bloques ?? [];
      expect(superserie).toMatchObject({ descansoMs: 120_000, descansoEscritoMs: 120_000 });
      // La tercera vuelta está vacía y no cuenta: la cuarta se guarda como la tercera.
      expect(superserie.series.map((s) => [s.ronda, s.orden, s.ejercicioId, s.descansoMs, s.descansoEscritoMs])).toEqual([
        [1, 1, 'press-banca', 0, 0],
        [1, 2, 'remo-barra', 90_000, 90_000],
        [2, 1, 'press-banca', 0, 0],
        [2, 2, 'remo-barra', 90_000, 90_000],
        [3, 2, 'remo-barra', null, 90_000],
      ]);
      expect(ultimo).toMatchObject({ descansoMs: null, descansoEscritoMs: null });
    });

    it('los avisos dicen el ejercicio y la vuelta', () => {
      const { x, a } = dosEjercicios([{ peso: '60', repeticiones: '8' }, { peso: '60', repeticiones: '8' }], [{ peso: '50', repeticiones: '10' }, { peso: '50' }]);
      const y = cambiarEntreno(enlazar(x, a, nuevoId), { esfuerzo: 7, minutos: '45' });
      expect(validar(y, EJERCICIOS, HOY).errores).toEqual(['Remo con barra, vuelta 2: faltan las repeticiones.']);
      const conDescanso = cambiarDescanso(y, a, 'descansoEntreSeries', '1:30');
      expect(validar(conDescanso, EJERCICIOS, HOY).errores).toContain(
        'La superserie de Press banca y Remo con barra: el descanso entre vueltas «1:30» no se entiende: van segundos.',
      );
      // Lo que se descansó de verdad se apunta en la última serie de la vuelta: el aviso la nombra a ella.
      const conElDeVerdad = cambiarDescansoDeVerdad(y, a, serieDe(y, 0, 0, 1).id, '1:42');
      expect(validar(conElDeVerdad, EJERCICIOS, HOY).errores).toContain(
        'Remo con barra, vuelta 1: el descanso de después «1:42» no se entiende: van segundos.',
      );
      const sinNumeros = marcarHecha(anadirVuelta(y, a, [nuevoId(), 'remo-3']), a, 'remo-3', T0);
      expect(validar(sinNumeros, EJERCICIOS, HOY).errores).toContain(
        'Remo con barra, vuelta 3: está marcada como hecha, pero no tiene números. Escríbelos o quita la marca.',
      );
    });

    it('la duración se mide con las marcas de todos los ejercicios', () => {
      const { x, a } = dosEjercicios([{ repeticiones: '8' }], [{ repeticiones: '10' }]);
      let y = enlazar(x, a, nuevoId);
      y = marcarHecha(y, a, serieDe(y, 0, 0, 0).id, T0);
      y = marcarHecha(y, a, serieDe(y, 0, 0, 1).id, T0 + 25 * 60_000);
      expect(minutosMedidos(y)).toBe(25);
    });
  });

  describe('los descansos', () => {
    it('los botones suben y bajan quince segundos, sin pasar de un día, y al bajar pasan por «sin parar» antes de vaciarse', () => {
      const { e: x, bloque } = conEjercicio(e, 'press-banca');
      let y = pasoDeDescanso(x, bloque, 'descansoEntreSeries', 1);
      expect(ejercicios(y, 0).descansoEntreSeries).toBe('15');
      y = cambiarDescanso(y, bloque, 'descansoEntreSeries', '90');
      y = pasoDeDescanso(y, bloque, 'descansoEntreSeries', 1);
      expect(ejercicios(y, 0).descansoEntreSeries).toBe('105');
      for (const antes of ['15', '10']) {
        y = cambiarDescanso(y, bloque, 'descansoDespues', antes);
        y = pasoDeDescanso(y, bloque, 'descansoDespues', -1);
        expect(ejercicios(y, 0).descansoDespues).toBe('0');
      }
      y = pasoDeDescanso(y, bloque, 'descansoDespues', -1);
      expect(ejercicios(y, 0).descansoDespues).toBe('');
      expect(pasoDeDescanso(y, bloque, 'descansoDespues', -1)).toEqual(y);
      // De «sin parar», el más sube a 15, como de vacío.
      y = pasoDeDescanso(cambiarDescanso(y, bloque, 'descansoDespues', '0'), bloque, 'descansoDespues', 1);
      expect(ejercicios(y, 0).descansoDespues).toBe('15');
      y = cambiarDescanso(y, bloque, 'descansoDespues', '86390');
      expect(ejercicios(pasoDeDescanso(y, bloque, 'descansoDespues', 1), 0).descansoDespues).toBe('86400');
      // Un texto que no se entiende no se toca.
      y = cambiarDescanso(y, bloque, 'descansoDespues', 'mucho');
      expect(pasoDeDescanso(y, bloque, 'descansoDespues', 1)).toEqual(y);
    });

    it('se guardan detrás de cada serie y del bloque, y el último bloque no tiene descanso de después', () => {
      let { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      const segunda = nuevoId();
      x = anadirVuelta(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), bloque, [segunda]);
      x = cambiarSerie(x, bloque, segunda, { repeticiones: '8' });
      x = cambiarDescanso(cambiarDescanso(x, bloque, 'descansoEntreSeries', '90'), bloque, 'descansoDespues', '0');
      const curl = conEjercicio(x, 'curl-mancuernas');
      x = cambiarSerie(curl.e, curl.bloque, curl.serie, { repeticiones: '12' });
      // El último no enseña su descanso de después: aunque lleve algo, ni se guarda ni avisa.
      x = cambiarDescanso(x, curl.bloque, 'descansoDespues', 'mucho');
      x = cambiarEntreno(x, { esfuerzo: 6, minutos: '40' });

      const resultado = validar(x, EJERCICIOS, HOY);
      expect(resultado.errores).toBeUndefined();
      const [press, ultimo] = resultado.entreno?.bloques ?? [];
      const losDos = ({ descansoMs, descansoEscritoMs }: { descansoMs: number | null; descansoEscritoMs: number | null }) => [
        descansoMs,
        descansoEscritoMs,
      ];
      // Sin apuntar el de verdad, vale el escrito. Detrás de la última serie solo va el escrito.
      expect(press.series.map(losDos)).toEqual([[90_000, 90_000], [null, 90_000]]);
      expect(losDos(press)).toEqual([0, 0]);
      expect(losDos(ultimo)).toEqual([null, null]);
      expect(ultimo.series.map(losDos)).toEqual([[null, null]]);
    });

    it('un ejercicio de una sola serie guarda su descanso entre series como el escrito, y ninguno de verdad', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      let y = cambiarDescanso(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), bloque, 'descansoEntreSeries', '180');
      // Una segunda serie vacía no se guarda, y no cuenta como vuelta.
      y = cambiarEntreno(anadirVuelta(y, bloque, [nuevoId()]), { esfuerzo: 6, minutos: '40' });
      expect(validar(y, EJERCICIOS, HOY).entreno?.bloques[0].series).toEqual([
        expect.objectContaining({ id: serie, descansoMs: null, descansoEscritoMs: 180_000 }),
      ]);
    });

    it('el último bloque que se guarda no lleva descanso de después, aunque detrás quede uno vacío', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      let y = cambiarDescanso(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), bloque, 'descansoDespues', '120');
      y = cambiarEntreno(conEjercicio(y, 'curl-mancuernas').e, { esfuerzo: 6, minutos: '40' });
      expect(validar(y, EJERCICIOS, HOY).entreno?.bloques).toEqual([
        expect.objectContaining({ id: bloque, descansoMs: null, descansoEscritoMs: null }),
      ]);
    });

    it('la última carrera no avisa por un descanso de después que no se ve', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      const cinta = nuevoId();
      let y = cambiarCarrera(anadirCarrera(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), cinta), cinta, { kilometros: '2' });
      y = cambiarEntreno(cambiarDescanso(y, cinta, 'descansoDespues', 'mucho'), { esfuerzo: 6, minutos: '40' });
      expect(validar(y, EJERCICIOS, HOY).errores).toBeUndefined();
    });

    it('avisan si no se entienden o pasan de un día', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      let y = cambiarEntreno(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), { esfuerzo: 7, minutos: '45' });
      y = anadirCarrera(y, nuevoId());
      expect(validar(cambiarDescanso(y, bloque, 'descansoEntreSeries', '1:30'), EJERCICIOS, HOY).errores).toEqual([
        'Press banca: el descanso entre series «1:30» no se entiende: van segundos.',
      ]);
      expect(validar(cambiarDescanso(y, bloque, 'descansoDespues', '90000'), EJERCICIOS, HOY).errores).toEqual([
        'Press banca: el descanso antes del siguiente pasa de un día (86400 segundos).',
      ]);
    });
  });

  describe('lo que se descansó de verdad después de cada serie', () => {
    /** Un press banca de tres series hechas, con 1:30 entre series y 2:00 antes del siguiente, y una plancha hecha detrás. */
    function conDosEjercicios() {
      const press = conEjercicio(e, 'press-banca');
      const [segunda, tercera] = [nuevoId(), nuevoId()];
      let x = anadirVuelta(anadirVuelta(press.e, press.bloque, [segunda]), press.bloque, [tercera]);
      for (const id of [press.serie, segunda, tercera]) x = cambiarSerie(x, press.bloque, id, { peso: '60', repeticiones: '8' });
      x = cambiarDescanso(cambiarDescanso(x, press.bloque, 'descansoEntreSeries', '90'), press.bloque, 'descansoDespues', '120');
      const plancha = conEjercicio(x, 'plancha');
      x = cambiarSerie(plancha.e, plancha.bloque, plancha.serie, { segundos: '60' });
      for (const id of [press.serie, segunda, tercera]) x = marcarHecha(x, press.bloque, id, T0);
      x = marcarHecha(x, plancha.bloque, plancha.serie, T0);
      return {
        x: cambiarEntreno(x, { esfuerzo: 7, minutos: '45' }),
        press: press.bloque,
        series: [press.serie, segunda, tercera],
        plancha: plancha.bloque,
        deLaPlancha: plancha.serie,
      };
    }
    /** El descanso que vale y el escrito de cada serie, y los del bloque. */
    const guardados = (x: EntrenoEnEdicion) => {
      const resultado = validar(x, EJERCICIOS, HOY);
      expect(resultado.errores).toBeUndefined();
      return (resultado.entreno?.bloques ?? []).map((bloque) => ({
        series: bloque.series.map((s) => [s.descansoMs, s.descansoEscritoMs]),
        bloque: [bloque.descansoMs, bloque.descansoEscritoMs],
      }));
    };

    it('lo previsto es lo de entre series o, detrás de la última, lo de antes del siguiente, que el último ejercicio no tiene', () => {
      const { x } = conDosEjercicios();
      const bloque = ejercicios(x, 0);
      expect([0, 1, 2].map((v) => descansoPrevisto(bloque, v, false))).toEqual(['90', '90', '120']);
      expect([0, 1, 2].map((v) => descansoPrevisto(bloque, v, true))).toEqual(['90', '90', '']);
    });

    it('sin apuntarlo, vale lo escrito', () => {
      expect(guardados(conDosEjercicios().x)).toEqual([
        { series: [[90_000, 90_000], [90_000, 90_000], [null, 90_000]], bloque: [120_000, 120_000] },
        { series: [[null, null]], bloque: [null, null] },
      ]);
    });

    it('vale en su serie, y el escrito se queda; detrás de la última vuelta va en el bloque, también en el último ejercicio', () => {
      const { x, press, series, plancha, deLaPlancha } = conDosEjercicios();
      let y = cambiarDescansoDeVerdad(x, press, series[0], '102');
      // «Sin parar» también es un descanso de verdad.
      y = cambiarDescansoDeVerdad(y, press, series[1], '0');
      y = cambiarDescansoDeVerdad(y, press, series[2], '135');
      y = cambiarDescansoDeVerdad(y, plancha, deLaPlancha, '60');
      expect(deVerdad(y, 0)).toEqual(['102', '0', '135']);
      expect(deVerdad(y, 1)).toEqual(['60']);
      expect(guardados(y)).toEqual([
        { series: [[102_000, 90_000], [0, 90_000], [null, 90_000]], bloque: [135_000, 120_000] },
        { series: [[null, null]], bloque: [60_000, null] },
      ]);
    });

    it('vale también sin ninguno escrito', () => {
      const { x, press, series } = conDosEjercicios();
      let y = cambiarDescanso(cambiarDescanso(x, press, 'descansoEntreSeries', ''), press, 'descansoDespues', '');
      y = cambiarDescansoDeVerdad(y, press, series[0], '102');
      y = cambiarDescansoDeVerdad(y, press, series[2], '0');
      expect(guardados(y)[0]).toEqual({ series: [[102_000, null], [null, null], [null, null]], bloque: [0, null] });
    });

    it('las vueltas vacías no cuentan: lo de detrás de la última que se guarda va en el bloque, y lo de una vacía no se guarda', () => {
      const { x, press, series } = conDosEjercicios();
      const [hueco, cuarta] = [nuevoId(), nuevoId()];
      let y = anadirVuelta(anadirVuelta(x, press, [hueco]), press, [cuarta]);
      y = cambiarDescansoDeVerdad(cambiarDescansoDeVerdad(y, press, series[2], '135'), press, hueco, '200');
      expect(guardados(y)[0]).toEqual({ series: [[90_000, 90_000], [90_000, 90_000], [null, 90_000]], bloque: [135_000, 120_000] });
      // Con otra serie detrás del hueco, lo de la tercera ya es de entre series, y lo del hueco sigue sin guardarse.
      y = cambiarSerie(y, press, cuarta, { repeticiones: '5' });
      expect(guardados(y)[0]).toEqual({
        series: [[90_000, 90_000], [90_000, 90_000], [135_000, 90_000], [null, 90_000]],
        bloque: [120_000, 120_000],
      });
    });

    it('en el último ejercicio que se guarda queda solo lo de verdad, también si es igual a lo que estaba previsto', () => {
      const { x, press, series, plancha, deLaPlancha } = conDosEjercicios();
      const vacia = cambiarSerie(quitarMarca(x, plancha, deLaPlancha), plancha, deLaPlancha, { segundos: '' });
      expect(guardados(vacia).map(({ bloque }) => bloque)).toEqual([[null, null]]);
      expect(guardados(cambiarDescansoDeVerdad(vacia, press, series[2], '120')).map(({ bloque }) => bloque)).toEqual([[120_000, null]]);
      // Con una carrera detrás, el press ya no es el último, y la carrera no lleva ninguno.
      const cinta = nuevoId();
      const conCinta = cambiarCarrera(anadirCarrera(cambiarDescansoDeVerdad(vacia, press, series[2], '135'), cinta), cinta, { kilometros: '1' });
      expect(guardados(conCinta).map(({ bloque }) => bloque)).toEqual([[135_000, 120_000], [null, null]]);
      // Tampoco si tiene uno escrito porque detrás hay un ejercicio, si ese se queda vacío y no se guarda.
      const conVacioDetras = anadirEjercicio(cambiarDescanso(conCinta, cinta, 'descansoDespues', '120'), 'plancha', nuevoId(), nuevoId());
      expect(guardados(conVacioDetras).map(({ bloque }) => bloque)).toEqual([[135_000, 120_000], [null, null]]);
    });

    it('en una superserie va detrás de la vuelta, y entre sus ejercicios no se para', () => {
      const { x, press, series, plancha } = conDosEjercicios();
      let y = enlazar(quitarBloque(x, plancha), press, nuevoId);
      const curl = conEjercicio(y, 'curl-mancuernas');
      y = enlazar(cambiarSerie(curl.e, curl.bloque, curl.serie, { repeticiones: '12' }), press, nuevoId);
      y = cambiarDescansoDeVerdad(y, press, curl.serie, '102');
      y = cambiarDescansoDeVerdad(y, press, series[2], '45');
      expect(guardados(y)).toEqual([
        { series: [[0, 0], [102_000, 90_000], [90_000, 90_000], [null, 90_000]], bloque: [45_000, null] },
      ]);
    });

    it('avisan si no se entienden o pasan de un día, y con la serie que es', () => {
      const { x, press, series } = conDosEjercicios();
      const avisos = (texto: string, serie: string) => validar(cambiarDescansoDeVerdad(x, press, serie, texto), EJERCICIOS, HOY).errores;
      expect(avisos('1:42', series[1])).toEqual(['Press banca, serie 2: el descanso de después «1:42» no se entiende: van segundos.']);
      expect(avisos('90000', series[2])).toEqual(['Press banca, serie 3: el descanso de después pasa de un día (86400 segundos).']);
      expect(avisos(' 86400 ', series[2])).toBeUndefined();
    });

    it('los botones parten de lo previsto si está vacío, que es lo que vale, y se paran en «sin parar»', () => {
      const { x, press, series, plancha, deLaPlancha } = conDosEjercicios();
      const paso = (y: EntrenoEnEdicion, v: number, sentido: 1 | -1) => pasoDeDescansoDeVerdad(y, press, series[v], sentido);
      expect(deVerdad(paso(x, 0, 1), 0)).toEqual(['105', '', '']);
      expect(deVerdad(paso(x, 0, -1), 0)).toEqual(['75', '', '']);
      expect(deVerdad(paso(x, 2, 1), 0)).toEqual(['', '', '135']);
      expect(deVerdad(paso(paso(x, 1, 1), 1, 1), 0)).toEqual(['', '120', '']);
      // Al bajar llega a 0 y ahí se queda: vaciarlo lo subiría a lo previsto.
      let y = cambiarDescansoDeVerdad(x, press, series[0], '20');
      y = paso(y, 0, -1);
      expect(deVerdad(y, 0)[0]).toBe('5');
      y = paso(y, 0, -1);
      expect(deVerdad(y, 0)[0]).toBe('0');
      expect(paso(y, 0, -1)).toEqual(y);
      expect(deVerdad(paso(y, 0, 1), 0)[0]).toBe('15');
      // Ni pasa de un día, ni toca un texto que no se entiende.
      expect(deVerdad(paso(cambiarDescansoDeVerdad(x, press, series[0], '86390'), 0, 1), 0)[0]).toBe('86400');
      const raro = cambiarDescansoDeVerdad(x, press, series[0], 'mucho');
      expect(paso(raro, 0, 1)).toEqual(raro);
      // Sin nada previsto, como detrás del último ejercicio, parte de cero.
      expect(deVerdad(pasoDeDescansoDeVerdad(x, plancha, deLaPlancha, 1), 1)).toEqual(['15']);
      expect(pasoDeDescansoDeVerdad(x, plancha, deLaPlancha, -1)).toEqual(x);
      // Lo que tuviera escrito para antes del siguiente, que en el último no se ve, tampoco cuenta.
      const conResto = cambiarDescanso(x, plancha, 'descansoDespues', '120');
      expect(deVerdad(pasoDeDescansoDeVerdad(conResto, plancha, deLaPlancha, 1), 1)).toEqual(['15']);
    });

    it('cambiar los números de una serie, copiar los de la anterior o marcarla no toca su descanso, y la anterior no presta el suyo', () => {
      const { x, press, series } = conDosEjercicios();
      const y = cambiarDescansoDeVerdad(cambiarSerie(x, press, series[1], { peso: '55' }), press, series[0], '102');
      expect(deVerdad(igualQueLaAnterior(y, press, series[1]), 0)).toEqual(['102', '', '']);
      const conLosDos = cambiarDescansoDeVerdad(y, press, series[1], '45');
      for (const z of [
        cambiarSerie(conLosDos, press, series[1], { peso: '62,5' }),
        igualQueLaAnterior(conLosDos, press, series[1]),
        pasoDeSerie(conLosDos, press, series[1], 'peso', 1),
        marcarHecha(conLosDos, press, series[1], T0 + 60_000),
      ]) {
        expect(z).not.toEqual(conLosDos);
        expect(deVerdad(z, 0)).toEqual(['102', '45', '']);
      }
    });

    it('quitar la marca se lleva lo que se descansó detrás de esa vuelta, y de ninguna otra', () => {
      const { x, press, series } = conDosEjercicios();
      const y = cambiarDescansoDeVerdad(cambiarDescansoDeVerdad(x, press, series[0], '102'), press, series[1], '110');
      const sinMarca = quitarMarca(y, press, series[0]);
      expect(ejercicios(sinMarca, 0).vueltas.map((vuelta) => vuelta.series[0].hecha)).toEqual([null, T0, T0]);
      expect(deVerdad(sinMarca, 0)).toEqual(['', '110', '']);
      // Los números se quedan.
      expect(serieDe(sinMarca, 0, 0)).toMatchObject({ peso: '60', repeticiones: '8' });
      // Al corregir un entreno guardado, el descanso se queda: su campo se ve con marca y sin ella.
      const alCorregir = quitarMarca({ ...y, selloLeido: T0 }, press, series[0]);
      expect(serieDe(alCorregir, 0, 0).hecha).toBeNull();
      expect(deVerdad(alCorregir, 0)).toEqual(['102', '110', '']);
    });

    it('en una superserie, el descanso se queda mientras la vuelta tenga otro ejercicio marcado, y se va con la última marca', () => {
      const { x, press, series, plancha, deLaPlancha } = conDosEjercicios();
      const y = cambiarDescansoDeVerdad(enlazar(x, press, nuevoId), press, deLaPlancha, '102');
      expect(deVerdad(y, 0)).toEqual(['102', '', '']);
      expect(y.bloques.map((bloque) => bloque.id)).not.toContain(plancha);
      for (const [serie, otra] of [[series[0], deLaPlancha], [deLaPlancha, series[0]]]) {
        const conUna = quitarMarca(y, press, serie);
        const marcas = new Map(ejercicios(conUna, 0).vueltas[0].series.map((s) => [s.id, s.hecha]));
        expect([marcas.get(serie), marcas.get(otra)]).toEqual([null, T0]);
        expect(deVerdad(conUna, 0)).toEqual(['102', '', '']);
        expect(deVerdad(quitarMarca(conUna, press, otra), 0)).toEqual(['', '', '']);
      }
    });
  });

  describe('una serie marcada como hecha y sin números', () => {
    const AVISO = 'está marcada como hecha, pero no tiene números. Escríbelos o quita la marca.';

    it('no se queda fuera en silencio: se pide escribirlos o quitar la marca', () => {
      let { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      const segunda = nuevoId();
      x = anadirVuelta(cambiarSerie(x, bloque, serie, { repeticiones: '8' }), bloque, [segunda]);
      x = cambiarEntreno(marcarHecha(x, bloque, segunda, T0), { esfuerzo: 7, minutos: '45' });
      expect(validar(x, EJERCICIOS, HOY).errores).toEqual([`Press banca, serie 2: ${AVISO}`]);
      // Con los números, o sin la marca, se guarda.
      expect(validar(cambiarSerie(x, bloque, segunda, { repeticiones: '6' }), EJERCICIOS, HOY).entreno?.bloques[0].series).toHaveLength(2);
      expect(validar(quitarMarca(x, bloque, segunda), EJERCICIOS, HOY).entreno?.bloques[0].series).toHaveLength(1);
    });

    it('en una superserie se dice también si el otro ejercicio de la vuelta sí tiene los suyos', () => {
      const press = conEjercicio(e, 'press-banca');
      const remo = conEjercicio(press.e, 'remo-barra');
      let x = enlazar(cambiarSerie(remo.e, press.bloque, press.serie, { peso: '60', repeticiones: '8' }), press.bloque, nuevoId);
      x = marcarHecha(marcarHecha(x, press.bloque, press.serie, T0), press.bloque, remo.serie, T0 + 60_000);
      expect(validar(cambiarEntreno(x, { esfuerzo: 7, minutos: '45' }), EJERCICIOS, HOY).errores).toEqual([
        `Remo con barra, vuelta 1: ${AVISO}`,
      ]);
    });

    it('si es lo único que hay, no dice además que falta apuntar algo, y si su vuelta no tiene nada más, no mira su descanso', () => {
      let { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      x = cambiarDescansoDeVerdad(marcarHecha(x, bloque, serie, T0), bloque, serie, 'mucho');
      x = cambiarEntreno(x, { esfuerzo: 7, minutos: '45' });
      expect(validar(x, EJERCICIOS, HOY).errores).toEqual([`Press banca, serie 1: ${AVISO}`]);
      expect(validar(quitarMarca(x, bloque, serie), EJERCICIOS, HOY).errores).toEqual(['Apunta al menos una serie o una carrera.']);
    });

    it('avisa de cada una, en el orden de la pantalla', () => {
      const press = conEjercicio(e, 'press-banca');
      const plancha = conEjercicio(press.e, 'plancha');
      let x = marcarHecha(marcarHecha(plancha.e, plancha.bloque, plancha.serie, T0), press.bloque, press.serie, T0);
      const segunda = nuevoId();
      x = cambiarSerie(anadirVuelta(x, press.bloque, [segunda]), press.bloque, segunda, { peso: '60' });
      expect(validar(cambiarEntreno(x, { esfuerzo: 7, minutos: '45' }), EJERCICIOS, HOY).errores).toEqual([
        `Press banca, serie 1: ${AVISO}`,
        'Press banca, serie 2: faltan las repeticiones.',
        `Plancha, serie 1: ${AVISO}`,
      ]);
    });
  });

  describe('la carrera en cinta', () => {
    it('se añade vacía, y una vacía no se guarda', () => {
      const id = nuevoId();
      const x = anadirCarrera(e, id);
      expect(x.bloques).toEqual([{ tipo: 'carrera', id, kilometros: '', minutos: '', descansoDespues: '', hecha: null, saltada: false }]);
      expect(tieneAlgo(x)).toBe(true);
      expect(validar(cambiarEntreno(x, { esfuerzo: 3, minutos: '15' }), EJERCICIOS, HOY).errores).toEqual([
        'Apunta al menos una serie o una carrera.',
      ]);
    });

    it('se guarda como un bloque de carrera, con sus metros y su tiempo, sin series', () => {
      const id = nuevoId();
      let x = anadirCarrera(e, id);
      x = cambiarCarrera(x, id, { kilometros: '2,35', minutos: '12' });
      x = cambiarDescanso(x, id, 'descansoDespues', '120');
      x = cambiarDescanso(x, id, 'descansoEntreSeries', '90');
      expect(carrera(x, 0).descansoDespues).toBe('120');
      expect(carrera(x, 0)).not.toHaveProperty('descansoEntreSeries');
      const press = conEjercicio(x, 'press-banca');
      x = cambiarEntreno(cambiarSerie(press.e, press.bloque, press.serie, { repeticiones: '8' }), { esfuerzo: 6, minutos: '50' });

      const resultado = validar(x, EJERCICIOS, HOY);
      expect(resultado.errores).toBeUndefined();
      expect(resultado.entreno?.bloques[0]).toEqual({
        id,
        metrosCorridos: 2350,
        tiempoMs: 720_000,
        descansoMs: 120_000,
        descansoEscritoMs: 120_000,
        series: [],
      });
    });

    it('los botones suben y bajan medio kilómetro o un minuto, sin bajar de cero', () => {
      const id = nuevoId();
      let x = anadirCarrera(e, id);
      x = pasoDeCarrera(pasoDeCarrera(x, id, 'kilometros', 1), id, 'kilometros', 1);
      expect(carrera(x, 0).kilometros).toBe('1');
      x = pasoDeCarrera(x, id, 'kilometros', -1);
      expect(carrera(x, 0).kilometros).toBe('0,5');
      x = cambiarCarrera(x, id, { kilometros: '2,35' });
      expect(carrera(pasoDeCarrera(x, id, 'kilometros', 1), 0).kilometros).toBe('2,85');
      x = pasoDeCarrera(x, id, 'minutos', 1);
      expect(carrera(x, 0).minutos).toBe('1');
      x = pasoDeCarrera(x, id, 'minutos', -1);
      expect(carrera(x, 0).minutos).toBe('');
      x = cambiarCarrera(x, id, { kilometros: 'mucho' });
      expect(pasoDeCarrera(x, id, 'kilometros', 1)).toEqual(x);
    });

    it.each([
      [{ minutos: '12' }, 'Carrera en cinta: falta la distancia.'],
      [{ kilometros: '2 km' }, 'Carrera en cinta: la distancia «2 km» no se entiende.'],
      [{ kilometros: '0' }, 'Carrera en cinta: la distancia tiene que ser mayor que 0.'],
      [{ kilometros: '2', minutos: '12,5' }, 'Carrera en cinta: los minutos «12,5» no se entienden: van minutos enteros.'],
      [{ kilometros: '2', minutos: '3000' }, 'Carrera en cinta: los minutos van de 1 a 2880.'],
      // Los metros escritos donde van kilómetros contarían enteros para las zapatillas.
      [{ kilometros: '800', minutos: '5' }, 'Carrera en cinta: 800 km no puede ser: la distancia va en kilómetros, y 800 m son 0,8 km.'],
      [{ kilometros: '120,5' }, 'Carrera en cinta: 120,5 km no puede ser: la distancia va en kilómetros.'],
      [
        { kilometros: '100', minutos: '10' },
        'Carrera en cinta: 100 km en 10 minutos son 600 km/h: revisa la distancia, que va en kilómetros, y 100 m son 0,1 km, o los minutos.',
      ],
      [{ kilometros: '15', minutos: '14' }, 'Carrera en cinta: 15 km en 14 minutos son 64 km/h: revisa la distancia, que va en kilómetros, o los minutos.'],
    ])('avisa con %o', (cambios, aviso) => {
      const id = nuevoId();
      const x = cambiarEntreno(cambiarCarrera(anadirCarrera(e, id), id, cambios), { esfuerzo: 3, minutos: '15' });
      expect(validar(x, EJERCICIOS, HOY).errores).toEqual([aviso]);
    });

    it('acepta hasta 30 km/h, y 100 km justos sin minutos', () => {
      const id = nuevoId();
      const rapida = cambiarEntreno(cambiarCarrera(anadirCarrera(e, id), id, { kilometros: '5', minutos: '10' }), { esfuerzo: 9, minutos: '15' });
      expect(validar(rapida, EJERCICIOS, HOY).errores).toBeUndefined();
      const larga = cambiarEntreno(cambiarCarrera(anadirCarrera(e, id), id, { kilometros: '100' }), { esfuerzo: 9, minutos: '600' });
      expect(validar(larga, EJERCICIOS, HOY).errores).toBeUndefined();
    });

    it('la duración no puede ser menor que lo corrido', () => {
      const id = nuevoId();
      const x = cambiarCarrera(anadirCarrera(e, id), id, { kilometros: '8', minutos: '50' });
      expect(validar(cambiarEntreno(x, { esfuerzo: 5, minutos: '15' }), EJERCICIOS, HOY).errores).toEqual([
        'La duración (15 minutos) es menor que la carrera en cinta (50 minutos).',
      ]);
      const dos = nuevoId();
      const conDos = cambiarCarrera(anadirCarrera(x, dos), dos, { kilometros: '1', minutos: '10' });
      expect(validar(cambiarEntreno(conDos, { esfuerzo: 5, minutos: '55' }), EJERCICIOS, HOY).errores).toEqual([
        'La duración (55 minutos) es menor que las carreras en cinta (60 minutos).',
      ]);
    });

    it('la duración medida suma las carreras de antes de la primera serie hecha y de después de la última', () => {
      const calentamiento = nuevoId();
      let x = cambiarCarrera(anadirCarrera(e, calentamiento), calentamiento, { kilometros: '2', minutos: '12' });
      const press = conEjercicio(x, 'press-banca');
      const segunda = nuevoId();
      x = cambiarSerie(anadirVuelta(press.e, press.bloque, [segunda]), press.bloque, press.serie, { repeticiones: '8' });
      x = cambiarSerie(x, press.bloque, segunda, { repeticiones: '8' });
      // Sin marcas no se mide nada.
      expect(carrerasFueraDeLoMedido(x)).toBe(0);
      x = marcarHecha(marcarHecha(x, press.bloque, press.serie, T0), press.bloque, segunda, T0 + 40 * 60_000);
      const enMedio = nuevoId();
      const plancha = conEjercicio(cambiarCarrera(anadirCarrera(x, enMedio), enMedio, { kilometros: '1', minutos: '5' }), 'plancha');
      x = marcarHecha(cambiarSerie(plancha.e, plancha.bloque, plancha.serie, { segundos: '60' }), plancha.bloque, plancha.serie, T0 + 50 * 60_000);
      const vuelta = nuevoId();
      x = cambiarCarrera(anadirCarrera(x, vuelta), vuelta, { kilometros: '1', minutos: '8' });

      // La carrera de en medio ya está entre la primera marca y la última.
      expect(minutosMedidos(x)).toBe(50);
      expect(carrerasFueraDeLoMedido(x)).toBe(20);
      expect(validar(cambiarEntreno(x, { esfuerzo: 7 }), EJERCICIOS, HOY).entreno?.duracionMs).toBe(70 * 60_000);
    });

    it('con dos carreras, los avisos dicen cuál', () => {
      const una = nuevoId();
      const otra = nuevoId();
      let x = cambiarCarrera(anadirCarrera(e, una), una, { kilometros: '1' });
      x = cambiarCarrera(anadirCarrera(x, otra), otra, { minutos: '5' });
      expect(validar(cambiarEntreno(x, { esfuerzo: 3, minutos: '15' }), EJERCICIOS, HOY).errores).toEqual([
        'Carrera en cinta (la 2.ª): falta la distancia.',
      ]);
    });
  });

  describe('los límites y los avisos', () => {
    /** Un entreno con un ejercicio y estas series, con esfuerzo y duración bien. */
    const con = (ejercicioId: string, series: Partial<Record<'peso' | 'repeticiones' | 'segundos', string>>[]) => {
      const bloque = nuevoId();
      let x = anadirEjercicio(e, ejercicioId, bloque, nuevoId());
      x = {
        ...x,
        bloques: x.bloques.map((b) => (b.tipo === 'ejercicios' ? { ...b, vueltas: series.map((s) => vueltaCon({ ...vacia(nuevoId()), ...s })) } : b)),
      };
      return cambiarEntreno(x, { esfuerzo: 7, minutos: '45' });
    };
    const avisos = (x: EntrenoEnEdicion) => validar(x, EJERCICIOS, HOY).errores ?? [];

    it('no deja pasar más de 1000 kg ni valores fuera de los límites de la base', () => {
      expect(avisos(con('press-banca', [{ peso: '1200', repeticiones: '8' }]))).toEqual([
        'Press banca, serie 1: el peso «1200» pasa de 1000 kg.',
      ]);
      expect(avisos(con('press-banca', [{ repeticiones: '0' }]))).toEqual([
        'Press banca, serie 1: las repeticiones van de 1 a 10000.',
      ]);
      expect(avisos(cambiarEntreno(con('press-banca', [{ repeticiones: '8' }]), { minutos: '0' }))).toEqual([
        'La duración va de 1 minuto a 48 horas (2880 minutos).',
      ]);
    });

    it('no deja una fecha futura ni anterior al año 2000', () => {
      const bien = con('press-banca', [{ repeticiones: '8' }]);
      expect(avisos({ ...bien, fecha: '2026-11-16' })).toEqual(['La fecha es de un día que todavía no ha llegado.']);
      expect(avisos({ ...bien, fecha: '1999-12-31' })).toEqual(['La fecha es anterior al año 2000.']);
      expect(avisos({ ...bien, fecha: HOY })).toEqual([]);
    });

    it('numera las series como la pantalla, contando las vacías, y dice cuál si un ejercicio se repite', () => {
      const x = con('press-banca', [{}, { peso: '60' }]);
      expect(avisos(x)).toEqual(['Press banca, serie 2: faltan las repeticiones.']);
      const bien = con('press-banca', [{}, { peso: '60', repeticiones: '8' }]);
      expect(validar(bien, EJERCICIOS, HOY).entreno?.bloques[0].series.map((s) => s.ronda)).toEqual([1]);

      const otro = nuevoId();
      const dos = anadirEjercicio(bien, 'press-banca', otro, nuevoId());
      const conPeso = cambiarSerie(dos, otro, serieDe(dos, 1, 0).id, { peso: '60' });
      expect(avisos(conPeso)).toEqual(['Press banca (el 2.º), serie 1: faltan las repeticiones.']);
    });

    it('en una plancha faltan los segundos, y no lleva peso', () => {
      expect(avisos(con('plancha', [{ peso: '10' }]))).toEqual([
        'Plancha, serie 1: Plancha no lleva peso.',
        'Plancha, serie 1: faltan los segundos.',
      ]);
    });

    it('una duración medida de menos de 10 minutos no se da por buena', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      const segunda = nuevoId();
      let y = cambiarSerie(anadirVuelta(x, bloque, [segunda]), bloque, serie, { repeticiones: '8' });
      y = cambiarSerie(y, bloque, segunda, { repeticiones: '8' });
      y = marcarHecha(marcarHecha(y, bloque, serie, T0), bloque, segunda, T0 + 5 * 60_000);
      y = cambiarEntreno(y, { esfuerzo: 7 });
      expect(avisos(y)).toEqual(['Falta la duración: las series marcadas como hechas solo cubren 5 minutos. Escríbela.']);
    });

    it('mide la duración por la hora de las marcas, aunque se alternen dos ejercicios', () => {
      const a = conEjercicio(e, 'press-banca');
      const b = conEjercicio(a.e, 'plancha');
      const a2 = nuevoId();
      let x = anadirVuelta(b.e, a.bloque, [a2]);
      x = marcarHecha(x, a.bloque, a.serie, T0);
      x = marcarHecha(x, b.bloque, b.serie, T0 + 20 * 60_000);
      x = marcarHecha(x, a.bloque, a2, T0 + 40 * 60_000);
      expect(minutosMedidos(x)).toBe(40);
      // También si el de abajo se hizo antes que el primero.
      expect(minutosMedidos(marcarHecha(x, b.bloque, b.serie, T0 - 5 * 60_000))).toBe(45);
    });

    it('los botones no bajan de cero ni pasan de los límites', () => {
      const { e: x, bloque, serie } = conEjercicio(e, 'press-banca');
      let y = cambiarSerie(x, bloque, serie, { peso: '1,5', segundos: '5' });
      y = pasoDeSerie(pasoDeSerie(y, bloque, serie, 'peso', -1), bloque, serie, 'segundos', -1);
      expect(serieDe(y, 0, 0)).toMatchObject({ peso: '', segundos: '' });
      y = cambiarSerie(y, bloque, serie, { peso: '999' });
      y = pasoDeSerie(pasoDeSerie(y, bloque, serie, 'peso', 1), bloque, serie, 'peso', 1);
      expect(serieDe(y, 0, 0).peso).toBe('1000');
    });

    it('descarta un borrador con una fecha o una hora imposibles', () => {
      expect(leerBorrador({ ...e, fecha: '2026-11-31' })).toBeNull();
      expect(leerBorrador({ ...e, hora: '25:99' })).toBeNull();
      expect(leerBorrador({ ...e, hora: null })).toEqual({ ...e, hora: null });
    });

    it('un editor que se quedó vacío empieza a la hora de lo primero que se apunta', () => {
      const manana = new Date(2026, 10, 16, 9, 5);
      expect(empezarAhoraSiVacio(e, manana)).toMatchObject({ fecha: '2026-11-16', hora: '09:05' });
      const lleno = conEjercicio(e, 'press-banca').e;
      expect(empezarAhoraSiVacio(lleno, manana)).toEqual(lleno);
      // Si está en marcha y se queda vacío, la hora la puso «Entrenar», y desde ella se mide.
      const enMarcha = { ...e, empezado: T0, directo: { desde: T0, toca: null, editada: false } };
      expect(empezarAhoraSiVacio(enMarcha, manana)).toBe(enMarcha);
    });

    it('el día o la hora que elige la persona ya no cambian solos', () => {
      const ahora = new Date(2026, 10, 15, 18, 40).getTime();
      const manana = new Date(2026, 10, 16, 9, 5);
      // Elegir uno cambia solo ese, también si ya hay algo apuntado, y se recuerda.
      for (const antes of [e, conEjercicio(e, 'press-banca').e]) {
        expect(elegirDia(antes, '2026-11-14', HOY)).toEqual({ ...antes, fecha: '2026-11-14', fechaElegida: true, deOtroDia: true });
        // De la hora se recuerda además cuándo se eligió, y no cambia al elegir después el día.
        const conHora = elegirHora(antes, '07:30', ahora);
        expect(conHora).toEqual({ ...antes, hora: '07:30', fechaElegida: true, horaElegida: ahora });
        expect(elegirDia(conHora, '2026-11-14', HOY)).toEqual({ ...conHora, fecha: '2026-11-14', deOtroDia: true });
      }
      // Tampoco cambian solos si son los que ya estaban puestos.
      for (const elegido of [elegirDia(e, '2026-11-14', HOY), elegirDia(e, HOY, HOY), elegirHora(e, '07:30', ahora), elegirHora(e, '18:30', ahora)]) {
        expect(empezarAhoraSiVacio(elegido, manana)).toEqual(elegido);
      }
    });

    it('el borrador recuerda que el día se eligió, y uno de antes se lee como no elegido', () => {
      const con = conEjercicio(elegirDia(e, '2026-11-14', HOY), 'press-banca');
      const leido = leerBorrador(JSON.parse(JSON.stringify(con.e)));
      expect(leido).toEqual(con.e);
      // Al quitar lo único que había, sigue siendo el día elegido.
      const vacio = quitarBloque(leido as EntrenoEnEdicion, con.bloque);
      expect(empezarAhoraSiVacio(vacio, new Date(2026, 10, 16, 9, 5))).toEqual(vacio);
      const { fechaElegida, ...deAntes } = con.e;
      expect(fechaElegida).toBe(true);
      expect(leerBorrador(deAntes)).toEqual({ ...con.e, fechaElegida: false });
      expect(leerBorrador({ ...con.e, fechaElegida: 'sí' })).toBeNull();
    });
  });
});
