import * as E from './engine.js';

const KEY = 'friday.v1';
const $ = (s) => document.querySelector(s);
const eur = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(E.round2(n || 0));
const eur0 = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const todayISO = () => { const d = new Date(); return E.toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const fmtData = (s) => { const { y, m, d } = E.parseISO(s); return `${d} ${MESI[m - 1].slice(0, 3)} ${y}`; };

const I = {
  oggi: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  piu: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  tasse: '<svg viewBox="0 0 24 24"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M9 12l2 2 4-4"/></svg>',
  imp: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.3 3h-4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

/* ---------- dati ---------- */
let S = null; // { app, version, params, movements, deadlines, demo }
let tab = 'oggi';
let filtro = 'mese';
let tipo = 'Spesa personale';

function load() { try { const r = localStorage.getItem(KEY); S = r ? JSON.parse(r) : null; } catch { S = null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Non riesco a salvare: spazio pieno o navigazione privata.'); } }
const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function ensure() { S.params = { ...E.DEFAULT_PARAMS, ...S.params, taxRates: { ...E.DEFAULT_PARAMS.taxRates, ...(S.params?.taxRates || {}) } }; S.movements ||= []; S.deadlines ||= []; }

function demoData() {
  const t = todayISO(); const a = E.firstOfMonth(t);
  const d = (n) => E.addDays(a, n);
  return {
    app: 'friday', version: 1, demo: true, params: { ...E.DEFAULT_PARAMS }, deadlines: [
      { id: 'x1', date: '', pay: E.toISO(E.parseISO(t).y + 1, 1, 31), desc: 'Esempio: acconto imposta', kind: 'Imposta', amount: 900, status: 'Previsto' },
    ],
    movements: [
      { id: 'e1', date: d(0), desc: 'Cliente di esempio', type: 'Incasso', status: 'Pagato', amount: 2000 },
      { id: 'e2', date: d(0), desc: 'Messo da parte (esempio)', type: 'Messo da parte', status: 'Pagato', amount: 464 },
      { id: 'e3', date: d(1), desc: 'Spesa di esempio', type: 'Spesa personale', status: 'Pagato', amount: 35 },
      { id: 'e4', date: d(2), desc: 'Affitto (esempio)', type: 'Spesa fissa', status: 'Previsto', amount: 500 },
    ],
  };
}

/* ---------- piccoli pezzi di interfaccia ---------- */
const PILL = {
  ok: ['ok', I.ok, 'TUTTO OK'], attenzione: ['attenzione', I.warn, 'ATTENZIONE'], superato: ['superato', I.warn, 'LIMITE SUPERATO'],
};
const pill = (st) => { const [c, ic, t] = PILL[st]; return `<span class="pill ${c}">${ic}${t}</span>`; };
const barra = (pct, st) => `<div class="bar ${st}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3200); }

/* ---------- schermata Oggi ---------- */
function viewOggi() {
  const t = todayISO(); const w = E.settimana(S, t); const b = E.budgetMese(S, t); const x = E.tasse(S, t);
  const pr = E.previsteMese(S, t); const r = E.ricaviAnno(S, E.parseISO(t).y);
  const wk = w.n === 0;
  const pctW = wk ? 0 : (w.resta / w.disponibili) * 100;
  let h = '';
  const al = [];
  if (!wk && w.stato === 'superato') al.push(['Hai superato il limite settimanale', `Sei sotto di ${eur(-w.resta)}. Stop alle spese di tutti i giorni finché non rientri.`]);
  if (b.stato === 'superato') al.push(['Budget del mese esaurito', `Hai speso ${eur(-b.resta)} più del budget. Questi soldi li togli ai mesi dopo.`]);
  if (x.inRosso && x.prossima) al.push([`Tasse: mancano ${eur(x.mancano)}`, `Scadenza ${fmtData(x.prossima)}. Hai da parte ${eur(x.messo)} su ${eur(x.importo)}.`]);
  if (r.pct >= 0.9) al.push(['Soglia 85.000 € vicina', `Hai incassato ${eur0(r.ricavi)} quest'anno. Parlane subito col commercialista.`]);
  al.forEach(([a, c]) => (h += `<div class="alert">${I.warn}<div>${a}<small>${c}</small></div></div>`));

  h += `<div class="card ${wk ? '' : w.stato}"><div class="label">Questa settimana puoi ancora spendere</div>`;
  if (wk) h += `<div class="big">${eur(w.limite)}</div><div class="sub">Le settimane partono dal ${fmtData(w.inizio)}.</div>`;
  else {
    h += `<div class="big">${eur(w.resta)}</div>${pill(w.stato)}${barra(pctW, w.stato)}
      <div class="sub">Limite ${eur(w.limite)} a settimana · speso questa settimana ${eur(w.spesiSettimana)} · quello che non spendi passa alla settimana dopo (${fmtData(w.inizio)} – ${fmtData(w.fine)}).</div>`;
  }
  h += '</div>';

  h += `<div class="card ${b.stato}"><div class="label">Budget personale del mese (si somma)</div>
    <div class="mid">${eur(b.resta)}</div>${pill(b.stato)}
    <div class="kv" style="margin-top:12px"><span>Disponibile finora</span><b>${eur(b.disponibili)}</b></div>
    <div class="kv"><span>Speso</span><b>${eur(b.spesi)}</b></div>
    ${pr.n ? `<div class="kv"><span>Ancora da pagare questo mese (fisse previste)</span><b>${eur(pr.totale)}</b></div>` : ''}</div>`;

  if (x.prossima) {
    const st = x.inRosso ? 'superato' : 'ok';
    h += `<div class="card ${x.inRosso ? 'superato' : ''}"><div class="label">Tasse · prossima scadenza ${fmtData(x.prossima)}</div>
      <div class="mid">${x.inRosso ? 'Mancano ' + eur(x.mancano) : 'Coperte, +' + eur(x.superfluo)}</div>
      ${x.inRosso ? '<span class="pill superato">' + I.warn + 'IN ROSSO</span>' : '<span class="pill ok">' + I.ok + 'COPERTE</span>'}
      ${barra(x.importo ? (x.messo / x.importo) * 100 : 100, st)}
      <div class="kv"><span>Da pagare</span><b>${eur(x.importo)}</b></div>
      <div class="kv"><span>Hai da parte</span><b>${eur(x.messo)}</b></div>
      ${x.inRosso ? `<div class="kv"><span>Da mettere da parte ogni mese</span><b>${eur(x.ogniMese)}</b></div><div class="kv"><span>Questo mese (con cuscinetto)</span><b>${eur(x.questoMese)}</b></div>` : ''}</div>`;
  } else {
    h += `<div class="note">Nessuna scadenza fiscale inserita. Aggiungile dal foglio o importa i tuoi dati dalle impostazioni.</div>`;
  }
  h += `<button class="btn" data-go="aggiungi">${'+'} Aggiungi movimento</button>`;
  h += `<div class="sub" style="text-align:center;margin-top:18px">Ogni tanto confronta il saldo con la carta: se non torna, cerca la riga che manca.</div>`;
  return h;
}

/* ---------- Aggiungi ---------- */
const TIPI = ['Spesa personale', 'Incasso', 'Spesa fissa', 'Spesa lavoro', 'Messo da parte'];
function viewAggiungi() {
  const t = todayISO();
  let h = `<div class="chips">${TIPI.map((x) => `<button class="chip ${x === tipo ? 'on' : ''}" data-tipo="${x}">${x}</button>`).join('')}</div>
  <form id="f" class="card" autocomplete="off">
    <label class="field"><span>Importo (€)</span><input class="amount" name="amount" inputmode="decimal" placeholder="0,00" required></label>
    <label class="field"><span>Descrizione</span><input name="desc" placeholder="${tipo === 'Incasso' ? 'Cliente' : tipo === 'Messo da parte' ? 'Tasse' : 'Cosa hai preso?'}"></label>
    <label class="field"><span>Data</span><input type="date" name="date" value="${t}" required></label>
    ${tipo === 'Spesa fissa' ? `<label class="field"><span>Stato</span><select name="status"><option>Pagato</option><option>Previsto</option></select></label>` : ''}
    <div id="anteprima"></div>
    <button class="btn" type="submit">Salva</button>
  </form>`;
  return h;
}
const num = (v) => { const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? NaN : n; };
function numFlex(v) { v = String(v).trim(); if (/^\d+\.\d{1,2}$/.test(v)) return parseFloat(v); return num(v); }

function anteprima() {
  const f = $('#f'); if (!f) return; const a = numFlex(f.amount.value); const box = $('#anteprima');
  if (!(a > 0)) { box.innerHTML = ''; return; }
  const t = todayISO();
  if (tipo === 'Incasso') {
    const q = E.daAccantonare(a, f.date.value || t, S.params);
    box.innerHTML = `<div class="note ok">${I.ok}<div>Dopo questo incasso devi mettere da parte <b>${eur(q)}</b> per tasse e INPS (${(E.quota(E.parseISO(f.date.value || t).y, S.params) * 100).toFixed(2).replace('.', ',')}%). Ti restano ${eur(a - q)}.</div></div>`;
  } else if (tipo === 'Spesa personale') {
    const w = E.settimana(S, t); const dopo = w.resta - a; const b = E.budgetMese(S, t);
    const cls = dopo < 0 ? 'rosso' : dopo < 0.2 * w.limite ? '' : 'ok';
    box.innerHTML = `<div class="note ${cls}">${dopo < 0 ? I.warn : I.ok}<div>${dopo < 0 ? `Attenzione: sfori il limite settimanale di <b>${eur(-dopo)}</b>.` : `Dopo questa spesa ti restano <b>${eur(dopo)}</b> questa settimana.`} Budget del mese: ${eur(b.resta - a)}.</div></div>`;
  }
}

function salva(f) {
  const a = numFlex(f.amount.value);
  if (!(a > 0)) return toast('Scrivi un importo maggiore di zero.');
  const t = todayISO(); const date = f.date.value || t;
  const m = { id: newId(), date, desc: f.desc.value.trim() || tipo, type: tipo, status: f.status ? f.status.value : 'Pagato', amount: E.round2(a) };
  const prima = tipo === 'Spesa personale' ? E.settimana(S, t) : null;
  S.movements.push(m); save();
  let msg = 'Salvato.';
  if (tipo === 'Incasso') msg = `Incasso salvato. Metti da parte ${eur(E.daAccantonare(a, date, S.params))}.`;
  if (prima) { const dopo = E.settimana(S, t); msg = dopo.resta < 0 ? `Salvato, ma hai sforato di ${eur(-dopo.resta)}!` : `Salvato. Ti restano ${eur(dopo.resta)} questa settimana.`; }
  toast(msg); tab = 'oggi'; render();
}

/* ---------- Movimenti ---------- */
function viewMovimenti() {
  const t = todayISO(); const a = E.firstOfMonth(t); const b = E.nextMonthFirst(t); const w = E.settimana(S, t);
  let l = [...S.movements];
  if (filtro === 'mese') l = l.filter((m) => m.date >= a && m.date < b);
  if (filtro === 'previsti') l = l.filter((m) => m.status === 'Previsto');
  l.sort((x, y) => (y.date > x.date ? 1 : y.date < x.date ? -1 : 0));
  const f = (k, n) => `<button class="chip ${filtro === k ? 'on' : ''}" data-filtro="${k}">${n}</button>`;
  let h = '';
  if (w.n) h += `<div class="card ${w.stato}"><div class="label">Settimana ${fmtData(w.inizio)} – ${fmtData(w.fine)}</div><div class="kv"><span>Speso</span><b>${eur(w.spesiSettimana)}</b></div><div class="kv"><span>Ti restano</span><b>${eur(w.resta)}</b></div></div>`;
  h += `<div class="chips">${f('mese', 'Questo mese')}${f('previsti', 'Previsti')}${f('tutti', 'Tutti')}</div>`;
  if (!l.length) h += '<div class="empty">Nessun movimento qui.</div>';
  l.forEach((m) => {
    const entra = m.type === 'Incasso'; const dis = m.status === 'Previsto' || m.status === 'Saltato';
    h += `<button class="row" data-edit="${m.id}"><div class="r-main"><div class="r-desc">${esc(m.desc)}</div><div class="r-meta">${fmtData(m.date)} · ${m.type}</div></div>
      <div class="r-side"><span class="amt ${entra ? 'in' : ''}">${entra ? '+' : '−'}${eur(m.amount)}</span>${dis ? `<span class="pill grigio">${m.status.toUpperCase()}</span>` : ''}</div></button>`;
  });
  return h;
}

function apriModifica(id) {
  const m = S.movements.find((x) => x.id === id); if (!m) return;
  const st = m.status || 'Pagato';
  sheet(`<h3>Modifica movimento</h3>
  <label class="field"><span>Descrizione</span><input id="e-desc" value="${esc(m.desc)}"></label>
  <label class="field"><span>Importo (€)</span><input id="e-amt" inputmode="decimal" value="${String(m.amount).replace('.', ',')}"></label>
  <label class="field"><span>Data</span><input id="e-date" type="date" value="${m.date}"></label>
  <div class="chips" id="e-st">${['Pagato', 'Previsto', 'Saltato'].map((s) => `<button type="button" class="chip ${s === st ? 'on' : ''}" data-st="${s}">${s}</button>`).join('')}</div>
  <button class="btn" id="e-ok">Salva modifiche</button>
  <button class="btn danger" id="e-del">Elimina</button>
  <button class="btn ghost" data-chiudi>Annulla</button>`);
  let nuovo = st;
  $('#e-st').onclick = (e) => { const b = e.target.closest('[data-st]'); if (!b) return; nuovo = b.dataset.st; $('#e-st').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); };
  $('#e-ok').onclick = () => { const a = numFlex($('#e-amt').value); if (!(a > 0)) return toast('Importo non valido.'); m.desc = $('#e-desc').value.trim() || m.type; m.amount = E.round2(a); m.date = $('#e-date').value || m.date; m.status = nuovo; save(); chiudi(); render(); toast('Modificato.'); };
  $('#e-del').onclick = () => { if (confirm(`Eliminare "${m.desc}"? Non si può annullare.`)) { S.movements = S.movements.filter((x) => x.id !== id); save(); chiudi(); render(); toast('Eliminato.'); } };
}

/* ---------- Tasse ---------- */
function viewTasse() {
  const t = todayISO(); const x = E.tasse(S, t); const y = E.parseISO(t).y; const r = E.ricaviAnno(S, y);
  let h = '';
  const st = r.pct >= 0.9 ? 'superato' : r.pct >= 0.75 ? 'attenzione' : 'ok';
  h += `<div class="card ${st === 'ok' ? '' : st}"><div class="label">Incassi ${y} e soglia dei ${eur0(r.soglia)}</div><div class="mid">${eur0(r.ricavi)}</div>${barra(r.pct * 100, st)}
    <div class="sub">Ti mancano ${eur0(r.distanza)} alla soglia. Oltre i ${eur0(r.soglia)} esci dal regime forfettario: parlane col commercialista prima di arrivarci.</div></div>`;
  h += `<h2>Prossime scadenze</h2>`;
  if (!x.aperte.length) h += '<div class="empty">Nessuna scadenza inserita.</div>';
  [...x.aperte].sort((a, b) => (a.pay > b.pay ? 1 : -1)).slice(0, 8).forEach((d) => {
    h += `<div class="row" style="cursor:default"><div class="r-main"><div class="r-desc">${esc(d.desc)}</div><div class="r-meta">${fmtData(d.pay)} · ${esc(d.kind || '')}${d.status === 'Rinviato' ? ' · rinviato' : ''}</div></div><div class="r-side"><span class="amt">${eur(d.amount)}</span></div></div>`;
  });
  h += `<h2>Preventivo</h2><div class="card"><div class="label" style="margin-bottom:10px">Quanto chiedere al cliente per avere il netto che vuoi, dopo tasse e spese</div>
    <label class="field"><span>Netto che vuoi in tasca (€)</span><input id="p-n" inputmode="decimal" placeholder="1500"></label>
    <label class="field"><span>Spese per questo lavoro (€)</span><input id="p-s" inputmode="decimal" placeholder="0"></label>
    <div id="p-out"></div></div>`;
  return h;
}
function calcPrev() {
  const n = numFlex($('#p-n').value) || 0; const s = numFlex($('#p-s').value) || 0; const out = $('#p-out');
  if (!(n > 0)) { out.innerHTML = ''; return; }
  const p = E.preventivo({ netto: n, spese: s, year: E.parseISO(todayISO()).y }, S.params);
  out.innerHTML = `<div class="kv"><span>Chiedi al cliente</span><b style="font-size:24px;color:var(--mint)">${eur(p.importo)}</b></div><div class="kv"><span>Da mettere da parte</span><b>${eur(p.daParte)}</b></div><div class="sub">Quota usata: ${(p.quota * 100).toFixed(2).replace('.', ',')}%</div>`;
}

/* ---------- impostazioni ---------- */
function apriImpostazioni() {
  const p = S.params;
  sheet(`<h3>Impostazioni</h3>
  <label class="field"><span>Budget personale al mese (€)</span><input id="s-b" inputmode="decimal" value="${String(p.budgetMonthly).replace('.', ',')}"></label>
  <label class="field"><span>Cuscinetto da parte ogni mese (€)</span><input id="s-c" inputmode="decimal" value="${String(p.cushion).replace('.', ',')}"></label>
  <label class="field"><span>Incasso base mensile (€)</span><input id="s-i" inputmode="decimal" value="${String(p.baseIncome).replace('.', ',')}"></label>
  <button class="btn" id="s-ok">Salva</button>
  <h2>Copia di sicurezza</h2>
  <button class="btn ghost" id="s-exp">Scarica copia dei dati</button>
  <label class="btn ghost">Importa dati da file<input type="file" id="s-imp" accept=".json,application/json"></label>
  <div class="sub">I dati stanno solo in questo telefono. Scarica una copia ogni tanto: se cancelli i dati di Safari, spariscono.</div>
  <button class="btn danger" id="s-del" style="margin-top:18px">Cancella tutto</button>
  <button class="btn ghost" data-chiudi>Chiudi</button>`);
  $('#s-ok').onclick = () => {
    const b = numFlex($('#s-b').value), c = numFlex($('#s-c').value), i = numFlex($('#s-i').value);
    if ([b, c, i].some((v) => isNaN(v) || v < 0)) return toast('Controlla i numeri.');
    S.params.budgetMonthly = b; S.params.cushion = c; S.params.baseIncome = i; save(); chiudi(); render(); toast('Salvato.');
  };
  $('#s-exp').onclick = esporta;
  $('#s-imp').onchange = (e) => importa(e.target.files[0]);
  $('#s-del').onclick = () => { if (confirm('Cancello TUTTI i dati di Friday da questo telefono? Non si può annullare.')) { localStorage.removeItem(KEY); S = null; chiudi(); render(); } };
}
function esporta() {
  const blob = new Blob([JSON.stringify({ ...S, demo: undefined }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `friday-copia-${todayISO()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Copia scaricata.');
}
function importa(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.movements)) throw new Error('manca movements');
      S = { app: 'friday', version: 1, params: d.params || {}, movements: d.movements, deadlines: d.deadlines || [] };
      ensure(); save(); chiudi(); tab = 'oggi'; render(); toast(`Importati ${S.movements.length} movimenti.`);
    } catch { toast('File non valido: non è una copia di Friday.'); }
  };
  r.readAsText(file);
}

/* ---------- foglio e render ---------- */
function sheet(html) { const w = $('#sheet'); w.innerHTML = `<div class="backdrop" data-chiudi></div><div class="sheet">${html}</div>`; w.hidden = false; }
function chiudi() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }

function viewBenvenuto() {
  return `<div class="hello"><div class="brand"><span class="dot"></span>Friday</div>
  <p>Ti dice quanto puoi spendere, quanto devi mettere da parte per le tasse e ti avvisa prima di sforare.</p>
  <label class="btn">Importa i miei dati<input type="file" id="o-imp" accept=".json,application/json"></label>
  <button class="btn ghost" id="o-demo">Prova con dati di esempio</button>
  <button class="btn ghost" id="o-zero">Parto da zero</button>
  <div class="sub">I dati restano su questo telefono. Niente account, niente server.</div></div>`;
}

function render() {
  const app = $('#app');
  if (!S) {
    app.innerHTML = viewBenvenuto();
    $('#o-imp').onchange = (e) => importa(e.target.files[0]);
    $('#o-demo').onclick = () => { S = demoData(); ensure(); save(); render(); };
    $('#o-zero').onclick = () => { S = { app: 'friday', version: 1, params: {}, movements: [], deadlines: [] }; ensure(); save(); render(); };
    return;
  }
  const d = new Date();
  const titoli = { oggi: 'Come sto messo', aggiungi: 'Aggiungi', movimenti: 'Movimenti', tasse: 'Tasse' };
  let body = { oggi: viewOggi, aggiungi: viewAggiungi, movimenti: viewMovimenti, tasse: viewTasse }[tab]();
  const nav = [['oggi', 'Oggi', I.oggi], ['aggiungi', 'Aggiungi', I.piu], ['movimenti', 'Movimenti', I.lista], ['tasse', 'Tasse', I.tasse]];
  app.innerHTML = `<header><div><div class="brand"><span class="dot"></span>${titoli[tab]}</div><div class="date">${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}</div></div>
    <button class="icon-btn" id="imp" aria-label="Impostazioni">${I.imp}</button></header>
    ${S.demo ? '<div class="demo">DATI DI ESEMPIO · non sono i tuoi</div>' : ''}${body}
    <nav>${nav.map(([k, n, ic]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${ic}${n}</button>`).join('')}</nav>`;
  if (tab === 'aggiungi') { const f = $('#f'); f.oninput = anteprima; f.onsubmit = (e) => { e.preventDefault(); salva(f); }; }
  if (tab === 'tasse') { $('#p-n').oninput = calcPrev; $('#p-s').oninput = calcPrev; }
  $('#imp').onclick = apriImpostazioni;
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-go],[data-tipo],[data-filtro],[data-edit],[data-chiudi]'); if (!t) return;
  const d = t.dataset;
  if ('chiudi' in d) return chiudi();
  if (d.tab) tab = d.tab; else if (d.go) tab = d.go;
  else if (d.tipo) tipo = d.tipo; else if (d.filtro) filtro = d.filtro;
  else if (d.edit) return apriModifica(d.edit);
  render(); window.scrollTo(0, 0);
});

load(); if (S) ensure(); render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && tab !== 'aggiungi' && $('#sheet').hidden) render(); });
