// Prove con numeri inventati: nessun dato personale. Si lanciano con: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, quota, daAccantonare, settimana, budgetMese, tasse, preventivo, round2, mondayOf } from '../engine.js';

const near = (a, b, e = 0.005) => assert.ok(Math.abs(a - b) < e, `${a} non è vicino a ${b}`);
const S = (movements = [], deadlines = [], params = {}) => ({ params: { ...DEFAULT_PARAMS, ...params }, movements, deadlines });

test('quota da mettere da parte: 23,2% fino al 2027 e 29,0% dal 2028', () => {
  near(quota(2026, DEFAULT_PARAMS), 0.2321787, 1e-7);
  near(quota(2028, DEFAULT_PARAMS), 0.2898441, 1e-7);
  assert.equal(round2(daAccantonare(1000, '2026-12-10', DEFAULT_PARAMS)), 232.18);
});

test('limite settimanale = 500 x 12 / 52 = 115,38', () => {
  const w = settimana(S(), '2026-12-01');
  assert.equal(w.limite, 115.38); assert.equal(w.n, 1); near(w.resta, 115.38);
  assert.equal(w.stato, 'ok');
});

test('il non speso si somma alla settimana dopo', () => {
  const w = settimana(S([{ date: '2026-12-02', type: 'Spesa personale', status: 'Pagato', amount: 15.38 }]), '2026-12-08');
  assert.equal(w.n, 2); near(w.resta, 215.38); // 2 settimane: 230,76 - 15,38
});

test('oltre il limite scatta "superato"', () => {
  const w = settimana(S([{ date: '2026-12-02', type: 'Spesa personale', status: 'Pagato', amount: 140 }]), '2026-12-03');
  assert.equal(w.stato, 'superato'); near(w.resta, -24.62);
});

test('le spese "Previsto" e "Saltato" non contano; senza Stato conta come Pagato', () => {
  const w = settimana(S([
    { date: '2026-12-02', type: 'Spesa personale', status: 'Previsto', amount: 50 },
    { date: '2026-12-02', type: 'Spesa personale', status: 'Saltato', amount: 50 },
    { date: '2026-12-02', type: 'Spesa personale', amount: 10 },
  ]), '2026-12-03');
  near(w.spesi, 10);
});

test('budget del mese: 500 x mesi, meno le spese personali pagate', () => {
  const b = budgetMese(S([{ date: '2026-11-27', type: 'Spesa personale', status: 'Pagato', amount: 200 }]), '2026-12-01');
  assert.equal(b.mesi, 2); near(b.disponibili, 1000); near(b.resta, 800); assert.equal(b.stato, 'ok');
});

test('tasse: prossima scadenza, mancano, ogni mese, in rosso', () => {
  const s = S(
    [{ date: '2026-11-27', type: 'Messo da parte', amount: 1000 }],
    [
      { pay: '2027-01-31', amount: 400, status: 'Da pagare' },
      { pay: '2027-01-31', amount: 2000, status: 'Rinviato' },
      { pay: '2026-06-30', amount: 100, status: 'Pagato' },
      { pay: '2027-06-30', amount: 500, status: 'Da pagare' },
    ],
  );
  const t = tasse(s, '2026-12-01');
  assert.equal(t.prossima, '2027-01-31'); near(t.importo, 2400); near(t.mancano, 1400);
  assert.equal(t.mesi, 2); near(t.ogniMese, 700); assert.equal(t.inRosso, true);
  near(t.questoMese, Math.max(2200 * quota(2026, DEFAULT_PARAMS), 700) + 100);
});

test('preventivo: importo = (netto + spese) / (1 - quota)', () => {
  const r = preventivo({ netto: 1500, spese: 0, year: 2026 }, DEFAULT_PARAMS);
  near(r.importo, 1953.58, 0.01); near(r.daParte, 453.58, 0.01);
});

test('lunedì della settimana', () => {
  assert.equal(mondayOf('2026-12-01'), '2026-11-30'); // martedì
  assert.equal(mondayOf('2026-12-06'), '2026-11-30'); // domenica
  assert.equal(mondayOf('2026-12-07'), '2026-12-07'); // lunedì
});
