import { act, fireEvent, within } from '@testing-library/react-native';
import { renderRouter, screen, testRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';

import Historial from '@/app/(pestanas)/historial';
import Pestanas from '@/app/(pestanas)/_layout';
import Inicio from '@/app/(pestanas)/index';
import Raiz from '@/app/_layout';
import Apuntar from '@/app/apuntar';
import ApuntarGimnasio from '@/app/apuntar/gimnasio';
import PaginaDeDisciplina from '@/app/disciplina/[disciplina]';
import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';
import { p } from '@/datos/base';
import * as ejercicios from '@/datos/ejercicios';
import type { BaseDePrueba } from '@/pruebas/baseDePrueba';
import { abrirBasePreparada } from '@/pruebas/datos';
import { PALETAS } from '@/tema/colores';

// La página de cada disciplina, entre «Apuntar un entreno» y el editor, en las
// pantallas de verdad y sobre la base de prueba, como en apuntar-gimnasio.test.tsx.
let mockBase: BaseDePrueba;
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: unknown }) => children,
  useSQLiteContext: () => mockBase,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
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
const ENTRENAR = /^Entrenar\. /;
const LISTA = /^Lista\. /;
const dejarPasar = (ms = 2000) => act(() => jest.advanceTimersByTimeAsync(ms));
/** Abrir una pantalla o cambiar algo se pinta al acabar una espera, y lo que viene después, como leer o escribir, en otra. */
const dejarPasarDos = async () => {
  await dejarPasar();
  await dejarPasar();
};
const borrador = () => {
  const [fila] = mockBase.mirar<{ valor: string }>("SELECT valor FROM ajuste WHERE clave = 'local.borrador.gimnasio'");
  return fila === undefined ? null : JSON.parse(fila.valor);
};
type App = Awaited<ReturnType<typeof renderRouter>>;
/** Las pantallas que hay, de abajo arriba, sin contar las pestañas si no están debajo. */
const pila = (app: App) => app.getRouterState()?.routes[0]?.state?.routes.map((ruta) => ruta.name);
/** Si se ve «Entrenar», y no la lista. */
const entrenando = () => screen.queryByTestId('entrenar') !== null;

/** Toca algo cuando sale, por lo que dice el lector de pantalla: antes del medio segundo no haría caso. */
async function tocar(etiqueta: string | RegExp) {
  await screen.findByRole('button', { name: etiqueta });
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(screen.getByRole('button', { name: etiqueta }));
}

/**
 * Un toque en un botón y otro en el mismo, o en otro, que se atiende un rato
 * después. En el móvil llegan los dos a la pantalla que se toca, aunque ya se haya
 * abierto otra: la que sale entra con una animación, y si el móvil se atasca al
 * abrirla, el segundo se atiende pasado el medio segundo.
 */
async function tocarConRetraso(uno: string | RegExp, otro: string | RegExp, ms: number) {
  await screen.findByRole('button', { name: uno });
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  const [primero, segundo] = [uno, otro].map((name) => screen.getByRole('button', { name }));
  await act(async () => {
    primero.props.onClick({});
    if (ms === A_LA_VEZ) segundo.props.onClick({});
  });
  if (ms !== A_LA_VEZ) {
    await dejarPasar(ms);
    await act(async () => segundo.props.onClick({}));
  }
  await dejarPasar();
}
/** El segundo se atiende antes de que se pinte nada de lo que ha hecho el primero. */
const A_LA_VEZ = 0;
const ENSEGUIDA = 100;
const ATASCADO = ESPERA_TRAS_CAMBIAR + 20;

/** Dos toques seguidos en lo mismo, el segundo antes de que haya cambiado nada. */
const tocarDosVeces = (etiqueta: string | RegExp) => tocarConRetraso(etiqueta, etiqueta, A_LA_VEZ);

/** Jest no mide la pantalla: lo que se busca en la lista está a 700 de su principio. Devuelve quien la desplaza. */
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
/** Los bloques de la lista del editor. */
const bloquesDeLaLista = () => screen.getByTestId('bloques').children as ReturnType<typeof screen.getByText>[];

