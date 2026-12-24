import { StyleSheet, View } from 'react-native';

import { CampoConPasos } from '@/componentes/CampoConPasos';
import type { Medida } from '@/datos/catalogo';
import type { Ejercicio } from '@/datos/ejercicios';
import { espacio } from '@/tema/medidas';

import type { CampoDeSerie } from './editor';

const ETIQUETAS: Record<CampoDeSerie, string> = { peso: 'Peso (kg)', repeticiones: 'Repeticiones', segundos: 'Segundos' };

/** Lo que se apunta de un ejercicio: los segundos en una plancha, o el peso y las repeticiones. */
export function camposDe(ejercicio: Ejercicio | undefined): CampoDeSerie[] {
  const mide = (medida: Medida) => ejercicio?.mide.includes(medida) ?? false;
  if (mide('tiempo')) return ['segundos'];
  return [...(mide('peso') ? (['peso'] as const) : []), ...(mide('repeticiones') ? (['repeticiones'] as const) : [])];
}

/**
 * Los campos de una serie: en fila, que se parte si no caben, o, en la serie que
 * toca en «Entrenar», uno debajo de otro y más grandes.
 */
export function CamposDeSerie({
  ejercicio,
  numeros,
  de,
  grandes = false,
  alCambiar,
  alDarUnPaso,
}: {
  ejercicio: Ejercicio | undefined;
  numeros: Record<CampoDeSerie, string>;
  /** De qué ejercicio son, para el lector de pantalla, si se ven los de varios a la vez. */
  de?: string;
  grandes?: boolean;
  alCambiar: (campo: CampoDeSerie, valor: string) => void;
  alDarUnPaso: (campo: CampoDeSerie, sentido: 1 | -1) => void;
}) {
  return (
    <View testID="campos" style={grandes ? estilos.enColumna : estilos.enFila}>
      {camposDe(ejercicio).map((campo) => {
        const etiqueta = campo === 'peso' && ejercicio?.porMancuerna ? 'Peso (kg por mancuerna)' : ETIQUETAS[campo];
        return (
          <CampoConPasos
            key={campo}
            etiqueta={etiqueta}
            etiquetaAccesible={de === undefined ? undefined : `${etiqueta} de ${de}`}
            valor={numeros[campo]}
            decimales={campo === 'peso'}
            enFila={!grandes}
            tamano={grandes ? 'grande' : 'normal'}
            alCambiar={(valor) => alCambiar(campo, valor)}
            alDarUnPaso={(sentido) => alDarUnPaso(campo, sentido)}
          />
        );
      })}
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
