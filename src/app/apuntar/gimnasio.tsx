import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, BackHandler, Keyboard, Platform, StyleSheet, Text, View } from 'react-native';

import { BotonDeCabecera } from '@/componentes/BotonDeCabecera';
import { TituloConMarca } from '@/componentes/TituloConMarca';
import { useEspera } from '@/componentes/useEspera';
import { useHoy } from '@/componentes/useHoy';
import { leerAjuste, ponerAjusteEn, quitarAjusteLocalEn } from '@/datos/ajustes';
import { GRUPOS_DEL_GIMNASIO } from '@/datos/catalogo';
import { leerEjercicios, leerEjerciciosPorClave, type Ejercicio } from '@/datos/ejercicios';
import { EntrenoCambiado, EntrenoNoValido, guardarEntrenoEn, huellaDelEntreno, leerEntreno } from '@/datos/entrenos';
import { fechaAlEmpezar, fechaDeInstante, horaDeInstante } from '@/datos/fechas';
import { nuevoId } from '@/datos/movil';
import { usePuerta } from '@/datos/usarBase';
import { LA_CARRERA, alAbrir, paraAhora, type Pedido } from '@/gimnasio/alAbrir';
import {
  acabar,
  ajustar,
  alDia,
  apuntarCarrera,
  entrenar,
  hacerAhora,
  loQueToca,
  loUltimo,
  seDaPorCorrida,
  sinLoQueNoSeMarco,
} from '@/gimnasio/directo';
import {
  CLAVE_DEL_BORRADOR,
  anadirEjercicio,
  claveDeCorreccion,
  comoEntrenoNuevo,
  ejerciciosDe,
  empezarAhoraSiVacio,
  entrenoNuevo,
  leerBorrador,
  nombresDeLosBloques,
  paraCorregir,
  tieneAlgo,
  validar,
  type EntrenoEnEdicion,
} from '@/gimnasio/editor';
import { Entrenar } from '@/gimnasio/Entrenar';
import { ListaDelEntreno, type PorDonde } from '@/gimnasio/ListaDelEntreno';
import { MinutosEntrenando } from '@/gimnasio/MinutosEntrenando';
import { SelectorDeEjercicio } from '@/gimnasio/SelectorDeEjercicio';
import { antesDeGuardar, avisoDeHacerAhora } from '@/gimnasio/textosDeEntrenar';
import { usePaleta } from '@/tema/colores';
import { texto } from '@/tema/medidas';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/** Lo que dice el lector de pantalla cuando sale la lista. */
const LA_LISTA = 'Lista del entreno.';

/** Por dónde se abre la lista de un entreno en marcha: por el ejercicio en el que se está. */
function dondeSeEsta(e: EntrenoEnEdicion): PorDonde {
  const p = loQueToca(e) ?? loUltimo(e);
  return p === null ? 'el principio' : { bloque: e.bloques[p.b].id };
}

/**
 * El editor de un entreno de gimnasio. Cada entreno lleva el suyo: si el editor ya
 * es la pantalla de delante, venir aquí no abre otra, solo le cambia los parámetros,
 * y sin la clave el aviso de deshacer o el selector de uno servirían para el otro.
 */
export default function ApuntarGimnasio() {
  const { corregir, abrir, con } = useLocalSearchParams<Pedido & { corregir?: string }>();
  return <Editor key={corregir ?? 'nuevo'} corregir={corregir} loPedido={{ abrir, con }} />;
}

/**
 * Apuntar un entreno de gimnasio, en directo o después, o corregir uno ya
 * guardado, con el parámetro «corregir». Todo lo que se escribe se guarda solo
 * como borrador en este móvil, así que cerrar la app no pierde nada: al volver,
 * el entreno sigue donde estaba. Cada corrección tiene su propio borrador,
 * aparte del entreno nuevo a medias.
 *
 * Se ve de dos formas, sobre el mismo entreno y el mismo borrador: la lista
 * (ListaDelEntreno), para prepararlo, apuntarlo o corregirlo, y «Entrenar», que
 * lo lleva serie a serie (Entrenar). La página de Gimnasio pide cuál de las dos
 * se abre; si nadie lo pide, con un entreno en marcha se abre «Entrenar». De una a
 * otra se va con «Lista» y «Seguir entrenando». Aquí está lo que comparten: el
 * entreno, su borrador, guardarlo, la cabecera, el selector y el aviso de deshacer.
 */
