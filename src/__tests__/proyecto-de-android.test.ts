import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { PALETAS, type Paleta } from '@/tema/colores';

// Lo que app.json pone en el proyecto de Android de la app compilada: los
// colores del tema, con plugins/colores-de-android.js, y los permisos. Se lee
// de lo que sale con todos los complementos (config plugins) en su orden, como
// al compilar: así se nota también si otro complemento, o una versión nueva de
// uno, los cambia. Expo parte aquí de un manifiesto y un tema fijos, y no de la
// plantilla con la que compila: los permisos que traiga una plantilla nueva no
// salen aquí, ni los que añadan las bibliotecas de Android. Esos solo se ven en
// la app ya compilada.

type Recurso = { $: { name: string }; _: string };
type Permiso = { $: { 'android:name': string; 'tools:node'?: 'remove' } };
const comoObjeto = (recursos: Recurso[]) => Object.fromEntries(recursos.map(({ $, _ }) => [$.name, _]));

/** Lo que Expo escribiría en el proyecto de Android. Esta orden lo calcula sin escribir nada y sin conectarse. */
function proyectoDeAndroid() {
  const orden = [require.resolve('expo/bin/cli'), 'config', '--type', 'introspect', '--json'];
  const salida = execFileSync(process.execPath, orden, {
    cwd: join(__dirname, '..', '..'),
    encoding: 'utf8',
    env: { ...process.env, EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1' },
  });
  const { styles, colors, colorsNight, manifest } = JSON.parse(salida)._internal.modResults.android;
  const deLaApp = styles.resources.style.find(({ $ }: Recurso) => $.name === 'AppTheme');
  const permisos = (nodo?: 'remove') =>
    manifest.manifest['uses-permission']
      .filter(({ $ }: Permiso) => $['tools:node'] === nodo)
      .map(({ $ }: Permiso) => $['android:name'].replace('android.permission.', ''));
  return {
    tema: comoObjeto(deLaApp.item),
    colores: { claro: comoObjeto(colors.resources.color), oscuro: comoObjeto(colorsNight.resources.color) },
    pide: permisos(),
    quita: permisos('remove'),
  };
}

describe('El proyecto de Android de la app compilada', () => {
  const { tema, colores, pide, quita } = proyectoDeAndroid();

  it.each(['claro', 'oscuro'] as const)('en %s, sus diálogos y el fondo de la ventana van en los colores de la paleta', (modo) => {
    const { acentoDeAndroid, superficie, fondo }: Paleta = PALETAS[modo];
    const color = (delTema: string) => colores[modo][String(tema[delTema]).replace('@color/', '')];
    expect(color('colorAccent')).toBe(acentoDeAndroid);
    // El fondo de los diálogos: AppCompat lee el primero y Android, el segundo.
    expect(color('colorBackgroundFloating')).toBe(superficie);
    expect(color('android:colorBackgroundFloating')).toBe(superficie);
    expect(color('android:windowBackground')).toBe(fondo);
  });

  it('pide permiso para conectarse y para vibrar, y quita los tres de la plantilla de Expo que Quimera no usa', () => {
    expect(pide).toEqual(['INTERNET', 'VIBRATE']);
    // Van escritos con tools:node="remove": así no entran tampoco si los pide una biblioteca.
    expect(quita).toEqual(['READ_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW', 'WRITE_EXTERNAL_STORAGE']);
  });
});
