import { useCallback, useLayoutEffect, useRef } from 'react';

/** Lo que se espera, en milisegundos, desde que cambia lo que se ve hasta hacer caso a un toque. */
export const ESPERA_TRAS_CAMBIAR = 500;

/**
 * Para que un doble toque no haga dos cosas: devuelve una función que dice si
 * ya se puede hacer caso a un toque, que es que no durante el medio segundo de
 * después de que aparezca o cambie lo que se ve. «queSeVe» lo nombra, y tiene
 * que ser distinto con cada cambio. Es la misma espera de «Tus datos».
 *
 * Después de un toque al que se hace caso se espera también: con el móvil
 * atascado, los dos de un doble toque llegan juntos, antes de que cambie nada.
 * Con «seguidos» no, para los botones que se tocan varias veces, como el de más.
 *
 * Vale para un botón. Para una parte entera de la pantalla, con sus campos, está
 * SinDobleToque.
 */
export function useEspera(queSeVe: string, { seguidos = false }: { seguidos?: boolean } = {}): () => boolean {
  const desde = useRef(-Infinity);
  useLayoutEffect(() => {
    desde.current = performance.now();
  }, [queSeVe]);
  return useCallback(() => {
    const ahora = performance.now();
    if (ahora - desde.current < ESPERA_TRAS_CAMBIAR) return false;
    if (!seguidos) desde.current = ahora;
    return true;
  }, [seguidos]);
}
