/// <reference types="node" />
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { openDatabaseAsync } from 'expo-sqlite';
import { Platform } from 'react-native';

import { puertaDe } from '@/datos/base';
import { guardarEntrenoEn, type Entreno } from '@/datos/entrenos';
import { BaseMasNueva } from '@/datos/preparar';
import {
  archivosDeLaBase,
  archivosQueSePuedenCompartir,
  borrarArchivosDeLosDatos,
  casoDelFallo,
  copiarLaBaseEn,
  detalleDelFallo,
  faltaSitio,
  hayDatosQueGuardar,
  nombreDelArchivoDeLosDatos,
  prepararArchivoDeLosDatos,
  rutaDondeAbreLaBase,
  SinDatosQueGuardar,
} from '@/datos/rescate';
import { abrirBaseDePrueba, type BaseDePrueba } from '@/pruebas/baseDePrueba';
import { T0, abrirBasePreparada, generadorDeIds, gimnasioConCalentamiento } from '@/pruebas/datos';

// La copia de la base de la pantalla de rescate, con archivos de verdad: la
// base es de node:sqlite en una carpeta temporal, y expo-file-system va
// simulado sobre el disco, con sus mismas direcciones file://.

/**
 * El nombre de la base en estas pruebas: otro que el de verdad, para que una
 * prueba falle si el rescate no sigue a NOMBRE_DE_LA_BASE.
 */
const NOMBRE = 'quimera-pruebas.db';

/** El móvil simulado: carpetas, sitio libre, lo que no se deja borrar y lo que se ha intentado borrar. */
const mockMovil = {
  base: '' as string | null,
  cache: '',
  cacheRota: false,
  libre: Number.MAX_SAFE_INTEGER as number | null,
  sitioSinMirar: false,
  sinBorrar: new Set<string>(),
  /** Las carpetas que expo-file-system no deja leer, como en Expo Go lo que queda fuera de la carpeta del proyecto. */
  sinPermiso: [] as string[],
  /** La ruta de cada delete(), también los que el sistema no deja hacer. */
  borrados: [] as string[],
};

jest.mock('@/datos/movil', () => ({ NOMBRE_DE_LA_BASE: 'quimera-pruebas.db' }));

jest.mock('expo-sqlite', () => ({
  get defaultDatabaseDirectory() {
    return mockMovil.base;
  },
  openDatabaseAsync: jest.fn(),
}));

// Como expo-file-system 58: una dirección se descodifica una vez para dar la
// ruta; File.size da 0 sin el archivo; Directory.exists solo vale para
// carpetas, y list() da también las carpetas de dentro; create falla si la
// carpeta ya existe sin idempotent, o si falta la de arriba sin intermediates;
// el sitio libre puede ser null, como en el iPhone; y en una carpeta sin
// permiso de lectura, exists da false y list y delete lanzan, como hace el
// servicio de permisos de Expo Go, pero size da lo que mide, como en Android,
// que no mira el permiso al medir (comprobado en Expo Go de Android; en el
// iPhone daría 0, pero allí no se espera ninguna carpeta sin permiso). Cada
// delete() se apunta antes de hacerlo: en Windows, un archivo abierto no se
// deja borrar, y en el móvil sí.
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const ruta = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));
  const uri = (camino: string) => `file://${camino.split('/').map(encodeURIComponent).join('/')}`;
  const dentro = (carpeta: { uri: string }, nombre: string) => `${carpeta.uri.replace(/\/$/, '')}/${encodeURIComponent(nombre)}`;
  const sinLeer = (camino: string) => mockMovil.sinPermiso.some((carpeta) => camino.startsWith(carpeta));
  const esCarpeta = (camino: string) => !sinLeer(camino) && fs.existsSync(camino) && fs.statSync(camino).isDirectory();
  const borrar = (camino: string, nombre: string) => {
    mockMovil.borrados.push(camino);
    if (sinLeer(camino)) throw new Error(`Sin permiso para ${camino}.`);
    if (mockMovil.sinBorrar.has(nombre)) throw new Error(`No se puede borrar ${nombre}.`);
    fs.rmSync(camino, { recursive: true });
  };
  class MockFile {
    readonly uri: string;
    constructor(...partes: [string] | [{ uri: string }, string]) {
      this.uri = partes.length === 1 ? partes[0] : dentro(partes[0], partes[1]);
    }
    get name() {
      return ruta(this.uri).split('/').pop() ?? '';
    }
    get exists() {
      const camino = ruta(this.uri);
      return !sinLeer(camino) && fs.existsSync(camino) && fs.statSync(camino).isFile();
    }
    get size() {
      const camino = ruta(this.uri);
      return fs.existsSync(camino) && fs.statSync(camino).isFile() ? fs.statSync(camino).size : 0;
    }
    delete() {
      borrar(ruta(this.uri), this.name);
    }
  }
  class MockDirectory {
    readonly uri: string;
    constructor(...partes: [string] | [{ uri: string }, string]) {
      this.uri = partes.length === 1 ? partes[0] : dentro(partes[0], partes[1]);
    }
    get name() {
      return ruta(this.uri).replace(/\/$/, '').split('/').pop() ?? '';
    }
    get exists() {
      return esCarpeta(ruta(this.uri));
    }
    create({ intermediates = false, idempotent = false }: { intermediates?: boolean; idempotent?: boolean } = {}) {
      const camino = ruta(this.uri);
      if (fs.existsSync(camino)) {
        if (!idempotent) throw new Error(`La carpeta ${camino} ya existe.`);
        return;
      }
      if (!intermediates && !fs.existsSync(camino.replace(/\/[^/]*$/, ''))) {
        throw new Error(`Falta la carpeta de arriba de ${camino}.`);
      }
      fs.mkdirSync(camino, { recursive: true });
    }
    list() {
      if (sinLeer(ruta(this.uri))) throw new Error(`Sin permiso para ${ruta(this.uri)}.`);
      return fs
        .readdirSync(ruta(this.uri))
        .map((nombre) => (esCarpeta(`${ruta(this.uri)}/${nombre}`) ? new MockDirectory(this, nombre) : new MockFile(this, nombre)));
    }
    delete() {
      borrar(ruta(this.uri), this.name);
    }
  }
  return {
    File: MockFile,
    Directory: MockDirectory,
    Paths: {
      get cache() {
        if (mockMovil.cacheRota) throw new Error('La caché no se deja mirar.');
        return new MockDirectory(uri(mockMovil.cache));
      },
      get availableDiskSpace() {
        if (mockMovil.sitioSinMirar) throw new Error('No se puede mirar el sitio libre.');
        return mockMovil.libre;
      },
    },
  };
});