/** Elige en el selector, que tampoco hace caso durante el primer medio segundo. */
async function elegir(texto: string) {
  const selector = await screen.findByTestId('selector');
  await dejarPasar(ESPERA_TRAS_CAMBIAR);
  await fireEvent.press(within(selector).getByText(texto));
}

/** Abre la página desde «Apuntar un entreno». */
async function abrirLaPagina() {
  const app = await renderRouter(RUTAS, { initialUrl: '/apuntar' });
  await tocar('Gimnasio');
  await screen.findByRole('button', { name: LISTA });
  return app;
}

/** Deja a medias una lista con estos ejercicios de pecho y vuelve a la página. */
async function prepararLaLista(...nombres: string[]) {
  const app = await abrirLaPagina();
  await tocar(LISTA);
  for (const nombre of nombres) {
    await tocar('Añadir ejercicio');
    await elegir(nombre);
  }
  await dejarPasar();
  await testRouter.back('/disciplina/gimnasio');
  await screen.findByText('Tienes uno a medias');
  return app;
}

/** Deja en el móvil un entreno a medias, escrito tal cual. */
const ponerBorrador = (borrador: object) =>
  mockBase.runAsync(
    'INSERT INTO ajuste (clave, valor, modificado) VALUES (:clave, :valor, :modificado)',
    p({ clave: 'local.borrador.gimnasio', valor: JSON.stringify(borrador), modificado: Date.now() }),
  );

/** Uno a medias en la lista, sin nada hecho. */
const UNO_A_MEDIAS = {
  formato: 3,
  id: '019a6e8c-0000-7000-8000-000000000001',
  selloLeido: null,
  fecha: '2026-11-07',
  hora: '18:05',
  bloques: [],
  minutos: '',
  esfuerzo: null,
  notas: 'Con prisa',
};

/** Lo que cada pantalla le pasa a la cabecera nativa, de abajo arriba. */
function cabeceras(): { hidden: unknown; title: unknown }[] {
  const todas: { hidden: unknown; title: unknown }[] = [];
  const recorrer = (nodo: ReturnType<typeof screen.getByText>) => {
    if (nodo.type === 'RNSScreenStackHeaderConfig') todas.push({ hidden: nodo.props.hidden, title: nodo.props.title });
    for (const hijo of nodo.children) if (typeof hijo !== 'string') recorrer(hijo);
  };
  recorrer(screen.root!);
  return todas;
}

/** Los botones de la página: todos, o solo los que ahora mismo hacen caso a un toque. */
function botones(cuales: 'todos' | 'los que hacen caso' = 'todos'): string[] {
  const nombres: string[] = [];
  const recorrer = (nodo: ReturnType<typeof screen.getByText>) => {
    if (cuales === 'los que hacen caso' && nodo.props.pointerEvents === 'box-only') return;
    if (nodo.props.onClick !== undefined) nombres.push(String(nodo.props.accessibilityLabel));
    for (const hijo of nodo.children) if (typeof hijo !== 'string') recorrer(hijo);
  };
  recorrer(screen.getByTestId('pagina'));
  return nombres;
}

