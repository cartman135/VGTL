// Helper compartido: resuelve el QID de Wikidata más probable para un
// título + año dados, usando el endpoint público de búsqueda de entidades
// y, si hace falta, una consulta SPARQL para desambiguar por año de
// publicación (propiedad P577 "fecha de publicación").

const WIKIDATA_SEARCH_URL = "https://www.wikidata.org/w/api.php";
const WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql";

export interface WikidataCandidate {
  qid: string;
  label: string;
  description?: string;
}

export async function searchWikidataEntities(
  title: string,
): Promise<WikidataCandidate[]> {
  const params = new URLSearchParams({
    action: "wbsearchentities",
    search: title,
    language: "en",
    format: "json",
    type: "item",
    limit: "5",
  });

  const res = await fetch(`${WIKIDATA_SEARCH_URL}?${params.toString()}`, {
    headers: { "User-Agent": "GameTreeApp/1.0 (contact: dev@example.com)" },
  });

  if (!res.ok) {
    throw new Error(`Wikidata search failed: ${res.status}`);
  }

  const data = await res.json();
  return (data.search ?? []).map((item: any) => ({
    qid: item.id,
    label: item.label,
    description: item.description,
  }));
}

// Desambigua entre varios candidatos comprobando la fecha de publicación
// (P577) contra el año esperado. Devuelve el primer QID cuyo año coincida,
// o null si ninguno coincide con suficiente confianza.
export async function disambiguateByYear(
  candidates: WikidataCandidate[],
  expectedYear: number | null,
): Promise<string | null> {
  if (!expectedYear || candidates.length === 0) {
    return candidates[0]?.qid ?? null;
  }

  const qidList = candidates.map((c) => `wd:${c.qid}`).join(" ");
  const query = `
    SELECT ?item ?date WHERE {
      VALUES ?item { ${qidList} }
      ?item wdt:P577 ?date .
    }
  `;

  const res = await fetch(
    `${WIKIDATA_SPARQL_URL}?query=${encodeURIComponent(query)}&format=json`,
    { headers: { "User-Agent": "GameTreeApp/1.0 (contact: dev@example.com)" } },
  );

  if (!res.ok) {
    // Si SPARQL falla, degradamos a devolver el primer candidato de texto.
    return candidates[0]?.qid ?? null;
  }

  const data = await res.json();
  for (const binding of data.results?.bindings ?? []) {
    const qid = binding.item.value.split("/").pop();
    const year = new Date(binding.date.value).getUTCFullYear();
    if (Math.abs(year - expectedYear) <= 1) {
      return qid;
    }
  }

  return null;
}

export async function resolveCanonicalQid(
  title: string,
  expectedYear: number | null,
): Promise<{ qid: string | null; candidates: WikidataCandidate[] }> {
  const candidates = await searchWikidataEntities(title);
  const qid = await disambiguateByYear(candidates, expectedYear);
  return { qid, candidates };
}
