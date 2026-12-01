// engine.js — le regole del foglio, senza grafica.
// Le date sono testo "AAAA-MM-GG". Nessun dato personale qui dentro.

export const DEFAULT_PARAMS = {
  coeff: 0.78,                // coefficiente di redditività (ATECO)
  inpsRate: 0.2607,           // aliquota INPS Gestione Separata
  taxRates: { 2025: 0.05, 2026: 0.05, 2027: 0.05, 2028: 0.15, 2029: 0.15, 2030: 0.15 },
  budgetMonthly: 500,         // budget personale al mese (il non speso si somma)
  budgetStart: '2026-11-01',  // da che mese parte il budget
  weekStart: '2026-11-30',    // lunedì da cui contano le settimane
  setAsideFrom: '2026-11-27', // da quando contano i soldi messi da parte
  cushion: 100,               // extra da mettere da parte ogni mese
  baseIncome: 2200,           // incasso base se nel mese non ce ne sono ancora
  threshold: 85000,           // soglia ricavi regime forfettario
};

// ---------- date ----------
const pad = (n) => String(n).padStart(2, '0');
export function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; }
export function toISO(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
export function dayNumber(s) { const { y, m, d } = parseISO(s); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
export function addDays(s, n) { const { y, m, d } = parseISO(s); return toISO(y, m, d + n); }
export function firstOfMonth(s) { const { y, m } = parseISO(s); return toISO(y, m, 1); }
export function nextMonthFirst(s) { const { y, m } = parseISO(s); return toISO(y, m + 1, 1); }
export function mondayOf(s) { const wd = (new Date(dayNumber(s) * 86400000).getUTCDay() + 6) % 7; return addDays(s, -wd); }

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const sum = (list) => list.reduce((t, m) => t + m.amount, 0);

// Una riga senza Stato conta come Pagata. "Previsto" e "Saltato" non contano come spesa vera.
export const isPaid = (m) => m.status !== 'Previsto' && m.status !== 'Saltato';

// ---------- quota da mettere da parte ----------
export function taxRate(year, p) {
  const years = Object.keys(p.taxRates).map(Number).sort((a, b) => a - b);
  const y = Math.min(Math.max(year, years[0]), years[years.length - 1]);
  return p.taxRates[y];
}
// INPS sul 78% del ricavo + imposta sostitutiva sul resto (dopo aver tolto l'INPS)
export function quota(year, p) {
  return p.coeff * (p.inpsRate + (1 - p.inpsRate) * taxRate(year, p));
}
export function daAccantonare(amount, dateISO, p) {
  return amount * quota(parseISO(dateISO).y, p);
}

// ---------- budget del mese (si somma il non speso) ----------
export function budgetMese(s, today) {
  const p = s.params; const m0 = parseISO(p.budgetStart); const t = parseISO(today);
  const mesi = Math.max(0, (t.y - m0.y) * 12 + t.m - m0.m + 1);
  const disponibili = p.budgetMonthly * mesi;
  const fine = nextMonthFirst(today);
  const spesi = sum(s.movements.filter((m) => m.type === 'Spesa personale' && isPaid(m) && m.date >= p.budgetStart && m.date < fine));
  const resta = disponibili - spesi;
  const stato = resta < 0 ? 'superato' : resta < 0.2 * p.budgetMonthly ? 'attenzione' : 'ok';
  return { mesi, disponibili, spesi, resta, stato };
}

// ---------- limite settimanale (lunedì-domenica, si somma il non speso) ----------
export function settimana(s, today) {
  const p = s.params;
  const n = today < p.weekStart ? 0 : Math.floor((dayNumber(today) - dayNumber(p.weekStart)) / 7) + 1;
  const limite = round2((p.budgetMonthly * 12) / 52);
  const disponibili = limite * n;
  const spesi = sum(s.movements.filter((m) => m.type === 'Spesa personale' && isPaid(m) && m.date >= p.weekStart));
  const resta = disponibili - spesi;
  const inizio = n ? addDays(p.weekStart, 7 * (n - 1)) : p.weekStart;
  const fine = addDays(inizio, 6);
  const spesiSettimana = sum(s.movements.filter((m) => m.type === 'Spesa personale' && isPaid(m) && m.date >= inizio && m.date <= fine));
  const stato = resta < 0 ? 'superato' : resta < 0.2 * limite ? 'attenzione' : 'ok';
  return { n, limite, disponibili, spesi, resta, inizio, fine, spesiSettimana, stato };
}

// ---------- soldi da parte e scadenze delle tasse ----------
export function tasse(s, today) {
  const p = s.params;
  const aperte = s.deadlines.filter((d) => d.status !== 'Pagato' && d.pay >= today);
  const prossima = aperte.length ? aperte.map((d) => d.pay).sort()[0] : null;
  const importo = prossima ? sum(aperte.filter((d) => d.pay === prossima)) : 0;
  const messo =
    sum(s.movements.filter((m) => m.type === 'Messo da parte' && m.date >= p.setAsideFrom)) -
    sum(s.deadlines.filter((d) => d.status === 'Pagato' && d.pay >= p.setAsideFrom));
  const mancano = Math.max(0, importo - messo);
  const inizioMese = firstOfMonth(today);
  const t = parseISO(today);
  let mesi = 0;
  if (prossima) { const q = parseISO(prossima); mesi = Math.max(1, (q.y - t.y) * 12 + q.m - t.m + 1); }
  const ogniMese = importo === 0 ? 0 : mancano / mesi;
  const incassiMese = sum(s.movements.filter((m) => m.type === 'Incasso' && m.date >= inizioMese && m.date < nextMonthFirst(today)));
  const base = incassiMese > 0 ? incassiMese : p.baseIncome;
  const questoMese = Math.max(base * quota(t.y, p), ogniMese) + p.cushion;
  const superfluo = messo - importo;
  return { prossima, importo, messo, mancano, mesi, ogniMese, questoMese, superfluo, inRosso: superfluo < 0, aperte };
}

// ---------- ricavi dell'anno e soglia ----------
export function ricaviAnno(s, year) {
  const ric = sum(s.movements.filter((m) => m.type === 'Incasso' && isPaid(m) && parseISO(m.date).y === year));
  return { ricavi: ric, distanza: s.params.threshold - ric, soglia: s.params.threshold, pct: ric / s.params.threshold };
}

// ---------- riepilogo di un mese ("Mese per mese") ----------
export function riepilogoMese(s, year, month) {
  const a = toISO(year, month, 1); const b = toISO(year, month + 1, 1);
  const inMese = s.movements.filter((m) => m.date >= a && m.date < b);
  const incassi = sum(inMese.filter((m) => m.type === 'Incasso'));
  const accant = inMese.filter((m) => m.type === 'Incasso').reduce((t, m) => t + daAccantonare(m.amount, m.date, s.params), 0);
  const lavoro = sum(inMese.filter((m) => m.type === 'Spesa lavoro' && isPaid(m)));
  const personali = sum(inMese.filter((m) => (m.type === 'Spesa personale' || m.type === 'Spesa fissa') && isPaid(m)));
  return { incassi, accant, lavoro, personali, resta: incassi - accant - lavoro - personali };
}

// ---------- spese previste del mese ----------
export function previsteMese(s, today) {
  const a = firstOfMonth(today); const b = nextMonthFirst(today);
  const l = s.movements.filter((m) => m.status === 'Previsto' && m.type !== 'Incasso' && m.type !== 'Messo da parte' && m.date >= a && m.date < b);
  return { totale: sum(l), n: l.length };
}

// ---------- preventivo ----------
export function preventivo({ netto, spese, year }, p) {
  const q = quota(year, p);
  const importo = (netto + spese) / (1 - q);
  return { quota: q, importo, daParte: importo * q };
}
