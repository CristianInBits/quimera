import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';
import type { Ejercicio } from '@/datos/ejercicios';
import { AcabasDeHacer } from '@/gimnasio/AcabasDeHacer';
import { loUltimo } from '@/gimnasio/directo';
import {
  entrenoNuevo,
  nombresDeLosBloques,
  type BloqueEnEdicion,
  type EntrenoEnEdicion,
  type SerieEnEdicion,
} from '@/gimnasio/editor';
import { T0 } from '@/pruebas/datos';

// La escala de la letra del sistema.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));

const ejercicio = (id: string, nombre: string, mide: Ejercicio['mide'] = ['peso', 'repeticiones']): Ejercicio => ({
  id,
  nombre,
  grupo: 'pecho',
  mide,
  porMancuerna: false,
});
const EJERCICIOS = new Map(
  [
    ejercicio('press', 'Press banca'),
    ejercicio('remo', 'Remo con barra'),
    ejercicio('fondos', 'Fondos en paralelas', ['repeticiones']),
    ejercicio('plancha', 'Plancha', ['tiempo']),
  ].map((x) => [x.id, x]),
);

const serie = (id: string, datos: Partial<SerieEnEdicion> = {}): SerieEnEdicion => ({
  id,
  repeticiones: '',
  peso: '',
  segundos: '',
  hecha: T0,
  saltada: false,
  ...datos,
});

/** Un ejercicio, o una superserie, con estas vueltas. */
const deEjercicios = (ejercicioIds: string[], ...vueltas: SerieEnEdicion[][]): BloqueEnEdicion => ({
  tipo: 'ejercicios',
  id: 'b1',
  ejercicioIds,
  vueltas: vueltas.map((series) => ({ series, descansoDeVerdad: '' })),
  descansoEntreSeries: '',
  descansoDespues: '',
  abierto: false,
});
const cinta = (kilometros: string, minutos: string): BloqueEnEdicion => ({
  tipo: 'carrera',
  id: 'b1',
  kilometros,
  minutos,
  descansoDespues: '',
  hecha: T0,
  saltada: false,
});

/** Lo pinta como lo hace «Entrenar», con lo último que se marcó. */
function tarjeta(bloque: BloqueEnEdicion, { alSaltar = () => {}, cambiar = () => {} }: { alSaltar?: (serieId: string) => void; cambiar?: () => void } = {}) {
  const e: EntrenoEnEdicion = { ...entrenoNuevo(() => 'e', new Date(T0)), bloques: [bloque] };
  const paso = loUltimo(e);
  if (paso === null) throw new Error('No hay nada hecho');
  return (
    <AcabasDeHacer
      bloque={bloque}
      paso={paso}
      nombre={nombresDeLosBloques(e, EJERCICIOS)[0]}
      ejercicios={bloque.tipo === 'carrera' ? [] : bloque.ejercicioIds.map((id) => EJERCICIOS.get(id))}
      cambiar={cambiar}
      alSaltar={alSaltar}
    />
  );
}
/** Los números que se pueden corregir, por su etiqueta. */
const campos = () => screen.queryAllByLabelText(/^(Peso|Repeticiones|Segundos|Distancia|Tiempo)/).map((x) => x.props.accessibilityLabel);

/** Deja pasar el medio segundo en el que la tarjeta no hace caso. */
const esperar = () => act(() => jest.advanceTimersByTimeAsync(ESPERA_TRAS_CAMBIAR));

