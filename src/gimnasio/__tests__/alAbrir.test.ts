import { CATALOGO } from '@/datos/catalogo';
import type { Ejercicio } from '@/datos/ejercicios';
import { LA_CARRERA, alAbrir, paraAhora, type Pedido } from '@/gimnasio/alAbrir';
import { acabar, entrenar, hecha, loQueToca, sePuedeEntrenar } from '@/gimnasio/directo';
import { anadirCarrera, anadirEjercicio, cambiarEntreno, elegirDia, entrenoNuevo, type EntrenoEnEdicion } from '@/gimnasio/editor';

const MINUTO = 60_000;
/** El viernes 25 de diciembre de 2026 a las 18:05, en la hora del móvil. */
const LAS_SEIS = new Date(2026, 11, 25, 18, 5);
const AHORA = LAS_SEIS.getTime();
const HOY = '2026-12-25';

const ejercicio = (id: string, nombre: string): Ejercicio => ({
  id,
  nombre,
  grupo: 'pecho',
  mide: ['peso', 'repeticiones'],
  porMancuerna: false,
});
const ELEGIBLES = [ejercicio('press', 'Press banca'), ejercicio('remo', 'Remo con barra')];

let n = 0;
const nuevoId = () => `x${(n += 1)}`;
const abrir = (e: EntrenoEnEdicion, pedido: Pedido, ahora = AHORA) => alAbrir(e, pedido, ELEGIBLES, ahora, nuevoId);

const vacio = () => entrenoNuevo(() => 'entreno', LAS_SEIS);
const conPress = () => anadirEjercicio(vacio(), 'press', 'b1', 's1');
const enMarcha = () => entrenar(conPress(), AHORA);

describe('Abrir el editor desde la página de Gimnasio', () => {
  beforeEach(() => {
    n = 0;
  });

  it('la clave de la carrera en cinta no es la de ningún ejercicio del catálogo', () => {
    expect(CATALOGO.map((entrada) => entrada.id)).not.toContain(LA_CARRERA);
  });

  it('sin pedir nada, sale como está: la lista, o «Entrenar» si está en marcha', () => {
    for (const e of [vacio(), conPress(), enMarcha()]) {
      const abierto = abrir(e, {});
      expect(abierto).toEqual({ entreno: e, enLaLista: false, aviso: null });
      expect(abierto.entreno).toBe(e);
    }
  });

  it('«Lista» no cambia nada, y con uno en marcha sale la lista sin pararlo', () => {
    for (const [e, enLaLista] of [
      [vacio(), false],
      [conPress(), false],
      [enMarcha(), true],
    ] as const) {
      const abierto = abrir(e, { abrir: 'lista' });
      expect(abierto).toEqual({ entreno: e, enLaLista, aviso: null });
      expect(abierto.entreno).toBe(e);
    }
  });

  it('«Entrenar» empieza una lista preparada, por lo primero, y no dice nada, porque no añade nada', () => {
    const e = conPress();
    const abierto = abrir(e, { abrir: 'entrenar' });
    expect(abierto).toEqual({ entreno: entrenar(e, AHORA), enLaLista: false, aviso: null });
    expect(abierto.entreno.directo).not.toBeNull();
    expect(loQueToca(abierto.entreno)).toMatchObject({ b: 0, v: 0 });
  });

  it('«Seguir entrenando» deja como está uno en marcha, y sigue uno acabado hace poco', () => {
    const e = enMarcha();
    expect(abrir(e, { abrir: 'entrenar' }, AHORA + 5 * MINUTO).entreno).toBe(e);
    const acabado = acabar(hecha(e, AHORA + MINUTO));
    expect(acabado.directo).toBeNull();
    expect(abrir(acabado, { abrir: 'entrenar' }, AHORA + 5 * MINUTO).entreno.directo).not.toBeNull();
  });

  it('con un ejercicio recién elegido, lo añade, lo empieza y lo dice, sin perder lo que hubiera escrito', () => {
    const abierto = abrir(cambiarEntreno(vacio(), { notas: 'Con prisa' }), { abrir: 'entrenar', con: 'press' });
    expect(abierto).toMatchObject({ enLaLista: false, aviso: 'Has añadido Press banca' });
    expect(abierto.entreno).toMatchObject({
      notas: 'Con prisa',
      empezado: AHORA,
      bloques: [{ tipo: 'ejercicios', ejercicioIds: ['press'] }],
    });
    expect(loQueToca(abierto.entreno)).toMatchObject({ b: 0, v: 0 });
  });

  it('con la carrera en cinta, lo mismo, sin darla por corrida', () => {
    const abierto = abrir(vacio(), { abrir: 'entrenar', con: LA_CARRERA });
    expect(abierto.aviso).toBe('Carrera en cinta añadida');
    expect(abierto.entreno.bloques).toMatchObject([{ tipo: 'carrera', hecha: null }]);
    expect(loQueToca(abierto.entreno)).toMatchObject({ b: 0 });
  });

  it('un ejercicio que no se puede elegir no se añade: sin ninguno, no empieza nada, y con alguno, sigue con los que hay', () => {
    const e = vacio();
    expect(abrir(e, { abrir: 'entrenar', con: 'no-existe' })).toEqual({ entreno: e, enLaLista: false, aviso: null });
    expect(abrir(e, { abrir: 'entrenar' })).toEqual({ entreno: e, enLaLista: false, aviso: null });
    const preparada = conPress();
    expect(abrir(preparada, { abrir: 'entrenar', con: 'no-existe' })).toEqual({
      entreno: entrenar(preparada, AHORA),
      enLaLista: false,
      aviso: null,
    });
  });

  it('uno que no se puede entrenar sale como está, aunque se pida «Entrenar»', () => {
    const deOtroDia = elegirDia(anadirCarrera(vacio(), 'c1'), '2026-12-20', HOY);
    const deHaceHoras = acabar(hecha(enMarcha(), AHORA + MINUTO));
    for (const [e, ahora] of [
      [deOtroDia, AHORA],
      [deHaceHoras, AHORA + 5 * 60 * MINUTO],
    ] as const) {
      expect(sePuedeEntrenar(e, ahora)).toBe(false);
      for (const pedido of [{ abrir: 'entrenar' }, { abrir: 'entrenar', con: 'press' }] as const) {
        const abierto = abrir(e, pedido, ahora);
        expect(abierto).toEqual({ entreno: e, enLaLista: false, aviso: null });
        expect(abierto.entreno).toBe(e);
      }
    }
  });

  it('lo elegido para ahora se añade a uno en marcha sin volver a empezarlo', () => {
    const { aviso, cambio } = paraAhora(ELEGIBLES[1], nuevoId);
    const e = cambio(enMarcha());
    expect(aviso).toBe('Has añadido Remo con barra');
    expect(e.empezado).toBe(AHORA);
    expect(e.bloques.map((bloque) => (bloque.tipo === 'ejercicios' ? bloque.ejercicioIds : []))).toEqual([['press'], ['remo']]);
    expect(loQueToca(e)).toMatchObject({ b: 1 });
  });
});
