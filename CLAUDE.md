# OmniaPi Configuratori — note per Claude

## ⚠️ PROMEMORIA DA DIRE A EDOARDO A INIZIO PROSSIMA SESSIONE
- **"Attesa / reload / ricerca aggiornamenti"**: Edoardo (2026-12-11) ha chiesto di
  riparlarne la prossima volta — tema lasciato in sospeso, da affrontare a inizio
  sessione. RICORDARGLIELO appena si ricomincia, poi togliere questa nota.

## DEPLOY: AUTOMATICO (FE + BE)
A ogni push su `main` il webhook server sul Pi (pm2 `omniapi-deploy`,
`/home/omniapi/omniapi/BE/deploy/webhook-server.js`) lancia
`deploy-configurators.sh`, che ora fa **TUTTO**: git reset, build+restart del BE
e build+pubblicazione della FE. Non serve più fare niente a mano.
- Lo script vive sul server in
  `/home/omniapi/omniapi/BE/deploy/deploy-configurators.sh`; **copia di
  riferimento versionata** in `scripts/deploy-configurators.sh` (se lo cambi,
  aggiorna entrambi copiandolo: `cp scripts/deploy-configurators.sh
  /home/omniapi/omniapi/BE/deploy/deploy-configurators.sh`).
- `.env` del webhook: `OMNIAPI_CONF_DIR=/home/omniapi/configuratori`,
  `OMNIAPI_CONF_BE_PM2=configuratori-be`, webroot
  `/var/www/staging/configuratori`.
- Deploy completo a mano (fallback): `cd /home/omniapi/configuratori && git pull
  && bash scripts/deploy.sh`.
- Repo sul server: `/home/omniapi/configuratori`. BE: pm2 `configuratori-be` (:3001).
  FE webroot staging: `/var/www/staging/configuratori`. DB MariaDB `configuratori_db`.
- Nginx inoltra `/api/configuratori` → BE `:3001`. Limite upload body BE = 30mb.
- **Avviso FE/BE fuori sync**: la FE legge `beVersion` da `/api/health` e, se è più
  bassa di `REQUIRED_BE_VERSION` (in `version.ts`), mostra un banner "Backend da
  aggiornare". Quando una modifica FE dipende da nuove rotte/funzioni BE: alzare
  `BE_VERSION` in `BE/src/version.ts` **e** `REQUIRED_BE_VERSION` in
  `FE/src/pages/maioli/version.ts` allo stesso numero.
- A inizio sessione: se ci sono commit BE non ancora deployati, ricordarlo a Edoardo.

## 🔐 Login / account (obbligatorio per entrare)
- L'accesso è protetto da login vero: la FE chiama `/api/auth/login`, il BE
  verifica email+password (hash bcrypt, tabella `users`) e rilascia un **JWT**.
  Il token è salvato nel browser e inviato come `Authorization: Bearer …` su
  tutte le rotte `/api/maioli/*` (ora protette con `requireAuth`). Niente più
  password nel bundle del sito.
- Al 401 (token scaduto/assente) la FE torna da sola al login. `Layout` blocca
  l'accesso a chi non ha sessione.
- **Gli account si creano SOLO a mano sul server** (non dal sito). Dopo il build
  del BE:
  ```bash
  cd /home/omniapi/configuratori/BE
  npm run user:list                               # elenco account
  npm run user:add    -- email@esempio.it 'password' admin   # crea/aggiorna
  npm run user:passwd -- email@esempio.it 'nuovapass'        # cambia password
  npm run user:role   -- email@esempio.it user               # admin|user
  npm run user:del    -- email@esempio.it                    # elimina
  ```
- Account di default seminato dalla migrazione 001: `admin@omniapi.com` /
  `admin123`. **Cambiarlo subito** (`user:passwd`) o eliminarlo dopo aver creato
  l'account vero. Impostare anche un `JWT_SECRET` lungo e casuale nel `BE/.env`.

## 📷 Foto bolle = file su SSD (non più base64 nel DB)
- La FE comprime la foto (JPEG) e la **carica** su `POST /api/maioli/foto`; il BE
  la salva come file e nel DB (`maioli_bolle_foto.img`) mette solo l'URL. Le foto
  si servono da `GET /api/maioli/foto/:anno/:file` (token passato in `?t=` perché
  le `<img>` non mandano header). Helper FE: `fotoSrc()` e `uploadFoto()` in
  `store.ts`.
