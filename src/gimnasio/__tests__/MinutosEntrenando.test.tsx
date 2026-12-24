import { act, render, screen } from '@testing-library/react-native';

import { MinutosEntrenando } from '@/gimnasio/MinutosEntrenando';
import { entrenar } from '@/gimnasio/directo';
import { anadirEjercicio, entrenoNuevo } from '@/gimnasio/editor';

const T = new Date(2026, 10, 15, 18, 5).getTime();
const MINUTO = 60_000;

describe('Los minutos de la cabecera de «Entrenar»', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: T });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('cambian solos, cinco segundos después de cada minuto como mucho, y crecen lo mismo que el título', async () => {
    const lista = anadirEjercicio(entrenoNuevo(() => 'e', new Date()), 'press', 'b', 's');
    // Se empezó hace 23 minutos y medio.
    await render(<MinutosEntrenando entreno={entrenar(lista, T - 23.5 * MINUTO)} />);
    const minutos = () => screen.getByLabelText(/^Llevas/);
    expect(minutos()).toHaveTextContent('23 min');
    expect(minutos().props.accessibilityLabel).toBe('Llevas 23 minutos');
    expect(minutos().props.maxFontSizeMultiplier).toBe(1.3);
    // El minuto 24 llega a los 30 segundos: a los 35 ya tiene que verse.
    await act(() => jest.advanceTimersByTimeAsync(29_000));
    expect(minutos()).toHaveTextContent('23 min');
    await act(() => jest.advanceTimersByTimeAsync(6_000));
    expect(minutos()).toHaveTextContent('24 min');
  });
});
