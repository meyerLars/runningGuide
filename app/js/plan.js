// Trainingsplan: 39 Wochen, Montag 4. Januar bis Renntag Sonntag 3. Oktober 2027.
export const START = '2027-01-04';
export const RACE = '2027-10-03';
export const HM_KM = 21.0975;

const DAY = 86400000;
const ms = (d) => Date.parse(d + 'T12:00:00Z');
export const addDays = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

export const PHASES = [
  { id: 'base', name: 'Grundlage', from: 1, to: 12, pace: 540, text: 'Fast alles in Zone 2. Gehpausen gehören dazu. Hier baust du den Motor und gewöhnst Sehnen und Knie ans Laufen.' },
  { id: 'build', name: 'Aufbau', from: 13, to: 22, pace: 500, text: 'Ein vierter Lauf kommt dazu, der lange Lauf wird zweistellig. Erste kurze schnelle Abschnitte.' },
  { id: 'speed', name: '10 km unter 60', from: 23, to: 30, pace: 470, text: 'Einmal pro Woche Schwelle, der Rest bleibt locker. Am Ende steht dein 10-km-Test.' },
  { id: 'half', name: 'Halbmarathon', from: 31, to: 37, pace: 450, text: 'Lange Läufe bis 19 km und Abschnitte im geplanten Renntempo.' },
  { id: 'taper', name: 'Frisch werden', from: 38, to: 39, pace: 450, text: 'Weniger Umfang, gleiche Gewohnheiten. Jetzt wirst du nur noch ausgeruhter, nicht mehr fitter.' },
];
export const phaseOf = (w) => PHASES.find((p) => w >= p.from && w <= p.to);

// [Dienstag, Donnerstag, Samstag, Sonntag] in km. Jede vierte Woche ist leichter.
export const KM = [
  [3, 3, 0, 4], [3, 3, 0, 4.5], [3.5, 3.5, 0, 5], [3, 3, 0, 4],
  [4, 3.5, 0, 5.5], [4, 4, 0, 6], [4.5, 4, 0, 6.5], [3.5, 3, 0, 5],
  [5, 4, 0, 7], [5, 4.5, 0, 7.5], [5, 5, 0, 8], [4, 4, 0, 6],
  [5.5, 5, 0, 8.5], [6, 5, 0, 9], [6, 5.5, 0, 9.5], [5, 4, 0, 7],
  [6, 5.5, 0, 10], [6, 5, 3, 10.5], [6, 5.5, 3.5, 11], [5, 4, 3, 8],
  [6, 6, 4, 11.5], [5, 4, 0, 12],
  [6, 6, 4, 11], [6, 6.5, 4, 12], [6.5, 7, 4, 12.5], [5, 5, 3, 9],
  [7, 7, 4, 13], [7, 7, 4.5, 13.5], [7, 7, 5, 14], [5, 4, 0, 12],
  [6, 6, 4, 12], [7, 7, 5, 14.5], [7, 8, 5, 15.5], [6, 5, 4, 11],
  [7, 8, 5, 16.5], [7, 8, 5, 18], [7, 8, 4, 19],
  [6, 6, 3, 12], [5, 3, 0, 21.1],
];
export const WEEKS = KM.length;
export const isLight = (w) => w % 4 === 0 && w < 21 || [22, 26, 30, 34, 38, 39].includes(w);

// Donnerstagseinheiten ab der Aufbauphase
const QUALITY = {
  17: ['6 × 1 min zügig', '2 min traben dazwischen', 18], 18: ['7 × 1 min zügig', '2 min traben dazwischen', 21],
  19: ['5 × 2 min zügig', '2 min traben dazwischen', 20], 21: ['6 × 2 min zügig', '2 min traben dazwischen', 24],
  23: ['3 × 5 min Schwelle', '2 min traben, Tempo 6:00–6:10 /km', 21], 24: ['3 × 6 min Schwelle', '2 min traben, Tempo 6:00–6:10 /km', 24],
  25: ['4 × 6 min Schwelle', '2 min traben, Tempo 5:55–6:05 /km', 32], 27: ['3 × 8 min Schwelle', '2 min traben, Tempo 5:55–6:05 /km', 30],
  28: ['2 × 12 min Schwelle', '3 min traben, Tempo 5:55–6:05 /km', 30], 29: ['3 × 10 min Schwelle', '2 min traben, Tempo 5:55–6:05 /km', 36],
  32: ['3 × 1,5 km Renntempo', '2 min traben, Tempo 6:10–6:25 /km', 32], 33: ['2 × 2,5 km Renntempo', '3 min traben, Tempo 6:10–6:25 /km', 37],
  35: ['3 × 2 km Renntempo', '2 min traben, Tempo 6:10–6:25 /km', 42], 36: ['2 × 3 km Renntempo', '3 min traben, Tempo 6:10–6:25 /km', 43],
  37: ['5 km Renntempo am Stück', 'Tempo 6:10–6:25 /km', 32], 38: ['3 km Renntempo am Stück', 'Tempo 6:10–6:25 /km', 19],
};
const AEROBIC_TEST = [4, 8, 12, 16, 20, 26, 34];

