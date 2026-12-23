import { act, fireEvent, within } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import * as SplashScreen from 'expo-splash-screen';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import Historial from '@/app/(pestanas)/historial';
import Pestanas from '@/app/(pestanas)/_layout';
import Inicio from '@/app/(pestanas)/index';
import * as Raiz from '@/app/_layout';
import { compartir, compartirArchivoDelRescate } from '@/copias/archivos';
import { prepararBaseDelMovil } from '@/datos/movil';
import { BaseMasNueva } from '@/datos/preparar';
import {
  archivosQueSePuedenCompartir,
  borrarArchivosDeLosDatos,
  faltaSitio,
  hayDatosQueGuardar,
  prepararArchivoDeLosDatos,
  SinDatosQueGuardar,
} from '@/datos/rescate';
import type { BaseDePrueba } from '@/pruebas/baseDePrueba';
import { abrirBasePreparada } from '@/pruebas/datos';
import { FalloDeLaBase } from '@/rescate/BaseConRescate';
import { PALETAS, sombraDelBotonPrincipal } from '@/tema/colores';

// La pantalla de rescate en la app de verdad: la raíz, BaseConRescate y el
// SQLiteProvider de expo-sqlite, con su módulo nativo simulado. Abrir la base
// va bien salvo que una prueba diga otra cosa, y su preparación, el onInit, es
// un simulacro que falla cuando hace falta. Con la base abierta, las pantallas
// leen la base de prueba, como en las demás pruebas de pantallas. Lo que lee y
// copia la base para el rescate, y la hoja de compartir, van simulados: sus
// pruebas están en src/datos/__tests__/rescate.test.ts y en src/copias.

let mockBase: BaseDePrueba;
/** El módulo nativo de expo-sqlite: abrir es un jest.fn, que recibe la ruta de la base. */
const mockNativo = { abrir: jest.fn<Promise<void>, [string]>() };
// Por su ruta: expo-sqlite no deja importar sus ficheros de dentro por el nombre del paquete.
jest.mock('../../node_modules/expo-sqlite/build/ExpoSQLite', () => ({
  __esModule: true,
  default: {
    defaultDatabaseDirectory: '/datos/SQLite',
    ensureDatabasePathExistsAsync: () => Promise.resolve(),
    NativeDatabase: class {
      ruta: string;
      constructor(ruta: string) {
        this.ruta = ruta;
      }
      initAsync() {
        return mockNativo.abrir(this.ruta);
      }
      closeAsync() {
        return Promise.resolve();
      }
    },
  },
}));
// Sin las herramientas de desarrollo de expo-sqlite, que en desarrollo se conectan al ordenador.
jest.mock('../../node_modules/expo-sqlite/build/SQLiteDevToolsClient', () => ({
  registerDatabaseForDevToolsAsync: () => Promise.resolve(),
  unregisterDatabaseForDevToolsAsync: () => Promise.resolve(),
}));
// Las pantallas leen la base de prueba, pero antes pasan por el useSQLiteContext de verdad, que
// lanza si no tienen encima un SQLiteProvider con la base ya abierta: así, una pantalla que se
// pintara fuera de él hace fallar la prueba, como haría fallar la app.
jest.mock('expo-sqlite', () => {
  const real = jest.requireActual<typeof import('expo-sqlite')>('expo-sqlite');
  return {
    ...real,
    useSQLiteContext: () => {
      real.useSQLiteContext();
      return mockBase;
    },
  };
});
jest.mock('@/datos/movil', () => {
  const { generadorDeIds } = jest.requireActual('@/pruebas/datos');
  return {
    nuevoId: generadorDeIds(),
    prepararBaseDelMovil: jest.fn(),
    VERSION_DE_LA_APP: '1.0.0',
    NOMBRE_DE_LA_BASE: 'quimera-pruebas.db',
  };
});
jest.mock('@/datos/rescate', () => ({
  ...jest.requireActual('@/datos/rescate'),
  archivosQueSePuedenCompartir: jest.fn(),
  borrarArchivosDeLosDatos: jest.fn(),
  faltaSitio: jest.fn(),
  hayDatosQueGuardar: jest.fn(),
  prepararArchivoDeLosDatos: jest.fn(),
}));
jest.mock('@/copias/archivos', () => ({
  ...jest.requireActual('@/copias/archivos'),
  compartir: jest.fn(),
  compartirArchivoDelRescate: jest.fn(),
}));
// jest-expo cambia LogBox por un simulacro que no hace nada; este, además, apunta lo que se le pide callar.
jest.mock('react-native/Libraries/LogBox/LogBox', () => ({
  __esModule: true,
  default: { ignoreLogs: jest.fn(), ignoreAllLogs: jest.fn(), install: jest.fn(), uninstall: jest.fn() },
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
let mockMargenes = { top: 0, left: 0, right: 0, bottom: 0 };
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => mockMargenes,
}));

const RUTAS = {
  _layout: Raiz,
  '(pestanas)/_layout': Pestanas,
  '(pestanas)/index': Inicio,
  '(pestanas)/historial': Historial,
};

