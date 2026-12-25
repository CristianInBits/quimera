import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Boton } from '@/componentes/Boton';
import { Tarjeta } from '@/componentes/Tarjeta';
import type { Ejercicio } from '@/datos/ejercicios';
import { cuandoAlEmpezar, textoDeCuando } from '@/datos/fechas';
import { usePaleta } from '@/tema/colores';
import { datos, esLetraGrande, espacio, texto, titulos } from '@/tema/medidas';

import type { EntrenoEnEdicion } from './editor';
import { ejerciciosQueLleva, quedaGuardarlo, textoDeEntrenar } from './textosDeEntrenar';

/**
 * El entreno a medias, en la página de Gimnasio: de qué día es, qué ejercicios
 * lleva y por dónde se sigue. Va en el sitio de «Entrenar» y «Lista», para que no
 * se empiece otro encima.
 */
export function EntrenoAMedias({
  entreno,
  ejercicios,
  hoy,
  seEntrena,
  alEntrenar,
  alVerLaLista,
}: {
  entreno: EntrenoEnEdicion;
  /** Los ejercicios que lleva, por su clave. */
  ejercicios: ReadonlyMap<string, Ejercicio>;
  hoy: string;
  /**
   * Si se puede entrenar: no, si se apunta con un día ya pasado y no se ha hecho nada, ni a las cuatro
   * horas de lo último que se hizo.
   */
  seEntrena: boolean;
  alEntrenar: () => void;
  alVerLaLista: () => void;
}) {
  const paleta = usePaleta();
  // Con la letra grande, los botones van sin icono: en un móvil estrecho, «entrenando» se partiría.
  const grande = esLetraGrande(useWindowDimensions().fontScale);
  // Si ya no se entrena, o si ya está hecho, lo que queda es guardarlo, que se hace en la lista.
  const loPrincipalEsLaLista = !seEntrena || quedaGuardarlo(entreno);
  return (
    <Tarjeta testID="a-medias" disciplina="gimnasio" style={estilos.tarjeta}>
      <View style={estilos.textos}>
        <Text accessibilityRole="header" style={[estilos.titulo, { color: paleta.texto }]}>
          Tienes uno a medias
        </Text>
        <Text
          accessibilityLabel={cuandoAlEmpezar(entreno.fecha, entreno.hora, hoy)}
          style={[datos, estilos.cuando, { color: paleta.texto }]}
        >
          {textoDeCuando(entreno.fecha, entreno.hora, hoy)}
        </Text>
        <Text style={[estilos.ejercicios, { color: paleta.texto }]}>{ejerciciosQueLleva(entreno, ejercicios)}</Text>
      </View>
      <View style={estilos.botones}>
        {seEntrena && (
          <Boton
            titulo={textoDeEntrenar(entreno)}
            icono={grande ? undefined : 'entrenar'}
            variante={loPrincipalEsLaLista ? 'mediano' : 'principal'}
            alPulsar={alEntrenar}
          />
        )}
        <Boton
          titulo="Ver la lista"
          icono={grande ? undefined : 'lista'}
          variante={loPrincipalEsLaLista ? 'principal' : 'mediano'}
          alPulsar={alVerLaLista}
        />
      </View>
      <Text style={[estilos.paraOtro, { color: paleta.textoTenue }]}>
        Para empezar otro, abre la lista y guárdalo si ya lo has hecho, o descártalo.
      </Text>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    gap: espacio[3],
  },
  textos: {
    gap: 2,
  },
  titulo: titulos.bloque,
  cuando: {
    fontSize: texto.m,
    fontWeight: '500',
  },
  ejercicios: {
    fontSize: 15,
  },
  botones: {
    gap: espacio[2],
  },
  paraOtro: {
    fontSize: texto.s,
  },
});