const WARM = { label: 'Zügig gehen', detail: 'Puls langsam hochkommen lassen', min: 5, zone: 1 };
const COOL = { label: 'Ausgehen', detail: 'Locker gehen, bis der Atem ruhig ist', min: 4, zone: 1 };

function easySteps(w, km, pace) {
  const min = Math.round(km * pace / 60);
  let label = 'Locker laufen', detail = 'In ganzen Sätzen sprechen können. Puls über der Grenze: gehen, bis er wieder passt.';
  if (w <= 4) { label = '3 min laufen, 1 min gehen'; detail = 'Im Wechsel bis zum Ende. Die Gehpause machst du auch dann, wenn du dich gut fühlst.'; }
  else if (w <= 8) { label = '6 min laufen, 1 min gehen'; detail = 'Im Wechsel bis zum Ende. Puls über der Grenze: früher gehen.'; }
  return [WARM, { label, detail, min, zone: 2 }, COOL];
}
const total = (steps) => steps.reduce((a, s) => a + s.min, 0);

const WHY = {
  easy: 'Lockere Läufe vergrößern deine Ausdauer, ohne dass du lange Erholung brauchst. Zu schnell gelaufen sind sie nur mittelhart: anstrengend, aber ohne den gewünschten Effekt.',
  long: 'Der lange Lauf ist die wichtigste Einheit für 21,1 km. Es zählt die Zeit auf den Beinen, nicht das Tempo.',
  strides: 'Kurze Steigerungen halten die Beine flink, ohne den Körper groß zu belasten. Kein Sprint, nur schnell und sauber.',
  quality: 'Diese Einheit hebt das Tempo, das du lange halten kannst. Deshalb gibt es davon nur eine pro Woche.',
  test: 'Gleiche Strecke, gleicher Puls: Wirst du über die Monate schneller, wächst deine Grundlage. Das sagt mehr als jede Bestzeit.',
  strength: 'Kräftige Oberschenkel, Hüften und Waden führen die Kniescheibe und fangen die Last beim Laufen ab. Diese Einheit hat Vorrang vor einem Zusatzlauf.',
  bike: 'Ausdauer ohne Stöße. Wenn du müde bist, lass die Einheit weg.',
};

