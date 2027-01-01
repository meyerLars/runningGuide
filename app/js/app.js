import { PLAN, START, RACE, WEEKS, PHASES, addDays, diffDays, weekOf, sessionOn, isRun } from './plan.js';
import { zones, zoneSplit, efficiency, projection, halfFrom10k, isRunAct, clock, num } from './metrics.js';
import * as store from './store.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view'), sheet = $('#sheet'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmt = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('de-DE', { ...o, timeZone: 'UTC' });
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 13l4.5 4.5L19 7"/></svg>';
const TABS = ['today', 'plan', 'form', 'setup'];

let tab = 'today', picked = null, strava = { status: 'loading', data: store.cached() };
const acts = () => strava.data?.activities || [];
const runs = () => acts().filter(isRunAct);
const z = () => zones(store.get().maxHr);
const pulse = (zone) => { if (!store.get().maxHr) return ''; const { bounds: b } = z(); return [`unter ${b[0]}`, `${b[0]}–${b[1]}`, `${b[1] + 1}–${b[2]}`, `${b[2] + 1}–${b[3]}`][zone - 1]; };

const ranOn = (date) => runs().filter((a) => a.date === date).reduce((s, a) => s + a.km, 0);
/** Von Hand abgehakt ('swap': Ersatz statt Lauf, zählt keine km), oder Strava kennt an dem Tag einen Lauf mit mindestens 70 % der Strecke. */
function isDone(s) {
  const manual = store.get().done[s.id];
  return manual ?? (isRun(s) && ranOn(s.date) >= s.km * 0.7);
}
const kmDone = (w) => w.days.filter(isRun).reduce((sum, s) => sum + (ranOn(s.date) || (isDone(s) === true ? s.km : 0)), 0);
const kind = (s) => (s.type === 'rest' ? 'rest' : s.type === 'strength' ? 'strength' : 'run');
const mark = (s) => `<span class="mark ${s.type === 'bike' ? '' : kind(s)} ${isDone(s) ? 'done' : ''}">${s.type === 'rest' ? '' : CHECK}</span>`;
const stepBar = (steps) => `<div class="bar" aria-hidden="true">${steps.map((s, i) => `<i class="z${s.zone}" style="flex:${s.min};--i:${i}"></i>`).join('')}</div>`;

/** Knie-Ampel: Gelb nimmt Stöße raus, Rot streicht das Training. */
function adapted(s, knee) {
  if (!knee || knee === 'ok' || s.type === 'rest' || s.date !== today()) return s;
  if (knee === 'pain') return { ...s, type: 'rest', title: 'Heute Pause', min: 0, km: undefined, steps: null, exercises: null, swapped: true, why: 'Bei Schmerz, Schwellung oder Instabilität kein Training. Nichts nachholen.' };
  if (isRun(s)) return { ...s, type: 'bike', title: 'Rad statt Lauf', min: 30, km: undefined, swapped: true, why: 'Gleicher Reiz für die Ausdauer, ohne Stöße aufs Knie.', steps: [{ label: 'Locker radeln', detail: 'Leichter Gang, hohe Frequenz. Wenn es zieht, aufhören.', min: 30, zone: 2 }] };
  return s;
}
function kneeAlert() {
  const last = Array.from({ length: 7 }, (_, i) => store.get().knee[addDays(today(), -i)]);
  const red = last.filter((k) => k === 'pain').length, yellow = last.filter((k) => k === 'bit').length;
  return red >= 2 || red + yellow >= 3;
}

function coach() {
  const r = runs().filter((a) => a.hr).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!r || !store.get().maxHr || diffDays(r.date, today()) > 7) return null;
  const over = Math.round(r.hr - z().hi), when = r.date === today() ? 'Heute' : `Am ${fmt(r.date)}`, hard = ['quality', 'race'].includes(sessionOn(r.date)?.type);
  if (hard) return { text: `${when}: ${num(r.km)} km mit Ø ${Math.round(r.hr)} Puls. Das sollte anstrengend sein. Die nächste Einheit ist wieder locker.` };
  if (over > 0) return { warn: true, text: `${when}: ${num(r.km)} km mit Ø ${Math.round(r.hr)} Puls. Das liegt ${over} Schläge über Zone 2. Lauf nächstes Mal deutlich langsamer und geh, sobald du über ${z().hi} kommst.` };
  return { text: `${when}: ${num(r.km)} km mit Ø ${Math.round(r.hr)} Puls. Genau richtig. So wächst deine Grundlage.` };
}

