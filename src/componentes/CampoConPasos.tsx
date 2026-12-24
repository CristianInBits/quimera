import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { Icono } from '@/componentes/Icono';
import { coloresDelCursor, usePaleta } from '@/tema/colores';
import { datos, esLetraGrande, espacio, radio, texto, toqueMinimo } from '@/tema/medidas';

/** El tamaño de la letra del número, cuando cabe. */
const LETRA = 22;
/** Lo más que se encoge la letra de un número que no cabe. */
const LETRA_MINIMA = 12;
/** El borde de la caja del número y de los botones. */
const BORDE = 2;
/**
 * El relleno de los lados de la caja del número: ninguno, porque el número
 * necesita todo el ancho. Hay que decirlo, porque Android pone uno a sus campos.
 */
const RELLENO = 0;
/** El hueco entre los botones y la caja del número. */
const HUECO = espacio[1];
/**
 * Lo que mide de ancho una cifra en negrita, en partes del tamaño de su letra:
 * en Roboto, la de Android, 0,56; con holgura, para que valga también para la
 * del iPhone.
 */
const ANCHO_DE_CIFRA = 0.58;
/** Lo que ocupa «62,5» en cifras: el número que tiene que caber siempre en su letra. */
const CIFRAS_MINIMAS = 3.5;

/**
 * Lo que miden el campo de siempre y el grande, el de la serie que toca en
 * «Entrenar», que se toca deprisa y se lee de lejos: la letra del número, el
 * lado de los botones de menos y más y su icono, el alto de la caja y su
 * esquina, el hueco entre la caja y los botones, y la letra de la etiqueta. El
 * icono crece con la letra del sistema.
 */
const MEDIDAS = {
  normal: { letra: LETRA, paso: toqueMinimo, icono: 20, alto: 52, esquina: radio.control, hueco: HUECO, etiqueta: texto.s },
  grande: { letra: 52, paso: 68, icono: 28, alto: 76, esquina: radio.grande, hueco: espacio[3], etiqueta: texto.m },
} as const;

type Tamano = keyof typeof MEDIDAS;

/** Lo que ocupa un número escrito, en cifras: la coma o el punto cuentan media. */
function cifrasDe(valor: string): number {
  return [...valor].reduce((cifras, letra) => cifras + (letra === ',' || letra === '.' ? 0.5 : 1), 0);
}

/**
 * Las cifras con las que se elige la letra de un número. Con decimales, con
 * sitio siempre para la coma y una cifra más: así, al dar pasos de 2,5 por
 * encima de 100 kg, 100, 102,5 y 105 van del mismo tamaño, y la letra no
 * crece y encoge a cada toque.
 */
function cifrasParaLaLetra(valor: string, decimales: boolean): number {
  const cifras = cifrasDe(valor);
  return decimales ? Math.max(cifras, cifrasDe(valor.split(/[,.]/)[0]) + 1.5) : cifras;
}

/**
 * Lo que mide de lado un botón de menos o de más: 48, o lo que pida su icono
 * si la letra del sistema es enorme, como con los tamaños de accesibilidad
 * del iPhone, con su borde y un poco de aire alrededor. En el grande, 68.
 */
function ladoDelPaso(fontScale: number, tamano: Tamano = 'normal'): number {
  const { paso, icono } = MEDIDAS[tamano];
  return Math.max(paso, icono * fontScale + 2 * (BORDE + HUECO));
}

/**
 * El tamaño de la letra del número, si cabe. El del grande, que ya se lee de
 * lejos, no crece con la letra del sistema (allowFontScaling): mide siempre lo
 * mismo, o lo que mida el de siempre si con ella llega a ser más grande.
 */
function letraDelNumero(fontScale: number, tamano: Tamano): number {
  const { letra } = MEDIDAS[tamano];
  return tamano === 'grande' ? Math.max(letra, LETRA * fontScale) : letra;
}

/** Lo que mide la caja del número en el campo más estrecho de una fila: lo justo para «62,5» en su letra. */
function cajaMinima(fontScale: number, letra = LETRA): number {
  return CIFRAS_MINIMAS * ANCHO_DE_CIFRA * letra * fontScale + 2 * (BORDE + RELLENO);
}

/**
 * Lo mínimo que mide un campo que va en fila con otros: los dos botones, sus
 * huecos y la caja del número, con sitio para «62,5» en una letra que crece
 * con la del sistema. Si en la fila no caben todos, se apilan. No depende del
 * número escrito: así los campos no cambian de sitio al teclear ni al dar
 * pasos, y un número más largo encoge su letra (letraQueCabe).
 */
export function anchoEnFila(fontScale: number): number {
  return 2 * ladoDelPaso(fontScale) + 2 * HUECO + cajaMinima(fontScale);
}

/**
 * El tamaño de la letra del número: el de siempre si cabe en su caja y, si
 * no, el más grande con el que cabe entero, como un peso de 102,5 en un campo
 * estrecho. Hasta saber lo que mide la caja se cuenta con la más estrecha que
 * puede tener en una fila.
 */
export function letraQueCabe(
  valor: string,
  caja: number | null,
  fontScale: number,
  decimales = false,
  tamano: Tamano = 'normal',
): number {
  const letra = letraDelNumero(fontScale, tamano);
  const escala = tamano === 'grande' ? 1 : fontScale;
  const cifras = cifrasParaLaLetra(valor, decimales);
  if (cifras === 0) return letra;
  const sitio = (caja ?? cajaMinima(escala, letra)) - 2 * (BORDE + RELLENO);
  return Math.max(LETRA_MINIMA, Math.min(letra, sitio / (cifras * ANCHO_DE_CIFRA * escala)));
}