const EX_A = [
  ['Wandsitz', '3 × 30 s', 'Nur so tief, wie es schmerzfrei geht. Knie zeigen über die Zehen.'],
  ['Glute Bridge', '3 × 12', 'Oben 2 Sekunden halten.'],
  ['Step-down von niedriger Stufe', '3 × 8 je Seite', 'Langsam ablassen. Das Knie knickt nicht nach innen.'],
  ['Beinheben in Seitlage', '3 × 15 je Seite', 'Becken bleibt gerade, Ferse führt.'],
  ['Wadenheben', '3 × 15', 'Ganz hoch, langsam ab.'],
  ['Unterarmstütz', '3 × 30 s', 'Rücken lang, Bauch fest.'],
];
const EX_B = [
  ['Kniebeuge zum Stuhl', '3 × 10', 'Kurz antippen, wieder hoch. 3 Sekunden runter.'],
  ['Einbeiniges Kreuzheben', '3 × 8 je Seite', 'Mit einer Hand an der Wand. Standknie leicht gebeugt.'],
  ['Gestrecktes Beinheben', '3 × 12 je Seite', 'Oberschenkel anspannen, dann heben.'],
  ['Wadenheben mit gebeugtem Knie', '3 × 15', 'Trifft den tiefen Wadenmuskel.'],
  ['Seitstütz', '3 × 20 s je Seite', 'Auf den Knien, wenn es sonst wackelt.'],
  ['Dead Bug', '3 × 8 je Seite', 'Unterer Rücken bleibt am Boden.'],
];
// Oberkörper: Rucksack und Kettlebell, ohne Abstützen auf den Händen. Steht hinter den Beinübungen, damit gespeicherte Häkchen gültig bleiben.
const UPPER_A = [
  ['Bodendrücken mit Kettlebell', '3 × 8 je Seite', 'Auf dem Rücken liegen, Unterarm senkrecht. Zu schwer? Rucksack mit beiden Händen drücken.'],
  ['Einarmiges Rudern mit Kettlebell', '3 × 10 je Seite', 'Freien Unterarm auf den Stuhl legen. Ellbogen zur Hüfte, 3 Sekunden ablassen.'],
  ['Y-T-W in Bauchlage', '2 × 8', 'Arme nacheinander als Y, T und W heben. Ohne Gewicht, langsam.'],
];
const UPPER_B = [
  ['Schulterdrücken mit Rucksack', '3 × 8', 'Mit etwa 5 kg anfangen, beidhändig halten. Bauch fest, kein Hohlkreuz.'],
  ['Vorgebeugtes Rudern mit Rucksack', '3 × 10', 'Mit etwa 8–10 kg anfangen. Rücken gerade, Ellbogen nah am Körper.'],
  ['Curl mit Kettlebell', '2 × 12', 'Mit beiden Händen seitlich am Griff fassen. Ellbogen bleiben am Körper.'],
];
export const UPPER_NOTE = 'Am Satzende sollten noch zwei saubere Wiederholungen gehen. Klappen alle Sätze, nimm nächste Woche eine Wiederholung mehr, bis 15. Erst danach mehr Gewicht in den Rucksack. Handgelenke bleiben gerade. Tut eine Übung weh, lass sie weg.';
/** Sätze einer Übung: leichte Wochen kürzen, erhöhen aber nie. */
export const setsOf = (s, dose) => Math.min(parseInt(dose, 10), s.sets || 3);
const LOAD = { base: 'Beine noch ohne Zusatzgewicht. Jede vierte Woche nur 2 Sätze.', build: 'Für die Beine Rucksack mit 5–8 kg dazu, wenn alle Sätze schmerzfrei klappen.', speed: 'Für die Beine Rucksack mit 8–12 kg oder die Kettlebell (12 kg), Wiederholungen bleiben gleich.', half: 'Gewicht halten, nur 2 Sätze. Das Laufen hat jetzt Vorrang.', taper: 'Nur 1–2 Sätze ohne Gewicht.' };

function strength(which, p, w) {
  return { type: 'strength', title: `Kraft ${which} zu Hause`, min: p.id === 'taper' ? 30 : 40, upper: p.id === 'taper' ? null : which === 'A' ? UPPER_A : UPPER_B, sets: (p.id === 'base' && w % 4 === 0) || w > 30 ? 2 : 3, exercises: which === 'A' ? EX_A : EX_B, note: LOAD[p.id], why: WHY.strength };
}

