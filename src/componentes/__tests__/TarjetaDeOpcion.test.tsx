import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';

import { TarjetaDeOpcion } from '@/componentes/TarjetaDeOpcion';
import { PALETAS } from '@/tema/colores';

// La escala de la letra del sistema.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));

const PARA_QUE = 'Serie a serie. Eliges los ejercicios sobre la marcha.';
const alPulsar = jest.fn();
const pintar = () => render(<TarjetaDeOpcion icono="entrenar" nombre="Entrenar" paraQue={PARA_QUE} alPulsar={alPulsar} />);
const tarjeta = () => screen.getByRole('button', { name: `Entrenar. ${PARA_QUE}` });
const estilo = (elemento: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(elemento.props.style);
const lado = (icono: string) => estilo(screen.getByTestId(`icono-${icono}`, { includeHiddenElements: true })).width;

describe('La tarjeta de una opción', () => {
  afterEach(() => {
    mockEscala = 1;
    alPulsar.mockClear();
    jest.mocked(useColorScheme).mockReset();
  });

  it('se toca entera, y el lector de pantalla dice su nombre y para qué es', async () => {
    await pintar();
    await fireEvent.press(tarjeta());
    // También en el texto, que es donde cae casi siempre el dedo.
    await fireEvent.press(screen.getByText(PARA_QUE));
    expect(alPulsar).toHaveBeenCalledTimes(2);
  });

  it('es como en la maqueta: borde de 2, esquina de 24, el icono de 28 y la flecha de 22', async () => {
    await pintar();
    expect(tarjeta()).toHaveStyle({ borderWidth: 2, borderRadius: 24, paddingVertical: 14, paddingLeft: 16, paddingRight: 14 });
    expect([lado('entrenar'), lado('siguiente')]).toEqual([28, 22]);
    expect(estilo(screen.getByText('Entrenar'))).toMatchObject({ fontSize: 18, fontWeight: '700' });
    expect(estilo(screen.getByText(PARA_QUE))).toMatchObject({ fontSize: 14, lineHeight: 19 });
  });

  it('para qué es va al lado del icono y, desde el 130 %, debajo, a todo el ancho, con los iconos sin crecer más', async () => {
    /** Si lo que explica está en la misma caja que el nombre. */
    const juntos = () => screen.getByText(PARA_QUE).parent === screen.getByText('Entrenar').parent;
    mockEscala = 1.29;
    await pintar();
    expect(juntos()).toBe(true);
    await screen.unmount();
    // Lo que dice Android con el 130 %.
    mockEscala = 1.2999999523162842;
    await pintar();
    expect(juntos()).toBe(false);
    expect(screen.getByText(PARA_QUE).parent).toBe(tarjeta());
    await screen.unmount();
    mockEscala = 2;
    await pintar();
    expect(screen.getAllByText(PARA_QUE)).toHaveLength(1);
    expect(lado('entrenar')).toBeCloseTo(28 * 1.3);
    expect(lado('siguiente')).toBeCloseTo(22 * 1.3);
  });

  it.each(['claro', 'oscuro'] as const)('en modo %s, va en la superficie, con el borde de los controles', async (modo) => {
    jest.mocked(useColorScheme).mockReturnValue(modo === 'claro' ? 'light' : 'dark');
    const paleta = PALETAS[modo];
    await pintar();
    expect(tarjeta()).toHaveStyle({ backgroundColor: paleta.superficie, borderColor: paleta.bordeControl });
    expect(estilo(screen.getByText('Entrenar')).color).toBe(paleta.texto);
    expect(estilo(screen.getByText(PARA_QUE)).color).toBe(paleta.textoTenue);
    for (const icono of ['entrenar', 'siguiente']) {
      expect(screen.getByTestId(`icono-${icono}`, { includeHiddenElements: true }).props.tintColor).toBe(paleta.texto);
    }
  });
});
