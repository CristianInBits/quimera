import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AvisoDeshacer, SEGUNDOS_CON_LECTOR, SEGUNDOS_PARA_DESHACER } from '@/componentes/AvisoDeshacer';
import { ESPERA_TRAS_CAMBIAR } from '@/componentes/useEspera';
import { PALETAS } from '@/tema/colores';

// En Android la app se dibuja hasta abajo, por detrás de la barra de los tres
// botones: si el aviso no la tiene en cuenta, la barra tapa «Deshacer».
describe('El aviso de deshacer', () => {
  it('dice lo que mide al pintarse, para que la pantalla le deje sitio debajo', async () => {
    const alMedir = jest.fn();
    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }}
      >
        <AvisoDeshacer texto="Serie 1 quitada" alDeshacer={() => {}} alAcabar={() => {}} onLayout={alMedir} />
      </SafeAreaProvider>,
    );
    // fireEvent.layout no sube por el árbol: solo lo recibe la caja del aviso, como en el móvil.
    await fireEvent.layout(screen.getByTestId('aviso-deshacer'), { x: 16, y: 700, width: 358, height: 56 });
    expect(alMedir).toHaveBeenCalledTimes(1);
    expect(alMedir.mock.calls[0][0].nativeEvent.layout.height).toBe(56);
  });
  it('queda por encima de la barra de navegación del sistema', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 400, height: 800 },
          insets: { top: 24, right: 0, bottom: 48, left: 0 },
        }}
      >
        <AvisoDeshacer texto="Serie 1 quitada" alDeshacer={() => {}} alAcabar={() => {}} />
      </SafeAreaProvider>,
    );

    // El aviso es la caja que lleva el texto: 48 de la barra y 16 de margen.
    expect(screen.getByText('Serie 1 quitada').parent).toHaveStyle({ bottom: 64 });
  });

  it('flotando, deja a cada lado 16, el margen del editor, o el margen de su pantalla si se lo dan', async () => {
    const metricas = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    await render(
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDeshacer texto="Serie 1 quitada" alDeshacer={() => {}} alAcabar={() => {}} />
        <AvisoDeshacer texto="Entreno de hoy borrado" margen={20} alDeshacer={() => {}} alAcabar={() => {}} />
      </SafeAreaProvider>,
    );
    const [delEditor, delHistorial] = screen.getAllByTestId('aviso-deshacer');
    expect(delEditor).toHaveStyle({ position: 'absolute', left: 16, right: 16 });
    expect(delHistorial).toHaveStyle({ position: 'absolute', left: 20, right: 20 });
  });

  it('arriba, como en «Entrenar», flota a 8 de la cabecera; encima de algo, como el botón de la lista, a 16 de ello', async () => {
    const metricas = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 24, right: 0, bottom: 48, left: 0 } };
    await render(
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDeshacer texto="Serie 1 hecha" arriba alDeshacer={() => {}} alAcabar={() => {}} />
        <AvisoDeshacer texto="Serie 1 quitada" encimaDe={104} alDeshacer={() => {}} alAcabar={() => {}} />
      </SafeAreaProvider>,
    );
    const [arriba, encima] = screen.getAllByTestId('aviso-deshacer').map((aviso) => StyleSheet.flatten(aviso.props.style));
    // La pantalla empieza debajo de la cabecera: no cuenta la barra de estado.
    expect(arriba).toMatchObject({ position: 'absolute', top: 8 });
    expect(arriba.bottom).toBeUndefined();
    expect(encima).toMatchObject({ position: 'absolute', bottom: 104 + 16 });
  });

  it('el lector de pantalla lo dice una vez, con lo que viene detrás si lo hay, y no lo repite al volver a pintarse', async () => {
    const anuncio = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const nada = () => {};
    const metricas = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    const aviso = (yAhora?: string) => (
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDeshacer texto="Serie 1 hecha" yAhora={yAhora} alDeshacer={nada} alAcabar={nada} />
      </SafeAreaProvider>
    );
    try {
      anuncio.mockClear();
      const pantalla = await render(aviso('Press banca, serie 2 de 3.'));
      await pantalla.rerender(aviso('Press banca, serie 2 de 3.'));
      expect(anuncio.mock.calls).toEqual([['Serie 1 hecha. Se puede deshacer. Press banca, serie 2 de 3.']]);
      anuncio.mockClear();
      await render(aviso());
      expect(anuncio.mock.calls).toEqual([['Serie 1 hecha. Se puede deshacer.']]);
    } finally {
      anuncio.mockRestore();
    }
  });

  it.each([
    ['', false, SEGUNDOS_PARA_DESHACER],
    [' con un lector de pantalla encendido, que tarda en decirlo,', true, SEGUNDOS_CON_LECTOR],
  ])('se va solo%s a los segundos que le tocan, y si se quita antes no acaba', async (_cuando, conLector, segundos) => {
    jest.useFakeTimers();
    const pasan = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
    const metricas = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    const alAcabar = jest.fn();
    const poner = (yaContesta = true) => {
      if (yaContesta) jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(conLector);
      return render(
        <SafeAreaProvider initialMetrics={metricas}>
          <AvisoDeshacer texto="Serie 1 hecha" alDeshacer={() => {}} alAcabar={alAcabar} />
        </SafeAreaProvider>,
      );
    };
    try {
      const pantalla = await poner();
      await pasan(segundos * 1000 - 100);
      expect(alAcabar).not.toHaveBeenCalled();
      await pasan(100);
      expect(alAcabar).toHaveBeenCalledTimes(1);
      await pantalla.unmount();
      const otra = await poner();
      await pasan(1000);
      await otra.unmount();
      // Y esta se quita antes de saber si hay un lector de pantalla.
      let contestar = (_conLector: boolean) => {};
      jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockReturnValueOnce(new Promise((resolve) => (contestar = resolve)));
      const laUltima = await poner(false);
      await laUltima.unmount();
      contestar(conLector);
      await pasan(60_000);
      expect(alAcabar).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('nada más salir no hace caso, para que un doble toque no deshaga lo que acaba de hacer, y nada más destaparse tampoco', async () => {
    jest.useFakeTimers();
    const pasan = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
    const metricas = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    const alDeshacer = jest.fn();
    const aviso = (queSeVe: string) => (
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDeshacer texto="Serie 1 hecha" queSeVe={queSeVe} alDeshacer={alDeshacer} alAcabar={() => {}} />
      </SafeAreaProvider>
    );
    const tocar = () => fireEvent.press(screen.getByText('Deshacer'));
    try {
      const pantalla = await render(aviso('con el selector encima'));
      await pasan(ESPERA_TRAS_CAMBIAR - 1);
      await tocar();
      expect(alDeshacer).not.toHaveBeenCalled();
      await pasan(1);
      await tocar();
      expect(alDeshacer).toHaveBeenCalledTimes(1);
      await pantalla.rerender(aviso('sin el selector'));
      await tocar();
      expect(alDeshacer).toHaveBeenCalledTimes(1);
      await pasan(ESPERA_TRAS_CAMBIAR);
      await tocar();
      expect(alDeshacer).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('en línea, en su sitio, no flota ni lleva márgenes a los lados', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }}
      >
        <AvisoDeshacer texto="Entreno de hoy borrado" enLinea margen={20} alDeshacer={() => {}} alAcabar={() => {}} />
      </SafeAreaProvider>,
    );
    const estilo = StyleSheet.flatten(screen.getByTestId('aviso-deshacer').props.style);
    expect(estilo).toMatchObject({ marginBottom: 12 });
    expect(estilo.position).toBeUndefined();
    expect(estilo.left).toBeUndefined();
    expect(estilo.right).toBeUndefined();
  });

  it('«Deshacer» se lee sobre el aviso: va en el color del fondo, y el aviso en el del texto', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 400, height: 800 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <AvisoDeshacer texto="Serie 1 quitada" alDeshacer={() => {}} alAcabar={() => {}} />
      </SafeAreaProvider>,
    );
    expect(screen.getByText('Deshacer')).toHaveStyle({ color: PALETAS.claro.fondo });
    expect(screen.getByText('Serie 1 quitada').parent).toHaveStyle({ backgroundColor: PALETAS.claro.texto });
  });
});
