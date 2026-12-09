// Dizionario sinonimi per la ricerca (A): parola digitata (minuscolo) → parole da
// cercare in più. Es. "scatola" trova anche "cassetta". Deve restare allineato a
// SINONIMI nel BE (service.ts). Ampliabile liberamente.
export const SINONIMI: Record<string, string[]> = {
  scatola: ['cassetta'], scatole: ['cassetta'], scatoletta: ['cassetta'],
  mammut: ['morsetto'], mammuth: ['morsetto'],
  cordina: ['fs17'], cordine: ['fs17'],
  ciabatta: ['multipresa'], ciabatte: ['multipresa'],
  faretto: ['proiettore'], faretti: ['proiettore'],
  canalina: ['minicanale', 'canale'], canaline: ['minicanale', 'canale'],
  trasfo: ['trasformatore'],
};

// espande una parola nei suoi sinonimi (inclusa se stessa)
export const espandi = (tok: string): string[] => [tok, ...(SINONIMI[tok.toLowerCase()] ?? [])];
