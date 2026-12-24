import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoDeshacer, type Aviso } from '@/componentes/AvisoDeshacer';
import { Boton } from '@/componentes/Boton';
import { EvitarTeclado } from '@/componentes/EvitarTeclado';
import type { NombreDeIcono } from '@/componentes/Icono';
import { SinDobleToque } from '@/componentes/SinDobleToque';
import { Tarjeta } from '@/componentes/Tarjeta';
import { useEspera } from '@/componentes/useEspera';
import { useTeclado } from '@/componentes/useTeclado';
import type { Ejercicio } from '@/datos/ejercicios';
import { usePaleta } from '@/tema/colores';
import { NUNITO, datos, espacio, texto, toqueMinimo } from '@/tema/medidas';

import { AcabasDeHacer } from './AcabasDeHacer';
import { CamposDeCarrera } from './CamposDeCarrera';
import { CamposDeSerie } from './CamposDeSerie';
import { NombreYSaltar } from './NombreYSaltar';
import {
  cambiarLoQueToca,
  cualEs,
  hacerAhora,
  hecha,
  loQueToca,
  loUltimo,
  numerosQueSeVen,
  opciones,
  otraSerie,
  saltar,
  saltarDeLoHecho,
  type Opcion,
  type Paso,
} from './directo';
import {
  cambiarCarrera,
  cambiarSerie,
  pasoDeCarrera,
  pasoDeSerie,
  type BloqueDeEjercicios,
  type EntrenoEnEdicion,
  type NombreDeBloque,
} from './editor';
import {
  SIN_BORRADOR,
  avisoDeHecha,
  avisoDeOtra,
  avisoDeSaltar,
  loQueSale,
  textoDeHecha,
  textoDeOpcion,
} from './textosDeEntrenar';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/**
 * Lo más que crece con la letra del sistema el nombre de lo que toca, que ya es
 * muy grande: con más, la palabra más larga del catálogo se partiría.
 */
const ESCALA_DEL_NOMBRE = 1.1;

/**
 * Lo más que se deja arriba para el aviso de deshacer. Con la letra del sistema
 * enorme, uno largo mide más: si se le dejara entero, al irse quedaría media
 * pantalla vacía hasta el siguiente.
 */
const SITIO_DEL_AVISO = 96;

/** El icono de cada opción: en el botón grande va detrás del texto, menos el de añadir. */
const ICONOS_DEL_GRANDE: Record<Opcion['que'], NombreDeIcono> = {
  'otra serie': 'siguiente',
  'pasar a': 'siguiente',
  'otro ejercicio': 'mas',
  acabar: 'hecha',
};

/** Las series de una vuelta que faltan por hacer, con el sitio de su ejercicio en ella. */
const lasQueFaltan = (bloque: BloqueDeEjercicios, v: number) =>
  bloque.vueltas[v].series.map((serie, c) => ({ serie, c })).filter(({ serie }) => serie.hecha === null && !serie.saltada);

/** Lo que distingue lo que se ve en cada momento, para no hacer caso a un doble toque y para empezar arriba. */
function loQueSeVe(e: EntrenoEnEdicion, toca: Paso | null): string {
  if (toca === null) return 'elegir';
  const bloque = e.bloques[toca.b];
  return bloque.tipo === 'carrera' ? bloque.id : lasQueFaltan(bloque, toca.v).map(({ serie }) => serie.id).join(' ');
}

/**
 * «Entrenar»: el entreno serie a serie, con lo que toca en medio y un botón
 * grande siempre en el mismo sitio, abajo del todo. Si no toca nada, elige la
 * persona, y en medio va lo que acaba de hacer. Todo lo demás, también los
 * otros botones, se desplaza si no cabe. Las reglas están en directo.ts.
 *
 * Nada de aquí hace caso durante el medio segundo de después de cambiar lo que
 * hay debajo del dedo: un doble toque marcaría dos series o cambiaría los números
 * de la siguiente. Desplazarse sí se puede.
 */
