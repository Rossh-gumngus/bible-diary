// Google Drive sync: one JSON file in a folder the app creates (scope drive.file).
import { store } from './store.js';

const CLIENT_ID = '491420305347-fk1dpcqb2rpiqmsvbgf19lkeahmhvoc9.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE_NAME = 'bible-diary-data.json';
const FOLDER_NAME = 'Дневник чтения Библии';
const SKEY = 'bd.sync.v1';

export const sync = {
  state: { connected: false, email: '', fileId: '', folderId: '', lastSync: 0 },
  status: 'idle',            // idle | syncing | error | offline | needTap
  token: '', tokenExp: 0,
  client: null, pending: false, timer: 0, listeners: new Set(),

  load() { try { Object.assign(this.state, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch {} },
  persist() { localStorage.setItem(SKEY, JSON.stringify(this.state)); },
  onChange(f) { this.listeners.add(f); },
  emit() { this.listeners.forEach(f => f()); },
  setStatus(s) { this.status = s; this.emit(); },

  available() { return !!(window.google && google.accounts && google.accounts.oauth2); },

  initClient() {
    if (this.client || !this.available()) return !!this.client;
    this.client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE, prompt: '',
      callback: r => this._onToken(r), error_callback: () => this.setStatus(this.state.connected ? 'needTap' : 'idle')
    });
    return true;
  },
  _waiters: [],
  _onToken(r) {
    if (r && r.access_token) {
      this.token = r.access_token;
      this.tokenExp = Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000;
      const w = this._waiters; this._waiters = []; w.forEach(f => f(true));
    } else {
      const w = this._waiters; this._waiters = []; w.forEach(f => f(false));
    }
  },
  // must be called from a user gesture when no valid token
  requestToken(consent) {
    if (!this.initClient()) return Promise.resolve(false);
    return new Promise(res => { this._waiters.push(res); this.client.requestAccessToken({ prompt: consent ? 'consent' : '' }); });
  },
  hasToken() { return this.token && Date.now() < this.tokenExp; },

  async connect() {
    const ok = await this.requestToken(true);
    if (!ok) return false;
    try {
      const me = await this.api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
      this.state.email = me.user?.emailAddress || '';
    } catch {}
    this.state.connected = true; this.persist();
    await this.syncNow();
    return true;
  },
  disconnect() {
    try { if (this.token) google.accounts.oauth2.revoke(this.token, () => {}); } catch {}
    this.token = ''; this.state = { connected: false, email: '', fileId: '', folderId: '', lastSync: 0 };
    this.persist(); this.setStatus('idle');
  },

  async api(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + this.token, ...(opts.headers || {}) } });
    if (r.status === 401) { this.token = ''; throw new Error('401'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const ct = r.headers.get('content-type') || '';
    return ct.includes('json') ? r.json() : r.text();
  },

  async ensureFile() {
    if (this.state.fileId) {
      try { await this.api(`https://www.googleapis.com/drive/v3/files/${this.state.fileId}?fields=id,trashed`).then(f => { if (f.trashed) throw new Error('trashed'); }); return; }
      catch (e) { if (e.message === '401') throw e; this.state.fileId = ''; }
    }
    const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const found = await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,parents)&spaces=drive`);
    if (found.files && found.files.length) { this.state.fileId = found.files[0].id; this.persist(); return; }
    if (!this.state.folderId) {
      const fq = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
      const ff = await this.api(`https://www.googleapis.com/drive/v3/files?q=${fq}&fields=files(id)`);
      if (ff.files && ff.files.length) this.state.folderId = ff.files[0].id;
      else {
        const folder = await this.api('https://www.googleapis.com/drive/v3/files?fields=id', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
        });
        this.state.folderId = folder.id;
      }
    }
    const created = await this.upload(null, store.data);
    this.state.fileId = created.id; this.persist();
  },

  async upload(fileId, data) {
    const meta = fileId ? {} : { name: FILE_NAME, parents: [this.state.folderId], mimeType: 'application/json' };
    const boundary = 'bd' + Math.random().toString(36).slice(2);
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${boundary}--`;
    const url = fileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
    return this.api(url, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  },

  // pull remote, merge, push merged
  async syncNow() {
    if (!this.state.connected) return;
    if (!navigator.onLine) { this.setStatus('offline'); return; }
    if (!this.hasToken()) { this.setStatus('needTap'); return; }
    this.setStatus('syncing');
    try {
      await this.ensureFile();
      const remote = await this.api(`https://www.googleapis.com/drive/v3/files/${this.state.fileId}?alt=media`);
      const obj = typeof remote === 'string' ? JSON.parse(remote || 'null') : remote;
      store.merge(obj);
      await this.upload(this.state.fileId, store.data);
      this.state.lastSync = Date.now(); this.persist();
      this.pending = false;
      this.setStatus('idle');
    } catch (e) {
      this.setStatus(e.message === '401' ? 'needTap' : 'error');
    }
  },

  schedule() {
    if (!this.state.connected) return;
    this.pending = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.syncNow(), 2500);
  },

  // first user tap after token expiry quietly refreshes the token
  async tapRefresh() {
    if (!this.state.connected || this.hasToken() || this._refreshing) return;
    this._refreshing = true;
    const ok = await this.requestToken(false);
    this._refreshing = false;
    if (ok) this.syncNow();
  }
};