describe('La página de Gimnasio', () => {
  beforeEach(async () => {
    mockBase?.cerrar();
    mockBase = await abrirBasePreparada();
  });
  afterEach(() => {
    jest.useRealTimers();
    espias.forEach((espia) => espia.mockRestore());
    espias.length = 0;
    mockAbajo = 0;
  });
  afterAll(() => mockBase.cerrar());

  it('se abre desde Apuntar, con la marca y el nombre en la cabecera y dos tarjetas; las demás disciplinas no se abren', async () => {
    const app = await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    for (const nombre of ['Hyrox', 'Calistenia', 'Carrera', 'Natación']) {
      expect(await screen.findByRole('button', { name: `${nombre}, pronto` })).toBeOnTheScreen();
    }
    await tocar('Hyrox, pronto');
    await dejarPasar();
    expect(app.getPathname()).toBe('/apuntar');
    await tocar('Gimnasio');
    await screen.findByRole('button', { name: LISTA });
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
    const titulo = screen.getByRole('header', { name: 'Gimnasio' });
    const [marca] = (titulo.parent as typeof titulo).children as (typeof titulo)[];
    expect(marca.props.testID).toBe('marca-de-disciplina');
    expect(marca).toHaveStyle({ backgroundColor: PALETAS.claro.disciplina.gimnasio.marca });
    expect(botones()).toEqual([
      'Entrenar. Serie a serie. Eliges los ejercicios sobre la marcha.',
      'Lista. Para prepararlo antes o apuntar uno que ya hiciste.',
    ]);
    expect(screen.queryByText('Tienes uno a medias')).toBeNull();
  });

  it('dos toques seguidos en «Gimnasio» abren una sola página, y en «Lista», un solo editor', async () => {
    const app = await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    await tocarDosVeces('Gimnasio');
    expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]']);
    await tocarDosVeces(LISTA);
    expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio']);
  });

  it.each([
    ['«Lista» y «Entrenar»', A_LA_VEZ, LISTA, ENTRENAR, ['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio'], false],
    ['«Lista» y «Entrenar»', ENSEGUIDA, LISTA, ENTRENAR, ['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio'], false],
    ['«Lista» y «Entrenar»', ATASCADO, LISTA, ENTRENAR, ['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio'], false],
    ['«Entrenar» y «Lista»', A_LA_VEZ, ENTRENAR, LISTA, ['apuntar/index', 'disciplina/[disciplina]'], true],
    ['«Entrenar» y «Lista»', ENSEGUIDA, ENTRENAR, LISTA, ['apuntar/index', 'disciplina/[disciplina]'], true],
    ['«Entrenar» y «Lista»', ATASCADO, ENTRENAR, LISTA, ['apuntar/index', 'disciplina/[disciplina]'], true],
  ])('%s tocados seguidos, el segundo atendido a los %i ms, cuentan por uno, el primero: el selector no se queda encima del editor', async (_, ms, uno, otro, quedan, conSelector) => {
    const app = await abrirLaPagina();
    await tocarConRetraso(uno, otro, ms);
    expect(pila(app)).toEqual(quedan);
    expect(screen.queryByTestId('selector', { includeHiddenElements: true }) !== null).toBe(conSelector);
  });

  it('en «Apuntar un entreno», nada más salir, «Gimnasio» no hace caso: el segundo toque de un doble toque caería en él', async () => {
    const app = await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Gimnasio' }));
    await dejarPasar();
    expect(app.getPathname()).toBe('/apuntar');
  });

  it('«Lista» abre la lista vacía, sin empezar nada, y al volver sin apuntar nada la página sigue igual', async () => {
    const app = await abrirLaPagina();
    await tocar(LISTA);
    await dejarPasar();
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(entrenando()).toBe(false);
    expect(screen.getByText('Añadir ejercicio')).toBeOnTheScreen();
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(borrador()).toBeNull();
    expect(botones()).toEqual([expect.stringMatching(ENTRENAR), expect.stringMatching(LISTA)]);
  });

  it('«Entrenar» deja elegir el primer ejercicio en la página, y si se cierra sin elegir no ha pasado nada', async () => {
    const app = await abrirLaPagina();
    await tocar(ENTRENAR);
    expect(await screen.findByText('Elige un ejercicio')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
    await tocar('Cerrar');
    await dejarPasar();
    expect(screen.queryByTestId('selector')).toBeNull();
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
    expect(borrador()).toBeNull();
  });

  it('al elegirlo se empieza con él, aunque se toque dos veces, y queda en el borrador', async () => {
    const app = await abrirLaPagina();
    await tocar(ENTRENAR);
    const selector = await screen.findByTestId('selector');
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    let ejercicio = within(selector).getByText('Press banca');
    while (ejercicio.props.onClick === undefined) ejercicio = ejercicio.parent!;
    await act(async () => {
      ejercicio.props.onClick({});
      ejercicio.props.onClick({});
    });
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio']);
    expect(entrenando()).toBe(true);
    // El selector era de la página, que ha quedado debajo: ya no está.
    expect(screen.queryByTestId('selector', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole('header', { name: 'Press banca' })).toBeOnTheScreen();
    expect(screen.getByText('Serie 1')).toBeOnTheScreen();
    expect(screen.getByText('Has añadido Press banca')).toBeOnTheScreen();
    await dejarPasar();
    expect(borrador()).toMatchObject({ directo: { desde: expect.any(Number) }, empezado: expect.any(Number) });
    expect(borrador().bloques).toHaveLength(1);
  });

  it('«Deshacer», al empezar, deja la lista como estaba, sin nada, y al volver la página tampoco dice que haya uno a medias', async () => {
    await abrirLaPagina();
    await tocar(ENTRENAR);
    await elegir('Press banca');
    await tocar('Deshacer');
    await dejarPasar();
    expect(entrenando()).toBe(false);
    expect(screen.queryByTestId('bloques')).toBeNull();
    expect(borrador()).toBeNull();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(botones()).toEqual([expect.stringMatching(ENTRENAR), expect.stringMatching(LISTA)]);
  });

  it('se puede empezar por la carrera en cinta', async () => {
    await abrirLaPagina();
    await tocar(ENTRENAR);
    await tocar('Carrera en cinta');
    await dejarPasar();
    expect(entrenando()).toBe(true);
    expect(screen.getByRole('header', { name: 'Carrera en cinta' })).toBeOnTheScreen();
    expect(screen.getByText('Carrera en cinta añadida')).toBeOnTheScreen();
    await dejarPasar();
    expect(borrador().bloques).toMatchObject([{ tipo: 'carrera', hecha: null }]);
  });

  it('con una lista preparada, su tarjeta va en el sitio de las dos, con su día y sus ejercicios, y «Entrenar» la empieza sin preguntar nada', async () => {
    const app = await prepararLaLista('Press banca', 'Press banca inclinado');
    expect(within(screen.getByTestId('a-medias')).getByRole('header', { name: 'Tienes uno a medias' })).toBeOnTheScreen();
    expect(screen.getByText(/^Hoy, [0-9]{2}:[0-9]{2}$/).props.accessibilityLabel).toMatch(/^Hoy, a las [0-9]{2}:[0-9]{2}$/);
    expect(screen.getByText('Press banca y Press banca inclinado')).toBeOnTheScreen();
    expect(botones()).toEqual(['Entrenar', 'Ver la lista']);
    expect(screen.getByRole('button', { name: 'Entrenar' })).toHaveStyle({ backgroundColor: PALETAS.claro.primario });
    expect(screen.getByRole('button', { name: 'Ver la lista' })).toHaveStyle({ backgroundColor: 'transparent' });
    await tocar('Entrenar');
    await dejarPasarDos();
    expect(screen.queryByTestId('selector')).toBeNull();
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(entrenando()).toBe(true);
    expect(screen.getByRole('header', { name: 'Press banca' })).toBeOnTheScreen();
    // No se ha añadido nada, así que no hay nada que deshacer; y haberlo empezado queda en el borrador.
    expect(screen.queryByTestId('aviso-deshacer')).toBeNull();
    expect(borrador().bloques).toHaveLength(2);
    expect(borrador().directo).not.toBeNull();
  });

  it('con un entreno en marcha, la página lleva a lo que tocaba o a la lista, por el ejercicio en el que se está', async () => {
    const desplazar = conMedidas();
    await prepararLaLista('Press banca', 'Press banca inclinado');
    await tocar('Entrenar');
    await tocar('Marcar como serie hecha');
    await tocar('Pasar a Press banca inclinado');
    await tocar('Lista');
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(botones()).toEqual(['Seguir entrenando', 'Ver la lista']);

    await tocar('Ver la lista');
    await dejarPasar();
    expect(entrenando()).toBe(false);
    expect(borrador().directo).not.toBeNull();
    desplazar.mockClear();
    // El primero ya está hecho, y la lista no se mueve por él.
    await fireEvent.layout(bloquesDeLaLista()[0], MIDE);
    expect(desplazar).not.toHaveBeenCalled();
    await fireEvent.layout(bloquesDeLaLista()[1], MIDE);
    expect(desplazar.mock.calls).toEqual([[{ y: 692, animated: false }]]);

    await testRouter.back('/disciplina/gimnasio');
    await tocar('Seguir entrenando');
    await dejarPasar();
    expect(entrenando()).toBe(true);
    expect(screen.getByRole('header', { name: 'Press banca inclinado' })).toBeOnTheScreen();
  });

  it('con uno en marcha, «Gimnasio» lleva directo a él, aunque se toque dos veces, con la página debajo para el botón atrás', async () => {
    const app = await prepararLaLista('Press banca');
    await tocar('Entrenar');
    await tocar('Marcar como serie hecha');
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await testRouter.back('/apuntar');
    await screen.findByRole('button', { name: 'Gimnasio, tienes uno a medias' });
    await tocarDosVeces('Gimnasio, tienes uno a medias');
    expect(entrenando()).toBe(true);
    expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio']);
    // La de debajo ya tiene lo suyo: al volver no sale en blanco.
    expect(screen.queryByText('Tienes uno a medias')).toBeNull();
    expect(screen.getByText('Tienes uno a medias', { includeHiddenElements: true })).toBeOnTheScreen();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(botones()).toEqual(['Seguir entrenando', 'Ver la lista']);
  });

  it.each([ENSEGUIDA, ATASCADO])(
    'con uno en marcha, dos toques en «Gimnasio», el segundo atendido a los %i ms, abren una sola página y un solo editor',
    async (ms) => {
      const app = await prepararLaLista('Press banca');
      await tocar('Entrenar');
      await dejarPasarDos();
      await testRouter.back('/disciplina/gimnasio');
      await testRouter.back('/apuntar');
      await tocarConRetraso('Gimnasio, tienes uno a medias', 'Gimnasio, tienes uno a medias', ms);
      // Con dos editores del mismo entreno, el de debajo podría escribir en el borrador encima de lo del otro.
      expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]', 'apuntar/gimnasio']);
    },
  );

  it('con uno a medias que no está en marcha, «Gimnasio» lleva a su página', async () => {
    const app = await prepararLaLista('Press banca');
    await testRouter.back('/apuntar');
    await tocar('Gimnasio, tienes uno a medias');
    await dejarPasar();
    expect(pila(app)).toEqual(['apuntar/index', 'disciplina/[disciplina]']);
    expect(botones()).toEqual(['Entrenar', 'Ver la lista']);
  });

  it('uno acabado y sin guardar se puede seguir, pero lo principal es la lista, donde se guarda', async () => {
    await prepararLaLista('Press banca');
    await tocar('Entrenar');
    await tocar('Marcar como serie hecha');
    await tocar('Acabar el entreno');
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar();
    expect(botones()).toEqual(['Seguir entrenando', 'Ver la lista']);
    expect(screen.getByRole('button', { name: 'Seguir entrenando' })).toHaveStyle({ backgroundColor: 'transparent' });
    expect(screen.getByRole('button', { name: 'Ver la lista' })).toHaveStyle({ backgroundColor: PALETAS.claro.primario });
  });

  it('a las cuatro horas de lo último, con la página abierta, ya no se puede seguir: queda la lista', async () => {
    await prepararLaLista('Press banca', 'Press banca inclinado');
    await tocar('Entrenar');
    await tocar('Marcar como serie hecha');
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar(4 * 60 * MINUTO - 2 * MINUTO);
    expect(botones()).toEqual(['Seguir entrenando', 'Ver la lista']);
    // «Ver la lista» sube al sitio del otro: durante medio segundo no hace caso.
    for (let i = 0; i < 180 && botones().length === 2; i += 1) await dejarPasar(1000);
    expect(botones()).toEqual(['Ver la lista']);
    expect(botones('los que hacen caso')).toEqual([]);
    await dejarPasar(ESPERA_TRAS_CAMBIAR);
    expect(botones('los que hacen caso')).toEqual(['Ver la lista']);
    expect(screen.getByRole('button', { name: 'Ver la lista' })).toHaveStyle({ backgroundColor: PALETAS.claro.primario });
  });

  it('uno de un día ya pasado, que se está apuntando, no se puede entrenar', async () => {
    await ponerBorrador({ ...UNO_A_MEDIAS, fechaElegida: true, deOtroDia: true });
    await renderRouter(RUTAS, { initialUrl: '/disciplina/gimnasio' });
    await screen.findByText('Tienes uno a medias');
    expect(screen.getByText('Todavía sin ejercicios')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Sábado 7 de noviembre( de 2026)?, a las 18:05$/)).toBeOnTheScreen();
    expect(botones()).toEqual(['Ver la lista']);
  });

  it('con la página abierta de noche, a las doce «Hoy» pasa a ser «Ayer»', async () => {
    await ponerBorrador({ ...UNO_A_MEDIAS, fecha: '2026-12-25', hora: '23:40' });
    await renderRouter(RUTAS, { initialUrl: '/apuntar' });
    jest.setSystemTime(new Date(2026, 11, 25, 23, 57));
    await tocar('Gimnasio, tienes uno a medias');
    expect(await screen.findByText('Hoy, 23:40')).toBeOnTheScreen();
    await dejarPasar(4 * MINUTO);
    expect(screen.getByText('Ayer, 23:40')).toBeOnTheScreen();
  });

  it('con uno a medias sin ejercicios, «Entrenar» deja elegir el primero y lo empieza sin perder lo escrito', async () => {
    await abrirLaPagina();
    await tocar(LISTA);
    await screen.findByLabelText('Notas');
    await fireEvent.changeText(screen.getByLabelText('Notas'), 'Con prisa');
    await dejarPasar();
    await testRouter.back('/disciplina/gimnasio');
    await screen.findByText('Todavía sin ejercicios');
    await tocar('Entrenar');
    await elegir('Press banca');
    await dejarPasarDos();
    expect(entrenando()).toBe(true);
    expect(borrador()).toMatchObject({ notas: 'Con prisa', bloques: [{ ejercicioIds: ['press-banca'] }] });
  });

  it('uno en marcha al que se le quitó el último ejercicio se sigue sin elegir nada antes, como desde la lista', async () => {
    const app = await prepararLaLista('Press banca');
    await tocar('Ver la lista');
    await fireEvent.changeText(await screen.findByLabelText('Notas'), 'Con prisa');
    await tocar('Entrenar');
    await tocar('Lista');
    await tocar('Quitar Press banca');
    await dejarPasarDos();
    expect(borrador()).toMatchObject({ bloques: [], directo: { toca: null } });
    await testRouter.back('/disciplina/gimnasio');
    await tocar('Seguir entrenando');
    await dejarPasarDos();
    expect(app.getPathname()).toBe('/apuntar/gimnasio');
    expect(entrenando()).toBe(true);
  });

  it('lo último que se cambia en la lista ya sale en la página, aunque se vuelva enseguida', async () => {
    await prepararLaLista('Press banca');
    await tocar('Ver la lista');
    await tocar('Añadir ejercicio');
    await elegir('Press banca inclinado');
    // Todavía no se ha escrito en el borrador, que espera un momento: se escribe al salir.
    expect(borrador().bloques).toHaveLength(1);
    await testRouter.back('/disciplina/gimnasio');
    await dejarPasar(50);
    expect(screen.getByText('Press banca y Press banca inclinado')).toBeOnTheScreen();
  });

  it('de un ejercicio que ya no se puede elegir sale su nombre, y en la lista se sigue apuntando', async () => {
    await prepararLaLista('Press banca');
    const retirado = mockBase.runAsync("UPDATE ejercicio SET borrado = 1 WHERE id = 'press-banca'", {});
    await dejarPasar();
    await retirado;
    await testRouter.back('/apuntar');
    await tocar('Gimnasio, tienes uno a medias');
    expect(await screen.findByText('Press banca')).toBeOnTheScreen();
    await tocar('Ver la lista');
    await tocar('Serie 1: Sin apuntar');
    expect(screen.getByLabelText('Peso (kg)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Repeticiones')).toBeOnTheScreen();
  });

  it('un entreno a medias que esta versión no sabe leer no cuenta, y la lista lo aparta', async () => {
    await ponerBorrador({ formato: 99 });
    await abrirLaPagina();
    expect(screen.queryByText('Tienes uno a medias')).toBeNull();
    await tocar(LISTA);
    expect(await screen.findByText(/no sabe leer/)).toBeOnTheScreen();
  });

  it('si había uno que no sabe leer, al empezar otro con «Entrenar» se abre la lista por el principio, que es donde se dice que se ha apartado', async () => {
    const desplazar = conMedidas();
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    await ponerBorrador({ formato: 99 });
    await abrirLaPagina();
    await tocar(ENTRENAR);
    anuncio.mockClear();
    await elegir('Press banca');
    await dejarPasarDos();
    expect(screen.getByText(/no sabe leer/)).toBeOnTheScreen();
    expect(entrenando()).toBe(false);
    // La lista no se va a lo que se acaba de elegir: lo que se dice arriba quedaría fuera de la vista.
    desplazar.mockClear();
    await fireEvent.layout(bloquesDeLaLista()[0], MIDE);
    expect(desplazar).not.toHaveBeenCalled();
    expect(anuncio.mock.calls).toEqual([['Has añadido Press banca. Se puede deshacer. Lista del entreno.']]);
    expect(mockBase.mirar("SELECT valor FROM ajuste WHERE clave = 'local.borrador.gimnasio.ilegible'")).toEqual([
      { valor: '{"formato":99}' },
    ]);
    // Lo elegido ya está en marcha: se sigue de un toque.
    expect(borrador()).toMatchObject({ bloques: [{ ejercicioIds: ['press-banca'] }], directo: { desde: expect.any(Number) } });
    await tocar('Seguir entrenando');
    expect(entrenando()).toBe(true);
  });

  it('nada de la página hace caso durante el medio segundo de después de salir, de cambiar o de cerrarse el selector', async () => {
    const espera = async () => {
      expect(botones().length).toBeGreaterThan(0);
      expect(botones('los que hacen caso')).toEqual([]);
      await dejarPasar(ESPERA_TRAS_CAMBIAR - 1);
      expect(botones('los que hacen caso')).toEqual([]);
      await dejarPasar(1);
      expect(botones('los que hacen caso')).toEqual(botones());
    };
    await abrirLaPagina();
    await espera();
    // Al quitarse el selector, sin elegir y eligiendo: el segundo toque caería en una de las dos tarjetas.
    await tocar(ENTRENAR);
    await tocar('Cerrar');
    await espera();
    await tocar(ENTRENAR);
    await elegir('Press banca');
    await dejarPasar();
    // Al volver, donde estaban las dos tarjetas está la del entreno a medias.
    await testRouter.back('/disciplina/gimnasio');
    await screen.findByText('Tienes uno a medias');
    await espera();
  });

  it('descartar vuelve a la página, también si el editor se abrió sin pasar por ella', async () => {
    const alerta = espiar(jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));
    const app = await renderRouter(RUTAS, { initialUrl: '/apuntar/gimnasio' });
    await screen.findByText('Añadir ejercicio');
    await tocar('Descartar este entreno');
    await act(async () => alerta.mock.calls[0][2]?.find((boton) => boton.text === 'Descartar')?.onPress?.());
    await dejarPasarDos();
    expect(app.getPathname()).toBe('/disciplina/gimnasio');
    expect(botones()).toEqual([expect.stringMatching(ENTRENAR), expect.stringMatching(LISTA)]);
  });

  it('en Android, la pila recibe un título vacío y TalkBack dice el nombre al abrirla y al volver, y no si queda debajo del editor', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    /** Lo que se ha dicho desde la última vez que se miró. */
    const dicho = () => {
      const textos = anuncio.mock.calls.map(([texto]) => texto);
      anuncio.mockClear();
      return textos;
    };
    dicho();
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await prepararLaLista('Press banca');
      expect(cabeceras()).toEqual([
        { hidden: false, title: 'Apuntar un entreno' },
        { hidden: false, title: '' },
      ]);
      // El nombre, al abrir la página y al volver a ella; en medio, que es la lista.
      expect(dicho()).toEqual(['Gimnasio', 'Lista del entreno.', 'Gimnasio']);
      await tocar('Entrenar');
      await dejarPasar();
      expect(dicho()).toEqual(['Press banca, serie 1.']);
      await tocar('Marcar como serie hecha');
      await dejarPasar();
      await testRouter.back('/disciplina/gimnasio');
      await testRouter.back('/apuntar');
      await screen.findByRole('button', { name: 'Gimnasio, tienes uno a medias' });
      dicho();
      await tocar('Gimnasio, tienes uno a medias');
      await dejarPasar();
      expect(entrenando()).toBe(true);
      expect(dicho()).toEqual(['Elige qué haces ahora.']);
    } finally {
      android.restore();
    }
  });

  it('en el iPhone, la pila recibe el nombre, que es lo que dice su botón atrás, y no se anuncia', async () => {
    const anuncio = espiar(jest.spyOn(AccessibilityInfo, 'announceForAccessibility'));
    anuncio.mockClear();
    await abrirLaPagina();
    await dejarPasar();
    expect(cabeceras().at(-1)).toEqual({ hidden: false, title: 'Gimnasio' });
    expect(anuncio).not.toHaveBeenCalled();
  });

  it('deja 16 a cada lado y 10 entre las dos tarjetas, y abajo, lo que tapa la barra del sistema y 32 más', async () => {
    mockAbajo = 48;
    await abrirLaPagina();
    expect(screen.getByRole('button', { name: LISTA }).parent).toHaveStyle({ paddingHorizontal: 16, gap: 10 });
    expect(StyleSheet.flatten(screen.getByTestId('pagina').props.contentContainerStyle)).toEqual({ paddingBottom: 80 });
  });

  it('si no se puede leer el móvil, lo dice, y deja de decirlo cuando se puede; lo que ya se leyó se queda', async () => {
    const NO_SE_PUDO = 'No se pudo leer lo que tienes a medias. (Error: disco roto)';
    const leer = espiar(jest.spyOn(ejercicios, 'leerEjercicios'));
    leer.mockRejectedValueOnce(new Error('disco roto'));
    await renderRouter(RUTAS, { initialUrl: '/disciplina/gimnasio' });
    expect(await screen.findByText(NO_SE_PUDO)).toBeOnTheScreen();
    expect(screen.queryByTestId('pagina')).toBeNull();
    /** Se va a otra pantalla y vuelve, que es cuando se lee otra vez. */
    const irYVolver = async () => {
      await testRouter.push('/apuntar');
      await dejarPasar();
      await testRouter.back('/disciplina/gimnasio');
      await dejarPasar();
    };
    await irYVolver();
    expect(screen.queryByText(NO_SE_PUDO)).toBeNull();
    expect(botones()).toHaveLength(2);
    leer.mockRejectedValue(new Error('disco roto'));
    await irYVolver();
    expect(screen.getByText(NO_SE_PUDO)).toBeOnTheScreen();
    expect(botones()).toHaveLength(2);
  });

  it('la dirección de otra disciplina lleva a «Apuntar un entreno»', async () => {
    const app = await renderRouter(RUTAS, { initialUrl: '/disciplina/hyrox' });
    await dejarPasar();
    expect(app.getPathname()).toBe('/apuntar');
  });
});
