import { useState } from 'react';

import { CampoConPasos } from '@/componentes/CampoConPasos';

import { ayudaDelDescanso, textoDelDescanso } from './Descansos';
import { cambiarDescansoDeVerdad, pasoDeDescansoDeVerdad, type EntrenoEnEdicion } from './editor';

type Cambio = (e: EntrenoEnEdicion) => EntrenoEnEdicion;

/**
 * Lo que se descansó de verdad después de una serie, o de una vuelta en una
 * superserie, en segundos. Vacío, dice debajo lo que vale: lo previsto en los
 * descansos del ejercicio o, si no hay nada escrito, «Sin medir.».
 *
 * Sale si la serie está hecha o si se corrige un entreno guardado. También si
 * la vuelta lleva algo sin estarlo, como al enlazar un ejercicio hecho con uno
 * que no lo está: lo que se va a guardar se ve siempre. En ese caso no se va al
 * borrarlo para escribir otro, y sale hasta que se cierra la serie.
 */
export function DescansoDeVerdad({
  bloqueId,
  serieId,
  despuesDe,
  valor,
  previsto,
  siempre,
  cambiar,
}: {
  bloqueId: string;
  serieId: string;
  /** Detrás de qué va, para el lector de pantalla: «la serie 2» o «la vuelta 2». */
  despuesDe: string;
  valor: string;
  /** Los segundos previstos detrás de esta vuelta (descansoPrevisto), o '' si no hay. */
  previsto: string;
  siempre: boolean;
  cambiar: (cambio: Cambio) => void;
}) {
  // Si la vuelta ha llevado algo con la serie abierta, también si le llegó después, como al deshacer.
  const [haLlevadoAlgo, setHaLlevadoAlgo] = useState(valor !== '');
  if (valor !== '' && !haLlevadoAlgo) {
    setHaLlevadoAlgo(true);
  }
  if (!siempre && !haLlevadoAlgo) {
    return null;
  }
  const loPrevisto = textoDelDescanso(previsto);
  const loQueVale = loPrevisto === null ? 'Sin medir.' : `Vale lo previsto: ${loPrevisto}.`;
  return (
    <CampoConPasos
      etiqueta="Descansaste después (segundos)"
      etiquetaAccesible={`Descanso después de ${despuesDe}, en segundos`}
      valor={valor}
      ayuda={valor.trim() === '' ? loQueVale : ayudaDelDescanso(valor)}
      alCambiar={(texto) => cambiar((e) => cambiarDescansoDeVerdad(e, bloqueId, serieId, texto))}
      alDarUnPaso={(sentido) => cambiar((e) => pasoDeDescansoDeVerdad(e, bloqueId, serieId, sentido))}
    />
  );
}