let carpeta: string;
/** La carpeta de las bases, tal cual la da expo-sqlite. */
let carpetaDeLasBases: string;
/** La misma carpeta, como la deja Android al descodificarla. */
let carpetaDeLasBasesEnAndroid: string;
const abiertas: BaseDePrueba[] = [];
const cerradas: string[] = [];

/**
 * Una base del móvil de node:sqlite, que expo-sqlite simulado abre en la
 * carpeta de las bases. En Android, en la carpeta descodificada, como hace
 * expo-sqlite con Uri.parse.
 */
function abrirComoExpo(nombre: string): BaseDePrueba & { closeAsync: () => Promise<void> } {
  const enLaCarpeta = Platform.OS === 'android' ? carpetaDeLasBasesEnAndroid : carpetaDeLasBases;
  const db = abrirBaseDePrueba({ fichero: `${enLaCarpeta}/${nombre}` });
  abiertas.push(db);
  return {
    ...db,
    closeAsync: async () => {
      cerradas.push(nombre);
      db.cerrar();
    },
  };
}

beforeEach(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'quimera-rescate-')).replace(/\\/g, '/');
  // Como las carpetas del proyecto en Expo Go, estas llevan en su nombre caracteres que hay que
  // codificar. En Expo Go de Android, la de las bases no los lleva; aquí sí, para probar que el
  // rescate busca la base donde la abre expo-sqlite.
  carpetaDeLasBases = `${carpeta}/files/ExperienceData/%40anonymous%2Fquimera con espacio/SQLite`;
  carpetaDeLasBasesEnAndroid = `${carpeta}/files/ExperienceData/@anonymous/quimera con espacio/SQLite`;
  mockMovil.base = carpetaDeLasBases;
  mockMovil.cache = `${carpeta}/cache/ExperienceData/%40anonymous%2Fquimera con espacio`;
  mockMovil.cacheRota = false;
  mockMovil.libre = Number.MAX_SAFE_INTEGER;
  mockMovil.sitioSinMirar = false;
  mockMovil.sinBorrar = new Set();
  mockMovil.sinPermiso = [];
  mockMovil.borrados = [];
  mkdirSync(carpetaDeLasBases, { recursive: true });
  mkdirSync(mockMovil.cache, { recursive: true });
  cerradas.length = 0;
  jest.mocked(openDatabaseAsync).mockReset();
  jest.mocked(openDatabaseAsync).mockImplementation(async (nombre) => abrirComoExpo(nombre) as never);
});

afterEach(() => {
  // La base no se borra nunca: nada de lo que se intentó borrar está en las carpetas de la base.
  expect(mockMovil.borrados.filter((borrado) => borrado.startsWith(`${carpeta}/files/`))).toEqual([]);
  while (abiertas.length > 0) {
    try {
      abiertas.pop()?.cerrar();
    } catch {
      // Ya estaba cerrada.
    }
  }
  rmSync(carpeta, { recursive: true, force: true });
});

const ids = generadorDeIds();
const guardar = (db: BaseDePrueba, entreno: Entreno, ahora: number) =>
  puertaDe(db).escribir((tx) => guardarEntrenoEn(tx, entreno, { ahora }));

/**
 * La base del móvil en su carpeta, preparada y en modo WAL, con dos entrenos:
 * el primero ya en el archivo principal y el segundo todavía solo en el -wal.
 * La conexión se queda abierta, como la del intento que falló en el móvil.
 */
