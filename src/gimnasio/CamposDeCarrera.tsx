import { StyleSheet, View } from 'react-native';

import { CampoConPasos } from '@/componentes/CampoConPasos';
import { espacio } from '@/tema/medidas';

import type { BloqueDeCarrera, CampoDeCarrera } from './editor';

/**
 * La distancia y los minutos de una carrera: en fila, que se parte si no caben,
 * o, si es lo que toca en «Entrenar», uno debajo de otro y más grandes.
 */
export function CamposDeCarrera({
  bloque,
  de,
  grandes = false,
  alCambiar,
  alDarUnPaso,
}: {
  bloque: BloqueDeCarrera;
  /** De qué carrera son, para el lector de pantalla: «la carrera en cinta (la 2.ª)» si hay varias. */
  de: string;
  grandes?: boolean;
  alCambiar: (campo: CampoDeCarrera, valor: string) => void;
  alDarUnPaso: (campo: CampoDeCarrera, sentido: 1 | -1) => void;
}) {
  const tamano = grandes ? 'grande' : 'normal';
  return (
    <View testID="campos" style={grandes ? estilos.enColumna : estilos.enFila}>
      <CampoConPasos
        etiqueta="Distancia (km)"
        etiquetaAccesible={`Distancia de ${de}, en kilómetros`}
        valor={bloque.kilometros}
        decimales
        enFila={!grandes}
        tamano={tamano}
        alCambiar={(valor) => alCambiar('kilometros', valor)}
        alDarUnPaso={(sentido) => alDarUnPaso('kilometros', sentido)}
      />
      <CampoConPasos
        etiqueta="Tiempo (minutos)"
        etiquetaAccesible={`Tiempo de ${de}, en minutos`}
        valor={bloque.minutos}
        enFila={!grandes}
        tamano={tamano}
        alCambiar={(valor) => alCambiar('minutos', valor)}
        alDarUnPaso={(sentido) => alDarUnPaso('minutos', sentido)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  enFila: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacio[2],
  },
  enColumna: {
    gap: 18,
  },
});
