import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, LogBox } from 'react-native';

import { borrarArchivosDeLosDatos, casoDelFallo, detalleDelFallo, faltaSitio, hayDatosQueGuardar } from '@/datos/rescate';
import { PantallaDeRescate, type FalloRecibido } from '@/rescate/PantallaDeRescate';

// La base del móvil con su rescate. El SQLiteProvider de la raíz va dentro de
// un límite de errores (error boundary) que reconoce el fallo de la base al
// abrirla o prepararla: entonces sale la pantalla de rescate, en vez de la
// pantalla roja de desarrollo o de cerrarse la app sin decir nada, como pasa
// en una compilación de producción. Los demás errores siguen como siempre. La
// base no se borra nunca.

/**
 * La primera línea del mensaje del fallo de la base, igual en todos los
 * fallos: debajo va el error de la base. LogBox busca este texto para callarlo.
 */
const MENSAJE_DEL_FALLO = 'La base no se ha podido abrir o preparar.';

/** El fallo de la base al abrirla o prepararla, con el error que dio dentro. */
export class FalloDeLaBase extends Error {
  /** El error de expo-sqlite o de la preparación de la base, tal cual. */
  readonly original: unknown;
  constructor(original: unknown) {
    // El mensaje lleva también el error de la base, con los que lleva dentro, porque hay quien no
    // escribe lo que el fallo lleva dentro: la terminal del servidor de desarrollo, que solo
    // escribe el mensaje, y, en Android, el aviso de React Native en el registro del sistema, que
    // escribe el mensaje y la pila. La consola de React Native, que también lo apunta en el
    // registro, escribe además el error de la base, pero sin los que lleva él dentro.
    super(`${MENSAJE_DEL_FALLO}\n${detalleDelFallo(original)}`, { cause: original });
    this.name = 'FalloDeLaBase';
    this.original = original;
  }
}

// React Native avisa de cada error que recoge un límite de errores. En
// desarrollo, como en Expo Go, lo hace con la ventana de errores (LogBox) a
// pantalla completa, encima de la pantalla de rescate y con el foco del lector
// de pantalla; en la app de verdad solo lo apunta en el registro del sistema.
// Con el fallo de la base, la ventana no sale: LogBox calla los avisos cuyo
// mensaje, sin el nombre del error delante, lleva este texto. Así la pantalla
// de rescate se ve como en la app de verdad. El fallo, con el error de la base
// en su mensaje, sigue saliendo en la terminal del servidor de desarrollo, y
// el error de la base, en «Detalle del error». En la app de verdad, esta
// llamada no hace nada.
LogBox.ignoreLogs([MENSAJE_DEL_FALLO]);

/** Lo que oye el lector de pantalla cuando la base se abre después de volver a intentarlo. */
const YA_ABIERTA = 'Quimera ya ha abierto tus datos.';

/**
 * El onError del SQLiteProvider: lanza el fallo de la base, con el error
 * dentro, para que el límite de errores lo reconozca. expo-sqlite lo llama al
 * pintar, cada vez que pinta mientras tenga el error, que no borra nunca: por
 * eso volver a intentarlo monta un SQLiteProvider nuevo. Va fuera de cualquier
 * componente para que sea siempre la misma función.
 */
export function lanzarFalloDeLaBase(error: Error): never {
  throw new FalloDeLaBase(error);
}

type EstadoDelLimite = { error: { valor: unknown } | null };

/**
 * El límite de errores, justo alrededor del SQLiteProvider. Con el fallo de
 * la base no pinta nada y se lo pasa a BaseConRescate. Cualquier otro error,
 * como el de una pantalla, lo vuelve a lanzar: sigue hacia arriba como si este
 * límite no estuviera, con la pantalla roja en desarrollo y la app cerrada en
 * producción. Es de clase porque React solo deja recoger errores así.
 */
class LimiteDeLaBase extends Component<{ alFallar: (error: unknown) => void; children: ReactNode }, EstadoDelLimite> {
  state: EstadoDelLimite = { error: null };

  static getDerivedStateFromError(error: unknown): EstadoDelLimite {
    return { error: { valor: error } };
  }

  componentDidCatch(error: unknown) {
    if (error instanceof FalloDeLaBase) this.props.alFallar(error.original);
  }

  render() {
    if (this.state.error === null) return this.props.children;
    if (this.state.error.valor instanceof FalloDeLaBase) return null;
    throw this.state.error.valor;
  }
}

