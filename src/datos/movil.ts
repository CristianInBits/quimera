import Constants from 'expo-constants';
import { getRandomValues } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { crearGeneradorDeIds } from './ids';
import { prepararBase } from './preparar';

// Lo que une los módulos de datos con el móvil: su reloj, su azar, la base de
// expo-sqlite y la versión de la app.

/**
 * El archivo de la base, en la carpeta de bases de expo-sqlite. Lo abren el
 * SQLiteProvider de la raíz y src/datos/rescate.ts, para la pantalla de
 * rescate. En el código que se sube es siempre «quimera.db»: con otro nombre,
 * la app abriría una base vacía y los entrenos se quedarían en la vieja. Solo
 * la prueba en el móvil lo cambia aquí, sin commit, y así el rescate abre la
 * misma base que la raíz.
 */
export const NOMBRE_DE_LA_BASE = 'quimera.db';

/** La versión de la app que va en cada copia, la de app.json, como «1.0.0». */
export const VERSION_DE_LA_APP = Constants.expoConfig?.version ?? 'desconocida';

/**
 * Los identificadores nuevos de este móvil. El azar sale de getRandomValues,
 * que va siempre al generador del sistema. getRandomBytes no sirve: en
 * desarrollo, con React Native 0.88, usa Math.random (expo-crypto 58.0.8,
 * src/Crypto.ts).
 */
export const nuevoId = crearGeneradorDeIds(
  () => Date.now(),
  (n) => getRandomValues(new Uint8Array(n)),
);

/**
 * El onInit del SQLiteProvider. Tiene que ser siempre la misma función: si
 * cambia, el SQLiteProvider vuelve a abrir la base.
 */
export async function prepararBaseDelMovil(db: SQLiteDatabase): Promise<void> {
  const estado = await prepararBase(db, { ahora: () => Date.now() });
  if (__DEV__) {
    console.log(
      `Quimera: base en la versión ${estado.version}, SQLite ${estado.sqlite}, ` +
        `${estado.ejercicios} ejercicios del catálogo, identificador de prueba ${nuevoId()}`,
    );
  }
}
