import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool } from '../../config/database';
import type { PoolConnection } from 'mysql2/promise';

// ─────────────── Account & permessi (pagina Account admin) ───────────────
export const PERMESSI_KEYS = ['nuova', 'storico', 'clienti', 'listino', 'fatturate'] as const;
export type Permessi = Record<string, boolean>;

function sanitizePermessi(p: Permessi | undefined | null): Permessi {
  const out: Permessi = {};
  for (const k of PERMESSI_KEYS) out[k] = !!(p && (p as any)[k]);
  return out;
}
function parsePermessi(raw: string | null): Permessi {
  try { return sanitizePermessi(raw ? JSON.parse(raw) : {}); } catch { return sanitizePermessi(null); }
}

export const SETTORI = ['elettrico', 'idraulico', 'entrambi'] as const;
export function sanitizeSettore(s: string | undefined | null): string {
  return (SETTORI as readonly string[]).includes(String(s)) ? String(s) : 'entrambi';
}

export interface Account { id: number; email: string; role: string; attivo: number; settore: string; permessi: Permessi; }

export async function listAccounts(): Promise<Account[]> {
  const [rows] = (await pool.execute('SELECT id, email, role, attivo, settore, permessi FROM users ORDER BY id ASC')) as [any[], unknown];
  return rows.map(r => ({ id: r.id, email: r.email, role: r.role, attivo: r.attivo, settore: r.settore || 'entrambi', permessi: parsePermessi(r.permessi) }));
}

export async function getUserRow(id: number): Promise<{ attivo: number; role: string; settore: string; permessi: Permessi } | null> {
  const [rows] = (await pool.execute('SELECT attivo, role, settore, permessi FROM users WHERE id=? LIMIT 1', [id])) as [any[], unknown];
  if (!rows[0]) return null;
  return { attivo: rows[0].attivo, role: rows[0].role, settore: rows[0].settore || 'entrambi', permessi: parsePermessi(rows[0].permessi) };
}

export async function createAccount(email: string, password: string, permessi: Permessi, role = 'user', settore = 'entrambi'): Promise<{ id: number }> {
  const hash = await bcrypt.hash(password, 10);
  const [r] = (await pool.execute(
    'INSERT INTO users (email, password_hash, role, attivo, settore, permessi) VALUES (?, ?, ?, 1, ?, ?)',
    [email.toLowerCase().trim(), hash, role === 'admin' ? 'admin' : 'user', sanitizeSettore(settore), JSON.stringify(sanitizePermessi(permessi))],
  )) as [{ insertId: number }, unknown];
  return { id: r.insertId };
}