describe('Lo que se acaba de hacer, en «Entrenar»', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    mockEscala = 1;
  });

  it.each<[string, BloqueEnEdicion, string[]]>([
    [
      'una serie',
      deEjercicios(['press'], [serie('1', { hecha: T0 - 1 })], [serie('2', { peso: '60', repeticiones: '8' })]),
      ['Press banca, serie 2 de 2', '60 kg × 8'],
    ],
    ['una plancha', deEjercicios(['plancha'], [serie('1', { segundos: '45' })]), ['Plancha, serie 1', '0:45']],
    ['una carrera', cinta('2,5', '20'), ['Carrera en cinta', '2,5 km en 20 minutos']],
    [
      'una vuelta, sin el ejercicio que se saltó',
      deEjercicios(
        ['press', 'remo', 'fondos'],
        [serie('1', { repeticiones: '8' }), serie('2', { hecha: null, saltada: true }), serie('3', { repeticiones: '12' })],
      ),
      ['Vuelta 1', 'Press banca: 8 reps', 'Fondos en paralelas: 12 reps'],
    ],
  ])('dice %s con sus números, y los campos se quedan cerrados', async (_cual, bloque, lineas) => {
    await render(tarjeta(bloque));
    for (const linea of lineas) expect(screen.getByText(linea)).toBeOnTheScreen();
    expect(screen.queryByText(/^Remo/)).toBeNull();
    expect(campos()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Corregir lo que acabas de hacer' })).toBeOnTheScreen();
  });

  it.each<[string, BloqueEnEdicion, string[]]>([
    ['las repeticiones', deEjercicios(['press'], [serie('1', { peso: '60' })]), ['Peso (kg)', 'Repeticiones']],
    ['los segundos', deEjercicios(['plancha'], [serie('1')]), ['Segundos']],
    [
      'la distancia',
      cinta('', '20'),
      ['Distancia de la carrera en cinta, en kilómetros', 'Tiempo de la carrera en cinta, en minutos'],
    ],
    [
      'las repeticiones de uno de la vuelta',
      deEjercicios(['fondos', 'plancha'], [serie('1'), serie('2', { segundos: '30' })]),
      ['Repeticiones de Fondos en paralelas', 'Segundos de Plancha'],
    ],
  ])('si faltan %s, que hacen falta para guardar, sale con los campos abiertos', async (_cual, bloque, abiertos) => {
    await render(tarjeta(bloque));
    expect(campos()).toEqual(abiertos);
    // Lo resumido se quita, que ya está en los campos.
    expect(screen.queryByText(/Sin apuntar|20 minutos/)).toBeNull();
    await esperar();
    await fireEvent.press(screen.getByRole('button', { name: 'Listo, cerrar los campos' }));
    expect(campos()).toEqual([]);
  });

  it('sin el peso o sin los minutos no se abre solo, porque se puede guardar así', async () => {
    const pantalla = await render(tarjeta(deEjercicios(['press'], [serie('1', { repeticiones: '8' })])));
    expect(campos()).toEqual([]);
    await pantalla.unmount();
    await render(tarjeta(cinta('2,5', '')));
    expect(campos()).toEqual([]);
    expect(screen.getByText('2,5 km')).toBeOnTheScreen();
  });

  it('en una vuelta de tres, un doble toque en «Saltar» no quita dos ejercicios', async () => {
    const alSaltar = jest.fn();
    const vuelta = (sinElPrimero: boolean) =>
      deEjercicios(
        ['press', 'remo', 'fondos'],
        [serie('1', sinElPrimero ? { hecha: null, saltada: true } : {}), serie('2'), serie('3')],
      );
    const pantalla = await render(tarjeta(vuelta(false), { alSaltar }));
    const saltar = (nombre: string) => fireEvent.press(screen.getByLabelText(`Saltar ${nombre} en esta vuelta`));
    await esperar();
    await saltar('Press banca');
    expect(alSaltar.mock.calls).toEqual([['1']]);
    // El remo sube a su sitio.
    await pantalla.rerender(tarjeta(vuelta(true), { alSaltar }));
    await saltar('Remo con barra');
    expect(alSaltar).toHaveBeenCalledTimes(1);
    await esperar();
    await saltar('Remo con barra');
    expect(alSaltar.mock.calls).toEqual([['1'], ['2']]);
  });

  it.each<[string, BloqueEnEdicion, string]>([
    ['una serie', deEjercicios(['press'], [serie('1', { peso: '60', repeticiones: '8' })]), 'Peso (kg)'],
    ['una carrera', cinta('2,5', '20'), 'Distancia de la carrera en cinta, en kilómetros'],
  ])('en %s, un doble toque en «Corregir» ni abre el teclado, ni cambia un número, ni cierra los campos; después cuenta cada toque en más', async (_cual, bloque, campo) => {
    const cambiar = jest.fn();
    await render(tarjeta(bloque, { cambiar }));
    await esperar();
    await fireEvent.press(screen.getByLabelText('Corregir lo que acabas de hacer'));
    // El campo lo abre el móvil, no React Native: no le llega el toque.
    let envuelve = screen.getByLabelText(campo).parent;
    while (envuelve !== null && envuelve.props.pointerEvents !== 'box-only') envuelve = envuelve.parent;
    expect(envuelve).not.toBeNull();
    await fireEvent.press(screen.getByLabelText(`Subir ${campo}`));
    await fireEvent.press(screen.getByLabelText('Listo, cerrar los campos'));
    expect(campos()).toContain(campo);
    expect(cambiar).not.toHaveBeenCalled();
    await esperar();
    for (let i = 0; i < 3; i += 1) await fireEvent.press(screen.getByLabelText(`Subir ${campo}`));
    expect(cambiar).toHaveBeenCalledTimes(3);
    await fireEvent.press(screen.getByLabelText('Listo, cerrar los campos'));
    expect(campos()).toEqual([]);
  });

  it('si en la vuelta solo se hizo un ejercicio, no se puede saltar', async () => {
    await render(tarjeta(deEjercicios(['press', 'remo'], [serie('1'), serie('2', { hecha: null, saltada: true })])));
    expect(campos()).toEqual(['Peso (kg) de Press banca', 'Repeticiones de Press banca']);
    expect(screen.queryByText('Saltar')).toBeNull();
  });

  it('«Corregir» va debajo desde el 110 % de letra, para que el nombre más largo no se parta', async () => {
    const bloque = deEjercicios(['press'], [serie('1', { repeticiones: '8' })]);
    const fila = () => StyleSheet.flatten(screen.getByLabelText('Corregir lo que acabas de hacer').parent!.props.style);
    const pantalla = await render(tarjeta(bloque));
    expect(fila().flexDirection).toBe('row');
    mockEscala = Math.fround(1.1);
    await pantalla.unmount();
    await render(tarjeta(bloque));
    expect(fila().flexDirection).toBe('column');
  });
});
