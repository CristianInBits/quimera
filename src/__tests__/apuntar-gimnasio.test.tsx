import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen, testRouter } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  Alert,
  AppState,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  useColorScheme,
} from 'react-native';

import Historial from '@/app/(pestanas)/historial';
import Pestanas from '@/app/(pestanas)/_layout';
import Inicio from '@/app/(pestanas)/index';
import Raiz from '@/app/_layout';
import Apuntar from '@/app/apuntar';
import ApuntarGimnasio from '@/app/apuntar/gimnasio';
import PaginaDeDisciplina from '@/app/disciplina/[disciplina]';
import { SEGUNDOS_PARA_DESHACER } from '@/componentes/AvisoDeshacer';
import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';
import { p, puertaDe } from '@/datos/base';
import * as entrenos from '@/datos/entrenos';
import { guardarEntrenoEn } from '@/datos/entrenos';
import { fechaLocal } from '@/datos/fechas';
import type { BaseDePrueba } from '@/pruebas/baseDePrueba';
import { T0, abrirBasePreparada, generadorDeIds, gimnasioConCalentamiento } from '@/pruebas/datos';
import { PALETAS, coloresDelCursor } from '@/tema/colores';

// La pantalla de verdad sobre la base de prueba: la base que daría
// expo-sqlite es la de node:sqlite, y los identificadores salen del generador
// de las pruebas. Todo lo demás es el código de la app.
//
// renderRouter pone los temporizadores falsos de Jest: el borrador (400 ms) y
// la base de prueba, que cede el turno con setImmediate, solo avanzan cuando
// se deja pasar el tiempo. Por eso, antes de comprobar que algo NO ha pasado,
// se deja pasar: si no, la comprobación no podría fallar.
let mockBase: BaseDePrueba;
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: unknown }) => children,
  useSQLiteContext: () => mockBase,
}));
// La escala de la letra del sistema: 2, la que da Jest, salvo donde una prueba diga otra.
let mockEscala = 2;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));
// Lo que tapa abajo el sistema: nada, como da expo-router en las pruebas, salvo donde una prueba diga otra cosa.
let mockAbajo = 0;
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockAbajo }),
}));
jest.mock('@/datos/movil', () => {
  const { generadorDeIds } = jest.requireActual('@/pruebas/datos');
  return { nuevoId: generadorDeIds(), prepararBaseDelMovil: async () => undefined, NOMBRE_DE_LA_BASE: 'quimera.db' };
});

const RUTAS = {
  _layout: Raiz,
  '(pestanas)/_layout': Pestanas,
  '(pestanas)/index': Inicio,
  '(pestanas)/historial': Historial,
  'apuntar/index': Apuntar,
  'disciplina/[disciplina]': PaginaDeDisciplina,
  'apuntar/gimnasio': ApuntarGimnasio,
};

// Los espías de cada prueba, que se quitan al acabar. jest.restoreAllMocks no
// sirve: quitaría también los que pone expo-router para sus pruebas.
const espias: jest.SpyInstance[] = [];
const espiar = <T extends jest.SpyInstance>(espia: T): T => {
  espias.push(espia);
  return espia;
};

const dejarPasar = (ms = 2000) => act(() => jest.advanceTimersByTimeAsync(ms));
const borrador = () =>
  mockBase.mirar<{ valor: string }>("SELECT valor FROM ajuste WHERE clave = 'local.borrador.gimnasio'");
const enElBorrador = () => JSON.parse(borrador()[0].valor);
const guardados = () => mockBase.mirar<{ n: number }>('SELECT COUNT(*) AS n FROM entreno')[0].n;

/** Lo que deja libre el final del editor, por debajo de Descartar. */
const final = () => StyleSheet.flatten(screen.getByTestId('editor').props.contentContainerStyle).paddingBottom;

/**
 * Desplaza la lista del editor, de 800 de alto, hasta que su borde de arriba
 * quede en «hasta», con un contenido de «de» de alto.
 */
const desplazar = ({ hasta, de }: { hasta: number; de: number }) =>
  fireEvent.scroll(screen.getByTestId('editor'), {
    nativeEvent: {
      contentOffset: { x: 0, y: hasta },
      contentSize: { width: 390, height: de },
      layoutMeasurement: { width: 390, height: 800 },
    },
  });

/** Lo que la pantalla de arriba de la pila le pasa a la cabecera nativa como título. */
function tituloDeLaPila() {
  const titulos: unknown[] = [];
  const recorrer = (nodo: ReturnType<typeof screen.getByText>) => {
    if (nodo.type === 'RNSScreenStackHeaderConfig') titulos.push(nodo.props.title);
    for (const hijo of nodo.children) if (typeof hijo !== 'string') recorrer(hijo);
  };
  if (screen.root !== null) recorrer(screen.root);
  return titulos.at(-1);
}

/** Abre la app en Inicio y llega al editor como en el móvil: Apuntar un entreno, Gimnasio, Lista. */
async function abrirElEditor() {
  const app = await renderRouter(RUTAS, { initialUrl: '/' });
  await fireEvent.press(await screen.findByText('Apuntar un entreno'));
  await tocarAlSalir('Gimnasio');
  await tocarAlSalir(/^Lista\./);
  await screen.findByText('Añadir ejercicio');
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  return app;
}

/**
 * Toca algo por su texto, como lo haría una persona, que antes lo ve: nada hace
 * caso durante el medio segundo de después de salir, de cambiar los ejercicios o
 * de cerrarse el selector.
 */
async function tocar(texto: string | RegExp) {
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(screen.getByText(texto));
}

/** Lo mismo, por lo que dice el lector de pantalla. */
async function tocarEtiqueta(etiqueta: string | RegExp) {
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(screen.getByLabelText(etiqueta));
}

/** Lo mismo, en una pantalla que todavía se está abriendo. */
async function tocarAlSalir(etiqueta: string | RegExp) {
  await screen.findByLabelText(etiqueta);
  await tocarEtiqueta(etiqueta);
}

async function anadir(grupo: string | null, ejercicio: string) {
  await tocar('Añadir ejercicio');
  if (grupo !== null) await tocar(grupo);
  await tocar(ejercicio);
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
}

/** Añade un press banca y apunta 60 kg por 8 en su primera serie. */
async function apuntarUnPress() {
  await anadir(null, 'Press banca');
  await fireEvent.changeText(await screen.findByLabelText('Peso (kg)'), '60');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
}

/**
 * Entrena un press banca: apunta 60 kg por 8 en su primera serie, toca
 * «Entrenar», marca estas series y vuelve a la lista. Lo último que se toca es
 * «Lista»: el entreno sigue en marcha.
 */
async function entrenarUnPress(series = 1) {
  await apuntarUnPress();
  await tocar('Entrenar');
  for (let i = 0; i < series; i += 1) {
    if (i > 0) await tocar('Empezar otra serie');
    await tocar('Serie hecha');
  }
  // Los avisos de las marcas se van, para mirar los de cada prueba.
  await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
  await fireEvent.press(screen.getByText('Lista'));
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
}

/** El momento de ahora hace unos días, o dentro de unos días con un número negativo; con una hora, a esa hora en punto. */
function hace(dias: number, hora?: [number, number]): Date {
  const cuando = new Date();
  cuando.setDate(cuando.getDate() - dias);
  if (hora !== undefined) cuando.setHours(...hora, 0, 0);
  return cuando;
}

/** Deja pasar el tiempo hasta las 12:34 de mañana, sin volver a abrir nada: lejos de medianoche, y con un minuto de margen. */
async function hastaMananaAMediodia() {
  await dejarPasar(hace(-1, [12, 34]).getTime() - Date.now());
}

/** La app vuelve a primer plano, como al desbloquear el móvil: se lo dice a todo lo que escucha a AppState, que en Jest está simulado. */
const volverALaApp = () => act(async () => jest.mocked(AppState.addEventListener).mock.calls.forEach(([, oyente]) => oyente('active')));