/**
 * Lo que se hace cada vez que la base se abre: borrar de la caché los archivos
 * de los datos, que llevan todo sin cifrar, quitar la pantalla de rescate si
 * estaba y avisar de que ya hay algo que ver, para que la raíz quite la de
 * carga. Va en un efecto de un componente que el SQLiteProvider solo pinta con
 * la base abierta, y no en su onInit: un fallo de la caché ahí sacaría la
 * pantalla de rescate con la base sana.
 */
function AlAbrirLaBase({ alAbrir }: { alAbrir: () => void }): null {
  useEffect(() => {
    borrarArchivosDeLosDatos();
    alAbrir();
  }, [alAbrir]);
  return null;
}

/**
 * Abre la base con ese nombre, la prepara con «preparar» y, con la base lista,
 * pinta lo de dentro. Si falla, enseña la pantalla de rescate, y desde ella se
 * puede volver a intentar: se monta un SQLiteProvider nuevo, con la pantalla
 * encima hasta que la base se abre o vuelve a fallar. La conexión del intento
 * que falló se queda como la deja expo-sqlite.
 */
export function BaseConRescate({
  nombre,
  preparar,
  alEnsenar,
  children,
}: {
  nombre: string;
  /** El onInit del SQLiteProvider: tiene que ser siempre la misma función. */
  preparar: (db: SQLiteDatabase) => Promise<void>;
  /**
   * Cada vez que ya hay algo que ver: lo de dentro, con la base abierta, o la
   * pantalla de rescate. Hasta entonces no se pinta nada. Tiene que ser siempre
   * la misma función.
   */
  alEnsenar: () => void;
  children: ReactNode;
}) {
  // Cuántas veces se ha vuelto a intentar. Es la key del límite, para que cada intento tenga su
  // SQLiteProvider nuevo, y el número del fallo que llega de él.
  const [intento, setIntento] = useState(0);
  const [fallo, setFallo] = useState<FalloRecibido | null>(null);
  const [reintentando, setReintentando] = useState(false);

  const alAbrir = useCallback(() => {
    setFallo(null);
    setReintentando(false);
    alEnsenar();
  }, [alEnsenar]);
  useEffect(() => {
    if (fallo !== null) alEnsenar();
  }, [fallo, alEnsenar]);

  // Cuando la base se abre después de volver a intentarlo, la pantalla de rescate se quita, y con
  // ella el botón que tenía el foco: el lector de pantalla oye que ya está, en vez de nada.
  const habiaFallo = useRef(false);
  useEffect(() => {
    if (fallo !== null) {
      habiaFallo.current = true;
    } else if (habiaFallo.current) {
      habiaFallo.current = false;
      AccessibilityInfo.announceForAccessibility(YA_ABIERTA);
    }
  }, [fallo]);

  const alFallar = (error: unknown, enElIntento: number) => {
    // El caso se calcula una sola vez, ahora, con el sitio libre de ahora.
    const caso = casoDelFallo(error, { faltaSitio: faltaSitio() });
    // Hasta saber si hay datos que guardar, la pantalla no sale, o se queda la del fallo
    // anterior, con «Volviendo a intentarlo»: así no cambia su párrafo después de salir.
    void hayDatosQueGuardar()
      .catch(() => true)
      .then((hayDatos) => {
        setFallo({
          error,
          caso,
          hayDatos,
          intento: enElIntento,
          // La primera vez que sale la pantalla no hay ningún dedo encima: no hay espera.
          desde: enElIntento === 0 ? Number.NEGATIVE_INFINITY : performance.now(),
        });
        setReintentando(false);
      });
  };

  const reintentar = () => {
    setIntento((n) => n + 1);
    setReintentando(true);
  };

  return (
    <>
      {(fallo === null || reintentando) && (
        <LimiteDeLaBase key={intento} alFallar={(error) => alFallar(error, intento)}>
          <SQLiteProvider databaseName={nombre} onInit={preparar} onError={lanzarFalloDeLaBase}>
            <AlAbrirLaBase alAbrir={alAbrir} />
            {children}
          </SQLiteProvider>
        </LimiteDeLaBase>
      )}
      {/* Encima de todo, y otra vez con cada fallo nuevo. */}
      {fallo !== null && (
        <PantallaDeRescate key={fallo.intento} fallo={fallo} reintentando={reintentando} alReintentar={reintentar} />
      )}
    </>
  );
}
