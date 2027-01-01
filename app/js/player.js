// Geführtes Training: zerlegt eine Einheit in Abschnitte und zählt sie herunter.
import { setsOf } from './plan.js';

const REST = 45;

/** Abschnitte { label, hint, sec, tone }. Ohne sec geht es per Tippen weiter. */
export function segments(s) {
  const out = [], add = (label, hint, sec, tone) => out.push({ label, hint, sec, tone });
  if (s.exercises) {
    for (const [name, dose, hint] of [...s.exercises, ...(s.upper || [])]) {
      const n = setsOf(s, dose), [, amount, unit] = dose.match(/× (\d+)( s)?/), sides = dose.includes('je Seite');
      for (let i = 1; i <= n; i++) {
        const set = `Satz ${i} von ${n}`;
        if (unit) for (const side of sides ? [', links', ', rechts'] : ['']) add(name + side, `${set}. ${hint}`, +amount, 'work');
        else add(name, `${set}. ${hint}`, null, 'work'), (out.at(-1).reps = `${amount}×${sides ? ' je Seite' : ''}`);
        add('Pause', 'Durchatmen', REST, 'rest');
      }
    }
    out.pop();
    return out;
  }
  for (const x of s.steps) {
    const walk = x.label.match(/^(\d+) min laufen, (\d+) min gehen/), fast = x.label.match(/^(\d+) × ([\d,]+) (min|s|km)/);
    if (walk) {
      let left = x.min * 60;
      for (let i = 1; left > 0; i++) {
        const run = Math.min(+walk[1] * 60, left); add('Laufen', `Runde ${i}, ganz locker`, run, 'work'); left -= run;
        if (left > 0) { const w = Math.min(+walk[2] * 60, left); add('Gehen', 'Puls runterkommen lassen', w, 'rest'); left -= w; }
      }
    } else if (fast) {
      const size = +fast[2].replace(',', '.'), sec = Math.round(fast[3] === 'km' ? size * 378 : fast[3] === 's' ? size : size * 60);
      const pause = fast[3] === 's' ? 90 : +(x.detail.match(/(\d+) min traben/)?.[1] || 2) * 60;
      for (let i = 1; i <= +fast[1]; i++) { add(`${fast[2]} ${fast[3]} zügig`, `${i} von ${fast[1]}`, sec, 'work'); if (i < +fast[1]) add(fast[3] === 's' ? 'Gehen' : 'Traben', 'Erholen', pause, 'rest'); }
    } else add(x.label, x.detail, x.min * 60, x.zone > 1 ? 'work' : 'rest');
  }
  return out;
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function play(s, { dialog, sound, onSound, onDone }) {
  const list = segments(s), $ = (q) => dialog.querySelector(q);
  let i = 0, endsAt = 0, left = 0, paused = false, timer, lock, audio, lastBeep = null;
  dialog.innerHTML = `<div class="pl"><div class="pl-top"><button data-p="quit">Beenden</button><button data-p="sound" aria-pressed="${sound}"></button></div>
    <div class="pl-main"><svg viewBox="0 0 320 320" aria-hidden="true"><circle class="pl-rail" cx="160" cy="160" r="148"/><circle class="pl-go" cx="160" cy="160" r="148" pathLength="1" transform="rotate(-90 160 160)"/></svg><b class="num"></b></div>
    <div class="pl-text" aria-live="polite"><h1></h1><p class="pl-hint"></p><p class="pl-next"></p></div>
    <div class="pl-ctrl"><button data-p="prev">Zurück</button><button data-p="toggle" class="pl-main-btn"></button><button data-p="next">Weiter</button></div><i class="pl-total"></i></div>`;
  const beep = (f, d = .12) => {
    if (!sound || !audio) return;
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
  };
  const say = (text) => { if (!sound || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); };
  const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* ohne Wake Lock geht es weiter */ } };
  const spoken = (sec) => (sec % 60 ? `${sec} Sekunden` : sec === 60 ? 'eine Minute' : `${sec / 60} Minuten`);

  function show(n, carry = 0, quiet = false) {
    i = n; const x = list[i];
    left = x.sec ?? 0; endsAt = Date.now() + left * 1000 - carry; lastBeep = null;
    dialog.dataset.tone = x.tone;
    $('h1').textContent = x.label; $('.pl-hint').textContent = x.hint; $('.pl-next').textContent = list[i + 1] ? `Danach: ${list[i + 1].label}` : 'Letzter Abschnitt';
    $('.pl-total').style.scale = `${(i + 1) / list.length} 1`;
    if (!quiet) { beep(880, .3); say(x.sec ? `${x.label}, ${spoken(x.sec)}` : `${x.label}, ${x.reps.replace('×', ' Mal')}`); }
    paint();
    $('.pl-main').animate?.([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }
  function paint() {
    const x = list[i], b = $('b');
    b.textContent = x.sec ? mmss(Math.max(0, Math.ceil(left))) : x.reps.replace(' je Seite', ''); b.classList.toggle('small-num', b.textContent.length > 4);
    $('.pl-go').style.strokeDasharray = `${x.sec ? Math.max(0, left / x.sec) : 1} 2`;
    $('.pl-main-btn').textContent = !x.sec ? 'Satz fertig' : paused ? 'Fortsetzen' : 'Anhalten';
    $('[data-p=sound]').textContent = sound ? 'Ton an' : 'Ton aus'; $('[data-p=sound]').setAttribute('aria-pressed', sound); $('[data-p=prev]').disabled = i === 0;
  }
  function tick() {
    if (paused || !list[i].sec) return;
    left = (endsAt - Date.now()) / 1000;
    // War das iPhone gesperrt, werden abgelaufene Abschnitte nachgeholt.
    while (left <= 0) {
      const over = -left * 1000;
      if (i === list.length - 1) return finish();
      const late = over > 1500; show(i + 1, over, late && over > (list[i + 1].sec ?? Infinity) * 1000);
      if (!list[i].sec) return;
      left = (endsAt - Date.now()) / 1000;
    }
    const c = Math.ceil(left); if (c <= 3 && c !== lastBeep) { lastBeep = c; beep(520); }
    paint();
  }
  const next = () => (i < list.length - 1 ? show(i + 1) : finish());
  function stop() { clearInterval(timer); lock?.release?.(); window.speechSynthesis?.cancel(); audio?.close(); document.removeEventListener('visibilitychange', awake); dialog.onclick = dialog.oncancel = null; dialog.close(); }
  function finish() { stop(); onDone(); }
  const awake = () => { if (document.visibilityState === 'visible') { keepAwake(); audio?.resume(); tick(); } };
  const quit = () => { if (i < 2 || confirm('Training wirklich beenden?')) stop(); };
  dialog.onclick = (e) => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (p === 'next') { paused = false; next(); } else if (p === 'prev') { paused = false; show(i - 1); }
    else if (p === 'toggle') { if (!list[i].sec) return next(); paused = !paused; if (!paused) endsAt = Date.now() + left * 1000; paint(); }
    else if (p === 'sound') { sound = !sound; if (!sound) window.speechSynthesis?.cancel(); onSound(sound); paint(); } else if (p === 'quit') quit();
  };
  dialog.oncancel = (e) => { e.preventDefault(); quit(); };
  try { audio = new AudioContext(); } catch { /* ohne Ton */ }
  document.addEventListener('visibilitychange', awake); keepAwake(); dialog.showModal(); show(0); timer = setInterval(tick, 200);
}
