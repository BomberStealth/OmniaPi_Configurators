import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { getOreGiorno, getOreMese, saveOreOperaio, fotoSrc } from '../store';
import type { Operaio, OreGiornoResp, OreMeseResp, OreRigaDb } from '../store';
import { n2, roundOre } from '../model';
import ClientePicker from '../components/ClientePicker';

interface DraftRiga { cliente_id: number | null; cliente_nome: string; ore: string; }

const COLORI = ['#2563EB', '#0891B2', '#ea580c', '#16a34a', '#7c3aed', '#db2777', '#ca8a04', '#0d9488'];
const nameOf = (o: Operaio) => `${o.nome}${o.cognome ? ' ' + o.cognome : ''}`.trim();
const initials = (o: Operaio) => `${o.nome[0] ?? ''}${o.cognome[0] ?? ''}`.toUpperCase() || '?';
const SETT_ICON: Record<string, string> = { elettrico: '⚡', idraulico: '💧', entrambi: '⚡💧' };
const fmtOre = (n: number) => (n ? String(n).replace('.', ',') : '0');

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtData = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const GIORNI = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
const giornoSett = (iso: string) => GIORNI[new Date(iso + 'T00:00:00').getDay()];
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const monthISO = () => todayISO().slice(0, 7);
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const addMonth = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const fmtMese = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${MESI[m - 1]} ${y}`; };

export default function Ore() {
  const [mode, setMode] = useState<'giorno' | 'mese'>('giorno');
  const [data, setData] = useState(todayISO());
  const [mese, setMese] = useState(monthISO());
  const [giorno, setGiorno] = useState<OreGiornoResp | null>(null);
  const [meseData, setMeseData] = useState<OreMeseResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftRiga[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiaOpen, setCopiaOpen] = useState(false);
  const [openMese, setOpenMese] = useState<Set<number>>(new Set());

  const loadGiorno = useCallback(async () => {
    setLoading(true);
    try { setGiorno(await getOreGiorno(data)); } catch { setGiorno(null); } finally { setLoading(false); }
  }, [data]);
  const loadMese = useCallback(async () => {
    setLoading(true);
    try { setMeseData(await getOreMese(mese)); } catch { setMeseData(null); } finally { setLoading(false); }
  }, [mese]);

  useEffect(() => { if (mode === 'giorno') loadGiorno(); }, [mode, loadGiorno]);
  useEffect(() => { if (mode === 'mese') loadMese(); }, [mode, loadMese]);
  // blocca lo scroll di sfondo mentre l'editor è aperto
  useEffect(() => {
    if (editing === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [editing]);

  const righeOf = useCallback((opId: number): OreRigaDb[] => (giorno?.righe ?? []).filter(r => r.operaio_id === opId), [giorno]);
  const totOf = (opId: number) => righeOf(opId).reduce((s, r) => s + n2(r.ore), 0);

  // tieni sempre UNA riga vuota in fondo (così "aggiungi" è automatico)
  const withTrailing = (rows: DraftRiga[]): DraftRiga[] => {
    const full = rows.filter(r => r.cliente_nome.trim() || r.ore.trim());
    return [...full, { cliente_id: null, cliente_nome: '', ore: '' }];
  };

  const openEditor = (opId: number) => {
    const rows = righeOf(opId).map(r => ({ cliente_id: r.cliente_id, cliente_nome: r.cliente_nome, ore: r.ore ? String(r.ore) : '' }));
    setDraft(withTrailing(rows)); setDirty(false); setCopiaOpen(false); setEditing(opId);
  };
  const closeEditor = () => {
    if (dirty && !window.confirm('Hai modifiche non salvate. Chiudere comunque?')) return;
    setEditing(null); setDraft([]); setDirty(false); setCopiaOpen(false);
  };

  const setRow = (i: number, patch: Partial<DraftRiga>) => { setDraft(d => withTrailing(d.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))); setDirty(true); };
  const delRow = (i: number) => { setDraft(d => withTrailing(d.filter((_, idx) => idx !== i))); setDirty(true); };
  const bumpOre = (i: number, delta: number) => { const next = Math.max(0, Math.round((n2(draft[i]?.ore) + delta) * 2) / 2); setRow(i, { ore: next ? String(next) : '' }); };

  const editingOperaio = giorno?.operai.find(o => o.id === editing) || null;
  const copiaCandidati = useMemo(() => {
    if (!editingOperaio || !giorno) return [];
    return giorno.operai.filter(o => o.id !== editingOperaio.id && o.settore === editingOperaio.settore && righeOf(o.id).length > 0);
  }, [editingOperaio, giorno, righeOf]);

  const copiaDa = (opId: number) => {
    const rows = righeOf(opId).map(r => ({ cliente_id: r.cliente_id, cliente_nome: r.cliente_nome, ore: r.ore ? String(r.ore) : '' }));
    const hasData = draft.some(r => r.cliente_nome.trim() || r.ore.trim());
    if (hasData && !window.confirm('Sostituire le righe attuali con quelle copiate?')) return;
    setDraft(withTrailing(rows)); setDirty(true); setCopiaOpen(false);
  };

  const salva = async () => {
    if (editing === null) return;
    const righe = draft.filter(r => r.cliente_nome.trim() || n2(r.ore) > 0)
      .map(r => ({ cliente_id: r.cliente_id, cliente_nome: r.cliente_nome.trim(), ore: roundOre(r.ore) }));
    setSaving(true);
    try { await saveOreOperaio(editing, data, righe); await loadGiorno(); setDirty(false); setEditing(null); setDraft([]); setCopiaOpen(false); }
    catch { alert('Salvataggio non riuscito. Controlla la connessione e riprova.'); }
    finally { setSaving(false); }
  };

  const draftTot = draft.reduce((s, r) => s + n2(r.ore), 0);

  return (
    <div className="card maioli-card maioli-ore">
      <div className="maioli-sec-title">
        Ore di lavoro
        <div className="ore-modeswitch">
          <button type="button" className={mode === 'giorno' ? 'on' : ''} onClick={() => setMode('giorno')}>📅 Giorno</button>
          <button type="button" className={mode === 'mese' ? 'on' : ''} onClick={() => setMode('mese')}>📊 Mese</button>
        </div>
      </div>

      {mode === 'giorno' ? (
        <>
          <div className="ore-nav">
            <button type="button" className="ore-nav-btn" onClick={() => setData(addDays(data, -1))} aria-label="Giorno precedente">◀</button>
            <div className="ore-nav-center">
              <div className="ore-nav-day">{giornoSett(data)}</div>
              <input type="date" className="ore-nav-date" value={data} onChange={e => setData(e.target.value || todayISO())} />
              {data !== todayISO() && <button type="button" className="ore-oggi" onClick={() => setData(todayISO())}>Torna a oggi</button>}
            </div>
            <button type="button" className="ore-nav-btn" onClick={() => setData(addDays(data, 1))} aria-label="Giorno successivo">▶</button>
          </div>
          <div className="ore-hint">Tocca il tuo nome per segnare le ore della giornata. Non serve fare la bolla: scrivi solo cliente e ore.</div>

          {loading ? <div className="maioli-empty">Caricamento…</div>
            : !giorno || giorno.operai.length === 0 ? <div className="maioli-empty">Nessun dipendente. L'amministratore li aggiunge in Account → Operai.</div>
            : (
              <div className="ore-grid">
                {giorno.operai.map((o, i) => {
                  const tot = totOf(o.id); const n = righeOf(o.id).length;
                  return (
                    <button type="button" key={o.id} className={`ore-tile${tot > 0 ? ' has' : ''}`} style={{ '--opc': COLORI[i % COLORI.length] } as React.CSSProperties} onClick={() => openEditor(o.id)}>
                      <span className="ore-tile-av">{o.foto ? <img src={fotoSrc(o.foto)} alt="" /> : <span>{initials(o)}</span>}</span>
                      <span className="ore-tile-name">{nameOf(o)} <span className="ore-tile-sett">{SETT_ICON[o.settore] || ''}</span></span>
                      <span className="ore-tile-tot">{tot > 0 ? <><b>{fmtOre(tot)}</b> h · {n} client{n === 1 ? 'e' : 'i'}</> : 'nessuna ora'}</span>
                    </button>
                  );
                })}
              </div>
            )}
        </>
      ) : (
        <>
          <div className="ore-nav">
            <button type="button" className="ore-nav-btn" onClick={() => setMese(addMonth(mese, -1))} aria-label="Mese precedente">◀</button>
            <div className="ore-nav-center"><div className="ore-nav-day">{fmtMese(mese)}</div></div>
            <button type="button" className="ore-nav-btn" onClick={() => setMese(addMonth(mese, 1))} aria-label="Mese successivo">▶</button>
          </div>
          <div className="ore-hint">Totale ore del mese per dipendente. Tocca un nome per il dettaglio per cliente. (Gli straordinari si calcolano a mano.)</div>
          {loading ? <div className="maioli-empty">Caricamento…</div>
            : !meseData || meseData.operai.length === 0 ? <div className="maioli-empty">Nessun dato.</div>
            : (
              <div className="ore-mese-list">
                {meseData.operai.map(o => {
                  const righe = (meseData.righe || []).filter(r => r.operaio_id === o.id);
                  const tot = righe.reduce((s, r) => s + n2(r.ore), 0);
                  const isOpen = openMese.has(o.id);
                  return (
                    <div className={`ore-mese-row${tot > 0 ? ' has' : ''}`} key={o.id}>
                      <button type="button" className="ore-mese-head" onClick={() => setOpenMese(p => { const s = new Set(p); s.has(o.id) ? s.delete(o.id) : s.add(o.id); return s; })}>
                        <span className="ore-mese-chev">{righe.length ? '▸' : ''}</span>
                        <span className="ore-mese-name">{nameOf(o)} <span className="ore-tile-sett">{SETT_ICON[o.settore] || ''}</span></span>
                        <span className="ore-mese-tot">{fmtOre(tot)} h</span>
                      </button>
                      {isOpen && righe.length > 0 && (
                        <div className="ore-mese-det">
                          {righe.map((r, k) => <div className="ore-mese-det-row" key={k}><span>{r.cliente_nome || '—'}</span><b>{fmtOre(n2(r.ore))} h</b></div>)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
        </>
      )}

      {/* ── Editor ore di un dipendente (overlay) ── */}
      {editing !== null && editingOperaio && createPortal((
        <div className="ore-ov" onClick={closeEditor}>
          <div className="ore-ov-box" onClick={e => e.stopPropagation()}>
            <div className="ore-ov-head">
              <div className="ore-ov-who">
                <span className="ore-tile-av sm">{editingOperaio.foto ? <img src={fotoSrc(editingOperaio.foto)} alt="" /> : <span>{initials(editingOperaio)}</span>}</span>
                <div><div className="ore-ov-name">{nameOf(editingOperaio)}</div><div className="ore-ov-date">{giornoSett(data)} {fmtData(data)}</div></div>
              </div>
              <button type="button" className="ore-ov-x" onClick={closeEditor} aria-label="Chiudi">✕</button>
            </div>

            {copiaCandidati.length > 0 && (
              <div className="ore-copia">
                <button type="button" className="ore-copia-btn" onClick={() => setCopiaOpen(o => !o)}>📋 Copia le ore da un collega</button>
                {copiaOpen && (
                  <div className="ore-copia-list">
                    {copiaCandidati.map(o => (
                      <button type="button" key={o.id} className="ore-copia-opt" onClick={() => copiaDa(o.id)}>
                        {nameOf(o)} <span className="ore-copia-tot">{fmtOre(totOf(o.id))} h</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="ore-rows">
              {draft.map((r, i) => {
                const empty = !r.cliente_nome.trim() && !r.ore.trim();
                return (
                  <div className={`ore-row${empty ? ' ore-row-empty' : ''}`} key={i}>
                    <div className="ore-row-cli">
                      <ClientePicker nome={r.cliente_nome} clienteId={r.cliente_id}
                        onNameChange={nm => setRow(i, { cliente_nome: nm, cliente_id: null })}
                        onSelect={c => setRow(i, { cliente_nome: c.nome, cliente_id: c.id })} />
                    </div>
                    <div className="ore-row-ore">
                      <button type="button" className="ore-step" onClick={() => bumpOre(i, -0.5)} aria-label="Meno mezz'ora">−</button>
                      <input type="number" step="0.5" min="0" inputMode="decimal" value={r.ore}
                        onChange={e => setRow(i, { ore: e.target.value })}
                        onBlur={e => { const v = roundOre(e.target.value); setRow(i, { ore: v ? String(v) : '' }); }}
                        placeholder="0" />
                      <span className="ore-step-lbl">h</span>
                      <button type="button" className="ore-step" onClick={() => bumpOre(i, 0.5)} aria-label="Più mezz'ora">+</button>
                      {!empty && <button type="button" className="ore-del" onClick={() => delRow(i)} aria-label="Elimina riga">🗑</button>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="ore-ov-foot">
              <div className="ore-ov-tot">Totale giornata: <b>{fmtOre(draftTot)} h</b></div>
              <button type="button" className="btn btn-primary ore-save" disabled={saving} onClick={salva}>{saving ? 'Salvo…' : '💾 Salva'}</button>
            </div>
          </div>
        </div>
      ), document.body)}
    </div>
  );
}
