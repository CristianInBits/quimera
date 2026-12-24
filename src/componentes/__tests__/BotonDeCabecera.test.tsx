import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { BotonDeCabecera } from '@/componentes/BotonDeCabecera';
import { ESCALA_DE_LA_CABECERA } from '@/tema/medidas';

// La escala de la letra del sistema.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));

const estilo = (elemento: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(elemento.props.style);

describe('Un botón de la cabecera', () => {
  afterEach(() => {
    mockEscala = 1;
  });

  it('se toca en 48 por 48 como poco, y 8 más por cada lado', async () => {
    const alPulsar = jest.fn();
    await render(<BotonDeCabecera titulo="Lista" icono="lista" alPulsar={alPulsar} />);
    const boton = screen.getByRole('button', { name: 'Lista' });
    expect(estilo(boton)).toMatchObject({ minWidth: 48, minHeight: 48, flexDirection: 'row', gap: 8 });
    expect(boton.props.hitSlop).toBe(8);
    await fireEvent.press(boton);
    expect(alPulsar).toHaveBeenCalledTimes(1);
  });

  it('dice su etiqueta al lector de pantalla, si la lleva, y sin icono no deja su hueco', async () => {
    await render(<BotonDeCabecera titulo="Acabar" etiqueta="Acabar el entreno" alPulsar={() => {}} />);
    const boton = screen.getByRole('button', { name: 'Acabar el entreno' });
    expect(boton.children).toEqual([screen.getByText('Acabar')]);
  });

  it('crece con la letra del sistema lo mismo que el título de la cabecera, también el icono', async () => {
    mockEscala = 2;
    await render(<BotonDeCabecera titulo="Lista" icono="lista" alPulsar={() => {}} />);
    expect(screen.getByText('Lista').props).toMatchObject({ maxFontSizeMultiplier: ESCALA_DE_LA_CABECERA, numberOfLines: 1 });
    expect(estilo(screen.getByTestId('icono-lista', { includeHiddenElements: true })).width).toBeCloseTo(22 * ESCALA_DE_LA_CABECERA, 9);
  });
});