export function buildWeek(w) {
  const [tue, thu, sat, sun] = KM[w - 1], p = phaseOf(w), monday = addDays(START, (w - 1) * 7);
  const run = (type, title, km, steps, why) => ({ type, title, km, steps, min: total(steps), why });
  const easy = (km, title = 'Lockerer Lauf') => run('easy', title, km, easySteps(w, km, p.pace), WHY.easy);
  const rest = (text = 'Kein Training. Der Körper wird in der Pause stärker, nicht im Lauf.') => ({ type: 'rest', title: 'Ruhetag', min: 0, why: text });

  let thursday;
  if (AEROBIC_TEST.includes(w)) {
    thursday = run('test', 'Zone-2-Test', thu, [WARM, { label: 'Gleichmäßig in der Mitte von Zone 2', detail: 'Immer dieselbe flache Strecke. Steuere nur nach Puls, nicht nach Tempo.', min: Math.round(thu * p.pace / 60), zone: 2 }, COOL], WHY.test);
  } else if (QUALITY[w]) {
    const [label, detail, min] = QUALITY[w];
    const race = w >= 31;
    const fastKm = min * 60 / (race ? 385 : 400);
    const around = Math.max(12, Math.round((thu - fastKm) * p.pace / 60));
    thursday = run('quality', race ? 'Renntempo' : w >= 23 ? 'Schwellenlauf' : 'Tempospiel', thu, [
      { label: 'Einlaufen', detail: 'Locker in Zone 2', min: Math.ceil(around / 2), zone: 2 },
      { label, detail, min, zone: race ? 3 : 4 },
      { label: 'Auslaufen', detail: 'Zurück in Zone 2', min: Math.floor(around / 2), zone: 2 }], WHY.quality);
  } else if (w >= 9 && w <= 15) {
    const n = w < 13 ? 4 : 6, steps = easySteps(w, thu, p.pace);
    steps.splice(2, 0, { label: `${n} × 20 s Steigerung`, detail: 'Dazwischen 90 s gehen. Flott, aber locker.', min: n * 2, zone: 3 });
    thursday = run('easy', 'Locker mit Steigerungen', thu, steps, WHY.strides);
  } else thursday = easy(thu);

  let sunday;
  if (w === WEEKS) {
    sunday = run('race', 'Halbmarathon Köln', HM_KM, [
      { label: 'km 1–5 bremsen', detail: 'Langsamer, als es sich richtig anfühlt', min: 33, zone: 3 },
      { label: 'km 6–16 Rhythmus', detail: 'Zieltempo, an jeder Station trinken', min: 69, zone: 3 },
      { label: 'km 17–21,1', detail: 'Was noch da ist, darf raus', min: 31, zone: 4 }], 'Dafür hast du seit Januar trainiert. Vertrau dem Plan und starte ruhig.');
  } else if (w === 22 || w === 30) {
    sunday = run('race', w === 22 ? '10 km zur Standortbestimmung' : '10 km unter 60 Minuten', sun, [
      { label: '1 km einlaufen', detail: 'Plus 3 kurze Steigerungen', min: 10, zone: 2 },
      { label: '10 km zügig', detail: w === 22 ? 'Gleichmäßig. Der letzte Kilometer ist der schnellste.' : 'Jeder Kilometer in 5:55–6:00. Die ersten zwei nicht schneller.', min: w === 22 ? 62 : 60, zone: 4 },
      { label: '1 km auslaufen', detail: 'Gehen ist erlaubt', min: 10, zone: 1 }], 'Das Ergebnis bestimmt deine Trainingstempi und die Zielzeit für den Halbmarathon.');
  } else sunday = run('long', 'Langer Lauf', sun, easySteps(w, sun, p.pace), WHY.long);

  const days = [
    w === WEEKS ? rest() : strength('A', p, w),
    easy(tue),
    w < 18 ? { type: 'bike', title: 'Rad oder Spaziergang', min: 40, optional: true, steps: [{ label: 'Locker bewegen', detail: 'Zone 1 bis untere Zone 2', min: 40, zone: 1 }], why: WHY.bike } : rest(),
    thursday,
    w >= 38 ? rest('Kein Krafttraining mehr so kurz vor dem Rennen.') : strength('B', p, w),
    sat ? easy(sat, 'Kurzer lockerer Lauf') : rest(),
    sunday,
  ].map((s, i) => ({ ...s, id: `w${w}d${i}`, date: addDays(monday, i), week: w, day: i }));
  return { n: w, phase: p, monday, light: isLight(w), km: +(tue + thu + sat + sun).toFixed(1), days };
}
export const PLAN = Array.from({ length: WEEKS }, (_, i) => buildWeek(i + 1));
export const isRun = (s) => 'km' in s;
export const weekOf = (date) => Math.floor(diffDays(START, date) / 7) + 1;
export const sessionOn = (date) => PLAN[weekOf(date) - 1]?.days.find((d) => d.date === date);

/** Macht aus einem Lauf einen lockeren mit höchstens `km` Kilometern. */
function soften(s, km, walk, reason) {
  const long = s.day === 6, dist = Math.min(km, s.km), steps = easySteps(walk ? Math.min(s.week, 8) : s.week, dist, phaseOf(s.week).pace);
  return { ...s, type: long ? 'long' : 'easy', title: long ? 'Langer Lauf' : 'Lockerer Lauf', km: dist, steps, min: total(steps), why: `${reason} ${long ? WHY.long : WHY.easy}`, changed: true };
}

