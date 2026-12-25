import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';

import type { Ejercicio } from '@/datos/ejercicios';
import { acabar, entrenar, hecha } from '@/gimnasio/directo';
import { anadirEjercicio, cambiarEntreno, cambiarSerie, entrenoNuevo, type EntrenoEnEdicion } from '@/gimnasio/editor';
import { EntrenoAMedias } from '@/gimnasio/EntrenoAMedias';
import { PALETAS } from '@/tema/colores';

// La escala de la letra del sistema.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));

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
const EJERCICIOS = new Map([ejercicio('press', 'Press banca'), ejercicio('remo', 'Remo con barra')].map((e) => [e.id, e]));

const vacio = () => entrenoNuevo(() => 'entreno', LAS_SEIS);
const preparado = () => anadirEjercicio(anadirEjercicio(vacio(), 'press', 'b1', 's1'), 'remo', 'b2', 's2');
/** El mismo, con algo apuntado en su primera serie. */
const conNumeros = () => cambiarSerie(preparado(), 'b1', 's1', { peso: '60', repeticiones: '8' });

const alEntrenar = jest.fn();
const alVerLaLista = jest.fn();
const pintar = (entreno: EntrenoEnEdicion, { seEntrena = true, hoy = HOY } = {}) =>
  render(
    <EntrenoAMedias
      entreno={entreno}
      ejercicios={EJERCICIOS}
      hoy={hoy}
      seEntrena={seEntrena}
      alEntrenar={alEntrenar}
      alVerLaLista={alVerLaLista}
    />,
  );
const estilo = (elemento: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(elemento.props.style);
/** Los botones, en orden, y cuál es el principal, que es el relleno. */
const botones = () =>
  screen
    .getAllByRole('button')
    .map((boton) => [boton.props.accessibilityLabel, estilo(boton).backgroundColor === PALETAS.claro.primario]);

describe('La tarjeta del entreno a medias', () => {
  afterEach(() => {
    mockEscala = 1;
    alEntrenar.mockClear();
    alVerLaLista.mockClear();
    jest.mocked(useColorScheme).mockReset();
  });

  it('dice qué es, de qué día y con qué ejercicios, y cómo empezar otro', async () => {
    await pintar(preparado());
    expect(screen.getByRole('header', { name: 'Tienes uno a medias' })).toBeOnTheScreen();
    expect(screen.getByText('Hoy, 18:05').props.accessibilityLabel).toBe('Hoy, a las 18:05');
    expect(screen.getByText('Press banca y Remo con barra')).toBeOnTheScreen();
    expect(
      screen.getByText('Para empezar otro, abre la lista y guárdalo si ya lo has hecho, o descártalo.'),
    ).toBeOnTheScreen();
  });

  it('el día se dice contando desde hoy', async () => {
    await pintar(preparado(), { hoy: '2026-12-26' });
    expect(screen.getByText('Ayer, 18:05')).toBeOnTheScreen();
    await screen.rerender(
      <EntrenoAMedias
        entreno={preparado()}
        ejercicios={EJERCICIOS}
        hoy="2026-12-28"
        seEntrena
        alEntrenar={alEntrenar}
        alVerLaLista={alVerLaLista}
      />,
    );
    expect(screen.getByText('vie 25 dic, 18:05').props.accessibilityLabel).toBe('Viernes 25 de diciembre, a las 18:05');
  });

  it('una lista preparada se entrena, que es lo principal, o se mira', async () => {
    await pintar(preparado());
    expect(botones()).toEqual([
      ['Entrenar', true],
      ['Ver la lista', false],
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Entrenar' }));
    expect([alEntrenar.mock.calls.length, alVerLaLista.mock.calls.length]).toEqual([1, 0]);
    await fireEvent.press(screen.getByRole('button', { name: 'Ver la lista' }));
    expect([alEntrenar.mock.calls.length, alVerLaLista.mock.calls.length]).toEqual([1, 1]);
  });

  it('en marcha se sigue; acabado, también, pero lo principal es la lista, donde se guarda', async () => {
    const enMarcha = hecha(entrenar(preparado(), AHORA), AHORA + 60_000);
    await pintar(enMarcha);
    expect(botones()).toEqual([
      ['Seguir entrenando', true],
      ['Ver la lista', false],
    ]);
    await screen.unmount();
    await pintar(acabar(enMarcha));
    expect(botones()).toEqual([
      ['Seguir entrenando', false],
      ['Ver la lista', true],
    ]);
  });

  it.each([
    ['la duración', { minutos: '45' }],
    ['el esfuerzo', { esfuerzo: 7 }],
  ])('con algo apuntado y con %s, lo principal es la lista, donde se guarda, aunque se pueda entrenar', async (_, loDelFinal) => {
    await pintar(cambiarEntreno(conNumeros(), loDelFinal));
    expect(botones()).toEqual([
      ['Entrenar', false],
      ['Ver la lista', true],
    ]);
    await screen.unmount();
    // Sin ningún número ni nada marcado se está preparando: lo principal sigue siendo entrenarlo.
    await pintar(cambiarEntreno(preparado(), loDelFinal));
    expect(botones()).toEqual([
      ['Entrenar', true],
      ['Ver la lista', false],
    ]);
  });

  it('si ya no se puede entrenar, solo queda la lista', async () => {
    await pintar(preparado(), { seEntrena: false });
    expect(botones()).toEqual([['Ver la lista', true]]);
  });

  it('los botones llevan su icono, menos con la letra grande, que en un móvil estrecho no deja sitio', async () => {
    const iconos = () =>
      ['entrenar', 'lista'].map((icono) => screen.queryByTestId(`icono-${icono}`, { includeHiddenElements: true }) !== null);
    mockEscala = 1.29;
    await pintar(preparado());
    expect(iconos()).toEqual([true, true]);
    await screen.unmount();
    mockEscala = 1.3;
    await pintar(preparado());
    expect(iconos()).toEqual([false, false]);
    expect(botones().map(([nombre]) => nombre)).toEqual(['Entrenar', 'Ver la lista']);
  });

  it('sin ejercicios, lo dice', async () => {
    await pintar({ ...vacio(), notas: 'Con prisa' });
    expect(screen.getByText('Todavía sin ejercicios')).toBeOnTheScreen();
  });

  it.each(['claro', 'oscuro'] as const)('en modo %s, va en el tinte del gimnasio, con las tintas de ese modo', async (modo) => {
    jest.mocked(useColorScheme).mockReturnValue(modo === 'claro' ? 'light' : 'dark');
    const paleta = PALETAS[modo];
    await pintar(preparado());
    expect(screen.getByTestId('a-medias')).toHaveStyle({ backgroundColor: paleta.disciplina.gimnasio.tinte, borderRadius: 24 });
    for (const cual of ['Tienes uno a medias', 'Hoy, 18:05', 'Press banca y Remo con barra']) {
      expect(estilo(screen.getByText(cual)).color).toBe(paleta.texto);
    }
    expect(estilo(screen.getByText(/^Para empezar otro/)).color).toBe(paleta.textoTenue);
    // El botón sin relleno va sobre el tinte: lleva el borde de los controles.
    expect(screen.getByRole('button', { name: 'Ver la lista' })).toHaveStyle({ borderColor: paleta.bordeControl });
  });
});
