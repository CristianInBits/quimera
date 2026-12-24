import type { EntrenoEnEdicion } from '@/gimnasio/editor';

/**
 * Marca una serie como hecha a esa hora, sea la que sea. La app solo marca lo que
 * toca, en «Entrenar»: esto es para preparar los entrenos de las pruebas.
 */
export function marcarHecha(e: EntrenoEnEdicion, bloqueId: string, serieId: string, cuando: number): EntrenoEnEdicion {
  return {
    ...e,
    bloques: e.bloques.map((bloque) => {
      if (bloque.tipo === 'carrera' || bloque.id !== bloqueId) return bloque;
      const vueltas = bloque.vueltas.map((vuelta) => ({
        ...vuelta,
        series: vuelta.series.map((serie) => (serie.id === serieId ? { ...serie, hecha: cuando, saltada: false } : serie)),
      }));
      return { ...bloque, vueltas };
    }),
  };
}
