import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/componentes/Boton';
import { Tarjeta } from '@/componentes/Tarjeta';
import { horaDeInstante } from '@/datos/fechas';
import { usePaleta } from '@/tema/colores';
import { espacio, texto, titulos, toqueMinimo } from '@/tema/medidas';

import { CamposDeCarrera } from './CamposDeCarrera';
import { Descansos } from './Descansos';
import {
  cambiarCarrera,
  pasoDeCarrera,
  quitarBloque,
  quitarMarcaDeCarrera,
  type BloqueDeCarrera,
  type EntrenoEnEdicion,
  type NombreDeBloque,
} from './editor';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/**
 * Una carrera dentro del entreno, como el calentamiento en cinta: la distancia
 * y los minutos, a la vista, sin series que abrir. Mientras se entrena lleva
 * «Hacer ahora» y, ya hecha, el botón que le quita la marca, como una serie.
 */
export function CarreraEnCinta({
  bloque,
  nombre,
  ultimo,
  entrenando,
  entrenado,
  cambiar,
  conDeshacer,
  alHacerAhora,
}: {
  bloque: BloqueDeCarrera;
  /** Cómo se nombra para el lector de pantalla y en los avisos: «la carrera en cinta (la 2.ª)» si hay varias. */
  nombre: NombreDeBloque;
  /** El último bloque no tiene descanso hasta el siguiente. */
  ultimo: boolean;
  /** Si el entreno está en marcha. */
  entrenando: boolean;
  /** Si se ha tocado «Entrenar» alguna vez: entonces, lo saltado lo dice. */
  entrenado: boolean;
  cambiar: (cambio: Cambio) => void;
  /** Hace un cambio que se puede deshacer desde el aviso, como quitarla. */
  conDeshacer: (aviso: string, cambio: Cambio) => void;
  alHacerAhora: (id: string) => void;
}) {
  const paleta = usePaleta();
  return (
    <Tarjeta testID="bloque" relleno={espacio[2]} style={estilos.bloque}>
      <View style={estilos.cabecera}>
        <View style={estilos.nombre}>
          <Text accessibilityRole="header" style={[estilos.titulo, { color: paleta.texto }]}>
            Carrera en cinta
          </Text>
          {bloque.saltada && entrenado && <Text style={[estilos.nota, { color: paleta.textoTenue }]}>Saltada</Text>}
        </View>
        <Boton
          titulo="Quitar"
          etiqueta={`Quitar ${nombre.enFrase}`}
          variante="sutil"
          alPulsar={() => conDeshacer(`${nombre.alEmpezar} quitada`, (e) => quitarBloque(e, bloque.id))}
        />
      </View>
      <View testID="de-la-carrera" style={estilos.campos}>
        <CamposDeCarrera
          bloque={bloque}
          de={nombre.enFrase}
          alCambiar={(campo, valor) => cambiar((e) => cambiarCarrera(e, bloque.id, { [campo]: valor }))}
          alDarUnPaso={(campo, sentido) => cambiar((e) => pasoDeCarrera(e, bloque.id, campo, sentido))}
        />
        {bloque.hecha !== null ? (
          <Boton
            titulo={`Quitar la marca de las ${horaDeInstante(bloque.hecha)}`}
            etiqueta={`Quitar la marca de las ${horaDeInstante(bloque.hecha)} de ${nombre.enFrase}`}
            icono="hecha"
            variante="secundario"
            alPulsar={() => conDeshacer('Marca quitada', (e) => quitarMarcaDeCarrera(e, bloque.id))}
          />
        ) : (
          entrenando && (
            <Boton
              titulo="Hacer ahora"
              etiqueta={`Hacer ahora ${nombre.enFrase}`}
              icono="siguiente"
              iconoDetras
              variante="secundario"
              alPulsar={() => alHacerAhora(bloque.id)}
            />
          )
        )}
      </View>
      <Descansos
        bloqueId={bloque.id}
        nombre={nombre.enFrase}
        entreSeries={null}
        despues={ultimo ? null : bloque.descansoDespues}
        cambiar={cambiar}
      />
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  bloque: {
    gap: espacio[1],
  },
  cabecera: {
    minHeight: toqueMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio[2],
  },
  nombre: {
    flex: 1,
    marginLeft: espacio[3],
  },
  titulo: titulos.bloque,
  nota: {
    fontSize: texto.s,
  },
  campos: {
    gap: espacio[2],
    paddingHorizontal: espacio[2],
  },
});
