-- Aggiunte listino (idempotenti).

-- GENERICO — Siliconi (10 €/unità). settore 'entrambi' (usati da elettrici e idraulici).
INSERT INTO maioli_listino (marca,codice,descrizione,um,prezzo,ricarico,categoria,moduli,attivo,settore) SELECT 'Generico','GEN-SIL-BIANCO','Silicone bianco','',10,0,'Siliconi',0,1,'entrambi' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM maioli_listino WHERE marca='Generico' AND codice='GEN-SIL-BIANCO');
INSERT INTO maioli_listino (marca,codice,descrizione,um,prezzo,ricarico,categoria,moduli,attivo,settore) SELECT 'Generico','GEN-SIL-TRASP','Silicone trasparente','',10,0,'Siliconi',0,1,'entrambi' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM maioli_listino WHERE marca='Generico' AND codice='GEN-SIL-TRASP');
INSERT INTO maioli_listino (marca,codice,descrizione,um,prezzo,ricarico,categoria,moduli,attivo,settore) SELECT 'Generico','GEN-SIL-NERO','Silicone nero','',10,0,'Siliconi',0,1,'entrambi' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM maioli_listino WHERE marca='Generico' AND codice='GEN-SIL-NERO');

-- TELECOMUNICAZIONI (sigla TEL)
INSERT INTO maioli_listino (marca,codice,descrizione,um,prezzo,ricarico,categoria,moduli,attivo,settore) SELECT 'Telecomunicazioni','TEL-RIP-WIFI','Ripetitore WiFi da spina','',40,0,'Rete / WiFi',0,1,'elettrico' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM maioli_listino WHERE marca='Telecomunicazioni' AND codice='TEL-RIP-WIFI');