async function baseConElUltimoEnElWal(enLaCarpeta = carpetaDeLasBases): Promise<BaseDePrueba> {
  mkdirSync(enLaCarpeta, { recursive: true });
  const db = await abrirBasePreparada({ fichero: `${enLaCarpeta}/${NOMBRE}` });
  abiertas.push(db);
  await db.execAsync('PRAGMA wal_autocheckpoint = 0');
  await guardar(db, gimnasioConCalentamiento(ids, '2026-11-20'), T0);
  await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
  await guardar(db, gimnasioConCalentamiento(ids, '2026-11-25'), T0 + 1000);
  return db;
}

/** Los bytes de los archivos de la base, para ver que nada los cambia. */
const bytesDeLaBase = (enLaCarpeta = carpetaDeLasBases) => ({
  principal: readFileSync(`${enLaCarpeta}/${NOMBRE}`),
  wal: readFileSync(`${enLaCarpeta}/${NOMBRE}-wal`),
});

/** Lo que hay en una base de un archivo, abierta solo para leer. */
function mirarArchivo(ruta: string) {
  const db = new DatabaseSync(ruta, { readOnly: true });
  try {
    return {
      fechas: db
        .prepare('SELECT fecha FROM entreno ORDER BY fecha')
        .all()
        .map((fila) => fila.fecha),
      integridad: db.prepare('PRAGMA integrity_check').get()?.integrity_check,
    };
  } finally {
    db.close();
  }
}

const rutaDe = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));
const carpetaDelRescate = () => `${mockMovil.cache}/rescate`;
const enLaCache = () => (existsSync(carpetaDelRescate()) ? readdirSync(carpetaDelRescate()).sort() : []);

/** Cambia Platform.OS a 'android' mientras dura lo que se le pasa. */
async function enAndroid<T>(hacer: () => Promise<T> | T): Promise<T> {
  const sistema = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    return await hacer();
  } finally {
    sistema.restore();
  }
}

describe('El caso de cada fallo de la base', () => {
  const conSitio = { faltaSitio: false };
  const conElMovilLleno = { faltaSitio: true };
  const deExpo = (sqlite: string) =>
    new Error(`Call to function 'NativeStatement.runAsync' has been rejected.\n→ Caused by: ${sqlite}`);

  it('la base de una Quimera más nueva se reconoce por su clase, también dentro de otro error y con el móvil lleno', () => {
    expect(casoDelFallo(new BaseMasNueva(2, 1), conSitio)).toBe('masNueva');
    expect(casoDelFallo(new BaseMasNueva(2, 1), conElMovilLleno)).toBe('masNueva');
    // Así llega a la pantalla: dentro del error propio del rescate.
    const envuelta = new Error('No se pudo abrir la base.', { cause: new BaseMasNueva(2, 1) });
    expect(casoDelFallo(envuelta, conSitio)).toBe('masNueva');
    expect(casoDelFallo(envuelta, conElMovilLleno)).toBe('masNueva');
    // El mismo texto sin la clase no basta.
    expect(casoDelFallo(new Error(new BaseMasNueva(2, 1).message), conSitio)).toBe('otro');
  });

  it.each([
    'Error code 11: database disk image is malformed',
    'Error code 26: file is not a database',
    'database disk image is malformed',
    'file is not a database',
  ])('«%s» es una base dañada, también con el móvil lleno', (sqlite) => {
    expect(casoDelFallo(deExpo(sqlite), conSitio)).toBe('danada');
    expect(casoDelFallo(new Error(sqlite), conElMovilLleno)).toBe('danada');
  });

  it.each(['Error code 13: database or disk is full', 'database or disk is full'])('«%s» es el móvil sin sitio', (sqlite) => {
    expect(casoDelFallo(deExpo(sqlite), conSitio)).toBe('sinSitio');
  });

  it('cada forma del error de SQLite cuenta por su cuenta: el código, aunque el texto sea otro, y el texto sin código', () => {
    expect(casoDelFallo(deExpo('Error code 11: otra cosa'), conSitio)).toBe('danada');
    expect(casoDelFallo(deExpo('Error code 26: otra cosa'), conSitio)).toBe('danada');
    expect(casoDelFallo(deExpo('Error code 13: otra cosa'), conSitio)).toBe('sinSitio');
    // Un execAsync que falla da el texto de SQLite sin el código, también al abrir la base.
    expect(casoDelFallo(new Error('database disk image is malformed'), conSitio)).toBe('danada');
    expect(casoDelFallo(new Error('file is not a database'), conSitio)).toBe('danada');
    expect(casoDelFallo(new Error('database or disk is full'), conSitio)).toBe('sinSitio');
  });

  it('el esquema dañado y el formato que no se entiende, tal como llegan de un execAsync, son una base dañada', () => {
    // El primer execAsync de la preparación carga el esquema: con él dañado, SQLite da el código 11 con este texto.
    const esquema = new Error('malformed database schema (entreno) - near "TABLX": syntax error');
    expect(casoDelFallo(esquema, conSitio)).toBe('danada');
    expect(casoDelFallo(esquema, conElMovilLleno)).toBe('danada');
    expect(casoDelFallo(new Error('unsupported file format'), conSitio)).toBe('danada');
  });

  it('con menos sitio libre que lo que miden la base y su -wal, otro fallo también es el móvil sin sitio', () => {
    expect(casoDelFallo(deExpo('Error code 10: disk I/O error'), conElMovilLleno)).toBe('sinSitio');
    expect(casoDelFallo(deExpo('Error code 10: disk I/O error'), conSitio)).toBe('otro');
  });

  it('mira también los errores que lleva dentro, y no da vueltas con uno que se contiene a sí mismo', () => {
    const dentro = new Error('No se pudo preparar.', { cause: new Error('Error code 13: database or disk is full') });
    expect(casoDelFallo(dentro, conSitio)).toBe('sinSitio');
    const circular = new Error('Las migraciones dejan claves foráneas rotas.');
    circular.cause = circular;
    expect(casoDelFallo(circular, conSitio)).toBe('otro');
  });

  it('los demás fallos, y lo que no es un error, son «otro»; los códigos se miran enteros', () => {
    expect(casoDelFallo(new Error('Las migraciones de la base no coinciden con las del código.'), conSitio)).toBe('otro');
    expect(casoDelFallo('texto suelto', conSitio)).toBe('otro');
    expect(casoDelFallo(null, conSitio)).toBe('otro');
    expect(casoDelFallo(undefined, conSitio)).toBe('otro');
    expect(casoDelFallo(deExpo('Error code 110: otra cosa'), conSitio)).toBe('otro');
    expect(casoDelFallo(deExpo('Error code 130: otra cosa'), conSitio)).toBe('otro');
    expect(casoDelFallo(deExpo('Error code 261: otra cosa'), conSitio)).toBe('otro');
  });
});

