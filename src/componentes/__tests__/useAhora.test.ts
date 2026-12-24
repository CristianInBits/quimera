import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useAhora } from '@/componentes/useAhora';

const T = new Date(2026, 10, 15, 18, 5).getTime();

describe('La hora de ahora', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: T });
    jest.mocked(AppState.addEventListener).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('se pone al día sola cada tanto, y deja de hacerlo al quitarse', async () => {
    const { result, unmount } = await renderHook(() => useAhora(5_000));
    expect(result.current).toBe(T);
    await act(() => jest.advanceTimersByTimeAsync(4_999));
    expect(result.current).toBe(T);
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(result.current).toBe(T + 5_000);
    const parar = jest.spyOn(globalThis, 'clearInterval');
    await unmount();
    expect(parar).toHaveBeenCalledTimes(1);
  });

  it('al volver la app a primer plano se pone al día sin esperar, porque en segundo plano no cuenta', async () => {
    const { result, unmount } = await renderHook(() => useAhora(60_000));
    const [[, alCambiar]] = jest.mocked(AppState.addEventListener).mock.calls;
    const { remove } = jest.mocked(AppState.addEventListener).mock.results[0].value;
    jest.setSystemTime(T + 3_600_000);
    await act(async () => alCambiar('background'));
    expect(result.current).toBe(T);
    await act(async () => alCambiar('active'));
    expect(result.current).toBe(T + 3_600_000);
    expect(remove).not.toHaveBeenCalled();
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
