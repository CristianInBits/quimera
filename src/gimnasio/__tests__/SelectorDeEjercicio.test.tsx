import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';
import type { Ejercicio } from '@/datos/ejercicios';
import { SelectorDeEjercicio } from '@/gimnasio/SelectorDeEjercicio';
import { PALETAS } from '@/tema/colores';

// Al cerrarlo se sigue viendo, como en el iPhone mientras se va.
jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => children,
}));

const PRESS: Ejercicio = { id: 'press', nombre: 'Press banca', grupo: 'pecho', mide: ['peso', 'repeticiones'], porMancuerna: false };
const pasan = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe('El selector de ejercicios', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(['Press banca', 'Carrera en cinta'])(
    '«%s» se elige una sola vez: ni con el doble toque que abre el selector, ni con dos seguidos, ni mientras se va',
    async (cual) => {
      const alElegir = jest.fn();
      const selector = (visible: boolean) => (
        <SelectorDeEjercicio
          visible={visible}
          ejercicios={[PRESS]}
          color={PALETAS.claro.texto}
          alElegir={alElegir}
          alElegirCarrera={alElegir}
          alCerrar={() => {}}
        />
      );
      const tocar = () => fireEvent.press(screen.getByText(cual));
      const pantalla = await render(selector(false));
      await pasan(ESPERA_TRAS_CAMBIAR);
      await pantalla.rerender(selector(true));
      await pasan(ESPERA_TRAS_CAMBIAR - 1);
      await tocar();
      expect(alElegir).not.toHaveBeenCalled();
      await pasan(1);
      await tocar();
      await tocar();
      expect(alElegir).toHaveBeenCalledTimes(1);
      await pantalla.rerender(selector(false));
      await pasan(ESPERA_TRAS_CAMBIAR);
      await tocar();
      expect(alElegir).toHaveBeenCalledTimes(1);
    },
  );

  it('el doble toque que lo abre no lo cierra ni cambia de grupo; después se cambia de grupo las veces que haga falta', async () => {
    const alCerrar = jest.fn();
    const selector = (visible: boolean) => (
      <SelectorDeEjercicio
        visible={visible}
        ejercicios={[PRESS]}
        color={PALETAS.claro.texto}
        alElegir={() => {}}
        alElegirCarrera={null}
        alCerrar={alCerrar}
      />
    );
    const elegido = () => screen.getByRole('tab', { selected: true });
    const pantalla = await render(selector(false));
    await pasan(ESPERA_TRAS_CAMBIAR);
    await pantalla.rerender(selector(true));
    await pasan(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Cerrar'));
    await fireEvent.press(screen.getByText('Espalda'));
    expect(alCerrar).not.toHaveBeenCalled();
    expect(elegido()).toHaveTextContent('Pecho');
    await pasan(1);
    for (const grupo of ['Espalda', 'Core']) {
      await fireEvent.press(screen.getByText(grupo));
      expect(elegido()).toHaveTextContent(grupo);
    }
    await fireEvent.press(screen.getByText('Cerrar'));
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('la fila de grupos no se reparte el alto con la lista: encogida, corta los botones por abajo', async () => {
    await render(
      <SelectorDeEjercicio
        visible
        ejercicios={[PRESS]}
        color={PALETAS.claro.texto}
        alElegir={() => {}}
        alElegirCarrera={() => {}}
        alCerrar={() => {}}
      />,
    );
    // Jest no coloca nada: se mira el estilo, que ScrollView trae con los dos a 1.
    let fila = screen.getByRole('tab', { name: 'Pecho' });
    while (fila.type !== 'RCTScrollView') fila = fila.parent!;
    expect(fila.props.horizontal).toBe(true);
    expect(fila).toHaveStyle({ flexGrow: 0, flexShrink: 0 });
  });
});