describe('El detalle de un fallo', () => {
  it('da el error y los que lleva dentro, cada uno en su línea, también el de SQLite', () => {
    const sqlite = new Error('Error code 11: database disk image is malformed');
    expect(detalleDelFallo(new Error('No se pudo abrir la base.', { cause: sqlite }))).toBe(
      'Error: No se pudo abrir la base.\nError: Error code 11: database disk image is malformed',
    );
    expect(detalleDelFallo(new Error('No se pudo abrir la base.', { cause: new BaseMasNueva(2, 1) }))).toBe(
      'Error: No se pudo abrir la base.\nBaseMasNueva: La base es de una Quimera más nueva que esta (versión 2 de la base y 1 de la app). Actualiza Quimera.',
    );
    expect(detalleDelFallo('texto suelto')).toBe('texto suelto');
    expect(detalleDelFallo(null)).toBe('');
  });

  it('para en cinco niveles, también con un error que se contiene a sí mismo', () => {
    const circular = new Error('Vuelta.');
    circular.cause = circular;
    expect(detalleDelFallo(circular)).toBe(Array(5).fill('Error: Vuelta.').join('\n'));
  });
});

describe('El nombre del archivo de los datos', () => {
  it('lleva la fecha y la hora locales, con dos cifras, y no empieza por «quimera-», como las copias', () => {
    expect(nombreDelArchivoDeLosDatos(new Date(2026, 10, 26, 1, 30))).toBe('rescate-quimera-2026-11-26-0130.db');
    expect(nombreDelArchivoDeLosDatos(new Date(2026, 0, 5, 9, 7))).toBe('rescate-quimera-2026-01-05-0907.db');
    expect(nombreDelArchivoDeLosDatos(new Date(2026, 11, 31, 23, 59))).toBe('rescate-quimera-2026-12-31-2359.db');
  });
});

describe('La copia de la base con VACUUM INTO', () => {
  it('trae también lo que todavía está en el -wal, sale sin el modo WAL y no cambia la base', async () => {
    await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    // El archivo principal solo no lleva el último entreno.
    writeFileSync(`${carpeta}/solo-el-principal.db`, antes.principal);
    expect(mirarArchivo(`${carpeta}/solo-el-principal.db`).fechas).toEqual(['2026-11-20']);

    // Una segunda conexión, como la del rescate, mientras la del intento fallido sigue abierta.
    const otra = abrirBaseDePrueba({ fichero: `${carpetaDeLasBases}/${NOMBRE}` });
    abiertas.push(otra);
    await copiarLaBaseEn(otra, `${carpeta}/copia.db`);
    otra.cerrar();

    const copia = readFileSync(`${carpeta}/copia.db`);
    expect(copia.subarray(0, 16).toString('latin1')).toBe(`SQLite format 3${String.fromCharCode(0)}`);
    // Los bytes 18 y 19 a 1: una base normal, que no busca ni crea un -wal a su lado.
    expect([copia[18], copia[19]]).toEqual([1, 1]);
    expect(mirarArchivo(`${carpeta}/copia.db`)).toEqual({ fechas: ['2026-11-20', '2026-11-25'], integridad: 'ok' });
    expect(existsSync(`${carpeta}/copia.db-wal`)).toBe(false);
    // Ya cerrada la segunda conexión, la base sigue igual: con la otra abierta, cerrar no pasa el -wal al principal.
    expect(bytesDeLaBase()).toEqual(antes);
  });

  it('falla con un archivo que no es una base, y no escribe nada en él', async () => {
    const rota = `${carpetaDeLasBases}/${NOMBRE}`;
    writeFileSync(rota, 'Esto no es una base de SQLite, aunque lo parezca por el nombre.');
    const db = abrirBaseDePrueba({ fichero: rota });
    abiertas.push(db);
    await expect(copiarLaBaseEn(db, `${carpeta}/copia.db`)).rejects.toThrow(/file is not a database/);
    expect(readFileSync(rota, 'utf8')).toBe('Esto no es una base de SQLite, aunque lo parezca por el nombre.');
  });
});

