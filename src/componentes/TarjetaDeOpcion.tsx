import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icono, type NombreDeIcono } from '@/componentes/Icono';
import { usePaleta } from '@/tema/colores';
import { esLetraGrande, espacio, radio, texto } from '@/tema/medidas';

/**
 * Lo más que crecen los dos iconos con la letra del sistema: con más, en un
 * móvil estrecho no dejarían sitio al nombre, y «Entrenar» se partiría.
 */
const ESCALA_DE_LOS_ICONOS = 1.3;

/**
 * Una de las cosas que se pueden hacer desde una pantalla, en una tarjeta que se
 * toca entera, como «Entrenar» y «Lista» en la página de Gimnasio: su icono, su
 * nombre, para qué es y la flecha. Lleva el borde de los controles, porque entre
 * ellas ninguna es la principal.
 *
 * Con la letra grande, para qué es va debajo, a todo el ancho.
 */
export function TarjetaDeOpcion({
  icono,
  nombre,
  paraQue,
  alPulsar,
}: {
  icono: NombreDeIcono;
  nombre: string;
  paraQue: string;
  alPulsar: () => void;
}) {
  const paleta = usePaleta();
  const { fontScale } = useWindowDimensions();
  const grande = esLetraGrande(fontScale);
  const explicacion = <Text style={[estilos.paraQue, { color: paleta.textoTenue }]}>{paraQue}</Text>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nombre}. ${paraQue}`}
      onPress={alPulsar}
      style={({ pressed }) => [
        estilos.tarjeta,
        { backgroundColor: paleta.superficie, borderColor: paleta.bordeControl },
        pressed && estilos.pulsado,
      ]}
    >
      <View style={estilos.fila}>
        <Icono nombre={icono} color={paleta.texto} tamano={28} escalaMaxima={ESCALA_DE_LOS_ICONOS} />
        <View style={estilos.textos}>
          <Text style={[estilos.nombre, { color: paleta.texto }]}>{nombre}</Text>
          {!grande && explicacion}
        </View>
        <Icono nombre="siguiente" color={paleta.texto} tamano={22} escalaMaxima={ESCALA_DE_LOS_ICONOS} />
      </View>
      {grande && explicacion}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    gap: espacio[1],
    paddingVertical: 14,
    paddingLeft: espacio[4],
    paddingRight: 14,
    borderWidth: 2,
    borderRadius: radio.tarjeta,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  textos: {
    flex: 1,
    gap: 2,
  },
  nombre: {
    fontSize: 18,
    fontWeight: '700',
  },
  paraQue: {
    fontSize: texto.s,
    lineHeight: 19,
  },
  pulsado: {
    opacity: 0.7,
  },
});
