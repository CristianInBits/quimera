import { Pressable, StyleSheet, Text } from 'react-native';

import { Icono, type NombreDeIcono } from '@/componentes/Icono';
import { usePaleta } from '@/tema/colores';
import { ESCALA_DE_LA_CABECERA, espacio, texto, toqueMinimo } from '@/tema/medidas';

/**
 * Un botón de la cabecera de una pantalla, como «Lista» y «Acabar» en
 * «Entrenar». La cabecera es nativa y no crece con la letra del sistema, así
 * que él crece como mucho lo mismo que su título (ESCALA_DE_LA_CABECERA). Va
 * pegado al margen de la cabecera, y se puede tocar un poco por fuera.
 */
export function BotonDeCabecera({
  titulo,
  icono,
  etiqueta = titulo,
  alPulsar,
}: {
  titulo: string;
  icono?: NombreDeIcono;
  /** Lo que lee el lector de pantalla, si el título no basta. */
  etiqueta?: string;
  alPulsar: () => void;
}) {
  const paleta = usePaleta();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      hitSlop={espacio[2]}
      onPress={alPulsar}
      style={({ pressed }) => [estilos.boton, pressed && estilos.pulsado]}
    >
      {icono !== undefined && (
        <Icono nombre={icono} color={paleta.texto} tamano={22} escalaMaxima={ESCALA_DE_LA_CABECERA} />
      )}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={ESCALA_DE_LA_CABECERA}
        style={[estilos.titulo, { color: paleta.texto }]}
      >
        {titulo}
      </Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minWidth: toqueMinimo,
    minHeight: toqueMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espacio[2],
  },
  titulo: {
    fontSize: texto.m,
    fontWeight: '700',
  },
  pulsado: {
    opacity: 0.7,
  },
});
