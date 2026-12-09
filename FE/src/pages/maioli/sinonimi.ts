// Dizionario sinonimi per la ricerca (A). Ora caricato dal BE (tabella
// maioli_sinonimi) e gestibile dalla pagina Listino. Qui teniamo solo la mappa
// runtime + l'helper di espansione; la pagina chiama setSinonimi() dopo il fetch.
let SIN: Record<string, string[]> = {};

// popola la mappa dalle righe del BE (parola -> espansioni separate da spazio/virgola)
export function setSinonimi(rows: { parola: string; espansioni: string }[]): void {
  const map: Record<string, string[]> = {};
  for (const r of rows) {
    const k = String(r.parola ?? '').trim().toLowerCase();
    if (!k) continue;
    map[k] = String(r.espansioni ?? '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
  }
  SIN = map;
}

// espande una parola nei suoi sinonimi (inclusa se stessa)
export const espandi = (tok: string): string[] => [tok, ...(SIN[tok.toLowerCase()] ?? [])];
