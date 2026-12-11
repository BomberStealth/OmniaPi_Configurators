-- Rapportino ore: ogni operaio, per giorno, segna le ore fatte per ciascun cliente.
-- Non e' una bolla: serve ai cantieri grossi dove a fine serata si segnano solo le
-- ore, e a fine mese si fa il conteggio. Visibile a tutti gli account.
CREATE TABLE IF NOT EXISTS maioli_ore (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  operaio_id   INT          NOT NULL,
  data         DATE         NOT NULL,
  cliente_id   INT          NULL,
  cliente_nome VARCHAR(255) NOT NULL DEFAULT '',
  ore          DECIMAL(6,2) NOT NULL DEFAULT 0,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ore_operaio_data (operaio_id, data),
  INDEX idx_ore_data (data)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
