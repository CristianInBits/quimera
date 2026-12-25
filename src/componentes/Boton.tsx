import type { Ref } from 'react';
import { Pressable, StyleSheet, Text, type PressableInstance, type TextStyle } from 'react-native';

import { Icono, type NombreDeIcono } from '@/componentes/Icono';
import { sombraDelBotonPrincipal, usePaleta, type Paleta } from '@/tema/colores';
import { espacio, radio, toqueMinimo } from '@/tema/medidas';

/**
 * Las clases de botón, de más a menos peso:
 * - grande: como el principal, pero más grande. El de abajo del todo en
 *   «Entrenar», que se toca entre serie y serie, como Serie hecha.
 * - principal: relleno del color de las acciones. La acción de la pantalla,
 *   como Guardar.
 * - relleno: como el principal, más bajo y sin sombra. Lo principal dentro de
 *   una caja, como Importar.
 * - mediano: con el borde de los controles, tan alto como el principal. Lo que
 *   va encima del grande, como Otro ejercicio, y lo que acompaña al principal,
 *   como Ver la lista, o Entrenar cuando lo que queda es guardar.
 * - secundario: con el borde de los controles. Otra acción que importa, como
 *   Añadir ejercicio.
 * - tonal: el fondo suave de las filas. Ajustes que no pesan, como Cambiar el día.
 * - contorno: con el borde de los controles, sobre la superficie. Rellena
 *   algo, como Igual que la anterior.
 * - enlace: solo el texto, en negrita. Algo pequeño al lado de lo principal,
 *   como añadir una serie, saltarla o Corregir.
 * - enlaceLargo: como el enlace, pero con el texto al principio de la línea y
 *   algo menos de peso, porque ocupa varias líneas, como Enlazar en superserie
 *   con dos ejercicios de nombre largo.
 * - sutil: solo el texto tenue. Quita o cierra, como Quitar.
 * - error: solo el texto en el color de error. Lo que borra, como Borrar entreno.
 */
export type VarianteDeBoton =
  | 'grande'
  | 'principal'
  | 'relleno'
  | 'mediano'
  | 'secundario'
  | 'tonal'
  | 'contorno'
  | 'enlace'
  | 'enlaceLargo'
  | 'sutil'
  | 'error';

type Medidas = {
  alto: number;
  radio: number;
  letra: number;
  peso: TextStyle['fontWeight'];
  relleno: number;
  icono: number;
  /** El hueco entre el icono y el texto. */
  hueco: number;
  /** El icono y el texto al principio de la línea, y no en el centro. */
  alInicio?: boolean;
};

const MEDIDAS: Record<VarianteDeBoton, Medidas> = {
  grande: { alto: 72, radio: 22, letra: 21, peso: '700', relleno: espacio[5], icono: 24, hueco: 10 },
  principal: { alto: 56, radio: radio.grande, letra: 17, peso: '700', relleno: espacio[5], icono: 22, hueco: 10 },
  relleno: { alto: 52, radio: radio.control, letra: 16, peso: '700', relleno: espacio[4], icono: 18, hueco: espacio[2] },
  mediano: { alto: 56, radio: radio.boton, letra: 17, peso: '700', relleno: espacio[4], icono: 20, hueco: espacio[2] },
  secundario: { alto: 52, radio: radio.boton, letra: 16, peso: '700', relleno: espacio[4], icono: 20, hueco: espacio[2] },
  tonal: { alto: toqueMinimo, radio: radio.control, letra: 15, peso: '600', relleno: espacio[3], icono: 18, hueco: 6 },
  contorno: { alto: toqueMinimo, radio: radio.control, letra: 15, peso: '600', relleno: espacio[3], icono: 18, hueco: espacio[2] },
  enlace: { alto: toqueMinimo, radio: radio.pequeno, letra: 15, peso: '700', relleno: espacio[3], icono: 20, hueco: espacio[2] },
  enlaceLargo: {
    alto: toqueMinimo,
    radio: radio.pequeno,
    letra: 15,
    peso: '600',
    relleno: espacio[3],
    icono: 20,
    hueco: espacio[2],
    alInicio: true,
  },
  sutil: { alto: toqueMinimo, radio: radio.pequeno, letra: 15, peso: '600', relleno: espacio[3], icono: 20, hueco: espacio[2] },
  error: { alto: toqueMinimo, radio: radio.control, letra: 16, peso: '600', relleno: espacio[4], icono: 20, hueco: espacio[2] },
};