- Cartella configurabile con `MAIOLI_UPLOAD_DIR` nel `BE/.env` → puntarla
  all'**SSD** (es. `/mnt/ssd/maioli-foto`). Default: `BE/uploads/maioli`.
- Le foto base64 vecchie già nel DB continuano a funzionare (compatibilità). I
  file orfani (foto rimosse / bolle svuotate dal cestino) vengono ripuliti.
- Fallback: se il BE è vecchio/irraggiungibile, la foto resta inline (base64) e
  il salvataggio funziona comunque.

## 💾 Backup database
- `scripts/backup-db.sh` → `mysqldump` gzippato, tiene gli ultimi 14 giorni,
  legge le credenziali da `BE/.env`. Mettere i backup su SSD (`BACKUP_DIR`).
- Cron consigliato (ogni notte 2:30), `crontab -e`:
  ```
  30 2 * * * /home/omniapi/configuratori/scripts/backup-db.sh >> /var/log/configuratori-backup.log 2>&1
  ```
- Ripristino: `gunzip -c <file>.sql.gz | mysql -u omniapi -p configuratori_db`.

## Struttura progetto
- `FE/` — React + Vite + TS, `base: '/configuratori/'`, pagine in `FE/src/pages/*`.
  - `FE/src/pages/maioli/` — sezione **Maioli Idrotermica** (`/configuratori/maioli`):
    tab Nuova Bolla / Storico bolle / Clienti / Listino. **SOLO ONLINE**:
    `store.ts` è solo-API; se il BE non risponde la pagina mostra "Offline" e si
    blocca (la vecchia "Demo locale" localStorage è stata RIMOSSA).
  - `FE/src/auth.ts` — login reale (JWT), token, `authHeaders()`, `onAuthExpired()`.
- `BE/` — Express + TS + MariaDB, moduli in `BE/src/modules/*`.
  - Modulo `maioli`: rotte `/api/maioli/*` (clienti, bolle, foto, listino, marche),
    **protette da `requireAuth`** (tranne il serve-foto che valida il token da sé).
  - Auth condivisa in `BE/src/shared/*`, middleware in `BE/src/middleware/auth.ts`,
    JWT in `BE/src/config/jwt.ts`. CLI account: `BE/src/scripts/users.ts`.
  - Migrazioni `BE/src/migrations/*.sql`, **auto-eseguite all'avvio** (`migrate.ts`),
    idempotenti e NON distruttive (le UPDATE guardano su valori di default, perché
    rigirano ad ogni boot). Nuove migrazioni = file numerati successivi.