/**
 * Un botón redondo de menos o de más, sobre el fondo de los campos y con el
 * borde de los controles, como el campo de al lado: el color de las acciones
 * queda para la acción de la pantalla.
 */
function Paso({
  sentido,
  etiqueta,
  tamano,
  alPulsar,
}: {
  sentido: 1 | -1;
  etiqueta: string;
  tamano: Tamano;
  alPulsar: () => void;
}) {
  const paleta = usePaleta();
  const { fontScale } = useWindowDimensions();
  const lado = ladoDelPaso(fontScale, tamano);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={alPulsar}
      style={({ pressed }) => [
        estilos.paso,
        {
          width: lado,
          height: lado,
          borderRadius: lado / 2,
          backgroundColor: paleta.campo,
          borderColor: paleta.bordeControl,
        },
        pressed && estilos.pulsado,
      ]}
    >
      <Icono nombre={sentido === 1 ? 'mas' : 'menos'} color={paleta.texto} tamano={MEDIDAS[tamano].icono} />
    </Pressable>
  );
}

/**
 * Un número con un menos y un más a los lados, y el teclado en medio por si
 * hay que saltar lejos: se apunta de pie, con una mano.
 */
export function CampoConPasos({
  etiqueta,
  etiquetaAccesible = etiqueta,
  valor,
  decimales = false,
  ayuda = null,
  enFila = false,
  tamano = 'normal',
  alCambiar,
  alDarUnPaso,
}: {
  etiqueta: string;
  /** Lo que dice el lector de pantalla, si la etiqueta sola no basta para saber de qué es. */
  etiquetaAccesible?: string;
  valor: string;
  /** Si lleva coma decimal, como el peso o los kilómetros. */
  decimales?: boolean;
  /** Una línea debajo, como «1:30» para unos segundos. */
  ayuda?: string | null;
  /**
   * Si va en una fila con otros campos, que se parte cuando no caben
   * (flexWrap). Con la letra grande, cada uno ocupa la línea entera.
   */
  enFila?: boolean;
  /** El grande es el de la serie que toca en «Entrenar»: va suelto, con la etiqueta en el centro. */
  tamano?: Tamano;
  alCambiar: (valor: string) => void;
  alDarUnPaso: (sentido: 1 | -1) => void;
}) {
  const paleta = usePaleta();
  const { fontScale } = useWindowDimensions();
  const medidas = MEDIDAS[tamano];
  const entrada = useRef<ComponentRef<typeof TextInput>>(null);
  // Lo que mide la caja del número. Se mide antes de pintarse, para que el
  // número salga ya con su letra; onLayout sigue los cambios de ancho de después.
  const [caja, setCaja] = useState<number | null>(null);
  useLayoutEffect(() => {
    entrada.current?.measure((_x, _y, ancho) => {
      if (ancho > 0) setCaja(ancho);
    });
  }, []);
  return (
    <View
      testID="campo-con-pasos"
      style={[
        estilos.campo,
        enFila && {
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: esLetraGrande(fontScale) ? '100%' : anchoEnFila(fontScale),
        },
      ]}
    >
      <Text
        style={[
          estilos.etiqueta,
          { color: paleta.textoTenue, fontSize: medidas.etiqueta },
          tamano === 'grande' && estilos.etiquetaCentrada,
        ]}
      >
        {etiqueta}
      </Text>
      <View testID="controles" style={[estilos.controles, { gap: medidas.hueco }]}>
        <Paso sentido={-1} etiqueta={`Bajar ${etiquetaAccesible}`} tamano={tamano} alPulsar={() => alDarUnPaso(-1)} />
        <TextInput
          {...coloresDelCursor(paleta, Platform.OS === 'android' ? 'android' : 'ios')}
          ref={entrada}
          accessibilityLabel={etiquetaAccesible}
          value={valor}
          onChangeText={alCambiar}
          onLayout={(evento) => setCaja(evento.nativeEvent.layout.width)}
          allowFontScaling={tamano !== 'grande'}
          keyboardType={decimales ? 'decimal-pad' : 'number-pad'}
          selectTextOnFocus
          style={[
            datos,
            estilos.entrada,
            {
              minHeight: medidas.alto,
              borderRadius: medidas.esquina,
              fontSize: letraQueCabe(valor, caja, fontScale, decimales, tamano),
              color: paleta.texto,
              backgroundColor: paleta.campo,
              borderColor: paleta.bordeControl,
            },
          ]}
        />
        <Paso sentido={1} etiqueta={`Subir ${etiquetaAccesible}`} tamano={tamano} alPulsar={() => alDarUnPaso(1)} />
      </View>
      {ayuda !== null && <Text style={[estilos.ayuda, { color: paleta.textoTenue }]}>{ayuda}</Text>}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: {
    gap: espacio[1],
    // En una fila, si una etiqueta ocupa dos líneas, los números siguen a la misma altura.
    justifyContent: 'flex-end',
  },
  etiqueta: {
    marginLeft: espacio[1],
  },
  etiquetaCentrada: {
    marginLeft: 0,
    textAlign: 'center',
  },
  controles: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paso: {
    borderWidth: BORDE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entrada: {
    flex: 1,
    borderWidth: BORDE,
    paddingHorizontal: RELLENO,
    paddingVertical: 0,
    fontWeight: '700',
    textAlign: 'center',
  },
  ayuda: {
    fontSize: texto.s,
    textAlign: 'center',
  },
  pulsado: {
    opacity: 0.7,
  },
});
