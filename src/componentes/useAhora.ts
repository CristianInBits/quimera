import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * La hora de ahora, en milisegundos, que se pone al día cada tanto y al volver
 * la app a primer plano. No se puede leer al pintar, porque React Compiler
 * guarda ese valor y la pantalla seguiría con la hora de cuando se abrió.
 */
export function useAhora(cadaMs: number): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const actualizar = () => setAhora(Date.now());
    const reloj = setInterval(actualizar, cadaMs);
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') actualizar();
    });
    return () => {
      clearInterval(reloj);
      suscripcion.remove();
    };
  }, [cadaMs]);
  return ahora;
}