/* ---------- Heute ---------- */
function todayView() {
  const t = today(), w = PLAN[Math.min(Math.max(weekOf(t), 1), WEEKS) - 1], left = diffDays(t, RACE), before = t < START;
  if (!picked || !w.days.some((d) => d.date === picked)) picked = before ? START : t > RACE ? RACE : t;
  const base = w.days.find((d) => d.date === picked), knee = store.get().knee[t], s = adapted(base, knee), tip = coach();
  const plan = w.days.filter(isRun).reduce((a, d) => a + d.km, 0), km = kmDone(w);
  return `<div class="stack">
  <header><p class="soft">${before ? `Start in ${diffDays(t, START)} ${diffDays(t, START) === 1 ? 'Tag' : 'Tagen'}` : `Woche ${w.n} von ${WEEKS}`}</p><h1>${w.phase.name}</h1></header>
  <div class="track" data-progress="${Math.min(km / plan, 1)}">
    <svg viewBox="0 0 360 226" fill="none" aria-hidden="true">
      <rect class="band" x="30" y="30" width="300" height="166" rx="83" stroke-width="56"/>
      <rect class="lane" x="3.5" y="3.5" width="353" height="219" rx="109.5" stroke-width="1.5"/><rect class="lane" x="21" y="21" width="318" height="184" rx="92" stroke-width="1.5"/><rect class="lane" x="39" y="39" width="282" height="148" rx="74" stroke-width="1.5"/><rect class="lane" x="56.5" y="56.5" width="247" height="113" rx="56.5" stroke-width="1.5"/>
      <path stroke="var(--lane)" stroke-width="3" d="M180 168v56"/>
      <path class="go" stroke-width="7" stroke-linecap="round" pathLength="1" stroke-dasharray="0 2" d="M180 196H113a83 83 0 0 1 0-166H247a83 83 0 0 1 0 166z"/>
      <circle class="runner" r="10" cx="180" cy="196"/>
    </svg>
    <div class="infield"><b class="num" data-count="${Math.max(left, 0)}">${Math.max(left, 0)}</b><span class="small">${left === 1 ? 'Tag' : 'Tage'} bis Köln</span></div>
  </div>
  <p class="small"><strong class="num">${num(km)} von ${num(plan)} km</strong> <span class="soft">${before ? 'in der ersten Woche' : 'in dieser Woche'}</span></p>
  ${kneeAlert() ? '<p class="note warn"><strong>Dein Knie meldet sich wiederholt.</strong> Pausiere das Laufen und lass es ärztlich oder physiotherapeutisch anschauen, bevor du weitermachst.</p>' : ''}
  ${!store.get().maxHr ? '<button class="btn press" data-go="setup">Maximalpuls eintragen</button>' : ''}
  <div class="week" role="group" aria-label="Wochentage">${w.days.map((d, i) => `<button class="day press" data-day="${d.date}" aria-pressed="${d.date === picked}" aria-label="${DAYS[i]}, ${d.title}${isDone(d) ? ', erledigt' : ''}">${DAYS[i]}${mark(d)}<span class="num">${+d.date.slice(8)}</span></button>`).join('')}</div>
  <div class="legend small soft"><span><i class="mark run"></i>Laufen</span><span><i class="mark strength"></i>Kraft</span><span><i class="mark"></i>Freiwillig</span></div>
  ${sessionCard(s)}
  ${tip ? `<p class="note ${tip.warn ? 'warn' : ''}">${tip.text}</p>` : ''}
  ${before ? '' : `<section class="card"><h2>Wie geht es dem Knie?</h2><div class="knee" role="group" aria-label="Kniezustand">${[['ok', 'Gut'], ['bit', 'Zwickt'], ['pain', 'Schmerzt']].map(([k, l]) => `<button class="press" data-knee="${k}" aria-pressed="${knee === k}">${l}</button>`).join('')}</div>
  ${knee === 'bit' ? '<p class="small soft" style="margin-top:.75rem">Läufe von heute werden zu Radfahren. Lass Kraftübungen weg, die ziehen.</p>' : ''}</section>`}
  </div>`;
}
function sessionCard(s) {
  const when = s.date === today() ? 'Heute' : fmt(s.date, { weekday: 'long', day: 'numeric', month: 'long' });
  if (s.type === 'rest') return `<section class="card"><p class="soft small">${when}</p><h2>${s.title}</h2><p class="soft" style="margin-top:.5rem">${s.why}</p></section>`;
  return `<button class="card session press" data-open="${s.date}"><span class="soft small">${when}${s.optional ? ', freiwillig' : ''}</span><h2>${s.title}</h2>
  <div class="facts">${s.km ? `<div><b class="num">${num(s.km)} km</b><span class="small soft">Strecke</span></div>` : ''}<div><b class="num">${s.min} min</b><span class="small soft">ungefähr</span></div>${s.steps && store.get().maxHr && !['quality', 'race'].includes(s.type) ? `<div><b class="num">${pulse(s.type === 'bike' && !s.swapped ? 1 : 2)}</b><span class="small soft">Puls</span></div>` : ''}</div>
  ${s.steps ? stepBar(s.steps) : ''}<span class="more">${isDone(s) ? 'Erledigt' : 'Ablauf ansehen'}<span aria-hidden="true">›</span></span></button>`;
}

