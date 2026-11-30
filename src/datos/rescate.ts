import { Directory, File, Paths } from 'expo-file-system';
import { defaultDatabaseDirectory, openDatabaseAsync } from 'expo-sqlite';
import { Platform } from 'react-native';

import { p, type Base } from './base';
import { fechaLocal, horaLocal } from './fechas';
import { NOMBRE_DE_LA_BASE } from './movil';
import { BaseMasNueva } from './preparar';

// Lo que necesita la pantalla de rescate, que sale cuando la base no se puede
// abrir o preparar: saber qué ha pasado y sacar del móvil todo lo que hay en
// la base, sin cambiarla. Es lo único de la app que abre una segunda conexión
// con la base, y solo para leerla. La base no se borra nunca.
//
// La pantalla solo sale después de que el SQLiteProvider de la raíz haya
// intentado abrir la base, y abrirla la crea si falta: abrirla aquí no crea
// nada nuevo.

/**
 * Por qué no se abre la base: es de una Quimera más nueva, falta sitio, el
 * archivo está dañado o es otra cosa. Cada caso tiene su título y su remedio.
 */
export type CasoDelFallo = 'masNueva' | 'sinSitio' | 'danada' | 'otro';

/**
 * En este móvil no hay datos que guardar: la base no existe, está vacía o
 * solo tiene la cabecera, que es lo que deja un primer arranque que falla
 * antes de guardar ninguna migración.
 */
export class SinDatosQueGuardar extends Error {
  constructor() {
    super('En este móvil no hay datos de Quimera que guardar.');
    this.name = 'SinDatosQueGuardar';
  }
}

/**
 * Un error y los que lleva dentro (cause), del de fuera al más hondo. La
 * pantalla puede recibir el error de la base envuelto en otro. Hasta cinco
 * niveles: un error que se contiene a sí mismo no da vueltas sin fin.
 */
function cadenaDe(error: unknown): unknown[] {
  const cadena: unknown[] = [];
  for (let actual = error, nivel = 0; nivel < 5 && actual != null; nivel++) {
    cadena.push(actual);
    actual = actual instanceof Error ? actual.cause : undefined;
  }
  return cadena;
}

/**
 * El detalle de un fallo, para quien tenga que arreglarlo: el error y los que
 * lleva dentro, del de fuera al más hondo, cada uno en su línea. La pantalla
 * recibe el error de la base envuelto en el suyo, y el de SQLite, como «Error
 * code 11: database disk image is malformed», va dentro. Es el texto que mira
 * casoDelFallo.
 */
export function detalleDelFallo(error: unknown): string {
  return cadenaDe(error).map(String).join('\n');
}

/**
 * El caso de un fallo de la base, mirando el error y los que lleva dentro:
 * el de abrirla o prepararla, y también el de hacer el archivo de tus datos.
 * expo-sqlite pone el texto de SQLite en el mensaje, en Android y en el
 * iPhone: «Error code 13: database or disk is full» cuando falla una
 * sentencia, también detrás de «→ Caused by:», y el texto solo, sin el código,
 * cuando falla un execAsync, como el primero que prepara la base. faltaSitio
 * dice si en el móvil queda menos sitio que lo que miden la base y su -wal:
 * con el móvil lleno, SQLite no siempre dice «database or disk is full» (al
 * hacer crecer el -shm dice «disk I/O error»). Como el sitio libre cambia, y
 * el propio archivo de tus datos lo gasta, la pantalla calcula el caso una
 * sola vez por fallo, al recibirlo, y lo guarda hasta el fallo siguiente.
 */
export function casoDelFallo(error: unknown, { faltaSitio }: { faltaSitio: boolean }): CasoDelFallo {
  if (cadenaDe(error).some((uno) => uno instanceof BaseMasNueva)) return 'masNueva';
  const texto = detalleDelFallo(error);
  // Una base dañada no la arregla liberar espacio ni volver a intentarlo. El
  // código 11 de SQLite tiene más de un texto, como el del esquema dañado, y
  // «unsupported file format», con el código 1, sale cuando el número de
  // formato de la cabecera está estropeado.
  if (
    /database disk image is malformed|malformed database schema|file is not a database|unsupported file format|Error code (11|26)\b/.test(
      texto,
    )
  ) {
    return 'danada';
  }
  if (faltaSitio || /database or disk is full|Error code 13\b/.test(texto)) return 'sinSitio';
  return 'otro';
}

/** Un archivo de la base, tal cual, en su carpeta: su dirección (file://) y lo que mide. */
export type ArchivoDeLaBase = { uri: string; tamano: number };

/**
 * La dirección file:// de una ruta, con cada trozo codificado, para que
 * expo-file-system lea la ruta tal cual: un «%40» se queda como «%40», y no se
 * lee como una «@».
 */
const uriDe = (ruta: string) => `file://${ruta.split('/').map(encodeURIComponent).join('/')}`;

/** La ruta de una dirección file://, como la pide SQLite. */
const rutaDe = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));

