-- Prezzi fascette Generico (UPDATE guardato: solo se ancora 0).
UPDATE maioli_listino SET prezzo=0.10 WHERE marca='Generico' AND codice='GEN-FASC-CORTE'  AND prezzo=0;
UPDATE maioli_listino SET prezzo=0.14 WHERE marca='Generico' AND codice='GEN-FASC-MEDIE'  AND prezzo=0;
UPDATE maioli_listino SET prezzo=0.20 WHERE marca='Generico' AND codice='GEN-FASC-LUNGHE' AND prezzo=0;

-- Cancella i Palazzoli SENZA prezzo già inseriti dal deploy precedente (migr. 036).
-- Dal seed 036 quelle righe sono state rimosse, quindi non rientrano; questo
-- DELETE serve solo a ripulire il DB una volta. Flag → non ricancella mai i
-- Palazzoli a prezzo 0 che venissero aggiunti a mano in futuro.
CREATE TABLE IF NOT EXISTS maioli_flags (
  k VARCHAR(64) NOT NULL PRIMARY KEY, v VARCHAR(255) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
DELETE FROM maioli_listino WHERE marca='Palazzoli' AND prezzo=0
  AND NOT EXISTS (SELECT 1 FROM maioli_flags WHERE k='palazzoli_zero_del_v1');
INSERT IGNORE INTO maioli_flags (k, v) VALUES ('palazzoli_zero_del_v1', 'done');
