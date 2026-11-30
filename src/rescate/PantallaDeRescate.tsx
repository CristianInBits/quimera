import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boton, type VarianteDeBoton } from '@/componentes/Boton';
import { Icono } from '@/componentes/Icono';
import { Tarjeta } from '@/componentes/Tarjeta';
import { compartirArchivoDelRescate } from '@/copias/archivos';
import {
  archivosQueSePuedenCompartir,
  casoDelFallo,
  detalleDelFallo,
  faltaSitio,
  prepararArchivoDeLosDatos,
  SinDatosQueGuardar,
  type ArchivoDeLaBase,
  type CasoDelFallo,
} from '@/datos/rescate';
import { usePaleta } from '@/tema/colores';
import { espacio, radio, texto, titulos } from '@/tema/medidas';

// La pantalla de rescate: sale en vez de la app cuando la base no se puede
// abrir o preparar. Dice qué ha pasado, deja guardar fuera del móvil todo lo
// que hay en la base, sin cambiarla, y, donde sirve, volver a intentarlo. La
// pinta BaseConRescate, fuera de la pila de pantallas y sin la base: lo que
// lee de ella va por src/datos/rescate.ts, en una conexión que solo lee.

/** Un fallo de la base, como lo recibe la pantalla de rescate. */
export type FalloRecibido = {
  /** El error de expo-sqlite o de la preparación de la base, tal cual. */
  error: unknown;
  /**
   * Su caso, calculado una sola vez, al recibirlo: el sitio libre cambia, y el
   * propio archivo de tus datos lo gasta, pero el título y los botones no
   * pueden cambiar a mitad del rescate.
   */
  caso: CasoDelFallo;
  /** Si hay datos que guardar, mirado al recibirlo. */
  hayDatos: boolean;
  /** El intento que falló: 0, el de al abrir la app; desde 1, los de «Volver a intentarlo». */
  intento: number;
  /**
   * Cuándo llegó, con performance.now(): hasta ESPERA_TRAS_CAMBIAR después, los
   * botones no responden. En el fallo de al abrir la app es
   * Number.NEGATIVE_INFINITY: la primera vez que sale la pantalla no hay ningún
   * dedo encima.
   */
  desde: number;
};

const TITULOS: Record<CasoDelFallo, string> = {
  otro: 'Quimera no puede abrir tus datos',
  masNueva: 'Tus datos son de una Quimera más nueva',
  sinSitio: 'El móvil no tiene sitio para abrir tus datos',
  danada: 'El archivo de tus datos está dañado',
};

/**
 * El párrafo de debajo del título, en frases cortas: los entrenos siguen en el
 * móvil, el remedio y el aviso de no borrar nada. Con el archivo dañado no hay
 * remedio: dice que Quimera no lo borra ni lo cambia, y lo que se puede hacer,
 * guardar el archivo, lo dice su párrafo del archivo.
 */
const PARRAFOS: Record<CasoDelFallo, string> = {
  otro:
    'Tus entrenos siguen en este móvil. Si el fallo es de Quimera, una versión nueva lo arreglará. Mientras tanto, ' +
    'no borres Quimera ni sus datos, o podrías perderlos.',
  masNueva:
    'Tus entrenos siguen en este móvil. Actualiza Quimera para volver a verlos. Hasta entonces, no borres Quimera ni ' +
    'sus datos, o podrías perderlos.',
  sinSitio:
    'Tus entrenos siguen en este móvil. Libera espacio, pero sin borrar Quimera ni sus datos, o podrías perderlos. ' +
    'Después, toca «Volver a intentarlo».',
  danada: 'Quimera no lo borra ni lo cambia. No borres Quimera ni sus datos, o podrías perder lo que se pueda salvar.',
};

/**
 * Sin datos que guardar, como cuando falla el primer arranque, no hay
 * entrenos que proteger: el párrafo se queda solo con el remedio. Solo en
 * estos dos casos: una base más nueva o dañada tiene datos, y si alguna no
 * los tuviera, lo diría el botón al tocarlo.
 */
const PARRAFOS_SIN_DATOS: Partial<Record<CasoDelFallo, string>> = {
  otro: 'Si el fallo es de Quimera, una versión nueva lo arreglará.',
  sinSitio: 'Libera espacio y, después, toca «Volver a intentarlo».',
};

