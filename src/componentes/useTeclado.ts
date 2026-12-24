import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Si el teclado está abierto. En el iPhone cambia cuando empieza a moverse, que
 * es cuando EvitarTeclado aparta lo demás; Android solo avisa después. Los dos
 * avisos de después valen también en el iPhone, para una pantalla que salga con
 * el teclado ya yéndose, que se pierde el primero.
 */
export function useTeclado(): boolean {
  const [abierto, setAbierto] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const suscripciones = [
      Keyboard.addListener('keyboardWillShow', () => setAbierto(true)),
      Keyboard.addListener('keyboardDidShow', () => setAbierto(true)),
      Keyboard.addListener('keyboardWillHide', () => setAbierto(false)),
      Keyboard.addListener('keyboardDidHide', () => setAbierto(false)),
    ];
    return () => suscripciones.forEach((suscripcion) => suscripcion.remove());
  }, []);
  return abierto;
}
