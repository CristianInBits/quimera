import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePaleta } from '@/tema/colores';
import { espacio, radio, texto } from '@/tema/medidas';

import { Boton } from './Boton';
import { SinDobleToque } from './SinDobleToque';

/** Lo que dura el aviso antes de irse solo. */
export const SEGUNDOS_PARA_DESHACER = 6;
/** Lo que dura con un lector de pantalla encendido: solo en decirlo tarda hasta diez, y luego hay que llegar a «Deshacer». */
export const SEGUNDOS_CON_LECTOR = 20;

/**
 * Lo último que se puede deshacer. «vez» cambia con cada aviso, para que dos seguidos con el mismo texto cuenten su
 * tiempo cada uno, y «yAhora» es lo que añade detrás el lector de pantalla.
 */
export type Aviso = { texto: string; vez: number; yAhora?: string; alDeshacer: () => void; alAcabar: () => void };

/**
 * Un aviso, durante unos segundos, con «Deshacer»: lo que se quita o se toca
 * sin querer, con una mano y sudando, se recupera de un toque. Flota abajo; en
 * «Entrenar», arriba, y en el Historial del iPhone va en su sitio. Nada más salir
 * no hace caso: el segundo toque de un doble toque desharía lo que hizo el primero.
 */
export function AvisoDeshacer({
  texto: mensaje,
  alDeshacer,
  alAcabar,
  enLinea = false,
  arriba = false,
  encimaDe,
  yAhora,
  queSeVe,
  margen = espacio[4],
  onLayout,
}: {
  texto: string;
  alDeshacer: () => void;
  alAcabar: () => void;
  /**
   * En su sitio dentro de la pantalla, en vez de flotar abajo. Lo usan las
   * pestañas: en el iPhone la pantalla pasa por debajo de la barra de
   * pestañas, que taparía un aviso pegado abajo.
   */
  enLinea?: boolean;
  /** Flotando arriba, debajo de la cabecera, para no tapar el botón grande de «Entrenar». */
  arriba?: boolean;
  /** Lo que mide lo que hay debajo al flotar abajo, como el botón de la lista. Si no se dice, la barra del sistema. */
  encimaDe?: number;
  /** Lo que añade el lector de pantalla detrás del aviso, como la serie que toca ahora. */
  yAhora?: string;
  /** Lo que, al cambiar, puede dejar el aviso debajo del dedo, como el selector al cerrarse: tampoco hace caso justo después. */
  queSeVe?: string;
  /**
   * Lo que deja a cada lado al flotar: el margen de los lados de su pantalla,
   * para que quede alineado con lo de debajo. Flotando, se cuenta desde el
   * borde de la pantalla, no desde el relleno de la pantalla.
   */
  margen?: number;
  /** Lo que mide al pintarse, para que la pantalla deje sitio debajo mientras se ve. */
  onLayout?: ViewProps['onLayout'];
}) {
  const paleta = usePaleta();
  // La app se dibuja hasta el borde de abajo, por detrás de la barra de
  // navegación de Android y de la raya del iPhone: el aviso va por encima.
  const margenes = useSafeAreaInsets();
  useEffect(() => {
    // Todo en un solo anuncio: de dos seguidos, el segundo puede cortar al primero.
    AccessibilityInfo.announceForAccessibility([`${mensaje}. Se puede deshacer.`, yAhora].filter(Boolean).join(' '));
    let temporizador = setTimeout(alAcabar, SEGUNDOS_PARA_DESHACER * 1000);
    let seVe = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((conLector) => {
      if (!seVe || !conLector) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(alAcabar, SEGUNDOS_CON_LECTOR * 1000);
    });
    return () => {
      seVe = false;
      clearTimeout(temporizador);
    };
  }, [mensaje, yAhora, alAcabar]);
  const desdeAbajo = (encimaDe ?? margenes.bottom) + espacio[4];
  return (
    <SinDobleToque
      testID="aviso-deshacer"
      queSeVe={queSeVe}
      accessibilityLiveRegion="polite"
      onLayout={onLayout}
      style={[
        estilos.aviso,
        enLinea
          ? estilos.enLinea
          : [estilos.flotante, { left: margen, right: margen }, arriba ? { top: espacio[2] } : { bottom: desdeAbajo }],
        { backgroundColor: paleta.texto },
      ]}
    >
      <Text style={[estilos.texto, { color: paleta.fondo }]}>{mensaje}</Text>
      <Boton titulo="Deshacer" variante="sutil" color={paleta.fondo} alPulsar={alDeshacer} />
    </SinDobleToque>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    borderRadius: radio.boton,
    paddingLeft: espacio[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flotante: {
    position: 'absolute',
  },
  enLinea: {
    marginBottom: espacio[3],
  },
  texto: {
    flex: 1,
    fontSize: texto.m,
  },
});