/** Toca «Cambiar el día» o «Cambiar la hora» y elige en el diálogo de Android, que aquí contesta enseguida. */
async function elegirEnElDialogo(boton: 'Cambiar el día' | 'Cambiar la hora', elegido: Date) {
  const android = jest.replaceProperty(Platform, 'OS', 'android');
  const dialogo = jest
    .spyOn(DateTimePickerAndroid, 'open')
    .mockImplementation(({ onValueChange }) =>
      onValueChange?.({ nativeEvent: { timestamp: elegido.getTime(), utcOffset: 0 } }, elegido),
    );
  try {
    await fireEvent.press(screen.getByText(boton));
    expect(dialogo).toHaveBeenCalledTimes(1);
  } finally {
    dialogo.mockRestore();
    android.restore();
  }
}

describe('Apuntar un entreno de gimnasio', () => {
  // Cada base se cierra al empezar la prueba siguiente, y no al acabar la
  // suya: la limpieza de la biblioteca de pruebas desmonta la pantalla después
  // de este afterEach, y al desmontarse el editor todavía escribe su borrador.
  beforeEach(async () => {
    mockBase?.cerrar();
    mockBase = await abrirBasePreparada();
  });
  afterEach(() => {
    mockEscala = 2;
    mockAbajo = 0;
    jest.mocked(useColorScheme).mockReturnValue('light');
    jest.useRealTimers();
    espias.forEach((espia) => espia.mockRestore());
    espias.length = 0;
  });
  afterAll(() => mockBase.cerrar());

  it('guarda el entreno en la base, quita el borrador y vuelve a Inicio', async () => {
    const app = await abrirElEditor();
    await apuntarUnPress();
    await waitFor(() => expect(borrador()).toHaveLength(1));
    await fireEvent.press(screen.getByLabelText('7, duro'));
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await fireEvent.press(screen.getByText('Guardar'));

    await waitFor(() => expect(app.getPathname()).toBe('/'));
    await dejarPasar();
    expect(
      mockBase.mirar(
        `SELECT e.disciplina, e.duracion_ms, e.esfuerzo, s.ejercicio_id, s.peso_g, s.repeticiones
         FROM entreno AS e JOIN bloque AS b ON b.entreno_id = e.id JOIN serie AS s ON s.bloque_id = b.id`,
      ),
    ).toEqual([
      { disciplina: 'gimnasio', duracion_ms: 2_700_000, esfuerzo: 7, ejercicio_id: 'press-banca', peso_g: 60_000, repeticiones: 8 },
    ]);
    expect(borrador()).toEqual([]);
    // Inicio, que ya estaba montado, vuelve a leer la carga: 45 minutos por esfuerzo 7.
    expect(await screen.findByLabelText('Carga de esta semana: 315')).toBeOnTheScreen();
  });

  it('dice lo que falta antes de guardar, y no guarda nada', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await fireEvent.press(screen.getByText('Guardar'));
    await dejarPasar();

    expect(screen.getByText('Falta el esfuerzo, del 1 al 10.')).toBeOnTheScreen();
    expect(screen.getByText('Falta la duración, en minutos.')).toBeOnTheScreen();
    expect(guardados()).toBe(0);
  });

  it('al salir enseguida, lo último tecleado llega igual al borrador', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(enElBorrador().bloques[0].vueltas[0].series[0]).toMatchObject({ peso: '60', repeticiones: '8' });
  });

  it('al descartar un entreno retomado, se vuelve a la página de Gimnasio, y ni ella ni Apuntar dicen ya que hay uno a medias', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    const app = await abrirElEditor();
    await apuntarUnPress();
    await dejarPasar();
    // Vuelve hasta Apuntar, que ya dice que hay uno a medias, y lo retoma.
    await testRouter.back('/disciplina/gimnasio');
    await testRouter.back('/apuntar');
    await tocarAlSalir('Gimnasio, tienes uno a medias');
    await tocarAlSalir('Ver la lista');
    await screen.findByText('60 kg × 8');
    await tocar('Descartar este entreno');
    const botones = alerta.mock.calls[alerta.mock.calls.length - 1][2] ?? [];
    await act(async () => botones.find((b) => b.text === 'Descartar')?.onPress?.());
    await dejarPasar();
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
    // Las dos vuelven a leer el borrador al enfocarse: ya no hay ninguno.
    expect(await screen.findByRole('button', { name: /^Lista\./ })).toBeOnTheScreen();
    expect(screen.queryByText('Tienes uno a medias')).toBeNull();
    await testRouter.back('/apuntar');
    expect(await screen.findByRole('button', { name: 'Gimnasio' })).toBeOnTheScreen();
    expect(screen.queryByText('Tienes uno a medias: sigue donde lo dejaste')).toBeNull();
  });

  it('al volver al editor, el borrador sigue ahí', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir('Ver la lista');
    expect(await screen.findByText('60 kg × 8')).toBeOnTheScreen();
  });

  it('descartar pide confirmación: con Cancelar no borra nada, y con Descartar borra y sale', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    const app = await abrirElEditor();
    await apuntarUnPress();
    await dejarPasar();

    await fireEvent.press(screen.getByText('Descartar este entreno'));
    const botones = () => alerta.mock.calls[alerta.mock.calls.length - 1][2] ?? [];
    await act(async () => botones().find((b) => b.text === 'Cancelar')?.onPress?.());
    await dejarPasar();
    expect(borrador()).toHaveLength(1);

    await fireEvent.press(screen.getByText('Descartar este entreno'));
    await act(async () => botones().find((b) => b.text === 'Descartar')?.onPress?.());
    await dejarPasar();
    expect(borrador()).toEqual([]);
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
  });

  it('descartar justo después de teclear no deja borrador', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    await abrirElEditor();
    await apuntarUnPress();
    await fireEvent.press(screen.getByText('Descartar este entreno'));
    const botones = alerta.mock.calls[0][2] ?? [];
    await act(async () => botones.find((b) => b.text === 'Descartar')?.onPress?.());
    await dejarPasar();
    expect(borrador()).toEqual([]);
  });

  it('si guardar falla, lo tecleado justo antes se queda en el borrador', async () => {
    espiar(jest.spyOn(entrenos, 'guardarEntrenoEn')).mockRejectedValueOnce(new Error('disco lleno'));
    await abrirElEditor();
    await apuntarUnPress();
    await fireEvent.press(screen.getByLabelText('7, duro'));
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await fireEvent.press(screen.getByText('Guardar'));
    await dejarPasar();

    expect(screen.getByText(/No se pudo guardar el entreno/)).toBeOnTheScreen();
    expect(enElBorrador()).toMatchObject({ esfuerzo: 7, minutos: '45' });
    expect(guardados()).toBe(0);
  });

  it('el día y la hora elegidos antes de apuntar nada se quedan, y el entreno se guarda con ellos', async () => {
    const app = await abrirElEditor();
    const ayer = fechaLocal(hace(1));
    await elegirEnElDialogo('Cambiar el día', hace(1));
    await elegirEnElDialogo('Cambiar la hora', hace(0, [7, 30]));
    expect(screen.getByText('Ayer, 07:30')).toBeOnTheScreen();
    await apuntarUnPress();
    expect(screen.getByText('Ayer, 07:30')).toBeOnTheScreen();
    await dejarPasar();
    // El borrador recuerda que es de un día ya pasado: es para apuntarlo, no para entrenarlo.
    expect(enElBorrador()).toMatchObject({ fecha: ayer, deOtroDia: true, horaElegida: expect.any(Number) });
    await fireEvent.press(screen.getByLabelText('7, duro'));
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await fireEvent.press(screen.getByText('Guardar'));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT fecha, hora FROM entreno')).toEqual([{ fecha: ayer, hora: '07:30' }]);
  });

  it('con elegir solo el día basta, también al empezar por la carrera en cinta, y al volver sigue ahí', async () => {
    await abrirElEditor();
    await elegirEnElDialogo('Cambiar el día', hace(1));
    await fireEvent.press(screen.getByLabelText('Añadir una carrera en cinta, como el calentamiento'));
    expect(screen.getByText(/^Ayer, [0-9]{2}:[0-9]{2}$/)).toBeOnTheScreen();
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir('Ver la lista');
    expect(await screen.findByText(/^Ayer, [0-9]{2}:[0-9]{2}$/)).toBeOnTheScreen();
  });

  it('la hora elegida antes de apuntar nada se queda, sin cambiar el día', async () => {
    await abrirElEditor();
    await elegirEnElDialogo('Cambiar la hora', hace(0, [7, 30]));
    await anadir(null, 'Press banca');
    expect(screen.getByText('Hoy, 07:30')).toBeOnTheScreen();
  });

  it('el día elegido sigue al volver al entreno a medias, quitar lo único que había y apuntar otra cosa', async () => {
    await abrirElEditor();
    await elegirEnElDialogo('Cambiar el día', hace(1));
    await apuntarUnPress();
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir('Ver la lista');
    await screen.findByText('60 kg × 8');
    await tocarEtiqueta('Quitar Press banca');
    await anadir('Core', 'Plancha');
    expect(screen.getByText(/^Ayer, [0-9]{2}:[0-9]{2}$/)).toBeOnTheScreen();
  });

  it.each([
    ['un ejercicio', () => anadir(null, 'Press banca')],
    ['la carrera en cinta', () => fireEvent.press(screen.getByLabelText('Añadir una carrera en cinta, como el calentamiento'))],
  ])('un editor que se quedó vacío desde ayer empieza hoy y ahora al añadir %s', async (_que, anadirAlgo) => {
    await abrirElEditor();
    await hastaMananaAMediodia();
    expect(screen.getByText(/^Ayer, /)).toBeOnTheScreen();
    await anadirAlgo();
    expect(screen.getByText('Hoy, 12:34')).toBeOnTheScreen();
  });

  it('al volver a la app, un editor que se quedó vacío desde ayer se pone al día, y elegir la hora deja el día de hoy', async () => {
    await abrirElEditor();
    await hastaMananaAMediodia();
    expect(screen.getByText(/^Ayer, /)).toBeOnTheScreen();
    await volverALaApp();
    expect(screen.getByText('Hoy, 12:34')).toBeOnTheScreen();
    // Y cada vez que se vuelve, también en el mismo día.
    await dejarPasar(60 * 60_000);
    await volverALaApp();
    expect(screen.getByText('Hoy, 13:34')).toBeOnTheScreen();
    await elegirEnElDialogo('Cambiar la hora', hace(0, [7, 30]));
    await anadir(null, 'Press banca');
    expect(screen.getByText('Hoy, 07:30')).toBeOnTheScreen();
    // Verlo no es apuntar nada: sin ejercicios no habría borrador, y con uno es el de hoy.
    await dejarPasar();
    expect(enElBorrador()).toMatchObject({ fecha: fechaLocal(new Date()), hora: '07:30' });
  });

  it('al volver a la app no cambia lo elegido ni un entreno con algo apuntado', async () => {
    await abrirElEditor();
    await elegirEnElDialogo('Cambiar el día', hace(1));
    await elegirEnElDialogo('Cambiar la hora', hace(0, [7, 30]));
    await volverALaApp();
    expect(screen.getByText('Ayer, 07:30')).toBeOnTheScreen();
    // Y uno sin nada elegido, pero con un ejercicio: el de la víspera sigue siendo de la víspera.
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir(/^Lista\./);
    await screen.findByText('Añadir ejercicio');
    await anadir(null, 'Press banca');
    await hastaMananaAMediodia();
    await volverALaApp();
    expect(screen.getByText(/^Ayer, /)).toBeOnTheScreen();
  });

  it('una plancha se apunta en segundos, sin peso ni repeticiones', async () => {
    await abrirElEditor();
    await anadir('Core', 'Plancha');
    expect(screen.queryByLabelText('Peso (kg)')).toBeNull();
    expect(screen.queryByLabelText('Repeticiones')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Subir Segundos'));
    await fireEvent.press(screen.getByLabelText('Subir Segundos'));
    expect(screen.getByLabelText('Segundos').props.value).toBe('10');
    await fireEvent.changeText(screen.getByLabelText('Segundos'), '90');
    expect(screen.getByText('1:30')).toBeOnTheScreen();
  });

  it('el peso de un ejercicio con mancuernas dice que es por mancuerna', async () => {
    await abrirElEditor();
    await anadir('Brazo', 'Curl con mancuernas');
    expect(screen.getByLabelText('Peso (kg por mancuerna)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Subir Peso (kg por mancuerna)'));
    await fireEvent.press(screen.getByLabelText('Subir Peso (kg por mancuerna)'));
    await fireEvent.press(screen.getByLabelText('Bajar Peso (kg por mancuerna)'));
    expect(screen.getByLabelText('Peso (kg por mancuerna)').props.value).toBe('2,5');
  });

  it('entrenando, la duración se mide sola, desde que se toca «Entrenar» hasta la última marca', async () => {
    const app = await abrirElEditor();
    expect(screen.getByText('Escríbela, o toca «Entrenar» y se medirá sola.')).toBeOnTheScreen();
    await apuntarUnPress();
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Empezar otra serie');
    await dejarPasar(20 * 60_000);
    await tocar('Serie hecha');
    await dejarPasar(5 * 60_000);
    await tocar('Acabar');
    await tocarEtiqueta('8, duro');
    expect(
      screen.getByText('20 minutos, desde que tocaste «Entrenar» hasta lo último que marcaste. Si no fue así, escríbelo.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Duración en minutos').props.placeholder).toBe('20');
    await tocar('Guardar');

    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT duracion_ms, esfuerzo FROM entreno')).toEqual([{ duracion_ms: 1_200_000, esfuerzo: 8 }]);
    expect(mockBase.mirar('SELECT COUNT(*) AS n FROM serie')).toEqual([{ n: 2 }]);
  });

  it('lo que se descansó después de una serie hecha se escribe al volver a abrirla, y se guarda al lado de lo previsto', async () => {
    const app = await abrirElEditor();
    await apuntarUnPress();
    // Sin hacer, la serie no pregunta por su descanso.
    expect(screen.queryByText('Descansaste después (segundos)')).toBeNull();
    await tocarEtiqueta('Quitar Press banca');
    await entrenarUnPress(2);
    await tocar('Seguir entrenando');
    await tocar('Acabar');
    await tocarEtiqueta(/^Descansos de Press banca/);
    await fireEvent.changeText(screen.getByLabelText('Descanso entre series de Press banca, en segundos'), '90');

    await tocarEtiqueta('Serie 1: 60 kg × 8, hecha');
    expect(screen.getByText('Vale lo previsto: 1:30.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Descanso después de la serie 1, en segundos'), '102');
    expect(screen.getByText('1:42')).toBeOnTheScreen();
    // Detrás de la última serie del último ejercicio no hay nada previsto.
    await tocarEtiqueta('Serie 2: 60 kg × 8, hecha');
    expect(screen.getByText('Sin medir.')).toBeOnTheScreen();
    await tocarEtiqueta('Subir Descanso después de la serie 2, en segundos');

    // Va en el borrador: al salir y volver, sigue ahí.
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir('Ver la lista');
    await screen.findByLabelText('Serie 1: 60 kg × 8, hecha');
    await tocarEtiqueta('Serie 1: 60 kg × 8, hecha');
    expect(screen.getByLabelText('Descanso después de la serie 1, en segundos').props.value).toBe('102');

    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT ronda, descanso_ms AS vale, descanso_escrito_ms AS escrito FROM serie ORDER BY ronda')).toEqual([
      { ronda: 1, vale: 102_000, escrito: 90_000 },
      { ronda: 2, vale: null, escrito: 90_000 },
    ]);
    expect(mockBase.mirar('SELECT descanso_ms AS vale, descanso_escrito_ms AS escrito FROM bloque')).toEqual([{ vale: 15_000, escrito: null }]);
  });

  it('quitar la marca se lleva lo que se descansó después, y Deshacer devuelve las dos cosas', async () => {
    await abrirElEditor();
    await entrenarUnPress();
    await fireEvent.press(screen.getByLabelText('Serie 1: 60 kg × 8, hecha'));
    await fireEvent.changeText(screen.getByLabelText('Descanso después de la serie 1, en segundos'), '102');
    await fireEvent.press(screen.getByText(/^Quitar la marca de las/));
    expect(screen.getByLabelText('Serie 1: 60 kg × 8')).toBeOnTheScreen();
    expect(screen.queryByText('Descansaste después (segundos)')).toBeNull();
    await dejarPasar();
    expect(enElBorrador().bloques[0].vueltas[0]).toMatchObject({ descansoDeVerdad: '', series: [{ hecha: null }] });

    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getByLabelText('Serie 1: 60 kg × 8, hecha')).toBeOnTheScreen();
    expect(screen.getByLabelText('Descanso después de la serie 1, en segundos').props.value).toBe('102');
  });

  it('lo que se puede deshacer cierra el teclado, que taparía el aviso; escribir, no', async () => {
    await abrirElEditor();
    await entrenarUnPress();
    const cerrarElTeclado = espiar(jest.spyOn(Keyboard, 'dismiss'));
    await fireEvent.press(screen.getByLabelText('Serie 1: 60 kg × 8, hecha'));
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '9');
    expect(cerrarElTeclado).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(/^Quitar la marca de las/));
    expect(cerrarElTeclado).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Deshacer')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Quitar esta serie'));
    expect(cerrarElTeclado).toHaveBeenCalledTimes(2);
  });

  it('dos marcas quitadas seguidas dan dos avisos: el segundo dura sus segundos enteros, y el lector de pantalla lo dice otra vez', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await entrenarUnPress(2);
    anuncio.mockClear();
    const casiTodoElAviso = (SEGUNDOS_PARA_DESHACER - 1) * 1000;
    for (const numero of [1, 2]) {
      await fireEvent.press(screen.getByLabelText(`Serie ${numero}: 60 kg × 8, hecha`));
      await fireEvent.press(screen.getByText(/^Quitar la marca de las/));
      await dejarPasar(casiTodoElAviso);
    }
    expect(screen.getByText('Marca quitada')).toBeOnTheScreen();
    expect(anuncio.mock.calls).toEqual([['Marca quitada. Se puede deshacer.'], ['Marca quitada. Se puede deshacer.']]);
    // Deshacer devuelve la última, y no la de antes.
    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getByLabelText('Serie 1: 60 kg × 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 2: 60 kg × 8, hecha')).toBeOnTheScreen();
  });

  it('una serie marcada como hecha y sin números no se queda fuera en silencio: se dice cuál es, y no se guarda nada', async () => {
    await abrirElEditor();
    await entrenarUnPress(2);
    await fireEvent.press(screen.getByLabelText('Serie 2: 60 kg × 8, hecha'));
    for (const campo of ['Peso (kg)', 'Repeticiones']) await fireEvent.changeText(screen.getByLabelText(campo), '');
    await fireEvent.press(screen.getByLabelText('7, duro'));
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await fireEvent.press(screen.getByText('Guardar'));
    await dejarPasar();
    expect(
      screen.getByText('Press banca, serie 2: está marcada como hecha, pero no tiene números. Escríbelos o quita la marca.'),
    ).toBeOnTheScreen();
    expect(guardados()).toBe(0);
  });

  it('la marca de una serie hecha se quita con su botón: la serie sigue abierta, y el lector de pantalla lo dice', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await entrenarUnPress();
    await fireEvent.press(screen.getByLabelText('Serie 1: 60 kg × 8, hecha'));
    // El simulado viene con las llamadas de antes: solo cuentan las de quitar la marca.
    anuncio.mockClear();
    await fireEvent.press(screen.getByText(/^Quitar la marca de las [0-9]{2}:[0-9]{2}$/));
    // En su sitio sale lo que se puede hacer con ella ahora.
    expect(screen.getByText('Hacer ahora')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 1: 60 kg × 8')).toBeOnTheScreen();
    expect(screen.getByTestId('panel')).toBeOnTheScreen();
    expect(anuncio.mock.calls).toEqual([['Marca quitada. Se puede deshacer.']]);
  });

  it('quitar un ejercicio se puede deshacer', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await tocarEtiqueta('Quitar Press banca');
    expect(screen.queryByText('60 kg × 8')).toBeNull();
    await tocar('Deshacer');
    expect(await screen.findByText('60 kg × 8')).toBeOnTheScreen();
  });

  it('dos ejercicios se enlazan en una superserie, se apuntan vuelta a vuelta y se guardan en un bloque', async () => {
    const app = await abrirElEditor();
    await apuntarUnPress();
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Peso (kg)'), '50');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '10');
    await tocar('Enlazar en superserie con Remo con barra');
    expect(screen.getByText('SUPERSERIE')).toBeOnTheScreen();
    expect(screen.getByText('Press banca + Remo con barra')).toBeOnTheScreen();

    await tocarEtiqueta('Añadir una vuelta a la superserie de Press banca y Remo con barra');
    await tocar('Igual que la anterior (60 kg × 8)');
    await tocarEtiqueta('Vuelta 2, Remo con barra: Sin apuntar');
    await tocar('Igual que la anterior (50 kg × 10)');
    expect(screen.getByLabelText('Vuelta 2, Remo con barra: 50 kg × 10')).toBeOnTheScreen();

    await tocarEtiqueta(/^Descansos de la superserie de Press banca y Remo con barra/);
    await fireEvent.changeText(
      screen.getByLabelText('Descanso entre vueltas de la superserie de Press banca y Remo con barra, en segundos'),
      '90',
    );
    expect(screen.getByText('1:30')).toBeOnTheScreen();

    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '30');
    await tocar('Guardar');

    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT COUNT(*) AS n FROM bloque')).toEqual([{ n: 1 }]);
    expect(
      mockBase.mirar(
        `SELECT ronda, orden, ejercicio_id, peso_g, repeticiones, descanso_ms AS vale, descanso_escrito_ms AS escrito
         FROM serie ORDER BY ronda, orden`,
      ),
    ).toEqual([
      { ronda: 1, orden: 1, ejercicio_id: 'press-banca', peso_g: 60_000, repeticiones: 8, vale: 0, escrito: 0 },
      { ronda: 1, orden: 2, ejercicio_id: 'remo-barra', peso_g: 50_000, repeticiones: 10, vale: 90_000, escrito: 90_000 },
      { ronda: 2, orden: 1, ejercicio_id: 'press-banca', peso_g: 60_000, repeticiones: 8, vale: 0, escrito: 0 },
      { ronda: 2, orden: 2, ejercicio_id: 'remo-barra', peso_g: 50_000, repeticiones: 10, vale: null, escrito: 90_000 },
    ]);
  });

  it('el mismo ejercicio con su nota se puede enlazar consigo mismo, y cada uno se nombra con su ordinal', async () => {
    const errores = espiar(jest.spyOn(console, 'error'));
    await abrirElEditor();
    await anadir('Brazo', 'Curl con mancuernas');
    // El segundo: el nombre sale ya en el editor, y el de la lista va detrás.
    await tocar('Añadir ejercicio');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    const enLaLista = await screen.findAllByText('Curl con mancuernas');
    await fireEvent.press(enLaLista[enLaLista.length - 1]);
    await tocar('Enlazar en superserie con Curl con mancuernas');
    expect(screen.getAllByText('Curl con mancuernas: peso por mancuerna')).toHaveLength(2);
    expect(screen.getByLabelText('Vuelta 1, Curl con mancuernas (el 2.º): Sin apuntar')).toBeOnTheScreen();
    // Dos notas iguales no dan claves repetidas.
    expect(errores.mock.calls.flat().join(' ')).not.toMatch(/same key/);
  });

  it('una superserie se separa en sus dos ejercicios sin perder lo apuntado', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');
    await tocar('Enlazar en superserie con Remo con barra');
    await tocarEtiqueta('Separar la superserie de Press banca y Remo con barra');
    expect(screen.queryByText('SUPERSERIE')).toBeNull();
    expect(screen.getByLabelText('Serie 1: 60 kg × 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 1: 10 reps')).toBeOnTheScreen();
    expect(screen.getByText('Enlazar en superserie con Remo con barra')).toBeOnTheScreen();
  });

  it('la carrera en cinta se apunta con su distancia y sus minutos, y se guarda como un bloque de carrera', async () => {
    const app = await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await tocarEtiqueta('Subir Distancia de la carrera en cinta, en kilómetros');
    await tocarEtiqueta('Subir Distancia de la carrera en cinta, en kilómetros');
    expect(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros').props.value).toBe('1');
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2,35');
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta, en minutos'), '12');
    await apuntarUnPress();
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');

    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT orden, metros_corridos, tiempo_ms FROM bloque ORDER BY orden')).toEqual([
      { orden: 1, metros_corridos: 2350, tiempo_ms: 720_000 },
      { orden: 2, metros_corridos: null, tiempo_ms: null },
    ]);
  });

  it('una carrera sin distancia no se guarda, y lo dice', async () => {
    await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta, en minutos'), '10');
    await tocarEtiqueta('3, suave');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '15');
    await tocar('Guardar');
    await dejarPasar();
    expect(screen.getByText('Carrera en cinta: falta la distancia.')).toBeOnTheScreen();
    expect(guardados()).toBe(0);
  });

  it('el descanso antes del siguiente se apunta en la carrera y en un ejercicio, y el último bloque no lo enseña', async () => {
    const app = await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2');
    // Sola, la carrera es el último bloque: no tiene descansos que apuntar.
    expect(screen.queryByLabelText(/^Descansos de la carrera en cinta/)).toBeNull();

    await anadir(null, 'Press banca');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '8');
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');

    await tocarEtiqueta(/^Descansos de la carrera en cinta/);
    await fireEvent.changeText(screen.getByLabelText('Descanso después de la carrera en cinta, en segundos'), '120');
    expect(screen.getByLabelText('Descansos de la carrera en cinta: 2:00 antes del siguiente')).toBeOnTheScreen();

    await tocarEtiqueta(/^Descansos de Press banca/);
    await fireEvent.changeText(screen.getByLabelText('Descanso después de Press banca, en segundos'), '0');
    expect(screen.getByLabelText('Descansos de Press banca: sin parar antes del siguiente')).toBeOnTheScreen();

    // El remo es el último: tiene el descanso entre series, pero no el de después.
    await tocarEtiqueta(/^Descansos de Remo con barra/);
    await tocarEtiqueta('Subir Descanso entre series de Remo con barra, en segundos');
    await tocarEtiqueta('Subir Descanso entre series de Remo con barra, en segundos');
    expect(screen.getByLabelText('Descanso entre series de Remo con barra, en segundos').props.value).toBe('30');
    expect(screen.queryByLabelText('Descanso después de Remo con barra, en segundos')).toBeNull();

    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockBase.mirar('SELECT orden, descanso_ms, descanso_escrito_ms FROM bloque ORDER BY orden')).toEqual([
      { orden: 1, descanso_ms: 120_000, descanso_escrito_ms: 120_000 },
      { orden: 2, descanso_ms: 0, descanso_escrito_ms: 0 },
      { orden: 3, descanso_ms: null, descanso_escrito_ms: null },
    ]);
    // El remo tiene una sola serie: su descanso entre series solo queda escrito.
    expect(mockBase.mirar("SELECT descanso_ms, descanso_escrito_ms FROM serie WHERE ejercicio_id = 'remo-barra'")).toEqual([
      { descanso_ms: null, descanso_escrito_ms: 30_000 },
    ]);
  });

  it('un borrador con una superserie y sus descansos se vuelve a abrir igual', async () => {
    await abrirElEditor();
    await anadir(null, 'Press banca');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '8');
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');
    await tocar('Enlazar en superserie con Remo con barra');
    await tocarEtiqueta(/^Descansos de la superserie de Press banca y Remo con barra/);
    await fireEvent.changeText(
      screen.getByLabelText('Descanso entre vueltas de la superserie de Press banca y Remo con barra, en segundos'),
      '90',
    );
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await tocarAlSalir('Ver la lista');
    expect(await screen.findByText('SUPERSERIE')).toBeOnTheScreen();
    expect(screen.getByLabelText('Descansos de la superserie de Press banca y Remo con barra: 1:30 entre vueltas')).toBeOnTheScreen();
    expect(screen.queryByText(/no sabe leer/)).toBeNull();
  });

  it('enlazar en superserie se puede deshacer, y todo vuelve como estaba', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');
    await tocarEtiqueta(/^Descansos de Press banca/);
    await fireEvent.changeText(screen.getByLabelText('Descanso después de Press banca, en segundos'), '120');
    await tocar('Enlazar en superserie con Remo con barra');
    expect(screen.getByText('SUPERSERIE')).toBeOnTheScreen();
    await tocar('Deshacer');
    expect(screen.queryByText('SUPERSERIE')).toBeNull();
    expect(screen.getByLabelText('Descansos de Press banca: 2:00 antes del siguiente')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 1: 10 reps')).toBeOnTheScreen();
  });

  it('quitar la carrera se puede deshacer, y quitar una vuelta de una superserie quita solo esa vuelta', async () => {
    await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2');
    await tocarEtiqueta('Quitar la carrera en cinta');
    expect(screen.queryByLabelText('Distancia de la carrera en cinta, en kilómetros')).toBeNull();
    await tocar('Deshacer');
    expect(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros').props.value).toBe('2');

    await anadir(null, 'Press banca');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '8');
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');
    await tocar('Enlazar en superserie con Remo con barra');
    await tocarEtiqueta('Añadir una vuelta a la superserie de Press banca y Remo con barra');
    await tocar('Quitar la vuelta 2');
    expect(screen.queryByLabelText(/^Vuelta 2,/)).toBeNull();
    expect(screen.getByLabelText('Vuelta 1, Press banca: 8 reps')).toBeOnTheScreen();
    expect(screen.getByText('SUPERSERIE')).toBeOnTheScreen();
  });

  it('enlazar no mueve ni quita la carrera de delante ni el ejercicio de detrás', async () => {
    const app = await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2');
    await anadir(null, 'Press banca');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '8');
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.changeText(await screen.findByLabelText('Repeticiones'), '10');
    await anadir('Core', 'Plancha');
    await fireEvent.changeText(await screen.findByLabelText('Segundos'), '60');
    await tocar('Enlazar en superserie con Remo con barra');
    await tocarEtiqueta(/^Separar la superserie/);
    await tocar('Enlazar en superserie con Remo con barra');

    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(
      mockBase.mirar(
        `SELECT b.orden, b.metros_corridos AS metros, group_concat(s.ejercicio_id, '+') AS ejercicios
         FROM bloque AS b LEFT JOIN serie AS s ON s.bloque_id = b.id GROUP BY b.id ORDER BY b.orden`,
      ),
    ).toEqual([
      { orden: 1, metros: 2000, ejercicios: null },
      { orden: 2, metros: null, ejercicios: expect.stringMatching(/^(press-banca\+remo-barra|remo-barra\+press-banca)$/) },
      { orden: 3, metros: null, ejercicios: 'plancha' },
    ]);
  });

  it('en Apuntar, cada disciplina sale con su mascota: el rinoceronte junto al gimnasio y las demás junto a las suyas', async () => {
    await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    await screen.findByLabelText('Hyrox, pronto');
    // Las mascotas son decorativas: el lector de pantalla las salta, y la prueba las busca igual.
    const dibujoDe = (nombre: string | RegExp) =>
      within(screen.getByRole('button', { name: nombre })).getByTestId('mascota', { includeHiddenElements: true }).props
        .source.testUri;
    expect(dibujoDe(/^Gimnasio/)).toMatch(/rinoceronte\.png$/);
    expect(dibujoDe('Hyrox, pronto')).toMatch(/tigre\.png$/);
    expect(dibujoDe('Calistenia, pronto')).toMatch(/gorila\.png$/);
    expect(dibujoDe('Carrera, pronto')).toMatch(/galgo\.png$/);
    expect(dibujoDe('Natación, pronto')).toMatch(/foca\.png$/);
  });

  it('en el editor, el rinoceronte cambia con el esfuerzo', async () => {
    await renderRouter(RUTAS, { initialUrl: '/apuntar/gimnasio' });
    await screen.findByText('Añadir ejercicio');
    // El dibujo va sobre su escenario, que el lector de pantalla salta: al lado está la cifra.
    const dibujo = () => screen.getByTestId('mascota', { includeHiddenElements: true }).props.source.testUri;
    expect(dibujo()).toMatch(/rinoceronte\.png$/);
    await tocarEtiqueta('7, duro');
    expect(dibujo()).toMatch(/rinoceronte-4\.png$/);
    await tocarEtiqueta('10, máximo');
    expect(dibujo()).toMatch(/rinoceronte-5\.png$/);
  });

  it('un borrador del editor anterior se abre igual, sin perder nada', async () => {
    const deLaForma1 = {
      formato: 1,
      id: '019a6e8c-0000-7000-8000-000000000001',
      selloLeido: null,
      fecha: '2026-11-09',
      hora: '10:00',
      bloques: [
        {
          id: '019a6e8c-0000-7000-8000-000000000002',
          ejercicioId: 'press-banca',
          series: [{ id: '019a6e8c-0000-7000-8000-000000000003', repeticiones: '8', peso: '60', segundos: '', hecha: null }],
        },
      ],
      minutos: '',
      esfuerzo: null,
      notas: '',
    };
    await mockBase.runAsync(
      'INSERT INTO ajuste (clave, valor, modificado) VALUES (:clave, :valor, :modificado)',
      p({ clave: 'local.borrador.gimnasio', valor: JSON.stringify(deLaForma1), modificado: T0 }),
    );
    await renderRouter(RUTAS, { initialUrl: '/apuntar/gimnasio' });
    expect(await screen.findByText('60 kg × 8')).toBeOnTheScreen();
    expect(screen.queryByText(/no sabe leer/)).toBeNull();
  });

  it('la serie abierta se distingue de las demás: va en el fondo de lo elegido y con el borde del color de las acciones', async () => {
    await abrirElEditor();
    await anadir(null, 'Press banca');
    expect(await screen.findByTestId('serie-abierta')).toHaveStyle({
      backgroundColor: PALETAS.claro.tintePrimario,
      borderColor: PALETAS.claro.primario,
      borderWidth: 2,
    });
  });

  it('las tarjetas van juntas, a 8 del día y entre sí, con los botones de añadir debajo, y sin ejercicios no dejan hueco', async () => {
    await abrirElEditor();
    expect(screen.queryByTestId('bloques')).toBeNull();
    await anadir(null, 'Press banca');
    await anadir('Espalda', 'Remo con barra');
    const bloques = await screen.findByTestId('bloques');
    expect(bloques).toHaveStyle({ marginTop: 8, gap: 8 });
    expect(within(bloques).getAllByTestId('bloque')).toHaveLength(2);
    // «Añadir ejercicio» y «Carrera en cinta» van juntos, como pareja, a 12 de la última tarjeta.
    const anadirAlgo = screen.getByTestId('anadir');
    expect(anadirAlgo).toHaveStyle({ marginTop: 12, gap: 4 });
    expect(within(anadirAlgo).getByText('Añadir ejercicio')).toBeOnTheScreen();
    expect(within(anadirAlgo).getByLabelText('Añadir una carrera en cinta, como el calentamiento')).toBeOnTheScreen();
    // Los tres van juntos, en este orden, en una caja sin hueco propio: el de la pantalla, de 16, no les llega.
    const lista = screen.getByTestId('lista');
    expect(StyleSheet.flatten(lista.props.style)?.gap ?? 0).toBe(0);
    const [dia, ...resto] = lista.children as (typeof lista)[];
    expect(within(dia).getByText('Cambiar el día')).toBeOnTheScreen();
    expect(resto.map((hijo) => hijo.props.testID)).toEqual(['bloques', 'anadir']);
  });

  it('arriba, el día va en negrita y un poco hacia dentro, y la pantalla empieza cerca de la cabecera', async () => {
    await abrirElEditor();
    expect(StyleSheet.flatten(screen.getByText(/^Hoy/).props.style)).toMatchObject({ fontWeight: '600', marginLeft: 4 });
    expect(StyleSheet.flatten(screen.getByTestId('editor').props.contentContainerStyle)).toMatchObject({
      padding: 16,
      paddingTop: 8,
    });
  });

  it('la cabecera lleva la marca del gimnasio delante del título, en la de la cabecera', async () => {
    await abrirElEditor();
    const titulo = screen.getByRole('header', { name: 'Gimnasio' });
    const [marca, texto] = (titulo.parent as typeof titulo).children as (typeof titulo)[];
    expect(marca.props.testID).toBe('marca-de-disciplina');
    expect(marca).toHaveStyle({ minWidth: 32, minHeight: 32, padding: 6, borderRadius: 10 });
    expect(texto.props.children).toBe('Gimnasio');
  });

  it('en el iPhone, la pila recibe el título, que hace falta para volver, y no se anuncia', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    // El simulado viene con las llamadas de las pruebas de antes: solo cuentan las de esta.
    anuncio.mockClear();
    await abrirElEditor();
    expect(tituloDeLaPila()).toBe('Gimnasio');
    await dejarPasar();
    expect(anuncio).not.toHaveBeenCalled();
  });

  it('en Android, la pila recibe un título vacío, para que el título con su marca empiece tras la flecha, y TalkBack dice que es la lista', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    anuncio.mockClear();
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await renderRouter(RUTAS, { initialUrl: '/apuntar/gimnasio' });
      await screen.findByText('Añadir ejercicio');
      expect(tituloDeLaPila()).toBe('');
      expect(screen.getByRole('header', { name: 'Gimnasio' })).toBeOnTheScreen();
      // Sin título en la pila, TalkBack no tendría qué decir al abrir la pantalla.
      expect(anuncio.mock.calls).toEqual([['Lista del entreno.']]);
      // Y lo dice una vez: no con cada cambio, ni con los errores al guardar.
      await tocarEtiqueta('7, duro');
      await tocar('Guardar');
      await dejarPasar();
      expect(anuncio.mock.calls).toEqual([
        ['Lista del entreno.'],
        ['Apunta al menos una serie o una carrera. Falta la duración, en minutos.'],
      ]);
      // Ni al irse un aviso de deshacer.
      await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
      anuncio.mockClear();
      await tocarEtiqueta('Quitar la carrera en cinta');
      await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
      expect(screen.queryByText('Deshacer')).toBeNull();
      expect(anuncio.mock.calls).toEqual([[expect.stringMatching(/Se puede deshacer\.$/)]]);
    } finally {
      android.restore();
    }
  });

  it('al corregir un entreno, la cabecera dice «Corregir entreno», con la marca delante, y en el iPhone no se anuncia', async () => {
    const entreno = gimnasioConCalentamiento(generadorDeIds(T0 + 1_000_000));
    await puertaDe(mockBase).escribir((tx) => guardarEntrenoEn(tx, entreno, { ahora: T0 }));
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    anuncio.mockClear();
    await renderRouter(RUTAS, { initialUrl: `/apuntar/gimnasio?corregir=${entreno.id}` });
    await screen.findByText('Guardar los cambios');
    const titulo = screen.getByRole('header', { name: 'Corregir entreno' });
    const [marca] = (titulo.parent as typeof titulo).children as (typeof titulo)[];
    expect(marca.props.testID).toBe('marca-de-disciplina');
    expect(tituloDeLaPila()).toBe('Corregir entreno');
    await dejarPasar();
    expect(anuncio).not.toHaveBeenCalled();
  });

  it('al corregir en Android, TalkBack dice «Corregir entreno», y no que es la lista', async () => {
    const entreno = gimnasioConCalentamiento(generadorDeIds(T0 + 1_000_000));
    await puertaDe(mockBase).escribir((tx) => guardarEntrenoEn(tx, entreno, { ahora: T0 }));
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    anuncio.mockClear();
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await renderRouter(RUTAS, { initialUrl: `/apuntar/gimnasio?corregir=${entreno.id}` });
      await screen.findByText('Guardar los cambios');
      await dejarPasar();
      expect(anuncio.mock.calls).toEqual([['Corregir entreno']]);
    } finally {
      android.restore();
    }
  });

  /** Uno ya guardado, y otro a medias en la lista, con «Con prisa» en las notas. */
  async function conUnoGuardadoYOtroAMedias() {
    const entreno = gimnasioConCalentamiento(generadorDeIds(T0 + 1_000_000));
    await puertaDe(mockBase).escribir((tx) => guardarEntrenoEn(tx, entreno, { ahora: T0 }));
    const app = await abrirElEditor();
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'Con prisa');
    await dejarPasar();
    /** Abre el editor de uno de los dos. Con el editor delante es la misma ruta: no abre otra pantalla, solo le cambia los parámetros. */
    const abrir = (cual: 'el que está a medias' | 'la corrección') =>
      router.navigate(cual === 'la corrección' ? { pathname: '/apuntar/gimnasio', params: { corregir: entreno.id } } : '/apuntar/gimnasio');
    return { app, entreno, abrir };
  }
  /** Lo mismo, con la corrección del guardado delante, sobre Inicio. */
  async function corrigiendoConOtroAMedias() {
    const con = await conUnoGuardadoYOtroAMedias();
    await act(async () => router.dismissTo('/'));
    await dejarPasar();
    await act(async () => con.abrir('la corrección'));
    await screen.findByText('Guardar los cambios');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    return con;
  }
  const correcciones = () =>
    mockBase
      .mirar<{ valor: string }>("SELECT valor FROM ajuste WHERE clave LIKE 'local.correccion.%'")
      .map(({ valor }) => JSON.parse(valor));
  /** Las notas del entreno que se ve en el editor, que dicen cuál es. */
  const notas = () => screen.getByLabelText('Notas').props.value;

  it('abrir el entreno a medias con una corrección delante lo enseña sin nada de ella, y cada uno guarda lo suyo', async () => {
    const { app, entreno, abrir } = await corrigiendoConOtroAMedias();
    await tocarEtiqueta('Quitar la carrera en cinta');
    expect(screen.getByText('Deshacer')).toBeOnTheScreen();
    await tocar('Añadir ejercicio');
    expect(screen.getByTestId('selector')).toBeOnTheScreen();

    await act(async () => abrir('el que está a medias'));
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    expect(app.getRouterState()?.routes[0]?.state?.routes.map((ruta) => ruta.name)).toEqual(['(pestanas)', 'apuntar/gimnasio']);
    expect(screen.getByRole('header', { name: 'Gimnasio' })).toBeOnTheScreen();
    expect(notas()).toBe('Con prisa');
    expect(screen.queryByText('Deshacer')).toBeNull();
    expect(screen.queryByTestId('selector')).toBeNull();
    await dejarPasar();
    expect(enElBorrador()).toMatchObject({ notas: 'Con prisa', bloques: [] });
    expect(correcciones()).toMatchObject([{ id: entreno.id, bloques: [{ tipo: 'ejercicios' }] }]);
  });

  it('descartar una corrección cuando ya se ha abierto otro entreno en su sitio la quita, y no cierra el que hay delante', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    const { app, abrir } = await corrigiendoConOtroAMedias();
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'De pie');
    await dejarPasar();
    expect(correcciones()).toMatchObject([{ notas: 'De pie' }]);
    alerta.mockClear();
    await tocar('Descartar los cambios');
    // La pregunta es del sistema: sigue en la pantalla aunque debajo haya otro entreno.
    await act(async () => abrir('el que está a medias'));
    await dejarPasar();
    await act(async () => alerta.mock.calls[0][2]?.find((boton) => boton.text === 'Descartar')?.onPress?.());
    await dejarPasar();
    expect(correcciones()).toEqual([]);
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(notas()).toBe('Con prisa');
    expect(enElBorrador()).toMatchObject({ notas: 'Con prisa' });
  });

  it('y al revés: descartar el que estaba a medias no cierra la corrección que hay delante', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    const { app, abrir } = await conUnoGuardadoYOtroAMedias();
    alerta.mockClear();
    await tocar('Descartar este entreno');
    await act(async () => abrir('la corrección'));
    await screen.findByText('Guardar los cambios');
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'De pie');
    await act(async () => alerta.mock.calls[0][2]?.find((boton) => boton.text === 'Descartar')?.onPress?.());
    await dejarPasar();
    expect(borrador()).toEqual([]);
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(notas()).toBe('De pie');
    expect(correcciones()).toMatchObject([{ notas: 'De pie' }]);
  });

  it('si se abre otro entreno mientras se guardan los cambios de uno, se guardan, y se queda delante el que se ha abierto', async () => {
    const { app, abrir } = await corrigiendoConOtroAMedias();
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'De pie');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    const guardar = screen.getByRole('button', { name: 'Guardar los cambios' });
    await act(async () => {
      guardar.props.onClick({});
      abrir('el que está a medias');
    });
    await dejarPasar();
    expect(mockBase.mirar('SELECT notas FROM entreno')).toEqual([{ notas: 'De pie' }]);
    expect(correcciones()).toEqual([]);
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(notas()).toBe('Con prisa');
  });

  it('el editor esconde la barra de navegación de Android, y las pantallas de debajo no', async () => {
    await abrirElEditor();
    /** La pantalla de la pila donde está un elemento. */
    const pantallaDe = (elemento: ReturnType<typeof screen.getByText>) => {
      let nodo: typeof elemento | null = elemento;
      while (nodo !== null && nodo.type !== 'RNSScreen') nodo = nodo.parent;
      return nodo;
    };
    const editor = pantallaDe(screen.getByTestId('editor'));
    expect(editor?.props.navigationBarHidden).toBe(true);
    // Ni Inicio, debajo de todo, ni Apuntar, ni la página de Gimnasio, a la que se vuelve.
    for (const deOtra of [
      screen.getByText('Apuntar un entreno', { includeHiddenElements: true }),
      screen.getByLabelText('Hyrox, pronto', { includeHiddenElements: true }),
      screen.getByLabelText(/^Lista\./, { includeHiddenElements: true }),
    ]) {
      const pantalla = pantallaDe(deOtra);
      expect(pantalla).not.toBeNull();
      expect(pantalla).not.toBe(editor);
      expect(pantalla?.props.navigationBarHidden).toBeFalsy();
    }
  });

  it('la duración: el título a un lado y, al otro, su caja de 96 con «minutos»; debajo, de dónde sale', async () => {
    await abrirElEditor();
    const fila = screen.getByTestId('fila-de-la-duracion');
    expect(fila).toHaveStyle({
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      minHeight: 52,
    });
    const [titulo, conLaCaja] = fila.children as (typeof fila)[];
    expect(titulo.props.children).toBe('Duración');
    expect(within(conLaCaja).getByLabelText('Duración en minutos')).toBeOnTheScreen();
    expect(within(conLaCaja).getByText('minutos')).toBeOnTheScreen();
    // La caja y «minutos», a 10; con la letra enorme, «minutos» baja debajo antes que salirse.
    expect(conLaCaja).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 });
    expect(StyleSheet.flatten(screen.getByLabelText('Duración en minutos').props.style)).toMatchObject({
      width: 96,
      minHeight: 52,
      paddingHorizontal: 4,
      paddingVertical: 0,
      borderWidth: 2,
      borderRadius: 16,
      fontSize: 22,
      fontWeight: '700',
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    });
    // Debajo, a 6, la explicación de dónde sale.
    const duracion = fila.parent as typeof fila;
    expect(duracion).toHaveStyle({ gap: 6 });
    const [primero, explicacion] = duracion.children as (typeof fila)[];
    expect(primero).toBe(fila);
    expect(explicacion.props.children).toBe('Escríbela, o toca «Entrenar» y se medirá sola.');
    expect(StyleSheet.flatten(explicacion.props.style)).toMatchObject({
      fontSize: 14,
      marginHorizontal: 4,
      fontVariant: ['tabular-nums'],
    });
  });

  it.each(['claro', 'oscuro'] as const)(
    'en modo %s, la duración y las notas van en el fondo de los campos, con el borde de los controles',
    async (modo) => {
      const paleta = PALETAS[modo];
      jest.mocked(useColorScheme).mockReturnValue(modo === 'oscuro' ? 'dark' : 'light');
      await abrirElEditor();
      for (const caja of [screen.getByLabelText('Duración en minutos'), screen.getByLabelText('Notas')]) {
        expect(StyleSheet.flatten(caja.props.style)).toMatchObject({
          color: paleta.texto,
          backgroundColor: paleta.campo,
          borderColor: paleta.bordeControl,
        });
      }
      expect(screen.getByLabelText('Duración en minutos').props.placeholderTextColor).toBe(paleta.textoTenue);
      expect(StyleSheet.flatten(screen.getByText(/^Escríbela, o toca/).props.style)).toMatchObject({
        color: paleta.textoTenue,
      });
    },
  );

  it.each(['android', 'ios'] as const)(
    'en %s, el cursor y lo elegido de cada campo van en los colores del modo, también al pasar a oscuro con el entreno abierto',
    async (sistema) => {
      const plataforma = jest.replaceProperty(Platform, 'OS', sistema);
      try {
        await abrirElEditor();
        await apuntarUnPress();
        const vanEn = (modo: keyof typeof PALETAS) => {
          for (const campo of ['Peso (kg)', 'Repeticiones', 'Duración en minutos', 'Notas']) {
            expect(screen.getByLabelText(campo).props).toMatchObject(coloresDelCursor(PALETAS[modo], sistema));
          }
        };
        vanEn('claro');
        // useColorScheme está simulado y no avisa del cambio: al escribir, se vuelve a pintar.
        jest.mocked(useColorScheme).mockReturnValue('dark');
        await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '62,5');
        vanEn('oscuro');
      } finally {
        plataforma.restore();
      }
    },
  );

  it('con la letra enorme de los tamaños de accesibilidad del iPhone, la caja de la duración crece para tres cifras', async () => {
    mockEscala = 3.571;
    await abrirElEditor();
    const caja = StyleSheet.flatten(screen.getByLabelText('Duración en minutos').props.style);
    const { width, fontSize, borderWidth, paddingHorizontal } = caja as Record<string, number>;
    // Tres cifras de algo menos de 0,58 de su letra, con su borde y su relleno, como se pintan.
    expect(width).toBeGreaterThanOrEqual(3 * 0.58 * fontSize * 3.571 + 2 * (borderWidth + paddingHorizontal));
    expect(width).toBeGreaterThan(96);
  });

  it('las notas van en su caja, como la duración', async () => {
    await abrirElEditor();
    expect(StyleSheet.flatten(screen.getByLabelText('Notas').props.style)).toMatchObject({
      minHeight: 72,
      borderWidth: 2,
      borderRadius: 18,
      paddingVertical: 12,
      paddingHorizontal: 14,
      fontSize: 16,
      textAlignVertical: 'top',
    });
  });

  it('Guardar y Descartar van juntos, a 4 uno del otro', async () => {
    await abrirElEditor();
    const pareja = screen.getByTestId('guardar-y-descartar');
    expect(pareja).toHaveStyle({ gap: 4 });
    expect((pareja.children as (typeof pareja)[]).map((boton) => boton.props.accessibilityLabel)).toEqual([
      'Guardar',
      'Descartar este entreno',
    ]);
  });

  it('el final deja 32 libres y, con el aviso de deshacer, también su alto y su aire', async () => {
    await abrirElEditor();
    expect(final()).toBe(32);
    await apuntarUnPress();
    await fireEvent.press(screen.getByLabelText('Quitar Press banca'));
    // El aviso dice su alto él mismo, al pintarse.
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    expect(final()).toBe(32 + 56 + 16);
  });

  it.each([
    ['al tocar Deshacer', async () => tocar('Deshacer')],
    ['solo, a los pocos segundos', async () => dejarPasar(SEGUNDOS_PARA_DESHACER * 1000)],
  ])('ido el aviso %s, su hueco se queda mientras se vea, y se quita al subir por encima de él', async (_como, irse) => {
    await abrirElEditor();
    await apuntarUnPress();
    await tocarEtiqueta('Quitar Press banca');
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    await irse();
    await dejarPasar(1000);
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    // Si encogiera con la lista al final, la lista saltaría bajo el dedo.
    expect(final()).toBe(32 + 56 + 16);
    // Con la lista al final, el hueco se ve: se queda.
    await desplazar({ hasta: 2000 - 800, de: 2000 });
    await dejarPasar(1000);
    expect(final()).toBe(32 + 56 + 16);
    // Subiendo, mientras se vea aunque sea un punto del hueco, se queda.
    await desplazar({ hasta: 2000 - 800 - 71, de: 2000 });
    await dejarPasar(1000);
    expect(final()).toBe(32 + 56 + 16);
    // En cuanto queda por debajo de lo que se ve, se quita: así no se mueve nada.
    await desplazar({ hasta: 2000 - 800 - 72, de: 2000 });
    expect(final()).toBe(32);
  });

  it('ido el aviso, bajando no se quita su hueco aunque no se vea: el final encogería con la lista entrando en él', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await tocarEtiqueta('Quitar Press banca');
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    await desplazar({ hasta: 1000, de: 2000 });
    await tocar('Deshacer');
    await dejarPasar(1000);
    // Bajando hacia el final, con el hueco todavía por debajo de lo que se ve.
    await desplazar({ hasta: 1050, de: 2000 });
    await dejarPasar(1000);
    expect(final()).toBe(32 + 56 + 16);
    // Subiendo, sí.
    await desplazar({ hasta: 1000, de: 2000 });
    expect(final()).toBe(32);
  });

  it('mientras se ve el aviso, desplazar la lista no quita su hueco, ni siquiera subiendo', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await fireEvent.press(screen.getByLabelText('Quitar Press banca'));
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    await desplazar({ hasta: 1200, de: 2000 });
    await desplazar({ hasta: 0, de: 2000 });
    await dejarPasar(1000);
    expect(final()).toBe(32 + 56 + 16);
  });

  it('si llega un aviso más bajo que el anterior mientras se ve, el hueco no encoge', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.press(screen.getByLabelText('Quitar Remo con barra'));
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 680, width: 358, height: 80 });
    await fireEvent.press(screen.getByLabelText('Quitar Press banca'));
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    await dejarPasar(1000);
    expect(final()).toBe(32 + 80 + 16);
  });

  it('si llega un aviso más alto que el anterior mientras se ve, el hueco crece con él', async () => {
    await abrirElEditor();
    await apuntarUnPress();
    await anadir('Espalda', 'Remo con barra');
    await fireEvent.press(screen.getByLabelText('Quitar Remo con barra'));
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    await fireEvent.press(screen.getByLabelText('Quitar Press banca'));
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 680, width: 358, height: 80 });
    expect(final()).toBe(32 + 80 + 16);
  });

  it('con la raya del iPhone abajo, el final y el aviso cuentan con ella', async () => {
    mockAbajo = 34;
    await abrirElEditor();
    expect(final()).toBe(34 + 32);
    await apuntarUnPress();
    await fireEvent.press(screen.getByLabelText('Quitar Press banca'));
    expect(screen.getByTestId('aviso-deshacer')).toHaveStyle({ bottom: 34 + 16 });
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    expect(final()).toBe(34 + 32 + 56 + 16);
  });

  it('al abrir una serie que no se ve entera, se desplaza hasta verla, por encima de la raya y del aviso, si los hay', async () => {
    // Las vistas de las pruebas no miden: aquí el panel acaba 100 por debajo del borde de abajo de la ventana.
    const metodos = jest.requireActual<{ default: { measureInWindow: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    ).default;
    const alto = Dimensions.get('window').height;
    metodos.measureInWindow.mockImplementation((alMedir: (x: number, y: number, ancho: number, altura: number) => void) =>
      alMedir(0, alto - 100, 358, 200),
    );
    const desplazar = ScrollView.prototype.scrollTo as jest.Mock;
    const medirElPanel = () =>
      fireEvent.layout(screen.getByTestId('panel'), { x: 0, y: 0, width: 358, height: 200 });
    mockAbajo = 34;
    try {
      await abrirElEditor();
      await anadir(null, 'Press banca');
      desplazar.mockClear();
      await medirElPanel();
      // Sin aviso, lo justo para que acabe 16 por encima de la raya.
      expect(desplazar).toHaveBeenLastCalledWith({ y: 100 + 34 + 16, animated: true });

      // Con el aviso a la vista, de 56, también por encima de él.
      await anadir('Espalda', 'Remo con barra');
      await tocarEtiqueta('Quitar Remo con barra');
      await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
      await tocarEtiqueta('Serie 1: Sin apuntar');
      desplazar.mockClear();
      await medirElPanel();
      expect(desplazar).toHaveBeenLastCalledWith({ y: 100 + 34 + 16 + 56 + 16, animated: true });

      // Ido el aviso, ya no cuenta, aunque el final no haya encogido todavía. La serie sigue abierta.
      await tocar('Deshacer');
      desplazar.mockClear();
      await medirElPanel();
      expect(desplazar).toHaveBeenLastCalledWith({ y: 100 + 34 + 16, animated: true });
    } finally {
      metodos.measureInWindow.mockReset();
    }
  });
});
