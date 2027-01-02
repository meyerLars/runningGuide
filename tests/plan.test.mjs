import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, KM, START, RACE, WEEKS, isRun, sessionOn, weekOf, adaptPlan, addDays, easeFrom } from '../app/js/plan.js';
import { segments } from '../app/js/player.js';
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

const days = (p) => p.flatMap((w) => w.days);
test('Ohne Pause bleibt der Plan gleich', () => assert.deepEqual(adaptPlan([], START), PLAN));
test('Kurze Krankheit: Pause, dann sieben Tage ohne Tempo, Umfang bleibt', () => {
  const p = days(adaptPlan([{ from: '2027-07-05', to: '2027-07-06', reason: 'sick' }], '2027-07-07')), on = (d) => p.find((x) => x.date === d);
  assert.ok(on('2027-07-06').paused);
  assert.equal(on('2027-07-08').type, 'easy');
  assert.equal(on('2027-07-08').km, sessionOn('2027-07-08').km);
  assert.equal(on('2027-07-15').type, 'quality');
});
test('Zwei Wochen krank: weniger Umfang, kein Sprung, Renntag unverändert', () => {
  const p = adaptPlan([{ from: '2027-06-07', to: '2027-06-20', reason: 'sick' }], '2027-06-21');
  const long = p.map((w) => w.days[6]).filter((d) => d.date > '2027-06-20' && d.date < RACE);
  assert.equal(long[0].km, 8); // 65 % von 12 km
  for (let i = 1; i < long.length; i++) assert.ok(long[i].km - Math.max(...long.slice(0, i).map((d) => d.km)) <= 2.5, long[i].date);
  for (const d of days(p)) { assert.ok(!isRun(d) || d.km <= sessionOn(d.date).km); for (const s of d.steps || []) assert.ok(s.min > 0); }
  assert.deepEqual(p.at(-1).days[6], PLAN.at(-1).days[6]);
});
test('Laufende Pause zeigt ab morgen den Wiedereinstieg, Erledigtes bleibt stehen', () => {
  const p = days(adaptPlan([{ from: '2027-01-11', reason: 'away' }], '2027-01-15', (s) => s.date === '2027-01-11'));
  assert.equal(p.find((d) => d.date === '2027-01-11').type, 'strength');
  assert.ok(p.find((d) => d.date === '2027-01-15').paused);
  assert.ok(p.find((d) => d.date === '2027-01-17').changed);
});
test('Mehrere und frühe Pausen ergeben gültige Werte', () => {
  for (const from of [addDays(START, -3), START, '2027-02-01', '2027-09-20']) for (const n of [0, 5, 10, 20, 40]) {
    for (const d of days(adaptPlan([{ from, to: addDays(from, n), reason: 'sick' }, { from: addDays(from, n + 9), to: addDays(from, n + 12), reason: 'injury' }], from))) if (isRun(d)) assert.ok(d.km >= 2 && Number.isFinite(d.min), d.date);
  }
});

test('Verschieben tauscht Tage, Pausen richten sich nach dem neuen Datum', () => {
  const order = { 2: [0, 1, 6, 3, 4, 5, 2] }, w = adaptPlan([], START, undefined, { order })[1];
  assert.equal(w.days[2].type, 'long'); assert.equal(w.days[2].date, '2027-01-13'); assert.equal(w.days[2].id, 'w2d6');
  const p = adaptPlan([{ from: '2027-01-13', to: '2027-01-13', reason: 'away' }], '2027-01-14', undefined, { order })[1];
  assert.ok(p.days[2].paused); assert.ok(!p.days[6].paused);
});
test('Zwei zu harte Läufe machen die nächste Woche leichter', () => {
  const ease = easeFrom({ a: { v: 'hard', date: '2027-07-04' }, b: { v: 'ok', date: '2027-07-05' }, c: { v: 'hard', date: '2027-07-06' } });
  assert.deepEqual(ease, [{ from: '2027-07-07', to: '2027-07-13' }]);
  assert.deepEqual(easeFrom({ a: { v: 'hard', date: '2027-07-01' }, b: { v: 'hard', date: '2027-07-10' } }), []);
  const s = days(adaptPlan([], '2027-07-07', undefined, { ease })).find((d) => d.date === '2027-07-08');
  assert.equal(s.type, 'easy'); assert.ok(s.km < sessionOn('2027-07-08').km);
});
test('Geführte Abschnitte sind für alle Einheiten gültig', () => {
  for (const s of days(PLAN).filter((d) => d.type !== 'rest')) for (const x of segments(s)) assert.ok(x.label && (x.sec > 0 || x.reps), s.id);
  const walk = segments(sessionOn('2027-01-05'));
  assert.equal(walk.reduce((a, x) => a + x.sec, 0), sessionOn('2027-01-05').min * 60);
  assert.deepEqual([walk[1].label, walk[1].sec, walk[2].label, walk[2].sec], ['Laufen', 180, 'Gehen', 60]);
  assert.equal(segments(sessionOn('2027-06-10')).filter((x) => x.label.includes('zügig')).length, 3);
});
test('Oberkörper: an beiden Krafttagen, nicht kurz vor dem Rennen und nicht direkt nach einer Pause', () => {
  const st = days(PLAN).filter((d) => d.type === 'strength');
  for (const s of st) { assert.equal(s.upper?.length ?? 0, s.week >= 38 ? 0 : 3, s.id); assert.equal(s.min, s.upper ? 40 : 30); }
  const count = (s, n) => segments(s).filter((x) => x.label === n).length, full = st.find((s) => s.sets === 3), light = st.find((s) => s.sets === 2 && s.upper && s.day === full.day);
  assert.equal(count(full, 'Y-T-W in Bauchlage'), 2); assert.equal(count(full, 'Einarmiges Rudern mit Kettlebell'), 3); assert.equal(count(light, 'Einarmiges Rudern mit Kettlebell'), 2);
  const back = days(adaptPlan([{ from: '2027-02-01', to: '2027-02-10', reason: 'sick' }], '2027-02-11')).find((d) => d.date === '2027-02-12');
  assert.equal(back.upper, null); assert.equal(back.min, 30);
});
test('Widget: nur Plandaten, Basisdatei aktuell, sechs Wochen ab Montag', async () => {
  const { readFileSync } = await import('node:fs'), { widgetData, baseData } = await import('../app/js/widget-data.js');
  assert.equal(readFileSync(new URL('../app/widget.json', import.meta.url), 'utf8'), JSON.stringify(baseData()), 'node scripts/widget_base.mjs ausführen');
  const p = adaptPlan([{ from: '2027-01-12', to: '2027-01-14', reason: 'sick' }], '2027-01-12'), w = widgetData(days(p), '2027-01-13', (s) => s.date === '2027-01-11');
  assert.equal(w.days.length, 42); assert.equal(w.days[0][0], '2027-01-11'); assert.equal(w.days[0][6], 1); assert.equal(w.days[1][2], 'Pause');
  for (const d of baseData().days) { assert.ok(d[2].length <= 15, d[2]); assert.ok(d[5].length <= 27, d[5]); }
  assert.ok(!/krank|sick|puls|knie/i.test(JSON.stringify(w)));
  assert.equal(widgetData(days(PLAN), '2027-01-01', () => false).days[0][0], START);
});
