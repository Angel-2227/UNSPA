import { useEffect, useState } from 'react';
import { watchCounts } from './library';

// Contadores de trabajos por materia ({ "main:<idMateria>": n }) para las etiquetas «N trabajos» de Malla y Notas.
// Solo escucha un documento pequeño (library/_config), no la biblioteca completa.
export function useLibraryCounts(uid) {
  const [counts, setCounts] = useState({});
  useEffect(() => { if (!uid) return undefined; return watchCounts(uid, setCounts); }, [uid]);
  return counts;
}