const POR_SI_ACASO =
  'Por si acaso, guarda el archivo de tus datos donde solo lo veas tú, como tu Drive o tu correo: lleva todos tus ' +
  'entrenos.';

/**
 * El párrafo de encima del botón del archivo: dónde guardarlo y, con la base
 * dañada, para qué. Con el móvil sin sitio no lo hay, porque el remedio es
 * liberar espacio y volver a intentarlo.
 */
const PARRAFOS_DEL_ARCHIVO: Partial<Record<CasoDelFallo, string>> = {
  otro: POR_SI_ACASO,
  masNueva: POR_SI_ACASO,
  danada:
    'Guarda el archivo de tus datos donde solo lo veas tú, como tu Drive o tu correo: con él quizá se puedan ' +
    'recuperar tus entrenos.',
};
/** «En este móvil no hay datos de Quimera que guardar.», el texto de SinDatosQueGuardar. */
const SIN_DATOS = new SinDatosQueGuardar().message;
const SIN_SITIO_PARA_EL_ARCHIVO = 'No hay sitio para preparar el archivo. Libera espacio y prueba otra vez.';
const SIN_OTRA_FORMA =
  'Quimera no ha podido preparar el archivo de tus datos, y en este móvil no puede guardarlos de otra forma. ' +
  'Prueba otra vez más tarde.';
/** Cuando el archivo de tus datos está hecho, pero falla la hoja de compartir. */
const SIN_HOJA = 'Quimera no ha podido abrir la hoja para guardar el archivo. Prueba otra vez.';
const VAN_EN_UNO =
  'Quimera no ha podido preparar el archivo de tus datos, pero puede guardarlos tal cual: van en un solo archivo.';
const VAN_EN_DOS =
  'Quimera no ha podido juntar tus datos en un archivo: van en dos. Guárdalos en el mismo sitio y sin cambiarles ' +
  'el nombre.';
const FALTA_EL_SEGUNDO =
  'Falta el segundo archivo: sin él pueden faltar muchos de tus entrenos, incluso todos. Guárdalo donde el primero.';
const SIGUE_SIN_PODER = 'Quimera sigue sin poder abrir tus datos.';
const PARA_ARREGLARLO = 'Para que se arregle, manda una captura de esta pantalla a quien te pasó Quimera.';

/**
 * Lo que los botones no responden después de un cambio, en milisegundos, como
 * en «Tus datos»: un botón puede aparecer, o volver a estar disponible, donde
 * estaba el que se acaba de pulsar, como «Volver a intentarlo» después de que
 * vuelva a fallar o «Guardar el segundo archivo» al cerrarse la hoja del
 * primero. Se cuenta con performance.now(), que no retrocede aunque cambie la
 * hora del móvil.
 */
const ESPERA_TRAS_CAMBIAR = 500;

/** Los archivos de la base tal cual, que se guardan uno detrás de otro. */
type TalCual = {
  paso: 'talCual';
  /** El principal y, si tiene algo, su -wal. */
  archivos: ArchivoDeLaBase[];
  /** El que guarda el botón: 0, el principal; 1, el -wal. */
  siguiente: number;
  /** Mientras está abierta la hoja de compartir. */
  guardando: boolean;
  /** El detalle del fallo del archivo de tus datos. */
  detalle: string;
  desde: number;
};

/** Lo que hace la parte del archivo de tus datos. */
type Archivo =
  /**
   * Con «Guardar el archivo de tus datos». Si falló sin otra forma de guardar
   * los datos, con su aviso y su detalle.
   */
  | { paso: 'listo'; aviso: string | null; detalle: string | null; desde: number }
  /** Mientras se prepara el archivo y está abierta la hoja de compartir. */
  | { paso: 'preparando' }
  /** En este móvil no hay datos que guardar. */
  | { paso: 'sinDatos' }
  | TalCual;

/** Espera a que se pinte lo último que ha cambiado. */
const dejarQueSePinte = () => new Promise<void>((listo) => requestAnimationFrame(() => setTimeout(listo, 0)));

