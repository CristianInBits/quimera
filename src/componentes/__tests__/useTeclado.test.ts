import { act, renderHook } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { useTeclado } from '@/componentes/useTeclado';

type Evento = Parameters<typeof Keyboard.addListener>[0];

describe('Si el teclado está abierto', () => {
  it('cuenta con el que ya estaba abierto al pintarse, y sigue los que se abren y se cierran', async () => {
    const oyentes = new Map<Evento, () => void>();
    const quitar = jest.fn();
    const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    const escuchar = jest.spyOn(Keyboard, 'addListener').mockImplementation(((cual: Evento, oyente: () => void) => {
      oyentes.set(cual, oyente);
      return { remove: quitar };
    }) as unknown as typeof Keyboard.addListener);
    try {
      const { result, unmount } = await renderHook(() => useTeclado());
      // De la lista a «Entrenar» se pasa con el teclado cerrándose: todavía ocupa su sitio.
      expect(result.current).toBe(true);
      const avisan = async (cual: Evento) => {
        await act(async () => oyentes.get(cual)?.());
        return result.current;
      };
      expect(await avisan('keyboardDidHide')).toBe(false);
      expect(await avisan('keyboardDidShow')).toBe(true);
      // En el iPhone, desde que empieza a moverse.
      expect(await avisan('keyboardWillHide')).toBe(false);
      expect(await avisan('keyboardWillShow')).toBe(true);
      await unmount();
      expect(quitar).toHaveBeenCalledTimes(4);
    } finally {
      visible.mockRestore();
      escuchar.mockRestore();
    }
  });
});