/* ---------- Plan ---------- */
function planView() {
  const now = weekOf(today()), max = Math.max(...PLAN.map((w) => w.days.reduce((a, d) => a + (d.km || 0), 0)));
  return `<h1>39 Wochen bis 21,1 km</h1><p class="soft" style="margin:.5rem 0 1.5rem">Vier Blöcke, dann Köln. Jede vierte Woche etwa ist leichter.</p>
  <div class="season"><div class="rail" aria-hidden="true"><i></i></div>${PHASES.map((p) => `<section><div class="phase"><h2>${p.name}</h2><p class="soft small">${fmt(PLAN[p.from - 1].monday)} bis ${fmt(addDays(PLAN[p.to - 1].monday, 6))}</p><p style="margin-top:.375rem">${p.text}</p></div>
  ${PLAN.slice(p.from - 1, p.to).map((w) => { const km = w.days.reduce((a, d) => a + (d.km || 0), 0); return `<article class="wk ${w.n === now ? 'now open' : ''} ${w.light ? 'light' : ''}" id="wk${w.n}"><button class="press" aria-expanded="${w.n === now}"><span><span class="n num">${w.n}</span><br><span class="small soft">${fmt(w.monday)}</span></span><span class="kmbar" style="width:${km / max * 100}%"></span><span class="num">${num(km)} km</span></button>
  <div class="fold"><div>${w.days.map((d, i) => `<button class="row" data-open="${d.date}" ${d.type === 'rest' ? 'disabled' : ''}><span class="soft small">${DAYS[i]}</span>${mark(d)}<span>${d.title}</span><span class="num soft small">${d.km ? num(d.km) + ' km' : d.min ? d.min + ' min' : ''}</span></button>`).join('')}</div></div></article>`; }).join('')}</section>`).join('')}</div>`;
}

