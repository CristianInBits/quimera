import { StyleSheet, Text } from 'react-native';

import { useAhora } from '@/componentes/useAhora';
import { usePaleta } from '@/tema/colores';
import { ESCALA_DE_LA_CABECERA, datos } from '@/tema/medidas';

import { textoDeMinutos, type EntrenoEnEdicion } from './editor';
import { minutosEntrenando } from './textosDeEntrenar';

/** Cada cuánto se mira la hora: el minuto cambia, como mucho, con este retraso. */
const CADA_MS = 5_000;

/** En la cabecera de «Entrenar», los minutos que se llevan entrenando: «24 min». */
export function MinutosEntrenando({ entreno }: { entreno: EntrenoEnEdicion }) {
  const paleta = usePaleta();
  const minutos = minutosEntrenando(entreno, useAhora(CADA_MS));
  return (
    <Text
      accessibilityLabel={`Llevas ${textoDeMinutos(minutos)}`}
      maxFontSizeMultiplier={ESCALA_DE_LA_CABECERA}
      style={[datos, estilos.minutos, { color: paleta.textoTenue }]}
    >
      {minutos} min
    </Text>
  );
}

const estilos = StyleSheet.create({
  minutos: {
    fontSize: 15,
    fontWeight: '600',
  },
});
