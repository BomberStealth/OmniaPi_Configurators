-- Parole chiave per categoria (ricerca): a una categoria si possono associare
-- parole aggiuntive (es. "scatola" per le Cassette derivazione) che entrano nella
-- ricerca sia in bolla (autocomplete) sia nel Listino. Chiave marca+categoria.
CREATE TABLE IF NOT EXISTS maioli_cat_keywords (
  marca     VARCHAR(80)  NOT NULL,
  categoria VARCHAR(120) NOT NULL,
  keywords  VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (marca, categoria)
);
