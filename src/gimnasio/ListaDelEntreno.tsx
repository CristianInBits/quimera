import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Dimensions, Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoDeshacer, type Aviso } from '@/componentes/AvisoDeshacer';
import { Boton } from '@/componentes/Boton';
import { CampoDeFecha } from '@/componentes/CampoDeFecha';
import { EvitarTeclado } from '@/componentes/EvitarTeclado';
import { SinDobleToque } from '@/componentes/SinDobleToque';
import { TarjetaDeEsfuerzo } from '@/componentes/TarjetaDeEsfuerzo';
import { useAhora } from '@/componentes/useAhora';
import { useTeclado } from '@/componentes/useTeclado';
import type { Ejercicio } from '@/datos/ejercicios';
import { coloresDelCursor, sombraDelPie, usePaleta } from '@/tema/colores';
import { datos, espacio, radio, texto, titulos } from '@/tema/medidas';

import { BloqueDeEjercicio } from './BloqueDeEjercicio';
import { CarreraEnCinta } from './CarreraEnCinta';
import { acabar, sePuedeEntrenar, ultimaEntrenando } from './directo';
import { cambiarEntreno, elegirDia, elegirHora, type EntrenoEnEdicion, type NombreDeBloque } from './editor';
import { SIN_BORRADOR, duracionMedida, explicacionDeLaDuracion, yaNoSeEntrena } from './textosDeEntrenar';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/** La letra de la duración, como la de los campos con pasos. */
const LETRA_DE_LA_DURACION = 22;

/**
 * El ancho de la caja de la duración: 96, como en la maqueta, o lo que pidan
 * tres cifras con la letra del sistema muy grande, con su borde y su relleno.
 * Una cifra en negrita mide algo menos de 0,58 de su letra.
 */
function anchoDeLaDuracion(fontScale: number): number {
  return Math.max(96, 3 * 0.58 * LETRA_DE_LA_DURACION * fontScale + 2 * (2 + espacio[1]));
}

/** Por dónde se abre la lista: por el principio, por un ejercicio o por la duración, al acabar. */
export type PorDonde = 'el principio' | 'la duración' | { bloque: string };

/**
 * La lista del entreno: el día, los ejercicios con sus series, la duración, el
 * esfuerzo y las notas. Sirve para prepararlo, para apuntar uno ya hecho, para
 * cambiar algo mientras se entrena y para corregir uno guardado. Abajo, pegado,
 * va el botón que abre «Entrenar».
 *
 * No hace caso a los toques durante el medio segundo de después de salir, de
 * añadir, quitar o enlazar un ejercicio o de cerrarse el selector: un doble toque
 * en «Quitar» quitaría dos, y uno en «Acabar el entreno» elegiría un esfuerzo.
 */
