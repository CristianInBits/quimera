import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SinDobleToque } from '@/componentes/SinDobleToque';
import { TarjetaDeOpcion } from '@/componentes/TarjetaDeOpcion';
import { useAhora } from '@/componentes/useAhora';
import { useEspera } from '@/componentes/useEspera';
import { useHoy } from '@/componentes/useHoy';
import { leerAjuste } from '@/datos/ajustes';
import { leerEjercicios, leerEjerciciosPorClave, type Ejercicio } from '@/datos/ejercicios';
import { usePuerta } from '@/datos/usarBase';
import { usePaleta } from '@/tema/colores';
import { espacio, texto } from '@/tema/medidas';

import { LA_CARRERA, type Pedido } from './alAbrir';
import { alDia, sePuedeEntrenar } from './directo';
import { CLAVE_DEL_BORRADOR, ejerciciosDe, leerBorrador, type EntrenoEnEdicion } from './editor';
import { EntrenoAMedias } from './EntrenoAMedias';
import { SelectorDeEjercicio } from './SelectorDeEjercicio';
import { ejerciciosQueLleva } from './textosDeEntrenar';

type Leido = {
  /** El entreno a medias, tal como se guardó, o null si no hay. */
  borrador: EntrenoEnEdicion | null;
  /** Los ejercicios que lleva, por su clave, también los retirados. */
  susEjercicios: Map<string, Ejercicio>;
  /** Los que se pueden elegir. */
  elegibles: Ejercicio[];
};

/** Abre el editor, que es quien cambia el entreno y guarda su borrador: esta página solo lo lee. */
const abrirElEditor = (pedido: Pedido) => router.navigate({ pathname: '/apuntar/gimnasio', params: pedido });

/**
 * Lo que lleva la página de Gimnasio: «Entrenar», que va serie a serie, y
 * «Lista», para prepararlo o para apuntar uno ya hecho. Con un entreno a medias,
 * su tarjeta va en el sitio de las dos.
 *
 * Sin ningún ejercicio, «Entrenar» deja elegir el primero aquí mismo, y el entreno
 * se empieza al elegirlo: si se cierra el selector sin elegir, no ha pasado nada.
 */
export function PaginaDeGimnasio() {
  const puerta = usePuerta();
  const paleta = usePaleta();
  const hoy = useHoy();
  const ahora = useAhora(60_000);
  // La página llega hasta abajo, por detrás de la barra de navegación de Android.
  const margenes = useSafeAreaInsets();
  const [leido, setLeido] = useState<Leido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const responde = useEspera('');

  // Se lee al volver del editor, que puede haber cambiado el entreno a medias, y al abrirse, aunque
  // sea debajo de él: con uno en marcha se abren los dos a la vez, y al volver saldría en blanco.
  const delante = useIsFocused();
  useEffect(() => {
    let vivo = true;
    puerta
      .leer(async (l): Promise<Leido> => {
        const borrador = leerBorrador(await leerAjuste(l, CLAVE_DEL_BORRADOR));
        const suyos = borrador === null ? [] : ejerciciosDe(borrador);
        return { borrador, susEjercicios: await leerEjerciciosPorClave(l, suyos), elegibles: await leerEjercicios(l) };
      })
      .then((nuevo) => {
        if (!vivo) return;
        setLeido(nuevo);
        setError(null);
      })
      .catch((e: unknown) => {
        if (vivo) setError(`No se pudo leer lo que tienes a medias. (${String(e)})`);
      });
    return () => {
      vivo = false;
    };
  }, [puerta, delante]);

  if (leido === null) {
    return (
      <View style={estilos.contenido}>
        {error !== null && <Text style={[estilos.error, { color: paleta.error }]}>{error}</Text>}
      </View>
    );
  }

  const entreno = leido.borrador === null ? null : alDia(leido.borrador, ahora);
  const seEntrena = entreno === null || sePuedeEntrenar(entreno, ahora);

  /**
   * Si se hace caso a un toque en una de las dos. Tocadas seguidas, «Lista» y «Entrenar» abrirían el
   * editor con el selector encima: cuenta la primera. La segunda no, ni aunque el móvil se atasque y
   * llegue pasado el medio segundo, con el editor o el selector ya abiertos.
   */
  const haceCaso = () => delante && !eligiendo && responde();

  /** «Entrenar» o «Seguir entrenando». */
  const alEntrenar = () => {
    if (!haceCaso()) return;
    if (entreno === null || (entreno.directo === null && entreno.bloques.length === 0)) setEligiendo(true);
    else abrirElEditor({ abrir: 'entrenar' });
  };

  /** «Lista» o «Ver la lista». */
  const alVerLaLista = () => {
    if (haceCaso()) abrirElEditor({ abrir: 'lista' });
  };

  const empezarCon = (con: string) => {
    setEligiendo(false);
    abrirElEditor({ abrir: 'entrenar', con });
  };

  // Lo que pone otra cosa debajo del dedo: el selector, que al quitarse lo destapa todo, y lo que
  // cambia al volver del editor o a las cuatro horas de lo último que se hizo.
  const debajoDelDedo = [eligiendo, seEntrena, entreno !== null && ejerciciosQueLleva(entreno, leido.susEjercicios)].join(' ');

  return (
    <>
      <ScrollView testID="pagina" contentContainerStyle={{ paddingBottom: margenes.bottom + espacio[8] }}>
        <SinDobleToque queSeVe={debajoDelDedo} style={estilos.contenido}>
          {error !== null && <Text style={[estilos.error, { color: paleta.error }]}>{error}</Text>}
          {entreno === null ? (
            <>
              <TarjetaDeOpcion
                icono="entrenar"
                nombre="Entrenar"
                paraQue="Serie a serie. Eliges los ejercicios sobre la marcha."
                alPulsar={alEntrenar}
              />
              <TarjetaDeOpcion
                icono="lista"
                nombre="Lista"
                paraQue="Para prepararlo antes o apuntar uno que ya hiciste."
                alPulsar={alVerLaLista}
              />
            </>
          ) : (
            <EntrenoAMedias
              entreno={entreno}
              ejercicios={leido.susEjercicios}
              hoy={hoy}
              seEntrena={seEntrena}
              alEntrenar={alEntrenar}
              alVerLaLista={alVerLaLista}
            />
          )}
        </SinDobleToque>
      </ScrollView>

      <SelectorDeEjercicio
        visible={eligiendo}
        ejercicios={leido.elegibles}
        color={paleta.disciplina.gimnasio.texto}
        alElegir={(ejercicio) => empezarCon(ejercicio.id)}
        alElegirCarrera={() => empezarCon(LA_CARRERA)}
        alCerrar={() => setEligiendo(false)}
      />
    </>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingTop: espacio[1],
    paddingHorizontal: espacio[4],
    gap: 10,
  },
  error: {
    fontSize: texto.m,
  },
});
