// All data lives in chrome.storage.local on this computer. Nothing is sent anywhere.
import { clampDays } from './core.js';
const KEY = 'rm_state_v1';

export const newAccount = (name, marketplace = 'US') => ({
  id: 'acc_' + Math.random().toString(36).slice(2, 10), name, marketplace,
  asins: [], paused: false,
  mode: 'assist',            // assist | api_manual | api_auto
  minDays: 7, intervalHours: 6, maxPerRun: 25,
  sp: { clientId: '', clientSecret: '', refreshToken: '' },
  lastRun: null,
});
const empty = () => ({ version: 1, activeAccountId: null, accounts: {}, history: {}, log: [] });

export async function read() {
  const o = await chrome.storage.local.get(KEY);
  return o[KEY] || empty();
}
export function mutate(fn) {
  return navigator.locks.request('rm_state', async () => {
    const s = await read();
    if (!Object.keys(s.accounts).length) { const a = newAccount('My Seller Account'); s.accounts[a.id] = a; s.history[a.id] = []; s.activeAccountId = a.id; }
    if (!s.accounts[s.activeAccountId]) s.activeAccountId = Object.keys(s.accounts)[0];
    const r = await fn(s);
    await chrome.storage.local.set({ [KEY]: s });
    return r;
  });
}
export const activeOf = (s) => s.accounts[s.activeAccountId];

export const addAsin = (s, id, asin, label = '') => { const a = s.accounts[id]; if (!a.asins.some((x) => x.asin === asin)) a.asins.push({ asin, label, added: Date.now() }); };
export const removeAsin = (s, id, asin) => { const a = s.accounts[id]; a.asins = a.asins.filter((x) => x.asin !== asin); };
export const patchAccount = (s, id, p) => { const a = s.accounts[id]; Object.assign(a, p); a.minDays = clampDays(a.minDays); };
export const addAccount = (s, name, mp) => { const a = newAccount(name, mp); s.accounts[a.id] = a; s.history[a.id] = []; s.activeAccountId = a.id; return a; };
export const removeAccount = (s, id) => { delete s.accounts[id]; delete s.history[id]; };
export const logLine = (s, msg) => { s.log.unshift({ ts: Date.now(), msg }); s.log.length = Math.min(s.log.length, 100); };
