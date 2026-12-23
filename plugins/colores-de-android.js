// Pone los colores de Quimera en el tema de Android de la app compilada, para
// lo que Android pinta por su cuenta. En Expo Go no hace nada: allí manda el
// tema de Expo Go. Cada color es el de la paleta que se llama igual:
// - El acento es el del calendario y el reloj del sistema, y el de los botones
//   de los diálogos. Sin él sale el de la biblioteca AppCompat, un verde
//   azulado que no es de Quimera.
// - La superficie es el fondo de los diálogos: en oscuro, el de Android es un
//   gris en el que los botones no llegarían al contraste de 4,5:1.
// - El fondo es el de la ventana, lo que se ve cuando la app todavía no ha
//   pintado nada. Sin él, en oscuro es un gris más claro que la app.
// Los colores vienen de app.json, y src/__tests__/proyecto-de-android.test.ts
// comprueba que llegan al tema y que son los de src/tema/colores.ts.
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins');

const { assignColorValue } = AndroidConfig.Colors;
const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;

/** Dónde va cada color en el tema: AppCompat y Android llaman igual al fondo de los diálogos, pero cada uno lee el suyo. */
const EN_EL_TEMA = {
  acentoDeAndroid: ['colorAccent'],
  superficie: ['colorBackgroundFloating', 'android:colorBackgroundFloating'],
  fondo: ['android:windowBackground'],
};
/** El nombre del color en los recursos de Android. */
const recursoDe = (color) => `quimera_${color}`;

const conLosRecursos = (xml, paleta) =>
  Object.keys(EN_EL_TEMA).reduce((x, color) => assignColorValue(x, { name: recursoDe(color), value: paleta[color] }), xml);

const conElTema = (xml) =>
  Object.entries(EN_EL_TEMA)
    .flatMap(([color, nombres]) => nombres.map((name) => ({ name, value: `@color/${recursoDe(color)}` })))
    .reduce((x, uno) => assignStylesValue(x, { add: true, parent: getAppThemeGroup(), ...uno }), xml);

/** @type {import('expo/config-plugins').ConfigPlugin<Record<'claro' | 'oscuro', { acentoDeAndroid: string; superficie: string; fondo: string }>>} */
module.exports = function conLosColoresDeAndroid(config, { claro, oscuro }) {
  config = withAndroidColors(config, (c) => ({ ...c, modResults: conLosRecursos(c.modResults, claro) }));
  config = withAndroidColorsNight(config, (c) => ({ ...c, modResults: conLosRecursos(c.modResults, oscuro) }));
  return withAndroidStyles(config, (c) => ({ ...c, modResults: conElTema(c.modResults) }));
};
