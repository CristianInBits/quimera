import { renderHook } from '@testing-library/react-native';

import { ESPERA_TRAS_CAMBIAR, useEspera } from '@/componentes/useEspera';

describe('La espera después de cambiar lo que se ve', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('no hace caso durante el medio segundo de después de aparecer, ni el de después de cada cambio', async () => {
    const { result, rerender } = await renderHook(({ seVe }: { seVe: string }) => useEspera(seVe, { seguidos: true }), {
      initialProps: { seVe: 'serie 1' },
    });
    const responde = result.current;
    expect(responde()).toBe(false);
    jest.advanceTimersByTime(ESPERA_TRAS_CAMBIAR - 1);
    expect(responde()).toBe(false);
    jest.advanceTimersByTime(1);
    expect(responde()).toBe(true);

    // Volver a pintarse con lo mismo, como al escribir un número, no vuelve a esperar.
    await rerender({ seVe: 'serie 1' });
    expect(result.current()).toBe(true);
    await rerender({ seVe: 'serie 2' });
    expect(result.current()).toBe(false);
    jest.advanceTimersByTime(ESPERA_TRAS_CAMBIAR);
    expect(result.current()).toBe(true);
    // Es siempre la misma función, y también sirve la de antes de cambiar.
    expect(result.current).toBe(responde);
  });

  it('después de un toque al que se hace caso vuelve a esperar, aunque todavía no haya cambiado nada', async () => {
    const { result } = await renderHook(() => useEspera('serie 1'));
    jest.advanceTimersByTime(ESPERA_TRAS_CAMBIAR);
    expect([result.current(), result.current()]).toEqual([true, false]);
    // Los que no valen no alargan la espera.
    jest.advanceTimersByTime(ESPERA_TRAS_CAMBIAR - 1);
    expect(result.current()).toBe(false);
    jest.advanceTimersByTime(1);
    expect(result.current()).toBe(true);
  });

  it('con «seguidos», como más y menos, valen todos los toques', async () => {
    const { result } = await renderHook(() => useEspera('los campos', { seguidos: true }));
    expect(result.current()).toBe(false);
    jest.advanceTimersByTime(ESPERA_TRAS_CAMBIAR);
    expect([result.current(), result.current(), result.current()]).toEqual([true, true, true]);
  });
});
