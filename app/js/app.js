import { PLAN, START, RACE, WEEKS, PHASES, addDays, diffDays, weekOf, isRun, adaptPlan, comeback, easeFrom, setsOf, UPPER_NOTE } from './plan.js';
import { zones, zoneSplit, efficiency, projection, halfFrom10k, isRunAct, milestones, clock, num } from './metrics.js';
import * as store from './store.js';
import { play } from './player.js';
import * as sync from './sync.js';
import { widgetData } from './widget-data.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view'), sheet = $('#sheet'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmt = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('de-DE', { ...o, timeZone: 'UTC' });
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 13l4.5 4.5L19 7"/></svg>';
const VERSION = 'VERSION'; // setzt der Workflow
const TABS = ['today', 'plan', 'form', 'setup'];

let tab = 'today', picked = null, editHr = false, strava = { status: 'loading', data: store.cached() };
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
// Pausen sind eingerechnet. Neu gebaut wird nur, wenn sich Daten ändern.
let memo = {};
function plan() {
  const s = store.get();
  if (memo.s !== s || memo.a !== strava.data || memo.t !== today()) memo = { s, a: strava.data, t: today(), plan: adaptPlan(s.breaks, today(), isDone, { order: s.order, ease: easeFrom(s.feel) }) };
  return memo.plan;
}
const sessionOn = (date) => plan()[weekOf(date) - 1]?.days.find((d) => d.date === date);
const REASON = { sick: 'Krank', injury: 'Verletzt', away: 'Keine Zeit' };
const currentBreak = () => store.get().breaks.find((b) => b.from <= today() && (!b.to || b.to >= today()));
const span = (b) => `${fmt(b.from)}${b.to === b.from ? '' : b.to ? ` bis ${fmt(b.to)}` : ', läuft noch'}`;
const kmDone = (w) => w.days.filter(isRun).reduce((sum, s) => sum + (ranOn(s.date) || (isDone(s) === true ? s.km : 0)), 0);
const kind = (s) => (s.type === 'rest' ? 'rest' : s.type === 'strength' ? 'strength' : 'run');
const mark = (s) => `<span class="mark ${s.type === 'bike' ? '' : kind(s)} ${isDone(s) ? 'done' : ''}">${s.type === 'rest' ? '' : CHECK}</span>`;
const stepBar = (steps) => `<div class="bar" aria-hidden="true">${steps.map((s, i) => `<i class="z${s.zone}" style="flex:${s.min};--i:${i}"></i>`).join('')}</div>`;

/** Knie-Ampel: Gelb nimmt Stöße raus, Rot streicht das Training. */
function adapted(s, knee) {
  if (!knee || knee === 'ok' || s.type === 'rest' || s.date !== today()) return s;
  if (knee === 'pain') return { ...s, type: 'rest', title: 'Heute Pause', min: 0, km: undefined, steps: null, exercises: null, upper: null, swapped: true, why: 'Bei Schmerz, Schwellung oder Instabilität kein Training. Nichts nachholen.' };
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
  const t = today(), w = plan()[Math.min(Math.max(weekOf(t), 1), WEEKS) - 1], left = diffDays(t, RACE), before = t < START;
  if (!picked || !w.days.some((d) => d.date === picked)) picked = before ? START : t > RACE ? RACE : t;
  const off = currentBreak();
  const base = w.days.find((d) => d.date === picked), knee = store.get().knee[t], s = adapted(base, knee), tip = coach();
  const goal = w.days.filter(isRun).reduce((a, d) => a + d.km, 0), km = kmDone(w);
  return `<div class="stack">
  <header><p class="soft">${before ? `Start in ${diffDays(t, START)} ${diffDays(t, START) === 1 ? 'Tag' : 'Tagen'}` : `Woche ${w.n} von ${WEEKS}`}</p><h1>${w.phase.name}</h1></header>
  <div class="track" data-progress="${goal ? Math.min(km / goal, 1) : 0}">
    <svg viewBox="0 0 360 226" fill="none" aria-hidden="true">
      <rect class="band" x="30" y="30" width="300" height="166" rx="83" stroke-width="56"/>
      <rect class="lane" x="3.5" y="3.5" width="353" height="219" rx="109.5" stroke-width="1.5"/><rect class="lane" x="21" y="21" width="318" height="184" rx="92" stroke-width="1.5"/><rect class="lane" x="39" y="39" width="282" height="148" rx="74" stroke-width="1.5"/><rect class="lane" x="56.5" y="56.5" width="247" height="113" rx="56.5" stroke-width="1.5"/>
      <path stroke="var(--lane)" stroke-width="3" d="M180 168v56"/>
      <path class="go" stroke-width="7" stroke-linecap="round" pathLength="1" stroke-dasharray="0 2" d="M180 196H113a83 83 0 0 1 0-166H247a83 83 0 0 1 0 166z"/>
      <circle class="runner" r="10" cx="180" cy="196"/>
    </svg>
    <div class="infield"><b class="num" data-count="${Math.max(left, 0)}">${Math.max(left, 0)}</b><span class="small">${left === 1 ? 'Tag' : 'Tage'} bis Köln</span></div>
  </div>
  <p class="small"><strong class="num">${num(km)} von ${num(goal)} km</strong> <span class="soft">${before ? 'in der ersten Woche' : 'in dieser Woche'}</span></p>
  ${kneeAlert() ? '<p class="note warn"><strong>Dein Knie meldet sich wiederholt.</strong> Pausiere das Laufen und lass es ärztlich oder physiotherapeutisch anschauen, bevor du weitermachst.</p>' : ''}
  ${!store.get().maxHr ? '<button class="btn press" data-go="setup">Maximalpuls eintragen</button>' : ''}
  <div class="week" role="group" aria-label="Wochentage">${w.days.map((d, i) => `<button class="day press" data-day="${d.date}" aria-pressed="${d.date === picked}" aria-label="${DAYS[i]}, ${d.title}${isDone(d) ? ', erledigt' : ''}">${DAYS[i]}${mark(d)}<span class="num">${+d.date.slice(8)}</span></button>`).join('')}</div>
  <div class="legend small soft"><span><i class="mark run"></i>Laufen</span><span><i class="mark strength"></i>Kraft</span><span><i class="mark"></i>Freiwillig</span></div>
  ${off ? breakCard(off) : ''}${off && picked === t ? '' : sessionCard(s)}
  ${off ? '' : backNote() || easeNote()}
  ${tip ? `<p class="note ${tip.warn ? 'warn' : ''}">${tip.text}</p>` : ''}
  ${before || off ? '' : `<section class="card"><h2>Wie geht es dem Knie?</h2><div class="knee" role="group" aria-label="Kniezustand">${[['ok', 'Gut'], ['bit', 'Zwickt'], ['pain', 'Schmerzt']].map(([k, l]) => `<button class="press" data-knee="${k}" aria-pressed="${knee === k}">${l}</button>`).join('')}</div>
  ${knee === 'bit' ? '<p class="small soft" style="margin-top:.75rem">Läufe von heute werden zu Radfahren. Lass Kraftübungen weg, die ziehen.</p>' : ''}</section>`}
  ${off ? '' : '<button class="btn plain press" data-break>Krank, verletzt oder keine Zeit?</button>'}
  </div>`;
}
const ADVICE = {
  sick: 'Kein Training, auch kein lockeres. Steig erst wieder ein, wenn du mindestens einen Tag ohne Beschwerden warst. Bei Fieber, Brustschmerz, Herzstolpern oder Atemnot: vorher ärztlich abklären.',
  injury: 'Kein Laufen. Steig erst wieder ein, wenn Alltag und Treppen schmerzfrei gehen. Betrifft es das Knie, hol dir vorher die Freigabe von Arzt oder Physio.',
  away: 'Alles gut. Was ausfällt, holst du nicht nach.',
};
function breakCard(b) {
  return `<section class="card"><p class="soft small">${span(b)}</p><h2>Pause: ${REASON[b.reason].toLowerCase()}, Tag ${diffDays(b.from, today()) + 1}</h2><p style="margin:.5rem 0 1rem">${ADVICE[b.reason]}</p><button class="btn press" data-back>${b.reason === 'away' ? 'Ich bin wieder da' : 'Ich bin wieder fit'}</button></section>`;
}
/** Hinweis, solange der Wiedereinstieg läuft. */
function backNote() {
  const t = today(), b = store.get().breaks.filter((x) => x.to && x.to < t).sort((x, y) => y.to.localeCompare(x.to))[0];
  if (!b) return '';
  const days = diffDays(b.from, b.to) + 1, r = comeback(days, b.reason), until = addDays(b.to, r.calm);
  if (t > until) return '';
  return `<p class="note"><strong>Wiedereinstieg nach ${days} ${days === 1 ? 'Tag' : 'Tagen'} Pause.</strong> Bis ${fmt(until, { day: 'numeric', month: 'long' })} kein Tempo${days > 3 ? ', die Läufe sind kürzer' : ''}.${days > 28 ? ' Nach so langer Pause zählt in Köln das Ankommen, nicht die Zeit.' : ''}</p>`;
}
const easeNote = () => { const e = easeFrom(store.get().feel).find((x) => x.to >= today()); return e ? `<p class="note"><strong>Eine Woche leichter.</strong> Zwei Läufe waren dir zu hart. Bis ${fmt(e.to, { day: 'numeric', month: 'long' })} sind die Läufe kürzer und ohne Tempo.</p>` : ''; };

/** Tauscht zwei Tage einer Woche. */
function swapDays(w, a, b) {
  const o = [...(store.get().order[w] || [0, 1, 2, 3, 4, 5, 6])]; [o[a], o[b]] = [o[b], o[a]];
  store.set({ order: { ...store.get().order, [w]: o } });
}
const heavy = (s) => s && ['long', 'quality', 'race'].includes(s.type);
function clash(date) {
  const a = sessionOn(date); if (!a) return '';
  const [prev, next] = [-1, 1].map((n) => sessionOn(addDays(date, n)));
  if (heavy(a) && (heavy(prev) || heavy(next))) return 'Jetzt liegen zwei harte Läufe direkt hintereinander. Besser ist ein Tag dazwischen.';
  if ((a.type === 'strength' && heavy(next)) || (heavy(a) && prev?.type === 'strength')) return 'Jetzt liegt Krafttraining direkt vor einem harten Lauf. Deine Beine werden müde sein.';
  return '';
}
function openMove(id, msg = '') {
  const w = plan().find((x) => x.days.some((d) => d.id === id)), from = w.days.findIndex((d) => d.id === id), s = w.days[from];
  $('.sheet-body').innerHTML = `<button class="grab" data-close aria-label="Schließen"></button><h1 id="sheet-title">${s.title} verschieben</h1><p style="margin:.75rem 0 1rem">Tippe auf den neuen Tag. Die beiden Tage tauschen.</p>${msg}
  ${w.days.map((d, i) => `<button class="row press" data-to="${i}" ${i === from || d.date < today() || d.date === RACE || d.paused ? 'disabled' : ''} ${i === from ? 'aria-current="true"' : ''}><span class="soft small">${DAYS[i]}</span>${mark(d)}<span>${d.title}</span><span class="soft small num">${fmt(d.date)}</span></button>`).join('')}<button class="btn plain press" data-close style="margin-top:1rem">Fertig</button>`;
  sheet.dataset.id = id; sheet.scrollTop = 0; if (!sheet.open) sheet.showModal();
}
const feelRow = (s) => `<section class="feel" ${isDone(s) ? '' : 'hidden'}><h3>Wie war der Lauf?</h3><div class="knee" role="group" aria-label="Wie war der Lauf?">${[['easy', 'Leicht'], ['ok', 'Passend'], ['hard', 'Zu hart']].map(([k, l]) => `<button class="press" data-feel="${k}" aria-pressed="${store.get().feel[s.id]?.v === k}">${l}</button>`).join('')}</div></section>`;

function openBreak() {
  $('.sheet-body').innerHTML = `<button class="grab" data-close aria-label="Schließen"></button><h1 id="sheet-title">Pause eintragen</h1><p style="margin:.75rem 0 1rem">Der Plan passt sich an. Der Renntag bleibt, danach steigst du schrittweise wieder ein.</p>
  <form id="break-form" class="stack"><fieldset class="reasons"><legend class="sr">Grund</legend>${Object.entries(REASON).map(([k, l], i) => `<label class="press"><input type="radio" name="reason" value="${k}" ${i ? '' : 'checked'}><span>${l}</span></label>`).join('')}</fieldset>
  <div class="dates"><label class="field">Von<input type="date" name="from" required min="${addDays(START, -7)}" max="${RACE}" value="${today()}"></label><label class="field">Bis<input type="date" name="to" max="${RACE}"></label></div>
  <p class="small soft">„Bis“ kannst du leer lassen. Dann läuft die Pause, bis du dich zurückmeldest.</p><p class="small" id="break-error" role="alert"></p><button class="btn press">Plan anpassen</button></form>`;
  sheet.dataset.id = ''; sheet.scrollTop = 0; sheet.style.translate = ''; sheet.showModal();
}
/** Überschneidungen werden zu einer Pause zusammengelegt. */
function addBreak(b) {
  const end = (x) => x.to || '9999', hit = store.get().breaks.filter((x) => x.from <= end(b) && end(x) >= b.from), last = [b, ...hit].map(end).sort().at(-1);
  const merged = { reason: b.reason, from: [b, ...hit].map((x) => x.from).sort()[0], to: last === '9999' ? null : last };
  store.set({ breaks: [...store.get().breaks.filter((x) => !hit.includes(x)), merged] });
}

function sessionCard(s) {
  const when = s.date === today() ? 'Heute' : fmt(s.date, { weekday: 'long', day: 'numeric', month: 'long' });
  if (s.type === 'rest') return `<section class="card"><p class="soft small">${when}</p><h2>${s.title}</h2><p class="soft" style="margin-top:.5rem">${s.why}</p></section>`;
  return `<button class="card session press" data-open="${s.date}"><span class="soft small">${when}${s.optional ? ', freiwillig' : ''}${s.changed ? ', angepasst' : s.moved ? ', verschoben' : ''}</span><h2>${s.title}</h2>
  <div class="facts">${s.km ? `<div><b class="num">${num(s.km)} km</b><span class="small soft">Strecke</span></div>` : ''}<div><b class="num">${s.min} min</b><span class="small soft">ungefähr</span></div>${s.steps && store.get().maxHr && !['quality', 'race'].includes(s.type) ? `<div><b class="num">${pulse(s.type === 'bike' && !s.swapped ? 1 : 2)}</b><span class="small soft">Puls</span></div>` : ''}</div>
  ${s.steps ? stepBar(s.steps) : ''}<span class="more">${isDone(s) ? 'Erledigt' : 'Ablauf ansehen'}<span aria-hidden="true">›</span></span></button>`;
}

/* ---------- Plan ---------- */
function planView() {
  const now = weekOf(today()), weeks = plan(), max = Math.max(...PLAN.map((w) => w.days.reduce((a, d) => a + (d.km || 0), 0)));
  return `<h1>39 Wochen bis 21,1 km</h1><p class="soft" style="margin:.5rem 0 1.5rem">Vier Blöcke, dann Köln. Jede vierte Woche etwa ist leichter.</p>
  <div class="season"><div class="rail" aria-hidden="true"><i></i></div>${PHASES.map((p) => `<section><div class="phase"><h2>${p.name}</h2><p class="soft small">${fmt(PLAN[p.from - 1].monday)} bis ${fmt(addDays(PLAN[p.to - 1].monday, 6))}</p><p style="margin-top:.375rem">${p.text}</p></div>
  ${weeks.slice(p.from - 1, p.to).map((w) => { const km = w.days.reduce((a, d) => a + (d.km || 0), 0); return `<article class="wk ${w.n === now ? 'now open' : ''} ${w.light ? 'light' : ''}" id="wk${w.n}"><button class="press" aria-expanded="${w.n === now}"><span><span class="n num">${w.n}</span><br><span class="small soft">${fmt(w.monday)}</span></span><span class="kmbar" style="width:${km / max * 100}%"></span><span class="num">${num(km)} km</span></button>
  <div class="fold"><div>${w.days.map((d, i) => `<button class="row" data-open="${d.date}" ${d.type === 'rest' ? 'disabled' : ''}><span class="soft small">${DAYS[i]}</span>${mark(d)}<span>${d.title}${d.changed ? '<br><span class="small soft">angepasst</span>' : ''}</span><span class="num soft small">${d.km ? num(d.km) + ' km' : d.min ? d.min + ' min' : ''}</span></button>`).join('')}</div></div></article>`; }).join('')}</section>`).join('')}</div>`;
}

/* ---------- Form ---------- */
function formView() {
  const all = runs(), t = today(), hr = !!store.get().maxHr;
  const planned = plan().flatMap((w) => w.days).filter((s) => isRun(s) && isDone(s) === true && !ranOn(s.date)), since = all.filter((a) => a.date >= START);
  const mile = milestones(Math.max(0, ...all.map((a) => a.km), ...planned.map((s) => s.km)), [...since, ...planned].reduce((a, x) => a + x.km, 0), Math.min(...all.filter((a) => a.km >= 10).map((a) => a.sec * 10 / a.km)));
  const goals = `<section class="card reveal"><h2>Meilensteine</h2>${mile.next.map((m) => `<div class="goal"><div class="line"><span>${m.title}</span><span class="num soft">${num(m.have)} von ${m.need} km</span></div><div class="meter"><i style="width:${m.have / m.need * 100}%"></i></div></div>`).join('')}${mile.done.length ? `<ul class="medals">${mile.done.map((m) => `<li>${CHECK}${m.title}</li>`).join('')}</ul>` : ''}</section>`;
  const calc = `<section class="card reveal"><h2>Deine Halbmarathon-Zeit</h2><p class="soft small" style="margin-top:.25rem">Hochgerechnet aus der 10-km-Zeit</p>
    <div class="facts"><div><b class="num" id="t10"></b><span class="small soft">10 km</span></div><div><b class="num" id="thm"></b><span class="small soft">21,1 km</span></div><div><b class="num" id="tp"></b><span class="small soft">pro km</span></div></div>
    <input type="range" id="calc" min="2880" max="4200" step="30" value="3600" aria-label="10-km-Zeit">
    <p class="small soft">Gilt nur, wenn du vorher die langen Läufe gemacht hast. Ohne sie wird es langsamer.</p></section>`;
  if (!all.length) return `<div class="stack"><h1>Form</h1><section class="card"><h2>Noch keine Läufe von Strava</h2><p class="soft" style="margin:.5rem 0 1rem">Sobald Strava verbunden ist, siehst du hier Kilometer, Zone-2-Anteil und deine Entwicklung.</p><button class="btn press" data-go="setup">Strava verbinden</button></section>${calc}${goals}</div>`;

  const p = projection(all, t), month = all.filter((a) => a.date >= addDays(t, -27)), split = hr ? zoneSplit(month, z()) : null, sum = split && split.low + split.in + split.high;
  const pct = (v) => Math.round(v / sum * 100);
  const monday = addDays(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 12 }, (_, i) => { const m = addDays(monday, (i - 11) * 7); return { label: fmt(m), v: all.filter((a) => a.date >= m && a.date < addDays(m, 7)).reduce((s, a) => s + a.km, 0) }; });
  const eff = all.filter((a) => a.hr && a.km >= 2).sort((a, b) => a.date.localeCompare(b.date)).slice(-20).map((a) => ({ label: fmt(a.date), v: efficiency(a) }));
  return `<div class="stack"><h1>Form</h1>
  ${p ? `<section class="card"><h2>Stand heute</h2><div class="facts"><div><b class="num">${clock(p.t10)}</b><span class="small soft">10 km geschätzt</span></div><div><b class="num">${clock(p.half)}</b><span class="small soft">21,1 km geschätzt</span></div></div><p class="small soft" style="margin-top:.75rem">Aus deinem besten Lauf der letzten 90 Tage: ${num(p.from.km)} km am ${fmt(p.from.date, { day: 'numeric', month: 'long' })}. ${p.from.km < 8 ? 'Aus einer kurzen Strecke gerechnet, also eher zu optimistisch.' : ''}</p></section>` : ''}
  ${calc}
  ${goals}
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
  ${!s.maxHr || editHr ? `<form class="card stack" id="hr-form"><h2>Maximalpuls</h2><label class="field">Schläge pro Minute<input name="hr" type="number" inputmode="numeric" min="150" max="230" required value="${s.maxHr || ''}"></label>
  <p class="small soft">Nimm den höchsten Wert aus einem wirklich harten Lauf. Die Uhr am Handgelenk liegt manchmal daneben, deshalb zählt zusätzlich: In Zone 2 kannst du in ganzen Sätzen sprechen.</p><button class="btn press">Speichern</button></form>` : ''}
  <form class="card stack" id="key-form"><h2>Strava</h2><p>${status}</p><label class="field">Schlüssel (DATA_KEY)<input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(s.key)}"></label><button class="btn press">Speichern und laden</button><p class="small soft">Neue Läufe holt GitHub tagsüber etwa alle zwei Stunden. Der Schlüssel bleibt auf diesem iPhone.</p></form>
  ${widgetCard()}
  <section class="card"><h2>Wann du aufhörst</h2><p style="margin-top:.5rem">Instabiles Gefühl im Knie, Schwellung, Blockieren oder Schmerz, der am nächsten Tag noch da ist: kein Lauf, sondern ärztlich abklären. Diese App ersetzt keine medizinische Beratung.</p></section>
  ${s.breaks.length ? `<section class="card"><h2>Eingetragene Pausen</h2>${s.breaks.map((b, i) => `<div class="line"><span>${REASON[b.reason]}<br><span class="small soft">${span(b)}</span></span><button class="link" data-unbreak="${i}" aria-label="Pause ${span(b)} löschen">Löschen</button></div>`).join('')}</section>` : ''}
  ${s.maxHr && !editHr ? `<p class="small soft line"><span class="num">Maximalpuls ${s.maxHr}, Zone 2 ${z().lo}–${z().hi}</span><button class="link" data-edit-hr>Ändern</button></p>` : ''}<p class="small soft">Version ${VERSION}</p></div>`;
}

