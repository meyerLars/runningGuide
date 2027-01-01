import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, KM, START, RACE, WEEKS, isRun, sessionOn, weekOf } from '../app/js/plan.js';
import { zones, zoneSplit, halfFrom10k, projection, clock } from '../app/js/metrics.js';

const sum = (w) => KM[w - 1].reduce((a, b) => a + b);
test('Plan beginnt montags und endet mit dem Rennen am Sonntag', () => {
  assert.equal(new Date(START).getUTCDay(), 1);
  assert.equal(PLAN[WEEKS - 1].days[6].date, RACE);
  assert.equal(PLAN[WEEKS - 1].days[6].type, 'race');
  assert.equal(weekOf('2027-01-03'), 0);
  assert.equal(sessionOn('2027-01-10').type, 'long');
});
test('Alle Einheiten haben gültige Dauer und eindeutige IDs', () => {
  const all = PLAN.flatMap((w) => w.days);
  assert.equal(new Set(all.map((d) => d.id)).size, WEEKS * 7);
  for (const d of all) { assert.ok(Number.isFinite(d.min), d.id); for (const s of d.steps || []) assert.ok(s.min > 0, d.id); }
});
test('Neue Höchstumfänge steigen höchstens um 17 %, der lange Lauf um höchstens 1,5 km', () => {
  let peak = sum(1), long = KM[0][3];
  for (let w = 2; w < WEEKS; w++) {
    assert.ok(sum(w) <= peak * 1.17, `Woche ${w}: ${sum(w)} nach ${peak}`);
    assert.ok(KM[w - 1][3] <= long + 1.5, `langer Lauf Woche ${w}`);
    peak = Math.max(peak, sum(w)); long = Math.max(long, KM[w - 1][3]);
  }
});
test('Grundlage ohne Tempoeinheit, danach höchstens eine harte Einheit vor dem Wochenende', () => {
  for (const w of PLAN) {
    const hard = w.days.filter((d) => d.type === 'quality').length;
    assert.ok(hard <= (w.n <= 12 ? 0 : 1));
    assert.ok(w.days.some((d) => d.type === 'rest'));
    assert.ok(w.days.filter(isRun).length <= 4);
  }
});
test('Kennzahlen', () => {
  assert.equal(clock(halfFrom10k(3600)), '2:12:23');
  const z = zones(200);
  assert.deepEqual([z.lo, z.hi], [128, 149]);
  assert.deepEqual(zoneSplit([{ hist: { 127: 5, 128: 10, 149: 10, 150: 3 } }], z), { low: 5, in: 20, high: 3 });
  const runs = [{ type: 'Run', km: 5, sec: 1800, date: '2027-01-01' }, { type: 'Run', km: 2, sec: 400, date: '2027-01-01' }, { type: 'Ride', km: 20, sec: 2000, date: '2027-01-01' }];
  assert.equal(projection(runs, '2027-01-02').from.km, 5);
});