/** Zwei zu harte Läufe innerhalb von sieben Tagen: die nächsten sieben Tage werden leichter. */
export function easeFrom(feel) {
  const hard = Object.values(feel).filter((f) => f.v === 'hard').map((f) => f.date).sort(), out = [];
  let first = null;
  for (const d of hard) {
    if (first && diffDays(first, d) < 7) { out.push({ from: addDays(d, 1), to: addDays(d, 7) }); first = null; } else first = d;
  }
  return out;
}

/** Regeln nach einer Pause: Startumfang, Tage ohne Tempo, ab wann wieder mit Gehpausen. */
export function comeback(days, reason) {
  const r = days <= 3 ? { start: 1, calm: 3 } : days <= 7 ? { start: 0.8, calm: 7 } : days <= 14 ? { start: 0.65, calm: 14 } : days <= 28 ? { start: 0.5, calm: 21 } : { start: 0.4, calm: 28 };
  return { ...r, calm: reason === 'away' ? r.calm : Math.max(r.calm, 7), walk: days > 7 };
}
const STEP = 0.15; // Zuwachs pro Woche, gemessen am Umfang vor der Pause

/**
 * Plan mit eingerechneten Pausen. Der Renntag bleibt fest, Verpasstes wird nicht nachgeholt.
 * breaks: [{ from, to, reason }], to fehlt bei einer laufenden Pause.
 * keep(session): true, wenn die Einheit trotz Pause schon erledigt ist.
 */
export function adaptPlan(breaks, today, keep = () => false, { order = {}, ease = [] } = {}) {
  // `day` bleibt die ursprüngliche Rolle der Einheit, `date` ist der Tag, an dem sie stattfindet.
  const plan = PLAN.map((w) => ({ ...w, days: (order[w.n] || [0, 1, 2, 3, 4, 5, 6]).map((from, i) => ({ ...w.days[from], date: addDays(w.monday, i), ...(from !== i && { moved: true }) })) }));
  const all = () => plan.flatMap((w) => w.days);
  for (const b of [...breaks].sort((x, y) => x.from.localeCompare(y.from))) {
    const to = b.to || (b.from > today ? b.from : today), length = diffDays(b.from, to) + 1, rule = comeback(length, b.reason), back = addDays(to, 1);
    // Gewohnter Umfang je Wochentag: das Maximum der vier Wochen vor der Pause
    const base = [0, 1, 2, 3, 4, 5, 6].map((day) => Math.max(0, ...all().filter((s) => s.day === day && isRun(s) && s.date < b.from && s.date >= addDays(b.from, -28)).map((s) => s.km)) || (day === 5 ? 3 : KM[0][{ 1: 0, 3: 1, 6: 3 }[day]] || 3));
    for (const w of plan) w.days = w.days.map((s) => {
      if (s.date >= b.from && s.date <= to) return s.type === 'rest' || keep(s) ? s : { id: s.id, date: s.date, week: s.week, day: s.day, type: 'rest', title: 'Pause', min: 0, paused: true, why: 'Wird nicht nachgeholt.' };
      if (s.date < back || s.date === RACE) return s;
      const since = diffDays(back, s.date), calm = since < rule.calm;
      if (s.type === 'strength') return calm ? { ...s, note: 'Wiedereinstieg: nur 2 Sätze und ohne Zusatzgewicht. Der Oberkörper-Teil fällt noch weg.', sets: 2, min: 30, upper: null, changed: true } : s;
      if (!isRun(s)) return s;
      const cap = length <= 3 ? Infinity : base[s.day] * (rule.start + STEP * Math.floor(since / 7));
      const hard = ['quality', 'race'].includes(s.type) || s.title === 'Locker mit Steigerungen', km = Math.max(2, Math.round(Math.min(s.km, cap) * 2) / 2);
      if (km >= s.km && !(calm && hard)) return s;
      return soften(s, km, rule.walk && calm, 'Angepasst nach deiner Pause.');
    });
  }
  for (const e of ease) for (const w of plan) w.days = w.days.map((s) => (isRun(s) && s.date >= e.from && s.date <= e.to && s.date !== RACE ? soften(s, Math.max(2, Math.round(s.km * 1.6) / 2), false, 'Kürzer, weil dir zwei Läufe zu hart waren.') : s));
  return plan;
}
