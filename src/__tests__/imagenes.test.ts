import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { inflateSync } from 'node:zlib';

import { PALETAS } from '@/tema/colores';

// El repositorio es público: las imágenes que entran van sin metadatos. Todas
// son PNG, y un PNG guarda los metadatos en sus trozos (chunks): de texto, de
// fecha, de EXIF o, como caBX, las credenciales de contenido (C2PA) que añaden
// las herramientas que generan imágenes, a veces con quién las hizo y con qué.
// Esta prueba los lee: una imagen preparada para la app solo lleva la
// cabecera, los datos y el final.

const RAIZ = join(__dirname, '..', '..');
const MASCOTAS = join('assets', 'mascotas');
/** El icono de la app y su pantalla de carga: los usa app.json al compilar. */
const ICONOS = join('assets', 'images');
/** Todas las imágenes que entran en el repositorio, estén donde estén, también las que aún no están en un commit. */
const DEL_REPOSITORIO = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: RAIZ,
  encoding: 'utf8',
})
  .split('\0')
  .filter((ruta) => /\.(png|jpe?g|gif|webp|heic|avif|bmp|tiff?|ico|svg|pdf)$/i.test(ruta) && existsSync(join(RAIZ, ruta)));

/**
 * Los dibujos de presentación, que miden 672 de alto y no más de ancho. Van en
 * una caja cuadrada sin deformarse: así se encajan por el alto, y el margen bajo
 * los pies los deja en su sitio. Uno apaisado se encajaría por el ancho y saldría
 * más pequeño y despegado de su escenario.
 */
const PRESENTACION = ['rinoceronte.png', 'tigre.png', 'gorila.png', 'galgo.png', 'foca.png'];
/**
 * Los dibujos del rinoceronte para cada tramo del esfuerzo, con su ancho y su
 * alto. La app los encaja en su caja sin deformarlos: si cambian sus
 * proporciones, el rinoceronte se mueve en las pantallas.
 */
const DEL_ESFUERZO: [string, number, number][] = [
  ['rinoceronte-1.png', 385, 578],
  ['rinoceronte-2.png', 342, 547],
  ['rinoceronte-3.png', 376, 528],
  ['rinoceronte-4.png', 410, 528],
  ['rinoceronte-5.png', 486, 525],
];

/** Los nombres de los trozos de un PNG, en orden, su ancho y alto, y el color de su esquina de arriba a la izquierda. */
function leerPng(ruta: string) {
  const datos = readFileSync(join(RAIZ, ruta));
  expect(datos.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const trozos: string[] = [];
  const imagen: Buffer[] = [];
  for (let o = 8; o < datos.length; ) {
    const largo = datos.readUInt32BE(o);
    const nombre = datos.toString('ascii', o + 4, o + 8);
    trozos.push(nombre);
    if (nombre === 'IDAT') imagen.push(datos.subarray(o + 8, o + 8 + largo));
    o += 12 + largo;
  }
  // Solo si cada píxel son tres bytes, rojo, verde y azul (el tipo de color 2): no guarda transparencia. El
  // primer píxel va tal cual detrás del filtro de su línea, sea cual sea, porque no tiene ninguno antes.
  const esquina = datos[25] === 2 ? `#${inflateSync(Buffer.concat(imagen)).toString('hex', 1, 4)}` : null;
  return { trozos, ancho: datos.readUInt32BE(16), alto: datos.readUInt32BE(20), esquina };
}

describe('Las imágenes', () => {
  it.each(DEL_REPOSITORIO)('%s es un PNG y solo lleva la cabecera, los datos y el final: ningún metadato', (ruta) => {
    const { trozos } = leerPng(ruta);
    expect([...new Set(trozos)]).toEqual(['IHDR', 'IDAT', 'IEND']);
  });
});

describe('Los dibujos de las mascotas', () => {
  it.each(PRESENTACION)('%s mide 672 de alto y no más de ancho: en su caja cuadrada se encaja por el alto', (fichero) => {
    const { ancho, alto } = leerPng(join(MASCOTAS, fichero));
    expect(alto).toBe(672);
    expect(ancho).toBeLessThanOrEqual(672);
  });

  it.each(DEL_ESFUERZO)('%s mide %i × %i: con otras proporciones, el rinoceronte se movería en su caja', (fichero, ancho, alto) => {
    expect(leerPng(join(MASCOTAS, fichero))).toMatchObject({ ancho, alto });
  });
});

describe('El icono y la pantalla de carga', () => {
  const { expo } = JSON.parse(readFileSync(join(RAIZ, 'app.json'), 'utf8'));
  const { adaptiveIcon } = expo.android;
  const pantallaDeCarga = expo.plugins.find((uno: unknown) => Array.isArray(uno) && uno[0] === 'expo-splash-screen')[1];

  /** Dónde va cada imagen y el color de fondo que lleva pintado, o null si guarda transparencia. */
  const LUGARES: Record<string, { ruta: string; fondo: string | null }> = {
    // Lo que no ocupa el dibujo lo rellena Android, con el color de adaptiveIcon o con los del móvil.
    'android-icon-foreground.png': { ruta: adaptiveIcon.foregroundImage, fondo: null },
    'android-icon-monochrome.png': { ruta: adaptiveIcon.monochromeImage, fondo: null },
    // El iPhone no admite transparencia en el icono.
    'icon.png': { ruta: expo.icon, fondo: PALETAS.oscuro.primario },
    // La guía de Expo recomienda dejar el fondo de estas dos transparente, pero al prepararlas mezcla con negro lo
    // medio transparente, y el círculo saldría con una raya gris alrededor. Van con el fondo de la app pintado: si
    // cambia, hay que volver a hacerlas.
    'splash-icon.png': { ruta: pantallaDeCarga.image, fondo: PALETAS.claro.fondo },
    'splash-icon-dark.png': { ruta: pantallaDeCarga.dark.image, fondo: PALETAS.oscuro.fondo },
  };

  it('su carpeta tiene justo las imágenes que usa app.json', () => {
    const lasQueHay = DEL_REPOSITORIO.filter((ruta) => ruta.startsWith('assets/images/'));
    expect(lasQueHay.map((ruta) => posix.basename(ruta)).sort()).toEqual(Object.keys(LUGARES).sort());
  });

  it.each(Object.entries(LUGARES))('%s va en su sitio, mide 1024 × 1024 y lleva su fondo', (fichero, { ruta, fondo }) => {
    expect(posix.normalize(ruta)).toBe(`assets/images/${fichero}`);
    expect(leerPng(join(ICONOS, fichero))).toMatchObject({ ancho: 1024, alto: 1024, esquina: fondo });
  });

  it('el rinoceronte del icono va sobre el caramelo de Quimera', () => {
    expect(adaptiveIcon.backgroundColor).toBe(PALETAS.oscuro.primario);
  });

  it('la pantalla de carga tiene en cada modo el fondo de la app, que es lo que se ve al quitarse', () => {
    expect(pantallaDeCarga.backgroundColor).toBe(PALETAS.claro.fondo);
    expect(pantallaDeCarga.dark.backgroundColor).toBe(PALETAS.oscuro.fondo);
  });
});
