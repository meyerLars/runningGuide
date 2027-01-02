// Alles Persönliche bleibt in localStorage auf diesem Gerät.
const KEY = 'runningGuide.v1';
const blank = { maxHr: null, key: '', done: {}, sets: {}, knee: {}, breaks: [], order: {}, feel: {}, sound: true };
let state = blank;
try { state = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* Neustart mit leeren Daten */ }
export const get = () => state;
let changed = () => {};
export const onChange = (fn) => { changed = fn; };
export function set(patch) { state = { ...state, ...patch }; localStorage.setItem(KEY, JSON.stringify(state)); changed(); }

const CACHE = 'runningGuide.strava';
export function cached() { try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; } }
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Lädt die verschlüsselte Datei und öffnet sie mit dem Schlüssel von diesem Gerät. */
export async function loadStrava() {
  if (!state.key) return { status: 'nokey', data: null };
  let res;
  try { res = await fetch('data/activities.enc.json', { cache: 'no-store' }); } catch { return { status: 'offline', data: cached() }; }
  if (!res.ok) return { status: res.status === 404 ? 'nodata' : 'offline', data: cached() };
  try {
    const box = await res.json();
    const key = await crypto.subtle.importKey('raw', bytes(state.key), 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, key, bytes(box.ct));
    const data = JSON.parse(new TextDecoder().decode(plain));
    localStorage.setItem(CACHE, JSON.stringify(data));
    return { status: 'ok', data };
  } catch { return { status: 'badkey', data: null }; }
}
