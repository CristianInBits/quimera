import type { Ejercicio } from '@/datos/ejercicios';

import { entrenar, otraCarrera, otroEjercicio, sePuedeEntrenar } from './directo';
import type { EntrenoEnEdicion } from './editor';

// Cómo se abre el editor según lo que se toca en la página de Gimnasio. Como las
// reglas, son funciones sin efectos.

/** La carrera en cinta, cuando se elige para hacerla ahora. Ningún ejercicio del catálogo tiene esta clave. */
export const LA_CARRERA = 'carrera';

/**
 * Lo que se le pide al editor al abrirlo, en los parámetros de su ruta. Sin nada,
 * abre «Entrenar» si hay un entreno en marcha, y si no, la lista.
 */
export type Pedido = {
  /** La lista, aunque haya uno en marcha, o «Entrenar», que lo empieza si no lo está. */
  abrir?: 'lista' | 'entrenar';
  /** Lo primero que se hace, si se acaba de elegir: la clave de un ejercicio, o LA_CARRERA. */
  con?: string;
};

/** Lo elegido en el selector para hacerlo ahora: lo que dice el aviso de deshacer, y el cambio. */
export function paraAhora(
  que: Ejercicio | typeof LA_CARRERA,
  nuevoId: () => string,
): { aviso: string; cambio: (e: EntrenoEnEdicion) => EntrenoEnEdicion } {
  const [idDelBloque, idDeLaSerie] = [nuevoId(), nuevoId()];
  if (que === LA_CARRERA) return { aviso: 'Carrera en cinta añadida', cambio: (e) => otraCarrera(e, idDelBloque) };
  return { aviso: `Has añadido ${que.nombre}`, cambio: (e) => otroEjercicio(e, que.id, idDelBloque, idDeLaSerie) };
}

/**
 * Cómo queda el entreno al abrirlo, si sale la lista aunque esté en marcha y, si
 * se acaba de elegir lo primero, lo que dice el aviso de deshacer. Si no se puede
 * entrenar, o si no hay nada que hacer, sale como está.
 */
export function alAbrir(
  e: EntrenoEnEdicion,
  { abrir, con }: Pedido,
  elegibles: readonly Ejercicio[],
  ahora: number,
  nuevoId: () => string,
): { entreno: EntrenoEnEdicion; enLaLista: boolean; aviso: string | null } {
  if (abrir === 'entrenar' && sePuedeEntrenar(e, ahora)) {
    const elegido = con === LA_CARRERA ? LA_CARRERA : elegibles.find((ejercicio) => ejercicio.id === con);
    if (elegido !== undefined) {
      const { aviso, cambio } = paraAhora(elegido, nuevoId);
      return { entreno: cambio(entrenar(e, ahora)), enLaLista: false, aviso };
    }
    if (e.bloques.length > 0) return { entreno: entrenar(e, ahora), enLaLista: false, aviso: null };
  }
  return { entreno: e, enLaLista: abrir === 'lista' && e.directo !== null, aviso: null };
}
