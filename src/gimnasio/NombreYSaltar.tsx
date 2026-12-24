import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Boton } from '@/componentes/Boton';
import { usePaleta } from '@/tema/colores';
import { NUNITO, esLetraGrande, espacio } from '@/tema/medidas';

/** Lo más que crece el nombre con la letra del sistema: con más, la palabra más larga del catálogo se partiría. */
const ESCALA_DEL_NOMBRE = 1.5;

/**
 * El nombre de cada ejercicio de una superserie, en «Entrenar», con «Saltar» a
 * su lado si se puede. Con la letra grande no caben los dos en la línea, y
 * «Saltar» va debajo.
 */
export function NombreYSaltar({
  nombre,
  de,
  alSaltar,
}: {
  nombre: string;
  /** Cómo lo dice el lector de pantalla, con su ordinal si el ejercicio sale dos veces. */
  de: string;
  /** Sin él no hay «Saltar». */
  alSaltar?: () => void;
}) {
  const paleta = usePaleta();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[estilos.fila, esLetraGrande(fontScale) && estilos.enColumna]}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={ESCALA_DEL_NOMBRE}
        style={[estilos.nombre, { color: paleta.texto }]}
      >
        {nombre}
      </Text>
      {alSaltar !== undefined && (
        <Boton titulo="Saltar" etiqueta={`Saltar ${de} en esta vuelta`} variante="sutil" alPulsar={alSaltar} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio[2],
  },
  enColumna: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 0,
  },
  nombre: {
    flexGrow: 1,
    flexShrink: 1,
    marginLeft: espacio[1],
    fontFamily: NUNITO.extraNegrita,
    fontSize: 22,
  },
});