describe('Dónde abre expo-sqlite la base', () => {
  it('en Android, en la ruta descodificada, como la lee Uri.parse; en el iPhone, tal cual', () => {
    const ruta = '/data/files/ExperienceData/%40anonymous%2Fquimera-1a2b/SQLite/quimera.db';
    expect(rutaDondeAbreLaBase(ruta, 'android')).toBe('/data/files/ExperienceData/@anonymous/quimera-1a2b/SQLite/quimera.db');
    expect(rutaDondeAbreLaBase(ruta, 'ios')).toBe(ruta);
    // Un «%» suelto no se descodifica: la ruta se queda como está.
    expect(rutaDondeAbreLaBase('/data/files/100%/SQLite/quimera.db', 'android')).toBe('/data/files/100%/SQLite/quimera.db');
  });
});

describe('Los archivos de la base, tal cual', () => {
  it('da los dos con su dirección file://, codificada, y lo que miden; mirarlos no cambia la base', async () => {
    const db = await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    const { principal, wal } = archivosDeLaBase();
    expect(principal?.uri).toMatch(/^file:\/\/.*%2540anonymous%252Fquimera%20con%20espacio\/SQLite\/quimera-pruebas\.db$/);
    expect(rutaDe(principal?.uri ?? '')).toBe(`${carpetaDeLasBases}/${NOMBRE}`);
    expect(principal?.tamano).toBe(antes.principal.length);
    expect(rutaDe(wal?.uri ?? '')).toBe(`${carpetaDeLasBases}/${NOMBRE}-wal`);
    expect(wal?.tamano).toBe(antes.wal.length);
    faltaSitio();
    borrarArchivosDeLosDatos();
    expect(bytesDeLaBase()).toEqual(antes);
    // Después de pasar el -wal al principal, el -wal mide cero y no cuenta.
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(archivosDeLaBase().wal).toBeNull();
  });

  it('en Android, los busca donde los abre expo-sqlite, en la carpeta descodificada', async () => {
    mkdirSync(carpetaDeLasBasesEnAndroid, { recursive: true });
    writeFileSync(`${carpetaDeLasBasesEnAndroid}/${NOMBRE}`, 'la base');
    await enAndroid(() => {
      expect(rutaDe(archivosDeLaBase().principal?.uri ?? '')).toBe(`${carpetaDeLasBasesEnAndroid}/${NOMBRE}`);
      expect(archivosDeLaBase().principal?.tamano).toBe('la base'.length);
    });
    // En el iPhone, en la carpeta tal cual, donde no hay nada.
    expect(archivosDeLaBase().principal).toBeNull();
  });

  it('sin la base, o con ella vacía, no da ninguno', () => {
    expect(archivosDeLaBase()).toEqual({ principal: null, wal: null });
    writeFileSync(`${carpetaDeLasBases}/${NOMBRE}`, '');
    expect(archivosDeLaBase()).toEqual({ principal: null, wal: null });
  });

  it('busca la base que dice NOMBRE_DE_LA_BASE, y no otra', () => {
    writeFileSync(`${carpetaDeLasBases}/quimera.db`, 'otra base');
    writeFileSync(`${carpetaDeLasBases}/quimera.db-wal`, 'su -wal');
    expect(archivosDeLaBase()).toEqual({ principal: null, wal: null });
  });

  it.each([
    ['vacía', ''],
    ['null, como en el iPhone sin su carpeta de documentos', null],
  ])('sin la carpeta de las bases de expo-sqlite (%s), lo dice', (_, valor) => {
    mockMovil.base = valor;
    expect(() => archivosDeLaBase()).toThrow('expo-sqlite no da la carpeta de las bases.');
    // La lista para la pantalla no lanza: no hay ninguno que compartir.
    expect(archivosQueSePuedenCompartir()).toEqual([]);
  });

  it('los que se pueden compartir, en orden: el principal y, si tiene algo, su -wal; sin el principal, ninguno', async () => {
    expect(archivosQueSePuedenCompartir()).toEqual([]);
    const db = await baseConElUltimoEnElWal();
    const { principal, wal } = archivosDeLaBase();
    expect(archivosQueSePuedenCompartir()).toEqual([principal, wal]);
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(archivosQueSePuedenCompartir()).toEqual([archivosDeLaBase().principal]);
    // Un -wal suelto, sin el principal, no sirve.
    mockMovil.base = `${carpeta}/otra`;
    mkdirSync(mockMovil.base, { recursive: true });
    writeFileSync(`${mockMovil.base}/${NOMBRE}-wal`, 'algo');
    expect(archivosQueSePuedenCompartir()).toEqual([]);
  });
});