/**
 * Dónde abre expo-sqlite una base de esa ruta. En Android la lee como una
 * dirección (Uri.parse) y abre lo que queda al descodificarla: si la carpeta
 * de las bases llevara en su nombre «%40» o «%2F», como las carpetas del
 * proyecto en Expo Go, la base acabaría en la carpeta con «@» y con una
 * barra. En Expo Go de Android, con el SDK 58, la carpeta de las bases no las
 * lleva: está fuera de las del proyecto. En el iPhone la abre tal cual.
 */
export function rutaDondeAbreLaBase(ruta: string, sistema: string): string {
  if (sistema !== 'android') return ruta;
  try {
    return decodeURIComponent(ruta);
  } catch {
    // Un «%» suelto no se descodifica: la ruta se queda como está.
    return ruta;
  }
}

/** La carpeta de las bases de expo-sqlite, de la que el SQLiteProvider de la raíz toma la ruta de la base. */
function carpetaDeLaBase(): string {
  const carpeta: unknown = defaultDatabaseDirectory;
  if (typeof carpeta !== 'string' || carpeta === '') {
    throw new Error('expo-sqlite no da la carpeta de las bases.');
  }
  return carpeta.replace(/\/+$/, '');
}

/** Un archivo de la base, en la ruta donde lo abre expo-sqlite. */
const archivoEnLaCarpeta = (nombre: string) =>
  new File(uriDe(rutaDondeAbreLaBase(`${carpetaDeLaBase()}/${nombre}`, Platform.OS)));

/** Un archivo de la base, en la ruta donde lo abre expo-sqlite, si existe y tiene algo. */
function archivoDeLaBase(nombre: string): ArchivoDeLaBase | null {
  const archivo = archivoEnLaCarpeta(nombre);
  const tamano = archivo.exists ? (archivo.size ?? 0) : 0;
  return tamano > 0 ? { uri: archivo.uri, tamano } : null;
}

/**
 * Lo que mide un archivo de la base, o 0 si no existe o no se puede medir.
 * No mira si expo-file-system lo deja leer: en Android, size mide sin ese
 * permiso, también en Expo Go, donde exists da false con la base delante.
 */
function loQueMide(nombre: string): number {
  try {
    const tamano: unknown = archivoEnLaCarpeta(nombre).size;
    return typeof tamano === 'number' && Number.isFinite(tamano) && tamano > 0 ? tamano : 0;
  } catch {
    return 0;
  }
}

/**
 * Los archivos de la base tal cual, para compartirlos cuando el archivo de tus
 * datos no se puede hacer: el principal y su -wal, donde el modo WAL de SQLite
 * guarda los cambios que todavía no ha pasado al principal, que pueden ser
 * todos: los pasa cada 1000 páginas o al cerrar la base, que en el móvil casi
 * no se cierra. Cada uno es null si no existe, mide cero o expo-file-system no
 * lo deja leer, como pasa en Expo Go de Android, donde expo-sqlite abre la
 * base en una carpeta de Expo Go, fuera de las del proyecto (comprobado con el
 * SDK 58). Lanza si expo-sqlite no da la carpeta de las bases: la pantalla usa
 * archivosQueSePuedenCompartir, que no lanza.
 */
export function archivosDeLaBase(): { principal: ArchivoDeLaBase | null; wal: ArchivoDeLaBase | null } {
  return { principal: archivoDeLaBase(NOMBRE_DE_LA_BASE), wal: archivoDeLaBase(`${NOMBRE_DE_LA_BASE}-wal`) };
}

/**
 * Los archivos de la base tal cual que se pueden compartir, en orden: el
 * principal y, si tiene algo, su -wal. Ninguno si no se ve el principal, o si
 * no se puede saber, porque sin él el -wal no sirve. No lanza nunca, para que
 * la pantalla lo pueda mirar al pintarse.
 */
export function archivosQueSePuedenCompartir(): ArchivoDeLaBase[] {
  try {
    const { principal, wal } = archivosDeLaBase();
    if (principal === null) return [];
    return wal === null ? [principal] : [principal, wal];
  } catch {
    return [];
  }
}

/**
 * Si en el móvil queda menos sitio que lo que miden la base y su -wal: lo que,
 * como mucho, necesita el archivo de los datos. Los mide también donde
 * expo-file-system no deja leerlos, como en Expo Go de Android. Si no se puede
 * saber, no lo da por lleno: el iPhone da null cuando no puede mirar el sitio
 * libre.
 */
export function faltaSitio(): boolean {
  try {
    const mide = loQueMide(NOMBRE_DE_LA_BASE) + loQueMide(`${NOMBRE_DE_LA_BASE}-wal`);
    const libre: unknown = Paths.availableDiskSpace;
    return typeof libre === 'number' && Number.isFinite(libre) && libre < mide;
  } catch {
    return false;
  }
}

/**
 * Si la base tiene algo. Lo cuenta SQLite, también lo que está en el -wal: sin
 * páginas, no existía o estaba vacía; con una sola, solo tiene la cabecera,
 * porque cada tabla necesita su propia página, así que ninguna migración llegó
 * a guardarse.
 */