export async function updateAccount(id: number, d: { attivo?: number; permessi?: Permessi; role?: string; settore?: string; password?: string }): Promise<boolean> {
  const sets: string[] = [];
  const params: (string | number)[] = [];
  if (d.attivo !== undefined) { sets.push('attivo=?'); params.push(d.attivo ? 1 : 0); }
  if (d.permessi !== undefined) { sets.push('permessi=?'); params.push(JSON.stringify(sanitizePermessi(d.permessi))); }
  if (d.settore !== undefined) { sets.push('settore=?'); params.push(sanitizeSettore(d.settore)); }
  if (d.role === 'admin' || d.role === 'user') { sets.push('role=?'); params.push(d.role); }
  if (d.password && String(d.password).length >= 6) { sets.push('password_hash=?'); params.push(await bcrypt.hash(String(d.password), 10)); }
  if (!sets.length) return false;
  params.push(id);
  const [r] = (await pool.execute(`UPDATE users SET ${sets.join(', ')} WHERE id=?`, params)) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

export async function accountEmail(id: number): Promise<string | null> {
  const [rows] = (await pool.execute('SELECT email FROM users WHERE id=? LIMIT 1', [id])) as [{ email: string }[], unknown];
  return rows[0]?.email ?? null;
}

export async function deleteAccount(id: number): Promise<boolean> {
  const [r] = (await pool.execute('DELETE FROM users WHERE id=?', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// ─────────────── Audit log (storico azioni, admin) ───────────────
export interface AuditRow {
  id: number; ts: string; user_email: string | null;
  azione: string; entita: string; entita_id: string | null; dettaglio: string | null;
}

// Registra un'azione. Non deve MAI far fallire l'operazione principale → try/catch.
export async function logAudit(
  user: string | undefined, azione: string, entita: string,
  entitaId?: string | number | null, dettaglio?: string | null,
): Promise<void> {
  try {
    await pool.execute(
      'INSERT INTO maioli_audit (user_email, azione, entita, entita_id, dettaglio) VALUES (?, ?, ?, ?, ?)',
      [user ?? null, azione.slice(0, 40), entita.slice(0, 40),
        entitaId != null ? String(entitaId).slice(0, 40) : null,
        dettaglio ? String(dettaglio).slice(0, 255) : null],
    );
  } catch { /* il log non deve bloccare nulla */ }
}

export async function listAudit(limit = 200, q = ''): Promise<AuditRow[]> {
  const cond: string[] = [];
  const params: string[] = [];
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    cond.push('(user_email LIKE ? OR azione LIKE ? OR entita LIKE ? OR dettaglio LIKE ?)');
    params.push(like, like, like, like);
  }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const [rows] = await pool.execute(
    `SELECT id, ts, user_email, azione, entita, entita_id, dettaglio FROM maioli_audit ${where} ORDER BY id DESC LIMIT ${lim(limit)}`,
    params,
  );
  return rows as AuditRow[];
}

// ─────────────── Impostazioni globali bolle (admin) ───────────────
export interface Impostazioni {
  // ── bolle ──
  costoChiamata: number;        // € diritto di chiamata
  costoChiamataDefault: number; // 0/1: spuntato di default nelle nuove bolle
  tariffaElettrico: number;     // €/h reparto elettrico
  tariffaIdraulico: number;     // €/h reparto idraulico
  ivaDefault: number;           // % IVA preselezionata
  // ── dati azienda (foglio di stampa) ──
  azRagioneSociale: string;
  azTel: string;
  azCel: string;
  azEmail: string;
  azIndirizzo: string;
  azCapCitta: string;
  azPiva: string;
  azCertificazione: string;
  azNcert: string;
  // ── foglio ──
  bollaDichiarazione: string;   // testo in fondo al foglio sopra le firme
}

const SET_DEFAULT: Impostazioni = {
  costoChiamata: 30, costoChiamataDefault: 0, tariffaElettrico: 30, tariffaIdraulico: 30, ivaDefault: 0,
  azRagioneSociale: 'MAIOLI IDROTERMICA', azTel: '0541 1735714', azCel: '320 1736940',
  azEmail: 'office@maioli-idrotermicasrl.it', azIndirizzo: 'Via Flaminia Conca, 77/b', azCapCitta: '47923 Rimini',
  azPiva: '04351490406', azCertificazione: 'Azienda Certificata UNI EN ISO 9001:2015', azNcert: '3147',
  bollaDichiarazione: 'Si prende atto che i lavori effettuati sono regolarmente funzionanti e che non sono stati causati danni di qualsiasi natura',
};

export async function getImpostazioni(): Promise<Impostazioni> {
  const [rows] = (await pool.execute('SELECT k, v FROM maioli_settings')) as [{ k: string; v: string }[], unknown];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.k] = r.v;
  const num = (k: string, d: number) => { const n = Number(map[k]); return isFinite(n) ? n : d; };
  const str = (k: string, d: string) => (map[k] !== undefined && map[k] !== null ? String(map[k]) : d);
  return {
    costoChiamata: num('costo_chiamata', SET_DEFAULT.costoChiamata),
    costoChiamataDefault: map['costo_chiamata_default'] === '1' ? 1 : 0,
    tariffaElettrico: num('tariffa_elettrico', SET_DEFAULT.tariffaElettrico),
    tariffaIdraulico: num('tariffa_idraulico', SET_DEFAULT.tariffaIdraulico),
    ivaDefault: num('iva_default', SET_DEFAULT.ivaDefault),
    azRagioneSociale: str('az_ragione_sociale', SET_DEFAULT.azRagioneSociale),
    azTel: str('az_tel', SET_DEFAULT.azTel),
    azCel: str('az_cel', SET_DEFAULT.azCel),
    azEmail: str('az_email', SET_DEFAULT.azEmail),
    azIndirizzo: str('az_indirizzo', SET_DEFAULT.azIndirizzo),
    azCapCitta: str('az_cap_citta', SET_DEFAULT.azCapCitta),
    azPiva: str('az_piva', SET_DEFAULT.azPiva),
    azCertificazione: str('az_certificazione', SET_DEFAULT.azCertificazione),
    azNcert: str('az_ncert', SET_DEFAULT.azNcert),
    bollaDichiarazione: str('bolla_dichiarazione', SET_DEFAULT.bollaDichiarazione),
  };
}

export async function setImpostazioni(d: Partial<Impostazioni>): Promise<void> {
  const nn = (x: unknown) => String(Math.max(0, Number(x) || 0));
  const ss = (x: unknown) => String(x ?? '').slice(0, 255);
  const pairs: [string, string][] = [];
  if (d.costoChiamata !== undefined) pairs.push(['costo_chiamata', nn(d.costoChiamata)]);
  if (d.costoChiamataDefault !== undefined) pairs.push(['costo_chiamata_default', d.costoChiamataDefault ? '1' : '0']);
  if (d.tariffaElettrico !== undefined) pairs.push(['tariffa_elettrico', nn(d.tariffaElettrico)]);
  if (d.tariffaIdraulico !== undefined) pairs.push(['tariffa_idraulico', nn(d.tariffaIdraulico)]);
  if (d.ivaDefault !== undefined) pairs.push(['iva_default', nn(d.ivaDefault)]);
  if (d.azRagioneSociale !== undefined) pairs.push(['az_ragione_sociale', ss(d.azRagioneSociale)]);
  if (d.azTel !== undefined) pairs.push(['az_tel', ss(d.azTel)]);
  if (d.azCel !== undefined) pairs.push(['az_cel', ss(d.azCel)]);
  if (d.azEmail !== undefined) pairs.push(['az_email', ss(d.azEmail)]);
  if (d.azIndirizzo !== undefined) pairs.push(['az_indirizzo', ss(d.azIndirizzo)]);
  if (d.azCapCitta !== undefined) pairs.push(['az_cap_citta', ss(d.azCapCitta)]);
  if (d.azPiva !== undefined) pairs.push(['az_piva', ss(d.azPiva)]);
  if (d.azCertificazione !== undefined) pairs.push(['az_certificazione', ss(d.azCertificazione)]);
  if (d.azNcert !== undefined) pairs.push(['az_ncert', ss(d.azNcert)]);
  if (d.bollaDichiarazione !== undefined) pairs.push(['bolla_dichiarazione', ss(d.bollaDichiarazione)]);
  for (const [k, v] of pairs) {
    await pool.execute('INSERT INTO maioli_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [k, v]);
  }
}

// ─────────────────────────── Operai (manodopera) ───────────────────────────
export interface Operaio { id: number; nome: string; cognome: string; settore: string; foto: string | null; attivo: number; }

export async function listOperai(settore?: string, soloAttivi = true): Promise<Operaio[]> {
  const cond: string[] = [];
  const params: string[] = [];
  if (soloAttivi) cond.push('attivo=1');
  if (settore && settore !== 'entrambi') { cond.push("(settore=? OR settore='entrambi')"); params.push(sanitizeSettore(settore)); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const [rows] = (await pool.execute(
    `SELECT id, nome, cognome, settore, foto, attivo FROM maioli_operai ${where} ORDER BY nome ASC, cognome ASC`, params,
  )) as [Operaio[], unknown];
  return rows;
}
export async function createOperaio(d: Partial<Operaio>): Promise<{ id: number }> {
  const [r] = (await pool.execute(
    'INSERT INTO maioli_operai (nome, cognome, settore, foto, attivo) VALUES (?, ?, ?, ?, ?)',
    [d.nome ?? '', d.cognome ?? '', sanitizeSettore(d.settore), d.foto ?? null, d.attivo === 0 ? 0 : 1],
  )) as [{ insertId: number }, unknown];
  return { id: r.insertId };
}
export async function updateOperaio(id: number, d: Partial<Operaio>): Promise<boolean> {
  const [r] = (await pool.execute(
    'UPDATE maioli_operai SET nome=?, cognome=?, settore=?, foto=?, attivo=? WHERE id=?',
    [d.nome ?? '', d.cognome ?? '', sanitizeSettore(d.settore), d.foto ?? null, d.attivo === 0 ? 0 : 1, id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}
export async function deleteOperaio(id: number): Promise<boolean> {
  const [r] = (await pool.execute('DELETE FROM maioli_operai WHERE id=?', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// ─────────────────────── Foto su disco (SSD) ───────────────────────
// Le foto delle bolle vengono salvate come file (JPEG) su una cartella
// configurabile (idealmente l'SSD collegato al Raspberry) invece che come
// base64 nel DB. Nel DB (colonna maioli_bolle_foto.img) salviamo solo il
// percorso relativo servito dalla API.
export const UPLOAD_DIR = process.env.MAIOLI_UPLOAD_DIR
  || path.resolve(process.cwd(), 'uploads/maioli');
// Prefisso con cui la FE richiede le foto (passa per nginx → /api/maioli/foto)
const FOTO_URL_PREFIX = '/api/configuratori/maioli/foto';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Salva una dataURL/base64 come file e ritorna l'URL relativo da salvare in DB.
export function saveFotoFile(dataUrl: string): string {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!m) throw new Error('Formato immagine non valido');
  const mime = m[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 25 * 1024 * 1024) throw new Error('Immagine troppo grande');
  const year = String(new Date().getFullYear());
  const dir = path.join(UPLOAD_DIR, year);
  ensureDir(dir);
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `${FOTO_URL_PREFIX}/${year}/${name}`;
}

// Risolve un URL foto (come salvato in DB) nel path su disco, in sicurezza.
export function resolveFotoPath(year: string, name: string): string | null {
  if (!/^\d{4}$/.test(year)) return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(name) || name.includes('..')) return null;
  const root = path.resolve(UPLOAD_DIR);
  const abs = path.resolve(root, year, name);
  // difesa anti path-traversal: deve restare dentro UPLOAD_DIR
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  return fs.existsSync(abs) ? abs : null;
}

// Cancella i file foto non più referenziati da nessuna bolla (best-effort).
async function deleteOrphanFotoFiles(urls: string[]): Promise<void> {
  for (const url of urls) {
    if (!url || !url.startsWith(FOTO_URL_PREFIX)) continue; // ignora base64 legacy
    try {
      const [rows] = (await pool.execute(
        'SELECT COUNT(*) AS n FROM maioli_bolle_foto WHERE img = ?', [url],
      )) as [{ n: number }[], unknown];
      if (Number(rows[0]?.n ?? 0) > 0) continue; // ancora usata
      const rel = url.slice(FOTO_URL_PREFIX.length).replace(/^\/+/, '');
      const [year, name] = rel.split('/');
      const p = resolveFotoPath(year ?? '', name ?? '');
      if (p) fs.unlinkSync(p);
    } catch { /* best-effort, ignora */ }
  }
}

// LIMIT come intero validato (mysql2 execute non lega bene LIMIT ?)
const lim = (n: number): number => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 && v <= 5000 ? v : 50;
};

// ─────────────────────────── Tipi ───────────────────────────
export interface Cliente {
  id: number;
  nome: string;
  telefono: string;
  email: string;
  indirizzo: string;
  condominio: string;
  amministratore: string;
  note: string | null;
  n_sospeso?: number;
  n_dafatturare?: number;
  n_sopralluoghi?: number;
}

// colonne cliente + conteggio bolle per stato (per la sezione Clienti).
// I sopralluoghi hanno un conteggio a parte e NON entrano in sospeso/da fatturare.
const CLI_COLS = `c.*,
  (SELECT COUNT(*) FROM maioli_bolle b WHERE b.cliente_id=c.id AND b.deleted_at IS NULL AND b.sopralluogo=0 AND b.consegnata_at IS NULL) AS n_sospeso,
  (SELECT COUNT(*) FROM maioli_bolle b WHERE b.cliente_id=c.id AND b.deleted_at IS NULL AND b.sopralluogo=0 AND b.consegnata_at IS NOT NULL) AS n_dafatturare,
  (SELECT COUNT(*) FROM maioli_bolle b WHERE b.cliente_id=c.id AND b.deleted_at IS NULL AND b.sopralluogo=1) AS n_sopralluoghi`;

export interface ListinoItem {
  id: number;
  marca: string;
  codice: string;
  descrizione: string;
  um: string;
  prezzo: number;
  ricarico: number;   // ricarico azienda % (livello marca, da JOIN)
  sconto: number;     // sconto installatore % (livello marca, da JOIN)
  categoria: string;
  moduli: number;
  attivo: number;
  settore: string;    // elettrico/idraulico/entrambi (filtra l'autocomplete materiali)
  keywords?: string;  // parole chiave della categoria (da JOIN cat_keywords, per la ricerca)
}

export interface Marca {
  marca: string;
  sconto: number;
  ricarico: number;
}

export interface RigaInput {
  qta: number;
  codice: string;
  marca?: string | null;
  descrizione: string;
  prezzo: number;
  prezzo_listino?: number | null; // prezzo dal listino quando aggiunto (per Segnalazioni)
  listino_id?: number | null;
}

export interface ManoInput {
  operaio: string;
  ore: number;
  tariffa: number;
}

export interface BollaInput {
  cliente_id?: number | null;
  cliente: string;
  riferimento?: string;
  telefono?: string;
  email?: string;
  indirizzo?: string;
  condominio?: string;
  amministratore?: string;
  preventivo?: string;
  data_chiamata?: string | null;
  data_intervento?: string | null;
  data_consegna?: string | null;
  richiesta?: string;
  difetti?: string;
  iva?: number;
  imponibile?: number;
  totale?: number;
  materiali?: RigaInput[];
  manodopera?: ManoInput[];
  foto?: string[];
  firma_tecnico?: string | null;
  firma_cliente?: string | null;
  lavoro_incompleto?: number;
  da_completare?: string | null;
  costo_chiamata?: number;
  sopralluogo?: number;
  // se true, aggiorna anche l'anagrafica cliente con questi dati
  salvaCliente?: boolean;
}

// ─────────────────────────── Clienti ───────────────────────────
export async function searchClienti(q: string, limit = 20): Promise<Cliente[]> {
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    const [rows] = await pool.execute(
      `SELECT ${CLI_COLS} FROM maioli_clienti c
       WHERE c.nome LIKE ? OR c.indirizzo LIKE ? OR c.telefono LIKE ?
       ORDER BY c.nome ASC LIMIT ${lim(limit)}`,
      [like, like, like],
    );
    return rows as Cliente[];
  }
  const [rows] = await pool.execute(
    `SELECT ${CLI_COLS} FROM maioli_clienti c ORDER BY c.updated_at DESC LIMIT ${lim(limit)}`,
  );
  return rows as Cliente[];
}

// riferimenti distinti già usati per un cliente (autocomplete nel campo Riferimento)
export async function listRiferimenti(clienteId: number, q: string, limit = 10): Promise<string[]> {
  const params: (string | number)[] = [clienteId];
  let where = "cliente_id = ? AND riferimento <> ''";
  if (q && q.trim()) { where += ' AND riferimento LIKE ?'; params.push(`%${q.trim()}%`); }
  const [rows] = (await pool.execute(
    `SELECT DISTINCT riferimento FROM maioli_bolle WHERE ${where} ORDER BY riferimento ASC LIMIT ${lim(limit)}`,
    params,
  )) as [{ riferimento: string }[], unknown];
  return rows.map(r => r.riferimento);
}

export async function getCliente(id: number): Promise<Cliente | null> {
  const [rows] = (await pool.execute(
    'SELECT * FROM maioli_clienti WHERE id = ? LIMIT 1',
    [id],
  )) as [Cliente[], unknown];
  return rows[0] ?? null;
}

export async function createCliente(d: Partial<Cliente>): Promise<{ id: number }> {
  const [r] = (await pool.execute(
    `INSERT INTO maioli_clienti (nome, telefono, email, indirizzo, condominio, amministratore, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [(d.nome ?? '').toUpperCase(), d.telefono ?? '', d.email ?? '', d.indirizzo ?? '', d.condominio ?? '', d.amministratore ?? '', d.note ?? null],
  )) as [{ insertId: number }, unknown];
  return { id: r.insertId };
}

export async function updateCliente(id: number, d: Partial<Cliente>): Promise<boolean> {
  const [r] = (await pool.execute(
    `UPDATE maioli_clienti SET nome=?, telefono=?, email=?, indirizzo=?, condominio=?, amministratore=?, note=?
     WHERE id=?`,
    [(d.nome ?? '').toUpperCase(), d.telefono ?? '', d.email ?? '', d.indirizzo ?? '', d.condominio ?? '', d.amministratore ?? '', d.note ?? null, id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

export async function deleteCliente(id: number): Promise<boolean> {
  const [r] = (await pool.execute('DELETE FROM maioli_clienti WHERE id=?', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// Upsert cliente dentro una transazione; ritorna l'id del cliente (o null)
async function upsertClienteTx(conn: PoolConnection, b: BollaInput): Promise<number | null> {
  const dati = {
    nome: (b.cliente || '').toUpperCase(),
    telefono: b.telefono ?? '',
    email: b.email ?? '',
    indirizzo: b.indirizzo ?? '',
    condominio: b.condominio ?? '',
    amministratore: b.amministratore ?? '',
  };
  if (b.cliente_id) {
    await conn.execute(
      `UPDATE maioli_clienti SET nome=?, telefono=?, email=?, indirizzo=?, condominio=?, amministratore=? WHERE id=?`,
      [dati.nome, dati.telefono, dati.email, dati.indirizzo, dati.condominio, dati.amministratore, b.cliente_id],
    );
    return b.cliente_id;
  }
  if (!dati.nome.trim()) return null;
  // anti-duplicati: se esiste già un cliente con lo stesso nome (anche se non è
  // stato selezionato dalla lista), riusalo e aggiornane i dati invece di crearne
  // un altro uguale.
  const [found] = (await conn.execute(
    'SELECT id FROM maioli_clienti WHERE TRIM(nome) = TRIM(?) ORDER BY id ASC LIMIT 1',
    [dati.nome],
  )) as [{ id: number }[], unknown];
  if (found[0]) {
    await conn.execute(
      `UPDATE maioli_clienti SET nome=?, telefono=?, email=?, indirizzo=?, condominio=?, amministratore=? WHERE id=?`,
      [dati.nome.trim(), dati.telefono, dati.email, dati.indirizzo, dati.condominio, dati.amministratore, found[0].id],
    );
    return found[0].id;
  }
  const [r] = (await conn.execute(
    `INSERT INTO maioli_clienti (nome, telefono, email, indirizzo, condominio, amministratore)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [dati.nome.trim(), dati.telefono, dati.email, dati.indirizzo, dati.condominio, dati.amministratore],
  )) as [{ insertId: number }, unknown];
  return r.insertId;
}

// ─────────────────────────── Bolle ───────────────────────────
export interface BollaSummary {
  id: number;
  numero: string | null;
  cliente: string;
  riferimento?: string | null;
  indirizzo: string;
  data_intervento: string | null;
  totale: number;
  updated_at: string;
  deleted_at?: string | null;
  consegnata_at?: string | null;
  n_foto?: number;
  lavoro_incompleto?: number;
  settore?: string;
  sopralluogo?: number;
  fatturata_at?: string | null;
  bloccata?: number;
  bloccata_by?: string | null;
  n_senza_prezzo?: number;  // righe con articolo ma prezzo 0/vuoto (🔴)
  n_prezzo_mod?: number;    // righe col prezzo cambiato dal listino (🟡)
}

const SUMMARY_COLS = `id, numero, cliente, riferimento, indirizzo, data_intervento, totale, updated_at, deleted_at, consegnata_at, fatturata_at, bloccata, bloccata_by, lavoro_incompleto, settore, sopralluogo,
  (SELECT COUNT(*) FROM maioli_bolle_foto f WHERE f.bolla_id = maioli_bolle.id) AS n_foto,
  (SELECT COUNT(*) FROM maioli_bolle_righe r WHERE r.bolla_id = maioli_bolle.id AND (TRIM(r.descrizione) <> '' OR TRIM(r.codice) <> '') AND (r.prezzo IS NULL OR r.prezzo = 0)) AS n_senza_prezzo,
  (SELECT COUNT(*) FROM maioli_bolle_righe r WHERE r.bolla_id = maioli_bolle.id AND r.listino_id IS NOT NULL AND r.prezzo_listino IS NOT NULL AND ABS(r.prezzo - r.prezzo_listino) > 0.005) AS n_prezzo_mod`;

export async function listBolle(q: string, stato = 'sospeso', settore?: string, limit = 50): Promise<BollaSummary[]> {
  const cond: string[] = ['deleted_at IS NULL'];
  const params: string[] = [];
  // sospeso = non consegnata; consegnate = "Da fatturare"; fatturate = chiuse;
  // sopralluoghi = flag sopralluogo (vivono SOLO nella loro categoria, esclusi
  // dagli altri stati perché di solito non si fatturano).
  if (stato === 'sopralluoghi') cond.push('sopralluogo = 1');
  else if (stato === 'fatturate') cond.push('fatturata_at IS NOT NULL');
  else {
    // In sospeso / Da fatturare: comunque NON ancora fatturate e non sopralluoghi
    cond.push('fatturata_at IS NULL');
    cond.push('sopralluogo = 0');
    cond.push(stato === 'consegnate' ? 'consegnata_at IS NOT NULL' : 'consegnata_at IS NULL');
  }
  // filtro ⚡/💧: mostra le bolle del reparto + quelle "entrambi" (amministrazione)
  if (settore && settore !== 'entrambi') { cond.push("(settore = ? OR settore = 'entrambi')"); params.push(settore); }
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    cond.push('(cliente LIKE ? OR riferimento LIKE ? OR numero LIKE ? OR indirizzo LIKE ?)');
    params.push(like, like, like, like);
  }
  const order = stato === 'fatturate' ? 'fatturata_at DESC, id DESC'
    : stato === 'consegnate' ? 'consegnata_at DESC, id DESC'
    : stato === 'sopralluoghi' ? 'updated_at DESC, id DESC'
    : 'anno ASC, progressivo ASC, id ASC';
  const [rows] = await pool.execute(
    `SELECT ${SUMMARY_COLS} FROM maioli_bolle WHERE ${cond.join(' AND ')} ORDER BY ${order} LIMIT ${lim(limit)}`,
    params,
  );
  return rows as BollaSummary[];
}

// Segnalazioni: bolle (non cestinate) con prezzi mancanti o cambiati dal listino.
export async function listSegnalazioni(q: string, limit = 200): Promise<BollaSummary[]> {
  const cond: string[] = ['deleted_at IS NULL'];
  const params: string[] = [];
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    cond.push('(cliente LIKE ? OR riferimento LIKE ? OR numero LIKE ?)');
    params.push(like, like, like);
  }
  const [rows] = await pool.execute(
    `SELECT ${SUMMARY_COLS} FROM maioli_bolle WHERE ${cond.join(' AND ')}
     HAVING n_senza_prezzo > 0 OR n_prezzo_mod > 0
     ORDER BY n_senza_prezzo DESC, n_prezzo_mod DESC, updated_at DESC LIMIT ${lim(limit)}`,
    params,
  );
  return rows as BollaSummary[];
}

// settore + blocco di una bolla (per controllare chi può modificarla)
export async function bollaGuard(id: number): Promise<{ settore: string | null; bloccata: number } | null> {
  const [rows] = (await pool.execute('SELECT settore, bloccata FROM maioli_bolle WHERE id=? LIMIT 1', [id])) as [{ settore: string; bloccata: number }[], unknown];
  return rows[0] ? { settore: rows[0].settore ?? null, bloccata: Number(rows[0].bloccata) || 0 } : null;
}

// Sposta in "Fatturate" (fatturata=true) o indietro a "Da fatturare" (false).
export async function setFatturata(id: number, fatturata: boolean): Promise<boolean> {
  const [r] = (await pool.execute(
    fatturata ? 'UPDATE maioli_bolle SET fatturata_at=NOW() WHERE id=? AND deleted_at IS NULL'
              : 'UPDATE maioli_bolle SET fatturata_at=NULL WHERE id=? AND deleted_at IS NULL',
    [id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// Blocco fatturazione: solo amministrazione/admin potranno poi modificarla.
export async function setBloccata(id: number, bloccata: boolean, user: string): Promise<boolean> {
  const [r] = (await pool.execute(
    'UPDATE maioli_bolle SET bloccata=?, bloccata_by=? WHERE id=? AND deleted_at IS NULL',
    [bloccata ? 1 : 0, bloccata ? user : null, id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// bolle nel cestino (soft-deleted); purga prima quelle oltre i 30 giorni
export async function listBolleCancellate(q: string, limit = 100): Promise<BollaSummary[]> {
  // auto-purge oltre i 30 giorni: raccogli le foto da ripulire su disco, poi elimina
  const [expiredFoto] = (await pool.execute(
    `SELECT f.img FROM maioli_bolle_foto f
     JOIN maioli_bolle b ON b.id = f.bolla_id
     WHERE b.deleted_at IS NOT NULL AND b.deleted_at < (NOW() - INTERVAL 30 DAY)`,
  )) as [{ img: string }[], unknown];
  await pool.execute('DELETE FROM maioli_bolle WHERE deleted_at IS NOT NULL AND deleted_at < (NOW() - INTERVAL 30 DAY)');
  if (expiredFoto.length) await deleteOrphanFotoFiles(expiredFoto.map(f => f.img));
  const cond: string[] = ['deleted_at IS NOT NULL'];
  const params: string[] = [];
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    cond.push('(cliente LIKE ? OR numero LIKE ? OR indirizzo LIKE ?)');
    params.push(like, like, like);
  }
  const [rows] = await pool.execute(
    `SELECT ${SUMMARY_COLS} FROM maioli_bolle WHERE ${cond.join(' AND ')} ORDER BY deleted_at DESC LIMIT ${lim(limit)}`,
    params,
  );
  return rows as BollaSummary[];
}

export async function getBolla(id: number): Promise<Record<string, unknown> | null> {
  const [rows] = (await pool.execute('SELECT * FROM maioli_bolle WHERE id=? LIMIT 1', [id])) as [Record<string, unknown>[], unknown];
  const bolla = rows[0];
  if (!bolla) return null;
  const [righe] = await pool.execute('SELECT * FROM maioli_bolle_righe WHERE bolla_id=? ORDER BY ordine ASC, id ASC', [id]);
  const [mano] = await pool.execute('SELECT * FROM maioli_bolle_manodopera WHERE bolla_id=? ORDER BY id ASC', [id]);
  const [foto] = (await pool.execute('SELECT img FROM maioli_bolle_foto WHERE bolla_id=? ORDER BY ordine ASC, id ASC', [id])) as [{ img: string }[], unknown];
  return { ...bolla, materiali: righe, manodopera: mano, foto: foto.map(f => f.img) };
}

async function nextNumero(conn: PoolConnection): Promise<{ numero: string; anno: number; progressivo: number }> {
  const anno = new Date().getFullYear();
  // Incremento ATOMICO del contatore per anno: la riga viene lockata per la
  // durata della transazione, quindi due salvataggi contemporanei ottengono
  // numeri diversi (niente doppioni). LAST_INSERT_ID() riporta il valore nuovo.
  await conn.execute(
    `INSERT INTO maioli_contatori (anno, progressivo) VALUES (?, LAST_INSERT_ID(1))
     ON DUPLICATE KEY UPDATE progressivo = LAST_INSERT_ID(progressivo + 1)`,
    [anno],
  );
  const [r] = (await conn.execute('SELECT LAST_INSERT_ID() AS p')) as [{ p: number }[], unknown];
  const progressivo = Number(r[0].p);
  const numero = `${anno}/${String(progressivo).padStart(4, '0')}`;
  return { numero, anno, progressivo };
}

async function writeRighe(conn: PoolConnection, bollaId: number, b: BollaInput): Promise<void> {
  await conn.execute('DELETE FROM maioli_bolle_righe WHERE bolla_id=?', [bollaId]);
  await conn.execute('DELETE FROM maioli_bolle_manodopera WHERE bolla_id=?', [bollaId]);
  await conn.execute('DELETE FROM maioli_bolle_foto WHERE bolla_id=?', [bollaId]);
  const mats = (b.materiali ?? []).filter(m => (m.descrizione && m.descrizione.trim()) || m.qta || m.prezzo);
  let ord = 0;
  for (const m of mats) {
    await conn.execute(
      `INSERT INTO maioli_bolle_righe (bolla_id, ordine, qta, codice, marca, descrizione, prezzo, prezzo_listino, listino_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [bollaId, ord++, m.qta || 0, m.codice ?? '', m.marca ?? '', m.descrizione ?? '', m.prezzo || 0,
        m.prezzo_listino != null ? m.prezzo_listino : null, m.listino_id ?? null],
    );
  }
  const mano = (b.manodopera ?? []).filter(x => x.operaio && (x.ore || x.tariffa));
  for (const x of mano) {
    await conn.execute(
      `INSERT INTO maioli_bolle_manodopera (bolla_id, operaio, ore, tariffa) VALUES (?, ?, ?, ?)`,
      [bollaId, x.operaio, x.ore || 0, x.tariffa || 0],
    );
  }
  const foto = (b.foto ?? []).filter(Boolean);
  let fo = 0;
  for (const img of foto) {
    await conn.execute(
      `INSERT INTO maioli_bolle_foto (bolla_id, ordine, img) VALUES (?, ?, ?)`,
      [bollaId, fo++, img],
    );
  }
}

// ─────── Gestione articoli registrati (admin): righe a mano o senza prezzo ───────
export interface ArticoloRiga {
  id: number; bolla_id: number; numero: string | null; cliente: string; settore?: string;
  data_intervento: string | null; qta: number; codice: string; marca: string | null;
  descrizione: string; prezzo: number; prezzo_listino: number | null; listino_id: number | null;
}

export async function listArticoliDaSistemare(q: string, limit = 300): Promise<ArticoloRiga[]> {
  const cond: string[] = [
    'b.deleted_at IS NULL',
    "(TRIM(r.descrizione) <> '' OR TRIM(r.codice) <> '')",       // riga con contenuto
    '(r.listino_id IS NULL OR r.prezzo IS NULL OR r.prezzo = 0)', // a mano OPPURE senza prezzo
  ];
  const params: string[] = [];
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    cond.push('(b.cliente LIKE ? OR b.numero LIKE ? OR r.descrizione LIKE ? OR r.codice LIKE ?)');
    params.push(like, like, like, like);
  }
  const [rows] = await pool.execute(
    `SELECT r.id, r.bolla_id, r.qta, r.codice, r.marca, r.descrizione, r.prezzo, r.prezzo_listino, r.listino_id,
            b.numero, b.cliente, b.settore, b.data_intervento
     FROM maioli_bolle_righe r JOIN maioli_bolle b ON b.id = r.bolla_id
     WHERE ${cond.join(' AND ')}
     ORDER BY (r.prezzo IS NULL OR r.prezzo = 0) DESC, b.id DESC, r.ordine ASC LIMIT ${lim(limit)}`,
    params,
  );
  return rows as ArticoloRiga[];
}

// ricalcola imponibile/totale della bolla dopo una modifica (stessa logica della FE)
async function recomputeBollaTotale(conn: PoolConnection, bollaId: number): Promise<void> {
  const [[b]] = (await conn.execute('SELECT iva, costo_chiamata FROM maioli_bolle WHERE id=?', [bollaId])) as [{ iva: number; costo_chiamata: number }[], unknown];
  if (!b) return;
  const [righe] = (await conn.execute('SELECT qta, codice, descrizione, prezzo FROM maioli_bolle_righe WHERE bolla_id=?', [bollaId])) as [{ qta: number; codice: string; descrizione: string; prezzo: number }[], unknown];
  const [mano] = (await conn.execute('SELECT ore, tariffa FROM maioli_bolle_manodopera WHERE bolla_id=?', [bollaId])) as [{ ore: number; tariffa: number }[], unknown];
  const imp = await getImpostazioni();
  const chiamata = Number(b.costo_chiamata) ? imp.costoChiamata : 0;
  const manod = chiamata + mano.reduce((s, m) => s + (Number(m.ore) || 0) * (Number(m.tariffa) || 0), 0);
  const materiali = righe.reduce((s, r) => {
    const q = Number(r.qta) || 0;
    const content = !!((r.descrizione && r.descrizione.trim()) || (r.codice && r.codice.trim()) || Number(r.prezzo));
    const qe = q > 0 ? q : (content ? 1 : 0);
    return s + qe * (Number(r.prezzo) || 0);
  }, 0);
  const imponibile = manod + materiali;
  const totale = imponibile * (1 + (Number(b.iva) || 0) / 100);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  await conn.execute('UPDATE maioli_bolle SET imponibile=?, totale=? WHERE id=?', [r2(imponibile), r2(totale), bollaId]);
}

// aggiorna una singola riga (dalla gestione articoli) e ricalcola il totale della bolla
export async function updateRiga(rigaId: number, p: Partial<RigaInput>): Promise<boolean> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = (await conn.execute('SELECT bolla_id FROM maioli_bolle_righe WHERE id=? FOR UPDATE', [rigaId])) as [{ bolla_id: number }[], unknown];
    if (!rows[0]) { await conn.rollback(); return false; }
    await conn.execute(
      'UPDATE maioli_bolle_righe SET qta=?, codice=?, marca=?, descrizione=?, prezzo=?, prezzo_listino=?, listino_id=? WHERE id=?',
      [p.qta ?? 0, p.codice ?? '', p.marca ?? '', p.descrizione ?? '', p.prezzo ?? 0,
        p.prezzo_listino != null ? p.prezzo_listino : null, p.listino_id ?? null, rigaId],
    );
    await recomputeBollaTotale(conn, rows[0].bolla_id);
    await conn.commit();
    return true;
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

export async function createBolla(b: BollaInput, settore = 'entrambi'): Promise<{ id: number; numero: string }> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const clienteId = await upsertClienteTx(conn, b);
    const { numero, anno, progressivo } = await nextNumero(conn);
    const [r] = (await conn.execute(
      `INSERT INTO maioli_bolle
       (numero, anno, progressivo, cliente_id, cliente, riferimento, telefono, email, indirizzo, condominio, amministratore, preventivo, data_chiamata, data_intervento, data_consegna, richiesta, difetti, iva, imponibile, totale, firma_tecnico, firma_cliente, lavoro_incompleto, da_completare, costo_chiamata, settore, sopralluogo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [numero, anno, progressivo, clienteId, b.cliente, b.riferimento ?? '', b.telefono ?? '', b.email ?? '', b.indirizzo ?? '',
       b.condominio ?? '', b.amministratore ?? '', b.preventivo ?? '', b.data_chiamata || null, b.data_intervento || null,
       b.data_consegna || null, b.richiesta ?? '', b.difetti ?? '', b.iva ?? 0, b.imponibile ?? 0, b.totale ?? 0,
       b.firma_tecnico ?? null, b.firma_cliente ?? null, b.lavoro_incompleto ? 1 : 0, b.da_completare ?? null, b.costo_chiamata ? 1 : 0,
       sanitizeSettore(settore), b.sopralluogo ? 1 : 0],
    )) as [{ insertId: number }, unknown];
    await writeRighe(conn, r.insertId, b);
    await conn.commit();
    return { id: r.insertId, numero };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function updateBolla(id: number, b: BollaInput): Promise<boolean> {
  const conn = await pool.getConnection();
  let oldFoto: string[] = [];
  try {
    await conn.beginTransaction();
    const [exist] = (await conn.execute('SELECT id FROM maioli_bolle WHERE id=? LIMIT 1', [id])) as [{ id: number }[], unknown];
    if (!exist[0]) { await conn.rollback(); return false; }
    const [prevFoto] = (await conn.execute('SELECT img FROM maioli_bolle_foto WHERE bolla_id=?', [id])) as [{ img: string }[], unknown];
    oldFoto = prevFoto.map(f => f.img);
    const clienteId = await upsertClienteTx(conn, b);
    await conn.execute(
      `UPDATE maioli_bolle SET cliente_id=?, cliente=?, riferimento=?, telefono=?, email=?, indirizzo=?, condominio=?, amministratore=?, preventivo=?, data_chiamata=?, data_intervento=?, data_consegna=?, richiesta=?, difetti=?, iva=?, imponibile=?, totale=?, firma_tecnico=?, firma_cliente=?, lavoro_incompleto=?, da_completare=?, costo_chiamata=?, sopralluogo=? WHERE id=?`,
      [clienteId, b.cliente, b.riferimento ?? '', b.telefono ?? '', b.email ?? '', b.indirizzo ?? '', b.condominio ?? '', b.amministratore ?? '',
       b.preventivo ?? '', b.data_chiamata || null, b.data_intervento || null, b.data_consegna || null, b.richiesta ?? '', b.difetti ?? '', b.iva ?? 0, b.imponibile ?? 0, b.totale ?? 0,
       b.firma_tecnico ?? null, b.firma_cliente ?? null, b.lavoro_incompleto ? 1 : 0, b.da_completare ?? null, b.costo_chiamata ? 1 : 0, b.sopralluogo ? 1 : 0, id],
    );
    await writeRighe(conn, id, b);
    await conn.commit();
    // pulizia file foto non più referenziati (dopo il commit)
    const newFoto = new Set((b.foto ?? []).filter(Boolean));
    await deleteOrphanFotoFiles(oldFoto.filter(u => !newFoto.has(u)));
    return true;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// soft-delete: sposta nel cestino
export async function deleteBolla(id: number): Promise<boolean> {
  const [r] = (await pool.execute('UPDATE maioli_bolle SET deleted_at = NOW() WHERE id=? AND deleted_at IS NULL', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}
export async function restoreBolla(id: number): Promise<boolean> {
  const [r] = (await pool.execute('UPDATE maioli_bolle SET deleted_at = NULL WHERE id=? AND deleted_at IS NOT NULL', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}
export async function purgeBolla(id: number): Promise<boolean> {
  const [foto] = (await pool.execute('SELECT img FROM maioli_bolle_foto WHERE bolla_id=?', [id])) as [{ img: string }[], unknown];
  const [r] = (await pool.execute('DELETE FROM maioli_bolle WHERE id=? AND deleted_at IS NOT NULL', [id])) as [{ affectedRows: number }, unknown];
  if (r.affectedRows > 0) await deleteOrphanFotoFiles(foto.map(f => f.img));
  return r.affectedRows > 0;
}
// contrassegna/annulla "consegnata"
export async function setConsegnata(id: number, consegnata: boolean): Promise<boolean> {
  const [r] = (await pool.execute(
    `UPDATE maioli_bolle SET consegnata_at = ${consegnata ? 'NOW()' : 'NULL'} WHERE id=?`, [id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// ─────────────── Lock bolla (modifica contemporanea) ───────────────
// Un lock è "attivo" se aggiornato negli ultimi 90 secondi (la FE manda un
// heartbeat ogni 30s mentre la bolla è in modifica); oltre, è considerato
// scaduto (pagina chiusa / telefono spento) e la bolla si libera da sola.
export async function lockBolla(id: number, user: string): Promise<{ ok: boolean; lockedBy?: string }> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = (await conn.execute(
      `SELECT editing_by, (editing_at IS NOT NULL AND editing_at > NOW() - INTERVAL 90 SECOND) AS active
       FROM maioli_bolle WHERE id=? FOR UPDATE`, [id],
    )) as [{ editing_by: string | null; active: number }[], unknown];
    if (!rows[0]) { await conn.rollback(); return { ok: true }; }
    const cur = rows[0];
    if (Number(cur.active) === 1 && cur.editing_by && cur.editing_by !== user) {
      await conn.commit();
      return { ok: false, lockedBy: cur.editing_by };
    }
    await conn.execute('UPDATE maioli_bolle SET editing_by=?, editing_at=NOW() WHERE id=?', [user, id]);
    await conn.commit();
    return { ok: true };
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

export async function unlockBolla(id: number, user: string): Promise<void> {
  await pool.execute('UPDATE maioli_bolle SET editing_by=NULL, editing_at=NULL WHERE id=? AND editing_by=?', [id, user]);
}

// ─────────────────────────── Listino ───────────────────────────
// Dizionario sinonimi (A): parola digitata (minuscolo) -> parole da cercare in più.
// Es. "scatola" trova anche "cassetta". Ampliabile liberamente.
// ─────────────── Sinonimi di ricerca (A) — ora su DB, gestibili da pagina ───────────────
export interface Sinonimo { parola: string; espansioni: string; }
let _sinCache: Record<string, string[]> | null = null;
async function loadSinonimiMap(): Promise<Record<string, string[]>> {
  if (_sinCache) return _sinCache;
  const map: Record<string, string[]> = {};
  try {
    const [rows] = await pool.execute('SELECT parola, espansioni FROM maioli_sinonimi');
    for (const r of rows as Sinonimo[]) {
      const key = String(r.parola ?? '').trim().toLowerCase();
      if (!key) continue;
      map[key] = String(r.espansioni ?? '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    }
  } catch { /* tabella non ancora migrata: nessun sinonimo */ }
  _sinCache = map;
  return map;
}
function invalidateSinonimi() { _sinCache = null; }

export async function listSinonimi(): Promise<Sinonimo[]> {
  const [rows] = await pool.execute('SELECT parola, espansioni FROM maioli_sinonimi ORDER BY parola ASC');
  return rows as Sinonimo[];
}
export async function setSinonimo(parola: string, espansioni: string): Promise<void> {
  const p = String(parola ?? '').trim().toLowerCase().slice(0, 80);
  if (!p) throw new Error('parola mancante');
  const e = String(espansioni ?? '').trim().slice(0, 255);
  await pool.execute(
    `INSERT INTO maioli_sinonimi (parola, espansioni) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE espansioni = VALUES(espansioni)`,
    [p, e],
  );
  invalidateSinonimi();
}
export async function delSinonimo(parola: string): Promise<void> {
  await pool.execute('DELETE FROM maioli_sinonimi WHERE parola = ?', [String(parola ?? '').trim().toLowerCase()]);
  invalidateSinonimi();
}

export async function listListino(q: string, marca: string, settore?: string, limit = 5000): Promise<ListinoItem[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q && q.trim()) {
    // ricerca a parole: ogni token (o un suo sinonimo) deve comparire in
    // codice/descrizione/categoria/parole-chiave-categoria (AND fra i token)
    const sinMap = await loadSinonimiMap();
    const tokens = q.trim().split(/\s+/).slice(0, 6);
    for (const tok of tokens) {
      const words = [tok, ...(sinMap[tok.toLowerCase()] ?? [])];
      const ors: string[] = [];
      for (const w of words) {
        const like = `%${w}%`;
        ors.push('l.codice LIKE ?', 'l.descrizione LIKE ?', 'l.categoria LIKE ?', 'ck.keywords LIKE ?');
        params.push(like, like, like, like);
      }
      where.push('(' + ors.join(' OR ') + ')');
    }
  }
  if (marca && marca.trim()) {
    where.push('l.marca = ?');
    params.push(marca.trim());
  }
  // filtro settore (per l'autocomplete materiali): mostra il settore dell'utente + "entrambi"
  if (settore && settore !== 'entrambi') {
    where.push("(l.settore = ? OR l.settore = 'entrambi')");
    params.push(sanitizeSettore(settore));
  }
  const sql = `SELECT l.id, l.marca, l.codice, l.descrizione, l.um, l.prezzo, l.categoria, l.moduli, l.attivo, l.settore,
      COALESCE(m.sconto, 0) AS sconto, COALESCE(m.ricarico, 0) AS ricarico, COALESCE(ck.keywords, '') AS keywords
    FROM maioli_listino l
    LEFT JOIN maioli_marche m ON m.marca = l.marca
    LEFT JOIN maioli_cat_keywords ck ON ck.marca = l.marca AND ck.categoria = l.categoria
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY l.marca ASC, l.categoria ASC, l.codice ASC, l.descrizione ASC LIMIT ${lim(limit)}`;
  const [rows] = await pool.execute(sql, params);
  return rows as ListinoItem[];
}

// ─────────────── Parole chiave per categoria (ricerca) ───────────────
export interface CatKeyword { marca: string; categoria: string; keywords: string; }
export async function listCatKeywords(): Promise<CatKeyword[]> {
  const [rows] = await pool.execute('SELECT marca, categoria, keywords FROM maioli_cat_keywords');
  return rows as CatKeyword[];
}
export async function setCatKeywords(marca: string, categoria: string, keywords: string): Promise<void> {
  await pool.execute(
    `INSERT INTO maioli_cat_keywords (marca, categoria, keywords) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE keywords = VALUES(keywords)`,
    [marca, categoria, String(keywords ?? '').slice(0, 255)],
  );
}

// ─────────────── Riallineamento bolle al listino ───────────────
// Ogni volta che il listino cambia (prezzo articolo o sconto/ricarico marca),
// TUTTE le bolle non cestinate vengono riallineate:
//  1) le righe collegate a un articolo di listino (listino_id) e NON modificate a
//     mano (prezzo ancora = prezzo_listino, o snapshot assente) prendono il nuovo
//     prezzo finale (listino - sconto installatore + ricarico azienda, per marca);
//     le righe con prezzo forzato a mano NON si toccano.
//  2) imponibile e totale di ogni bolla vengono ricalcolati.
export async function reapplyListinoAllBolle(): Promise<{ righe: number; bolle: number }> {
  const imp = await getImpostazioni();
  // 1) riprezza le righe collegate al listino (non quelle modificate a mano)
  const [r1] = (await pool.execute(
    `UPDATE maioli_bolle_righe r
       JOIN maioli_listino l ON l.id = r.listino_id
       LEFT JOIN maioli_marche m ON m.marca = l.marca
       JOIN maioli_bolle b ON b.id = r.bolla_id
     SET r.prezzo = ROUND(l.prezzo * (1 - COALESCE(m.sconto,0)/100) * (1 + COALESCE(m.ricarico,0)/100), 2),
         r.prezzo_listino = ROUND(l.prezzo * (1 - COALESCE(m.sconto,0)/100) * (1 + COALESCE(m.ricarico,0)/100), 2)
     WHERE r.listino_id IS NOT NULL AND b.deleted_at IS NULL
       AND (r.prezzo_listino IS NULL OR ABS(r.prezzo - r.prezzo_listino) < 0.005)`,
  )) as [{ affectedRows: number }, unknown];
  // 2a) ricalcola imponibile (manodopera + eventuale diritto di chiamata + materiali con qtaEff)
  await pool.execute(
    `UPDATE maioli_bolle b SET b.imponibile = ROUND(
        (CASE WHEN b.costo_chiamata=1 THEN ? ELSE 0 END)
        + COALESCE((SELECT SUM(x.ore*x.tariffa) FROM maioli_bolle_manodopera x WHERE x.bolla_id=b.id),0)
        + COALESCE((SELECT SUM(
             (CASE WHEN r.qta>0 THEN r.qta WHEN (TRIM(r.descrizione)<>'' OR TRIM(r.codice)<>'' OR r.prezzo<>0) THEN 1 ELSE 0 END) * r.prezzo
           ) FROM maioli_bolle_righe r WHERE r.bolla_id=b.id),0)
      , 2)
     WHERE b.deleted_at IS NULL`,
    [imp.costoChiamata],
  );
  // 2b) totale = imponibile + IVA
  const [r2] = (await pool.execute(
    `UPDATE maioli_bolle b SET b.totale = ROUND(b.imponibile * (1 + b.iva/100), 2) WHERE b.deleted_at IS NULL`,
  )) as [{ affectedRows: number }, unknown];
  return { righe: r1.affectedRows, bolle: r2.affectedRows };
}

// ─────────────── Marche (sconto installatore / ricarico azienda) ───────────────
export async function listMarche(): Promise<Marca[]> {
  const [rows] = await pool.execute('SELECT marca, sconto, ricarico FROM maioli_marche');
  return rows as Marca[];
}

export async function upsertMarca(marca: string, sconto: number, ricarico: number): Promise<void> {
  await pool.execute(
    `INSERT INTO maioli_marche (marca, sconto, ricarico) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE sconto = VALUES(sconto), ricarico = VALUES(ricarico)`,
    [marca, sconto, ricarico],
  );
}

export async function createListino(d: Partial<ListinoItem>): Promise<{ id: number }> {
  const [r] = (await pool.execute(
    `INSERT INTO maioli_listino (marca, codice, descrizione, um, prezzo, ricarico, attivo, settore)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.marca ?? 'Generico', d.codice ?? '', d.descrizione ?? '', d.um ?? '', d.prezzo ?? 0, d.ricarico ?? 0, d.attivo === 0 ? 0 : 1, sanitizeSettore(d.settore)],
  )) as [{ insertId: number }, unknown];
  return { id: r.insertId };
}

export async function updateListino(id: number, d: Partial<ListinoItem>): Promise<boolean> {
  const [r] = (await pool.execute(
    `UPDATE maioli_listino SET marca=?, codice=?, descrizione=?, um=?, prezzo=?, ricarico=?, attivo=?, settore=? WHERE id=?`,
    [d.marca ?? 'Generico', d.codice ?? '', d.descrizione ?? '', d.um ?? '', d.prezzo ?? 0, d.ricarico ?? 0, d.attivo === 0 ? 0 : 1, sanitizeSettore(d.settore), id],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

// Imposta il settore (reparto) di TUTTI gli articoli di una marca in un colpo.
export async function setMarcaSettore(marca: string, settore: string): Promise<number> {
  const [r] = (await pool.execute(
    'UPDATE maioli_listino SET settore=? WHERE marca=?',
    [sanitizeSettore(settore), marca],
  )) as [{ affectedRows: number }, unknown];
  return r.affectedRows;
}

export async function deleteListino(id: number): Promise<boolean> {
  const [r] = (await pool.execute('DELETE FROM maioli_listino WHERE id=?', [id])) as [{ affectedRows: number }, unknown];
  return r.affectedRows > 0;
}

export async function importListino(marca: string, items: Partial<ListinoItem>[]): Promise<{ inserted: number }> {
  if (!items.length) return { inserted: 0 };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let inserted = 0;
    for (const it of items) {
      await conn.execute(
        `INSERT INTO maioli_listino (marca, codice, descrizione, um, prezzo, ricarico, attivo)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [it.marca ?? marca ?? 'Generico', it.codice ?? '', it.descrizione ?? '', it.um ?? '', it.prezzo ?? 0, it.ricarico ?? 0],
      );
      inserted++;
    }
    await conn.commit();
    return { inserted };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// ─────────────────────── Rapportino ore ───────────────────────
export interface OreRigaIn { cliente_id?: number | null; cliente_nome?: string; ore?: number | string; }
export interface OreRigaOut { id: number; operaio_id: number; cliente_id: number | null; cliente_nome: string; ore: number; }

// Tutte le righe ore di un giorno (tutti gli operai). La FE le raggruppa per operaio.
export async function listOreGiorno(data: string): Promise<OreRigaOut[]> {
  const [rows] = (await pool.execute(
    `SELECT id, operaio_id, cliente_id, cliente_nome, ore
     FROM maioli_ore WHERE data = ? ORDER BY operaio_id ASC, id ASC`,
    [data],
  )) as [OreRigaOut[], unknown];
  return rows;
}

// Risolve il cliente da una riga: usa cliente_id se c'è, altrimenti cerca per nome
// (esatto, case-insensitive) e se non esiste lo crea col solo nome. Ritorna {id,nome}.
async function resolveClienteTx(conn: PoolConnection, r: OreRigaIn): Promise<{ id: number | null; nome: string }> {
  const nome = String(r.cliente_nome ?? '').trim().toUpperCase();
  if (r.cliente_id) {
    const [rows] = (await conn.execute('SELECT id, nome FROM maioli_clienti WHERE id=? LIMIT 1', [r.cliente_id])) as [{ id: number; nome: string }[], unknown];
    if (rows[0]) return { id: rows[0].id, nome: rows[0].nome };
  }
  if (!nome) return { id: null, nome: '' };
  const [found] = (await conn.execute('SELECT id, nome FROM maioli_clienti WHERE nome=? LIMIT 1', [nome])) as [{ id: number; nome: string }[], unknown];
  if (found[0]) return { id: found[0].id, nome: found[0].nome };
  const [ins] = (await conn.execute('INSERT INTO maioli_clienti (nome) VALUES (?)', [nome])) as [{ insertId: number }, unknown];
  return { id: ins.insertId, nome };
}

// Salva TUTTE le righe ore di un operaio per un giorno (full-replace, atomico).
// I nomi cliente scritti a mano che non esistono vengono creati (solo nome).
export async function saveOreOperaio(operaioId: number, data: string, righe: OreRigaIn[]): Promise<{ saved: number }> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM maioli_ore WHERE operaio_id=? AND data=?', [operaioId, data]);
    let saved = 0;
    for (const r of righe) {
      const ore = Math.max(0, Number(String(r.ore ?? 0).replace(',', '.')) || 0);
      const cli = await resolveClienteTx(conn, r);
      if (!cli.nome && ore <= 0) continue; // riga vuota: salta
      await conn.execute(
        'INSERT INTO maioli_ore (operaio_id, data, cliente_id, cliente_nome, ore) VALUES (?, ?, ?, ?, ?)',
        [operaioId, data, cli.id, cli.nome, ore],
      );
      saved++;
    }
    await conn.commit();
    return { saved };
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

// Riepilogo mensile: ore per operaio e per cliente nel mese 'YYYY-MM'.
export async function oreMese(mese: string): Promise<{ operaio_id: number; cliente_nome: string; ore: number }[]> {
  const [rows] = (await pool.execute(
    `SELECT operaio_id, cliente_nome, SUM(ore) AS ore
     FROM maioli_ore WHERE DATE_FORMAT(data, '%Y-%m') = ?
     GROUP BY operaio_id, cliente_nome ORDER BY operaio_id ASC, cliente_nome ASC`,
    [mese],
  )) as [{ operaio_id: number; cliente_nome: string; ore: number }[], unknown];
  return rows.map(r => ({ ...r, ore: Number(r.ore) }));
}
