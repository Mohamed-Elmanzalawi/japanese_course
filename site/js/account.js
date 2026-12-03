// Optional account: email + password sign-in (Firebase Authentication) and a copy of the learner's
// progress in their own online record (Cloud Firestore, document users/<uid>). It uses Firebase's
// plain web APIs, so no Firebase library is loaded. The security rules in firebase/firestore.rules
// let each signed-in learner read and write only their own record.
import * as store from './store.js';

// Public by design: the key only names the Firebase project, it is not a password.
const API_KEY = 'AIzaSyCNx_jv8QU3lw-KnGp1D-b0lMpQ_vmZKps';
const PROJECT = 'nihongo-path-459c7';
const AUTH = 'https://identitytoolkit.googleapis.com/v1';
const TOKEN = 'https://securetoken.googleapis.com/v1';
const DB = 'https://firestore.googleapis.com/v1';
const SESSION = 'jc.account.v1';
const SAVE_DELAY = 3000;      // wait for a pause in activity before saving online
const PULL_EVERY = 5 * 60000; // look for progress made on another device at most this often

export class AccountError extends Error {
  constructor(code) { super(code); this.code = code; }
}

let session = null; // { uid, email, name, refresh, id, exp }
try { session = JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch { session = null; }
if (session && !(session.uid && session.refresh)) session = null;

let sync = { state: 'idle' }; // idle | saving | saved | offline | error
const listeners = new Set();
export const onAccount = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
const setSync = state => { sync = { state, at: Date.now() }; emit(); };

export const user = () => session && { uid: session.uid, email: session.email, name: session.name };
export const syncState = () => sync;

function keep(s) {
  session = s;
  try { s ? localStorage.setItem(SESSION, JSON.stringify(s)) : localStorage.removeItem(SESSION); } catch { /* memory only */ }
  emit();
}

// ---- Firebase Authentication ----
const codeOf = j => String(j?.error?.message || 'UNKNOWN').split(/[\s:]/)[0];

async function call(url, init) {
  let res;
  try { res = await fetch(url, init); } catch { throw new AccountError('NETWORK'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AccountError(codeOf(j));
  return j;
}
const authPost = (path, body) => call(`${AUTH}/${path}?key=${API_KEY}`,
  { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const fromAuth = (j, extra = {}) => ({
  uid: j.localId, email: j.email, name: j.displayName || '', refresh: j.refreshToken,
  id: j.idToken, exp: Date.now() + Number(j.expiresIn || 3600) * 1000, ...extra,
});

export const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24);

export async function signUp(name, email, password) {
  name = cleanName(name);
  if (!name) throw new AccountError('NAME');
  if (String(password).length < 8) throw new AccountError('WEAK_PASSWORD');
  const j = await authPost('accounts:signUp', { email: email.trim(), password, returnSecureToken: true });
  let s = fromAuth(j, { name });
  try {
    const u = await authPost('accounts:update', { idToken: s.id, displayName: name, returnSecureToken: true });
    if (u.idToken) s = { ...s, id: u.idToken, refresh: u.refreshToken || s.refresh, exp: Date.now() + Number(u.expiresIn || 3600) * 1000 };
  } catch { /* the name is also kept in the progress record */ }
  keep(s);
  await firstSync();
}

export async function signIn(email, password) {
  const j = await authPost('accounts:signInWithPassword', { email: email.trim(), password, returnSecureToken: true });
  keep(fromAuth(j));
  await firstSync();
}

/** Sends Firebase's password-reset email. It succeeds even for unknown emails, so nobody can test which emails have accounts. */
export async function resetPassword(email) {
  await authPost('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() });
}

// A short-lived ID token, renewed with the refresh token when it runs out.
async function idToken() {
  if (!session) throw new AccountError('SIGNED_OUT');
  if (session.id && session.exp - 60000 > Date.now()) return session.id;
  try {
    const j = await call(`${TOKEN}/token?key=${API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refresh }),
    });
    keep({ ...session, id: j.id_token, refresh: j.refresh_token || session.refresh, exp: Date.now() + Number(j.expires_in || 3600) * 1000 });
    return session.id;
  } catch (e) {
    if (e.code !== 'NETWORK') { // password changed, account deleted or turned off: this sign-in has ended
      keep(null); setSync('idle');
      dispatchEvent(new Event('jc:signed-out'));
    }
    throw e;
  }
}

// ---- the progress record ----
// fetch the record with the learner's token; a rejected token is renewed once and the request retried
async function dbFetch(url, init = {}, { keepalive = false } = {}) {
  for (let attempt = 0; ; attempt++) {
    const id = await idToken();
    let res;
    try { res = await fetch(url, { ...init, keepalive, headers: { ...(init.headers || {}), Authorization: `Bearer ${id}` } }); }
    catch { throw new AccountError('NETWORK'); }
    if (res.status !== 401 || attempt) return res;
    if (session) session.exp = 0;
  }
}
const docUrl = () => `${DB}/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`;
let remoteTime = null;     // updateTime of the record as last seen: saving fails if it changed since
let lastSaved = null;      // JSON of the progress last saved online
let lastPull = 0;

async function pull() {
  const res = await dbFetch(docUrl(), { cache: 'no-store' });
  lastPull = Date.now();
  if (res.status === 404) { remoteTime = null; return null; }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AccountError(j?.error?.status || 'UNKNOWN');
  remoteTime = j.updateTime || null;
  const name = j.fields?.name?.stringValue;
  if (name && !session.name) keep({ ...session, name });
  try { return JSON.parse(j.fields?.progress?.stringValue || 'null'); } catch { return null; }
}

async function push(json, { keepalive = false } = {}) {
  // only write if nobody else (another device) saved in between; otherwise merge first
  const pre = remoteTime ? `currentDocument.updateTime=${encodeURIComponent(remoteTime)}` : 'currentDocument.exists=false';
  const body = JSON.stringify({ fields: {
    progress: { stringValue: json },
    name: { stringValue: session.name || '' },
    updated: { timestampValue: new Date().toISOString() },
  } });
  const res = await dbFetch(`${docUrl()}?${pre}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body },
    { keepalive: keepalive && body.length < 60000 });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AccountError(j?.error?.status || 'UNKNOWN');
  remoteTime = j.updateTime || remoteTime;
  lastSaved = json;
}

// Combine this device's progress with the saved copy, keep the result here and online.
let replacing = false;
async function mergeAndSave() {
  const remote = await pull();
  const local = store.get();
  const merged = remote ? store.merge(local, remote) : local;
  if (JSON.stringify(merged) !== JSON.stringify(local)) {
    replacing = true;
    try { store.replaceAll(merged); } finally { replacing = false; }
    dispatchEvent(new Event('jc:progress-replaced'));
  }
  const json = JSON.stringify(store.get());
  if (!remote || json !== JSON.stringify(remote)) await push(json);
  else lastSaved = json;
}

let chain = Promise.resolve();
const queue = job => (chain = chain.then(job, job));

async function saveNow(opts = {}) {
  if (!session) return;
  const json = JSON.stringify(store.get());
  if (json === lastSaved) return setSync('saved');
  setSync('saving');
  try {
    try { await push(json, opts); }
    catch (e) {
      if (!['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'NOT_FOUND'].includes(e.code)) throw e;
      await mergeAndSave(); // someone saved in between: merge, then save
    }
    setSync('saved');
  } catch (e) {
    if (session) setSync(e.code === 'NETWORK' ? 'offline' : 'error');
    if (e.code !== 'NETWORK') console.warn('account save:', e.code);
  }
}

async function firstSync() {
  setSync('saving');
  await queue(async () => {
    try { await mergeAndSave(); setSync('saved'); }
    catch (e) { if (session) setSync(e.code === 'NETWORK' ? 'offline' : 'error'); if (e.code !== 'NETWORK') console.warn('account sync:', e.code); }
  });
}

let timer = 0;
function scheduleSave() {
  if (!session || replacing) return;
  clearTimeout(timer);
  timer = setTimeout(() => queue(() => saveNow()), SAVE_DELAY);
}

/** Make sure the latest progress is saved online. Resolves true if it is. */
export async function flush() {
  clearTimeout(timer);
  await queue(() => saveNow());
  return !session || sync.state === 'saved';
}

export async function signOut({ force = false } = {}) {
  if (!session) return true;
  if (!(await flush()) && !force) return false;
  keep(null); setSync('idle');
  lastSaved = null; remoteTime = null;
  store.resetAll(); // progress lives in the account now: a shared computer keeps nothing behind
  dispatchEvent(new Event('jc:progress-replaced'));
  return true;
}

/** Delete the online record and the account. Progress stays on this device only. */
export async function deleteAccount(password) {
  if (!session) return;
  // deleting needs a fresh sign-in
  const j = await authPost('accounts:signInWithPassword', { email: session.email, password, returnSecureToken: true });
  keep({ ...session, ...fromAuth(j), name: session.name });
  const res = await dbFetch(docUrl(), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new AccountError((await res.json().catch(() => ({})))?.error?.status || 'UNKNOWN');
  await authPost('accounts:delete', { idToken: session.id });
  clearTimeout(timer);
  keep(null); setSync('idle');
  lastSaved = null; remoteTime = null;
}

export function initAccount() {
  store.onChange(scheduleSave);
  const refresh = () => { if (session && Date.now() - lastPull > PULL_EVERY) firstSync(); };
  addEventListener('online', () => { if (session) queue(() => saveNow()); });
  document.addEventListener('visibilitychange', () => {
    if (!session) return;
    if (document.visibilityState === 'hidden') { clearTimeout(timer); queue(() => saveNow({ keepalive: true })); }
    else refresh();
  });
  if (session) firstSync();
}
