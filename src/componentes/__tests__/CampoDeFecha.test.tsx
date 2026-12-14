import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { CampoDeFecha } from '@/componentes/CampoDeFecha';

const elegidos = { alElegirDia: jest.fn(), alElegirHora: jest.fn() };
const campo = (hora: string | null = '18:30') => (
  <CampoDeFecha fecha="2026-11-14" hora={hora} hoy="2026-11-15" alElegirDia={elegidos.alElegirDia} alElegirHora={elegidos.alElegirHora} />
);

/** El selector del iPhone, que sale debajo de los botones, o undefined si no está abierto. */
function selectorDelIphone() {
  type Nodo = ReturnType<typeof screen.getByText>;
  const buscar = (nodo: Nodo): Nodo | undefined => {
    if (nodo.type === 'RNDateTimePicker') return nodo;
    return nodo.children.map((hijo) => (typeof hijo === 'string' ? undefined : buscar(hijo))).find((hijo) => hijo !== undefined);
  };
  return screen.root === null ? undefined : buscar(screen.root);
}

describe('El día y la hora del entreno', () => {
  beforeEach(() => {
    elegidos.alElegirDia.mockClear();
    elegidos.alElegirHora.mockClear();
  });

  it('en Android, cada botón abre su diálogo con lo que hay, y lo elegido llega solo: el día o la hora', async () => {
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    const dialogo = jest.spyOn(DateTimePickerAndroid, 'open').mockImplementation(() => {});
    try {
      await render(campo());
      expect(screen.getByText('Ayer, 18:30')).toBeOnTheScreen();
      await fireEvent.press(screen.getByText('Cambiar el día'));
      const dia = dialogo.mock.calls[0][0];
      // Desde el año 2000, el primer día que admite la base, hasta hoy.
      expect(dia).toMatchObject({
        mode: 'date',
        value: new Date(2026, 10, 14, 18, 30),
        minimumDate: new Date(2000, 0, 1),
        maximumDate: new Date(2026, 10, 15),
      });
      const elegido = new Date(2026, 10, 12, 18, 30);
      dia.onValueChange?.({ nativeEvent: { timestamp: elegido.getTime(), utcOffset: 0 } }, elegido);
      expect(elegidos.alElegirDia.mock.calls).toEqual([['2026-11-12']]);
      expect(elegidos.alElegirHora).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByText('Cambiar la hora'));
      const hora = dialogo.mock.calls[1][0];
      expect(hora).toMatchObject({ mode: 'time', is24Hour: true, value: new Date(2026, 10, 14, 18, 30) });
      const otra = new Date(2026, 10, 14, 7, 5);
      hora.onValueChange?.({ nativeEvent: { timestamp: otra.getTime(), utcOffset: 0 } }, otra);
      expect(elegidos.alElegirHora.mock.calls).toEqual([['07:05']]);
      expect(elegidos.alElegirDia).toHaveBeenCalledTimes(1);
    } finally {
      dialogo.mockRestore();
      android.restore();
    }
  });

  it('en el iPhone, el selector sale debajo, y se cierra con el mismo botón', async () => {
    await render(campo());
    expect(selectorDelIphone()).toBeUndefined();
    await fireEvent.press(screen.getByText('Cambiar el día'));
    const dia = selectorDelIphone();
    if (dia === undefined) throw new Error('No ha salido el selector.');
    expect(dia.props).toMatchObject({
      mode: 'date',
      date: new Date(2026, 10, 14, 18, 30).getTime(),
      minimumDate: new Date(2000, 0, 1).getTime(),
      maximumDate: new Date(2026, 10, 15).getTime(),
    });
    await fireEvent(dia, 'change', { nativeEvent: { timestamp: new Date(2026, 10, 12, 18, 30).getTime() } });
    expect(elegidos.alElegirDia.mock.calls).toEqual([['2026-11-12']]);
    await fireEvent.press(screen.getByText('Cambiar la hora'));
    const hora = selectorDelIphone();
    if (hora === undefined) throw new Error('No ha salido el selector.');
    expect(hora.props).toMatchObject({ mode: 'time', date: new Date(2026, 10, 14, 18, 30).getTime() });
    expect(hora.props.maximumDate).toBeUndefined();
    await fireEvent(hora, 'change', { nativeEvent: { timestamp: new Date(2026, 10, 14, 7, 5).getTime() } });
    expect(elegidos.alElegirHora.mock.calls).toEqual([['07:05']]);
    await fireEvent.press(screen.getByText('Cambiar la hora'));
    expect(selectorDelIphone()).toBeUndefined();
  });

  it('sin hora, enseña solo el día', async () => {
    await render(campo(null));
    expect(screen.getByText('Ayer')).toBeOnTheScreen();
  });
});