/* ---------- Form ---------- */
function formView() {
  const all = runs(), t = today(), hr = !!store.get().maxHr;
  const calc = `<section class="card reveal"><h2>Deine Halbmarathon-Zeit</h2><p class="soft small" style="margin-top:.25rem">Hochgerechnet aus der 10-km-Zeit</p>
    <div class="facts"><div><b class="num" id="t10"></b><span class="small soft">10 km</span></div><div><b class="num" id="thm"></b><span class="small soft">21,1 km</span></div><div><b class="num" id="tp"></b><span class="small soft">pro km</span></div></div>
    <input type="range" id="calc" min="2880" max="4200" step="30" value="3600" aria-label="10-km-Zeit">
    <p class="small soft">Gilt nur, wenn du vorher die langen Läufe gemacht hast. Ohne sie wird es langsamer.</p></section>`;
  if (!all.length) return `<div class="stack"><h1>Form</h1><section class="card"><h2>Noch keine Läufe von Strava</h2><p class="soft" style="margin:.5rem 0 1rem">Sobald Strava verbunden ist, siehst du hier Kilometer, Zone-2-Anteil und deine Entwicklung.</p><button class="btn press" data-go="setup">Strava verbinden</button></section>${calc}</div>`;

  const p = projection(all, t), month = all.filter((a) => a.date >= addDays(t, -27)), split = hr ? zoneSplit(month, z()) : null, sum = split && split.low + split.in + split.high;
  const pct = (v) => Math.round(v / sum * 100);
  const monday = addDays(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 12 }, (_, i) => { const m = addDays(monday, (i - 11) * 7); return { label: fmt(m), v: all.filter((a) => a.date >= m && a.date < addDays(m, 7)).reduce((s, a) => s + a.km, 0) }; });
  const eff = all.filter((a) => a.hr && a.km >= 2).sort((a, b) => a.date.localeCompare(b.date)).slice(-20).map((a) => ({ label: fmt(a.date), v: efficiency(a) }));
  return `<div class="stack"><h1>Form</h1>
  ${p ? `<section class="card"><h2>Stand heute</h2><div class="facts"><div><b class="num">${clock(p.t10)}</b><span class="small soft">10 km geschätzt</span></div><div><b class="num">${clock(p.half)}</b><span class="small soft">21,1 km geschätzt</span></div></div><p class="small soft" style="margin-top:.75rem">Aus deinem besten Lauf der letzten 90 Tage: ${num(p.from.km)} km am ${fmt(p.from.date, { day: 'numeric', month: 'long' })}. ${p.from.km < 8 ? 'Aus einer kurzen Strecke gerechnet, also eher zu optimistisch.' : ''}</p></section>` : ''}
  ${calc}
  ${sum ? `<section class="card reveal"><h2>${pct(split.in)} % deiner Laufzeit in Zone 2</h2><p class="soft small">Letzte 28 Tage, Puls ${z().lo}–${z().hi}. Ziel in der Grundlage: über 80 %.</p>
    <div class="split" role="img" aria-label="Unter Zone 2: ${pct(split.low)} Prozent, in Zone 2: ${pct(split.in)} Prozent, darüber: ${pct(split.high)} Prozent">${[['low', '#61727D'], ['in', 'var(--z2)'], ['high', 'var(--track)']].filter(([k]) => split[k]).map(([k, c]) => `<i style="flex:${split[k]};background:${c}">${pct(split[k]) >= 14 ? pct(split[k]) + ' %' : ''}</i>`).join('')}</div>
    <div class="keys small"><span style="--c:#61727D">Darunter</span><span style="--c:var(--z2)">Zone 2</span><span style="--c:var(--track)">Darüber</span></div></section>` : ''}
  ${chartCard('Kilometer pro Woche', 'Letzte 12 Wochen', columns(weeks), weeks, 'km', 'Woche ab')}
  ${eff.length > 2 ? chartCard('Meter pro Herzschlag', 'Steigt die Linie, wirst du bei gleichem Puls schneller', line(eff), eff, 'm', 'Lauf', 2) : ''}
  </div>`;
}
const chartCard = (title, sub, svg, data, unit, col, d = 1) => `<section class="card reveal" data-chart="${unit}" data-d="${d}"><h2>${title}</h2><p class="soft small">${sub}</p><p class="readout num" aria-live="polite"><strong>${num(data.at(-1).v, d)} ${unit}</strong> <span class="soft">${data.at(-1).label}</span></p>${svg}<details><summary>Als Tabelle</summary><table><thead><tr><th>${col}</th><th>${unit}</th></tr></thead><tbody>${data.map((x) => `<tr><td>${esc(x.label)}</td><td class="num">${num(x.v, d)}</td></tr>`).join('')}</tbody></table></details></section>`;
const hits = (data, x, w, unit, d) => data.map((p, i) => `<rect class="hit" x="${x(i) - w / 2}" y="0" width="${w}" height="140" tabindex="0" role="img" aria-label="${esc(p.label)}: ${num(p.v, d)} ${unit}" data-v="${num(p.v, d)}" data-l="${esc(p.label)}"/>`).join('');
function columns(data) {
  const top = Math.max(5, Math.ceil(Math.max(...data.map((d) => d.v)) / 5) * 5), slot = 292 / data.length, x = (i) => 28 + slot * (i + .5), y = (v) => 130 - v / top * 118;
  return `<svg class="chart" viewBox="0 0 320 154">${[0, top / 2, top].map((v) => `<path class="grid" d="M28 ${y(v)}H320"/><text x="0" y="${y(v) + 4}">${num(v)}</text>`).join('')}
  ${data.map((d, i) => d.v ? `<path class="col" style="--i:${i}" d="M${x(i) - 7} 130V${Math.min(y(d.v) + 4, 130)}q0-4 4-4h6q4 0 4 4V130z"/>` : '').join('')}<text x="28" y="150">${data[0].label}</text><text x="320" y="150" text-anchor="end">${data.at(-1).label}</text>${hits(data, x, slot, 'km', 1)}</svg>`;
}
function line(data) {
  const v = data.map((d) => d.v), lo = Math.floor(Math.min(...v) * 10) / 10, hi = Math.max(Math.ceil(Math.max(...v) * 10) / 10, lo + .1), slot = 284 / (data.length - 1), x = (i) => 32 + slot * i, y = (n) => 130 - (n - lo) / (hi - lo) * 118;
  return `<svg class="chart" viewBox="0 0 320 154">${[lo, hi].map((n) => `<path class="grid" d="M32 ${y(n)}H320"/><text x="0" y="${y(n) + 4}">${num(n)}</text>`).join('')}<path class="lineplot" pathLength="1" d="M${data.map((d, i) => `${x(i).toFixed(1)} ${y(d.v).toFixed(1)}`).join('L')}"/><circle cx="${x(data.length - 1)}" cy="${y(v.at(-1))}" r="5"/><text x="32" y="150">${data[0].label}</text><text x="320" y="150" text-anchor="end">${data.at(-1).label}</text>${hits(data, x, slot, 'm', 2)}</svg>`;
}