export function Entrenar({
  entreno,
  nombres,
  porId,
  aviso,
  selectorAbierto,
  sinBorrador,
  cambiar,
  conDeshacer,
  alPedirOtro,
  alAcabar,
  nuevoId,
}: {
  entreno: EntrenoEnEdicion;
  /** Cómo se nombra cada bloque, con su ordinal si hace falta. */
  nombres: NombreDeBloque[];
  porId: ReadonlyMap<string, Ejercicio>;
  aviso: Aviso | null;
  /** Si el selector de ejercicios está abierto, por encima de todo. */
  selectorAbierto: boolean;
  /** Si no se ha podido guardar el borrador. */
  sinBorrador: boolean;
  cambiar: (cambio: Cambio) => void;
  /** Hace un cambio que se puede deshacer desde el aviso. */
  conDeshacer: (aviso: string, cambio: Cambio) => void;
  /** «Otro ejercicio»: abre el selector. */
  alPedirOtro: () => void;
  alAcabar: () => void;
  nuevoId: () => string;
}) {
  const paleta = usePaleta();
  const margenes = useSafeAreaInsets();
  const teclado = useTeclado();
  const toca = loQueToca(entreno);
  const seVe = loQueSeVe(entreno, toca);
  // Lo que pone otra cosa debajo del dedo: lo que sale, el teclado, que mueve el botón grande, y el
  // selector, que al quitarse lo destapa todo.
  const debajoDelDedo = `${seVe} ${teclado} ${selectorAbierto}`;
  // En los botones, además, dos toques que llegan juntos, con el móvil atascado, cuentan por uno.
  const responde = useEspera(seVe);
  const sale = loQueSale(entreno, nombres);

  // Lo que sale lo dice el lector de pantalla: detrás del aviso de deshacer, si lo hay, y si no,
  // aquí, como al entrar o al deshacer. Cuando el aviso se va no se repite.
  const dicho = useRef<string | null>(null);
  useEffect(() => {
    if (dicho.current === sale) return;
    dicho.current = sale;
    if (aviso === null) AccessibilityInfo.announceForAccessibility(sale);
  }, [sale, aviso]);

  // Lo que sale empieza arriba. Los botones de debajo no se quitan y se vuelven a poner, para que
  // el lector de pantalla no pierda su sitio al saltar varias series seguidas.
  const desplazable = useRef<ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    desplazable.current?.scrollTo({ y: 0, animated: false });
  }, [seVe]);

  // Lo que mide el último aviso de deshacer, para dejarle su sitio arriba y que no tape la serie que
  // acaba de salir. Al irse no se quita, para que nada se mueva debajo del dedo.
  const [altoDelAviso, setAltoDelAviso] = useState(toqueMinimo);

  /** Hace algo al tocar un botón, si ya se hace caso a los toques. */
  const alTocar = (accion: () => void) => {
    if (responde()) accion();
  };

  const elegir = (opcion: Opcion) => {
    if (opcion.que === 'otro ejercicio') alPedirOtro();
    else if (opcion.que === 'acabar') alAcabar();
    else if (opcion.que === 'pasar a') conDeshacer('Has cambiado de ejercicio', (e) => hacerAhora(e, opcion.paso.id));
    else conDeshacer(avisoDeOtra(opcion.bloque), (e) => otraSerie(e, opcion.bloque, nuevoId));
  };

  const ejerciciosDe = (b: number) => {
    const bloque = entreno.bloques[b];
    return bloque.tipo === 'carrera' ? [] : bloque.ejercicioIds.map((id) => porId.get(id));
  };

  const nombreGrande = (nombre: string) => (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={ESCALA_DEL_NOMBRE}
      style={[estilos.nombre, { color: paleta.texto }]}
    >
      {nombre}
    </Text>
  );

  /** Lo que toca: el nombre y sus campos, o una tarjeta por ejercicio en una superserie. */
  const loDeAhora = (p: Paso) => {
    const bloque = entreno.bloques[p.b];
    const nombre = nombres[p.b];
    if (bloque.tipo === 'carrera') {
      return (
        <>
          {nombreGrande('Carrera en cinta')}
          <CamposDeCarrera
            bloque={bloque}
            de={nombre.enFrase}
            grandes
            alCambiar={(campo, valor) =>
              cambiar((e) => cambiarLoQueToca(e, (x) => cambiarCarrera(x, bloque.id, { [campo]: valor })))
            }
            alDarUnPaso={(campo, sentido) =>
              cambiar((e) => cambiarLoQueToca(e, (x) => pasoDeCarrera(x, bloque.id, campo, sentido)))
            }
          />
        </>
      );
    }
    const vistos = numerosQueSeVen(entreno, p);
    const ejercicios = ejerciciosDe(p.b);
    const superserie = ejercicios.length > 1;
    const campos = (c: number, serieId: string) => (
      <CamposDeSerie
        ejercicio={ejercicios[c]}
        numeros={vistos[c]}
        de={superserie ? nombre.ejercicios[c] : undefined}
        grandes={!superserie}
        alCambiar={(campo, valor) =>
          cambiar((e) => cambiarLoQueToca(e, (x) => cambiarSerie(x, bloque.id, serieId, { [campo]: valor })))
        }
        alDarUnPaso={(campo, sentido) =>
          cambiar((e) => cambiarLoQueToca(e, (x) => pasoDeSerie(x, bloque.id, serieId, campo, sentido)))
        }
      />
    );
    const cual = (
      <Text style={[datos, estilos.cual, { color: paleta.textoTenue }]}>{cualEs(bloque, p.v)}</Text>
    );
    const faltan = lasQueFaltan(bloque, p.v);
    if (!superserie) {
      return (
        <>
          <View>
            {cual}
            {nombreGrande(ejercicios[0]?.nombre ?? nombre.ejercicios[0])}
          </View>
          {campos(0, faltan[0].serie.id)}
        </>
      );
    }
    return (
      <>
        {cual}
        {faltan.map(({ serie, c }) => (
          <Tarjeta key={serie.id} testID="de-la-superserie" relleno={espacio[3]} style={estilos.deLaSuperserie}>
            <NombreYSaltar
              nombre={ejercicios[c]?.nombre ?? nombre.ejercicios[c]}
              de={nombre.ejercicios[c]}
              alSaltar={() =>
                alTocar(() => conDeshacer(avisoDeSaltar(entreno, nombres, p, serie.id), (e) => saltar(e, serie.id)))
              }
            />
            {campos(c, serie.id)}
          </Tarjeta>
        ))}
      </>
    );
  };

  /** Lo que acaba de hacer la persona, o que elija un ejercicio si todavía no ha hecho ninguno. */
  const loDeAntes = () => {
    const ultimo = loUltimo(entreno);
    if (ultimo === null) return nombreGrande('Elige un ejercicio');
    return (
      <AcabasDeHacer
        bloque={entreno.bloques[ultimo.b]}
        paso={ultimo}
        nombre={nombres[ultimo.b]}
        ejercicios={ejerciciosDe(ultimo.b)}
        cambiar={cambiar}
        alSaltar={(serieId) =>
          conDeshacer(avisoDeSaltar(entreno, nombres, ultimo, serieId), (e) => saltarDeLoHecho(e, serieId))
        }
      />
    );
  };

  const bloqueQueToca = toca === null ? null : entreno.bloques[toca.b];
  const { grande, otras } = opciones(entreno);
  const suelta = bloqueQueToca !== null && (bloqueQueToca.tipo === 'carrera' || bloqueQueToca.ejercicioIds.length === 1);

  return (
    <View testID="entrenar" style={[estilos.pantalla, { backgroundColor: paleta.fondo }]}>
      <EvitarTeclado style={estilos.pantalla}>
        <ScrollView
          ref={desplazable}
          testID="centro"
          contentContainerStyle={[estilos.contenido, { paddingTop: Math.min(altoDelAviso, SITIO_DEL_AVISO) + espacio[4] }]}
          keyboardShouldPersistTaps="handled"
        >
          <SinDobleToque queSeVe={debajoDelDedo} style={estilos.todo}>
            <View style={estilos.enMedio}>
              {toca === null ? loDeAntes() : loDeAhora(toca)}
              {sinBorrador && <Text style={[estilos.error, { color: paleta.error }]}>{SIN_BORRADOR}</Text>}
            </View>
            {(toca === null ? otras.length > 0 : suelta) && (
              <View testID="otras" style={estilos.otras}>
                {toca !== null ? (
                  <Boton
                    titulo={`Saltar esta ${bloqueQueToca?.tipo === 'carrera' ? 'carrera' : 'serie'}`}
                    variante="enlace"
                    alPulsar={() =>
                      alTocar(() => conDeshacer(avisoDeSaltar(entreno, nombres, toca, toca.id), (e) => saltar(e)))
                    }
                  />
                ) : (
                  otras.map((opcion) => (
                    <Boton
                      key={opcion.que}
                      titulo={textoDeOpcion(opcion, false, entreno, nombres)}
                      icono={opcion.que === 'pasar a' ? undefined : 'mas'}
                      variante="mediano"
                      alPulsar={() => alTocar(() => elegir(opcion))}
                    />
                  ))
                )}
              </View>
            )}
          </SinDobleToque>
        </ScrollView>
        <SinDobleToque
          testID="abajo"
          queSeVe={debajoDelDedo}
          // Con el teclado abierto, que ya tapa la barra del sistema, queda poco sitio.
          style={[estilos.abajo, { paddingBottom: teclado ? espacio[3] : margenes.bottom + espacio[6] }]}
        >
          {bloqueQueToca !== null && toca !== null ? (
            <Boton
              titulo={textoDeHecha(bloqueQueToca)}
              // El lector de pantalla dice lo que hace: «Serie hecha» le sonaría a que ya lo está.
              etiqueta={`Marcar como ${textoDeHecha(bloqueQueToca).toLowerCase()}`}
              icono="hecha"
              iconoDetras
              variante="grande"
              alPulsar={() =>
                alTocar(() => {
                  const ahora = Date.now();
                  conDeshacer(avisoDeHecha(entreno, nombres, toca), (e) => hecha(e, ahora));
                })
              }
            />
          ) : (
            <Boton
              titulo={textoDeOpcion(grande, true, entreno, nombres)}
              icono={ICONOS_DEL_GRANDE[grande.que]}
              iconoDetras={grande.que !== 'otro ejercicio'}
              variante="grande"
              alPulsar={() => alTocar(() => elegir(grande))}
            />
          )}
        </SinDobleToque>
      </EvitarTeclado>
      {aviso !== null && (
        <AvisoDeshacer
          key={aviso.vez}
          queSeVe={debajoDelDedo}
          arriba
          margen={espacio[5]}
          texto={aviso.texto}
          yAhora={sale}
          onLayout={(evento) => setAltoDelAviso(evento.nativeEvent.layout.height)}
          alDeshacer={() => {
            // Lo que sale se dice aunque sea lo mismo, como al deshacer un «Saltar» de una superserie.
            dicho.current = null;
            aviso.alDeshacer();
          }}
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
    flexGrow: 1,
    paddingHorizontal: espacio[5],
  },
  todo: {
    flexGrow: 1,
  },
  enMedio: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 18,
    paddingBottom: espacio[3],
  },
  error: {
    fontSize: texto.m,
    textAlign: 'center',
  },
  otras: {
    gap: 10,
  },
  cual: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  nombre: {
    fontFamily: NUNITO.extraNegrita,
    fontSize: 34,
    lineHeight: 40,
    textAlign: 'center',
  },
  deLaSuperserie: {
    gap: espacio[2],
  },
  // El botón grande se queda abajo aunque lo demás se desplace.
  abajo: {
    paddingTop: 10,
    paddingHorizontal: espacio[5],
  },
});
