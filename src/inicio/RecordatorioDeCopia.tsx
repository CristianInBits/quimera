import { Pressable, StyleSheet, Text } from 'react-native';

import { Icono } from '@/componentes/Icono';
import { usePaleta } from '@/tema/colores';
import { espacio, radio, toqueMinimo } from '@/tema/medidas';

/**
 * El recordatorio de las copias en Inicio: una línea discreta que lleva a «Tus
 * datos». Va sobre el fondo suave y en colores neutros, porque el color de las
 * acciones es para la acción principal, y con la flecha de que lleva a otra
 * pantalla. Para el lector de pantalla es un botón que lee el texto. No se
 * cierra: se va cuando se apunta una copia.
 */
export function RecordatorioDeCopia({ texto, alPulsar }: { texto: string; alPulsar: () => void }) {
  const paleta = usePaleta();
  return (
    <Pressable
      testID="recordatorio-de-copia"
      accessibilityRole="button"
      accessibilityLabel={texto}
      onPress={alPulsar}
      style={({ pressed }) => [estilos.caja, { backgroundColor: paleta.superficieSuave }, pressed && estilos.pulsado]}
    >
      <Icono nombre="caja" color={paleta.textoTenue} tamano={20} />
      <Text style={[estilos.texto, { color: paleta.texto }]}>{texto}</Text>
      <Icono nombre="siguiente" color={paleta.textoTenue} tamano={20} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  caja: {
    minHeight: toqueMinimo,
    marginTop: espacio[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: espacio[3],
    paddingHorizontal: 14,
    borderRadius: radio.pequeno,
  },
  // El texto se parte en líneas entre los dos iconos, en vez de salirse, con la letra de los
  // párrafos de «Tus datos».
  texto: {
    flexShrink: 1,
    flexGrow: 1,
    fontSize: 15,
  },
  pulsado: {
    opacity: 0.7,
  },
});
