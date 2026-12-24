import { act, render, screen } from '@testing-library/react-native';
import { useLayoutEffect } from 'react';

import { SinDobleToque } from '@/componentes/SinDobleToque';
import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';

const pasan = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/**
 * Si no hace caso. Con «box-only», el móvil no le da el toque a nada de dentro,
 * tampoco a los campos, que los abre él y no React Native. Y se lo queda ella,
 * para que no llegue a lo que se desplaza.
 */
function noHaceCaso(): boolean {
  const { pointerEvents, onStartShouldSetResponder } = screen.getByTestId('zona').props;
  expect(onStartShouldSetResponder()).toBe(pointerEvents === 'box-only');
  return pointerEvents === 'box-only';
}

describe('Una parte de la pantalla que no hace caso a los dobles toques', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('espera medio segundo al salir y con cada cambio, y no al pintarse otra vez con lo mismo', async () => {
    const pantalla = await render(<SinDobleToque testID="zona" queSeVe="serie 1" />);
    for (const queSeVe of ['serie 2', 'serie 3', 'serie 3']) {
      expect(noHaceCaso()).toBe(true);
      await pasan(ESPERA_TRAS_CAMBIAR - 1);
      expect(noHaceCaso()).toBe(true);
      await pasan(1);
      expect(noHaceCaso()).toBe(false);
      await pantalla.rerender(<SinDobleToque testID="zona" queSeVe={queSeVe} />);
    }
    expect(noHaceCaso()).toBe(false);
  });

  it('cuenta desde el último cambio, también cuando se vuelve a ver lo de antes', async () => {
    const pantalla = await render(<SinDobleToque testID="zona" queSeVe="sin teclado" />);
    for (const queSeVe of ['con teclado', 'sin teclado']) {
      await pasan(100);
      await pantalla.rerender(<SinDobleToque testID="zona" queSeVe={queSeVe} />);
    }
    // Mientras tanto acaban los dos medios segundos de antes, que ya no cuentan.
    for (let ms = 100; ms < ESPERA_TRAS_CAMBIAR; ms += 100) {
      await pasan(100);
      expect(noHaceCaso()).toBe(true);
    }
    await pasan(100);
    expect(noHaceCaso()).toBe(false);
  });

  it('deja de hacer caso en el mismo pintado en el que cambia lo que se ve, no en el siguiente', async () => {
    const alPintarse = jest.fn();
    const LoDeDentro = ({ queSeVe }: { queSeVe: string }) => {
      useLayoutEffect(() => {
        if (queSeVe === 'serie 2') alPintarse(noHaceCaso());
      }, [queSeVe]);
      return null;
    };
    const zona = (queSeVe: string) => (
      <SinDobleToque testID="zona" queSeVe={queSeVe}>
        <LoDeDentro queSeVe={queSeVe} />
      </SinDobleToque>
    );
    const pantalla = await render(zona('serie 1'));
    await pasan(ESPERA_TRAS_CAMBIAR);
    await pantalla.rerender(zona('serie 2'));
    expect(alPintarse.mock.calls).toEqual([[true]]);
  });
});