/* ---------- Setup ---------- */
const STATUS = {
  loading: 'Wird geladen …', nokey: 'Nicht verbunden. Die Anleitung steht in der README des Projekts.', nodata: 'Schlüssel gespeichert. Auf der Seite liegen noch keine Strava-Daten.',
  offline: 'Keine Verbindung. Du siehst den letzten Stand.', badkey: 'Der Schlüssel passt nicht. Kopiere DATA_KEY noch einmal vollständig.',
};
function setupView() {
  const s = store.get();
  const status = strava.status === 'ok' ? `Verbunden. Stand: ${new Date(strava.data.synced_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}` : STATUS[strava.status];
  return `<div class="stack"><h1>Setup</h1>
  <form class="card stack" id="hr-form"><h2>Pulszonen</h2><label class="field">Maximalpuls<input name="hr" type="number" inputmode="numeric" min="150" max="230" required value="${s.maxHr || ''}"></label>
  ${s.maxHr ? `<p>Deine Zone 2: <strong class="num">${z().lo}–${z().hi}</strong></p>` : ''}<p class="small soft">Nimm den höchsten Wert aus einem wirklich harten Lauf. Die Uhr am Handgelenk liegt manchmal daneben, deshalb zählt zusätzlich: In Zone 2 kannst du in ganzen Sätzen sprechen.</p><button class="btn press">Speichern</button></form>
  <form class="card stack" id="key-form"><h2>Strava</h2><p>${status}</p><label class="field">Schlüssel (DATA_KEY)<input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(s.key)}"></label><button class="btn press">Speichern und laden</button><p class="small soft">Neue Läufe holt GitHub tagsüber etwa alle zwei Stunden. Der Schlüssel bleibt auf diesem iPhone.</p></form>
  <section class="card"><h2>Wann du aufhörst</h2><p style="margin-top:.5rem">Instabiles Gefühl im Knie, Schwellung, Blockieren oder Schmerz, der am nächsten Tag noch da ist: kein Lauf, sondern ärztlich abklären. Diese App ersetzt keine medizinische Beratung.</p></section></div>`;
}

