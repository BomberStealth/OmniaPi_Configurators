-- Prezzi cavi (STIMA al metro, da verificare). UPDATE guardato (AND prezzo=0):
-- si imposta solo se ancora senza prezzo, non sovrascrive ritocchi manuali.
-- FS17 ancorato al dato reale (6mmq = 1,02/m matassa); gli altri stimati dai
-- prezzi online (matassa/installatore) scalati per sezione x n. conduttori.
-- FS17 unipolare (stima, ancoraggio 6mmq=1,02/m)
UPDATE maioli_listino SET prezzo=0.26 WHERE marca='Cavi' AND codice='FS17 1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=0.43 WHERE marca='Cavi' AND codice='FS17 2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=0.68 WHERE marca='Cavi' AND codice='FS17 4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.02 WHERE marca='Cavi' AND codice='FS17 6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.7 WHERE marca='Cavi' AND codice='FS17 10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.72 WHERE marca='Cavi' AND codice='FS17 16' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4.25 WHERE marca='Cavi' AND codice='FS17 25' AND prezzo=0;
-- FG16OR16 (stima ~0.22/unita, unita = nG x sezione)
UPDATE maioli_listino SET prezzo=0.99 WHERE marca='Cavi' AND codice='FG16OR16 3G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.65 WHERE marca='Cavi' AND codice='FG16OR16 3G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.64 WHERE marca='Cavi' AND codice='FG16OR16 3G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.96 WHERE marca='Cavi' AND codice='FG16OR16 3G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=6.6 WHERE marca='Cavi' AND codice='FG16OR16 3G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.32 WHERE marca='Cavi' AND codice='FG16OR16 4G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.2 WHERE marca='Cavi' AND codice='FG16OR16 4G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.52 WHERE marca='Cavi' AND codice='FG16OR16 4G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=5.28 WHERE marca='Cavi' AND codice='FG16OR16 4G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=8.8 WHERE marca='Cavi' AND codice='FG16OR16 4G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.65 WHERE marca='Cavi' AND codice='FG16OR16 5G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.75 WHERE marca='Cavi' AND codice='FG16OR16 5G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4.4 WHERE marca='Cavi' AND codice='FG16OR16 5G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=6.6 WHERE marca='Cavi' AND codice='FG16OR16 5G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=11.0 WHERE marca='Cavi' AND codice='FG16OR16 5G10' AND prezzo=0;
-- FS18OR (stima ~0.2/unita, unita = nG x sezione)
UPDATE maioli_listino SET prezzo=0.9 WHERE marca='Cavi' AND codice='FS18OR 3G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.5 WHERE marca='Cavi' AND codice='FS18OR 3G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.4 WHERE marca='Cavi' AND codice='FS18OR 3G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.6 WHERE marca='Cavi' AND codice='FS18OR 3G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=6.0 WHERE marca='Cavi' AND codice='FS18OR 3G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.2 WHERE marca='Cavi' AND codice='FS18OR 4G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.0 WHERE marca='Cavi' AND codice='FS18OR 4G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.2 WHERE marca='Cavi' AND codice='FS18OR 4G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4.8 WHERE marca='Cavi' AND codice='FS18OR 4G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=8.0 WHERE marca='Cavi' AND codice='FS18OR 4G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.5 WHERE marca='Cavi' AND codice='FS18OR 5G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.5 WHERE marca='Cavi' AND codice='FS18OR 5G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4.0 WHERE marca='Cavi' AND codice='FS18OR 5G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=6.0 WHERE marca='Cavi' AND codice='FS18OR 5G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=10.0 WHERE marca='Cavi' AND codice='FS18OR 5G10' AND prezzo=0;
-- FROR16 (stima ~0.19/unita, unita = nG x sezione)
UPDATE maioli_listino SET prezzo=0.85 WHERE marca='Cavi' AND codice='FROR16 3G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.43 WHERE marca='Cavi' AND codice='FROR16 3G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.28 WHERE marca='Cavi' AND codice='FROR16 3G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.42 WHERE marca='Cavi' AND codice='FROR16 3G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=5.7 WHERE marca='Cavi' AND codice='FROR16 3G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.14 WHERE marca='Cavi' AND codice='FROR16 4G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.9 WHERE marca='Cavi' AND codice='FROR16 4G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.04 WHERE marca='Cavi' AND codice='FROR16 4G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=4.56 WHERE marca='Cavi' AND codice='FROR16 4G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=7.6 WHERE marca='Cavi' AND codice='FROR16 4G10' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.43 WHERE marca='Cavi' AND codice='FROR16 5G1,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=2.38 WHERE marca='Cavi' AND codice='FROR16 5G2,5' AND prezzo=0;
UPDATE maioli_listino SET prezzo=3.8 WHERE marca='Cavi' AND codice='FROR16 5G4' AND prezzo=0;
UPDATE maioli_listino SET prezzo=5.7 WHERE marca='Cavi' AND codice='FROR16 5G6' AND prezzo=0;
UPDATE maioli_listino SET prezzo=9.5 WHERE marca='Cavi' AND codice='FROR16 5G10' AND prezzo=0;
-- Cavo solare H1Z2Z2 1x6 (stima ~1,20/m)
UPDATE maioli_listino SET prezzo=1.2 WHERE marca='Cavi' AND codice='H1Z2Z2 1x6 Rosso' AND prezzo=0;
UPDATE maioli_listino SET prezzo=1.2 WHERE marca='Cavi' AND codice='H1Z2Z2 1x6 Nero' AND prezzo=0;
