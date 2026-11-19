// El titular de una historia, sacado SOLO de los datos del partido (nada inventado):
// el doblete, la remontada, la estrella o, si no hay nada especial, el marcador. Sin jugar, quién recibe a quién.
import { Equipo, INFO_LIGA, Partido } from '../datos/tipos';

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
    if (l === v) return `Empate a ${l} entre ${local} y ${visit}`;
    const [gana, a, b] = l > v ? [local, l, v] : [visit, v, l];
    return deporte === 'futbol' ? `Gana el ${gana} ${a}–${b}` : deporte === 'lol' ? `${gana} va ${a}–${b}` : `Ganan los ${gana} ${a}–${b}`;
  }
  // LoL: una serie al mejor de 1, 3 o 5; en una final, quién la gana.
  if (deporte === 'lol') {
    const [gana, pierde, a, b] = l > v ? [local, visit, l, v] : [visit, local, v, l];
    return motivos.some((m) => /· Finals?$/.test(m)) ? `${gana} gana la final ${a}–${b}` : `${gana} gana ${a}–${b} a ${pierde}`;
  }
  if (deporte !== 'futbol' && p.estrella) {
    const unidad = deporte === 'nba' ? 'puntos' : 'yardas de pase';
    return `${p.estrella.valor} ${unidad} de ${p.estrella.nombre}`;
  }
  const hat = motivos.find((m) => m.startsWith('hat-trick de '));
  if (hat) return `Hat-trick de ${hat.replace('hat-trick de ', '')}`;
  const doblete = motivos.find((m) => m.startsWith('doblete de '));
  if (doblete) return `Doblete de ${doblete.replace('doblete de ', '')}`;
  if (motivos.includes('remontada') && l !== v) return l > v ? `El ${local} remonta al ${visit}` : `El ${visit} remonta en casa del ${local}`;
  const decisivo = motivos.find((m) => m.startsWith('gol decisivo en el '));
  if (decisivo && l !== v) return `${l > v ? local : visit} gana en el ${decisivo.replace('gol decisivo en el ', '')}`;
  if (motivos.some((m) => m.startsWith('campanada'))) return `Campanada del ${l > v ? local : visit}`;
  if (l === v) return `${local} y ${visit} empatan a ${l}`;
  return `${l > v ? local : visit} gana ${Math.max(l, v)}-${Math.min(l, v)}`;
}
