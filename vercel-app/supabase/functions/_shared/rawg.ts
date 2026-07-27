// Helper compartido: confirma metadatos básicos de un juego contra RAWG
// (https://rawg.io/apidocs) para validar que existe realmente antes de
// aceptar una aportación comunitaria.

const RAWG_BASE_URL = "https://api.rawg.io/api";

export interface RawgMatch {
  rawgId: number;
  name: string;
  released: string | null;
  backgroundImage: string | null;
  developers: string[];
}

export async function findRawgMatch(
  title: string,
  apiKey: string,
): Promise<RawgMatch[]> {
  const params = new URLSearchParams({
    key: apiKey,
    search: title,
    page_size: "5",
  });

  const res = await fetch(`${RAWG_BASE_URL}/games?${params.toString()}`);

  if (!res.ok) {
    throw new Error(`RAWG search failed: ${res.status}`);
  }

  const data = await res.json();

  return (data.results ?? []).map((g: any) => ({
    rawgId: g.id,
    name: g.name,
    released: g.released ?? null,
    backgroundImage: g.background_image ?? null,
    developers: (g.developers ?? []).map((d: any) => d.name),
  }));
}

// Compara título y año contra los resultados de RAWG y devuelve el mejor
// candidato si la similitud es razonable (año exacto o ±1, título similar
// tras normalizar mayúsculas/acentos/espacios).
export function pickBestRawgMatch(
  matches: RawgMatch[],
  expectedTitle: string,
  expectedYear: number | null,
): RawgMatch | null {
  const normalize = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  const target = normalize(expectedTitle);

  const scored = matches
    .map((m) => {
      const nameMatch = normalize(m.name) === target;
      const yearOfMatch = m.released ? new Date(m.released).getUTCFullYear() : null;
      const yearMatch =
        expectedYear && yearOfMatch ? Math.abs(yearOfMatch - expectedYear) <= 1 : false;
      let score = 0;
      if (nameMatch) score += 2;
      if (yearMatch) score += 1;
      return { match: m, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.score >= 2 ? scored[0].match : null;
}