async function tieneDatos(base: Pick<Base, 'getFirstAsync'>): Promise<boolean> {
  const fila = await base.getFirstAsync<{ page_count: number }>('PRAGMA page_count', {});
  return (fila?.page_count ?? 0) > 1;
}

/**
 * Si en este móvil hay datos que guardar. Lo mira SQLite, en una conexión
 * nueva que se cierra al acabar, y no expo-file-system, que puede no ver la
 * base, como pasa en Expo Go de Android. Si no se puede saber, da true: la
 * pantalla ofrece el botón igual, y si falla, lo dice.
 */
export async function hayDatosQueGuardar(): Promise<boolean> {
  try {
    const db = await openDatabaseAsync(NOMBRE_DE_LA_BASE, { useNewConnection: true });
    try {
      return await tieneDatos(db);
    } finally {
      await db.closeAsync().catch(() => undefined);
    }
  } catch {
    return true;
  }
}

/** El nombre del archivo de los datos hecho en ese instante: «rescate-quimera-2026-11-26-0130.db». */
export function nombreDelArchivoDeLosDatos(instante: Date): string {
  return `rescate-quimera-${fechaLocal(instante)}-${horaLocal(instante).replace(':', '')}.db`;
}

/** La carpeta de la caché donde se hacen los archivos de los datos. */
const carpetaDelRescate = () => new Directory(Paths.cache, 'rescate');

/**
 * Borra los archivos de los datos que queden en la caché, porque llevan todo
 * sin cifrar. Con «salvoLosDe», deja los de ese día, como hace «Tus datos» con
 * las copias: la app con la que se compartió uno puede estar leyéndolo todavía.
 * Es una limpieza y no lanza nunca: lo que no se deja borrar, o una caché que
 * no se deja mirar, se queda como está, y el sistema vacía la caché cuando le
 * hace falta sitio.
 */
export function borrarArchivosDeLosDatos({ salvoLosDe }: { salvoLosDe?: Date } = {}): void {
  try {
    const carpeta = carpetaDelRescate();
    if (!carpeta.exists) return;
    const deEseDia = salvoLosDe === undefined ? null : nombreDelArchivoDeLosDatos(salvoLosDe).replace(/\d{4}\.db$/, '');
    for (const archivo of carpeta.list()) {
      if (deEseDia !== null && archivo.name.startsWith(deEseDia)) continue;
      try {
        archivo.delete();
      } catch {
        // Se queda en la caché.
      }
    }
  } catch {
    // La caché se queda como está.
  }
}

/**
 * La copia de una base abierta en un archivo nuevo, con VACUUM INTO, la orden
 * de SQLite que escribe la base entera en otro archivo. Trae también lo que
 * todavía está en el -wal y sale como una base normal, de un solo archivo y
 * sin el modo WAL. Lleva todo lo que hay en las tablas de la base: también los
 * entrenos borrados, que siguen en ella con su marca, y los ajustes locales,
 * como el entreno a medias del editor. No lleva las páginas libres, donde
 * SQLite deja restos de lo que se cambió o se quitó. Falla si la base está
 * dañada. La base no cambia.
 *
 * No pasa por la puerta de datos/base.ts: va en una conexión solo suya, que
 * nadie más usa, y VACUUM no puede ir dentro de una transacción. Va aparte
 * para probarla con node:sqlite.
 */
export async function copiarLaBaseEn(base: Pick<Base, 'runAsync'>, ruta: string): Promise<void> {
  await base.runAsync('VACUUM INTO :ruta', p({ ruta }));
}

/**
 * Hace en la caché el archivo de los datos y da su dirección, para
 * compartirlo. Abre la base con una conexión nueva, que solo lee y se cierra
 * al acabar; si la base no tiene nada, lanza SinDatosQueGuardar. Antes de
 * copiarla, borra los archivos de otros días. Si falla, por ejemplo porque no
 * hay sitio o la base está dañada, borra el archivo a medias; si el sistema no
 * lo deja borrar, se queda en la caché.
 */
export async function prepararArchivoDeLosDatos(instante: Date): Promise<string> {
  const db = await openDatabaseAsync(NOMBRE_DE_LA_BASE, { useNewConnection: true });
  let archivo: File | null = null;
  try {
    if (!(await tieneDatos(db))) throw new SinDatosQueGuardar();
    borrarArchivosDeLosDatos({ salvoLosDe: instante });
    const carpeta = carpetaDelRescate();
    carpeta.create({ intermediates: true, idempotent: true });
    archivo = new File(carpeta, nombreDelArchivoDeLosDatos(instante));
    // VACUUM INTO no escribe encima de un archivo: uno del mismo minuto se rehace.
    if (archivo.exists) archivo.delete();
    await copiarLaBaseEn(db, rutaDe(archivo.uri));
    return archivo.uri;
  } catch (error) {
    try {
      if (archivo?.exists) archivo.delete();
    } catch {
      // Se queda en la caché, que el sistema vacía cuando le hace falta sitio.
    }
    throw error;
  } finally {
    // Cerrar no puede tapar el error de la copia.
    await db.closeAsync().catch(() => undefined);
  }
}
