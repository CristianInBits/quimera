import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen, testRouter } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  Alert,
  AppState,
  BackHandler,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  View,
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
import * as ajustes from '@/datos/ajustes';
import { puertaDe } from '@/datos/base';
import { guardarEntrenoEn } from '@/datos/entrenos';
import { fechaLocal } from '@/datos/fechas';
import type { BaseDePrueba } from '@/pruebas/baseDePrueba';
import { T0, abrirBasePreparada, generadorDeIds, gimnasioConCalentamiento } from '@/pruebas/datos';
import { PALETAS, sombraDelPie } from '@/tema/colores';

// «Entrenar» en la pantalla de verdad, sobre la base de prueba, como en
// apuntar-gimnasio.test.tsx. Las reglas, sin pantalla, están en directo.test.ts.
let mockBase: BaseDePrueba;
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: unknown }) => children,
  useSQLiteContext: () => mockBase,
}));
// La escala de la letra del sistema.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));
// Lo que tapa abajo el sistema: nada, salvo donde una prueba diga otra cosa.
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

const espias: jest.SpyInstance[] = [];
const espiar = <T extends jest.SpyInstance>(espia: T): T => {
  espias.push(espia);
  return espia;
};

const MINUTO = 60_000;
const dejarPasar = (ms = 2000) => act(() => jest.advanceTimersByTimeAsync(ms));
const enElBorrador = () =>
  JSON.parse(mockBase.mirar<{ valor: string }>("SELECT valor FROM ajuste WHERE clave = 'local.borrador.gimnasio'")[0].valor);
const guardados = () => mockBase.mirar<{ n: number }>('SELECT COUNT(*) AS n FROM entreno')[0].n;

/** Si se ve «Entrenar», y no la lista. */
const entrenando = () => screen.queryByTestId('entrenar') !== null;
/** Los botones de una parte de «Entrenar», de arriba abajo. */
const botonesDe = (parte: 'otras' | 'abajo') =>
  screen.queryByTestId(parte) === null
    ? []
    : within(screen.getByTestId(parte))
        .getAllByRole('button')
        .map((boton) => boton.props.accessibilityLabel);