## Funzioni Maioli già fatte e deployate
Bolle (form + anteprima + Salva / Salva e Stampa, nome PDF "cliente - data"),
clienti con anagrafica/riuso, archivio a card con **swipe** (destra=cestina,
sinistra=consegnata) + **cestino 30gg** con conferme, IVA 10/22, manodopera a 3
operai con foto (tariffa default 30€), **foto su SSD** allegate (non in stampa),
listino **Vimar/BTicino/Hager/Cavi/Tubi e Corrugati** con ricerca a parole
(es. "dpn 10"), **sigle marca 3 lettere** nella tendina ("SIGLA · Codice ·
Descrizione") e nel listino, **sotto-gruppi per categoria** nel listino,
**sconto installatore + ricarico azienda per marca** (Listino → Scontato → Finale),
**login JWT** con account creati a mano, **firme a dito** (Tecnico + Cliente,
pad canvas) stampate in fondo al foglio, **marca sull'articolo** (Marca · Codice)
e prezzo 0 evidenziato, **stato "lavoro non completato"** (spunta + nota, card
gialla in archivio; verde se consegnata). Archivio diviso in **In sospeso /
Consegnate / Cancellate** con card compatte (Cliente · Riferimento · Data),
tap per aprire e swipe per consegna/cestino. Campo **Riferimento** (in bolla +
foglio + ricerca). **Firma in finestra** grande (no segni per sbaglio). Bolla
**bloccata dopo il salvataggio** (tap → "Vuoi modificare?").

## Versione Maioli
Ad OGNI modifica Maioli che verrà deployata, incrementare `MAIOLI_VERSION` in
`FE/src/pages/maioli/version.ts` (chip in alto nell'header). Patch per
correzioni/piccole aggiunte, minor per funzioni nuove. Attuale: **v1.34.9**.
Quando una modifica FE richiede nuove funzioni BE, alzare anche `BE_VERSION`
(BE) e `REQUIRED_BE_VERSION` (FE) allo stesso numero. Attuale BE: **41**.

## 🖨️ Stampa foglio in iframe isolato (v1.34.9 — fix definitivo)
Prima la stampa usava `window.print()` + regole `@media print` (foglio.css) che
nascondevano la pagina viva elencando classi: FRAGILE — aprendo una bolla in overlay
e modificandola, qualcosa sfuggiva e si stampava la pagina web invece del foglio.
Ora: `FE/src/pages/maioli/printFoglio.ts` → `printFoglio(nodeFoglio, titolo)` clona
SOLO il nodo `.foglio-root` dentro un **iframe isolato** (con dentro gli stili
dell'app: cssRules inline same-origin + `<link>` per i cross-origin, `<base>` per gli
URL relativi, + stile stampa A4 un foglio/pagina) e stampa QUELLO. La pagina viva non
entra mai in stampa → impossibile stampare la pagina web, in qualunque stato. Il nome
PDF è il `<title>` dell'iframe (`nomeFileStampa` = "cliente - gg-mm-aaaa"). In
`NuovaBolla.tsx` l'effetto `pendingPrint` chiama `printFoglio(innerRef→.foglio-root)`
(fallback a `window.print()` se il foglio non è nel DOM). Le vecchie regole `@media
print` restano come fallback per un Ctrl+P manuale.

## ⏱ Rapportino ore (v1.34.0 — visibile a TUTTI)
Tab **⏱ Ore** (TABS senza `cap`, come Segnalazioni). Per i cantieri grossi dove a
fine serata si segnano solo le ore (niente bolla) e a fine mese si fa il conteggio.
- **DB**: tabella `maioli_ore` (migrazione 050: operaio_id, data, cliente_id,
  cliente_nome snapshot, ore DECIMAL). Righe per (operaio, giorno, cliente).
- **BE** (`service.ts`): `listOreGiorno(data)`, `saveOreOperaio(opId,data,righe)`
  (full-replace atomico; i nomi cliente scritti a mano che non esistono vengono
  **creati col solo nome** via `resolveClienteTx` — cerca per nome esatto UPPER, se
  non c'è lo crea), `oreMese(mese)` (SUM per operaio+cliente). Controller
  `oreGiorno`/`oreMese`/`oreSave`; rotte `GET /ore?data=`, `GET /ore/mese?mese=`,
  `PUT /ore/:operaioId?data=` (solo `requireAuth` globale: lo usano tutti). Audit
  `modifica/ore`. BE_VERSION 41.
- **FE** (`views/Ore.tsx`): modalità **Giorno**/**Mese**. Giorno: navigatore data
  (◀ oggi ▶), griglia di tessere dipendenti (foto/iniziali + totale ore del giorno);
  tap → **overlay editor** grande con righe [ClientePicker | ore con −/+ a step 0,5].
  Riga vuota in fondo sempre presente (aggiunta automatica). Pulsante **📋 Copia da
  un collega** = elenca gli operai dello **stesso settore** con ore quel giorno e ne
  copia le righe. Salva = full-replace. Mese: totale per dipendente, espandibile per
  cliente (gli straordinari si fanno a mano). Store: `getOreGiorno`/`getOreMese`/
  `saveOreOperaio`. Riusa `ClientePicker` (autocomplete + nome libero = nuovo cliente).

## 🏷 Vimar Plana/Arké/Eikon + varianti colore + Hager commutatori (v1.33.0)
- Migrazione `048_listino_vimar_plana_arke_eikon.sql` (163 INSERT, marca **Vimar**):
  Plana (14xxx), Arké (19xxx), Eikon (20xxx) — comandi/prese, supporti, placche,
  domotica View Wireless + frontalini + gateway; moduli universali (03981/03982/
  03925); contenitori/placche stagne **Isoset** (IP40/IP55/IP66). Prezzi stima.
- **Varianti colore generate automaticamente** (stesso prezzo del bianco, codice
  colorato): **Plana → Silver** (comandi `+.SL`, placche `.01→.11`); **Arké/Eikon →
  Antracite** (codice base togliendo la `B`, es. `19000.B→19000`, `19642.B01→19642.01`).
  Solo i pezzi a vista (descr con "Bianco"); supporti/telai e meccanismi "senza tasto"
  restano unici. Generate con `scratchpad/gen_vimar.py` (NON versionato).
- Molti Plana erano già a listino → i doppioni vengono saltati (INSERT su marca+codice).
- Migrazione `049_listino_hager_commutatori.sql` (marca **Hager**): commutatori 1-0-2
  serie SFT (25A/40A, 1-4P) + commutatori di potenza 63A serie SF (SF263/SF463).

## 🏷 Schneider (v1.32.2)
Nuova marca **Schneider** (sigla `SNR` in `azienda.ts`), migrazione `047`: tubo
rigido PVC Tubafroid D.16–50 (prezzo €/m, um `m`) + fascette fissatubo Sarel/Mureva
(ENN47930 D.16-32, ENN47960 D.40-63) a **prezzo al pezzo** (um `pz`). Settore elettrico.

## 🏷 Codici Gewiss senza "GW" + BM GROUP raccordi/pressacavi (v1.32.1)
- **Gewiss**: tolto il prefisso `GW` dai codici (es. `GW20501` → `20501`), così in
  tendina/listino non si legge "GEW · GW…". La migrazione `045` ora inserisce i
  codici già senza GW **e** in testa ha una `UPDATE … SUBSTRING(codice,3) WHERE
  marca='Gewiss' AND codice LIKE 'GW%'` (idempotente: dopo il rename nessuna riga
  `GW%` resta) per sistemare le righe eventualmente già inserite col vecchio codice.
- **BM GROUP** (migrazione `046`): raccordi tubo-tubo IP67 (TP7TT), tubo-guaina
  IP67/IP65 (TP7TG, pari + ridotti), tubo-scatola IP67 (TP7TS), curve 90° (TP7CR),
  guaina-scatola girevoli IP65 (TP5RGM) e pressacavi nylon IP68 passo PG (4007–4048).
  45 articoli, settore elettrico, prezzi stima.

## 🔤 Dizionario sinonimi gestibile da pagina + Gewiss (v1.32.0)
- **Sinonimi (A) spostati dal codice al DB**: tabella `maioli_sinonimi`
  (migrazione 044, PK `parola`, colonna `espansioni`). Seed UNA-TANTUM del
  dizionario storico guardato da flag `sinonimi_seed_v1` (se cancelli una parola
  dalla pagina NON torna al reboot). BE: cache in `service.ts` (`loadSinonimiMap`,
  invalidata su scrittura) usata in `listListino`; `listSinonimi`/`setSinonimo`/
  `delSinonimo`. Rotte `GET /listino/sinonimi` (lettura), `PUT /listino/sinonimi`,
  `DELETE /listino/sinonimi/:parola` (perm listino). FE: `sinonimi.ts` ora tiene
  solo la mappa runtime + `setSinonimi()` (popolata dal fetch) + `espandi()`.
  **Pannello "🔤 Sinonimi di ricerca"** in cima alla pagina Listino (collassabile):
  aggiungi/modifica/cancella parola→associate. `store.ts`: `Sinonimo`,
  `listSinonimi`/`saveSinonimo`/`delSinonimo`. BE_VERSION 40.
- **Gewiss (sigla GEW)**: migrazione `045_listino_gewiss.sql` — System White
  (comandi, prese), 27 COMBI (contenitori parete IP40/IP55), placche stagne
  incasso IP55/IP65, supporti+placche System. Prezzi stima (IVA escl.), settore
  elettrico. Sigla `Gewiss='GEW'` in `azienda.ts MARCA_SIGLE`.

## 🔎 Ricerca sinonimi + parole chiave per categoria (v1.31.0)
Due meccanismi per far trovare gli articoli anche quando l'elettricista usa un
nome diverso da quello in listino (es. chiama "scatola" la cassetta di derivazione):
- **(A) Dizionario sinonimi**: mappa `SINONIMI` duplicata in `BE/.../service.ts` e
  `FE/src/pages/maioli/sinonimi.ts` (scatola→cassetta, mammut→morsetto, cordina→fs17,
  ciabatta→multipresa, faretto→proiettore, canalina→minicanale/canale,
  trasfo→trasformatore). In ricerca ogni token viene espanso con `espandi()`: se cerchi
  "scatola" il match scatta anche su righe che contengono "cassetta". Per aggiungere un
  sinonimo basta estendere le DUE mappe (stesse chiavi).
- **(B) Parole chiave per categoria**: tabella `maioli_cat_keywords` (migrazione 043,
  PK marca+categoria) + `listCatKeywords()`/`setCatKeywords()`. In listino, quando una
  categoria è aperta compare un campo **"🔎 Parole chiave"**: ci scrivi le parole
  (separate da spazio/virgola) e TUTTI gli articoli di quella categoria diventano
  raggiungibili con quelle parole. Rotte: `GET /listino/categorie-keywords` (lettura),
  `PUT /listino/categoria/keywords` (perm listino). Per ora le keyword sono vuote (solo
  il dizionario A è popolato), ma il meccanismo è attivo e usabile dalla pagina.
Lato BE `listListino` fa LEFT JOIN su `maioli_cat_keywords` e il filtro ricerca include
`ck.keywords LIKE ?`. BE_VERSION 39.

## 🔁 Riallineamento bolle al listino (v1.30.0)
`reapplyListinoAllBolle()` (service): quando il listino cambia, TUTTE le bolle non
cestinate si riallineano. (1) Le righe collegate (`listino_id`) e NON modificate a
mano (prezzo ancora = prezzo_listino, o snapshot NULL) prendono il nuovo finale
(`listino.prezzo × (1−sconto/100) × (1+ricarico/100)` per marca); le righe con
prezzo forzato a mano restano. (2) imponibile+totale ricalcolati in SQL (qtaEff +
diritto di chiamata dalle impostazioni). Scatta in automatico dopo `marcaUpdate`
(upsert sconto/ricarico) e `listinoUpdate`; pulsante manuale **🔄 Ricalcola bolle**
nel Listino + rotta `POST /listino/reapply` (perm listino). BE_VERSION 38.
NB: tocca anche bolle consegnate/da fatturare/fatturate (nessuna esclusione — da
rivedere se un domani le fatturate vanno "congelate").

## 🏷 Import listino massivo + ordinamento (v1.29.0)
Migrazione `036_listino_add.sql` (idempotente, pattern `INSERT ... SELECT ... WHERE
NOT EXISTS marca+codice`): ~525 articoli aggiunti — Hager, ABB, Finder, Bocchiotti,
BTicino (Living International), CAME, Palazzoli, Generico. Nuove marche con sigla in
`azienda.ts MARCA_SIGLE`: ABB, Finder=FIN, Bocchiotti=IBO, CAME=CAM, Palazzoli=PAL.
**Palazzoli**: prezzi dati = prezzo installatore; in listino messi ×2 e la marca
Palazzoli seminata in `maioli_marche` con **sconto 50% + ricarico 100%** (installatore
= metà, cliente = doppio). Molti Palazzoli senza prezzo → `prezzo 0` (da completare,
li trovi in 🧰 Articoli / Segnalazioni). **Ordine listino**: `listListino` ordina ora
per `marca, categoria, codice` (prima per descrizione).

## 🧾 Stato Fatturate + blocco fatturazione (v1.27.0)
Flusso stati (raccoglitore, NON sostituisce il gestionale): In sospeso →
Da fatturare (`consegnata_at`) → **Fatturate** (`fatturata_at`, migr. 035).
`listBolle` stato `fatturate` = `fatturata_at IS NOT NULL`; In sospeso/Da
fatturare ora escludono anche le fatturate. Spostamento in Fatturate: rotta
`POST /bolle/:id/fattura` — solo admin, amministrazione (settore entrambi) o
permesso `fatturate`. Tab "Fatturate" nello Storico ora popolato (apri la bolla
nell'overlay per toglierla da Fatturate).
**Blocco fatturazione**: `maioli_bolle.bloccata`/`bloccata_by`. Rotta
`POST /bolle/:id/blocca` (solo admin/amministrazione). Quando bloccata, l'update
è rifiutato lato BE per tutti tranne admin/amministrazione ("BOLLA BLOCCATA…"),
e la FE la apre in sola lettura con quel messaggio; icona 🔒 sulle card.
I pulsanti **Blocca/Sblocca** e **Segna/Togli fatturata** sono nella barra scura
dell'overlay (solo amministrazione/admin): `toggleBlocco`/`toggleFattura` in
MaioliPage → `reloadModal`. `bollaGuard(id)` (settore+bloccata) usato
nell'enforcement di `bolleUpdate`.

## 🧰 Gestione articoli registrati (v1.28.0 — solo admin)
Controllo a livello di SINGOLA RIGA (Segnalazioni è a livello di bolla). Tab 🧰
"Articoli". Lista di tutte le righe materiale (da bolle non cestinate) che sono
**create a mano** (`listino_id IS NULL`) **oppure senza prezzo** (`prezzo=0`).
Clic su una riga → editor inline **"Trasformare in:"** (`ArticoloEditor`, v1.28.1):
ricerca listino col testo attuale come **placeholder** (non da cancellare), campi
marca/codice/descrizione/qtà/prezzo, e 3 bottoni **Salva · Annulla · 📥 Salva a
listino**. **Salva** scrive sulla riga e **ricalcola il totale della bolla**
(`updateRiga` → `recomputeBollaTotale`). **Salva a listino** (solo se c'è la marca)
crea l'articolo nel listino (`saveListino`) e aggancia la riga al nuovo id.
La lista si ricarica dopo il salva + bottone 🔄 Ricarica (una riga agganciata a un
listino SENZA prezzo resta in lista perché è ancora senza prezzo). Rotte admin
`GET /articoli` + `PUT /righe/:id`. NB: `.maioli-art-item` NON ha `overflow:hidden`
(altrimenti taglia la tendina).

## 🚩 Segnalazioni prezzi (v1.26.0 — la vedono tutti)
Rileva problemi di prezzo nelle bolle, SENZA bloccare nulla:
- 🔴 **manca prezzo**: riga con articolo ma prezzo 0/vuoto.
- 🟡 **prezzo cambiato dal listino**: se prendi un articolo dall'autocomplete salvo
  il prezzo-listino sulla riga (`maioli_bolle_righe.prezzo_listino`, migr. 034); se
  poi in bolla lo cambi a mano → giallo. Righe a mano / bolle vecchie: nessun 🟡.
Conteggi in `SUMMARY_COLS` (`n_senza_prezzo`, `n_prezzo_mod`), quindi li hanno sia
Storico (iconcina `ProblemiBadge` sulle card) sia la pagina Segnalazioni. Pagina
`Segnalazioni` (tab 🚩, visibile a TUTTI → TABS senza `cap`; filtro tab aggiornato
a `t.cap ? can(t.cap) : true`); clic su una riga → apre la bolla nell'overlay.
Rotta `GET /segnalazioni` (ogni account attivo), `listSegnalazioni` con HAVING.
In bolla la casella prezzo diventa gialla (`.mod`) quando il prezzo ≠ prezzo_listino;
IMPORTANTE: modificare il prezzo NON azzera più `listino_id`/`prezzo_listino`
(serviva per rilevare il 🟡).

## 🪟 Apertura bolla in overlay (v1.25.0)
Le bolle esistenti NON aprono più nel tab "Nuova bolla": si aprono in un
**overlay a tutto schermo** sopra lo Storico/Segnalazioni (stato `modal` in
`MaioliPage`), così lo Storico resta montato e fermo (scroll preservato). Il tab
"Nuova bolla" serve SOLO a crearne di nuove. L'overlay usa lo stesso `NuovaBolla`
(nuova prop `onClose` = modalità overlay, nasconde "Nuovo"). Modifica dentro
l'overlay: tasto Modifica → lock → Salva; chiusura con ✕/Esc/«indietro» del
telefono (pushState + popstate, con `suppressPop` per non richiudere due volte).
Lock unificato: `acquireLock(id)` (tab nuova + overlay condividono `editingRef`).

## 🧾 Storico azioni / Audit log (v1.24.0 — solo admin)
Tabella `maioli_audit` (migrazione 033: ts, user_email, azione, entita,
entita_id, dettaglio). `logAudit()` in service, chiamato dai controller sulle
rotte mutanti (bolle crea/modifica/cestina/ripristina/elimina/consegna, clienti,
listino, operai, account, impostazioni). Il log NON blocca l'operazione (try/catch
interno). Rotta `GET /audit` (admin), pagina FE tab 📋 "Storico azioni".

## ⚙️ Impostazioni globali bolle (v1.23.0 / v1.24.0 — solo admin)
Pagina **Impostazioni** (tab ⚙️, adminOnly), divisa in sezioni:
- **Bolle**: diritto di chiamata (€ + se spuntato di default), tariffa oraria
  ⚡elettrico/💧idraulico, IVA di default.
- **Dati azienda** (foglio stampa): ragione sociale, tel, cel, email, indirizzo,
  cap/città, P.IVA, certificazione, n. cert. (migrazione 032; prima hardcoded in
  `azienda.ts`, ora rimossi da lì).
- **Foglio**: testo **dichiarazione** in fondo alla bolla (sopra le firme).
Tabella key-value `maioli_settings` (migrazione 031). Rotte `GET /impostazioni`
(qualsiasi account) + `PUT` (admin). Cache FE in `settings.ts` (no import
circolari): caricata a `initStore`, letta in modo sincrono da `model.ts`
(`costoChiamata()`, `datiVuoti` iva/chiamata, `defaultManoRiga(nome, settore)` →
tariffa per reparto) e `FoglioRapporto` (dati azienda + dichiarazione). Se il BE è
vecchio/irraggiungibile si usano i default (`IMPOST_DEFAULT`). NON tocca le bolle
già salvate. Per aggiungere un campo: chiave in migrazione, campo
nell'interfaccia `Impostazioni` (BE+FE) + get/set, e un input nella pagina.

## 🔒 Lock bolla (v1.22.0 — comportamento aggiornato)
Il lock si prende **SOLO al tap su "Modifica"**, non all'apertura (aprire per
vedere/stampare NON blocca). TTL ridotto a **90 secondi** con heartbeat FE ogni
**30s**: se la pagina si chiude la bolla si libera da sola entro ~1 minuto (prima
restava "inchiodata" 15 min). Dopo il salvataggio il lock si rilascia; per
rimodificare si ri-clicca "Modifica". "LA BOLLA È SOTTO MANUTENZIONE da: <email>"
compare solo quando si tenta di modificare una bolla occupata da un altro.
→ FUTURO: l'amministrazione, al click su "fattura", blocca la bolla per tutti
tranne che per l'amministrazione (lock di fatturazione).

## ✅ Reparti Elettrico/Idraulico (Tappe 1-3 FATTE)
- **Tappa 1**: operai gestibili (tabella `maioli_operai`, nome/cognome/foto/
  settore) + `users.settore` (elettrico/idraulico/entrambi), migrazione 027.
- **Tappa 2** (v1.20.0): ogni articolo listino ha `maioli_listino.settore`
  (migrazione 028, esistenti→elettrico); l'autocomplete materiali in bolla
  filtra per settore utente lato BE (`?all=1` per il management); selettore
  ⚡/💧/⚡💧 per riga nel Listino.
- **Tappa 3** (v1.21.0, migrazione 029): colonne `settore` (default `entrambi`)
  e `sopralluogo` su `maioli_bolle`. La bolla eredita il settore del creatore;
  **update bloccato lato BE** se la bolla è di un altro reparto (admin/entrambi
  passano sempre; `entrambi`=bolle vecchie/amministrazione, modificabili da
  tutti). Storico: 4ª categoria **🔍 Sopralluoghi** (bolle con `sopralluogo=1`),
  **filtro reparto** ⚡/💧 e icona reparto + 🔒 (sola lettura) sulle card. Bolle
  di altro reparto si aprono in **sola lettura** (nessun lock, solo Stampa).
  Spunta **Sopralluogo** sotto la data chiamata. Nomi operai abbreviati
  "Nome C." in bolla per risparmiare spazio.
- **Rifiniture (v1.22.0)**: i **sopralluoghi** NON compaiono più in "In sospeso"/
  "Da fatturare" (solo nella loro categoria — di solito non si fatturano,
  migrazione listBolle `sopralluogo=0`). **Listino**: su ogni marca tre bottoni
  ⚡/💧/⚡💧 che mettono TUTTI gli articoli di quella marca in un reparto
  (`PUT /listino/marca/:marca/settore`). **Account**: anche gli admin hanno il
  selettore di settore; aggiunto **elimina account** (`DELETE /accounts/:id`,
  non puoi eliminare te stesso). Bolle esistenti convertite a `elettrico`
  (migrazione 030, una-tantum con flag `maioli_flags`). Operaio selezionato in
  bolla racchiuso in una **cornice** (foto + ore + €/h).
→ **PROSSIMO** (da decidere con Edoardo): stato **Fatturate** (flusso In sospeso
  → Da fatturare → Fatturate → pagate/non pagate) + lock di fatturazione
  (amministrazione) e **audit log**.

## In sospeso / idee
- ✅ **RUOLI/PERMESSI: FATTO (base)**. Non 4 ruoli fissi ma **permessi per
  sezione** gestiti dalla pagina **Account** (solo admin, tab 👤). `users` ha
  ora `attivo` (0/1) + `permessi` (JSON {nuova,storico,clienti,listino,
  fatturate}). ADMIN (role=admin) ha sempre tutto. Login rifiuta account
  disattivati. Enforcement **lato BE**: `loadAccount` (carica attivo+permessi
  freschi ad ogni richiesta) + `requirePerm(cap)` sulle rotte + `requireAdminRole`
  sulle rotte `/accounts`. FE: `can()`/`isAdmin()` in `auth.ts`, tab filtrati.
  Rotte: `GET /me`, `GET/POST /accounts`, `PUT /accounts/:id` (migrazione 026).
  DA FARE ancora: lo spostamento a "Fatturate" (permesso `fatturate`) quando
  esisterà lo stato. Mapping storico (resta per riferimento): **Dipendente**: solo Nuova Bolla + Storico bolle, e dentro Storico
  solo "In sospeso" e "Da fatturare" (no Listino, no Fatturate/Cancellate). Il
  Dipendente può spostare **In sospeso ↔ Da fatturare** (nei due sensi), ma NON
  "Da fatturare → Fatturate" (quello solo **Admin + Amministrazione**).
  **Amministrazione/Titolare/ADMIN**: tutto, e potranno spostare le bolle da "Da
  fatturare" a "Fatturate". Flusso stati ancora in definizione: In sospeso →
  Pronto fattura (= "Da fatturare") → Fatturate → (pagate / non pagate). NB: va
  applicato anche lato BE (route con check `req.user.role`), non solo UI. Tab
  "Fatturate" già creato ma VUOTO (placeholder) in attesa di definire gli stati.
  Dettaglio permessi noto: **Listino prezzi = solo ADMIN e Titolare** (non
  Amministrazione). Sezione Clienti: probabilmente non per Dipendente.
- ✅ **STORICO AZIONI / AUDIT LOG: FATTO (v1.24.0)** — vedi sezione dedicata sopra.
- 💡 **QoL / gestionale (idee, da prioritizzare con Edoardo)**: impostazioni da
  UI (tariffa oraria, costo chiamata, IVA default, dati azienda) invece che nel
  codice; filtri/ordinamento nello storico (data, cliente, importo, stato);
  report mensili (incassato, n. bolle, per operaio); export CSV/Excel per il
  commercialista; scadenzario pagamenti (fatturate non pagate + promemoria);
  click sul cliente → suo storico interventi; validazioni/avvisi dati mancanti;
  storico versioni di una bolla; (già fatti: conferme azioni, blocco post-salva,
  avviso modifiche non salvate, backup locale).
- ✅ **DEMO LOCALE: RISOLTO** — Edoardo ha deciso tutti online, niente offline.
  La "Demo locale" è stata rimossa: ora solo-online, se il BE non c'è la pagina
  si blocca con schermata "Offline".
- ✅ **LOCK BOLLA** fatto: aprendo una bolla la si "prende in carico" (campi
  `editing_by`/`editing_at` su maioli_bolle, TTL 15 min + heartbeat FE 5 min);
  da un altro dispositivo → "LA BOLLA È SOTTO MANUTENZIONE da: <email>".
  Endpoint `POST /bolle/:id/lock` (409 se occupata) e `/unlock`.
- `schema_migrations` table: far girare ogni migrazione una sola volta (ora
  rigirano tutte ad ogni boot; funziona ma è fragile per le UPDATE).
- Riepiloghi/totali mensili (bolle del mese, incassato).
- Articoli recenti/preferiti in cima alla ricerca materiali.
