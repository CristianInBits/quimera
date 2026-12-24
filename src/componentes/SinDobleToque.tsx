import { useEffect, useState } from 'react';
import { View, type ViewProps } from 'react-native';

import { ESPERA_TRAS_CAMBIAR } from './useEspera';

/**
 * Una parte de la pantalla que no hace caso a los toques, ni en sus botones ni
 * en sus campos, durante el medio segundo de después de aparecer o de cambiar
 * «queSeVe»: debajo del dedo hay ya otra cosa, y el segundo toque de un doble
 * toque caería en ella.
 *
 * Va por dentro de lo que se desplaza, nunca alrededor: alrededor, durante ese
 * medio segundo tampoco se podría desplazar. Y se queda con los toques, en vez de
 * dejarlos pasar, porque con el teclado abierto el que llega a lo que se desplaza
 * lo cierra.
 */
export function SinDobleToque({ queSeVe = '', ...resto }: ViewProps & { queSeVe?: string }) {
  const [visto, setVisto] = useState({ queSeVe, sordo: true });
  // En el mismo pintado en el que cambia lo que se ve, no después: si no, quedaría un hueco.
  if (visto.queSeVe !== queSeVe) setVisto({ queSeVe, sordo: true });
  useEffect(() => {
    const temporizador = setTimeout(() => setVisto({ queSeVe, sordo: false }), ESPERA_TRAS_CAMBIAR);
    return () => clearTimeout(temporizador);
  }, [queSeVe]);
  const { sordo } = visto;
  return <View {...resto} pointerEvents={sordo ? 'box-only' : 'auto'} onStartShouldSetResponder={() => sordo} />;
}
