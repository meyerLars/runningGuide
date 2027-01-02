// Was das Widget bekommt: nur der Plan. Keine Pulswerte, keine Gründe für Pausen, keine Knie-Angaben.
import { addDays, weekOf, PLAN, START, RACE } from './plan.js';

const SHORT = { 'Halbmarathon Köln': 'Halbmarathon', 'Locker mit Steigerungen': 'Steigerungslauf', '10 km zur Standortbestimmung': '10-km-Test', '10 km unter 60 Minuten': '10 km unter 60', 'Kurzer lockerer Lauf': 'Kurzer Lauf', 'Rad oder Spaziergang': 'Rad oder Gehen' };
const short = (s) => SHORT[s.title] || s.title.replace(' zu Hause', '');
function detail(s) {
  if (s.type === 'rest') return '';
  if (s.exercises) return s.upper ? 'Ganzkörper' : 'Beine und Rumpf';
  const main = [...(s.steps || [])].sort((a, b) => b.min - a.min)[0];
  return main ? main.label.replace('Gleichmäßig in der Mitte von Zone 2', 'Gleichmäßig in Zone 2') : '';
}
const kind = (s) => (['rest', 'strength', 'bike', 'race'].includes(s.type) ? s.type : 'run');
/** [Datum, Art, Titel, km, Minuten, Hinweis, erledigt, freiwillig] */
export const compact = (days, isDone = () => false) => days.map((s) => [s.date, kind(s), short(s), s.km || 0, s.min || 0, detail(s), isDone(s) ? 1 : 0, s.optional ? 1 : 0]);
/** Ab Montag dieser Woche, damit das Widget sechs Wochen ohne geöffnete App auskommt. */
export function widgetData(days, today, isDone) {
  const monday = addDays(START, (Math.max(1, weekOf(today)) - 1) * 7), end = addDays(monday, 42);
  return { v: 1, race: RACE, days: compact(days.filter((d) => d.date >= monday && d.date < end), isDone) };
}
export const baseData = () => ({ v: 1, race: RACE, days: compact(PLAN.flatMap((w) => w.days)) });