/**
 * La pantalla de rescate de un fallo. BaseConRescate la monta otra vez con
 * cada fallo nuevo, así que lo que hace con el archivo empieza de cero, y la
 * lista vuelve arriba. Al aparecer, el lector de pantalla pasa al título,
 * salvo si vuelve a fallar después de «Volver a intentarlo»: entonces se
 * anuncia el fallo nuevo con su título. Después, cada cambio se anuncia,
 * porque lo que había donde estaba el foco, como el botón que se pulsó, puede
 * ya no estar.
 */
export function PantallaDeRescate({
  fallo,
  reintentando,
  alReintentar,
}: {
  fallo: FalloRecibido;
  /** Mientras BaseConRescate vuelve a abrir la base. */
  reintentando: boolean;
  alReintentar: () => void;
}) {
  const paleta = usePaleta();
  const margenes = useSafeAreaInsets();
  const { caso } = fallo;
  const sinDatos = !fallo.hayDatos && PARRAFOS_SIN_DATOS[caso] !== undefined;
  const [archivo, setArchivo] = useState<Archivo>(() =>
    sinDatos ? { paso: 'sinDatos' } : { paso: 'listo', aviso: null, detalle: null, desde: Number.NEGATIVE_INFINITY },
  );
  // Un objeto nuevo en cada anuncio, para repetir también un texto igual al anterior. Si
  // vuelve a fallar después de «Volver a intentarlo», se dice al montarse, con el título.
  const [anuncio, setAnuncio] = useState<{ texto: string } | null>(() =>
    fallo.intento > 0 ? { texto: `${SIGUE_SIN_PODER} ${TITULOS[caso]}` } : null,
  );
  const titulo = useRef<ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (anuncio !== null) AccessibilityInfo.announceForAccessibility(anuncio.texto);
  }, [anuncio]);
  const anunciar = (texto: string) => setAnuncio({ texto });

  // Al aparecer, el lector de pantalla pasa al título, después de pintarlo. Si vuelve a
  // fallar después de «Volver a intentarlo», no: el anuncio dice ya el título, y los dos a
  // la vez se pisarían.
  useEffect(() => {
    if (fallo.intento > 0) return;
    let vivo = true;
    void dejarQueSePinte().then(() => {
      if (vivo && titulo.current !== null) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    });
    return () => {
      vivo = false;
    };
  }, [fallo.intento]);

  // Una cosa cada vez: mientras se prepara el archivo o está abierta una hoja de compartir,
  // no se vuelve a intentar, y mientras se vuelve a intentar, no se guarda nada.
  const ocupado = archivo.paso === 'preparando' || (archivo.paso === 'talCual' && archivo.guardando);
  const desdeDelArchivo = archivo.paso === 'listo' || archivo.paso === 'talCual' ? archivo.desde : Number.NEGATIVE_INFINITY;
  const responde = () => performance.now() - Math.max(fallo.desde, desdeDelArchivo) >= ESPERA_TRAS_CAMBIAR;

  /**
   * Si el archivo de tus datos no se ha podido hacer: los archivos de la base
   * tal cual, que no necesitan sitio, y si no hay ninguno, por qué.
   */
  const alFallarElArchivo = (error: unknown) => {
    if (error instanceof SinDatosQueGuardar) {
      setArchivo({ paso: 'sinDatos' });
      anunciar(SIN_DATOS);
      return;
    }
    const detalle = detalleDelFallo(error);
    const archivos = archivosQueSePuedenCompartir();
    if (archivos.length > 0) {
      setArchivo({ paso: 'talCual', archivos, siguiente: 0, guardando: false, detalle, desde: performance.now() });
      anunciar(archivos.length === 1 ? VAN_EN_UNO : VAN_EN_DOS);
      return;
    }
    // El sitio libre se mira ahora, con el archivo a medias ya borrado.
    const aviso = casoDelFallo(error, { faltaSitio: faltaSitio() }) === 'sinSitio' ? SIN_SITIO_PARA_EL_ARCHIVO : SIN_OTRA_FORMA;
    setArchivo({ paso: 'listo', aviso, detalle, desde: performance.now() });
    anunciar(aviso);
  };

  const guardarElArchivo = async () => {
    if (!responde()) return;
    setArchivo({ paso: 'preparando' });
    anunciar('Preparando el archivo');
    let uri: string;
    try {
      uri = await prepararArchivoDeLosDatos(new Date());
    } catch (error) {
      alFallarElArchivo(error);
      return;
    }
    // Con el archivo ya hecho, un fallo de la hoja no es del archivo: no se ofrecen los archivos
    // tal cual, que irían por la misma hoja, ni se mira el sitio libre, que el propio archivo ha gastado.
    try {
      await compartirArchivoDelRescate(uri);
    } catch (error) {
      setArchivo({ paso: 'listo', aviso: SIN_HOJA, detalle: detalleDelFallo(error), desde: performance.now() });
      anunciar(SIN_HOJA);
      return;
    }
    setArchivo({ paso: 'listo', aviso: null, detalle: null, desde: performance.now() });
  };

  const guardarTalCual = async (talCual: TalCual) => {
    if (!responde()) return;
    setArchivo({ ...talCual, guardando: true });
    // Lo que sigue va fuera del try: React Compiler no compila una condición dentro de uno.
    try {
      await compartirArchivoDelRescate(talCual.archivos[talCual.siguiente].uri);
    } catch (error) {
      // El detalle sigue con el error del archivo de tus datos, y debajo va el de la hoja.
      const detalle = `${talCual.detalle}\n\n${detalleDelFallo(error)}`;
      setArchivo({ paso: 'listo', aviso: SIN_OTRA_FORMA, detalle, desde: performance.now() });
      anunciar(SIN_OTRA_FORMA);
      return;
    }
    // Después del último, vuelve al primero: la hoja no dice si se guardaron.
    const siguiente = (talCual.siguiente + 1) % talCual.archivos.length;
    setArchivo({ ...talCual, siguiente, guardando: false, desde: performance.now() });
    if (talCual.archivos.length > 1) anunciar(siguiente === 1 ? FALTA_EL_SEGUNDO : VAN_EN_DOS);
  };

  const volverAIntentarlo = () => {
    if (!responde()) return;
    anunciar('Volviendo a intentarlo');
    alReintentar();
  };

  const botonDeReintentar = (variante: VarianteDeBoton) => (
    <Boton
      titulo={reintentando ? 'Volviendo a intentarlo' : 'Volver a intentarlo'}
      variante={variante}
      icono="actualizar"
      deshabilitado={reintentando || ocupado}
      alPulsar={volverAIntentarlo}
    />
  );

  // Lo que dice la parte del archivo encima de su botón, si algo ha fallado.
  let aviso: ReactNode = null;
  if (archivo.paso === 'listo' && archivo.aviso !== null) {
    aviso = <Text style={[estilos.parrafo, { color: paleta.error }]}>{archivo.aviso}</Text>;
  } else if (archivo.paso === 'talCual') {
    const dos = archivo.archivos.length > 1;
    aviso = (
      <View style={[estilos.caja, { backgroundColor: paleta.tintePrimario }]}>
        <Icono nombre="aviso" color={paleta.primario} tamano={20} />
        <Text style={[estilos.parrafo, estilos.junto, dos && archivo.siguiente === 1 && estilos.seminegrita, { color: paleta.texto }]}>
          {!dos ? VAN_EN_UNO : archivo.siguiente === 0 ? VAN_EN_DOS : FALTA_EL_SEGUNDO}
        </Text>
      </View>
    );
  }

  // El botón es siempre el mismo, en el mismo sitio, aunque cambie lo que dice: así el lector
  // de pantalla no pierde el foco al pasar al primer archivo o al segundo.
  let tituloDelBoton = 'Guardar el archivo de tus datos';
  let alPulsarElBoton = () => void guardarElArchivo();
  if (archivo.paso === 'preparando') {
    tituloDelBoton = 'Preparando el archivo';
  } else if (archivo.paso === 'talCual') {
    const talCual = archivo;
    tituloDelBoton =
      talCual.archivos.length === 1
        ? 'Guardar tus datos tal cual'
        : talCual.siguiente === 0
          ? 'Guardar el primer archivo'
          : 'Guardar el segundo archivo';
    alPulsarElBoton = () => void guardarTalCual(talCual);
  }

  const delArchivo = PARRAFOS_DEL_ARCHIVO[caso];
  const detalles = [detalleDelFallo(fallo.error)];
  if ((archivo.paso === 'listo' || archivo.paso === 'talCual') && archivo.detalle !== null) {
    detalles.push(archivo.detalle);
  }

  return (
    // Los márgenes de arriba y de los lados van fuera de la lista, para que al desplazarla nada
    // pase por debajo de la barra de estado, que es transparente. El de abajo va al final de la
    // lista, que sí pasa por detrás de la barra de navegación de Android.
    <View
      testID="pantalla-de-rescate"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: paleta.fondo,
          paddingTop: margenes.top,
          paddingLeft: margenes.left,
          paddingRight: margenes.right,
        },
      ]}
    >
      <StatusBar style="auto" />
      <ScrollView
        testID="lista-del-rescate"
        contentContainerStyle={[estilos.contenido, { paddingBottom: margenes.bottom + espacio[8] }]}
      >
        <Text
          ref={titulo}
          accessibilityRole="header"
          dynamicTypeRamp="largeTitle"
          style={[estilos.titulo, { color: paleta.texto }]}
        >
          {TITULOS[caso]}
        </Text>
        {fallo.intento > 0 && !reintentando && (
          <Text style={[estilos.parrafo, estilos.seminegrita, { color: paleta.error }]}>{SIGUE_SIN_PODER}</Text>
        )}
        {/* Sin datos, también si lo descubre el botón: entonces no hay entrenos que proteger. */}
        <Text style={[estilos.parrafo, { color: paleta.texto }]}>
          {((!fallo.hayDatos || archivo.paso === 'sinDatos') && PARRAFOS_SIN_DATOS[caso]) || PARRAFOS[caso]}
        </Text>
        {/* Con el móvil sin sitio, el remedio es volver a intentarlo, y va primero. */}
        {caso === 'sinSitio' && botonDeReintentar('principal')}
        <>
          {delArchivo !== undefined && archivo.paso !== 'sinDatos' && (
            <Text style={[estilos.parrafo, { color: paleta.texto }]}>{delArchivo}</Text>
          )}
          {aviso}
          {archivo.paso === 'sinDatos' ? (
            <Text style={[estilos.parrafo, { color: paleta.texto }]}>{SIN_DATOS}</Text>
          ) : (
            <Boton
              titulo={tituloDelBoton}
              variante={caso === 'sinSitio' ? 'secundario' : 'principal'}
              icono="subir"
              deshabilitado={ocupado || reintentando}
              alPulsar={alPulsarElBoton}
            />
          )}
        </>
        {/* Con cualquier otro fallo puede servir, pero no es lo primero. Con la base más nueva o
            dañada no sirve de nada, y no está. */}
        {caso === 'otro' && botonDeReintentar('secundario')}
        <Tarjeta relleno={espacio[4]} style={estilos.detalle}>
          <Text accessibilityRole="header" style={[estilos.tituloDelDetalle, { color: paleta.texto }]}>
            Detalle del error
          </Text>
          <Text selectable style={[estilos.textoDelDetalle, { color: paleta.textoTenue }]}>
            {detalles.join('\n\n')}
          </Text>
          <Text style={[estilos.parrafo, { color: paleta.texto }]}>{PARA_ARREGLARLO}</Text>
        </Tarjeta>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingTop: espacio[6],
    paddingHorizontal: espacio[5],
    gap: espacio[4],
  },
  titulo: titulos.pantalla,
  parrafo: {
    fontSize: texto.m,
  },
  seminegrita: {
    fontWeight: '600',
  },
  // El texto junto a su icono se parte en líneas en vez de salirse.
  junto: {
    flexShrink: 1,
  },
  caja: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: espacio[3],
    paddingHorizontal: 14,
    borderRadius: radio.pequeno,
  },
  detalle: {
    gap: espacio[2],
    marginTop: espacio[2],
  },
  tituloDelDetalle: {
    fontSize: 15,
    fontWeight: '700',
  },
  textoDelDetalle: {
    fontSize: texto.s,
  },
});
