import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { anchoEnFila } from '@/componentes/CampoConPasos';
import { horaDeInstante } from '@/datos/fechas';
import { CarreraEnCinta } from '@/gimnasio/CarreraEnCinta';
import type { BloqueDeCarrera } from '@/gimnasio/editor';
import { T0 } from '@/pruebas/datos';
import { PALETAS } from '@/tema/colores';
import { espacio } from '@/tema/medidas';

// La escala de la letra del sistema: en Jest vale 2 si no se dice otra cosa.
let mockEscala = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: mockEscala }),
}));

/** El estilo de un elemento, con sus capas juntas. */
const estilo = (elemento: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(elemento.props.style);

const CINTA: BloqueDeCarrera = {
  tipo: 'carrera',
  id: 'c1',
  kilometros: '1,5',
  minutos: '10',
  descansoDespues: '',
  hecha: null,
  saltada: false,
};

function carrera(props: Partial<Parameters<typeof CarreraEnCinta>[0]> = {}) {
  return (
    <CarreraEnCinta
      bloque={CINTA}
      nombre={{ enFrase: 'la carrera en cinta', alEmpezar: 'Carrera en cinta', ejercicios: [] }}
      ultimo={false}
      entrenando={false}
      entrenado={false}
      cambiar={() => {}}
      conDeshacer={() => {}}
      alHacerAhora={() => {}}
      {...props}
    />
  );
}

describe('La carrera en cinta en el editor', () => {
  afterEach(() => {
    mockEscala = 1;
  });

  it('lleva su nombre y Quitar arriba, la distancia y los minutos en fila, y sus descansos', async () => {
    await render(carrera());
    expect(screen.getByRole('header', { name: 'Carrera en cinta' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Quitar la carrera en cinta' })).toBeOnTheScreen();
    expect(screen.getByTestId('campos')).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 });
    const [distancia, tiempo] = screen.getAllByTestId('campo-con-pasos');
    expect(estilo(distancia)).toMatchObject({ flexBasis: anchoEnFila(1) });
    expect(estilo(tiempo)).toMatchObject({ flexBasis: anchoEnFila(1) });
    expect(screen.getByLabelText('Distancia de la carrera en cinta, en kilómetros').props.value).toBe('1,5');
    expect(screen.getByRole('button', { name: 'Descansos de la carrera en cinta: nada previsto' })).toBeOnTheScreen();
  });

  it('la distancia y los minutos caben uno al lado del otro en un móvil de 390, y en uno de 360 se apilan', async () => {
    await render(carrera());
    // Lo que les queda: el móvil sin el margen de la pantalla, el borde y el relleno de la tarjeta y el de la fila.
    const tarjeta = estilo(screen.getByTestId('bloque'));
    const campos = estilo(screen.getByTestId('campos'));
    const relleno = Number(estilo(screen.getByTestId('de-la-carrera')).paddingHorizontal);
    const lados = espacio[4] + Number(tarjeta.borderWidth) + Number(tarjeta.padding) + relleno;
    const fila = (movil: number) => movil - 2 * lados;
    const [distancia] = screen.getAllByTestId('campo-con-pasos');
    const dos = 2 * Number(estilo(distancia).flexBasis) + Number(campos.gap);
    expect(dos).toBeLessThanOrEqual(fila(390));
    expect(dos).toBeGreaterThan(fila(360));
  });

  it('como una serie: entrenando lleva Hacer ahora y, hecha, Quitar la marca con su hora, que se puede deshacer', async () => {
    const alHacerAhora = jest.fn();
    const conDeshacer = jest.fn();
    await render(carrera());
    expect(screen.queryByText('Hacer ahora')).toBeNull();
    await render(carrera({ entrenando: true, alHacerAhora }));
    const ahora = screen.getByRole('button', { name: 'Hacer ahora la carrera en cinta' });
    expect(within(ahora).getByText('Hacer ahora')).toBeOnTheScreen();
    await fireEvent.press(ahora);
    expect(alHacerAhora).toHaveBeenCalledWith('c1');

    for (const entrenando of [true, false]) {
      await render(carrera({ bloque: { ...CINTA, hecha: T0 }, entrenando, conDeshacer }));
      expect(screen.queryByText('Hacer ahora')).toBeNull();
      await fireEvent.press(
        screen.getByRole('button', { name: `Quitar la marca de las ${horaDeInstante(T0)} de la carrera en cinta` }),
      );
      expect(conDeshacer).toHaveBeenLastCalledWith('Marca quitada', expect.any(Function));
    }
    expect(conDeshacer).toHaveBeenCalledTimes(2);
  });

  it('saltada, lo pone debajo de su nombre si se ha entrenado', async () => {
    const saltada = { ...CINTA, saltada: true };
    await render(carrera({ bloque: saltada }));
    expect(screen.queryByText('Saltada')).toBeNull();
    await render(carrera({ bloque: saltada, entrenado: true }));
    expect(estilo(screen.getByText('Saltada'))).toMatchObject({ fontSize: 14, color: PALETAS.claro.textoTenue });
  });

  it('con la letra grande, cada campo ocupa la línea entera', async () => {
    mockEscala = Math.fround(1.3);
    await render(carrera());
    for (const campo of screen.getAllByTestId('campo-con-pasos')) expect(campo).toHaveStyle({ flexBasis: '100%' });
  });
});