const LEMA = 'Tus entrenos, en tu móvil.';
const TITULOS = {
  otro: 'Quimera no puede abrir tus datos',
  masNueva: 'Tus datos son de una Quimera más nueva',
  sinSitio: 'El móvil no tiene sitio para abrir tus datos',
  danada: 'El archivo de tus datos está dañado',
};
const PARRAFOS = {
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
const PARRAFO_SIN_DATOS = 'Si el fallo es de Quimera, una versión nueva lo arreglará.';
const PARRAFO_SIN_DATOS_NI_SITIO = 'Libera espacio y, después, toca «Volver a intentarlo».';
/** El párrafo del archivo con cualquier otro fallo y con la base más nueva. */
const DEL_ARCHIVO =
  'Por si acaso, guarda el archivo de tus datos donde solo lo veas tú, como tu Drive o tu correo: lleva todos tus ' +
  'entrenos.';
/** El párrafo del archivo con la base dañada. */
const DEL_ARCHIVO_DANADA =
  'Guarda el archivo de tus datos donde solo lo veas tú, como tu Drive o tu correo: con él quizá se puedan ' +
  'recuperar tus entrenos.';
const SIN_DATOS = 'En este móvil no hay datos de Quimera que guardar.';
const SIN_SITIO_PARA_EL_ARCHIVO = 'No hay sitio para preparar el archivo. Libera espacio y prueba otra vez.';
const SIN_OTRA_FORMA =
  'Quimera no ha podido preparar el archivo de tus datos, y en este móvil no puede guardarlos de otra forma. ' +
  'Prueba otra vez más tarde.';
const VAN_EN_UNO =
  'Quimera no ha podido preparar el archivo de tus datos, pero puede guardarlos tal cual: van en un solo archivo.';
const VAN_EN_DOS =
  'Quimera no ha podido juntar tus datos en un archivo: van en dos. Guárdalos en el mismo sitio y sin cambiarles ' +
  'el nombre.';
const FALTA_EL_SEGUNDO =
  'Falta el segundo archivo: sin él pueden faltar muchos de tus entrenos, incluso todos. Guárdalo donde el primero.';
const SIN_HOJA = 'Quimera no ha podido abrir la hoja para guardar el archivo. Prueba otra vez.';
const SIGUE_SIN_PODER = 'Quimera sigue sin poder abrir tus datos.';
const YA_ABIERTA = 'Quimera ya ha abierto tus datos.';
const PARA_ARREGLARLO = 'Para que se arregle, manda una captura de esta pantalla a quien te pasó Quimera.';
/** Lo que los botones no responden después de un cambio, en milisegundos. */
const ESPERA_TRAS_CAMBIAR = 500;

/** Los errores de cada caso, como los da expo-sqlite al fallar una sentencia. */
const deExpo = (sqlite: string) =>
  new Error(`Call to function 'NativeStatement.runAsync' has been rejected.\n→ Caused by: ${sqlite}`);
const SIN_SITIO = deExpo('Error code 13: database or disk is full');
const DANADA = deExpo('Error code 11: database disk image is malformed');
const OTRO = new Error('Las migraciones dejan claves foráneas rotas.');

const URI_DEL_ARCHIVO = 'file:///cache/rescate/rescate-quimera-2026-11-29-2151.db';
const PRINCIPAL = { uri: 'file:///datos/SQLite/quimera-pruebas.db', tamano: 86016 };
const WAL = { uri: 'file:///datos/SQLite/quimera-pruebas.db-wal', tamano: 4152 };

const espias: jest.SpyInstance[] = [];
/**
 * Espía algo y lo quita después de la prueba. Empieza sin llamadas: jest.spyOn
 * sobre algo que ya es un jest.fn, como lo de AccessibilityInfo, devuelve ese
 * mismo jest.fn, con lo que le hayan llamado las pruebas de antes.
 */
const espiar = <T extends jest.SpyInstance>(espia: T): T => {
  espia.mockClear();
  espias.push(espia);
  return espia;
};
const dejarPasar = (ms = 2000) => act(() => jest.advanceTimersByTimeAsync(ms));
/** Como el texto que se ve: con los saltos de línea y los espacios seguidos hechos uno. */
const comoSeVe = (texto: string) => texto.replace(/\s+/g, ' ').trim();

/** Una promesa que la prueba resuelve o rechaza cuando quiere. */
function aplazada<T = void>() {
  let resolver: (valor: T) => void = () => undefined;
  let rechazar: (error: unknown) => void = () => undefined;
  const promesa = new Promise<T>((si, no) => {
    resolver = si;
    rechazar = no;
  });
  return { promesa, resolver, rechazar };
}

const boton = (nombre: string) => screen.getByRole('button', { name: nombre });
/** Los botones de la pantalla, en orden. */
const botones = () =>
  screen.getAllByRole('button').map((uno) => (uno.props as { accessibilityLabel?: string }).accessibilityLabel);

/** Lo que distingue la clase de un botón, como en tus-datos.test.tsx. */
const claseDe = (nombre: string) => {
  const { backgroundColor, borderColor, minHeight, boxShadow } = StyleSheet.flatten(boton(nombre).props.style);
  const texto = within(boton(nombre)).getByText(/./);
  return { backgroundColor, borderColor, minHeight, boxShadow, color: StyleSheet.flatten(texto.props.style).color };
};
const { primario, bordeControl, sobrePrimario, texto: tinta } = PALETAS.claro;
const CLASES = {
  principal: {
    backgroundColor: primario,
    borderColor: primario,
    minHeight: 56,
    boxShadow: sombraDelBotonPrincipal(PALETAS.claro),
    color: sobrePrimario,
  },
  secundario: { backgroundColor: 'transparent', borderColor: bordeControl, minHeight: 52, boxShadow: undefined, color: tinta },
};

/** Abre la app con la preparación de la base fallando con este error, y espera a la pantalla de rescate. */
async function abrirConFallo(error: unknown) {
  jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(error);
  await renderRouter(RUTAS, { initialUrl: '/' });
  await screen.findByTestId('pantalla-de-rescate');
}

/** Pulsa un botón cuando ya responde, pasado el tiempo que espera después de cada cambio. */
async function pulsar(nombre: string) {
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(boton(nombre));
}

/** Lo que llega a console.error y no es el aviso de React por el fallo de la base. */
const erroresInesperados: unknown[][] = [];
/** Lo que una prueba espera ver en console.error, además del fallo de la base. */
let errorEsperado: (args: unknown[]) => boolean = () => false;

describe('La pantalla de rescate', () => {
  let anuncios: jest.SpyInstance;
  beforeEach(async () => {
    mockBase?.cerrar();
    mockBase = await abrirBasePreparada();
    mockMargenes = { top: 0, left: 0, right: 0, bottom: 0 };
    mockNativo.abrir.mockReset().mockResolvedValue(undefined);
    jest.mocked(prepararBaseDelMovil).mockReset().mockResolvedValue(undefined);
    jest.mocked(hayDatosQueGuardar).mockReset().mockResolvedValue(true);
    jest.mocked(faltaSitio).mockReset().mockReturnValue(false);
    jest.mocked(archivosQueSePuedenCompartir).mockReset().mockReturnValue([]);
    jest.mocked(prepararArchivoDeLosDatos).mockReset().mockResolvedValue(URI_DEL_ARCHIVO);
    jest.mocked(borrarArchivosDeLosDatos).mockReset();
    jest.mocked(compartirArchivoDelRescate).mockReset().mockResolvedValue(undefined);
    jest.mocked(compartir).mockReset();
    jest.mocked(SplashScreen.hideAsync).mockReset().mockResolvedValue(undefined);
    // React avisa por console.error de cada error que recoge un límite de errores: el del
    // fallo de la base se calla, y cualquier otro hace fallar la prueba.
    erroresInesperados.length = 0;
    errorEsperado = () => false;
    espiar(jest.spyOn(console, 'error')).mockImplementation((...args: unknown[]) => {
      if (!args.some((uno) => uno instanceof FalloDeLaBase) && !errorEsperado(args)) erroresInesperados.push(args);
    });
    anuncios = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
  });
  afterEach(() => {
    jest.useRealTimers();
    espias.forEach((espia) => espia.mockRestore());
    espias.length = 0;
    // La pantalla de rescate no usa nunca la hoja de las copias, con su tipo de JSON.
    expect(compartir).not.toHaveBeenCalled();
    expect(erroresInesperados).toEqual([]);
  });
  afterAll(() => mockBase.cerrar());

  /** Lo último que se ha anunciado al lector de pantalla. */
  const anunciado = () => anuncios.mock.calls.at(-1)?.[0];

  describe('cuándo sale', () => {
    it('con la base abierta y preparada, no sale: la app abre y borra de la caché los archivos de los datos', async () => {
      await renderRouter(RUTAS, { initialUrl: '/' });
      expect(await screen.findByText(LEMA)).toBeOnTheScreen();
      expect(screen.queryByTestId('pantalla-de-rescate')).toBeNull();
      // Abre la base de NOMBRE_DE_LA_BASE, en la carpeta de siempre, y la prepara.
      expect(mockNativo.abrir).toHaveBeenCalledWith('/datos/SQLite/quimera-pruebas.db');
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(1);
      expect(borrarArchivosDeLosDatos).toHaveBeenCalledTimes(1);
      expect(borrarArchivosDeLosDatos).toHaveBeenCalledWith();
      await dejarPasar();
      expect(borrarArchivosDeLosDatos).toHaveBeenCalledTimes(1);
      // Sin rescate antes, no hay nada que anunciar.
      expect(anuncios.mock.calls.map(([texto]) => texto)).not.toContain(YA_ABIERTA);
    });

    it('si la base no se puede preparar, sale en vez de la app, sin borrar nada de la caché', async () => {
      await abrirConFallo(OTRO);
      expect(screen.getByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      await dejarPasar();
      expect(screen.queryByText(LEMA)).toBeNull();
      expect(borrarArchivosDeLosDatos).not.toHaveBeenCalled();
      expect(hayDatosQueGuardar).toHaveBeenCalledTimes(1);
    });

    it('no sale hasta saber si hay datos que guardar, para que su párrafo no cambie después', async () => {
      const hayDatos = aplazada<boolean>();
      jest.mocked(hayDatosQueGuardar).mockReturnValueOnce(hayDatos.promesa);
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      await renderRouter(RUTAS, { initialUrl: '/' });
      await dejarPasar();
      expect(screen.queryByTestId('pantalla-de-rescate')).toBeNull();
      expect(screen.queryByText(LEMA)).toBeNull();
      await act(async () => hayDatos.resolver(false));
      expect(await screen.findByText(PARRAFO_SIN_DATOS)).toBeOnTheScreen();
    });

    it('la pantalla de carga se queda hasta que la base está abierta y preparada, con Inicio ya pintado', async () => {
      const abierta = aplazada();
      const preparada = aplazada();
      mockNativo.abrir.mockReturnValueOnce(abierta.promesa);
      jest.mocked(prepararBaseDelMovil).mockReturnValueOnce(preparada.promesa);
      const conInicio: boolean[] = [];
      jest.mocked(SplashScreen.hideAsync).mockImplementation(async () => {
        conInicio.push(screen.queryByText(LEMA) !== null);
      });
      await renderRouter(RUTAS, { initialUrl: '/' });
      await dejarPasar();
      expect(prepararBaseDelMovil).not.toHaveBeenCalled();
      await act(async () => abierta.resolver());
      await dejarPasar();
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(1);
      expect(conInicio).toEqual([]);
      await act(async () => preparada.resolver());
      await dejarPasar();
      expect(conInicio).toEqual([true]);
    });

    it('la pantalla de carga se queda también hasta que sale la de rescate', async () => {
      const hayDatos = aplazada<boolean>();
      jest.mocked(hayDatosQueGuardar).mockReturnValueOnce(hayDatos.promesa);
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      const conElRescate: boolean[] = [];
      jest.mocked(SplashScreen.hideAsync).mockImplementation(async () => {
        conElRescate.push(screen.queryByTestId('pantalla-de-rescate') !== null);
      });
      await renderRouter(RUTAS, { initialUrl: '/' });
      await dejarPasar();
      expect(hayDatosQueGuardar).toHaveBeenCalledTimes(1);
      expect(conElRescate).toEqual([]);
      await act(async () => hayDatos.resolver(true));
      await dejarPasar();
      expect(conElRescate).toEqual([true]);
    });

    it('si la base no se puede abrir, antes de prepararla, también', async () => {
      mockNativo.abrir.mockRejectedValueOnce(new Error('Could not open database'));
      await renderRouter(RUTAS, { initialUrl: '/' });
      expect(await screen.findByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      expect(prepararBaseDelMovil).not.toHaveBeenCalled();
      expect(screen.getByText('Error: Could not open database')).toBeOnTheScreen();
    });

    it('respeta los márgenes del sistema: arriba y a los lados, fuera de la lista; abajo, al final de ella', async () => {
      mockMargenes = { top: 30, left: 5, right: 7, bottom: 34 };
      await abrirConFallo(OTRO);
      // Fuera de la lista, para que al desplazarla nada pase por debajo de la barra de estado.
      expect(StyleSheet.flatten(screen.getByTestId('pantalla-de-rescate').props.style)).toMatchObject({
        // Ocupa toda la pantalla, encima de la app, y la lista se desplaza dentro de ella.
        ...StyleSheet.absoluteFill,
        paddingTop: 30,
        paddingLeft: 5,
        paddingRight: 7,
      });
      expect(StyleSheet.flatten(screen.getByTestId('lista-del-rescate').props.contentContainerStyle)).toMatchObject({
        paddingTop: 24,
        paddingBottom: 34 + 32,
        paddingHorizontal: 20,
      });
    });

    it('en desarrollo, la ventana de errores de React Native no tapa la pantalla con el fallo de la base, y con los demás sí', () => {
      // LogBox calla un aviso si su mensaje lleva uno de los textos que se le pasan, o si cumple
      // una de sus expresiones regulares, que le pasan otras librerías. Mira el mensaje del error
      // sin su nombre delante (originalMessage, en ExceptionsManager.js y en parseLogBoxLog.js).
      const { ignoreLogs } = jest.requireMock<{ default: { ignoreLogs: jest.Mock } }>(
        'react-native/Libraries/LogBox/LogBox',
      ).default;
      const patrones = ignoreLogs.mock.calls.flatMap(([lista]) => lista as (string | RegExp)[]);
      const callado = (mensaje: string) =>
        patrones.some((patron) => (typeof patron === 'string' ? mensaje.includes(patron) : patron.test(mensaje)));
      expect(callado(new FalloDeLaBase(OTRO).message)).toBe(true);
      // Los demás siguen saliendo, también los de expo-sqlite fuera de abrir la base.
      expect(callado(OTRO.message)).toBe(false);
      expect(callado(SIN_SITIO.message)).toBe(false);
    });

    it('en la terminal del servidor de desarrollo, que solo escribe el mensaje, el fallo lleva el error de la base', () => {
      const error = new Error('No se pudo preparar la base.', { cause: SIN_SITIO });
      expect(new FalloDeLaBase(error).message).toBe(
        `La base no se ha podido abrir o preparar.\n${String(error)}\n${String(SIN_SITIO)}`,
      );
    });
  });

  describe('los cuatro casos', () => {
    it('cualquier otro fallo: el archivo es lo principal, y volver a intentarlo va después', async () => {
      await abrirConFallo(OTRO);
      expect(screen.getByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      expect(screen.getByText(PARRAFOS.otro)).toBeOnTheScreen();
      expect(screen.getByText(DEL_ARCHIVO)).toBeOnTheScreen();
      expect(botones()).toEqual(['Guardar el archivo de tus datos', 'Volver a intentarlo']);
      expect(claseDe('Guardar el archivo de tus datos')).toEqual(CLASES.principal);
      expect(claseDe('Volver a intentarlo')).toEqual(CLASES.secundario);
      expect(screen.queryByText(SIGUE_SIN_PODER)).toBeNull();
    });

    it('la base de una Quimera más nueva: pide actualizar, y volver a intentarlo no sirve', async () => {
      await abrirConFallo(new BaseMasNueva(2, 1));
      expect(screen.getByRole('header', { name: TITULOS.masNueva })).toBeOnTheScreen();
      expect(screen.getByText(PARRAFOS.masNueva)).toBeOnTheScreen();
      expect(screen.getByText(DEL_ARCHIVO)).toBeOnTheScreen();
      expect(botones()).toEqual(['Guardar el archivo de tus datos']);
      expect(claseDe('Guardar el archivo de tus datos')).toEqual(CLASES.principal);
    });

    it('el móvil sin sitio: volver a intentarlo va primero; el archivo, después y sin su párrafo', async () => {
      await abrirConFallo(SIN_SITIO);
      expect(screen.getByRole('header', { name: TITULOS.sinSitio })).toBeOnTheScreen();
      expect(screen.getByText(PARRAFOS.sinSitio)).toBeOnTheScreen();
      // Ninguno de los dos párrafos del archivo.
      expect(screen.queryByText(DEL_ARCHIVO)).toBeNull();
      expect(screen.queryByText(DEL_ARCHIVO_DANADA)).toBeNull();
      expect(botones()).toEqual(['Volver a intentarlo', 'Guardar el archivo de tus datos']);
      expect(claseDe('Volver a intentarlo')).toEqual(CLASES.principal);
      expect(claseDe('Guardar el archivo de tus datos')).toEqual(CLASES.secundario);
    });

    it('con menos sitio libre que lo que mide la base, otro fallo es también el móvil sin sitio', async () => {
      jest.mocked(faltaSitio).mockReturnValue(true);
      await abrirConFallo(deExpo('disk I/O error'));
      expect(screen.getByRole('header', { name: TITULOS.sinSitio })).toBeOnTheScreen();
    });

    it('el archivo de la base dañado: guardarlo, que con él quizá se recuperen, y volver a intentarlo no sirve', async () => {
      await abrirConFallo(DANADA);
      expect(screen.getByRole('header', { name: TITULOS.danada })).toBeOnTheScreen();
      expect(screen.getByText(PARRAFOS.danada)).toBeOnTheScreen();
      expect(screen.getByText(DEL_ARCHIVO_DANADA)).toBeOnTheScreen();
      expect(screen.queryByText(DEL_ARCHIVO)).toBeNull();
      expect(botones()).toEqual(['Guardar el archivo de tus datos']);
    });

    it('al final, el detalle del error tal cual, también lo que lleva dentro, y la frase de la captura', async () => {
      const error = new Error('No se pudo preparar la base.', { cause: SIN_SITIO });
      await abrirConFallo(error);
      expect(screen.getByRole('header', { name: 'Detalle del error' })).toBeOnTheScreen();
      const detalle = screen.getByText(comoSeVe(`${String(error)}\n${String(SIN_SITIO)}`));
      // Se puede seleccionar, para copiarlo.
      expect(detalle.props.selectable).toBe(true);
      expect(screen.getByText(PARA_ARREGLARLO)).toBeOnTheScreen();
      // El caso sale de lo que lleva dentro.
      expect(screen.getByRole('header', { name: TITULOS.sinSitio })).toBeOnTheScreen();
    });

    it('la base más nueva da su detalle, con sus versiones', async () => {
      await abrirConFallo(new BaseMasNueva(2, 1));
      expect(
        screen.getByText(
          'BaseMasNueva: La base es de una Quimera más nueva que esta (versión 2 de la base y 1 de la app). Actualiza Quimera.',
        ),
      ).toBeOnTheScreen();
    });
  });

  describe('sin datos que guardar', () => {
    beforeEach(() => {
      jest.mocked(hayDatosQueGuardar).mockResolvedValue(false);
    });

    it('con cualquier otro fallo, no ofrece el archivo, y el párrafo se queda con el remedio', async () => {
      await abrirConFallo(OTRO);
      expect(screen.getByText(PARRAFO_SIN_DATOS)).toBeOnTheScreen();
      expect(screen.queryByText(PARRAFOS.otro)).toBeNull();
      expect(screen.queryByText(DEL_ARCHIVO)).toBeNull();
      expect(screen.getByText(SIN_DATOS)).toBeOnTheScreen();
      expect(botones()).toEqual(['Volver a intentarlo']);
    });

    it('con el móvil sin sitio, igual, con su remedio', async () => {
      await abrirConFallo(SIN_SITIO);
      expect(screen.getByText(PARRAFO_SIN_DATOS_NI_SITIO)).toBeOnTheScreen();
      expect(screen.getByText(SIN_DATOS)).toBeOnTheScreen();
      expect(botones()).toEqual(['Volver a intentarlo']);
    });

    it.each([
      ['dañada', DANADA, PARRAFOS.danada, DEL_ARCHIVO_DANADA],
      ['de una Quimera más nueva', new BaseMasNueva(2, 1), PARRAFOS.masNueva, DEL_ARCHIVO],
    ])('con la base %s, la pantalla no cambia: esas bases tienen datos', async (_, error, parrafo, delArchivo) => {
      await abrirConFallo(error);
      expect(screen.getByText(parrafo)).toBeOnTheScreen();
      expect(screen.getByText(delArchivo)).toBeOnTheScreen();
      expect(screen.queryByText(SIN_DATOS)).toBeNull();
      expect(botones()).toEqual(['Guardar el archivo de tus datos']);
      // Si no los tuviera, lo dice al tocar el botón, y el párrafo sigue igual.
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new SinDatosQueGuardar());
      await pulsar('Guardar el archivo de tus datos');
      expect(await screen.findByText(SIN_DATOS)).toBeOnTheScreen();
      expect(anunciado()).toBe(SIN_DATOS);
      expect(screen.queryByRole('button', { name: 'Guardar el archivo de tus datos' })).toBeNull();
      expect(screen.queryByText(delArchivo)).toBeNull();
      expect(screen.getByText(parrafo)).toBeOnTheScreen();
      expect(compartirArchivoDelRescate).not.toHaveBeenCalled();
    });

    it('si no se sabía y el botón descubre que no hay datos, el párrafo pasa a quedarse con el remedio', async () => {
      // hayDatosQueGuardar da true cuando no lo puede saber.
      jest.mocked(hayDatosQueGuardar).mockResolvedValue(true);
      await abrirConFallo(OTRO);
      expect(screen.getByText(PARRAFOS.otro)).toBeOnTheScreen();
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new SinDatosQueGuardar());
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(await screen.findByText(SIN_DATOS)).toBeOnTheScreen();
      expect(screen.getByText(PARRAFO_SIN_DATOS)).toBeOnTheScreen();
      expect(screen.queryByText(PARRAFOS.otro)).toBeNull();
      expect(screen.queryByText(DEL_ARCHIVO)).toBeNull();
      expect(botones()).toEqual(['Volver a intentarlo']);
    });
  });

  describe('el archivo de tus datos', () => {
    it('lo prepara y abre la hoja de compartir con el tipo de los archivos del rescate; mientras, todo espera', async () => {
      await abrirConFallo(OTRO);
      const hoja = aplazada();
      jest.mocked(compartirArchivoDelRescate).mockReturnValueOnce(hoja.promesa);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(anunciado()).toBe('Preparando el archivo');
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(1);
      expect(jest.mocked(prepararArchivoDeLosDatos).mock.calls[0][0]).toBeInstanceOf(Date);
      expect(compartirArchivoDelRescate).toHaveBeenCalledWith(URI_DEL_ARCHIVO);
      // Mientras la hoja está abierta, ni otro archivo ni volver a intentarlo.
      expect(boton('Preparando el archivo')).toBeDisabled();
      expect(boton('Volver a intentarlo')).toBeDisabled();
      // El párrafo del archivo sigue mientras tanto.
      expect(screen.getByText(DEL_ARCHIVO)).toBeOnTheScreen();
      await act(async () => hoja.resolver());
      expect(boton('Guardar el archivo de tus datos')).toBeEnabled();
      expect(boton('Volver a intentarlo')).toBeEnabled();
      // Recién cerrada la hoja, no responde: el dedo puede estar encima.
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await dejarPasar(100);
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(1);
      // Se puede volver a guardar, pasado medio segundo.
      await pulsar('Guardar el archivo de tus datos');
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(2);
    });

    it('si no se hace, guarda los dos archivos de la base tal cual, uno detrás de otro, y vuelve a empezar', async () => {
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL, WAL]);
      await abrirConFallo(DANADA);
      const elBoton = boton('Guardar el archivo de tus datos');
      // Aunque falte sitio: los archivos tal cual no lo necesitan.
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(SIN_SITIO);
      await fireEvent.press(elBoton);
      expect(await screen.findByText(VAN_EN_DOS)).toBeOnTheScreen();
      expect(anunciado()).toBe(VAN_EN_DOS);
      expect(screen.queryByText(SIN_SITIO_PARA_EL_ARCHIVO)).toBeNull();
      expect(compartirArchivoDelRescate).not.toHaveBeenCalled();
      // El detalle lleva también el error del archivo.
      expect(screen.getByText(comoSeVe(`${String(DANADA)}\n\n${String(SIN_SITIO)}`))).toBeOnTheScreen();
      // El párrafo del archivo sigue: dice dónde guardarlos.
      expect(screen.getByText(DEL_ARCHIVO_DANADA)).toBeOnTheScreen();
      // El mismo botón, en el mismo sitio: el lector de pantalla no pierde el foco.
      expect(boton('Guardar el primer archivo')).toBe(elBoton);

      const primera = aplazada();
      jest.mocked(compartirArchivoDelRescate).mockReturnValueOnce(primera.promesa);
      await pulsar('Guardar el primer archivo');
      expect(compartirArchivoDelRescate).toHaveBeenLastCalledWith(PRINCIPAL.uri);
      expect(boton('Guardar el primer archivo')).toBeDisabled();
      await act(async () => primera.resolver());
      expect(screen.getByText(FALTA_EL_SEGUNDO)).toBeOnTheScreen();
      expect(anunciado()).toBe(FALTA_EL_SEGUNDO);
      expect(screen.queryByText(VAN_EN_DOS)).toBeNull();

      await pulsar('Guardar el segundo archivo');
      expect(compartirArchivoDelRescate).toHaveBeenLastCalledWith(WAL.uri);
      // La hoja no dice si se guardaron: se puede empezar otra vez.
      expect(await screen.findByText(VAN_EN_DOS)).toBeOnTheScreen();
      expect(anunciado()).toBe(VAN_EN_DOS);
      expect(boton('Guardar el primer archivo')).toBeEnabled();
      expect(compartirArchivoDelRescate).toHaveBeenCalledTimes(2);
    });

    it('con un solo archivo tal cual, lo guarda con su texto', async () => {
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL]);
      await abrirConFallo(OTRO);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new Error('disk I/O error'));
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(await screen.findByText(VAN_EN_UNO)).toBeOnTheScreen();
      expect(anunciado()).toBe(VAN_EN_UNO);
      expect(screen.getByText(comoSeVe(`${String(OTRO)}\n\nError: disk I/O error`))).toBeOnTheScreen();
      const antes = anuncios.mock.calls.length;
      await pulsar('Guardar tus datos tal cual');
      expect(compartirArchivoDelRescate).toHaveBeenCalledWith(PRINCIPAL.uri);
      await dejarPasar();
      // Con un solo archivo, al cerrarse la hoja no cambia nada: no se anuncia nada.
      expect(anuncios.mock.calls.slice(antes)).toEqual([]);
      expect(boton('Guardar tus datos tal cual')).toBeEnabled();
      expect(screen.getByText(VAN_EN_UNO)).toBeOnTheScreen();
    });

    it('sin ningún archivo tal cual, como en Expo Go de Android: sin sitio, que libere espacio; si no, que pruebe más tarde', async () => {
      await abrirConFallo(OTRO);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(SIN_SITIO);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(await screen.findByText(SIN_SITIO_PARA_EL_ARCHIVO)).toBeOnTheScreen();
      expect(anunciado()).toBe(SIN_SITIO_PARA_EL_ARCHIVO);
      expect(boton('Guardar el archivo de tus datos')).toBeEnabled();
      // El párrafo del archivo sigue, encima del aviso.
      expect(screen.getByText(DEL_ARCHIVO)).toBeOnTheScreen();
      // El detalle lleva, después del de la base y de una línea en blanco, el del archivo.
      expect(screen.getByText(comoSeVe(`${String(OTRO)}\n\n${String(SIN_SITIO)}`)).props.children).toBe(
        `${String(OTRO)}\n\n${String(SIN_SITIO)}`,
      );
      // El título no cambia: es el caso de la base.
      expect(screen.getByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();

      // Sin sitio también si, con el archivo a medias ya borrado, queda menos sitio que lo que mide la base.
      jest.mocked(faltaSitio).mockReturnValue(true);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new Error('disk I/O error'));
      await pulsar('Guardar el archivo de tus datos');
      await dejarPasar();
      expect(screen.getByText(SIN_SITIO_PARA_EL_ARCHIVO)).toBeOnTheScreen();

      jest.mocked(faltaSitio).mockReturnValue(false);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new Error('disk I/O error'));
      await pulsar('Guardar el archivo de tus datos');
      expect(await screen.findByText(SIN_OTRA_FORMA)).toBeOnTheScreen();
      expect(anunciado()).toBe(SIN_OTRA_FORMA);
      expect(screen.queryByText(SIN_SITIO_PARA_EL_ARCHIVO)).toBeNull();
      expect(screen.getByText(comoSeVe(`${String(OTRO)}\n\nError: disk I/O error`))).toBeOnTheScreen();

      // Al salir bien, el aviso se va.
      await pulsar('Guardar el archivo de tus datos');
      await dejarPasar();
      expect(screen.queryByText(SIN_OTRA_FORMA)).toBeNull();
      expect(screen.getByText(String(OTRO))).toBeOnTheScreen();
      expect(compartirArchivoDelRescate).toHaveBeenCalledWith(URI_DEL_ARCHIVO);
    });

    it('si el archivo se hace pero la hoja no se abre, lo dice, sin archivos tal cual ni sitio, y deja probar otra vez', async () => {
      // Con archivos tal cual, que irían por la misma hoja, y con poco sitio, que gasta el propio archivo.
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL, WAL]);
      jest.mocked(faltaSitio).mockReturnValue(true);
      await abrirConFallo(OTRO);
      jest.mocked(compartirArchivoDelRescate).mockRejectedValueOnce(new Error('No se pudo compartir.'));
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(await screen.findByText(SIN_HOJA)).toBeOnTheScreen();
      expect(anunciado()).toBe(SIN_HOJA);
      expect(screen.queryByText(VAN_EN_DOS)).toBeNull();
      expect(screen.queryByText(SIN_SITIO_PARA_EL_ARCHIVO)).toBeNull();
      expect(screen.getByText(comoSeVe(`${String(OTRO)}\n\nError: No se pudo compartir.`))).toBeOnTheScreen();
      expect(compartirArchivoDelRescate).toHaveBeenCalledWith(URI_DEL_ARCHIVO);
      // Recién fallada la hoja, no responde: el dedo puede estar encima.
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await dejarPasar(100);
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(1);
      await pulsar('Guardar el archivo de tus datos');
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(2);
      await dejarPasar();
      expect(screen.queryByText(SIN_HOJA)).toBeNull();
    });

    it('si falla la hoja de un archivo tal cual, lo dice, con su detalle, y vuelve al archivo de tus datos', async () => {
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL]);
      await abrirConFallo(OTRO);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new Error('disk I/O error'));
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await screen.findByText(VAN_EN_UNO);
      jest.mocked(compartirArchivoDelRescate).mockRejectedValueOnce(new Error('No se pudo compartir.'));
      await pulsar('Guardar tus datos tal cual');
      expect(await screen.findByText(SIN_OTRA_FORMA)).toBeOnTheScreen();
      expect(anunciado()).toBe(SIN_OTRA_FORMA);
      expect(boton('Guardar el archivo de tus datos')).toBeEnabled();
      // El detalle sigue con el error del archivo de tus datos, y debajo, el de la hoja.
      const detalle = `${String(OTRO)}\n\nError: disk I/O error\n\nError: No se pudo compartir.`;
      expect(screen.getByText(comoSeVe(detalle)).props.children).toBe(detalle);
      // El botón ha cambiado bajo el dedo: no responde hasta pasado medio segundo.
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await dejarPasar(100);
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(1);
      await pulsar('Guardar el archivo de tus datos');
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(2);
      await dejarPasar();
    });

    it('el caso se calcula una sola vez por fallo: aunque el archivo gaste el sitio libre, el título no cambia', async () => {
      await abrirConFallo(OTRO);
      expect(faltaSitio).toHaveBeenCalledTimes(1);
      jest.mocked(faltaSitio).mockReturnValue(true);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await dejarPasar();
      expect(screen.getByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      expect(botones()).toEqual(['Guardar el archivo de tus datos', 'Volver a intentarlo']);
      expect(faltaSitio).toHaveBeenCalledTimes(1);
    });
  });

  describe('volver a intentarlo', () => {
    it('monta un SQLiteProvider nuevo con la pantalla encima; si abre, sale la app y se borran los archivos de los datos', async () => {
      await abrirConFallo(SIN_SITIO);
      const intento = aplazada();
      jest.mocked(prepararBaseDelMovil).mockReturnValueOnce(intento.promesa);
      await fireEvent.press(boton('Volver a intentarlo'));
      expect(anunciado()).toBe('Volviendo a intentarlo');
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(2);
      expect(mockNativo.abrir).toHaveBeenCalledTimes(2);
      // Mientras, la pantalla sigue, y no se puede hacer nada más.
      expect(boton('Volviendo a intentarlo')).toBeDisabled();
      expect(boton('Guardar el archivo de tus datos')).toBeDisabled();
      expect(screen.getByRole('header', { name: TITULOS.sinSitio })).toBeOnTheScreen();
      await act(async () => intento.resolver());
      expect(await screen.findByText(LEMA)).toBeOnTheScreen();
      expect(screen.queryByTestId('pantalla-de-rescate')).toBeNull();
      expect(borrarArchivosDeLosDatos).toHaveBeenCalledTimes(1);
      // El botón que tenía el foco se ha ido con la pantalla: el lector de pantalla oye que ya está.
      expect(anunciado()).toBe(YA_ABIERTA);
    });

    it('si vuelve a fallar, la pantalla del fallo anterior sigue, volviendo a intentarlo, hasta saber si hay datos', async () => {
      await abrirConFallo(SIN_SITIO);
      const hayDatos = aplazada<boolean>();
      jest.mocked(hayDatosQueGuardar).mockReturnValueOnce(hayDatos.promesa);
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      await fireEvent.press(boton('Volver a intentarlo'));
      await dejarPasar();
      expect(boton('Volviendo a intentarlo')).toBeDisabled();
      expect(boton('Guardar el archivo de tus datos')).toBeDisabled();
      expect(screen.getByRole('header', { name: TITULOS.sinSitio })).toBeOnTheScreen();
      await act(async () => hayDatos.resolver(true));
      expect(await screen.findByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      expect(screen.getByText(SIGUE_SIN_PODER)).toBeOnTheScreen();
      expect(anuncios.mock.calls.map(([texto]) => texto)).not.toContain(YA_ABIERTA);
    });

    it('si vuelve a fallar, lo dice debajo del título y lo anuncia, con el caso del fallo nuevo', async () => {
      await abrirConFallo(SIN_SITIO);
      const intento = aplazada();
      jest.mocked(prepararBaseDelMovil).mockReturnValueOnce(intento.promesa);
      await fireEvent.press(boton('Volver a intentarlo'));
      await act(async () => intento.rechazar(OTRO));
      expect(await screen.findByText(SIGUE_SIN_PODER)).toBeOnTheScreen();
      expect(anunciado()).toBe(`${SIGUE_SIN_PODER} ${TITULOS.otro}`);
      expect(screen.getByRole('header', { name: TITULOS.otro })).toBeOnTheScreen();
      expect(botones()).toEqual(['Guardar el archivo de tus datos', 'Volver a intentarlo']);
      expect(screen.getByText(String(OTRO))).toBeOnTheScreen();
      expect(hayDatosQueGuardar).toHaveBeenCalledTimes(2);
      expect(faltaSitio).toHaveBeenCalledTimes(2);

      // Mientras lo intenta otra vez, el aviso se quita.
      const otro = aplazada();
      jest.mocked(prepararBaseDelMovil).mockReturnValueOnce(otro.promesa);
      await pulsar('Volver a intentarlo');
      expect(screen.queryByText(SIGUE_SIN_PODER)).toBeNull();
      await act(async () => otro.rechazar(DANADA));
      // Con la base dañada, ya no se ofrece volver a intentarlo.
      expect(await screen.findByRole('header', { name: TITULOS.danada })).toBeOnTheScreen();
      expect(screen.getByText(SIGUE_SIN_PODER)).toBeOnTheScreen();
      expect(botones()).toEqual(['Guardar el archivo de tus datos']);
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(3);
      expect(borrarArchivosDeLosDatos).not.toHaveBeenCalled();
    });

    it('con un fallo nuevo, lo que hacía con el archivo empieza de cero', async () => {
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL, WAL]);
      await abrirConFallo(OTRO);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(DANADA);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await pulsar('Guardar el primer archivo');
      expect(await screen.findByText(FALTA_EL_SEGUNDO)).toBeOnTheScreen();
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      await pulsar('Volver a intentarlo');
      expect(await screen.findByText(SIGUE_SIN_PODER)).toBeOnTheScreen();
      expect(screen.queryByText(FALTA_EL_SEGUNDO)).toBeNull();
      expect(boton('Guardar el archivo de tus datos')).toBeEnabled();
    });

    it('mientras se prepara el archivo, no se puede volver a intentar', async () => {
      await abrirConFallo(OTRO);
      const archivo = aplazada<string>();
      jest.mocked(prepararArchivoDeLosDatos).mockReturnValueOnce(archivo.promesa);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      expect(boton('Volver a intentarlo')).toBeDisabled();
      await act(async () => archivo.resolver(URI_DEL_ARCHIVO));
      await dejarPasar();
      expect(boton('Volver a intentarlo')).toBeEnabled();
    });
  });

  describe('los botones, sin dobles toques', () => {
    it('después de volver a fallar, volver a intentarlo no responde durante medio segundo', async () => {
      await abrirConFallo(OTRO);
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      // Al aparecer la pantalla por primera vez responde enseguida: no hay ningún dedo encima.
      await fireEvent.press(boton('Volver a intentarlo'));
      expect(await screen.findByText(SIGUE_SIN_PODER)).toBeOnTheScreen();
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(2);
      await fireEvent.press(boton('Volver a intentarlo'));
      // Tampoco casi medio segundo después: findByText deja pasar como mucho 50 ms desde el cambio.
      await dejarPasar(ESPERA_TRAS_CAMBIAR - 60);
      await fireEvent.press(boton('Volver a intentarlo'));
      await dejarPasar(0);
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(2);
      await pulsar('Volver a intentarlo');
      expect(await screen.findByText(LEMA)).toBeOnTheScreen();
      expect(prepararBaseDelMovil).toHaveBeenCalledTimes(3);
    });

    it('el botón del archivo tampoco, después de fallar', async () => {
      await abrirConFallo(OTRO);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(new Error('disk I/O error'));
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await screen.findByText(SIN_OTRA_FORMA);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await dejarPasar(100);
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(1);
      await pulsar('Guardar el archivo de tus datos');
      expect(prepararArchivoDeLosDatos).toHaveBeenCalledTimes(2);
    });

    it('el botón del archivo tampoco, cuando cambia lo que guarda', async () => {
      jest.mocked(archivosQueSePuedenCompartir).mockReturnValue([PRINCIPAL, WAL]);
      await abrirConFallo(DANADA);
      jest.mocked(prepararArchivoDeLosDatos).mockRejectedValueOnce(DANADA);
      await fireEvent.press(boton('Guardar el archivo de tus datos'));
      await screen.findByText(VAN_EN_DOS);
      await fireEvent.press(boton('Guardar el primer archivo'));
      await dejarPasar(100);
      expect(compartirArchivoDelRescate).not.toHaveBeenCalled();
      await pulsar('Guardar el primer archivo');
      expect(compartirArchivoDelRescate).toHaveBeenCalledTimes(1);
      await dejarPasar(0);
      await fireEvent.press(boton('Guardar el segundo archivo'));
      await dejarPasar(100);
      expect(compartirArchivoDelRescate).toHaveBeenCalledTimes(1);
    });
  });

  describe('con el lector de pantalla', () => {
    // Se cuentan con .length: si falla, toHaveLength imprimiría entero el Text del título, con su fibra de React.
    it('al aparecer, el foco pasa al título, después de pintarlo', async () => {
      const foco = espiar(jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent'));
      await abrirConFallo(DANADA);
      // Todavía no: espera a que se pinte.
      expect(foco.mock.calls.filter(([, suceso]) => suceso === 'focus').length).toBe(0);
      await dejarPasar();
      const ultimo = foco.mock.calls.findLast(([, suceso]) => suceso === 'focus');
      expect((ultimo?.[0] as { props?: { children?: unknown } } | undefined)?.props?.children).toBe(TITULOS.danada);
      // Sin ningún anuncio: el foco ya lee el título, y los dos a la vez se pisarían.
      expect(anuncios).not.toHaveBeenCalled();
    });

    it('si vuelve a fallar, no lleva el foco al título: lo dice el anuncio, y los dos a la vez se pisarían', async () => {
      const foco = espiar(jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent'));
      await abrirConFallo(OTRO);
      await dejarPasar();
      expect(foco.mock.calls.filter(([, suceso]) => suceso === 'focus').length).toBe(1);
      jest.mocked(prepararBaseDelMovil).mockRejectedValueOnce(OTRO);
      await fireEvent.press(boton('Volver a intentarlo'));
      await screen.findByText(SIGUE_SIN_PODER);
      await dejarPasar();
      expect(foco.mock.calls.filter(([, suceso]) => suceso === 'focus').length).toBe(1);
      expect(anunciado()).toBe(`${SIGUE_SIN_PODER} ${TITULOS.otro}`);
    });
  });

  // La última: el error deja la raíz desmontada.
  describe('los demás errores', () => {
    it('un fallo de otra pantalla no saca el rescate: sigue hacia arriba, como siempre', async () => {
      const PantallaQueFalla = () => {
        throw new Error('Fallo de una pantalla');
      };
      errorEsperado = (args) => args.some((uno) => uno instanceof Error && uno.message === 'Fallo de una pantalla');
      // Llega hasta la prueba, como llegaría a la pantalla roja o cerraría la app.
      await expect(
        renderRouter({ ...RUTAS, '(pestanas)/index': PantallaQueFalla }, { initialUrl: '/' }),
      ).rejects.toThrow('Fallo de una pantalla');
      // Y el rescate no lo ha tomado por un fallo de la base.
      expect(hayDatosQueGuardar).not.toHaveBeenCalled();
      expect(faltaSitio).not.toHaveBeenCalled();
    });
  });
});
