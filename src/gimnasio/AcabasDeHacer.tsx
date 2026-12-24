import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Boton } from '@/componentes/Boton';
import { SinDobleToque } from '@/componentes/SinDobleToque';
import { Tarjeta } from '@/componentes/Tarjeta';
import type { Ejercicio } from '@/datos/ejercicios';
import { usePaleta } from '@/tema/colores';
import { datos, esLetraGrande, espacio, radio, texto } from '@/tema/medidas';

import { resumenDeSerie } from './BloqueDeEjercicio';
import { CamposDeCarrera } from './CamposDeCarrera';
import { CamposDeSerie, camposDe } from './CamposDeSerie';
import { NombreYSaltar } from './NombreYSaltar';
import { cualEs, type Paso } from './directo';
import {
  cambiarCarrera,
  cambiarSerie,
  pasoDeCarrera,
  pasoDeSerie,
  type BloqueEnEdicion,
  type EntrenoEnEdicion,
  type NombreDeBloque,
  type SerieEnEdicion,
} from './editor';
import { resumenDeCarrera } from './textosDeEntrenar';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/**
 * Desde qué letra va «Corregir» debajo, en tantos por ciento: a su lado, en un
 * móvil de 360, el nombre más largo del catálogo se partiría.
 */
const LETRA_PARA_APILAR = 110;

/** Una serie marcada de la vuelta que se acaba de hacer, con el sitio de su ejercicio en ella. */
type Hecha = { serie: SerieEnEdicion; c: number };

/** Si a lo que se acaba de hacer le falta lo que hace falta para guardarlo. */
function leFaltaAlgo(bloque: BloqueEnEdicion, hechas: Hecha[], ejercicios: (Ejercicio | undefined)[]): boolean {
  if (bloque.tipo === 'carrera') return bloque.kilometros.trim() === '';
  return hechas.some(({ serie, c }) => {
    const campo = camposDe(ejercicios[c]).includes('segundos') ? 'segundos' : 'repeticiones';
    return serie[campo].trim() === '';
  });
}

/**
 * Lo último que se marcó en «Entrenar», con «Corregir», que abre sus campos ahí
 * mismo. Si le faltan las repeticiones, los segundos o la distancia, salen ya
 * abiertos, porque sin eso no se puede guardar.
 */
export function AcabasDeHacer({
  bloque,
  paso,
  nombre,
  ejercicios,
  cambiar,
  alSaltar,
}: {
  bloque: BloqueEnEdicion;
  paso: Paso;
  nombre: NombreDeBloque;
  /** Los ejercicios del bloque, en su orden; ninguno en una carrera. */
  ejercicios: (Ejercicio | undefined)[];
  cambiar: (cambio: Cambio) => void;
  /** «Saltar», en una vuelta con varios ejercicios hechos: ese no se hizo. */
  alSaltar: (serieId: string) => void;
}) {
  const paleta = usePaleta();
  const { fontScale } = useWindowDimensions();
  const hechas =
    bloque.tipo === 'carrera'
      ? []
      : bloque.vueltas[paso.v].series.map((serie, c) => ({ serie, c })).filter(({ serie }) => serie.hecha !== null);
  const [abierto, setAbierto] = useState(() => leFaltaAlgo(bloque, hechas, ejercicios));
  const superserie = ejercicios.length > 1;
  // Al tocar «Corregir», los campos salen donde estaba, y al saltar uno, el de debajo sube a su
  // sitio: un doble toque no abre el teclado, ni cambia el peso, ni salta los dos.
  const queSeVe = [abierto, ...hechas.map(({ serie }) => serie.id)].join(' ');

  const que = bloque.tipo === 'carrera' ? nombre.alEmpezar : cualEs(bloque, paso.v);
  const lineas =
    bloque.tipo === 'carrera'
      ? [resumenDeCarrera(bloque)]
      : hechas.map(({ serie, c }) => `${superserie ? `${nombre.ejercicios[c]}: ` : ''}${resumenDeSerie(serie)}`);

  return (
    <SinDobleToque queSeVe={queSeVe}>
      <Tarjeta testID="acabas-de-hacer" relleno={espacio[3]} style={estilos.tarjeta}>
        <View style={[estilos.encabezado, esLetraGrande(fontScale, LETRA_PARA_APILAR) && estilos.enColumna]}>
          <View style={estilos.que}>
            <Text style={[estilos.etiqueta, { color: paleta.textoTenue }]}>Acabas de hacer</Text>
            <Text style={[datos, estilos.valor, { color: paleta.texto }]}>
              {bloque.tipo === 'carrera' || superserie ? que : `${nombre.alEmpezar}, ${que.toLowerCase()}`}
            </Text>
            {!abierto &&
              lineas.map((linea) => (
                <Text key={linea} style={[datos, estilos.numeros, { color: paleta.texto }]}>
                  {linea}
                </Text>
              ))}
          </View>
          <Boton
            titulo={abierto ? 'Listo' : 'Corregir'}
            etiqueta={abierto ? 'Listo, cerrar los campos' : 'Corregir lo que acabas de hacer'}
            icono={abierto ? undefined : 'corregir'}
            variante="enlace"
            alPulsar={() => setAbierto(!abierto)}
          />
        </View>
        {abierto && bloque.tipo === 'carrera' && (
          <CamposDeCarrera
            bloque={bloque}
            de={nombre.enFrase}
            alCambiar={(campo, valor) => cambiar((e) => cambiarCarrera(e, bloque.id, { [campo]: valor }))}
            alDarUnPaso={(campo, sentido) => cambiar((e) => pasoDeCarrera(e, bloque.id, campo, sentido))}
          />
        )}
        {abierto &&
          hechas.map(({ serie, c }) => (
            <View key={serie.id} style={estilos.deUnEjercicio}>
              {superserie && (
                <NombreYSaltar
                  nombre={ejercicios[c]?.nombre ?? nombre.ejercicios[c]}
                  de={nombre.ejercicios[c]}
                  alSaltar={hechas.length > 1 ? () => alSaltar(serie.id) : undefined}
                />
              )}
              <CamposDeSerie
                ejercicio={ejercicios[c]}
                numeros={serie}
                de={superserie ? nombre.ejercicios[c] : undefined}
                alCambiar={(campo, valor) => cambiar((e) => cambiarSerie(e, bloque.id, serie.id, { [campo]: valor }))}
                alDarUnPaso={(campo, sentido) => cambiar((e) => pasoDeSerie(e, bloque.id, serie.id, campo, sentido))}
              />
            </View>
          ))}
      </Tarjeta>
    </SinDobleToque>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radio.grande,
    gap: espacio[2],
  },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio[2],
  },
  // Con la letra grande, «Corregir» no cabe al lado y va debajo.
  enColumna: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  que: {
    flexGrow: 1,
    flexShrink: 1,
    marginLeft: espacio[1],
    gap: 2,
  },
  etiqueta: {
    fontSize: texto.s,
  },
  valor: {
    fontSize: 18,
    fontWeight: '700',
  },
  numeros: {
    fontSize: 18,
  },
  deUnEjercicio: {
    gap: espacio[1],
  },
});