export function ListaDelEntreno({
  entreno,
  nombres,
  porId,
  hoy,
  corrigiendo,
  porDonde,
  elegida,
  alElegir,
  aviso,
  selectorAbierto,
  errores,
  apartado,
  sinBorrador,
  guardando,
  cambiar,
  conDeshacer,
  alEntrenar,
  alHacerAhora,
  alAnadirEjercicio,
  alAnadirCarrera,
  alGuardar,
  alGuardarComoNuevo,
  alDescartar,
  nuevoId,
}: {
  entreno: EntrenoEnEdicion;
  /** Cómo se nombra cada bloque, con su ordinal si hace falta. */
  nombres: NombreDeBloque[];
  porId: ReadonlyMap<string, Ejercicio>;
  hoy: string;
  /** Si se corrige un entreno guardado. */
  corrigiendo: boolean;
  /** Por dónde se abre. Después, la mueve la persona. */
  porDonde: PorDonde;
  /** La serie abierta, o null. */
  elegida: string | null;
  alElegir: (serieId: string | null) => void;
  aviso: Aviso | null;
  /** Si el selector de ejercicios está abierto, por encima de todo. */
  selectorAbierto: boolean;
  errores: string[];
  /** Si había un borrador que esta versión no sabe leer, y se ha guardado aparte. */
  apartado: boolean;
  /** Si no se ha podido guardar el borrador. */
  sinBorrador: boolean;
  guardando: boolean;
  cambiar: (cambio: Cambio) => void;
  /** Hace un cambio que se puede deshacer desde el aviso. */
  conDeshacer: (aviso: string, cambio: Cambio) => void;
  alEntrenar: () => void;
  /** «Hacer ahora» en una serie o en una carrera. */
  alHacerAhora: (id: string) => void;
  alAnadirEjercicio: () => void;
  alAnadirCarrera: () => void;
  alGuardar: () => void;
  /** Al corregir uno que cambió mientras tanto: guardarlo como un entreno nuevo. Null si no hace falta. */
  alGuardarComoNuevo: (() => void) | null;
  alDescartar: () => void;
  nuevoId: () => string;
}) {
  const paleta = usePaleta();
  const cursor = coloresDelCursor(paleta, Platform.OS === 'android' ? 'android' : 'ios');
  // Lo que tapan las barras del sistema: la pantalla llega hasta abajo, por
  // detrás de la barra de navegación de Android y de la raya del iPhone.
  const margenes = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const teclado = useTeclado();
  const ahora = useAhora(60_000);
  // Lo que pone otra cosa debajo del dedo: los ejercicios, que suben o bajan al quitar o enlazar uno,
  // y el selector, que al quitarse lo destapa todo.
  const debajoDelDedo = `${entreno.bloques.length} ${selectorAbierto}`;
  // Lo que deja libre abajo el aviso de deshacer, además de los 32: su alto y 16 de aire. Al irse
  // el aviso no se quita enseguida, sino al subir la lista, cuando ya no se ve: si encogiera con la
  // lista al final, en Android la lista saltaría bajo el dedo, y un toque en Guardar caería en las
  // notas.
  const [libreDelAviso, setLibreDelAviso] = useState(0);
  const [altoDelPie, setAltoDelPie] = useState(0);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const desplazado = useRef(0);
  const destino = useRef<ComponentRef<typeof View>>(null);
  const yaAbierta = useRef(false);

  const conEntrenar = sePuedeEntrenar(entreno, ahora);
  /** Si ya se ha hecho algo: una carrera apuntada en la lista, sola, no cuenta. */
  const empezado = ultimaEntrenando(entreno) !== null;
  /**
   * Lo que va pegado abajo: el botón o, si ya no se puede entrenar porque se acabó hace horas, por
   * qué no está. Uno de un día ya pasado, o que se corrige, no lleva nada.
   */
  const pie = conEntrenar ? 'el botón' : empezado ? 'por qué no' : null;
  const tapaAbajo = Math.max(margenes.bottom, pie === null ? 0 : altoDelPie);

  /**
   * Desplaza lo justo para que se vea entera una franja de la ventana, como el
   * panel de una serie, por encima de lo que va pegado abajo y del aviso de deshacer.
   */
  const asegurarVisible = useCallback(
    (desdeArriba: number, alto: number) => {
      const tapado = tapaAbajo + espacio[4] + (aviso === null ? 0 : libreDelAviso);
      const sobra = desdeArriba + alto - (Dimensions.get('window').height - tapado);
      if (sobra > 0) lista.current?.scrollTo({ y: desplazado.current + sobra, animated: true });
    },
    [tapaAbajo, aviso, libreDelAviso],
  );

  /** Al abrirse, lleva la lista hasta el ejercicio en el que se está o hasta la duración. */
  const abrirPorAhi = () => {
    const contenido = lista.current?.getInnerViewRef();
    if (yaAbierta.current || !contenido) return;
    yaAbierta.current = true;
    destino.current?.measureLayout(contenido, (_x, y) =>
      lista.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }),
    );
  };
  const abrePorLaDuracion = porDonde === 'la duración';

  return (
    <View style={[estilos.pantalla, { backgroundColor: paleta.fondo }]}>
      <EvitarTeclado style={estilos.pantalla}>
        <ScrollView
          testID="editor"
          ref={lista}
          // Abajo quedan 32 libres por encima de lo que va pegado abajo, o de la barra del
          // sistema, y lo que deja el aviso de deshacer, para que no tape el final.
          contentContainerStyle={[estilos.contenido, { paddingBottom: tapaAbajo + espacio[8] + libreDelAviso }]}
          keyboardShouldPersistTaps="handled"
          onScroll={(evento) => {
            const { contentOffset, contentSize, layoutMeasurement } = evento.nativeEvent;
            // Ido el aviso, su hueco se quita al subir, cuando ya queda por debajo de lo que se ve:
            // así, al encoger el final, no se mueve nada en la pantalla. Bajando no, porque el final
            // encoge un momento después, y la lista podría estar ya entrando en el hueco.
            const subiendo = contentOffset.y < desplazado.current;
            desplazado.current = contentOffset.y;
            const seVeElHueco = contentOffset.y + layoutMeasurement.height > contentSize.height - libreDelAviso;
            if (aviso === null && libreDelAviso > 0 && subiendo && !seVeElHueco) setLibreDelAviso(0);
          }}
          scrollEventThrottle={32}
        >
          <SinDobleToque queSeVe={debajoDelDedo} style={estilos.todo}>
            {apartado && (
              <Text style={[estilos.ayuda, { color: paleta.textoTenue }]}>
                Había un entreno a medias que esta versión de Quimera no sabe leer. Lo he guardado aparte, sin borrarlo.
              </Text>
            )}

            {/* El día, las tarjetas de los ejercicios y los botones para añadir van más juntos
                que las secciones de debajo, con los huecos de la maqueta. */}
            <View testID="lista">
              <CampoDeFecha
                fecha={entreno.fecha}
                hora={entreno.hora}
                hoy={hoy}
                // Un entreno de otro día no es el que se está haciendo.
                alElegirDia={(fecha) => cambiar((e) => elegirDia(fecha === hoy ? e : acabar(e), fecha, hoy))}
                alElegirHora={(hora) => {
                  const ahora = Date.now();
                  cambiar((e) => elegirHora(e, hora, ahora));
                }}
              />

              {entreno.bloques.length > 0 && (
                <View testID="bloques" style={estilos.bloques}>
                  {entreno.bloques.map((bloque, i) => {
                    const ultimo = i === entreno.bloques.length - 1;
                    const despues = entreno.bloques[i + 1];
                    const esDestino = typeof porDonde === 'object' && porDonde.bloque === bloque.id;
                    return (
                      <View
                        key={bloque.id}
                        ref={esDestino ? destino : undefined}
                        onLayout={esDestino ? abrirPorAhi : undefined}
                      >
                        {bloque.tipo === 'carrera' ? (
                          <CarreraEnCinta
                            bloque={bloque}
                            nombre={nombres[i]}
                            ultimo={ultimo}
                            entrenando={entreno.directo !== null}
                            entrenado={entreno.empezado !== null}
                            cambiar={cambiar}
                            conDeshacer={conDeshacer}
                            alHacerAhora={alHacerAhora}
                          />
                        ) : (
                          <BloqueDeEjercicio
                            bloque={bloque}
                            nombre={nombres[i]}
                            ejercicios={bloque.ejercicioIds.map((id) => porId.get(id))}
                            siguiente={
                              despues?.tipo === 'ejercicios'
                                ? despues.ejercicioIds.map((id) => porId.get(id)?.nombre ?? id).join(' + ')
                                : null
                            }
                            ultimo={ultimo}
                            corrigiendo={corrigiendo}
                            entrenando={entreno.directo !== null}
                            entrenado={entreno.empezado !== null}
                            elegida={elegida}
                            alElegir={alElegir}
                            cambiar={cambiar}
                            conDeshacer={conDeshacer}
                            alHacerAhora={alHacerAhora}
                            asegurarVisible={asegurarVisible}
                            nuevoId={nuevoId}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              <View testID="anadir" style={estilos.anadir}>
                <Boton titulo="Añadir ejercicio" icono="mas" variante="secundario" alPulsar={alAnadirEjercicio} />
                <Boton
                  titulo="Carrera en cinta"
                  etiqueta="Añadir una carrera en cinta, como el calentamiento"
                  icono="mas"
                  variante="enlace"
                  alPulsar={alAnadirCarrera}
                />
              </View>
            </View>

            <View
              testID="duracion"
              ref={abrePorLaDuracion ? destino : undefined}
              onLayout={abrePorLaDuracion ? abrirPorAhi : undefined}
              style={estilos.duracion}
            >
              <View testID="fila-de-la-duracion" style={estilos.filaDeLaDuracion}>
                <Text style={[estilos.titulo, { color: paleta.texto }]}>Duración</Text>
                <View style={estilos.minutos}>
                  <TextInput
                    {...cursor}
                    accessibilityLabel="Duración en minutos"
                    value={entreno.minutos}
                    placeholder={String(duracionMedida(entreno) ?? '')}
                    placeholderTextColor={paleta.textoTenue}
                    onChangeText={(minutos) => cambiar((e) => cambiarEntreno(e, { minutos }))}
                    keyboardType="number-pad"
                    style={[
                      datos,
                      estilos.entrada,
                      {
                        width: anchoDeLaDuracion(fontScale),
                        color: paleta.texto,
                        backgroundColor: paleta.campo,
                        borderColor: paleta.bordeControl,
                      },
                    ]}
                  />
                  <Text style={[estilos.unidad, { color: paleta.texto }]}>minutos</Text>
                </View>
              </View>
              <Text style={[datos, estilos.explicacion, { color: paleta.textoTenue }]}>
                {explicacionDeLaDuracion(entreno, conEntrenar)}
              </Text>
            </View>

            <TarjetaDeEsfuerzo
              disciplina="gimnasio"
              valor={entreno.esfuerzo}
              // El esfuerzo se elige al acabar: el entreno deja de estar en marcha.
              alCambiar={(esfuerzo) => cambiar((e) => cambiarEntreno(acabar(e), { esfuerzo }))}
            />

            <View style={estilos.seccion}>
              <Text style={[estilos.titulo, { color: paleta.texto }]}>Notas</Text>
              <TextInput
                {...cursor}
                accessibilityLabel="Notas"
                value={entreno.notas}
                onChangeText={(notas) => cambiar((e) => cambiarEntreno(e, { notas }))}
                multiline
                maxLength={4000}
                style={[estilos.notas, { color: paleta.texto, backgroundColor: paleta.campo, borderColor: paleta.bordeControl }]}
              />
            </View>

            {errores.length > 0 && (
              <View accessibilityLiveRegion="polite" style={estilos.errores}>
                {errores.map((error, i) => (
                  <Text key={i} style={[estilos.error, { color: paleta.error }]}>
                    {error}
                  </Text>
                ))}
              </View>
            )}
            {sinBorrador && (
              <Text style={[estilos.error, { color: paleta.error }]}>{SIN_BORRADOR}</Text>
            )}

            {alGuardarComoNuevo !== null && (
              <Boton
                titulo="Guardarlo como un entreno nuevo"
                variante="secundario"
                deshabilitado={guardando}
                alPulsar={alGuardarComoNuevo}
              />
            )}
            {/* Guardar y Descartar van juntos, como pareja. */}
            <View testID="guardar-y-descartar" style={estilos.guardarYDescartar}>
              <Boton
                titulo={guardando ? 'Guardando' : corrigiendo ? 'Guardar los cambios' : 'Guardar'}
                variante="principal"
                deshabilitado={guardando}
                alPulsar={alGuardar}
              />
              <Boton
                titulo={corrigiendo ? 'Descartar los cambios' : 'Descartar este entreno'}
                variante="error"
                alPulsar={alDescartar}
              />
            </View>
          </SinDobleToque>
        </ScrollView>
      </EvitarTeclado>

      {/* Con el teclado abierto se esconde: queda debajo de él. Al cerrarse sale donde estaban las teclas. */}
      {pie !== null && !teclado && (
        <SinDobleToque
          testID="pie"
          queSeVe={debajoDelDedo}
          onLayout={(evento) => setAltoDelPie(evento.nativeEvent.layout.height)}
          style={[
            estilos.pie,
            {
              paddingBottom: margenes.bottom + espacio[5],
              backgroundColor: paleta.superficie,
              borderColor: paleta.bordeSuave,
              boxShadow: sombraDelPie(paleta),
            },
          ]}
        >
          {pie === 'el botón' ? (
            <Boton
              titulo={entreno.directo !== null || empezado ? 'Seguir entrenando' : 'Entrenar'}
              icono="entrenar"
              // Acabado el entreno, lo principal ya es guardarlo.
              variante={entreno.directo === null && empezado ? 'mediano' : 'principal'}
              deshabilitado={guardando}
              alPulsar={alEntrenar}
            />
          ) : (
            <Text style={[estilos.porQueNo, { color: paleta.texto }]}>{yaNoSeEntrena(entreno, hoy)}</Text>
          )}
        </SinDobleToque>
      )}

      {aviso !== null && (
        <AvisoDeshacer
          key={aviso.vez}
          queSeVe={debajoDelDedo}
          encimaDe={tapaAbajo}
          texto={aviso.texto}
          yAhora={aviso.yAhora}
          onLayout={(evento) => {
            const libre = evento.nativeEvent.layout.height + espacio[4];
            setLibreDelAviso((antes) => Math.max(antes, libre));
          }}
          alDeshacer={aviso.alDeshacer}
          alAcabar={aviso.alAcabar}
        />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  contenido: {
    padding: espacio[4],
    // Arriba, más cerca de la cabecera, como en la maqueta.
    paddingTop: espacio[2],
  },
  todo: {
    gap: espacio[4],
  },
  seccion: {
    gap: espacio[2],
  },
  bloques: {
    marginTop: espacio[2],
    gap: espacio[2],
  },
  anadir: {
    marginTop: espacio[3],
    gap: espacio[1],
  },
  titulo: titulos.seccion,
  duracion: {
    gap: 6,
  },
  // El título a un lado y la caja con «minutos» al otro; con la letra grande, la caja baja.
  filaDeLaDuracion: {
    minHeight: 52,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacio[3],
  },
  // Con la letra enorme, «minutos» baja debajo de la caja antes que salirse de la pantalla.
  minutos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  entrada: {
    minHeight: 52,
    borderWidth: 2,
    borderRadius: radio.control,
    paddingHorizontal: espacio[1],
    paddingVertical: 0,
    fontSize: LETRA_DE_LA_DURACION,
    fontWeight: '700',
    textAlign: 'center',
  },
  unidad: {
    fontSize: texto.m,
  },
  explicacion: {
    marginHorizontal: espacio[1],
    fontSize: texto.s,
  },
  ayuda: {
    fontSize: texto.s,
  },
  notas: {
    minHeight: 72,
    borderWidth: 2,
    borderRadius: radio.boton,
    paddingVertical: espacio[3],
    paddingHorizontal: 14,
    fontSize: texto.m,
    textAlignVertical: 'top',
  },
  guardarYDescartar: {
    gap: espacio[1],
  },
  errores: {
    gap: espacio[1],
  },
  error: {
    fontSize: texto.m,
  },
  // Pegado abajo, por encima de la lista, que se ve por detrás de sus esquinas.
  pie: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    borderTopLeftRadius: radio.tarjeta,
    borderTopRightRadius: radio.tarjeta,
    paddingTop: 14,
    paddingHorizontal: espacio[4],
  },
  porQueNo: {
    fontSize: texto.m,
    textAlign: 'center',
  },
});