/* ---------- Blatt ---------- */
function openSheet(date) {
  const raw = sessionOn(date), s = raw && adapted(raw, store.get().knee[today()]);
  if (!s || s.type === 'rest') return;
  const fuel = (s.type === 'long' && s.min >= 75) || s.date === RACE;
  const sets = store.get().sets[s.id] || [];
  const exRow = (off) => ([n, r, h], k) => { const i = off + k; return `<button class="ex press" role="checkbox" aria-checked="${!!sets[i]}" data-set="${i}"><span class="tick">${CHECK}</span><span><span style="display:flex;justify-content:space-between;gap:1rem"><strong>${n}</strong><span class="num" style="white-space:nowrap">${r.replace(/^\d+/, setsOf(s, r))}</span></span><span class="small soft">${h}</span></span></button>`; };
  $('.sheet-body').innerHTML = `<button class="grab" data-close aria-label="Schließen"></button><p class="soft">${fmt(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1 id="sheet-title">${s.title}</h1><p style="margin:.75rem 0 1rem">${s.why}</p>${s.date === RACE || isDone(s) ? '' : `<button class="btn plain press" data-move="${s.id}" style="margin-bottom:1rem">Auf anderen Tag verschieben</button>`}
  ${s.steps ? `${stepBar(s.steps)}<ol class="steps" style="margin-top:.75rem">${s.steps.map((x, i) => `<li class="z${x.zone}" style="--i:${i}"><div><h3>${x.label}</h3><p class="small soft">${x.detail}</p>${store.get().maxHr && x.zone <= 2 ? `<p class="small num"><strong>Puls ${pulse(x.zone)}</strong></p>` : ''}</div><span class="num">${x.min} min</span></li>`).join('')}</ol>` : ''}
  ${s.exercises ? `<p class="note small">${s.note}</p>${s.exercises.map(exRow(0)).join('')}${s.upper ? `<h2 style="margin-top:1.25rem">Oberkörper</h2><p class="small soft">${UPPER_NOTE}</p>${s.upper.map(exRow(s.exercises.length)).join('')}` : ''}<p class="small soft">Leichtes Ziehen bis 2 von 10 ist in Ordnung. Darüber: Übung weglassen.</p>` : ''}
  ${fuel ? `<p class="note small"><strong>Verpflegung:</strong> Alle 30 Minuten etwa 20–30 g Kohlenhydrate, zum Beispiel ein Gel, und dazu Wasser. ${s.date === RACE ? 'Nimm nur, was du im Training getestet hast.' : 'Übe das jetzt, nicht erst in Köln.'}</p>` : ''}
  ${s.date === RACE || isDone(s) ? '' : '<button class="btn go press" data-play style="margin-top:1rem">Geführt starten</button>'}${isRun(raw) && !s.swapped && s.date !== RACE && !isDone(s) ? '<p class="small soft" style="margin-top:.5rem">Der Timer braucht einen eingeschalteten Bildschirm. Den Lauf selbst zeichnest du weiter mit der Uhr auf. Die Intervalle kannst du dort auch als eigenes Training anlegen.</p>' : ''}
  <button class="btn press ${isDone(s) ? 'done' : 'plain'}" data-done="${s.id}" style="margin-top:1rem">${isDone(s) ? 'Erledigt. Zurücknehmen?' : 'Als erledigt abhaken'}</button>${isRun(s) && !s.swapped ? feelRow(s) : ''}`;
  sheet.dataset.id = s.id;
  sheet.scrollTop = 0; sheet.style.translate = '';
  if (!sheet.open) sheet.showModal();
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
const forWidget = () => widgetData(plan().flatMap((w) => w.days).map((s) => adapted(s, store.get().knee[today()])), today(), isDone);
store.onChange(() => sync.push(forWidget));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync.push(forWidget, true); });
function widgetCard() {
  const w = sync.info(), when = w.at && new Date(w.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  if (w.on) return `<section class="card stack"><h2>Widget</h2><p>${w.error ? `<strong>Nicht gesendet.</strong> ${w.error}` : 'Verbunden. Änderungen gehen automatisch ans Widget.'}</p><p class="small soft">Zuletzt gesendet: ${when}</p><label class="field">Kennung fürs Widget<input id="gist-id" readonly value="${esc(w.id)}"></label><button class="btn press" data-copy-id>Kennung kopieren</button><button class="link" data-unsync>Verbindung trennen</button></section>`;
  return `<form class="card stack" id="sync-form"><h2>Widget</h2><p>Zeigt die Einheit des Tages auf dem Home-Bildschirm und übernimmt Änderungen aus der App.</p><p class="small"><a href="https://github.com/settings/tokens/new?scopes=gist&description=Lauf-Widget" target="_blank" rel="noopener">GitHub-Token erstellen</a>: nur „gist“ angehakt lassen, Ablaufdatum nach dem Rennen wählen, kopieren und hier einfügen.</p><label class="field">Token<input name="token" type="password" required autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="small" id="sync-error" role="alert"></p><button class="btn press">Verbinden</button><p class="small soft">Gesendet werden nur Tag, Titel, Strecke, Dauer und ob du fertig bist. Wer die Kennung kennt, kann das lesen. Puls, Knie und Gründe für Pausen bleiben auf dem iPhone.</p></form>`;
}
async function refresh() { strava = await store.loadStrava(); sync.push(forWidget); if (!sheet.open && !view.contains(document.activeElement?.closest('input'))) render(); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (e.target === sheet) return sheet.close();
  if (!b) return;
  const d = b.dataset;
  if (d.tab || d.go) go(d.tab || d.go);
  else if (d.day) { picked = d.day; render(); $(`[data-day="${picked}"]`).focus({ preventScroll: true }); }
  else if (d.open) openSheet(d.open);
  else if ('close' in d) sheet.close();
  else if ('break' in d) openBreak();
  else if (d.move) openMove(d.move);
  else if (d.to) {
    const id = sheet.dataset.id, w = plan().find((x) => x.days.some((s) => s.id === id)), from = w.days.findIndex((s) => s.id === id), date = w.days[d.to].date;
    swapDays(w.n, from, +d.to); picked = date;
    const warn = clash(date) || clash(w.days[from].date);
    if (warn) openMove(id, `<p class="note warn" role="alert">${warn}</p>`); else sheet.close();
    $('#live').textContent = `Verschoben auf ${fmt(date, { weekday: 'long' })}`;
  } else if (d.feel) {
    const id = sheet.dataset.id, s = plan().flatMap((w) => w.days).find((x) => x.id === id);
    store.set({ feel: { ...store.get().feel, [id]: { v: d.feel, date: s.date } } }); $$('[data-feel]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    setTimeout(() => sheet.open && sheet.close(), 350);
  } else if ('play' in d) {
    const date = plan().flatMap((w) => w.days).find((x) => x.id === sheet.dataset.id).date, s = adapted(sessionOn(date), store.get().knee[today()]);
    sheet.close();
    play(s, { dialog: $('#player'), sound: store.get().sound, onSound: (v) => store.set({ sound: v }), onDone: () => { openSheet(date); if (!isDone(s)) $('[data-done]', sheet).click(); } });
  }
  else if ('back' in d) {
    // Heute ist der erste Tag zurück. Eine Pause, die erst heute begann, entfällt ganz.
    const b = currentBreak(), to = addDays(today(), -1);
    store.set({ breaks: store.get().breaks.flatMap((x) => (x !== b ? [x] : b.from > to ? [] : [{ ...b, to }])) });
    render(); scrollTo({ top: 0 }); $('#live').textContent = 'Pause beendet, Plan angepasst';
  } else if (d.unbreak) { store.set({ breaks: store.get().breaks.filter((_, i) => i !== +d.unbreak) }); render(); $('#live').textContent = 'Pause gelöscht'; }
  else if ('copyId' in d) { const i = $('#gist-id'); i.select(); navigator.clipboard?.writeText(i.value).then(() => { b.textContent = 'Kopiert'; }).catch(() => {}); }
  else if ('unsync' in d) { if (confirm('Verbindung zum Widget trennen? Das Widget zeigt dann keine Änderungen mehr.')) { sync.disconnect(); render(); } }
  else if ('editHr' in d) { editHr = true; render(); $('#hr-form input').focus(); }
  else if (d.knee) { const k = { ...store.get().knee }; k[today()] === d.knee ? delete k[today()] : (k[today()] = d.knee); store.set({ knee: k }); render(); $(`[data-knee="${d.knee}"]`).focus({ preventScroll: true }); }
  else if (d.set) {
    const id = sheet.dataset.id, sets = [...(store.get().sets[id] || [])], on = !sets[d.set];
    sets[d.set] = on; store.set({ sets: { ...store.get().sets, [id]: sets } }); b.setAttribute('aria-checked', on);
  } else if (d.done) {
    const s = plan().flatMap((w) => w.days).find((x) => x.id === d.done), on = !isDone(s);
    store.set({ done: { ...store.get().done, [d.done]: on && adapted(s, store.get().knee[today()]).swapped ? 'swap' : on } });
    b.classList.toggle('done', on); b.classList.toggle('plain', !on); $$('[data-play], [data-move]', sheet).forEach((x) => (x.hidden = on)); const feel = $('.feel', sheet); if (feel) feel.hidden = !on; b.textContent = on ? 'Erledigt' : 'Als erledigt abhaken'; $('#live').textContent = on ? 'Einheit erledigt' : 'Einheit wieder offen';
    if (on) burst(b);
    if (on && feel) feel.scrollIntoView({ block: 'end', behavior: calm.matches ? 'auto' : 'smooth' });
    else if (on) { setTimeout(() => sheet.open && sheet.dataset.id === d.done && isDone(s) && sheet.close(), calm.matches ? 300 : 950); }
  } else if (b.matches('.wk > button')) { const open = b.parentElement.classList.toggle('open'); b.setAttribute('aria-expanded', open); }
});
sheet.addEventListener('close', () => { const y = scrollY, open = $$('.wk.open').map((w) => w.id); render(); if (tab === 'plan') $$('.wk').forEach((w) => { const o = open.includes(w.id); w.classList.toggle('open', o); $('button', w).setAttribute('aria-expanded', o); }); scrollTo(0, y); });
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === 'hr-form') { const first = !store.get().maxHr; store.set({ maxHr: +f.get('hr') }); editHr = false; $('#live').textContent = 'Gespeichert'; first ? go('today') : render(); }
  else if (e.target.id === 'break-form') {
    const b = { reason: f.get('reason'), from: f.get('from'), to: f.get('to') || null };
    if (b.to && b.to < b.from) { $('#break-error').textContent = '„Bis“ liegt vor „Von“.'; return; }
    addBreak(b); sheet.close(); $('#live').textContent = 'Plan angepasst';
  }
  else if (e.target.id === 'sync-form') {
    const form = e.target, btn = $('button', form); btn.disabled = true; btn.textContent = 'Verbinde …'; $('#sync-error').textContent = '';
    sync.connect(f.get('token').trim(), forWidget()).then(() => { render(); $('#live').textContent = 'Widget verbunden'; }, (err) => { btn.disabled = false; btn.textContent = 'Verbinden'; if (form.isConnected) $('#sync-error').textContent = err.message; });
  }
  else { store.set({ key: f.get('key').trim() }); document.activeElement?.blur(); strava = { status: 'loading', data: null }; render(); refresh(); }
});
const probe = (e) => { const h = e.target.closest?.('.hit'); if (h) { const c = h.closest('[data-chart]'); $('.readout', c).innerHTML = `<strong>${h.dataset.v} ${c.dataset.chart}</strong> <span class="soft">${esc(h.dataset.l)}</span>`; } };
for (const ev of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(ev, probe);
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (shown !== today()) { shown = today(); picked = null; } refresh(); } });

render(true); refresh();
if ('serviceWorker' in navigator) {
  // Neue Version sofort zeigen, aber nie mitten in einer Eingabe
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!sheet.open && !$('#player').open && !document.activeElement?.closest('form')) location.reload(); });
  const reg = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  // iOS holt die App oft nur aus dem Hintergrund. Deshalb auch dann nach Updates suchen.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.then((r) => r.update()).catch(() => {}); });
}
