// El titular de una historia, sacado SOLO de los datos del partido (nada inventado):
// el doblete, la remontada, la estrella (si se salió) o, si no hay nada especial, quién gana. Sin jugar, quién recibe a quién.
// El resultado no va en el titular: se ve en grande entre los dos escudos del escenario.
import { Equipo, INFO_LIGA, Partido, TipoDestacado } from '../datos/tipos';

const UNIDAD: Record<TipoDestacado, string> = {
  puntos: 'puntos',
  asistencias: 'asistencias',
  rebotes: 'rebotes',
  pase: 'yardas de pase',
  carrera: 'yardas de carrera',
  recepcion: 'yardas de recepción',
  sacks: 'sacks',
  intercepciones: 'intercepciones',
};

export function titular(p: Partido, eq: (id: string) => Equipo | undefined): string {
  const c = (id: string) => eq(id)?.corto ?? '?';
  const local = c(p.local.equipo);
  const visit = c(p.visitante.equipo);
  const l = p.local.marcador ?? 0;
  const v = p.visitante.marcador ?? 0;
  const motivos = p.importancia?.motivos ?? [];
  const deporte = INFO_LIGA[p.liga].deporte;

  // Aún sin jugar: quién recibe a quién, nada más (el porqué va aparte, en los motivos).
  if (p.estado === 'programado' || p.local.marcador === null || p.visitante.marcador === null) {
    // El local primero, como en el resto del escenario («Texans contra Colts»): en fútbol «recibe al», en la NBA y la NFL «reciben a los».
    return deporte === 'futbol' ? `${local} recibe al ${visit}` : deporte === 'lol' ? `${local} contra ${visit}` : `Los ${local} reciben a los ${visit}`;
  }
  // En juego: cómo va, nada de lo que solo se sabe al final.
  if (p.estado === 'en_juego') {
    if (l === v) return deporte === 'futbol' && l === 0 ? `${local} y ${visit}, sin goles` : `Empate entre ${local} y ${visit}`;
    const gana = l > v ? local : visit;
    return deporte === 'futbol' ? `Gana el ${gana}` : deporte === 'lol' ? `${gana} va por delante` : `Ganan los ${gana}`;
  }
  // LoL: una serie al mejor de 1, 3 o 5; en una final, quién la gana.
  if (deporte === 'lol') {
    const [gana, pierde] = l > v ? [local, visit] : [visit, local];
    return motivos.some((m) => /· Finals?$/.test(m)) ? `${gana} gana la final` : `${gana} gana a ${pierde}`;
  }
  // El jugador que se salió (los límites, en api/_lib/partido.mjs); si nadie, quién gana a quién.
  const d = deporte === 'nba' || deporte === 'nfl' ? p.destacado : null;
  if (d) return `${d.valor} ${UNIDAD[d.tipo]} de ${d.nombre}`;
  const hat = motivos.find((m) => m.startsWith('hat-trick de '));
  if (hat) return `Hat-trick de ${hat.replace('hat-trick de ', '')}`;
  const doblete = motivos.find((m) => m.startsWith('doblete de '));
  if (doblete) return `Doblete de ${doblete.replace('doblete de ', '')}`;
  if (motivos.includes('remontada') && l !== v) return l > v ? `El ${local} remonta al ${visit}` : `El ${visit} remonta en casa del ${local}`;
  const decisivo = motivos.find((m) => m.startsWith('gol decisivo en el '));
  if (decisivo && l !== v) return `${l > v ? local : visit} gana en el ${decisivo.replace('gol decisivo en el ', '')}`;
  if (motivos.some((m) => m.startsWith('campanada'))) return `Campanada del ${l > v ? local : visit}`;
  if (l === v) return l === 0 ? `${local} y ${visit}, sin goles` : `${local} y ${visit} empatan`;
  if (deporte === 'futbol') return l > v ? `El ${local} gana al ${visit}` : `El ${visit} gana en casa del ${local}`;
  // Sin «en casa de»: se leía como que el ganador jugaba en casa. Quién es local ya se ve en el escenario (el de la izquierda).
  return l > v ? `Los ${local} ganan a los ${visit}` : `Los ${visit} ganan a los ${local}`;
}
