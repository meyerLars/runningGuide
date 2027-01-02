// Schickt den Plan an einen nicht gelisteten GitHub-Gist, den das Widget liest. Der Token bleibt auf diesem Gerät.
const KEY = 'runningGuide.widget', FILE = 'heute.json', API = 'https://api.github.com/gists';
let cfg = {};
try { cfg = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* nicht verbunden */ }
const keep = (patch) => { cfg = { ...cfg, ...patch }; localStorage.setItem(KEY, JSON.stringify(cfg)); };
export const info = () => ({ on: !!(cfg.token && cfg.id), id: cfg.id, at: cfg.at, error: cfg.error });
export function disconnect() { cfg = {}; localStorage.removeItem(KEY); }

async function call(url, method, text, token) {
  let res;
  try { res = await fetch(url, { method, keepalive: true, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, body: JSON.stringify({ description: 'Lauf-Widget', public: false, files: { [FILE]: { content: text } } }) }); } catch { throw new Error('Keine Verbindung zu GitHub. Die App versucht es beim nächsten Öffnen wieder.'); }
  if (res.ok) return res.json();
  throw new Error(res.status === 401 ? 'GitHub kennt den Token nicht oder er ist abgelaufen.' : res.status === 403 || (res.status === 404 && method === 'POST') ? 'Dem Token fehlt das Recht „gist“.' : res.status === 404 ? 'Die Widget-Datei gibt es nicht mehr. Trenne die Verbindung und richte sie neu ein.' : `GitHub meldet Fehler ${res.status}.`);
}
export async function connect(token, data) {
  const text = JSON.stringify(data), made = await call(API, 'POST', text, token);
  keep({ token, id: made.id, last: text, at: new Date().toISOString(), error: null });
}
let timer, running = Promise.resolve();
/** Sendet nur bei echten Änderungen. Aufrufe laufen nacheinander, damit der neueste Stand gewinnt. */
export function push(make, now = false) {
  clearTimeout(timer); if (!info().on) return;
  const send = () => { running = running.then(async () => {
    const { token, id, last } = cfg, text = JSON.stringify(make()); if (!id || text === last) return;
    try { await call(`${API}/${id}`, 'PATCH', text, token); if (cfg.id === id) keep({ last: text, at: new Date().toISOString(), error: null }); } catch (e) { if (cfg.id === id) keep({ error: e.message }); }
  }); };
  now ? send() : (timer = setTimeout(send, 1000));
}