describe('Si falta sitio', () => {
  it('cuando queda menos sitio libre que lo que miden la base y su -wal', async () => {
    await baseConElUltimoEnElWal();
    const { principal, wal } = archivosDeLaBase();
    const mide = (principal?.tamano ?? 0) + (wal?.tamano ?? 0);
    mockMovil.libre = mide;
    expect(faltaSitio()).toBe(false);
    mockMovil.libre = mide - 1;
    expect(faltaSitio()).toBe(true);
  });

  it('si no se puede saber el sitio libre, o la carpeta de la base, no lo da por lleno', async () => {
    await baseConElUltimoEnElWal();
    // El iPhone da null cuando no puede mirarlo; Android, un número.
    mockMovil.libre = null;
    expect(faltaSitio()).toBe(false);
    mockMovil.libre = Number.NaN;
    expect(faltaSitio()).toBe(false);
    mockMovil.libre = 0;
    mockMovil.sitioSinMirar = true;
    expect(faltaSitio()).toBe(false);
    mockMovil.sitioSinMirar = false;
    mockMovil.base = null;
    expect(faltaSitio()).toBe(false);
  });

  it('mide la base y su -wal también donde expo-file-system no deja leerlos, como en Expo Go de Android', async () => {
    await baseConElUltimoEnElWal(carpetaDeLasBasesEnAndroid);
    const { principal, wal } = bytesDeLaBase(carpetaDeLasBasesEnAndroid);
    const mide = principal.length + wal.length;
    mockMovil.sinPermiso = [`${carpeta}/files/ExperienceData/@anonymous/`];
    await enAndroid(() => {
      expect(archivosDeLaBase()).toEqual({ principal: null, wal: null });
      mockMovil.libre = mide;
      expect(faltaSitio()).toBe(false);
      // Con un byte menos que la base y su -wal juntos: también cuenta el -wal.
      mockMovil.libre = mide - 1;
      expect(faltaSitio()).toBe(true);
    });
  });
});

