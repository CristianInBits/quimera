import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Boton } from '@/componentes/Boton';
import { Icono } from '@/componentes/Icono';
import { Tarjeta } from '@/componentes/Tarjeta';
import type { Ejercicio } from '@/datos/ejercicios';
import { horaDeInstante } from '@/datos/fechas';
import { usePaleta } from '@/tema/colores';
import { datos, esLetraGrande, espacio, radio, texto, titulos, toqueMinimo } from '@/tema/medidas';

import { CamposDeSerie } from './CamposDeSerie';
import { DescansoDeVerdad } from './DescansoDeVerdad';
import { Descansos } from './Descansos';
import {
  anadirVuelta,
  cambiarSerie,
  descansoPrevisto,
  enlazar,
  igualQueLaAnterior,
  notasDelBloque,
  pasoDeSerie,
  quitarBloque,
  quitarMarca,
  quitarVuelta,
  separar,
  serieVaciaDeDatos,
  textoDeRepeticiones,
  textoDeSegundos,
  type BloqueDeEjercicios,
  type EntrenoEnEdicion,
  type NombreDeBloque,
  type SerieEnEdicion,
} from './editor';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/** Lo que dice una serie en su fila: «62,5 kg × 8», «8 reps», «1:30» o «Sin apuntar». */
export function resumenDeSerie(serie: SerieEnEdicion): string {
  if (serieVaciaDeDatos(serie)) return 'Sin apuntar';
  if (serie.segundos.trim() !== '') {
    const s = Number(serie.segundos);
    return Number.isInteger(s) ? textoDeSegundos(s) : serie.segundos;
  }
  const peso = serie.peso.trim() === '' ? null : `${serie.peso} kg`;
  const reps = serie.repeticiones.trim() === '' ? null : serie.repeticiones;
  if (peso && reps) return `${peso} × ${reps}`;
  return peso ?? textoDeRepeticiones(serie.repeticiones);
}

/** El espacio duro: no deja partir la línea donde está. */
const DURO = '\u00a0';

/**
 * El resumen de una serie para un texto que se puede partir en líneas, como
 * «Igual que la anterior (62,5 kg × 8)», con espacios duros donde no conviene
 * partirlo. Con la letra hasta el 200 % cabe entero en una línea, así que no
 * se parte por dentro. Con los tamaños de accesibilidad del iPhone, del 264 %
 * al 314 %, ya no cabe: solo van juntas cada cifra y su unidad, y «×» con las
 * repeticiones, y la línea se parte antes de «×». Con el más grande, 357 %, ni
 * «102,5 kg» cabe al lado del icono, y se deja partir por cualquier espacio,
 * antes que por dentro de una cifra o de una palabra.
 */
export function resumenSinPartir(serie: SerieEnEdicion, fontScale: number): string {
  const resumen = resumenDeSerie(serie);
  if (fontScale <= 2) return resumen.replace(/ /g, DURO);
  if (fontScale <= 3.3) return resumen.replace(/ (?=kg|rep)/g, DURO).replace('× ', `×${DURO}`);
  return resumen;
}

/** El hueco del final de cada fila de serie, donde va su marca: hecha, o abierta. */
const MARCA = 26;

/**
 * Un ejercicio del entreno con sus series, una por línea, o una superserie,
 * con una línea por ejercicio en cada vuelta. La serie elegida se abre debajo
 * con botones grandes: se apunta de pie, con una mano. Lo más usado va arriba
 * del panel: repetir la serie anterior. Marcar una serie como hecha es cosa de
 * «Entrenar»: aquí se elige cuál se hace ahora y se quita la marca.
 */
