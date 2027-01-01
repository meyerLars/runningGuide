import { HM_KM, addDays } from './plan.js';

// Zone 2 als Anteil des Maximalpulses. Aus Handgelenkdaten, also ein Startwert.
export const zones = (max) => {
  const b = [0.64, 0.745, 0.82, 0.9].map((f) => Math.round(f * max));
  return { lo: b[0], hi: b[1], bounds: b };
};

// Riegel: t2 = t1 * (d2/d1)^1.06
export const riegel = (sec, from, to) => sec * (to / from) ** 1.06;
export const halfFrom10k = (sec) => riegel(sec, 10, HM_KM);

export const isRunAct = (a) => ['Run', 'TrailRun', 'VirtualRun'].includes(a.type);

/** Sekunden unter, in und über Zone 2. hist: { Puls: Sekunden } */
export function zoneSplit(acts, z) {
  const r = { low: 0, in: 0, high: 0 };
  for (const a of acts) for (const [hr, s] of Object.entries(a.hist || {})) {
    r[+hr < z.lo ? 'low' : +hr <= z.hi ? 'in' : 'high'] += s;
  }
  return r;
}
/** Meter pro Herzschlag. Steigt, wenn die Grundlage wächst. */
export const efficiency = (a) => (a.hr && a.sec ? (a.km * 1000) / (a.hr * a.sec / 60) : null);

/** Beste Hochrechnung auf 10 km aus Läufen ab 3 km der letzten 90 Tage. */
export function projection(acts, today) {
  const since = addDays(today, -90);
  let best = null;
  for (const a of acts) {
    if (!isRunAct(a) || a.km < 3 || a.date < since || a.date > today) continue;
    const t10 = riegel(a.sec, a.km, 10);
    if (!best || t10 < best.t10) best = { t10, half: halfFrom10k(t10), from: a };
  }
  return best;
}
export const clock = (s) => {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
export const num = (n, d = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: d });