describe('Si hay datos que guardar', () => {
  it('lo mira SQLite, en una conexión nueva que cierra: con la base preparada, sí', async () => {
    await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    await expect(hayDatosQueGuardar()).resolves.toBe(true);
    expect(openDatabaseAsync).toHaveBeenCalledWith(NOMBRE, { useNewConnection: true });
    expect(cerradas).toEqual([NOMBRE]);
    expect(bytesDeLaBase()).toEqual(antes);
  });

  it('con la base vacía, no', async () => {
    writeFileSync(`${carpetaDeLasBases}/${NOMBRE}`, '');
    await expect(hayDatosQueGuardar()).resolves.toBe(false);
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('con solo la cabecera, como la deja un primer arranque que falla antes de guardar ninguna migración, tampoco', async () => {
    const db = abrirBaseDePrueba({ fichero: `${carpetaDeLasBases}/${NOMBRE}` });
    abiertas.push(db);
    // La preparación pone el modo WAL antes de las migraciones: eso escribe la cabecera, en la página 1.
    await db.execAsync('PRAGMA journal_mode = WAL');
    expect(db.mirar('PRAGMA page_count')).toEqual([{ page_count: 1 }]);
    await expect(hayDatosQueGuardar()).resolves.toBe(false);
  });

  it('si cerrar su conexión falla, da igual lo que vio SQLite', async () => {
    writeFileSync(`${carpetaDeLasBases}/${NOMBRE}`, '');
    jest.mocked(openDatabaseAsync).mockImplementationOnce(async (nombre) => {
      const db = abrirComoExpo(nombre);
      return {
        ...db,
        closeAsync: async () => {
          await db.closeAsync();
          throw new Error('No se pudo cerrar.');
        },
      } as never;
    });
    await expect(hayDatosQueGuardar()).resolves.toBe(false);
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('si no se puede saber, sí: el botón se ofrece igual, y si falla, la pantalla lo dice', async () => {
    jest.mocked(openDatabaseAsync).mockRejectedValueOnce(new Error('Could not open database'));
    await expect(hayDatosQueGuardar()).resolves.toBe(true);
    writeFileSync(`${carpetaDeLasBases}/${NOMBRE}`, 'Esto no es una base de SQLite.');
    await expect(hayDatosQueGuardar()).resolves.toBe(true);
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('en Android, también donde expo-file-system no ve la base', async () => {
    await baseConElUltimoEnElWal(carpetaDeLasBasesEnAndroid);
    // Como pasa en Expo Go de Android: expo-sqlite abre la base fuera de lo que expo-file-system deja leer.
    mockMovil.sinPermiso = [`${carpeta}/files/ExperienceData/@anonymous/`];
    await enAndroid(async () => {
      expect(archivosDeLaBase()).toEqual({ principal: null, wal: null });
      await expect(hayDatosQueGuardar()).resolves.toBe(true);
    });
  });
});

describe('El archivo de los datos, en la caché', () => {
  const instante = new Date(2026, 10, 26, 1, 30);

  it('se hace con una conexión nueva, que se cierra, lleva todo, también el último entreno, y no cambia la base', async () => {
    await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    const uri = await prepararArchivoDeLosDatos(instante);
    expect(rutaDe(uri)).toBe(`${carpetaDelRescate()}/rescate-quimera-2026-11-26-0130.db`);
    expect(openDatabaseAsync).toHaveBeenCalledTimes(1);
    expect(openDatabaseAsync).toHaveBeenCalledWith(NOMBRE, { useNewConnection: true });
    expect(cerradas).toEqual([NOMBRE]);
    expect(mirarArchivo(rutaDe(uri))).toEqual({ fechas: ['2026-11-20', '2026-11-25'], integridad: 'ok' });
    expect(bytesDeLaBase()).toEqual(antes);
  });

  it('en Android, con la base donde la abre expo-sqlite, que expo-file-system no ve, se hace igual', async () => {
    await baseConElUltimoEnElWal(carpetaDeLasBasesEnAndroid);
    const antes = bytesDeLaBase(carpetaDeLasBasesEnAndroid);
    mockMovil.sinPermiso = [`${carpeta}/files/ExperienceData/@anonymous/`];
    const uri = await enAndroid(async () => {
      expect(archivosQueSePuedenCompartir()).toEqual([]);
      return prepararArchivoDeLosDatos(instante);
    });
    expect(mirarArchivo(rutaDe(uri)).fechas).toEqual(['2026-11-20', '2026-11-25']);
    expect(bytesDeLaBase(carpetaDeLasBasesEnAndroid)).toEqual(antes);
  });

  it('borra los archivos de otros días, deja los de hoy y rehace el del mismo minuto, con la carpeta ya hecha', async () => {
    await baseConElUltimoEnElWal();
    mkdirSync(carpetaDelRescate(), { recursive: true });
    writeFileSync(`${carpetaDelRescate()}/rescate-quimera-2026-11-25-2200.db`, 'de ayer');
    writeFileSync(`${carpetaDelRescate()}/rescate-quimera-2026-11-26-0100.db`, 'de hoy');
    writeFileSync(`${carpetaDelRescate()}/rescate-quimera-2026-11-26-0130.db`, 'del mismo minuto');
    const uri = await prepararArchivoDeLosDatos(instante);
    expect(enLaCache()).toEqual(['rescate-quimera-2026-11-26-0100.db', 'rescate-quimera-2026-11-26-0130.db']);
    expect(mirarArchivo(rutaDe(uri)).fechas).toEqual(['2026-11-20', '2026-11-25']);
    // Y otra vez, ya con todo hecho.
    expect(rutaDe(await prepararArchivoDeLosDatos(instante))).toBe(rutaDe(uri));
  });

  it('si la copia falla, no deja nada a medias, cierra la conexión, da el error y no cambia la base', async () => {
    await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    // Uno de otro día, que lleva todo sin cifrar: se borra antes de copiar, también si la copia falla.
    mkdirSync(carpetaDelRescate(), { recursive: true });
    writeFileSync(`${carpetaDelRescate()}/rescate-quimera-2026-11-25-2200.db`, 'de ayer');
    jest.mocked(openDatabaseAsync).mockImplementationOnce(async (nombre) => {
      const db = abrirComoExpo(nombre);
      return {
        ...db,
        runAsync: async (sql: string, parametros: Record<string, string>) => {
          // Empieza a escribir y se queda sin sitio.
          writeFileSync(parametros[':ruta'], 'a medias');
          throw new Error(`Call to function 'NativeStatement.runAsync' has been rejected.\n→ Caused by: Error code 13: database or disk is full (${sql})`);
        },
      } as never;
    });
    await expect(prepararArchivoDeLosDatos(instante)).rejects.toThrow('Error code 13: database or disk is full');
    expect(enLaCache()).toEqual([]);
    expect(cerradas).toEqual([NOMBRE]);
    expect(bytesDeLaBase()).toEqual(antes);
  });

  it('si no se puede abrir la base, da ese mismo error, sin nada que cerrar ni nada en la caché', async () => {
    await baseConElUltimoEnElWal();
    const antes = bytesDeLaBase();
    const error = new Error(`Could not open database ${carpetaDeLasBases}/${NOMBRE}`);
    jest.mocked(openDatabaseAsync).mockRejectedValueOnce(error);
    await expect(prepararArchivoDeLosDatos(instante)).rejects.toBe(error);
    expect(cerradas).toEqual([]);
    expect(enLaCache()).toEqual([]);
    expect(bytesDeLaBase()).toEqual(antes);
  });

  it('con una página de la base estropeada, VACUUM INTO falla como base dañada y no deja nada a medias', async () => {
    const db = await baseConElUltimoEnElWal();
    // La página donde empieza la tabla de los entrenos, llena de basura: el resto de la base se lee bien.
    const [{ rootpage }] = db.mirar<{ rootpage: number }>("SELECT rootpage FROM sqlite_schema WHERE name = 'entreno'");
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
    db.cerrar();
    const principal = `${carpetaDeLasBases}/${NOMBRE}`;
    const bytes = readFileSync(principal);
    const tamanoDePagina = bytes.readUInt16BE(16);
    bytes.fill(0xa5, (rootpage - 1) * tamanoDePagina, rootpage * tamanoDePagina);
    writeFileSync(principal, bytes);
    const error = await prepararArchivoDeLosDatos(instante).catch((e: unknown) => e);
    expect(String(error)).toMatch(/database disk image is malformed/);
    expect(casoDelFallo(error, { faltaSitio: false })).toBe('danada');
    // Llegó a VACUUM INTO, con la carpeta del rescate ya hecha, y borró el archivo a medias.
    expect(existsSync(carpetaDelRescate())).toBe(true);
    expect(enLaCache()).toEqual([]);
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('con una base cortada por la mitad, falla al mirar si hay datos, antes de empezar el archivo', async () => {
    const db = await baseConElUltimoEnElWal();
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
    db.cerrar();
    const principal = `${carpetaDeLasBases}/${NOMBRE}`;
    truncateSync(principal, Math.floor(readFileSync(principal).length / 2));
    const error = await prepararArchivoDeLosDatos(instante).catch((e: unknown) => e);
    expect(String(error)).toMatch(/database disk image is malformed/);
    expect(casoDelFallo(error, { faltaSitio: false })).toBe('danada');
    // Falló antes de empezar el archivo: ni siquiera hizo la carpeta del rescate.
    expect(existsSync(carpetaDelRescate())).toBe(false);
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('si el archivo a medias no se deja borrar, el error que da es el de la copia', async () => {
    await baseConElUltimoEnElWal();
    mockMovil.sinBorrar.add('rescate-quimera-2026-11-26-0130.db');
    jest.mocked(openDatabaseAsync).mockImplementationOnce(async (nombre) => {
      const db = abrirComoExpo(nombre);
      return {
        ...db,
        runAsync: async (_sql: string, parametros: Record<string, string>) => {
          writeFileSync(parametros[':ruta'], 'a medias');
          throw new Error('Error code 13: database or disk is full');
        },
      } as never;
    });
    await expect(prepararArchivoDeLosDatos(instante)).rejects.toThrow('Error code 13: database or disk is full');
    expect(cerradas).toEqual([NOMBRE]);
  });

  it('si cerrar la conexión falla, da el archivo igual', async () => {
    await baseConElUltimoEnElWal();
    jest.mocked(openDatabaseAsync).mockImplementationOnce(async (nombre) => {
      const db = abrirComoExpo(nombre);
      return {
        ...db,
        closeAsync: async () => {
          await db.closeAsync();
          throw new Error('No se pudo cerrar.');
        },
      } as never;
    });
    const uri = await prepararArchivoDeLosDatos(instante);
    expect(mirarArchivo(rutaDe(uri)).fechas).toEqual(['2026-11-20', '2026-11-25']);
  });

  it.each([
    ['sin la base: la abre el SQLiteProvider antes, y abrirla la crea vacía', 'sin'],
    ['con la base vacía', 'vacia'],
    ['con solo la cabecera', 'cabecera'],
  ])('%s, lo dice con su propio error, cierra la conexión y no deja nada', async (_, como) => {
    if (como === 'vacia') writeFileSync(`${carpetaDeLasBases}/${NOMBRE}`, '');
    if (como === 'cabecera') {
      const db = abrirBaseDePrueba({ fichero: `${carpetaDeLasBases}/${NOMBRE}` });
      abiertas.push(db);
      await db.execAsync('PRAGMA journal_mode = WAL');
    }
    const error = await prepararArchivoDeLosDatos(instante).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SinDatosQueGuardar);
    expect(error).toMatchObject({ name: 'SinDatosQueGuardar', message: 'En este móvil no hay datos de Quimera que guardar.' });
    expect(cerradas).toEqual([NOMBRE]);
    expect(enLaCache()).toEqual([]);
  });
});

describe('Borrar los archivos de los datos', () => {
  it('los borra todos, o todos menos los de un día; sin la carpeta, no hace nada', () => {
    borrarArchivosDeLosDatos();
    expect(enLaCache()).toEqual([]);
    mkdirSync(carpetaDelRescate(), { recursive: true });
    for (const nombre of ['rescate-quimera-2026-11-25-2200.db', 'rescate-quimera-2026-11-26-0100.db', 'otro.txt']) {
      writeFileSync(`${carpetaDelRescate()}/${nombre}`, 'algo');
    }
    borrarArchivosDeLosDatos({ salvoLosDe: new Date(2026, 10, 26, 8, 0) });
    expect(enLaCache()).toEqual(['rescate-quimera-2026-11-26-0100.db']);
    borrarArchivosDeLosDatos();
    expect(enLaCache()).toEqual([]);
  });

  it('si uno no se deja borrar, sigue con los demás', () => {
    mkdirSync(carpetaDelRescate(), { recursive: true });
    for (const nombre of ['a.db', 'b.db', 'c.db']) writeFileSync(`${carpetaDelRescate()}/${nombre}`, 'algo');
    mockMovil.sinBorrar.add('b.db');
    expect(() => borrarArchivosDeLosDatos()).not.toThrow();
    expect(enLaCache()).toEqual(['b.db']);
  });

  it('no lanza nunca: si la caché no se deja mirar, se queda como está', () => {
    mkdirSync(carpetaDelRescate(), { recursive: true });
    writeFileSync(`${carpetaDelRescate()}/a.db`, 'algo');
    mockMovil.cacheRota = true;
    expect(() => borrarArchivosDeLosDatos()).not.toThrow();
    mockMovil.cacheRota = false;
    expect(enLaCache()).toEqual(['a.db']);
  });
});