export function BloqueDeEjercicio({
  bloque,
  nombre,
  ejercicios,
  siguiente,
  ultimo,
  corrigiendo,
  entrenando,
  entrenado,
  elegida,
  alElegir,
  cambiar,
  conDeshacer,
  alHacerAhora,
  asegurarVisible,
  nuevoId,
}: {
  bloque: BloqueDeEjercicios;
  /** Cómo se nombra el bloque para el lector de pantalla y en los avisos, con su ordinal si hace falta. */
  nombre: NombreDeBloque;
  /** Los ejercicios del bloque, en su orden; undefined si alguno no se encuentra. */
  ejercicios: (Ejercicio | undefined)[];
  /** El nombre del bloque de ejercicios de después, con el que se puede enlazar en superserie, o null. */
  siguiente: string | null;
  /** El último bloque no tiene descanso hasta el siguiente. */
  ultimo: boolean;
  /** Si se corrige un entreno guardado: sus series se hicieron, aunque no lleven marca. */
  corrigiendo: boolean;
  /** Si el entreno está en marcha. */
  entrenando: boolean;
  /** Si se ha tocado «Entrenar» alguna vez: entonces, lo saltado lo dice. */
  entrenado: boolean;
  elegida: string | null;
  alElegir: (serieId: string | null) => void;
  cambiar: (cambio: Cambio) => void;
  /** Hace un cambio que se puede deshacer desde el aviso, como quitar o enlazar. */
  conDeshacer: (aviso: string, cambio: Cambio) => void;
  alHacerAhora: (id: string) => void;
  /** Desplaza la pantalla hasta que se vea lo que ocupa esta franja de la ventana. */
  asegurarVisible: (desdeArriba: number, alto: number) => void;
  nuevoId: () => string;
}) {
  const paleta = usePaleta();
  // El número y la marca de cada fila crecen con la letra del sistema, como el texto de al lado.
  const { fontScale } = useWindowDimensions();
  // Con la letra grande, lo que va en fila se parte en líneas, como en la maqueta.
  const grande = esLetraGrande(fontScale);
  const panel = useRef<ComponentRef<typeof View>>(null);
  // Lo que se ve: los nombres sin ordinal. El lector de pantalla y los avisos usan los de «nombre».
  const nombres = bloque.ejercicioIds.map((id, c) => ejercicios[c]?.nombre ?? id);
  const superserie = nombres.length > 1;
  const notas = notasDelBloque(ejercicios, nombres);

  const titulo = (
    <>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: paleta.texto }]}>
        {nombres.join(' + ')}
      </Text>
      {notas.map((nota) => (
        <Text key={nota.c} style={[estilos.nota, { color: paleta.textoTenue }]}>
          {nota.texto}
        </Text>
      ))}
    </>
  );
  const quitar = (
    <Boton
      titulo="Quitar"
      etiqueta={`Quitar ${nombre.enFrase}`}
      variante="sutil"
      alPulsar={() =>
        conDeshacer(`Has quitado ${nombre.enFrase}`, (e) => quitarBloque(e, bloque.id))
      }
    />
  );
  const marca = { width: MARCA * fontScale, height: MARCA * fontScale, borderRadius: (MARCA * fontScale) / 2 };
  /** Si pone «Saltada» en vez de lo apuntado, que no se va a guardar. */
  const saltada = (serie: SerieEnEdicion) => serie.saltada && entrenado;
  /** Lo apuntado en una serie, en cifras tabulares, o «Sin apuntar» o «Saltada» en el color tenue. */
  const textoDelResumen = (serie: SerieEnEdicion) => {
    const vacia = serieVaciaDeDatos(serie) || saltada(serie);
    return (
      <Text
        style={[
          datos,
          superserie ? estilos.resumenDeSuperserie : estilos.resumen,
          vacia && estilos.sinApuntar,
          { color: vacia ? paleta.textoTenue : paleta.texto },
        ]}
      >
        {saltada(serie) ? 'Saltada' : resumenDeSerie(serie)}
      </Text>
    );
  };

  return (
    <Tarjeta testID="bloque" relleno={espacio[2]} style={estilos.bloque}>
      {superserie ? (
        // En una superserie, el nombre es largo: la insignia y los botones van encima, y el nombre debajo, entero.
        <View testID="encabezado">
          <View testID="cabecera" style={[estilos.cabecera, estilos.cabeceraDeSuperserie]}>
            <Text style={[estilos.insignia, { backgroundColor: paleta.insignia, color: paleta.texto }]}>
              SUPERSERIE
            </Text>
            <View testID="botones-de-la-cabecera" style={estilos.botonesDeLaCabecera}>
              <Boton
                titulo="Separar"
                etiqueta={`Separar ${nombre.enFrase}`}
                variante="sutil"
                alPulsar={() => conDeshacer('Superserie separada', (e) => separar(e, bloque.id, nuevoId))}
              />
              {quitar}
            </View>
          </View>
          <View style={estilos.nombre}>{titulo}</View>
        </View>
      ) : (
        <View testID="cabecera" style={estilos.cabecera}>
          <View style={[estilos.nombre, estilos.nombreAlLado]}>{titulo}</View>
          {quitar}
        </View>
      )}

      <View testID="vueltas" style={superserie && estilos.vueltas}>
        {bloque.vueltas.map((vuelta, v) => (
          <View key={vuelta.series[0].id}>
            {vuelta.series.map((serie, c) => {
              const abierta = serie.id === elegida;
              const anterior = bloque.vueltas[v - 1]?.series[c];
              const ejercicio = ejercicios[c];
              const resumen = saltada(serie) ? 'saltada' : resumenDeSerie(serie);
              return (
                // La serie abierta y su panel van juntos, en el fondo suave de lo elegido y con el borde del color de las acciones.
                <View
                  key={serie.id}
                  testID={abierta ? 'serie-abierta' : undefined}
                  style={abierta && [estilos.abierta, { backgroundColor: paleta.tintePrimario, borderColor: paleta.primario }]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${superserie ? `Vuelta ${v + 1}, ${nombre.ejercicios[c]}` : `Serie ${v + 1}`}: ${resumen}${serie.hecha !== null ? ', hecha' : ''}`}
                    accessibilityState={{ expanded: abierta }}
                    onPress={() => alElegir(abierta ? null : serie.id)}
                    style={({ pressed }) => [estilos.fila, pressed && estilos.pulsado]}
                  >
                    <Text
                      style={[
                        datos,
                        estilos.numero,
                        { width: espacio[6] * fontScale, color: abierta ? paleta.texto : paleta.textoTenue },
                        abierta && estilos.numeroAbierto,
                      ]}
                    >
                      {c === 0 ? v + 1 : ''}
                    </Text>
                    {superserie && grande ? (
                      // Con la letra grande, el nombre entero y el resumen debajo.
                      <View testID="ejercicio-y-resumen" style={estilos.enColumna}>
                        <Text style={[estilos.deQue, { color: paleta.textoTenue }]}>{nombres[c]}</Text>
                        {textoDelResumen(serie)}
                      </View>
                    ) : (
                      <>
                        {superserie && (
                          <Text
                            numberOfLines={1}
                            style={[estilos.deQue, estilos.deQueEnFila, { color: paleta.textoTenue }]}
                          >
                            {nombres[c]}
                          </Text>
                        )}
                        {textoDelResumen(serie)}
                      </>
                    )}
                    {/* Al final, la flecha para plegar la serie abierta, el círculo de hecha o un
                        hueco del mismo ancho, para que los resúmenes queden en columna. */}
                    {abierta ? (
                      <View testID="marca-abierta" style={[estilos.marca, marca]}>
                        <Icono nombre="plegar" color={paleta.texto} tamano={22} />
                      </View>
                    ) : serie.hecha !== null ? (
                      <View testID="marca-de-hecha" style={[estilos.marca, marca, { backgroundColor: paleta.primario }]}>
                        <Icono nombre="hecha" color={paleta.sobrePrimario} tamano={16} />
                      </View>
                    ) : (
                      <View testID="marca-vacia" style={marca} />
                    )}
                  </Pressable>

                  {abierta && (
                    <View
                      ref={panel}
                      onLayout={() =>
                        panel.current?.measureInWindow((_x, y, _ancho, alto) => asegurarVisible(y, alto))
                      }
                      testID="panel"
                      style={estilos.panel}
                    >
                      {anterior !== undefined && !serieVaciaDeDatos(anterior) && (
                        <Boton
                          // El resumen no se parte por dentro, como en «70 kg ×» y «8)»: si no cabe,
                          // la línea se parte antes del paréntesis. El lector de pantalla lee la
                          // etiqueta, con espacios normales.
                          titulo={`Igual que la anterior (${resumenSinPartir(anterior, fontScale)})`}
                          etiqueta={`Igual que la anterior (${resumenDeSerie(anterior)})`}
                          icono="repetir"
                          variante="contorno"
                          alPulsar={() => cambiar((e) => igualQueLaAnterior(e, bloque.id, serie.id))}
                        />
                      )}
                      <CamposDeSerie
                        ejercicio={ejercicio}
                        numeros={serie}
                        alCambiar={(campo, valor) =>
                          cambiar((e) => cambiarSerie(e, bloque.id, serie.id, { [campo]: valor }))
                        }
                        alDarUnPaso={(campo, sentido) =>
                          cambiar((e) => pasoDeSerie(e, bloque.id, serie.id, campo, sentido))
                        }
                      />
                      {/* En una superserie se descansa detrás de la vuelta, después de su último ejercicio. */}
                      {c === vuelta.series.length - 1 && (
                        <DescansoDeVerdad
                          // Al quitar la marca se empieza de nuevo: si el descanso se ha ido con ella, el campo también.
                          key={serie.hecha === null ? 'sin-marca' : 'hecha'}
                          bloqueId={bloque.id}
                          serieId={serie.id}
                          despuesDe={`la ${superserie ? 'vuelta' : 'serie'} ${v + 1}`}
                          valor={vuelta.descansoDeVerdad}
                          previsto={descansoPrevisto(bloque, v, ultimo)}
                          siempre={corrigiendo || serie.hecha !== null}
                          cambiar={cambiar}
                        />
                      )}
                      {/* Hacer ahora y Quitar esta serie van en fila, como en la maqueta, si caben enteros.
                          Con la letra grande, o ya hecha, que dice la hora, el primero ocupa su línea. */}
                      <View testID="acciones" style={estilos.acciones}>
                        {serie.hecha !== null ? (
                          <View testID="de-la-marca" style={[estilos.deLaMarca, estilos.lineaEntera]}>
                            <Boton
                              titulo={`Quitar la marca de las ${horaDeInstante(serie.hecha)}`}
                              icono="hecha"
                              variante="secundario"
                              // Puede llevarse también lo que se descansó detrás: se puede deshacer, y el aviso lo dice.
                              alPulsar={() => conDeshacer('Marca quitada', (e) => quitarMarca(e, bloque.id, serie.id))}
                            />
                          </View>
                        ) : (
                          entrenando && (
                            <View testID="de-la-marca" style={[estilos.deLaMarca, grande && estilos.lineaEntera]}>
                              <Boton
                                titulo="Hacer ahora"
                                icono="siguiente"
                                iconoDetras
                                variante="secundario"
                                alPulsar={() => alHacerAhora(serie.id)}
                              />
                            </View>
                          )
                        )}
                        <Boton
                          titulo={superserie ? `Quitar la vuelta ${v + 1}` : 'Quitar esta serie'}
                          variante="sutil"
                          alPulsar={() => {
                            conDeshacer(
                              `${superserie ? 'Vuelta' : 'Serie'} ${v + 1} de ${nombre.enFrase} quitada`,
                              (e) => quitarVuelta(e, bloque.id, serie.id),
                            );
                            alElegir(null);
                          }}
                        />
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View testID="anadir-serie" style={estilos.alPrincipio}>
        <Boton
          titulo={superserie ? 'Vuelta' : 'Serie'}
          etiqueta={superserie ? `Añadir una vuelta a ${nombre.enFrase}` : `Añadir una serie de ${nombre.enFrase}`}
          icono="mas"
          variante="enlace"
          alPulsar={() => {
            const ids = bloque.ejercicioIds.map(() => nuevoId());
            cambiar((e) => anadirVuelta(e, bloque.id, ids));
            alElegir(ids[0]);
          }}
        />
      </View>

      <Descansos
        bloqueId={bloque.id}
        nombre={nombre.enFrase}
        entreSeries={{ titulo: superserie ? 'Entre vueltas' : 'Entre series', valor: bloque.descansoEntreSeries }}
        despues={ultimo ? null : bloque.descansoDespues}
        cambiar={cambiar}
      />

      {/* Enlazar es cosa de dos bloques: va donde se tocan, al final del primero, y nombra al
          segundo. Va apartado de los descansos, para no tocarlo sin querer, y se puede deshacer. */}
      {siguiente !== null && (
        <View testID="enlazar" style={estilos.enlazar}>
          <Boton
            titulo={`Enlazar en superserie con ${siguiente}`}
            icono="enlazar"
            variante="enlaceLargo"
            alPulsar={() => conDeshacer(`En superserie con ${siguiente}`, (e) => enlazar(e, bloque.id, nuevoId))}
          />
        </View>
      )}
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
  cabeceraDeSuperserie: {
    justifyContent: 'space-between',
    // Con la letra grande, los botones bajan a otra línea antes que salirse.
    flexWrap: 'wrap',
  },
  botonesDeLaCabecera: {
    flexDirection: 'row',
    // Con la letra enorme, Separar y Quitar se apilan, a la derecha, antes que salirse de la pantalla.
    flexWrap: 'wrap',
    flexShrink: 1,
    justifyContent: 'flex-end',
    gap: espacio[1],
  },
  insignia: {
    marginLeft: espacio[3],
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
    overflow: 'hidden',
    fontSize: texto.xs,
    fontWeight: '700',
    letterSpacing: 1,
  },
  nombre: {
    marginHorizontal: espacio[3],
  },
  nombreAlLado: {
    flex: 1,
    marginRight: 0,
  },
  titulo: titulos.bloque,
  nota: {
    fontSize: texto.s,
  },
  vueltas: {
    marginTop: 2,
    gap: 6,
  },
  abierta: {
    borderWidth: 2,
    borderRadius: radio.boton,
    overflow: 'hidden',
  },
  fila: {
    minHeight: toqueMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: espacio[3],
  },
  numero: {
    fontSize: texto.m,
    fontWeight: '600',
    textAlign: 'center',
  },
  numeroAbierto: {
    fontWeight: '700',
  },
  deQue: {
    fontSize: texto.s,
  },
  deQueEnFila: {
    flex: 1,
  },
  enColumna: {
    flex: 1,
  },
  resumen: {
    flex: 1,
    fontSize: 18,
    fontWeight: '500',
  },
  resumenDeSuperserie: {
    // Con la letra normal, un resumen muy largo se parte antes que salirse de la fila.
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '500',
  },
  sinApuntar: {
    fontSize: texto.m,
  },
  marca: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    paddingTop: 2,
    paddingHorizontal: espacio[2],
    paddingBottom: 10,
    gap: espacio[2],
  },
  acciones: {
    marginTop: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacio[2],
  },
  // Sin flexShrink: si en una fila solo un hijo crece y encoge, Yoga le da una base de 0 sin mirar
  // su ancho, y la fila no se parte aunque no quepa.
  deLaMarca: {
    flexGrow: 1,
  },
  // Con width y no con flexBasis: si una base en tanto por ciento llega con el panel ya abierto,
  // como al deshacer, Yoga no la calcula y se queda con la de antes.
  lineaEntera: {
    width: '100%',
  },
  alPrincipio: {
    alignItems: 'flex-start',
  },
  enlazar: {
    marginTop: 6,
  },
  pulsado: {
    opacity: 0.7,
  },
});