/* ---------- Blatt ---------- */
function openSheet(date) {
  const s = adapted(sessionOn(date), store.get().knee[today()]);
  if (!s || s.type === 'rest') return;
  const sets = store.get().sets[s.id] || [];
  $('.sheet-body').innerHTML = `<button class="grab" data-close aria-label="Schließen"></button><p class="soft">${fmt(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1 id="sheet-title">${s.title}</h1><p style="margin:.75rem 0 1rem">${s.why}</p>
  ${s.steps ? `${stepBar(s.steps)}<ol class="steps" style="margin-top:.75rem">${s.steps.map((x, i) => `<li class="z${x.zone}" style="--i:${i}"><div><h3>${x.label}</h3><p class="small soft">${x.detail}</p>${store.get().maxHr && x.zone <= 2 ? `<p class="small num"><strong>Puls ${pulse(x.zone)}</strong></p>` : ''}</div><span class="num">${x.min} min</span></li>`).join('')}</ol>` : ''}
  ${s.exercises ? `<p class="note small">${s.note}</p>${s.exercises.map(([n, r, h], i) => `<button class="ex press" role="checkbox" aria-checked="${!!sets[i]}" data-set="${i}"><span class="tick">${CHECK}</span><span><span style="display:flex;justify-content:space-between;gap:1rem"><strong>${n}</strong><span class="num" style="white-space:nowrap">${r}</span></span><span class="small soft">${h}</span></span></button>`).join('')}<p class="small soft">Leichtes Ziehen bis 2 von 10 ist in Ordnung. Darüber: Übung weglassen.</p>` : ''}
  <button class="btn press ${isDone(s) ? 'done' : ''}" data-done="${s.id}" style="margin-top:1rem">${isDone(s) ? 'Erledigt. Zurücknehmen?' : 'Als erledigt abhaken'}</button>`;
  sheet.dataset.id = s.id;
  sheet.scrollTop = 0; sheet.style.translate = '';
  sheet.showModal();
}
// Blatt am Griff nach unten ziehen
let drag = null;
sheet.addEventListener('pointerdown', (e) => { if (e.target.closest('.grab')) { drag = { y: e.clientY, t: e.timeStamp, dy: 0 }; e.target.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; } });
sheet.addEventListener('pointermove', (e) => { if (drag) { drag.dy = Math.max(0, e.clientY - drag.y); sheet.style.translate = `0 ${drag.dy}px`; } });
const drop = (e) => {
  if (!drag) return;
  const fast = drag.dy / Math.max(1, e.timeStamp - drag.t) > .5 && drag.dy > 20, far = drag.dy > 120;
  drag = null; sheet.style.transition = ''; sheet.style.translate = '';
  if (fast || far) sheet.close();
};
sheet.addEventListener('pointerup', drop); sheet.addEventListener('pointercancel', drop);