/** El botón grande de «Entrenar», que está solo, abajo del todo. */
const grande = () => {
  expect(botonesDe('abajo')).toHaveLength(1);
  return botonesDe('abajo')[0];
};
/** Todos los de elegir o de marcar: los que van al final de lo que se desplaza y el grande. */
const deAbajo = () => [...botonesDe('otras'), grande()];
/** El icono del botón grande, y si va delante o detrás de su texto. */
const iconoDelGrande = () => {
  const hijos = within(screen.getByTestId('abajo')).getByRole('button').children as ReturnType<typeof screen.getByText>[];
  const i = hijos.findIndex((hijo) => String(hijo.props.testID).startsWith('icono-'));
  return [hijos[i]?.props.testID, i === 0 ? 'delante' : 'detrás'];
};
/** El estilo de un elemento, con sus capas juntas. */
const estilo = (elemento: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(elemento.props.style);

/** Hace como que se abre y se cierra el teclado, que empieza a 400 del borde de arriba. */
function conTeclado() {
  const oyentes: Record<string, ((evento: unknown) => void)[]> = {};
  espiar(
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((cual: string, oyente: (evento: unknown) => void) => {
      (oyentes[cual] ??= []).push(oyente);
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener),
  );
  const evento = { endCoordinates: { screenX: 0, screenY: 400, width: 390, height: 444 }, duration: 0, easing: 'keyboard' };
  const pasan = (...cuales: string[]) =>
    act(async () => cuales.forEach((cual) => oyentes[cual]?.forEach((oyente) => oyente(evento))));
  return {
    abrir: () => pasan('keyboardWillShow', 'keyboardDidShow'),
    cerrar: () => pasan('keyboardWillHide', 'keyboardDidHide'),
  };
}

/** Jest no mide la pantalla: lo que se busca en la lista está a 700 de su principio. */
function conMedidas() {
  const lista = ScrollView.prototype as unknown as { getInnerViewRef: () => unknown; scrollTo: (a: unknown) => void };
  const vista = View.prototype as unknown as { measureLayout: (...a: unknown[]) => void };
  espiar(jest.spyOn(lista, 'getInnerViewRef')).mockReturnValue({ soy: 'el contenido de la lista' });
  espiar(jest.spyOn(vista, 'measureLayout')).mockImplementation((_relativo, alMedir) =>
    (alMedir as (x: number, y: number, ancho: number, alto: number) => void)(0, 700, 350, 400),
  );
  const desplazar = espiar(jest.spyOn(lista, 'scrollTo'));
  // Jest ya la trae simulada, con lo que la hayan llamado las pruebas de antes.
  desplazar.mockClear();
  return desplazar;
}
const MIDE = { x: 0, y: 700, width: 350, height: 400 };
/** Los números de los campos, en el orden en que se ven. */
const numeros = () => screen.getAllByLabelText(/^(Peso|Repeticiones|Segundos|Distancia|Tiempo)/).map((campo) => campo.props.value);

/** Llega a la lista desde «Apuntar un entreno», como en el móvil: Gimnasio, Lista. */
async function abrirElEditor() {
  const app = await renderRouter(RUTAS, { initialUrl: '/apuntar' });
  await tocarAlSalir('Gimnasio');
  await tocarAlSalir(/^Lista\./);
  await screen.findByText('Añadir ejercicio');
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  return app;
}

/**
 * Toca algo por su texto, como lo haría una persona, que antes lo ve: nada hace
 * caso durante el medio segundo de después de salir o de cambiar. fireEvent, que
 * no espera, sirve para el segundo toque de un doble toque.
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

type Elemento = ReturnType<typeof screen.getByText>;

/**
 * Los botones y los campos que hay por debajo de la cabecera: todos, o solo los
 * que ahora mismo hacen caso a un toque.
 */
function loQueSeToca(cuales: 'todo' | 'lo que hace caso'): string[] {
  const nombres: string[] = [];
  const recorrer = (nodo: Elemento) => {
    if (cuales === 'lo que hace caso' && nodo.props.pointerEvents === 'box-only') return;
    if (nodo.props.onClick !== undefined || nodo.type === 'TextInput') nombres.push(String(nodo.props.accessibilityLabel));
    for (const hijo of nodo.children) if (typeof hijo !== 'string') recorrer(hijo);
  };
  for (const parte of ['centro', 'abajo', 'editor', 'pie', 'aviso-deshacer']) {
    const nodo = screen.queryByTestId(parte);
    if (nodo !== null) recorrer(nodo);
  }
  return nombres;
}

/** Si se puede desplazar lo que se ve: en el móvil no, si algo que lo envuelve se queda con los toques. */
function sePuedeDesplazar(): boolean {
  for (let vista = screen.getByTestId(entrenando() ? 'centro' : 'editor').parent; vista !== null; vista = vista.parent) {
    if (vista.props.pointerEvents === 'box-only' || vista.props.pointerEvents === 'none') return false;
    if (vista.props.onStartShouldSetResponderCapture?.({ nativeEvent: {} }) === true) return false;
  }
  return true;
}

/** Mira que, desde lo que se acaba de hacer, nada haga caso durante medio segundo y después sí, y que desplazarse siempre se pueda. */
async function esperaMedioSegundo() {
  expect(sePuedeDesplazar()).toBe(true);
  expect(loQueSeToca('lo que hace caso')).toEqual([]);
  await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
  expect(loQueSeToca('lo que hace caso')).toEqual([]);
  await dejarPasar(1);
  expect(loQueSeToca('lo que hace caso')).toEqual(loQueSeToca('todo'));
}

/** Dos toques en un botón que llegan juntos, antes de que se vuelva a pintar nada. */
async function tocarJuntos(texto: string) {
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  let boton = screen.getByText(texto);
  while (boton.props.onClick === undefined) boton = boton.parent!;
  // fireEvent espera a que se vuelva a pintar antes de volver.
  await act(async () => {
    boton.props.onClick({});
    boton.props.onClick({});
  });
}

/** Elige en el selector, que tampoco hace caso durante el primer medio segundo. */
async function elegir(texto: string) {
  const selector = await screen.findByTestId('selector');
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(within(selector).getByText(texto));
}

/** Añade en la lista un ejercicio con estas series, sin números. */
async function anadir(ejercicio: string, grupo: string | null = null, series = 1) {
  await tocar('Añadir ejercicio');
  if (grupo !== null) await tocar(grupo);
  await elegir(ejercicio);
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  for (let i = 1; i < series; i += 1) {
    await fireEvent.press(screen.getByLabelText(`Añadir una serie de ${ejercicio}`));
  }
}

/** Elige en la lista el día de hace tantos, con el diálogo de Android, y lo devuelve. */
async function elegirElDia(hace: number): Promise<Date> {
  const dia = new Date();
  dia.setDate(dia.getDate() - hace);
  const android = jest.replaceProperty(Platform, 'OS', 'android');
  const dialogo = jest
    .spyOn(DateTimePickerAndroid, 'open')
    .mockImplementation(({ onValueChange }) =>
      onValueChange?.({ nativeEvent: { timestamp: dia.getTime(), utcOffset: 0 } }, dia),
    );
  try {
    await tocar('Cambiar el día');
  } finally {
    dialogo.mockRestore();
    android.restore();
  }
  await dejarPasar();
  return dia;
}

describe('Entrenar en el gimnasio', () => {
  beforeEach(async () => {
    mockBase?.cerrar();
    mockBase = await abrirBasePreparada();
  });
  afterEach(() => {
    jest.useRealTimers();
    espias.forEach((espia) => espia.mockRestore());
    espias.length = 0;
    mockEscala = 1;
    mockAbajo = 0;
  });
  afterAll(() => mockBase.cerrar());

  it('lleva de serie en serie: cada una sale con los números de la anterior, y al marcarla sale la siguiente', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    expect(entrenando()).toBe(true);
    expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Press banca' })).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Saltar esta serie', 'Marcar como serie hecha']);
    await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '60');
    await tocarEtiqueta('Subir Peso (kg)');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    expect(screen.getByText('Serie 1 hecha')).toBeOnTheScreen();
    expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
    expect(numeros()).toEqual(['62,5', '8']);
    // Se pueden borrar para escribir otros.
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '');
    expect(numeros()).toEqual(['62,5', '']);
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '10');
    expect(iconoDelGrande()).toEqual(['icono-hecha', 'detrás']);
    await tocar('Serie hecha');
    // Eran dos, y ya no falta nada.
    expect(screen.getByText('Acabas de hacer')).toBeOnTheScreen();
    expect(screen.getByText('Press banca, serie 2 de 2')).toBeOnTheScreen();
    expect(screen.getByText('62,5 kg × 10')).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Otro ejercicio', 'Otra serie de Press banca', 'Acabar el entreno']);
    expect(iconoDelGrande()).toEqual(['icono-hecha', 'detrás']);
    await dejarPasar();
    expect(enElBorrador().bloques[0].vueltas.map((vuelta: { series: unknown[] }) => vuelta.series[0])).toMatchObject([
      { peso: '62,5', repeticiones: '8', hecha: expect.any(Number) },
      { peso: '62,5', repeticiones: '10', hecha: expect.any(Number) },
    ]);
  });

  it('un doble toque en «Serie hecha» no marca dos series, ni en «Saltar» salta dos', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 5);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    expect(screen.getByText('Serie 2 de 5')).toBeOnTheScreen();
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 100);
    await fireEvent.press(screen.getByText('Serie hecha'));
    await fireEvent.press(screen.getByText('Saltar esta serie'));
    expect(screen.getByText('Serie 2 de 5')).toBeOnTheScreen();
    await tocar('Saltar esta serie');
    expect(screen.getByText('Serie 3 de 5')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Saltar esta serie'));
    await fireEvent.press(screen.getByText('Serie hecha'));
    expect(screen.getByText('Serie 3 de 5')).toBeOnTheScreen();
  });

  it('dos toques que llegan juntos, con el móvil atascado, tampoco: ni marcan ni saltan dos series, y se guarda una vez', async () => {
    const app = await abrirElEditor();
    await anadir('Press banca', null, 4);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocarJuntos('Serie hecha');
    expect(screen.getByText('Serie 2 de 4')).toBeOnTheScreen();
    await tocarJuntos('Saltar esta serie');
    expect(screen.getByText('Serie 3 de 4')).toBeOnTheScreen();
    await tocar('Serie hecha');
    await tocar('Serie hecha');
    await tocar('Acabar el entreno');
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocarJuntos('Guardar');
    await dejarPasar();
    expect(app.getPathname()).toBe('/');
    expect(guardados()).toBe(1);
    // El segundo no deja otra vez el borrador del que ya está guardado.
    expect(mockBase.mirar("SELECT clave FROM ajuste WHERE clave = 'local.borrador.gimnasio'")).toEqual([]);
  });

  it('un doble toque en «Entrenar» no marca la primera serie, y uno en «Acabar el entreno» no vuelve a entrar', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await fireEvent.press(screen.getByText('Serie hecha'));
    expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
    await tocar('Serie hecha');
    await tocar('Serie hecha');
    await tocar('Acabar el entreno');
    expect(entrenando()).toBe(false);
    await fireEvent.press(screen.getByText('Seguir entrenando'));
    expect(entrenando()).toBe(false);
    await tocar('Seguir entrenando');
    expect(entrenando()).toBe(true);
  });

  it('nada hace caso durante el medio segundo de después de cambiar lo que hay debajo del dedo, ni los botones ni los campos; desplazarse sí se puede', async () => {
    const teclado = conTeclado();
    await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    await tocarAlSalir('Gimnasio');
    await tocarAlSalir(/^Lista\./);
    await screen.findByText('Añadir ejercicio');
    // La lista, al salir.
    expect(loQueSeToca('todo')).toContain('Duración en minutos');
    expect(loQueSeToca('lo que hace caso')).toEqual([]);
    // Al cerrarse el selector, al enlazar y al quitar un ejercicio, también con un aviso puesto de antes.
    await tocar('Añadir ejercicio');
    await elegir('Press banca');
    await esperaMedioSegundo();
    await anadir('Remo con barra', 'Espalda', 2);
    await tocar('Enlazar en superserie con Remo con barra');
    await esperaMedioSegundo();
    await tocarEtiqueta('Quitar la superserie de Press banca y Remo con barra');
    await esperaMedioSegundo();
    await tocar('Añadir ejercicio');
    await tocar('Cerrar');
    expect(loQueSeToca('todo')).toContain('Deshacer');
    await esperaMedioSegundo();
    await tocar('Deshacer');
    await esperaMedioSegundo();
    // En «Entrenar», al salir y con cada cosa que sale.
    await tocar('Entrenar');
    await esperaMedioSegundo();
    await tocar('Vuelta hecha');
    await esperaMedioSegundo();
    await tocar('Deshacer');
    await esperaMedioSegundo();
    // Al moverse el teclado, que mueve el botón grande.
    await teclado.abrir();
    await esperaMedioSegundo();
    await teclado.cerrar();
    await esperaMedioSegundo();
    await tocar('Vuelta hecha');
    await tocar('Vuelta hecha');
    // Con el selector, aunque no se elija nada.
    await tocar('Otro ejercicio');
    await tocar('Cerrar');
    expect(loQueSeToca('todo')).toContain('Deshacer');
    await esperaMedioSegundo();
    // Y al pasar de una a otra.
    await tocar('Lista');
    await esperaMedioSegundo();
    await tocar('Seguir entrenando');
    await esperaMedioSegundo();
    await tocar('Acabar el entreno');
    await esperaMedioSegundo();
  });

  it('volver a tocar enseguida lo mismo, después de cambiar dos veces, tampoco hace nada', async () => {
    const teclado = conTeclado();
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    // El teclado se abre y se cierra antes del medio segundo: lo que se ve vuelve a ser lo de antes.
    await teclado.abrir();
    await dejarPasar(200);
    await teclado.cerrar();
    await esperaMedioSegundo();
  });

  it('un doble toque que cierra el selector no llega a lo que hay debajo: ni a «Entrenar», ni a «Acabar», ni a «Deshacer»', async () => {
    await abrirElEditor();
    // Al elegir un ejercicio para la lista.
    await tocar('Añadir ejercicio');
    await elegir('Press banca');
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Entrenar'));
    expect(entrenando()).toBe(false);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    // En «Cerrar», que queda encima de «Acabar».
    await tocar('Otro ejercicio');
    await tocar('Cerrar');
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Acabar'));
    expect(entrenando()).toBe(true);
    // En «Carrera en cinta», que queda encima del aviso.
    await tocar('Otro ejercicio');
    await elegir('Carrera en cinta');
    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getByRole('header', { name: 'Carrera en cinta' })).toBeOnTheScreen();
    // Pasado el medio segundo, responde todo.
    await tocar('Deshacer');
    expect(screen.queryByRole('header', { name: 'Carrera en cinta' })).toBeNull();
    await fireEvent.press(screen.getByText('Acabar'));
    expect(entrenando()).toBe(false);
  });

  it('un doble toque en «Serie hecha» no la deshace, aunque el aviso salga debajo del dedo', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
    await dejarPasar(1);
    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getByText('Serie 1 de 3')).toBeOnTheScreen();
  });

  it('un doble toque en «Acabar el entreno» no elige un esfuerzo, que con el teclado abierto sale en ese sitio', async () => {
    const teclado = conTeclado();
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    // Sin repeticiones, los campos de lo que se acaba de hacer salen abiertos.
    await tocar('Serie hecha');
    await teclado.abrir();
    await tocar('Acabar el entreno');
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByLabelText('8, duro'));
    await dejarPasar(1);
    await dejarPasar();
    expect(enElBorrador()).toMatchObject({ directo: null, esfuerzo: null });
    await tocarEtiqueta('8, duro');
    await dejarPasar();
    expect(enElBorrador().esfuerzo).toBe(8);
  });

  it('un doble toque en «Quitar» no quita también el ejercicio que sube a ese sitio', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await anadir('Remo con barra', 'Espalda');
    await tocarEtiqueta('Quitar Press banca');
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByLabelText('Quitar Remo con barra'));
    expect(screen.getAllByTestId('bloque')).toHaveLength(1);
    await dejarPasar(1);
    await fireEvent.press(screen.getByLabelText('Quitar Remo con barra'));
    expect(screen.queryByTestId('bloque')).toBeNull();
  });

  it('sin ningún ejercicio, «Entrenar» abre el selector: al cancelar no pasa nada, y al elegir se empieza', async () => {
    await abrirElEditor();
    await tocar('Entrenar');
    await screen.findByText('Elige un ejercicio');
    await tocar('Cerrar');
    expect(entrenando()).toBe(false);
    expect(screen.getByText('Entrenar')).toBeOnTheScreen();

    await tocar('Entrenar');
    await elegir('Press banca');
    expect(entrenando()).toBe(true);
    expect(screen.getByText('Has añadido Press banca')).toBeOnTheScreen();
    // Con una sola serie no se sabe cuántas serán: no dice de cuántas.
    expect(screen.getByText('Serie 1')).toBeOnTheScreen();
    // Deshacer vuelve a la lista vacía, como estaba.
    await tocar('Deshacer');
    expect(entrenando()).toBe(false);
    expect(screen.queryByTestId('bloque')).toBeNull();
  });

  it('un ejercicio puesto con una sola serie deja elegir después de cada una', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '60');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    expect(screen.getByText('Press banca, serie 1')).toBeOnTheScreen();
    expect(screen.getByText('60 kg × 8')).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Otro ejercicio', 'Empezar otra serie']);
    expect(iconoDelGrande()).toEqual(['icono-siguiente', 'detrás']);
    await tocar('Empezar otra serie');
    expect(screen.getByText('Serie 2 añadida')).toBeOnTheScreen();
    expect(screen.getByText('Serie 2')).toBeOnTheScreen();
    expect(numeros()).toEqual(['60', '8']);
    // El primer toque ya parte de lo que se ve, y se lleva también el peso.
    await tocarEtiqueta('Subir Repeticiones');
    expect(numeros()).toEqual(['60', '9']);
    await tocar('Serie hecha');
    expect(screen.getByText('60 kg × 9')).toBeOnTheScreen();
    await tocar('Otro ejercicio');
    await tocar('Espalda');
    await elegir('Remo con barra');
    expect(screen.getByText('Has añadido Remo con barra')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Remo con barra' })).toBeOnTheScreen();
    expect(numeros()).toEqual(['', '']);
  });

  it('si después hay otro ejercicio en la lista, se ofrece pasar a él', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await anadir('Remo con barra', 'Espalda', 2);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    expect(deAbajo()).toEqual(['Pasar a Remo con barra', 'Empezar otra serie']);
    await tocar('Pasar a Remo con barra');
    expect(screen.getByText('Has cambiado de ejercicio')).toBeOnTheScreen();
    expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Remo con barra' })).toBeOnTheScreen();
    await tocar('Deshacer');
    expect(grande()).toBe('Empezar otra serie');
  });

  it('«Deshacer» quita la marca y vuelve a la serie, con sus números', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    await tocar('Deshacer');
    expect(screen.getByText('Serie 1 de 3')).toBeOnTheScreen();
    expect(numeros()).toEqual(['', '8']);
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    await dejarPasar();
    expect(enElBorrador().bloques[0].vueltas[0].series[0]).toMatchObject({ hecha: null, repeticiones: '8' });
  });

  it('dos series seguidas dan dos avisos, cada uno con su tiempo entero', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await anadir('Remo con barra', 'Espalda');
    await tocar('Entrenar');
    await tocar('Serie hecha');
    // Al pasar al remo se marca también una serie 1: el mismo texto, otra vez.
    await tocar('Pasar a Remo con barra');
    await tocar('Serie hecha');
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000 - 100);
    expect(screen.getByText('Serie 1 hecha')).toBeOnTheScreen();
    await dejarPasar(200);
    expect(screen.queryByText('Serie 1 hecha')).toBeNull();
  });

  it('lo saltado no vuelve a tocar, sale en la lista como «Saltada» y no se guarda', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert'));
    const app = await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '60');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    await tocar('Saltar esta serie');
    expect(screen.getByText('Serie 2 saltada: no se guardará')).toBeOnTheScreen();
    expect(screen.getByText('Serie 3 de 3')).toBeOnTheScreen();
    await dejarPasar(20 * MINUTO);
    await tocar('Serie hecha');
    await tocar('Acabar el entreno');
    expect(screen.getByLabelText('Serie 2: saltada')).toBeOnTheScreen();
    expect(screen.getByText('Saltada')).toBeOnTheScreen();
    alerta.mockClear();
    await tocarEtiqueta('7, duro');
    await tocar('Guardar');
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(alerta).not.toHaveBeenCalled();
    expect(mockBase.mirar('SELECT ronda, peso_g, repeticiones FROM serie ORDER BY ronda')).toEqual([
      { ronda: 1, peso_g: 60_000, repeticiones: 8 },
      { ronda: 2, peso_g: 60_000, repeticiones: 8 },
    ]);
  });

  it('la cabecera lleva «Lista», los minutos y «Acabar», y la lista los quita todos', async () => {
    await abrirElEditor();
    /** Lo que recibe la pantalla nativa y su cabecera. */
    const pantalla = () => {
      let nodo: ReturnType<typeof screen.getByText> | null = screen.getByTestId(entrenando() ? 'entrenar' : 'editor');
      while (nodo !== null && nodo.type !== 'RNSScreen') nodo = nodo.parent;
      return nodo;
    };
    await anadir('Press banca', null, 2);
    expect(pantalla()?.props.gestureEnabled).not.toBe(false);
    expect(screen.getByRole('header', { name: 'Gimnasio' })).toBeOnTheScreen();
    await tocar('Entrenar');
    expect(pantalla()?.props.gestureEnabled).toBe(false);
    expect(screen.queryByRole('header', { name: 'Gimnasio' })).toBeNull();
    expect(screen.getByLabelText('Llevas 0 minutos')).toHaveTextContent('0 min');
    await dejarPasar(24 * MINUTO);
    expect(screen.getByLabelText('Llevas 24 minutos')).toHaveTextContent('24 min');
    expect(screen.getByLabelText('Acabar el entreno')).toBeOnTheScreen();
    await tocar('Lista');
    expect(entrenando()).toBe(false);
    expect(pantalla()?.props.gestureEnabled).not.toBe(false);
    expect(screen.getByRole('header', { name: 'Gimnasio' })).toBeOnTheScreen();
    for (const texto of ['Lista', 'Acabar']) expect(screen.queryByText(texto)).toBeNull();
    expect(screen.queryByLabelText(/^Llevas/)).toBeNull();
  });

  it('en Android, los minutos van en el centro de la cabecera, y al volver a la lista no se queda nada ahí', async () => {
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    /** Lo que la cabecera nativa pone en el centro. */
    const enElCentro = () => {
      const textos: string[] = [];
      const recorrer = (nodo: ReturnType<typeof screen.getByText>, dentro: boolean) => {
        const esElCentro = dentro || (nodo.type === 'RNSScreenStackHeaderSubview' && nodo.props.type === 'center');
        for (const hijo of nodo.children) {
          if (typeof hijo !== 'string') recorrer(hijo, esElCentro);
          else if (esElCentro) textos.push(hijo);
        }
      };
      if (screen.root !== null) recorrer(screen.root, false);
      return textos.join('');
    };
    try {
      await abrirElEditor();
      await anadir('Press banca', null, 2);
      expect(enElCentro()).toBe('');
      await tocar('Entrenar');
      expect(enElCentro()).toBe('0 min');
      await tocar('Lista');
      expect(enElCentro()).toBe('');
    } finally {
      android.restore();
    }
  });

  it('el botón atrás de Android, entrenando, vuelve a la lista y no sale de la pantalla', async () => {
    type Oyente = Parameters<typeof BackHandler.addEventListener>[1];
    const oyentes: Oyente[] = [];
    espiar(
      jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_cual, oyente) => {
        oyentes.push(oyente);
        return { remove: () => void oyentes.splice(oyentes.indexOf(oyente), 1) };
      }),
    );
    /** Como Android: llama a los oyentes del último al primero, hasta que uno dice que ya está. */
    const atras = () =>
      act(async () => void [...oyentes].reverse().some((oyente) => oyente({} as Parameters<Oyente>[0])));
    const app = await abrirElEditor();
    await anadir('Press banca', null, 2);
    const enLaLista = oyentes.length;
    await tocar('Entrenar');
    expect(oyentes).toHaveLength(enLaLista + 1);
    await atras();
    expect(entrenando()).toBe(false);
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(oyentes).toHaveLength(enLaLista);
    expect(screen.getByText('Seguir entrenando')).toBeOnTheScreen();
  });

  it('«Seguir entrenando» vuelve a lo mismo, con los números cambiados', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '');
    await tocar('Lista');
    await tocar('Seguir entrenando');
    expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
    expect(numeros()).toEqual(['', '']);
  });

  it('«Acabar» lleva a la lista, por la duración, con los números de la pantalla apuntados, y se puede deshacer', async () => {
    const desplazar = conMedidas();
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    desplazar.mockClear();
    await tocar('Acabar');
    expect(entrenando()).toBe(false);
    expect(screen.getByText('Entreno acabado')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 1: 8 reps, hecha')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 2: 8 reps')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 3: Sin apuntar')).toBeOnTheScreen();
    // Lo principal ya es guardarlo: «Seguir entrenando» se queda sin relleno.
    expect(estilo(screen.getByRole('button', { name: 'Seguir entrenando' })).backgroundColor).toBe('transparent');
    // Se abre por la duración, 8 por debajo del borde, y no se vuelve a mover sola.
    expect(desplazar).not.toHaveBeenCalled();
    await fireEvent.layout(screen.getByTestId('duracion'), MIDE);
    expect(desplazar.mock.calls).toEqual([[{ y: 700 - 8, animated: false }]]);
    await fireEvent.layout(screen.getByTestId('duracion'), { ...MIDE, height: 500 });
    expect(desplazar).toHaveBeenCalledTimes(1);
    await tocar('Deshacer');
    expect(entrenando()).toBe(true);
    expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
    // Desde la lista, con el entreno en marcha, lo principal es seguir.
    await tocar('Lista');
    expect(estilo(screen.getByRole('button', { name: 'Seguir entrenando' })).backgroundColor).toBe(PALETAS.claro.primario);
  });

  it('con algo apuntado y con la duración o el esfuerzo, lo principal es guardarlo: «Entrenar» se queda sin relleno', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    const relleno = () => estilo(screen.getByRole('button', { name: 'Entrenar' })).backgroundColor;
    expect(relleno()).toBe(PALETAS.claro.primario);
    // Sin ningún número ni nada marcado se está preparando: puede ser lo que durará.
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    expect(relleno()).toBe(PALETAS.claro.primario);
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    expect(relleno()).toBe('transparent');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '');
    expect(relleno()).toBe(PALETAS.claro.primario);
    await tocarEtiqueta('7, duro');
    expect(relleno()).toBe('transparent');
  });

  it('con una carrera apuntada como ya corrida y el esfuerzo, lo principal es guardarlo, y «Guardar» pide la distancia sin decir que todavía no se ha hecho', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Entrenar');
    await tocar('Lista');
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await tocarEtiqueta('7, duro');
    const relleno = () => estilo(screen.getByRole('button', { name: 'Entrenar' })).backgroundColor;
    expect(relleno()).toBe('transparent');
    anuncio.mockClear();
    await tocar('Guardar');
    await dejarPasar();
    const DICE = [
      'Carrera en cinta: está marcada como hecha, pero no tiene distancia. Escríbela o quita la marca.',
      'Falta la duración, en minutos.',
    ];
    expect(anuncio.mock.calls).toEqual([[DICE.join(' ')]]);
    // Sin la marca, lo que hay es un plan: lo principal vuelve a ser entrenarlo.
    await tocarEtiqueta(/^Quitar la marca de las [0-9]{2}:[0-9]{2} de la carrera en cinta$/);
    expect(relleno()).toBe(PALETAS.claro.primario);
  });

  it('al pasar de la lista a «Entrenar» y al volver se cierra el teclado', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    const cerrar = espiar(jest.spyOn(Keyboard, 'dismiss'));
    await tocar('Entrenar');
    expect(cerrar).toHaveBeenCalledTimes(1);
    await tocar('Lista');
    expect(cerrar).toHaveBeenCalledTimes(2);
  });

  it('«Lista» lleva a la lista por el ejercicio en el que se está; al abrir el editor, por el principio', async () => {
    const desplazar = conMedidas();
    await abrirElEditor();
    await anadir('Press banca');
    await anadir('Remo con barra', 'Espalda', 2);
    const losBloques = () => screen.getByTestId('bloques').children as ReturnType<typeof screen.getByText>[];
    for (const bloque of losBloques()) await fireEvent.layout(bloque, MIDE);
    await fireEvent.layout(screen.getByTestId('duracion'), MIDE);
    expect(desplazar).not.toHaveBeenCalled();
    await tocar('Entrenar');
    await tocar('Serie hecha');
    // Sin nada que toque, el ejercicio es el que se acaba de hacer.
    await tocar('Lista');
    desplazar.mockClear();
    await fireEvent.layout(losBloques()[1], MIDE);
    expect(desplazar).not.toHaveBeenCalled();
    await fireEvent.layout(losBloques()[0], MIDE);
    expect(desplazar.mock.calls).toEqual([[{ y: 700 - 8, animated: false }]]);
    await tocar('Seguir entrenando');
    await tocar('Pasar a Remo con barra');
    await tocar('Lista');
    desplazar.mockClear();
    await fireEvent.layout(screen.getByTestId('duracion'), MIDE);
    await fireEvent.layout(losBloques()[0], MIDE);
    expect(desplazar).not.toHaveBeenCalled();
    await fireEvent.layout(losBloques()[1], MIDE);
    expect(desplazar.mock.calls).toEqual([[{ y: 700 - 8, animated: false }]]);
  });

  /** Lo que «Entrenar» deja libre arriba, para el aviso de deshacer. */
  const huecoDeArriba = () => StyleSheet.flatten(screen.getByTestId('centro').props.contentContainerStyle).paddingTop;

  it('el botón grande no se mueve: lo demás, también los otros botones, se desplaza, y cada cosa empieza arriba', async () => {
    const desplazar = espiar(jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (a: unknown) => void }, 'scrollTo'));
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    const centro = () => within(screen.getByTestId('centro'));
    expect(centro().getByText('Saltar esta serie')).toBeOnTheScreen();
    expect(centro().queryByText('Serie hecha')).toBeNull();
    desplazar.mockClear();
    // Escribir un número no mueve nada; pasar a otra serie, sí.
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    expect(desplazar).not.toHaveBeenCalled();
    await tocar('Serie hecha');
    expect(desplazar.mock.calls).toEqual([[{ y: 0, animated: false }]]);
    // El aviso flota arriba, donde lo que se desplaza deja su sitio: no tapa ningún botón.
    expect(estilo(screen.getByTestId('aviso-deshacer'))).toMatchObject({ position: 'absolute', top: 8, left: 20, right: 20 });
    expect(huecoDeArriba()).toBe(48 + 16);
    // «Saltar esta serie» es el mismo botón, para que el lector de pantalla no pierda su sitio.
    const saltarEsta = screen.getByText('Saltar esta serie');
    await tocar('Saltar esta serie');
    expect(screen.getByText('Serie 3 de 3')).toBeOnTheScreen();
    expect(screen.getByText('Saltar esta serie')).toBe(saltarEsta);
    expect(desplazar).toHaveBeenCalledTimes(2);
  });

  it('si el aviso de deshacer es más alto, como con la letra grande, su sitio crece con él, sin pasarse, y no se quita al irse', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 4);
    await tocar('Entrenar');
    /** Marca una serie, y su aviso mide esto. */
    const marcar = async (height: number) => {
      await tocar('Serie hecha');
      await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 20, y: 8, width: 350, height });
    };
    await marcar(77);
    expect(huecoDeArriba()).toBe(77 + 16);
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    expect(huecoDeArriba()).toBe(77 + 16);
    // Uno enorme no se lleva media pantalla, y con el siguiente vuelve a ser el suyo.
    await marcar(230);
    expect(huecoDeArriba()).toBe(96 + 16);
    await marcar(48);
    expect(huecoDeArriba()).toBe(48 + 16);
  });

  it('abajo quedan 24 y la barra del sistema; el teclado, que la tapa, sube el botón grande y deja 12', async () => {
    mockAbajo = 34;
    const teclado = conTeclado();
    await abrirElEditor();
    await anadir('Press banca');
    expect(estilo(screen.getByTestId('pie')).paddingBottom).toBe(34 + 20);
    await tocar('Entrenar');
    const abajo = () => screen.getByTestId('abajo');
    const loDeEncimaDelTeclado = () => abajo().parent!;
    expect(estilo(abajo()).paddingBottom).toBe(34 + 24);
    await fireEvent.layout(loDeEncimaDelTeclado(), { x: 0, y: 0, width: 390, height: 700 });
    await teclado.abrir();
    expect(estilo(loDeEncimaDelTeclado()).paddingBottom).toBe(700 - 400);
    expect(estilo(abajo()).paddingBottom).toBe(12);
    // Con él abierto, el primer toque ya llega a los botones, en vez de solo cerrarlo.
    expect(screen.getByTestId('centro').props.keyboardShouldPersistTaps).toBe('handled');
    await teclado.cerrar();
    expect(estilo(loDeEncimaDelTeclado()).paddingBottom).toBe(0);
    expect(estilo(abajo()).paddingBottom).toBe(34 + 24);
  });

  it('un doble toque en un número, que abre el teclado, no marca la serie, aunque el botón grande suba a ese sitio', async () => {
    const teclado = conTeclado();
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await teclado.abrir();
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Serie hecha'));
    expect(screen.getByText('Serie 1 de 3')).toBeOnTheScreen();
    await dejarPasar(1);
    await fireEvent.press(screen.getByText('Serie hecha'));
    expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
  });

  it('un doble toque en «Serie hecha» con el teclado abierto no cambia los números de la siguiente, que salen en ese sitio', async () => {
    const teclado = conTeclado();
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await teclado.abrir();
    await tocar('Serie hecha');
    const subir = () => fireEvent.press(screen.getByLabelText('Subir Repeticiones'));
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await subir();
    expect(numeros()).toEqual(['', '8']);
    // Aunque el teclado tarde en irse.
    await dejarPasar(1);
    await teclado.cerrar();
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await subir();
    expect(numeros()).toEqual(['', '8']);
    // Después valen todos los toques, también los seguidos.
    await dejarPasar(1);
    await subir();
    await subir();
    expect(numeros()).toEqual(['', '10']);
  });

  it('la serie que toca se ve en grande, con los campos uno debajo de otro; los de una superserie, como en la lista', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Entrenar');
    const nombre = screen.getByRole('header', { name: 'Press banca' });
    expect(estilo(nombre).fontSize).toBe(34);
    // Ya es muy grande: con la letra del sistema crece muy poco, para que ninguna palabra se parta.
    expect(nombre.props.maxFontSizeMultiplier).toBe(1.1);
    expect(estilo(screen.getByTestId('campos')).flexDirection).toBeUndefined();
    expect(estilo(screen.getByLabelText('Peso (kg)')).fontSize).toBe(52);
    await tocar('Lista');
    await anadir('Remo con barra', 'Espalda');
    await tocar('Enlazar en superserie con Remo con barra');
    await tocar('Seguir entrenando');
    expect(estilo(screen.getByRole('header', { name: 'Press banca' })).fontSize).toBe(22);
    expect(screen.getAllByTestId('campos').map((campos) => estilo(campos).flexDirection)).toEqual(['row', 'row']);
    expect(estilo(screen.getByLabelText('Peso (kg) de Press banca')).fontSize).toBe(22);
  });

  it('con la letra grande, «Saltar» va debajo del nombre de su ejercicio, y los nombres crecen poco, para no partirse', async () => {
    await superserie();
    const fila = () => estilo(screen.getByText('Remo con barra').parent!);
    expect(fila()).toMatchObject({ flexDirection: 'row' });
    expect(screen.getByText('Remo con barra').props.maxFontSizeMultiplier).toBe(1.5);
    mockEscala = Math.fround(1.3);
    await tocar('Vuelta hecha');
    expect(screen.getByText('Vuelta 2 de 2')).toBeOnTheScreen();
    expect(fila()).toMatchObject({ flexDirection: 'column' });
  });

  /** Toca un botón de la última pregunta que ha salido. */
  const contestar = async (alerta: jest.SpyInstance, texto: string) => {
    const botones: { text: string; onPress?: () => void }[] = alerta.mock.calls.at(-1)[2];
    await act(async () => botones.find((boton) => boton.text === texto)?.onPress?.());
    await dejarPasar();
  };

  /** Tres series de press banca de 60 kg por 8, con la primera marcada, y de vuelta en la lista con el esfuerzo y la duración puestos. */
  async function conDosSinMarcar() {
    const app = await abrirElEditor();
    await anadir('Press banca', null, 3);
    for (const numero of [1, 2, 3]) {
      await tocarEtiqueta(`Serie ${numero}: Sin apuntar`);
      await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '60');
      await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    }
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Acabar');
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    return app;
  }
  const PREGUNTA = ['¿Hiciste también esto?', 'Press banca, serie 2. Press banca, serie 3.'];

  it('al guardar con series sin marcar pregunta si también se hicieron: con «Sí, guardarlo» se guardan todas', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const app = await conDosSinMarcar();
    await tocar('Guardar');
    await dejarPasar();
    expect(alerta).toHaveBeenCalledTimes(1);
    expect(alerta.mock.calls[0].slice(0, 2)).toEqual(PREGUNTA);
    // En Android, el primero va a la izquierda del todo y los otros dos, a la derecha.
    expect(alerta.mock.calls[0][2]?.map((boton) => boton.text)).toEqual(['Cancelar', 'No, quitarlo', 'Sí, guardarlo']);
    expect(guardados()).toBe(0);
    await contestar(alerta, 'Cancelar');
    expect(guardados()).toBe(0);
    expect(screen.getByLabelText('Serie 2: 60 kg × 8')).toBeOnTheScreen();
    await tocar('Guardar');
    await contestar(alerta, 'Sí, guardarlo');
    expect(app.getPathname()).toBe('/');
    expect(mockBase.mirar('SELECT COUNT(*) AS n FROM serie')).toEqual([{ n: 3 }]);
  });

  it('con «No, quitarlo» se guarda solo lo marcado', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const app = await conDosSinMarcar();
    await tocar('Guardar');
    await contestar(alerta, 'No, quitarlo');
    expect(app.getPathname()).toBe('/');
    expect(mockBase.mirar('SELECT ronda FROM serie')).toEqual([{ ronda: 1 }]);
  });

  it('si falta algo más, se dice antes de preguntar', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    await conDosSinMarcar();
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '');
    await tocar('Guardar');
    await dejarPasar();
    expect(alerta).not.toHaveBeenCalled();
    expect(screen.getByText(/^Falta la duración/)).toBeOnTheScreen();
  });

  it('guardar entrenando deja de entrenar: la serie de la pantalla se queda con sus números y se pregunta por ella', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Serie hecha');
    await tocar('Lista');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    await dejarPasar();
    expect(screen.getByText(/^Falta el esfuerzo/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Serie 2: 8 reps')).toBeOnTheScreen();
    expect(enElBorrador().directo).toBeNull();
    await tocarEtiqueta('7, duro');
    await tocar('Guardar');
    expect(alerta.mock.calls.at(-1)?.[1]).toBe('Press banca, serie 2.');
  });

  it('elegir el esfuerzo, o un día que no es hoy, deja de entrenar sin mover la lista ni avisar', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Lista');
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
    const desplazar = ScrollView.prototype.scrollTo as jest.Mock;
    desplazar.mockClear();
    // Las notas y la duración no cambian nada.
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'Con cinturón');
    await dejarPasar();
    expect(enElBorrador().directo).not.toBeNull();
    await tocarEtiqueta('7, duro');
    await dejarPasar();
    expect(enElBorrador()).toMatchObject({ directo: null, esfuerzo: 7 });
    expect(entrenando()).toBe(false);
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    expect(desplazar).not.toHaveBeenCalled();
    // Se puede seguir. Aceptar el día de hoy no cambia nada, y elegir otro lo acaba otra vez.
    await tocar('Seguir entrenando');
    await tocar('Lista');
    const hoy = await elegirElDia(0);
    expect(enElBorrador().directo).not.toBeNull();
    expect(enElBorrador().fecha).toBe(fechaLocal(hoy));
    const ayer = await elegirElDia(1);
    expect(enElBorrador()).toMatchObject({ directo: null, fecha: fechaLocal(ayer) });
  });

  it('una lista sin hacer que se intenta guardar dice que no hace falta: se queda ahí hasta tocar «Entrenar»', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await anadir('Press banca');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    anuncio.mockClear();
    await tocar('Guardar');
    await dejarPasar();
    const DICE = [
      'Si todavía no lo has hecho, no hace falta guardarlo: se queda aquí hasta que toques «Entrenar».',
      'Falta el esfuerzo, del 1 al 10.',
      'Falta la duración, en minutos.',
    ];
    for (const linea of DICE) expect(screen.getByText(linea)).toBeOnTheScreen();
    // El lector de pantalla lo dice todo, para quien ya lo hizo y no sabe qué le falta.
    expect(anuncio.mock.calls).toEqual([[DICE.join(' ')]]);
    expect(guardados()).toBe(0);
  });

  /** La app se va o vuelve a primer plano: se lo dice a todo lo que escucha a AppState, que en Jest está simulado. */
  const cambiaLaApp = (estado: 'active' | 'background') =>
    act(async () => jest.mocked(AppState.addEventListener).mock.calls.forEach(([, oyente]) => oyente(estado)));

  /** Deja pasar el tiempo hasta mañana a las 12:34. */
  async function hastaManana() {
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    manana.setHours(12, 34, 0, 0);
    await dejarPasar(manana.getTime() - Date.now());
  }

  it.each([
    ['Ayer', 1],
    ['Hoy', 0],
  ])('una lista preparada ayer que se guarda sin entrenar pregunta cuándo se hizo: con «%s» lleva ese día', async (dia, hace) => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const app = await abrirElEditor();
    await anadir('Press banca');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await hastaManana();
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    await dejarPasar();
    expect(alerta.mock.calls.at(-1)?.[0]).toBe('¿Cuándo hiciste este entreno?');
    expect(alerta.mock.calls.at(-1)?.[2]?.map((boton) => boton.text)).toEqual(['Cancelar', 'Ayer', 'Hoy']);
    expect(guardados()).toBe(0);
    await contestar(alerta, dia);
    expect(app.getPathname()).toBe('/');
    const cuando = new Date();
    cuando.setDate(cuando.getDate() - hace);
    const [entreno] = mockBase.mirar<{ fecha: string; hora: string }>('SELECT fecha, hora FROM entreno');
    expect(entreno.fecha).toBe(fechaLocal(cuando));
    if (dia === 'Hoy') expect(entreno.hora).toBe('12:34');
  });

  it('si la lista se preparó hace más días, el botón de ese día lo dice entero', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    await abrirElEditor();
    await anadir('Press banca');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    jest.setSystemTime(Date.now() + 3 * 24 * 60 * MINUTO);
    await cambiaLaApp('active');
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    expect(alerta.mock.calls.at(-1)?.[2]?.[1].text).toMatch(
      /^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) [0-9]{1,2} de [a-z]+( de [0-9]{4})?$/,
    );
  });

  it.each([
    ['Sí, guardarlo', 'Hoy', 0, 2],
    ['No, quitarlo', 'Ayer', 1, 1],
  ])('si ayer solo se apuntó una carrera, después de «%s» pregunta cuándo se hizo: con «%s» lleva ese día', async (series, dia, hace, bloques) => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const app = await abrirElEditor();
    await anadir('Press banca');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    await tocar('Entrenar');
    await tocar('Acabar');
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2,5');
    await hastaManana();
    await tocarEtiqueta('7, duro');
    await fireEvent.changeText(screen.getByLabelText('Duración en minutos'), '45');
    await tocar('Guardar');
    expect(alerta.mock.calls.at(-1)?.slice(0, 2)).toEqual(['¿Hiciste también esto?', 'Press banca, serie 1.']);
    await contestar(alerta, series);
    expect(alerta).toHaveBeenCalledTimes(2);
    expect(alerta.mock.calls.at(-1)?.[0]).toBe('¿Cuándo hiciste este entreno?');
    expect(guardados()).toBe(0);
    await contestar(alerta, dia);
    expect(app.getPathname()).toBe('/');
    const cuando = new Date();
    cuando.setDate(cuando.getDate() - hace);
    expect(mockBase.mirar('SELECT fecha FROM entreno')).toEqual([{ fecha: fechaLocal(cuando) }]);
    expect(mockBase.mirar('SELECT COUNT(*) AS n FROM bloque')).toEqual([{ n: bloques }]);
  });

  /** Sale hasta «Apuntar un entreno» y vuelve a tocar «Gimnasio», como al abrir la app otra vez. */
  async function salirYVolver(despues = 0) {
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await testRouter.back('/apuntar');
    await dejarPasar(despues);
    await tocarAlSalir('Gimnasio, tienes uno a medias');
    await dejarPasar(100);
  }

  it('con un entreno en marcha, tocar «Gimnasio» lleva directo a «Entrenar»', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await salirYVolver();
    expect(entrenando()).toBe(true);
    expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
  });

  it('un entreno que se quedó a medias hace más de cuatro horas sale en la lista, sin el botón y con el porqué', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await salirYVolver(4 * 60 * MINUTO + MINUTO);
    await tocarAlSalir('Ver la lista');
    await dejarPasar(100);
    expect(entrenando()).toBe(false);
    expect(screen.queryByText('Seguir entrenando')).toBeNull();
    expect(screen.getByText(/^Este entreno es de (hoy|ayer)\. Guárdalo o descártalo para empezar otro\.$/)).toBeOnTheScreen();
  });

  it('en la lista, ya acabado, el botón se cambia por el porqué solo, sin salir y volver, cuando pasan las cuatro horas', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Acabar');
    await dejarPasar(4 * 60 * MINUTO - 2 * MINUTO);
    expect(screen.getByText('Seguir entrenando')).toBeOnTheScreen();
    await dejarPasar(3 * MINUTO);
    expect(screen.queryByText('Seguir entrenando')).toBeNull();
    expect(screen.getByText(/^Este entreno es de/)).toBeOnTheScreen();
  });

  it('al volver a la app después de cuatro horas, sale la lista, por el principio', async () => {
    const desplazar = conMedidas();
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Lista');
    await tocar('Seguir entrenando');
    await dejarPasar(3 * 60 * MINUTO);
    await cambiaLaApp('active');
    expect(entrenando()).toBe(true);
    await dejarPasar(60 * MINUTO + MINUTO);
    desplazar.mockClear();
    await cambiaLaApp('active');
    expect(entrenando()).toBe(false);
    for (const bloque of screen.getByTestId('bloques').children) {
      await fireEvent.layout(bloque as ReturnType<typeof screen.getByText>, MIDE);
    }
    await fireEvent.layout(screen.getByTestId('duracion'), MIDE);
    expect(desplazar).not.toHaveBeenCalled();
  });

  it('si después de cuatro horas estaba abierto el selector, se cierra: lo que se eligiera en él seguiría con el entreno de antes', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Otro ejercicio');
    await dejarPasar(3 * 60 * MINUTO);
    await cambiaLaApp('active');
    expect(screen.getByTestId('selector')).toBeOnTheScreen();
    await dejarPasar(60 * MINUTO + MINUTO);
    await cambiaLaApp('active');
    expect(screen.queryByTestId('selector')).toBeNull();
    expect(entrenando()).toBe(false);
    expect(screen.getByText(/^Este entreno es de/)).toBeOnTheScreen();
  });

  it('si al pasar las cuatro horas quedaba puesto un aviso, se quita: «Deshacer» seguiría con el entreno de antes', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await cambiaLaApp('background');
    // Android para los temporizadores: aunque pasen horas, el aviso sigue ahí al volver.
    jest.setSystemTime(Date.now() + 5 * 60 * MINUTO);
    anuncio.mockClear();
    await cambiaLaApp('active');
    expect(entrenando()).toBe(false);
    expect(screen.queryByText('Deshacer')).toBeNull();
    expect(screen.getByText(/^Este entreno es de/)).toBeOnTheScreen();
    expect(anuncio.mock.calls).toEqual([['Lista del entreno.']]);
  });

  it.each<[string, () => Promise<void>, string]>([
    ['con «Acabar»', () => tocar('Acabar'), 'Entreno acabado'],
    [
      'al elegir el esfuerzo',
      async () => {
        await tocar('Lista');
        await tocarEtiqueta('7, duro');
      },
      'Serie 1 hecha',
    ],
  ])('si se acabó %s justo antes de irse, el aviso también se quita: «Deshacer» lo pondría otra vez en marcha', async (_como, acabarlo, elAviso) => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await acabarlo();
    expect(screen.getByText(elAviso)).toBeOnTheScreen();
    await cambiaLaApp('background');
    jest.setSystemTime(Date.now() + 5 * 60 * MINUTO);
    await cambiaLaApp('active');
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    expect(screen.getByText(/^Este entreno es de/)).toBeOnTheScreen();
  });

  it('irse un momento de la app y volver no quita el aviso: todavía se puede deshacer', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await cambiaLaApp('background');
    await dejarPasar(1000);
    await cambiaLaApp('active');
    await tocar('Deshacer');
    expect(screen.getByText('Serie 1 de 3')).toBeOnTheScreen();
  });

  it('preparando la lista, irse de la app con el selector abierto y volver no lo cierra', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Añadir ejercicio');
    expect(screen.getByTestId('selector')).toBeOnTheScreen();
    await cambiaLaApp('background');
    await dejarPasar(MINUTO);
    await cambiaLaApp('active');
    expect(screen.getByTestId('selector')).toBeOnTheScreen();
  });

  it('lo que se marca justo antes de irse de la app se guarda ya, por si el móvil la cierra', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await cambiaLaApp('background');
    await dejarPasar(100);
    expect(enElBorrador().bloques[0].vueltas[0].series[0].hecha).toEqual(expect.any(Number));
  });

  it('«Entrenar» tocado en casa, sin marcar nada, a la media hora vuelve a ser una lista, y empieza cuando se toque', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await salirYVolver(29 * MINUTO);
    expect(entrenando()).toBe(true);
    await salirYVolver(2 * MINUTO);
    expect(entrenando()).toBe(false);
    // En la página de Gimnasio: no dice «Seguir entrenando».
    await tocar('Entrenar');
    await dejarPasar(100);
    expect(entrenando()).toBe(true);
    expect(screen.getByLabelText('Llevas 0 minutos')).toBeOnTheScreen();
  });

  it('«Entrenar» pone el día y la hora de ahora a una lista preparada otro día', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    manana.setHours(12, 34, 0, 0);
    await dejarPasar(manana.getTime() - Date.now());
    expect(screen.getByText(/^Ayer, /)).toBeOnTheScreen();
    await tocar('Entrenar');
    await tocar('Lista');
    expect(screen.getByText('Hoy, 12:34')).toBeOnTheScreen();
  });

  it('en la lista, «Hacer ahora» cambia lo que toca; lo hecho lleva «Quitar la marca», y sin entrenar no sale ninguno', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await anadir('Remo con barra', 'Espalda', 2);
    // Sin entrenar no se marca nada en la lista.
    for (const texto of ['Hacer ahora', 'Serie hecha', /^Quitar la marca/]) expect(screen.queryByText(texto)).toBeNull();
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Lista');
    const [, delRemo] = screen.getAllByLabelText(/^Serie 2: /);
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(delRemo);
    await tocar('Hacer ahora');
    expect(entrenando()).toBe(true);
    expect(screen.getByText('Has cambiado de ejercicio')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Remo con barra' })).toBeOnTheScreen();
    expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
    await tocar('Deshacer');
    expect(screen.getByRole('header', { name: 'Press banca' })).toBeOnTheScreen();
    // En la misma, no hay nada que deshacer.
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
    await tocar('Lista');
    expect(screen.queryByTestId('panel')).toBeNull();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getAllByLabelText(/^Serie 2: /)[0]);
    await tocar('Hacer ahora');
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
    // Y la hecha se puede desmarcar: vuelve a tocar.
    await tocar('Lista');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getAllByLabelText(/^Serie 1: .*hecha$/)[0]);
    expect(screen.queryByText('Hacer ahora')).toBeNull();
    await tocar(/^Quitar la marca de las [0-9]{2}:[0-9]{2}$/);
    expect(screen.getByText('Marca quitada')).toBeOnTheScreen();
    await tocar('Seguir entrenando');
    expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  });

  it('la carrera de la lista lleva «Hacer ahora» solo entrenando, y dice «Saltada» si se saltó', async () => {
    await abrirElEditor();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await anadir('Press banca');
    expect(screen.queryByText('Hacer ahora')).toBeNull();
    await tocar('Entrenar');
    await tocar('Saltar esta carrera');
    await tocar('Lista');
    expect(screen.getByText('Saltada')).toBeOnTheScreen();
    await tocarEtiqueta('Hacer ahora la carrera en cinta');
    expect(entrenando()).toBe(true);
    expect(screen.getByRole('header', { name: 'Carrera en cinta' })).toBeOnTheScreen();
  });

  it('un entreno de ayer sin nada hecho no dice que se toque «Entrenar», que no está', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await elegirElDia(1);
    expect(screen.queryByText('Entrenar')).toBeNull();
    expect(screen.getByText('Escríbela.')).toBeOnTheScreen();
  });

  it('quitar en la lista lo que tocaba pasa a lo que viene', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await anadir('Remo con barra', 'Espalda', 2);
    await tocar('Entrenar');
    await tocar('Lista');
    await tocarEtiqueta('Quitar Press banca');
    await tocar('Seguir entrenando');
    expect(screen.getByRole('header', { name: 'Remo con barra' })).toBeOnTheScreen();
    // Con el aviso todavía puesto, se puede deshacer también desde aquí.
    await tocar('Deshacer');
    expect(screen.getByRole('header', { name: 'Press banca' })).toBeOnTheScreen();
  });

  it('sin ningún ejercicio y entrenando, se puede elegir uno', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Lista');
    await tocarEtiqueta('Quitar Press banca');
    await tocar('Seguir entrenando');
    expect(screen.getByRole('header', { name: 'Elige un ejercicio' })).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Otro ejercicio']);
  });

  /** Una superserie de press banca y remo con barra, con dos vueltas. */
  async function superserie() {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await anadir('Remo con barra', 'Espalda', 2);
    await tocar('Enlazar en superserie con Remo con barra');
    await tocar('Entrenar');
  }

  it('la vuelta que le falta a un ejercicio al enlazarlo no dice nada en la lista hasta que se entrena; entonces, «Saltada»', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await anadir('Remo con barra', 'Espalda');
    await tocar('Enlazar en superserie con Remo con barra');
    expect(screen.queryByText('Saltada')).toBeNull();
    await tocar('Entrenar');
    await tocar('Lista');
    expect(screen.getAllByText('Saltada')).toHaveLength(1);
  });

  it('una superserie va vuelta a vuelta, con una tarjeta por ejercicio, y se marca entera de una vez', async () => {
    await superserie();
    expect(screen.getByText('Vuelta 1 de 2')).toBeOnTheScreen();
    expect(screen.getAllByTestId('de-la-superserie')).toHaveLength(2);
    expect(deAbajo()).toEqual(['Marcar como vuelta hecha']);
    await fireEvent.changeText(screen.getByLabelText('Peso (kg) de Press banca'), '60');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Press banca'), '8');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Remo con barra'), '12');
    await tocar('Vuelta hecha');
    expect(screen.getByText('Vuelta 1 hecha')).toBeOnTheScreen();
    expect(screen.getByText('Vuelta 2 de 2')).toBeOnTheScreen();
    expect(numeros()).toEqual(['60', '8', '', '12']);
    await tocar('Vuelta hecha');
    // Acabada, se corrige cada ejercicio por separado.
    expect(screen.getByText('Vuelta 2 de 2')).toBeOnTheScreen();
    expect(screen.getByText('Press banca: 60 kg × 8')).toBeOnTheScreen();
    expect(screen.getByText('Remo con barra: 12 reps')).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Otro ejercicio', 'Otra vuelta de Press banca + Remo con barra', 'Acabar el entreno']);
    await dejarPasar();
    const [primera] = enElBorrador().bloques[0].vueltas;
    expect(primera.series[0].hecha).toBe(primera.series[1].hecha);
  });

  it('en una vuelta se salta un ejercicio, junto a su nombre, y se marca con el otro; si se saltan los dos, se salta la vuelta', async () => {
    await superserie();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getByLabelText('Saltar Press banca en esta vuelta'));
    expect(screen.getByText('Has saltado Press banca en la vuelta 1: no se guardará')).toBeOnTheScreen();
    expect(screen.getAllByTestId('de-la-superserie')).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Remo con barra' })).toBeOnTheScreen();
    // Un doble toque no salta también el otro ni marca la vuelta.
    await fireEvent.press(screen.getByLabelText('Saltar Remo con barra en esta vuelta'));
    await fireEvent.press(screen.getByText('Vuelta hecha'));
    expect(screen.getByText('Vuelta 1 de 2')).toBeOnTheScreen();
    // Justo después de «Deshacer», que vuelve a poner los dos, tampoco se marca.
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getByText('Deshacer'));
    expect(screen.getAllByTestId('de-la-superserie')).toHaveLength(2);
    await fireEvent.press(screen.getByText('Vuelta hecha'));
    expect(screen.getByText('Vuelta 1 de 2')).toBeOnTheScreen();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getByLabelText('Saltar Press banca en esta vuelta'));
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Remo con barra'), '12');
    await tocar('Vuelta hecha');
    expect(screen.getByText('Vuelta 2 de 2')).toBeOnTheScreen();
    for (const ejercicio of ['Press banca', 'Remo con barra']) {
      await dejarPasar(ESPERA_TRAS_CAMBIAR);
      await fireEvent.press(screen.getByLabelText(`Saltar ${ejercicio} en esta vuelta`));
    }
    // No queda nada: lo último hecho es la primera vuelta, y solo con el remo.
    expect(screen.getByText('Acabas de hacer')).toBeOnTheScreen();
    expect(screen.getByText('Vuelta 1 de 2')).toBeOnTheScreen();
    expect(screen.getByText('Remo con barra: 12 reps')).toBeOnTheScreen();
    expect(screen.queryByText(/^Press banca: /)).toBeNull();
  });

  it('un doble toque en «Saltar» de una superserie no suma nada al ejercicio que queda, que sale en ese sitio', async () => {
    await superserie();
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Press banca'), '8');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.press(screen.getByLabelText('Saltar Remo con barra en esta vuelta'));
    const subir = () => fireEvent.press(screen.getByLabelText('Subir Repeticiones de Press banca'));
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await subir();
    expect(numeros()).toEqual(['', '8']);
    await dejarPasar(1);
    await subir();
    await subir();
    expect(numeros()).toEqual(['', '10']);
  });

  it('«Corregir» abre los campos de lo que se acaba de hacer; en una superserie, «Saltar» quita el ejercicio que no se hizo', async () => {
    await superserie();
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Press banca'), '8');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Remo con barra'), '12');
    await tocar('Vuelta hecha');
    await tocar('Vuelta hecha');
    expect(screen.queryByTestId('campos')).toBeNull();
    await tocar('Corregir');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Press banca'), '6');
    await tocarEtiqueta('Subir Repeticiones de Press banca');
    await fireEvent.changeText(screen.getByLabelText('Repeticiones de Remo con barra'), '15');
    await tocarEtiqueta('Bajar Repeticiones de Remo con barra');
    expect(numeros()).toEqual(['', '7', '', '14']);
    await tocarEtiqueta('Saltar Remo con barra en esta vuelta');
    expect(screen.getByText('Has saltado Remo con barra en la vuelta 2: no se guardará')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Repeticiones de Remo con barra')).toBeNull();
    // Solo queda uno: ese no se puede saltar, para eso está quitar la marca.
    expect(screen.queryByText('Saltar')).toBeNull();
    await tocar('Listo');
    expect(screen.getByText('Press banca: 7 reps')).toBeOnTheScreen();
    await dejarPasar();
    expect(enElBorrador().bloques[0].vueltas[1].series).toMatchObject([
      { repeticiones: '7', hecha: expect.any(Number), saltada: false },
      { hecha: null, saltada: true },
    ]);
  });

  it('lo que se marca sin repeticiones sale ya abierto en «Acabas de hacer», porque así no se puede guardar', async () => {
    await abrirElEditor();
    await anadir('Press banca');
    await tocar('Entrenar');
    await fireEvent.changeText(screen.getByLabelText('Peso (kg)'), '60');
    await tocar('Serie hecha');
    expect(screen.getByText('Acabas de hacer')).toBeOnTheScreen();
    expect(numeros()).toEqual(['60', '']);
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    // Al escribirlas no se cierra solo.
    expect(numeros()).toEqual(['60', '8']);
    await tocar('Listo');
    expect(screen.getByText('60 kg × 8')).toBeOnTheScreen();
  });

  it('la carrera en cinta se elige en el selector, se marca y después se ofrece otro ejercicio', async () => {
    await abrirElEditor();
    await tocar('Entrenar');
    await elegir('Carrera en cinta');
    expect(screen.queryByTestId('selector')).toBeNull();
    expect(screen.getByText('Carrera en cinta añadida')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Carrera en cinta' })).toBeOnTheScreen();
    expect(deAbajo()).toEqual(['Saltar esta carrera', 'Marcar como carrera hecha']);
    expect(estilo(screen.getByTestId('campos')).flexDirection).toBeUndefined();
    expect(numeros()).toEqual(['', '']);
    const distancia = screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros');
    expect(estilo(distancia).fontSize).toBe(52);
    await fireEvent.changeText(distancia, '2');
    await tocarEtiqueta('Subir Distancia de la carrera en cinta, en kilómetros');
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta, en minutos'), '19');
    await tocarEtiqueta('Subir Tiempo de la carrera en cinta, en minutos');
    await tocar('Carrera hecha');
    expect(screen.getByText('Carrera en cinta hecha')).toBeOnTheScreen();
    expect(screen.getByText('2,5 km en 20 minutos')).toBeOnTheScreen();
    // Todavía no se ha hecho ninguna serie: no se ofrece acabar.
    expect(deAbajo()).toEqual(['Otro ejercicio']);
    expect(iconoDelGrande()).toEqual(['icono-mas', 'delante']);
  });

  it('la distancia de una carrera ya hecha se escribe en «Acabas de hacer», que sale con los campos abiertos', async () => {
    await abrirElEditor();
    await tocar('Entrenar');
    await elegir('Carrera en cinta');
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta, en minutos'), '20');
    await tocar('Carrera hecha');
    expect(screen.getByText('Acabas de hacer')).toBeOnTheScreen();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await fireEvent.changeText(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros'), '2');
    await tocarEtiqueta('Subir Distancia de la carrera en cinta, en kilómetros');
    await tocar('Listo');
    expect(screen.getByText('2,5 km en 20 minutos')).toBeOnTheScreen();
  });

  it('una carrera añadida en la lista mientras se entrena nace marcada y no cambia lo que toca', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    await tocar('Lista');
    // El selector que abre la lista no la lleva: tiene su botón.
    await tocar('Añadir ejercicio');
    expect(within(await screen.findByTestId('selector')).queryByText('Carrera en cinta')).toBeNull();
    await tocar('Cerrar');
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    // Se dice y se puede deshacer, por si era para correrla después.
    expect(screen.getByText('Carrera en cinta añadida como ya hecha')).toBeOnTheScreen();
    await tocar('Deshacer');
    expect(screen.queryByLabelText('Quitar la carrera en cinta')).toBeNull();
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    expect(screen.getByLabelText(/^Quitar la marca de las [0-9]{2}:[0-9]{2} de la carrera en cinta$/)).toBeOnTheScreen();
    await tocar('Seguir entrenando');
    expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
  });

  it('la que se añade después de acabar también nace marcada, y debajo de la duración se dice que va dentro', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    // Una preparada para el final, que no se corre: no suma sus minutos.
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta, en minutos'), '40');
    await tocar('Entrenar');
    await dejarPasar(25 * MINUTO);
    await tocar('Serie hecha');
    await tocar('Acabar');
    const HASTA = '25 minutos, desde que tocaste «Entrenar» hasta lo último que marcaste';
    expect(screen.getByText(`${HASTA}. Si no fue así, escríbelo.`)).toBeOnTheScreen();
    expect(screen.getByLabelText('Duración en minutos').props.placeholder).toBe('25');
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    expect(screen.getByLabelText(/^Quitar la marca de las [0-9]{2}:[0-9]{2} de la carrera en cinta \(la 2\.ª\)$/)).toBeOnTheScreen();
    expect(screen.getByText('Carrera en cinta añadida como ya hecha')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Tiempo de la carrera en cinta (la 2.ª), en minutos'), '20');
    expect(screen.getByText(`${HASTA}, con 20 minutos de carrera en cinta dentro. Si no fue así, escríbelo.`)).toBeOnTheScreen();
  });

  it('si solo se ha apuntado una carrera en la lista, al acabar el botón sigue siendo «Entrenar», y si es de otro día no queda nada', async () => {
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await tocar('Entrenar');
    await tocar('Lista');
    await tocarEtiqueta('Añadir una carrera en cinta, como el calentamiento');
    await tocar('Seguir entrenando');
    await tocar('Acabar');
    expect(screen.queryByText('Seguir entrenando')).toBeNull();
    expect(estilo(screen.getByRole('button', { name: 'Entrenar' })).backgroundColor).toBe(PALETAS.claro.primario);
    expect(screen.getByText('Escríbela, o toca «Entrenar» y se medirá sola.')).toBeOnTheScreen();
    // Ni el botón ni por qué no está: no se ha entrenado, se está apuntando.
    await elegirElDia(1);
    expect(screen.queryByTestId('pie')).toBeNull();
  });

  it('si el móvil no deja guardar el borrador, lo dicen la lista y «Entrenar», hasta que se puede', async () => {
    const AVISO = 'No se ha podido guardar el borrador: si cierras la app, se perderá lo último.';
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    await dejarPasar();
    const poner = espiar(jest.spyOn(ajustes, 'ponerAjusteEn')).mockRejectedValue(new Error('disco lleno'));
    await tocar('Entrenar');
    expect(screen.queryByText(AVISO)).toBeNull();
    await dejarPasar();
    expect(within(screen.getByTestId('centro')).getByText(AVISO)).toBeOnTheScreen();
    await tocar('Lista');
    expect(screen.getByText(AVISO)).toBeOnTheScreen();
    poner.mockRestore();
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'Con cinturón');
    await dejarPasar();
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('el lector de pantalla dice lo que sale: detrás del aviso si lo hay, y si no, solo', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await anadir('Press banca', null, 2);
    anuncio.mockClear();
    await tocar('Entrenar');
    expect(anuncio.mock.calls).toEqual([['Press banca, serie 1 de 2.']]);
    anuncio.mockClear();
    await tocar('Serie hecha');
    expect(anuncio.mock.calls).toEqual([['Serie 1 hecha. Se puede deshacer. Press banca, serie 2 de 2.']]);
    // Al irse el aviso no se repite, ni al cambiar un número.
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
    await fireEvent.changeText(screen.getByLabelText('Repeticiones'), '8');
    expect(anuncio).toHaveBeenCalledTimes(1);
    anuncio.mockClear();
    await tocar('Serie hecha');
    expect(anuncio.mock.calls).toEqual([['Serie 2 hecha. Se puede deshacer. No queda nada por hacer.']]);
    anuncio.mockClear();
    await tocar('Deshacer');
    expect(anuncio.mock.calls).toEqual([['Press banca, serie 2 de 2.']]);
  });

  it('al deshacer un «Saltar» de una superserie, el lector de pantalla dice lo que sale aunque sea la misma vuelta', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await superserie();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    anuncio.mockClear();
    await tocarEtiqueta('Saltar Press banca en esta vuelta');
    const SALE = 'La superserie de Press banca y Remo con barra, vuelta 1 de 2.';
    expect(anuncio.mock.calls).toEqual([[`Has saltado Press banca en la vuelta 1: no se guardará. Se puede deshacer. ${SALE}`]]);
    anuncio.mockClear();
    await tocar('Deshacer');
    expect(anuncio.mock.calls).toEqual([[SALE]]);
  });

  it('al volver a la lista lo dice el lector de pantalla: detrás del aviso si todavía se ve, y si no, solo', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await abrirElEditor();
    await anadir('Press banca', null, 3);
    await tocar('Entrenar');
    await tocar('Serie hecha');
    anuncio.mockClear();
    await tocar('Lista');
    expect(anuncio.mock.calls).toEqual([['Serie 1 hecha. Se puede deshacer. Lista del entreno.']]);
    // Al irse el aviso no se repite.
    await dejarPasar(SEGUNDOS_PARA_DESHACER * 1000);
    expect(anuncio).toHaveBeenCalledTimes(1);
    await tocar('Seguir entrenando');
    anuncio.mockClear();
    await tocar('Lista');
    expect(anuncio.mock.calls).toEqual([['Lista del entreno.']]);
    // Al acabar basta con lo que dice su aviso.
    await tocar('Seguir entrenando');
    anuncio.mockClear();
    await tocar('Acabar');
    expect(anuncio.mock.calls).toEqual([['Entreno acabado. Se puede deshacer.']]);
  });

  it('el botón de la lista se esconde con el teclado abierto', async () => {
    const teclado = conTeclado();
    await abrirElEditor();
    expect(screen.getByText('Entrenar')).toBeOnTheScreen();
    await teclado.abrir();
    expect(screen.queryByText('Entrenar')).toBeNull();
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    await teclado.cerrar();
    expect(screen.getByText('Entrenar')).toBeOnTheScreen();
    // Vuelve a salir donde estaban las teclas: no hace caso durante medio segundo.
    await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
    await fireEvent.press(screen.getByText('Entrenar'));
    expect(screen.queryByTestId('selector')).toBeNull();
    await dejarPasar(1);
    await fireEvent.press(screen.getByText('Entrenar'));
    expect(screen.getByTestId('selector')).toBeOnTheScreen();
  });

  it('la lista deja libre al final lo que mide su botón, y el aviso de deshacer sale por encima de él', async () => {
    await abrirElEditor();
    const final = () => StyleSheet.flatten(screen.getByTestId('editor').props.contentContainerStyle).paddingBottom;
    expect(final()).toBe(32);
    await fireEvent.layout(screen.getByTestId('pie'), { x: 0, y: 740, width: 390, height: 90 });
    expect(final()).toBe(90 + 32);
    await anadir('Press banca', null, 2);
    await tocar('Quitar esta serie');
    expect(estilo(screen.getByTestId('aviso-deshacer'))).toMatchObject({ bottom: 90 + 16 });
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 670, width: 358, height: 56 });
    expect(final()).toBe(90 + 32 + 56 + 16);
  });

  it('el pie de la lista va sobre la superficie, con su sombra hacia arriba; en un día ya pasado no hay pie, ni su hueco', async () => {
    await abrirElEditor();
    const final = () => StyleSheet.flatten(screen.getByTestId('editor').props.contentContainerStyle).paddingBottom;
    await fireEvent.layout(screen.getByTestId('pie'), { x: 0, y: 740, width: 390, height: 90 });
    expect(estilo(screen.getByTestId('pie'))).toMatchObject({
      paddingBottom: 20,
      backgroundColor: PALETAS.claro.superficie,
      boxShadow: sombraDelPie(PALETAS.claro),
    });
    await elegirElDia(1);
    expect(screen.queryByTestId('pie')).toBeNull();
    expect(final()).toBe(32);
  });

  it('al abrir una serie que tapa el botón de la lista, la lista se desplaza hasta verla entera', async () => {
    // Las vistas de las pruebas no miden: aquí el panel acaba 100 por debajo del borde de abajo de la ventana.
    const metodos = jest.requireActual<{ default: { measureInWindow: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    ).default;
    const alto = Dimensions.get('window').height;
    metodos.measureInWindow.mockImplementation((alMedir: (x: number, y: number, ancho: number, altura: number) => void) =>
      alMedir(0, alto - 100, 358, 200),
    );
    const desplazar = ScrollView.prototype.scrollTo as jest.Mock;
    try {
      await abrirElEditor();
      await fireEvent.layout(screen.getByTestId('pie'), { x: 0, y: 740, width: 390, height: 90 });
      await anadir('Press banca');
      desplazar.mockClear();
      await fireEvent.layout(screen.getByTestId('panel'), { x: 0, y: 0, width: 358, height: 200 });
      expect(desplazar.mock.calls).toEqual([[{ y: 100 + 90 + 16, animated: true }]]);
    } finally {
      metodos.measureInWindow.mockReset();
    }
  });

  it('al corregir un entreno guardado no se entrena ni se pregunta nada al guardarlo', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const entreno = gimnasioConCalentamiento(generadorDeIds(T0 + 1_000_000));
    await puertaDe(mockBase).escribir((tx) => guardarEntrenoEn(tx, entreno, { ahora: T0 }));
    await renderRouter(RUTAS, { initialUrl: '/historial' });
    await act(async () => router.push(`/apuntar/gimnasio?corregir=${entreno.id}`));
    await screen.findByText('Guardar los cambios');
    expect(screen.queryByTestId('pie')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'Corregido');
    await tocar('Guardar los cambios');
    await dejarPasar();
    expect(alerta).not.toHaveBeenCalled();
    expect(mockBase.mirar('SELECT notas FROM entreno')).toEqual([{ notas: 'Corregido' }]);
    expect(screen.queryByTestId('editor')).toBeNull();
  });
});
