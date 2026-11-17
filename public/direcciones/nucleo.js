// Núcleo común de los prototipos de dirección: datos, formato, favoritos, sonido y pasar página.
// Cada dirección solo aporta su HTML y su CSS. Datos reales en window.SH_DATOS (datos.js).
(() => {
  const D = window.SH_DATOS;
  const eq = (id) => D.equipos[id] ?? { corto: '?', nombre: '?', abrev: '', escudo: null, color: '#888' };

  // ---------- favoritos (localStorage, sin login)
  const CLAVE_FAV = 'sh-v2-favoritos';
  const leerFav = () => { try { return new Set(JSON.parse(localStorage.getItem(CLAVE_FAV) || '[]')); } catch { return new Set(); } };
  let fav = leerFav();
  const esFav = (id) => fav.has(id);
  function alternarFav(id) {
    fav.has(id) ? fav.delete(id) : fav.add(id);
    try { localStorage.setItem(CLAVE_FAV, JSON.stringify([...fav])); } catch {}
    document.dispatchEvent(new CustomEvent('sh:favoritos'));
  }
  const tieneFav = (p) => esFav(p.local.equipo) || esFav(p.visitante.equipo);

  // ---------- formato (Europe/Madrid)
  const fmtDia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short' });
  const fmtHora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  const dia = (iso) => fmtDia.format(new Date(iso)).replace('.', '');
  const hora = (iso) => fmtHora.format(new Date(iso));
  function haceCuanto(iso) {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 48) return `hace ${h} h`;
    return `hace ${Math.round(h / 24)} días`;
  }
  const ganador = (p) => (p.local.marcador > p.visitante.marcador ? 'local' : p.local.marcador < p.visitante.marcador ? 'visitante' : 'empate');

  // ---------- selección de portada: favoritos primero, luego relevancia, mezclando deportes
  function portada(n = 7) {
    const todos = Object.values(D.ligas).flatMap((l) => l.ultimos);
    const unicos = [...new Map(todos.map((p) => [p.id, p])).values()];
    const favs = unicos.filter(tieneFav).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const resto = unicos.filter((p) => !tieneFav(p)).sort((a, b) => b.relevancia - a.relevancia);
    // Que haya de los tres deportes en los primeros puestos.
    const porDeporte = { futbol: [], nba: [], nfl: [] };
    for (const p of resto) porDeporte[D.ligas[p.liga].deporte].push(p);
    const mezcla = [];
    while (mezcla.length < resto.length) {
      for (const d of ['futbol', 'nfl', 'nba']) if (porDeporte[d].length) mezcla.push(porDeporte[d].shift());
    }
    return [...favs, ...mezcla].slice(0, n);
  }
  const ligasDe = (deporte) => Object.entries(D.ligas).filter(([, l]) => l.deporte === deporte);

  // ---------- sonido (Web Audio, sintetizado: sin archivos ni derechos). Activado por defecto.
  const CLAVE_SON = 'sh-v2-sonido';
  let sonido = (() => { try { return localStorage.getItem(CLAVE_SON) !== 'off'; } catch { return true; } })();
  let ctx = null;
  const audio = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  // Los navegadores solo dejan sonar tras la primera interacción: se desbloquea al primer toque.
  addEventListener('pointerdown', () => { if (sonido) audio().resume?.(); }, { once: true, capture: true });

  function ruido(dur, filtro, f1, f2, vol = 0.35) {
    const a = audio(), t = a.currentTime;
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource(); src.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = filtro; bp.frequency.setValueAtTime(f1, t); bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp).connect(g).connect(a.destination); src.start(t);
  }
  function tono(tipo, f1, f2, dur, vol = 0.2, retraso = 0) {
    const a = audio(), t = a.currentTime + retraso;
    const o = a.createOscillator(); o.type = tipo; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const SONIDOS = {
    pagina: () => ruido(0.45, 'bandpass', 2600, 700, 0.5),
    futbol: () => { tono('sine', 2900, 2700, 0.35, 0.12, 0.25); tono('sine', 2900, 2750, 0.6, 0.12, 0.65); }, // silbato
    nba: () => { [0, 0.28, 0.5, 0.66].forEach((r, i) => tono('sine', 140, 60, 0.12, 0.5 - i * 0.1, 0.2 + r)); }, // bote
    nfl: () => { tono('sawtooth', 110, 104, 0.9, 0.12, 0.2); tono('sawtooth', 165, 158, 0.9, 0.08, 0.2); }, // bocina
    toque: () => tono('triangle', 880, 660, 0.08, 0.08),
  };
  function suena(nombre) {
    if (!sonido) return;
    try { audio().resume?.(); SONIDOS[nombre]?.(); } catch {}
  }
  function alternarSonido() {
    sonido = !sonido;
    try { localStorage.setItem(CLAVE_SON, sonido ? 'on' : 'off'); } catch {}
    document.dispatchEvent(new CustomEvent('sh:sonido'));
    if (sonido) suena('toque');
  }

  // ---------- pasar página: la página de encima gira sobre su lomo y descubre la de debajo
  const reducido = matchMedia('(prefers-reduced-motion: reduce)');
  function pasarPagina(de, a, { atras = false, deporte } = {}) {
    suena('pagina');
    if (deporte) suena(deporte);
    if (reducido.matches) {
      de.hidden = true; a.hidden = false; a.scrollTop = 0; scrollTo(0, 0);
      a.querySelector('h1, h2')?.focus?.();
      return;
    }
    const libro = de.parentElement;
    libro.classList.add('girando');
    a.hidden = false;
    scrollTo(0, 0);
    const hoja = atras ? a : de;
    const fin = atras ? 'rotateY(0deg)' : 'rotateY(-178deg)';
    const ini = atras ? 'rotateY(-178deg)' : 'rotateY(0deg)';
    hoja.classList.add('hoja');
    if (atras) { a.style.zIndex = 3; de.style.zIndex = 1; } else { de.style.zIndex = 3; a.style.zIndex = 1; }
    const anim = hoja.animate(
      [
        { transform: ini, filter: 'brightness(1)' },
        { transform: 'rotateY(-90deg)', filter: 'brightness(.72)', offset: 0.5 },
        { transform: fin, filter: 'brightness(1)' },
      ],
      { duration: 900, easing: 'cubic-bezier(.45,.05,.2,1)' },
    );
    anim.onfinish = () => {
      hoja.classList.remove('hoja');
      de.hidden = true; de.style.zIndex = a.style.zIndex = '';
      libro.classList.remove('girando');
      a.querySelector('h1, h2')?.focus?.();
    };
  }

  window.SH = { D, eq, esFav, alternarFav, tieneFav, dia, hora, haceCuanto, ganador, portada, ligasDe, suena, alternarSonido, sonidoActivo: () => sonido, pasarPagina };
})();