function burst(el) {
  if (calm.matches) return;
  const r = el.getBoundingClientRect(), css = getComputedStyle(document.documentElement);
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('i'), a = -Math.PI * (.1 + .8 * i / 21), d = 90 + Math.random() * 130;
    p.className = 'burst'; p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top}px;background:${css.getPropertyValue(['--track', '--z2', '--ink'][i % 3])}`;
    sheet.append(p);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    p.animate([{ transform: 'translate(0,0) scale(.4)' }, { transform: `translate(${x}px,${y}px) rotate(${x}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${x * 1.25}px,${y + 190}px) rotate(${x * 3}deg)`, opacity: 0 }], { duration: 1000 + Math.random() * 350, easing: 'cubic-bezier(.15,.7,.4,1)' }).finished.then(() => p.remove());
  }
}

/* ---------- Darstellung ---------- */
let lastProgress = 0;
function after(fresh) {
  const track = $('.track');
  if (track) {
    const path = $('.go', track), dot = $('.runner', track), len = path.getTotalLength(), to = +track.dataset.progress, from = fresh ? 0 : lastProgress, t0 = performance.now(), count = $('[data-count]', track), n = +count.dataset.count;
    lastProgress = to;
    const frame = (now) => {
      if (!track.isConnected) return;
      const k = calm.matches ? 1 : Math.min((now - t0) / 1300, 1), e = 1 - (1 - k) ** 4, v = from + (to - from) * e, pt = path.getPointAtLength(v * len);
      path.setAttribute('stroke-dasharray', `${v} 2`); path.style.visibility = v ? 'visible' : 'hidden'; dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
      if (fresh) count.textContent = Math.round(n + (1 - e) * 60);
      if (k < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  const calc = $('#calc');
  if (calc) { const f = () => { const h = halfFrom10k(+calc.value); $('#t10').textContent = clock(+calc.value); $('#thm').textContent = clock(h); $('#tp').textContent = clock(h / 21.0975); calc.setAttribute('aria-valuetext', `10 Kilometer in ${clock(+calc.value)}, Halbmarathon in ${clock(h)}`); }; calc.oninput = f; f(); }
}
function render(fresh = false) {
  view.innerHTML = { today: todayView, plan: planView, form: formView, setup: setupView }[tab]();
  $$('[data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('.tabs').style.setProperty('--tab', TABS.indexOf(tab));
  after(fresh);
}
function go(next) {
  if (next === tab) return scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  document.documentElement.style.setProperty('--dir', TABS.indexOf(next) > TABS.indexOf(tab) ? 1 : -1);
  const swap = () => { tab = next; render(true); scrollTo(0, 0); if (tab === 'plan' && weekOf(today()) > 2) $(`#wk${weekOf(today())}`)?.scrollIntoView({ block: 'center' }); view.focus({ preventScroll: true }); };
  document.startViewTransition && !calm.matches ? document.startViewTransition(swap) : swap();
}
async function refresh() { strava = await store.loadStrava(); if (!sheet.open && !view.contains(document.activeElement?.closest('input'))) render(); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (e.target === sheet) return sheet.close();
  if (!b) return;
  const d = b.dataset;
  if (d.tab || d.go) go(d.tab || d.go);
  else if (d.day) { picked = d.day; render(); $(`[data-day="${picked}"]`).focus({ preventScroll: true }); }
  else if (d.open) openSheet(d.open);
  else if ('close' in d) sheet.close();
  else if (d.knee) { const k = { ...store.get().knee }; k[today()] === d.knee ? delete k[today()] : (k[today()] = d.knee); store.set({ knee: k }); render(); $(`[data-knee="${d.knee}"]`).focus({ preventScroll: true }); }
  else if (d.set) {
    const id = sheet.dataset.id, sets = [...(store.get().sets[id] || [])], on = !sets[d.set];
    sets[d.set] = on; store.set({ sets: { ...store.get().sets, [id]: sets } }); b.setAttribute('aria-checked', on);
  } else if (d.done) {
    const s = PLAN.flatMap((w) => w.days).find((x) => x.id === d.done), on = !isDone(s);
    store.set({ done: { ...store.get().done, [d.done]: on && adapted(s, store.get().knee[today()]).swapped ? 'swap' : on } });
    b.classList.toggle('done', on); b.textContent = on ? 'Erledigt' : 'Als erledigt abhaken'; $('#live').textContent = on ? 'Einheit erledigt' : 'Einheit wieder offen';
    if (on) { burst(b); setTimeout(() => sheet.open && sheet.dataset.id === d.done && isDone(s) && sheet.close(), calm.matches ? 300 : 950); }
  } else if (b.matches('.wk > button')) { const open = b.parentElement.classList.toggle('open'); b.setAttribute('aria-expanded', open); }
});
sheet.addEventListener('close', () => { const y = scrollY, open = $$('.wk.open').map((w) => w.id); render(); if (tab === 'plan') $$('.wk').forEach((w) => { const o = open.includes(w.id); w.classList.toggle('open', o); $('button', w).setAttribute('aria-expanded', o); }); scrollTo(0, y); });
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === 'hr-form') { store.set({ maxHr: +f.get('hr') }); render(); $('#live').textContent = 'Gespeichert'; }
  else { store.set({ key: f.get('key').trim() }); document.activeElement?.blur(); strava = { status: 'loading', data: null }; render(); refresh(); }
});
const probe = (e) => { const h = e.target.closest?.('.hit'); if (h) { const c = h.closest('[data-chart]'); $('.readout', c).innerHTML = `<strong>${h.dataset.v} ${c.dataset.chart}</strong> <span class="soft">${esc(h.dataset.l)}</span>`; } };
for (const ev of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(ev, probe);
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (shown !== today()) { shown = today(); picked = null; } refresh(); } });

render(true); refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
