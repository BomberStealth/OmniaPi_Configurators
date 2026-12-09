-- Dizionario sinonimi di ricerca (A) spostato dal codice al DB, gestibile da pagina.
-- parola digitata -> parole da cercare in piu' (separate da spazio/virgola).
CREATE TABLE IF NOT EXISTS maioli_sinonimi (
  parola      VARCHAR(80)  NOT NULL PRIMARY KEY,
  espansioni  VARCHAR(255) NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS maioli_flags (
  k VARCHAR(64) NOT NULL PRIMARY KEY, v VARCHAR(255) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed UNA-TANTUM del dizionario storico (gia' nel codice). Guardato da flag:
-- se poi cancelli una parola dalla pagina NON torna al reboot.
INSERT INTO maioli_sinonimi (parola, espansioni)
SELECT s.parola, s.espansioni FROM (
            SELECT 'scatola'    AS parola, 'cassetta'            AS espansioni
  UNION ALL SELECT 'scatole',    'cassetta'
  UNION ALL SELECT 'scatoletta', 'cassetta'
  UNION ALL SELECT 'mammut',     'morsetto'
  UNION ALL SELECT 'mammuth',    'morsetto'
  UNION ALL SELECT 'cordina',    'fs17'
  UNION ALL SELECT 'cordine',    'fs17'
  UNION ALL SELECT 'ciabatta',   'multipresa'
  UNION ALL SELECT 'ciabatte',   'multipresa'
  UNION ALL SELECT 'faretto',    'proiettore'
  UNION ALL SELECT 'faretti',    'proiettore'
  UNION ALL SELECT 'canalina',   'minicanale canale'
  UNION ALL SELECT 'canaline',   'minicanale canale'
  UNION ALL SELECT 'trasfo',     'trasformatore'
) AS s
WHERE NOT EXISTS (SELECT 1 FROM maioli_flags WHERE k='sinonimi_seed_v1')
ON DUPLICATE KEY UPDATE parola = maioli_sinonimi.parola;

INSERT IGNORE INTO maioli_flags (k, v) VALUES ('sinonimi_seed_v1', 'done');
