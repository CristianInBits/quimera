import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, useColorScheme } from 'react-native';

import { Boton, type VarianteDeBoton } from '@/componentes/Boton';
import { PALETAS, sombraDelBotonPrincipal } from '@/tema/colores';

/** El estilo de la caja del botón, sin pulsar. */
const caja = (nombre: string) => StyleSheet.flatten(screen.getByRole('button', { name: nombre }).props.style);
/** El estilo del texto del botón. */
const letra = (titulo: string) => StyleSheet.flatten(screen.getByText(titulo).props.style);
/** El lado de la caja de un icono: su tamaño por la escala de la letra, que en Jest vale lo que diga Dimensions. */
const ladoDelIcono = (nombre: string) =>
  StyleSheet.flatten(screen.getByTestId(`icono-${nombre}`, { includeHiddenElements: true }).props.style).width;

describe('Un botón', () => {
  it('es un botón con su título como nombre, o con la etiqueta si la lleva', async () => {
    const alPulsar = jest.fn();
    await render(
      <>
        <Boton titulo="Guardar" alPulsar={alPulsar} />
        <Boton titulo="Serie" etiqueta="Añadir una serie de Press banca" alPulsar={() => {}} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(alPulsar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Añadir una serie de Press banca' })).toBeOnTheScreen();
  });

  it('deshabilitado, no hace nada, lo dice y el principal pierde su sombra', async () => {
    const alPulsar = jest.fn();
    await render(<Boton titulo="Guardar" variante="principal" deshabilitado alPulsar={alPulsar} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(alPulsar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(caja('Guardar').boxShadow).toBeUndefined();
  });

  it('el principal lleva la sombra de su color, como el grande, y los demás no, ni siquiera el relleno', async () => {
    await render(
      <>
        <Boton titulo="Guardar" variante="principal" alPulsar={() => {}} />
        <Boton titulo="Corregir" variante="secundario" alPulsar={() => {}} />
        <Boton titulo="Importar" variante="relleno" alPulsar={() => {}} />
      </>,
    );
    expect(caja('Guardar').boxShadow).toBe(sombraDelBotonPrincipal(PALETAS.claro));
    expect(caja('Corregir').boxShadow).toBeUndefined();
    expect(caja('Importar').boxShadow).toBeUndefined();
  });

  it('el relleno es el de Importar, en «Tus datos»: más bajo que el principal, con su esquina de control, su relleno y un icono de 18', async () => {
    await render(<Boton titulo="Importar" icono="bajar" variante="relleno" alPulsar={() => {}} />);
    expect(caja('Importar')).toMatchObject({ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, gap: 8 });
    expect(letra('Importar')).toMatchObject({ fontSize: 16, fontWeight: '700' });
    expect(ladoDelIcono('bajar')).toBe(18 * Dimensions.get('window').fontScale);
  });

  it('el grande y el mediano son los de «Entrenar»: más altos y con la letra y el icono más grandes', async () => {
    await render(
      <>
        <Boton titulo="Serie hecha" icono="hecha" iconoDetras variante="grande" alPulsar={() => {}} />
        <Boton titulo="Otro ejercicio" icono="mas" variante="mediano" alPulsar={() => {}} />
      </>,
    );
    expect(caja('Serie hecha')).toMatchObject({ minHeight: 72, borderRadius: 22, paddingHorizontal: 20, gap: 10 });
    expect(letra('Serie hecha')).toMatchObject({ fontSize: 21, fontWeight: '700' });
    expect(ladoDelIcono('hecha')).toBe(24 * Dimensions.get('window').fontScale);
    expect(caja('Otro ejercicio')).toMatchObject({ minHeight: 56, borderRadius: 18, paddingHorizontal: 16, gap: 8 });
    expect(letra('Otro ejercicio')).toMatchObject({ fontSize: 17, fontWeight: '700' });
    expect(ladoDelIcono('mas')).toBe(20 * Dimensions.get('window').fontScale);
  });

  it('con otro color en un botón sin borde, como Deshacer en el aviso, lo lleva el texto y el borde sigue sin verse', async () => {
    await render(<Boton titulo="Deshacer" variante="sutil" color="#123456" alPulsar={() => {}} />);
    expect(letra('Deshacer')).toMatchObject({ color: '#123456' });
    expect(caja('Deshacer')).toMatchObject({ borderColor: 'transparent' });
  });

  it.each(['secundario', 'mediano'] as const)('con otro color en un botón con borde, el %s, lo llevan el texto y el borde', async (variante) => {
    await render(<Boton titulo="Deshacer" variante={variante} color="#123456" alPulsar={() => {}} />);
    expect(caja('Deshacer')).toMatchObject({ borderColor: '#123456' });
    expect(letra('Deshacer')).toMatchObject({ color: '#123456' });
  });

  it('el icono va delante del texto, en su color, y el lector de pantalla no lo lee', async () => {
    await render(<Boton titulo="Apuntar un entreno" icono="mas" variante="principal" alPulsar={() => {}} />);
    const boton = screen.getByRole('button', { name: 'Apuntar un entreno' });
    const icono = screen.getByTestId('icono-mas', { includeHiddenElements: true });
    const texto = screen.getByText('Apuntar un entreno');
    expect(boton.children.indexOf(icono)).toBeGreaterThanOrEqual(0);
    expect(boton.children.indexOf(icono)).toBeLessThan(boton.children.indexOf(texto));
    // Sobre el color del principal, el icono va en el color de encima, como el texto.
    expect(icono.props.tintColor).toBe(PALETAS.claro.sobrePrimario);
    expect(icono).not.toBeVisible();
    expect(texto).toBeVisible();
  });

  it('con iconoDetras, el icono va detrás del texto, como la marca de Serie hecha', async () => {
    await render(<Boton titulo="Serie hecha" icono="hecha" iconoDetras variante="grande" alPulsar={() => {}} />);
    const boton = screen.getByRole('button', { name: 'Serie hecha' });
    const icono = screen.getByTestId('icono-hecha', { includeHiddenElements: true });
    const texto = screen.getByText('Serie hecha');
    expect(boton.children.indexOf(texto)).toBeGreaterThanOrEqual(0);
    expect(boton.children.indexOf(icono)).toBeGreaterThan(boton.children.indexOf(texto));
  });

  it('el enlace largo lleva el texto al principio de la línea y algo menos de peso; el enlace, centrado y en negrita', async () => {
    const titulo = 'Enlazar en superserie con Remo con mancuerna + Fondos en paralelas';
    await render(
      <>
        <Boton titulo={titulo} icono="enlazar" variante="enlaceLargo" alPulsar={() => {}} />
        <Boton titulo="Serie" icono="mas" variante="enlace" alPulsar={() => {}} />
      </>,
    );
    expect(caja(titulo)).toMatchObject({ justifyContent: 'flex-start' });
    expect(letra(titulo)).toMatchObject({ textAlign: 'left', fontWeight: '600' });
    expect(caja('Serie')).toMatchObject({ justifyContent: 'center' });
    expect(letra('Serie')).toMatchObject({ textAlign: 'center', fontWeight: '700' });
  });

  it('el de contorno lleva el icono y el texto en el color del texto; con otro color, lo lleva todo', async () => {
    await render(<Boton titulo="Igual que la anterior" icono="repetir" variante="contorno" alPulsar={() => {}} />);
    const icono = () => screen.getByTestId('icono-repetir', { includeHiddenElements: true });
    expect(icono().props.tintColor).toBe(PALETAS.claro.texto);
    expect(letra('Igual que la anterior')).toMatchObject({ color: PALETAS.claro.texto });
    // Su icono mide 18, como en la maqueta.
    expect(ladoDelIcono('repetir')).toBe(18 * Dimensions.get('window').fontScale);

    await render(
      <Boton titulo="Igual que la anterior" icono="repetir" variante="contorno" color="#123456" alPulsar={() => {}} />,
    );
    expect(icono().props.tintColor).toBe('#123456');
    expect(letra('Igual que la anterior')).toMatchObject({ color: '#123456' });
  });

  it('el texto se parte en líneas en vez de cortarse', async () => {
    await render(<Boton titulo="Igual que la anterior (70 kg × 8)" variante="contorno" alPulsar={() => {}} />);
    const texto = screen.getByText('Igual que la anterior (70 kg × 8)');
    expect(texto.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(texto.props.style)).toMatchObject({ flexShrink: 1 });
  });
});

describe.each(['claro', 'oscuro'] as const)('Las clases de botón en modo %s', (modo) => {
  const paleta = PALETAS[modo];
  beforeEach(() => jest.mocked(useColorScheme).mockReturnValue(modo === 'oscuro' ? 'dark' : 'light'));
  afterEach(() => jest.mocked(useColorScheme).mockReturnValue('light'));

  // Solo el principal, el grande y el relleno llevan el color de las acciones, y el de error, el suyo:
  // los demás van en neutros. El icono va en el color del texto de su clase, y la sombra, solo en el
  // principal y en el grande.
  it.each([
    ['principal', paleta.primario, paleta.primario, paleta.sobrePrimario],
    ['grande', paleta.primario, paleta.primario, paleta.sobrePrimario],
    ['mediano', 'transparent', paleta.bordeControl, paleta.texto],
    ['relleno', paleta.primario, paleta.primario, paleta.sobrePrimario],
    ['secundario', 'transparent', paleta.bordeControl, paleta.texto],
    ['tonal', paleta.superficieSuave, paleta.superficieSuave, paleta.texto],
    ['contorno', paleta.superficie, paleta.bordeControl, paleta.texto],
    ['enlace', 'transparent', 'transparent', paleta.texto],
    ['enlaceLargo', 'transparent', 'transparent', paleta.texto],
    ['sutil', 'transparent', 'transparent', paleta.textoTenue],
    ['error', 'transparent', 'transparent', paleta.error],
  ] as const)('%s: fondo, borde de 2, texto e icono de su clase, su sombra, y nunca menos de 48', async (variante, fondo, borde, tinta) => {
    await render(<Boton titulo="Probar" icono="mas" variante={variante as VarianteDeBoton} alPulsar={() => {}} />);
    const estilo = caja('Probar');
    expect(estilo).toMatchObject({ backgroundColor: fondo, borderColor: borde, borderWidth: 2 });
    expect(estilo.boxShadow).toBe(
      variante === 'principal' || variante === 'grande' ? sombraDelBotonPrincipal(paleta) : undefined,
    );
    expect(estilo.minHeight).toBeGreaterThanOrEqual(48);
    expect(estilo.minWidth).toBeGreaterThanOrEqual(48);
    expect(letra('Probar')).toMatchObject({ color: tinta });
    expect(screen.getByTestId('icono-mas', { includeHiddenElements: true }).props.tintColor).toBe(tinta);
  });
});