function Editor({ corregir, loPedido }: { corregir: string | undefined; loPedido: Pedido }) {
  const corrigiendo = corregir !== undefined;
  // Lo que se pide al abrir vale una vez.
  const pedido = useRef(loPedido);
  // El borrador de esta pantalla, y dónde se aparta si esta versión no lo sabe leer.
  const clave = corregir === undefined ? CLAVE_DEL_BORRADOR : claveDeCorreccion(corregir);
  const puerta = usePuerta();
  const paleta = usePaleta();
  const hoy = useHoy();
  const color = paleta.disciplina.gimnasio.texto;
  const [elegibles, setElegibles] = useState<Ejercicio[] | null>(null);
  const [retirados, setRetirados] = useState<Ejercicio[]>([]);
  const [entreno, setEntreno] = useState<EntrenoEnEdicion | null>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  // Entrenando, si la persona ha vuelto a la lista. Sin nada en marcha siempre se ve la lista.
  const [enLaLista, setEnLaLista] = useState(false);
  const [porDonde, setPorDonde] = useState<PorDonde>('el principio');
  // Desde dónde se abrió el selector sigue ahí al cerrarlo, para que no cambie mientras se va.
  const [selector, setSelector] = useState<{ abierto: boolean; para: 'la lista' | 'entrenar' }>({
    abierto: false,
    para: 'la lista',
  });
  // «Acabar», en la cabecera, queda debajo del «Cerrar» del selector, que en Android se quita en el
  // acto: no hace caso durante medio segundo. Lo de debajo de la cabecera lleva SinDobleToque.
  const quieta = useEspera(String(selector.abierto));
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [sinBorrador, setSinBorrador] = useState(false);
  const [apartado, setApartado] = useState(false);
  const [deshacer, setDeshacer] = useState<{
    texto: string;
    vez: number;
    yAhora?: string;
    anterior: EntrenoEnEdicion;
  } | null>(null);
  // Al corregir, si el entreno cambió o se borró mientras tanto, se puede guardar como uno nuevo.
  const [cambiado, setCambiado] = useState(false);
  // El borrador no se escribe hasta el primer cambio: abrir una corrección y salir sin tocar nada no deja borrador.
  const tocado = useRef(false);
  // Después de guardar o descartar, el borrador no se vuelve a escribir.
  const cerrado = useRef(false);
  // Si este editor sigue puesto. Al salir de él, o al abrirse en su sitio el de otro entreno, puede
  // quedar una pregunta del sistema abierta o algo guardándose: eso se acaba, pero ya no se navega,
  // porque se cerraría lo que haya ahora delante.
  const puesto = useRef(false);
  // Lo último que falta por guardar como borrador, y lo último que se ve.
  const pendiente = useRef<EntrenoEnEdicion | null>(null);
  const ultimo = useRef<EntrenoEnEdicion | null>(null);

  useEffect(() => {
    let vivo = true;
    puerta
      .leer(async (l) => {
        const valor = await leerAjuste(l, clave);
        const leidoDelBorrador = leerBorrador(valor);
        // El borrador de una corrección solo vale para su entreno.
        const borrador =
          leidoDelBorrador !== null && (corregir === undefined || leidoDelBorrador.id === corregir) ? leidoDelBorrador : null;
        const guardado = corregir !== undefined && borrador === null ? await leerEntreno(l, corregir) : null;
        const aCorregir = guardado === null ? null : paraCorregir(guardado, nuevoId);
        const inicial = borrador ?? aCorregir;
        return {
          elegibles: await leerEjercicios(l),
          porClave: await leerEjerciciosPorClave(l, inicial === null ? [] : ejerciciosDe(inicial)),
          inicial,
          borrado: corregir !== undefined && borrador === null && guardado === null,
          noSeCorrige: guardado !== null && aCorregir === null,
          ilegible: valor !== undefined && leidoDelBorrador === null ? valor : undefined,
        };
      })
      .then(async (leido) => {
        if (leido.ilegible !== undefined) {
          // Uno que no se puede leer, quizá de otra versión, se aparta en vez de pisarlo.
          const ilegible = leido.ilegible;
          await puerta.escribir(async (tx) => {
            await ponerAjusteEn(tx, `${clave}.ilegible`, ilegible, Date.now());
            await quitarAjusteLocalEn(tx, clave);
          });
        }
        if (!vivo) return;
        if (leido.borrado) {
          setErrores(['Este entreno ya no está: se ha borrado.']);
        } else if (leido.noSeCorrige) {
          setErrores([
            'Este entreno tiene datos que el editor de gimnasio todavía no sabe enseñar, y al corregirlo aquí se perderían.',
          ]);
        } else {
          setElegibles(leido.elegibles);
          setRetirados([...leido.porClave.values()]);
          setApartado(leido.ilegible !== undefined);
          const ahora = Date.now();
          const inicial = leido.inicial === null ? entrenoNuevo(nuevoId, new Date()) : alDia(leido.inicial, ahora);
          const abierto = alAbrir(inicial, pedido.current, leido.elegibles, ahora, nuevoId);
          pedido.current = {};
          // Que se ha apartado uno se dice en la lista, arriba del todo: se abre por ella y por el
          // principio, porque «inicial» todavía no lleva lo que se acaba de elegir.
          const porLaLista = abierto.enLaLista || leido.ilegible !== undefined;
          if (porLaLista) {
            setEnLaLista(true);
            setPorDonde(dondeSeEsta(inicial));
          }
          if (abierto.aviso !== null) {
            setDeshacer({ texto: abierto.aviso, vez: 1, yAhora: porLaLista ? LA_LISTA : undefined, anterior: inicial });
          }
          // Empezar a entrenar ya es un cambio, que se guarda en el borrador.
          if (abierto.entreno !== inicial) tocado.current = true;
          setEntreno(abierto.entreno);
        }
      })
      .catch((error: unknown) => setErrores([`No se pudo abrir el editor: ${String(error)}`]));
    return () => {
      vivo = false;
    };
  }, [puerta, clave, corregir]);

  /**
   * Escribe el borrador, pero solo el suyo: si el que hay guardado es de otro
   * entreno (por ejemplo, de otro editor abierto encima), no lo toca.
   */
  const guardarBorrador = useCallback(
    (e: EntrenoEnEdicion) =>
      puerta
        .escribir(async (tx) => {
          const guardado = leerBorrador(await leerAjuste(tx, clave));
          if (guardado !== null && guardado.id !== e.id) return;
          if (tieneAlgo(e)) await ponerAjusteEn(tx, clave, e, Date.now());
          else if (guardado !== null) await quitarAjusteLocalEn(tx, clave);
        })
        .then(() => setSinBorrador(false))
        .catch(() => setSinBorrador(true)),
    [puerta, clave],
  );

  /** Escribe ya el último cambio, si todavía no se ha escrito. */
  const guardarLoPendiente = useCallback(() => {
    const e = pendiente.current;
    pendiente.current = null;
    if (e !== null && !cerrado.current) void guardarBorrador(e);
  }, [guardarBorrador]);

  // El borrador se escribe un momento después del último cambio, y también al
  // salir de la pantalla, para no perder lo último que se tecleó.
  useEffect(() => {
    if (entreno === null) return;
    ultimo.current = entreno;
    if (cerrado.current || !tocado.current) return;
    pendiente.current = entreno;
    const temporizador = setTimeout(guardarLoPendiente, 400);
    return () => clearTimeout(temporizador);
  }, [entreno, guardarLoPendiente]);

  useEffect(() => () => guardarLoPendiente(), [guardarLoPendiente]);

  useEffect(() => {
    puesto.current = true;
    return () => {
      puesto.current = false;
    };
  }, []);

  useEffect(() => {
    if (errores.length > 0) AccessibilityInfo.announceForAccessibility(errores.join(' '));
  }, [errores]);

  // Al irse la app se escribe ya lo último, como la serie que se marca justo antes de bloquear el
  // móvil: Android para los temporizadores y puede cerrarla. Al volver, un editor que se quedó
  // vacío de otro rato enseña el día y la hora de ahora: si no, al elegir uno de los dos, el otro
  // se quedaría en el de cuando se abrió. Y uno que se quedó en marcha hace horas deja de estarlo, y
  // se quitan el selector y el aviso de deshacer, que lo pondrían otra vez en marcha. El aviso, también
  // si se acabó antes de irse.
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') {
        guardarLoPendiente();
        return;
      }
      const ahora = Date.now();
      const deHaceHoras = (e: EntrenoEnEdicion | null) => e !== null && e.directo !== null && alDia(e, ahora).directo === null;
      if (deHaceHoras(ultimo.current)) setSelector((s) => ({ ...s, abierto: false }));
      setDeshacer((d) => (d !== null && deHaceHoras(d.anterior) ? null : d));
      setEntreno((e) => (e === null ? e : alDia(empezarAhoraSiVacio(e, new Date()), ahora)));
    });
    return () => suscripcion.remove();
  }, [guardarLoPendiente]);

  const cambiar = useCallback((cambio: Cambio) => {
    tocado.current = true;
    setEntreno((e) => (e === null ? e : cambio(e)));
    setErrores([]);
  }, []);

  const entrenando = entreno !== null && entreno.directo !== null && !enLaLista;

  // Cuando sale la lista, el lector de pantalla lo dice: al volver de «Entrenar» la pantalla es la misma, y
  // al venir de la página, el título que recibe la pila también. Si sale con un aviso de deshacer, lo dice él,
  // detrás del suyo, menos al acabar. Al abrirse la pantalla, solo en Android, y no al corregir: ver abajo.
  const seVe = entreno === null ? null : entrenando ? 'Entrenar' : 'la lista';
  const seVeia = useRef<typeof seVe>(null);
  useEffect(() => {
    const antes = seVeia.current;
    seVeia.current = seVe;
    if (seVe !== 'la lista' || antes === 'la lista' || deshacer !== null) return;
    if (antes === 'Entrenar' || (Platform.OS === 'android' && !corrigiendo)) AccessibilityInfo.announceForAccessibility(LA_LISTA);
  }, [seVe, deshacer, corrigiendo]);

  /** «Lista», y el botón atrás de Android: la lista, por el ejercicio en el que se está. */
  const verLaLista = useCallback(() => {
    if (entreno === null) return;
    Keyboard.dismiss();
    setPorDonde(dondeSeEsta(entreno));
    setDeshacer((antes) => antes && { ...antes, yAhora: LA_LISTA });
    setEnLaLista(true);
  }, [entreno]);

  useFocusEffect(
    useCallback(() => {
      if (!entrenando) return;
      const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
        verLaLista();
        return true;
      });
      return () => suscripcion.remove();
    }, [entrenando, verLaLista]),
  );

  /**
   * Un cambio que se puede deshacer desde el aviso, como marcar una serie, quitar algo o
   * enlazar en superserie. El teclado, si está abierto, lo taparía: se cierra.
   */
  const conDeshacer = (aviso: string, cambio: Cambio) => {
    if (entreno === null) return;
    Keyboard.dismiss();
    setDeshacer((antes) => ({ texto: aviso, vez: (antes?.vez ?? 0) + 1, anterior: entreno }));
    cambiar(cambio);
  };

  /** «Acabar»: la lista, por la duración, que es lo que falta por mirar. */
  const alAcabar = () => {
    if (!quieta()) return;
    conDeshacer('Entreno acabado', acabar);
    setPorDonde('la duración');
  };

  const titulo = corrigiendo ? 'Corregir entreno' : 'Gimnasio';
  // La marca del gimnasio va delante del título. En Android, la pila recibe un
  // título vacío: con uno, su cabecera deja 72 antes del título propio, y la
  // marca quedaría más a la derecha que en la maqueta. El editor esconde la
  // barra de navegación de Android, que vuelve un momento al deslizar desde
  // abajo: es largo, se usa con una mano y la barra se comía su final.
  const deLasDos = {
    headerShown: true,
    title: Platform.OS === 'android' ? '' : titulo,
    navigationBarHidden: true,
  };
  // Stack.Screen suma unas opciones a otras y no quita las que ya no se le pasan: la lista pasa
  // todas las que cambia «Entrenar», aunque sea sin valor.
  const opciones = entrenando
    ? {
        ...deLasDos,
        headerTitle: () => <MinutosEntrenando entreno={entreno} />,
        headerTitleAlign: 'center' as const,
        headerLeft: () => <BotonDeCabecera titulo="Lista" icono="lista" alPulsar={verLaLista} />,
        headerRight: () => <BotonDeCabecera titulo="Acabar" etiqueta="Acabar el entreno" alPulsar={alAcabar} />,
        headerStyle: undefined,
        // En el iPhone, deslizar desde el borde sacaría de la pantalla en vez de volver a la lista.
        gestureEnabled: false,
      }
    : {
        ...deLasDos,
        headerTitle: () => <TituloConMarca disciplina="gimnasio" titulo={titulo} />,
        headerTitleAlign: undefined,
        headerLeft: undefined,
        headerRight: undefined,
        headerStyle: undefined,
        gestureEnabled: undefined,
      };
  // Con el título vacío, TalkBack no tiene qué decir al abrir la pantalla, que es lo que dice con
  // las demás. Al corregir se le dice el título; si no, lo que sale: la lista, arriba, o lo que toca,
  // que lo dice «Entrenar». Al explorar, lee el de TituloConMarca.
  useEffect(() => {
    if (Platform.OS === 'android' && corrigiendo) AccessibilityInfo.announceForAccessibility(titulo);
  }, [corrigiendo, titulo]);

  if (entreno === null || elegibles === null) {
    return (
      <View style={[estilos.pantalla, { backgroundColor: paleta.fondo }]}>
        <Stack.Screen options={opciones} />
        {errores.map((error, i) => (
          <Text key={i} style={[estilos.error, { color: paleta.error }]}>
            {error}
          </Text>
        ))}
      </View>
    );
  }

  const porId = new Map([...retirados, ...elegibles].map((e) => [e.id, e]));
  const nombres = nombresDeLosBloques(entreno, porId);

  /** Un cambio hecho en la lista: después se vuelve a mirar lo que toca. */
  const enLista =
    (cambio: Cambio): Cambio =>
    (e) =>
      ajustar(e, cambio(e));

  const verEntrenar = () => {
    Keyboard.dismiss();
    setElegida(null);
    setPorDonde('el principio');
    setEnLaLista(false);
  };

  /** «Entrenar» o «Seguir entrenando». Sin ningún ejercicio, primero se elige uno, y se empieza al elegirlo. */
  const alEntrenar = () => {
    if (entreno.directo === null && entreno.bloques.length === 0) {
      setSelector({ abierto: true, para: 'entrenar' });
      return;
    }
    const ahora = Date.now();
    cambiar((e) => entrenar(e, ahora));
    verEntrenar();
  };

  const alHacerAhora = (id: string) => {
    const aviso = avisoDeHacerAhora(entreno, id);
    if (aviso === null) cambiar((e) => hacerAhora(e, id));
    else conDeshacer(aviso, (e) => hacerAhora(e, id));
    verEntrenar();
  };

  /** Lo elegido en el selector para hacerlo ahora: si no se estaba entrenando, se empieza. */
  const anadirYEntrenar = (que: Ejercicio | typeof LA_CARRERA) => {
    const ahora = Date.now();
    const { aviso, cambio } = paraAhora(que, nuevoId);
    conDeshacer(aviso, (e) => cambio(entrenar(e, ahora)));
    verEntrenar();
  };

  /**
   * Guarda el entreno y quita su borrador. Al corregir, «comoNuevo» lo guarda
   * como un entreno aparte, con otro identificador: es la salida cuando el
   * guardado cambió o se borró mientras se corregía.
   */
  const guardar = async (elEntreno: EntrenoEnEdicion, comoNuevo = false) => {
    // Ya se está guardando: con un doble toque se guarda una vez.
    if (cerrado.current) return;
    const aGuardar = comoNuevo ? comoEntrenoNuevo(elEntreno, nuevoId) : elEntreno;
    const resultado = validar(aGuardar, porId, hoy);
    if (resultado.errores) {
      setErrores(resultado.errores);
      return;
    }
    cerrado.current = true;
    pendiente.current = null;
    setGuardando(true);
    setCambiado(false);
    try {
      await puerta.escribir(async (tx) => {
        let selloLeido = aGuardar.selloLeido;
        if (aGuardar.huellaLeida !== null) {
          // Borrar el entreno y deshacer el borrado le cambia el sello, pero no lo
          // apuntado: si sigue siendo lo que se leyó, la corrección va encima.
          const ahora = await leerEntreno(tx, aGuardar.id);
          if (ahora !== null && huellaDelEntreno(ahora) === aGuardar.huellaLeida) selloLeido = ahora.modificado;
        }
        await guardarEntrenoEn(tx, resultado.entreno, { ahora: Date.now(), selloLeido });
        await quitarAjusteLocalEn(tx, clave);
      });
      if (!puesto.current) return;
      if (!corrigiendo) router.dismissTo('/');
      else if (comoNuevo) router.dismissTo('/historial');
      else router.back();
    } catch (error) {
      cerrado.current = false;
      setGuardando(false);
      // Lo tecleado justo antes de Guardar, o mientras se guardaba, vuelve al borrador.
      if (ultimo.current !== null) void guardarBorrador(ultimo.current);
      let mensaje = `No se pudo guardar el entreno. Lo apuntado sigue aquí. (${String(error)})`;
      if (error instanceof EntrenoNoValido) {
        mensaje = error.problemas.join(' ');
      } else if (error instanceof EntrenoCambiado && !corrigiendo) {
        mensaje = 'Este entreno ya estaba guardado. Descarta este borrador y, si hace falta, corrige el guardado.';
      } else if (error instanceof EntrenoCambiado) {
        setCambiado(true);
        const sigue = await puerta.leer((l) => leerEntreno(l, entreno.id)).catch(() => null);
        mensaje = `Este entreno ${sigue === null ? 'se ha borrado' : 'ha cambiado'} mientras lo corregías. Puedes guardar lo tuyo como un entreno nuevo, o descartar los cambios.`;
      }
      setErrores([mensaje]);
    }
  };

  /**
   * Dice lo que falta, pregunta lo que haga falta, una cosa cada vez, o guarda.
   * «preguntadas» es si ya se ha preguntado por lo que no se marcó.
   */
  const seguirGuardando = (e: EntrenoEnEdicion, ahora: number, preguntadas: boolean) => {
    const antes = antesDeGuardar(e, porId, hoy, ahora, preguntadas);
    if (antes.que === 'decir lo que falta') {
      setErrores(antes.errores);
    } else if (antes.que === 'preguntar por lo que no se marcó') {
      Alert.alert('¿Hiciste también esto?', `${antes.cuales.join('. ')}.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'No, quitarlo', onPress: () => seguirGuardando(sinLoQueNoSeMarco(e), ahora, true) },
        { text: 'Sí, guardarlo', onPress: () => seguirGuardando(e, ahora, true) },
      ]);
    } else if (antes.que === 'preguntar el día') {
      const deHoy = { ...e, fecha: fechaDeInstante(ahora), hora: horaDeInstante(ahora) };
      Alert.alert('¿Cuándo hiciste este entreno?', undefined, [
        { text: 'Cancelar', style: 'cancel' },
        { text: fechaAlEmpezar(e.fecha, hoy), onPress: () => void guardar(e) },
        { text: 'Hoy', onPress: () => void guardar(deHoy) },
      ]);
    } else {
      void guardar(e);
    }
  };

  /** «Guardar»: si se estaba entrenando, se acaba. */
  const alGuardar = () => {
    const ahora = Date.now();
    const acabado = entreno.directo === null ? entreno : acabar(entreno);
    if (acabado !== entreno) cambiar(() => acabado);
    seguirGuardando(acabado, ahora, false);
  };

  const descartar = () => {
    Alert.alert(
      corrigiendo ? '¿Descartar los cambios?' : '¿Descartar este entreno?',
      corrigiendo ? 'El entreno guardado se queda como estaba.' : 'Se borra todo lo apuntado, y no se puede recuperar.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: () => {
            cerrado.current = true;
            pendiente.current = null;
            puerta
              .escribir((tx) => quitarAjusteLocalEn(tx, clave))
              .then(() => {
                if (!puesto.current) return;
                if (!corrigiendo) router.dismissTo('/disciplina/gimnasio');
                else if (router.canGoBack()) router.back();
                else router.replace('/');
              })
              .catch((error: unknown) => {
                cerrado.current = false;
                setErrores([`No se pudo descartar ${corrigiendo ? 'los cambios' : 'el entreno'}. (${String(error)})`]);
              });
          },
        },
      ],
    );
  };

  const aviso =
    deshacer === null
      ? null
      : {
          texto: deshacer.texto,
          vez: deshacer.vez,
          yAhora: deshacer.yAhora,
          alDeshacer: () => {
            const anterior = deshacer.anterior;
            setDeshacer(null);
            cambiar(() => anterior);
          },
          alAcabar: () => setDeshacer(null),
        };

  return (
    <View style={[estilos.pantalla, { backgroundColor: paleta.fondo }]}>
      <Stack.Screen options={opciones} />
      {entrenando ? (
        <Entrenar
          entreno={entreno}
          nombres={nombres}
          porId={porId}
          aviso={aviso}
          selectorAbierto={selector.abierto}
          sinBorrador={sinBorrador}
          cambiar={cambiar}
          conDeshacer={conDeshacer}
          alPedirOtro={() => setSelector({ abierto: true, para: 'entrenar' })}
          alAcabar={alAcabar}
          nuevoId={nuevoId}
        />
      ) : (
        <ListaDelEntreno
          entreno={entreno}
          nombres={nombres}
          porId={porId}
          hoy={hoy}
          corrigiendo={corrigiendo}
          porDonde={porDonde}
          elegida={elegida}
          alElegir={setElegida}
          aviso={aviso}
          selectorAbierto={selector.abierto}
          errores={errores}
          apartado={apartado}
          sinBorrador={sinBorrador}
          guardando={guardando}
          cambiar={(cambio) => cambiar(enLista(cambio))}
          conDeshacer={(texto, cambio) => conDeshacer(texto, enLista(cambio))}
          alEntrenar={alEntrenar}
          alHacerAhora={alHacerAhora}
          alAnadirEjercicio={() => setSelector({ abierto: true, para: 'la lista' })}
          alAnadirCarrera={() => {
            const id = nuevoId();
            const cambio = enLista((e) => apuntarCarrera(empezarAhoraSiVacio(e, new Date()), id));
            // Una que nace marcada se dice, por si era para correrla después.
            if (seDaPorCorrida(entreno)) conDeshacer('Carrera en cinta añadida como ya hecha', cambio);
            else cambiar(cambio);
          }}
          alGuardar={alGuardar}
          alGuardarComoNuevo={cambiado ? () => void guardar(entreno, true) : null}
          alDescartar={descartar}
          nuevoId={nuevoId}
        />
      )}

      <SelectorDeEjercicio
        visible={selector.abierto}
        ejercicios={elegibles.filter((e) => GRUPOS_DEL_GIMNASIO.some((g) => g === e.grupo))}
        color={color}
        alElegir={(ejercicio) => {
          if (selector.para === 'entrenar') {
            anadirYEntrenar(ejercicio);
          } else {
            const idDelBloque = nuevoId();
            const idDeLaSerie = nuevoId();
            cambiar(
              enLista((e) => anadirEjercicio(empezarAhoraSiVacio(e, new Date()), ejercicio.id, idDelBloque, idDeLaSerie)),
            );
            setElegida(idDeLaSerie);
          }
          setSelector({ ...selector, abierto: false });
        }}
        alElegirCarrera={
          selector.para === 'entrenar'
            ? () => {
                anadirYEntrenar(LA_CARRERA);
                setSelector({ ...selector, abierto: false });
              }
            : null
        }
        alCerrar={() => setSelector({ ...selector, abierto: false })}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  error: {
    fontSize: texto.m,
  },
});