/** El fondo, el borde y el color del texto y del icono de una clase. */
type ColoresDeBoton = { fondo: string; borde: string; tinta: string };

/**
 * Los colores de cada clase, con la paleta del modo claro u oscuro. Solo el
 * grande, el principal y el relleno llevan el color de las acciones, y el de error, el
 * suyo; los demás van en neutros, para que el color diga cuál es la acción de
 * la pantalla.
 */
function colores(variante: VarianteDeBoton, paleta: Paleta): ColoresDeBoton {
  switch (variante) {
    case 'grande':
    case 'principal':
    case 'relleno':
      return { fondo: paleta.primario, borde: paleta.primario, tinta: paleta.sobrePrimario };
    case 'mediano':
    case 'secundario':
      return { fondo: 'transparent', borde: paleta.bordeControl, tinta: paleta.texto };
    case 'tonal':
      return { fondo: paleta.superficieSuave, borde: paleta.superficieSuave, tinta: paleta.texto };
    case 'contorno':
      return { fondo: paleta.superficie, borde: paleta.bordeControl, tinta: paleta.texto };
    case 'enlace':
    case 'enlaceLargo':
      return { fondo: 'transparent', borde: 'transparent', tinta: paleta.texto };
    case 'sutil':
      return { fondo: 'transparent', borde: 'transparent', tinta: paleta.textoTenue };
    case 'error':
      return { fondo: 'transparent', borde: 'transparent', tinta: paleta.error };
  }
}

/**
 * Un botón de Quimera: nunca mide menos de 48 puntos, y con la letra grande
 * crece en alto en vez de cortar el texto. El icono, si lo lleva, va delante
 * del texto, o detrás si se pide, y el lector de pantalla no lo lee. Con ref,
 * la pantalla puede llevar a él el foco del lector de pantalla.
 */
export function Boton({
  titulo,
  alPulsar,
  variante = 'secundario',
  icono,
  iconoDetras = false,
  color,
  deshabilitado = false,
  etiqueta,
  ref,
}: {
  titulo: string;
  alPulsar: () => void;
  variante?: VarianteDeBoton;
  icono?: NombreDeIcono;
  /** El icono detrás del texto, como la marca de Serie hecha, en vez de delante. */
  iconoDetras?: boolean;
  /** Otro color para el texto, el icono y el borde, para un botón sobre un fondo que no es el de siempre. */
  color?: string;
  deshabilitado?: boolean;
  /** Lo que lee el lector de pantalla, si el título no basta. */
  etiqueta?: string;
  ref?: Ref<PressableInstance>;
}) {
  const paleta = usePaleta();
  const medidas = MEDIDAS[variante];
  const { fondo, borde, tinta } = colores(variante, paleta);
  const conBorde = variante === 'mediano' || variante === 'secundario' || variante === 'contorno';
  const conSombra = (variante === 'grande' || variante === 'principal') && !deshabilitado;
  const colorDeTinta = color ?? tinta;
  const dibujo = icono !== undefined && <Icono nombre={icono} color={colorDeTinta} tamano={medidas.icono} />;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? titulo}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={alPulsar}
      style={({ pressed }) => [
        estilos.base,
        {
          minHeight: medidas.alto,
          borderRadius: medidas.radio,
          paddingHorizontal: medidas.relleno,
          gap: medidas.hueco,
          backgroundColor: fondo,
          borderColor: conBorde && color !== undefined ? color : borde,
          // El grande y el principal se levantan del fondo con una sombra de su color.
          boxShadow: conSombra ? sombraDelBotonPrincipal(paleta) : undefined,
        },
        medidas.alInicio && estilos.alInicio,
        pressed && estilos.pulsado,
        deshabilitado && estilos.deshabilitado,
      ]}
    >
      {!iconoDetras && dibujo}
      <Text
        style={[
          estilos.titulo,
          medidas.alInicio && estilos.tituloAlInicio,
          { color: colorDeTinta, fontSize: medidas.letra, fontWeight: medidas.peso },
        ]}
      >
        {titulo}
      </Text>
      {iconoDetras && dibujo}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    minWidth: toqueMinimo,
    // Todos llevan borde, transparente si no se ve, para que cambiar de clase no mueva nada.
    borderWidth: 2,
    paddingVertical: espacio[1],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: {
    flexShrink: 1,
    textAlign: 'center',
  },
  alInicio: {
    justifyContent: 'flex-start',
  },
  tituloAlInicio: {
    textAlign: 'left',
  },
  pulsado: {
    opacity: 0.7,
  },
  deshabilitado: {
    opacity: 0.4,
  },
});
