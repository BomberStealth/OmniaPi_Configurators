-- Prezzi lampadine Generico: Base 4 / Standard 7 / Premium 10 (E14 ed E27).
-- UPDATE guardato (AND prezzo=0): si imposta solo se ancora senza prezzo, così
-- NON sovrascrive eventuali modifiche manuali fatte dopo dal Listino.
UPDATE maioli_listino SET prezzo=4  WHERE marca='Generico' AND codice='GEN-E14-BASE' AND prezzo=0;
UPDATE maioli_listino SET prezzo=7  WHERE marca='Generico' AND codice='GEN-E14-STD'  AND prezzo=0;
UPDATE maioli_listino SET prezzo=10 WHERE marca='Generico' AND codice='GEN-E14-PREM' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4  WHERE marca='Generico' AND codice='GEN-E27-BASE' AND prezzo=0;
UPDATE maioli_listino SET prezzo=7  WHERE marca='Generico' AND codice='GEN-E27-STD'  AND prezzo=0;
UPDATE maioli_listino SET prezzo=10 WHERE marca='Generico' AND codice='GEN-E27-PREM' AND prezzo=0;
