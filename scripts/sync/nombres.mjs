// Nombres en español cuando es lo habitual. La clave es el displayName de ESPN.
// Lo que no esté aquí se queda con el nombre de ESPN.
export const NOMBRES = {
  Barcelona: 'FC Barcelona',
  'Atlético Madrid': 'Atlético de Madrid',
  'Athletic Bilbao': 'Athletic Club',
  'Celta Vigo': 'Celta',
  'Deportivo Alavés': 'Alavés',
  Alaves: 'Alavés',
  'Real Racing Club': 'Racing',
  'Racing Santander': 'Racing',
  'Deportivo La Coruña': 'Deportivo',
  'Real Oviedo': 'Oviedo',
  'Bayern Munich': 'Bayern Múnich',
  'Paris Saint-Germain': 'PSG',
  'Inter Milan': 'Inter',
  Internazionale: 'Inter',
  'AC Milan': 'Milan',
  'Borussia Dortmund': 'Dortmund',
  Fenerbahce: 'Fenerbahçe',
  Galatasaray: 'Galatasaray',
  'AEK Athens': 'AEK Atenas',
  'Bayer Leverkusen': 'Leverkusen',
  'Sporting CP': 'Sporting de Portugal',
  'FC Copenhagen': 'Copenhague',
  'Red Star Belgrade': 'Estrella Roja',
  'Olympiacos': 'Olympiacos',
  'Juventus': 'Juventus',
};

/** Nombre corto: el corto de ESPN salvo estos (para que no queden siglas raras). */
export const CORTOS = {
  'Atlético Madrid': 'Atlético',
  Barcelona: 'Barça',
  'Athletic Bilbao': 'Athletic',
  'Real Madrid': 'Real Madrid',
  'Manchester United': 'Man United',
  'Manchester City': 'Man City',
  'Paris Saint-Germain': 'PSG',
  'Bayern Munich': 'Bayern',
};

export function nombreEs(team) {
  const n = team?.displayName ?? '';
  return NOMBRES[n] ?? n;
}

export function cortoEs(team) {
  const n = team?.displayName ?? '';
  return CORTOS[n] ?? NOMBRES[n] ?? team?.shortDisplayName ?? n;
}
