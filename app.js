/* אלבום זיכרון לדורות – קוד האתר. גרסה 1.0.0
   קובץ יחיד ללא תלות בספריות חיצוניות (מלבד קבצי vendor המצורפים). */
(function () {
'use strict';

const STATIC = window.MEM_STATIC || null;          // מצב "אתר עצמאי" (ייצוא)
const CFG = window.MEM_CONFIG || {};
const BUCKET = CFG.bucket || 'mem-media';
const VERSION = CFG.version || (STATIC && STATIC.version) || '1.0.0';
const CATEGORIES = ['ילדות ונעורים','תחנות בחיים','משפחה וילדים','נכדים ונינים','חגים ושבתות','טיולים ואירועים משפחתיים','רגעים בלתי נשכחים','תמונות היסטוריות'];
const STORY_KINDS = { memory: 'זיכרון אישי', eulogy: 'דברי הספד', value: 'משפט / ערך / מסר', letter: 'מכתב', life_story: 'סיפור החיים' };

/* ---------- עזרים ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3200);
}
function fmtDate(d) { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd}.${+m}.${y}`; }
function isoDay(dt) { const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), d = String(dt.getDate()).padStart(2, '0'); return `${y}-${m}-${d}`; }
function parseISO(s) { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0); }
function sizeTxt(b) { if (!b) return ''; if (b > 1048576) return (b / 1048576).toFixed(1) + ' MB'; return Math.round(b / 1024) + ' KB'; }
function paras(t) { return esc(t || ''); }
function errMsg(e) {
  const m = (e && (e.message || e.msg || e.error_description || e.error)) || String(e);
  const map = {
    'Invalid login credentials': 'אימייל או סיסמה שגויים',
    'invite_invalid': 'קישור ההזמנה אינו בתוקף',
    'exists': 'האימייל כבר רשום. בחר "כבר יש לי חשבון" והתחבר עם הסיסמה שלך',
    'weak_password': 'הסיסמה חייבת להכיל לפחות 8 תווים',
    'mfa_required': 'נדרש אימות דו שלבי',
    'forbidden': 'אין הרשאה לפעולה זו',
    'Invalid TOTP code entered': 'הקוד שגוי. נסה שוב עם הקוד העדכני מהאפליקציה',
    'Payload too large': 'הקובץ גדול מדי',
  };
  for (const k in map) if (m.includes(k)) return map[k];
  return m;
}

/* ---------- תאריך עברי ---------- */
const HEB_MONTH = { 'Tishri': 'תשרי', 'Tishrei': 'תשרי', 'Heshvan': 'חשוון', 'Cheshvan': 'חשוון', 'Marcheshvan': 'חשוון', 'Kislev': 'כסלו', 'Tevet': 'טבת', 'Shevat': 'שבט', 'Adar I': 'אדר א׳', 'Adar II': 'אדר ב׳', 'Adar': 'אדר', 'Nisan': 'ניסן', 'Iyar': 'אייר', 'Sivan': 'סיוון', 'Tamuz': 'תמוז', 'Tammuz': 'תמוז', 'Av': 'אב', 'Elul': 'אלול' };
const MONTH_ORDER = ['Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar I', 'Adar', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul'];
const hebFmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
function normMonth(m) { if (/^Tishr/.test(m)) return 'Tishri'; if (/hesh|esh?van/i.test(m)) return 'Heshvan'; if (/^Tam/.test(m)) return 'Tamuz'; return m; }
function hebParts(dt) {
  const u = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12));
  const p = hebFmt.formatToParts(u); const o = {};
  for (const x of p) { if (x.type === 'day') o.day = +x.value; else if (x.type === 'month') o.month = normMonth(x.value); else if (x.type === 'year' || x.type === 'relatedYear') o.year = +x.value; }
  return o;
}
function gematria(n, withGeresh = true) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], hund = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = ''; let h = Math.floor(n / 100); n %= 100;
  while (h > 4) { s += 'ת'; h -= 4; } s += hund[h];
  if (n === 15) s += 'טו'; else if (n === 16) s += 'טז'; else s += tens[Math.floor(n / 10)] + ones[n % 10];
  if (!withGeresh) return s;
  return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
}
function hebDateStr(dt) {
  if (!dt) return ''; const p = hebParts(dt);
  return `${gematria(p.day)} ב${HEB_MONTH[p.month] || p.month} ${gematria(p.year % 1000)}`;
}
function isLeapHeb(y) { return ((7 * y + 1) % 19) < 7; }
/* חישוב יום האזכרה הבא לפי מנהג המשפחה */
function yahrzeitBase(s) {
  let base = null;
  if (s.yahrzeit_basis === 'burial' && s.burial_date) base = parseISO(s.burial_date);
  else if (s.death_date) { base = parseISO(s.death_date); if (s.died_after_sunset) base.setDate(base.getDate() + 1); }
  return base;
}
function yahrzeitTargets(bp, hy, s) {
  // מחזיר רשימת [חודש, יום] לשנה העברית hy
  const leap = isLeapHeb(hy); let months;
  if (bp.month === 'Adar') months = leap ? (s.adar_custom === 'adar2' ? ['Adar II'] : s.adar_custom === 'both' ? ['Adar I', 'Adar II'] : ['Adar I']) : ['Adar'];
  else if (bp.month === 'Adar I' || bp.month === 'Adar II') months = leap ? [bp.month] : ['Adar'];
  else months = [bp.month];
  return months.map(m => [m, bp.day]);
}
function nextYahrzeits(s, count = 1, from = new Date()) {
  const base = yahrzeitBase(s); if (!base) return [];
  const bp = hebParts(base); const out = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  if (d < base) d.setTime(base.getTime() + 86400000);
  let guard = 0; let prev = null;
  while (out.length < count && guard < 400 * (count + 1)) {
    const p = hebParts(d);
    const targets = yahrzeitTargets(bp, p.year, s);
    let hit = targets.some(([m, day]) => m === p.month && day === p.day);
    if (!hit && bp.day === 30) {
      // יום ל׳ שאינו קיים בחודש השנה
      const tm = targets.map(t => t[0]);
      if (s.missing30 === 'day29') { if (tm.includes(p.month) && p.day === 29) { const nx = new Date(d); nx.setDate(nx.getDate() + 1); if (hebParts(nx).month !== p.month) hit = true; } }
      else if (p.day === 1 && prev && tm.includes(prev.month) && prev.day === 29) hit = true;
    }
    if (hit && (base.getTime() !== d.getTime())) out.push(new Date(d));
    prev = p; d.setDate(d.getDate() + 1); guard++;
  }
  return out;
}

/* ---------- שכבת שרת ---------- */
const Auth = {
  get s() { try { return JSON.parse(localStorage.getItem('mem_session') || 'null'); } catch (e) { return null; } },
  set s(v) { try { if (v) localStorage.setItem('mem_session', JSON.stringify(v)); else localStorage.removeItem('mem_session'); } catch (e) { } },
  payload() { const s = this.s; if (!s) return {}; try { const p = s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return {}; } },
  uid() { return this.payload().sub || null; },
  aal() { return this.payload().aal || 'aal1'; },
  save(r) { this.s = { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (r.expires_in || 3600), user: r.user || (this.s && this.s.user) }; },
};
let refreshing = null;
async function ensureFresh() {
  const s = Auth.s; if (!s) return;
  if (s.expires_at - 90 > Date.now() / 1000) return;
  if (!refreshing) refreshing = (async () => {
    const r = await fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
    if (r.ok) Auth.save(await r.json()); else if (r.status === 400 || r.status === 401) Auth.s = null;
  })().finally(() => { refreshing = null; });
  await refreshing;
}
async function hdrs(extra) {
  await ensureFresh();
  const h = { apikey: CFG.key, ...(extra || {}) };
  const s = Auth.s; if (s) h.Authorization = 'Bearer ' + s.access_token;
  return h;
}
async function call(method, path, body, extra) {
  const h = await hdrs({ 'Content-Type': 'application/json', ...(extra || {}) });
  const r = await fetch(CFG.url + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
  if (!r.ok) { const e = new Error((data && (data.message || data.msg || data.error_description || data.error)) || ('שגיאה ' + r.status)); e.status = r.status; e.data = data; throw e; }
  return data;
}
const db = {
  sel: (t, q = '') => call('GET', `/rest/v1/${t}?${q}`),
  ins: (t, row) => call('POST', `/rest/v1/${t}`, row, { Prefer: 'return=representation' }),
  upd: (t, filt, row) => call('PATCH', `/rest/v1/${t}?${filt}`, row, { Prefer: 'return=representation' }),
  del: (t, filt) => call('DELETE', `/rest/v1/${t}?${filt}`, undefined, { Prefer: 'return=minimal' }),
  rpc: (fn, args) => call('POST', `/rest/v1/rpc/${fn}`, args || {}),
};
const authApi = {
  async signIn(email, password) {
    const r = await call('POST', '/auth/v1/token?grant_type=password', { email, password });
    Auth.save(r); return r;
  },
  async signOut() { try { await call('POST', '/auth/v1/logout', {}); } catch (e) { } Auth.s = null; },
  user: () => call('GET', '/auth/v1/user'),
  async enroll() {
    const u = await this.user();
    for (const f of (u.factors || [])) if (f.status !== 'verified') { try { await call('DELETE', '/auth/v1/factors/' + f.id); } catch (e) { } }
    return call('POST', '/auth/v1/factors', { factor_type: 'totp', friendly_name: 'אלבום ' + Date.now() });
  },
  async verify(factorId, code) {
    const ch = await call('POST', `/auth/v1/factors/${factorId}/challenge`, {});
    const r = await call('POST', `/auth/v1/factors/${factorId}/verify`, { challenge_id: ch.id, code: String(code).trim() });
    Auth.save(r); return r;
  },
  async setPassword(pw) { return call('PUT', '/auth/v1/user', { password: pw }); },
};
async function fn(name, body) { return call('POST', '/functions/v1/' + name, body); }

/* אחסון */
const urlCache = {};
function fileUrlStatic(p) { return 'media/' + p; }
async function signPaths(paths) {
  paths = [...new Set(paths.filter(Boolean))];
  if (STATIC) { paths.forEach(p => urlCache[p] = { url: fileUrlStatic(p), exp: Infinity }); return; }
  const now = Date.now();
  const need = paths.filter(p => !urlCache[p] || urlCache[p].exp < now + 60000);
  for (let i = 0; i < need.length; i += 80) {
    const chunk = need.slice(i, i + 80);
    try {
      const res = await call('POST', `/storage/v1/object/sign/${BUCKET}`, { expiresIn: 21600, paths: chunk });
      (res || []).forEach(x => { if (x.signedURL) urlCache[x.path] = { url: CFG.url + '/storage/v1' + x.signedURL, exp: now + 21000000 }; });
    } catch (e) { console.warn('sign', e); }
  }
}
const furl = (p) => (p && urlCache[p] ? urlCache[p].url : '');
async function uploadFile(path, blob, onProgress) {
  const type = blob.type || 'application/octet-stream';
  if (blob.size <= 6 * 1024 * 1024) {
    const h = await hdrs({ 'Content-Type': type, 'x-upsert': 'false', 'cache-control': '31536000' });
    const r = await fetch(`${CFG.url}/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', headers: h, body: blob });
    if (!r.ok) { let t = ''; try { t = (await r.json()).message; } catch (e) { } throw new Error(t || ('העלאה נכשלה ' + r.status)); }
    onProgress && onProgress(1); return;
  }
  // העלאה בחלקים (פרוטוקול TUS) לקבצים גדולים
  const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
  const meta = `bucketName ${b64(BUCKET)},objectName ${b64(path)},contentType ${b64(type)},cacheControl ${b64('31536000')}`;
  let h = await hdrs({ 'Tus-Resumable': '1.0.0', 'Upload-Length': String(blob.size), 'Upload-Metadata': meta, 'x-upsert': 'false' });
  let r = await fetch(`${CFG.url}/storage/v1/upload/resumable`, { method: 'POST', headers: h });
  if (r.status !== 201) { let t = ''; try { t = await r.text(); } catch (e) { } throw new Error('העלאה נכשלה ' + r.status + ' ' + t.slice(0, 120)); }
  let loc = r.headers.get('Location'); if (loc && loc.startsWith('/')) loc = CFG.url + loc;
  const CH = 6 * 1024 * 1024; let off = 0, tries = 0;
  while (off < blob.size) {
    const part = blob.slice(off, off + CH);
    h = await hdrs({ 'Tus-Resumable': '1.0.0', 'Upload-Offset': String(off), 'Content-Type': 'application/offset+octet-stream' });
    try {
      r = await fetch(loc, { method: 'PATCH', headers: h, body: part });
      if (r.status !== 204) throw new Error('chunk ' + r.status);
      off = +r.headers.get('Upload-Offset') || (off + part.size); tries = 0;
      onProgress && onProgress(off / blob.size);
    } catch (e) {
      if (++tries > 5) throw new Error('העלאה נקטעה. בדוק חיבור ונסה שוב');
      await sleep(1500 * tries);
      try { const hr = await fetch(loc, { method: 'HEAD', headers: await hdrs({ 'Tus-Resumable': '1.0.0' }) }); off = +hr.headers.get('Upload-Offset') || off; } catch (e2) { }
    }
  }
}
async function removeFiles(paths) {
  paths = paths.filter(Boolean); if (!paths.length) return;
  await call('DELETE', `/storage/v1/object/${BUCKET}`, { prefixes: paths });
}
async function downloadBlob(path) {
  await signPaths([path]); const u = furl(path); if (!u) throw new Error('אין גישה לקובץ ' + path);
  const r = await fetch(u); if (!r.ok) throw new Error('הורדה נכשלה ' + path); return r.blob();
}

/* עיבוד תמונה: גרסה לצפייה + תמונה ממוזערת. המקור נשמר כמו שהוא */
async function loadBitmap(file) {
  if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { } }
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('לא ניתן לקרוא את התמונה')); i.src = URL.createObjectURL(file); });
}
function resizeTo(bmp, max, q) {
  const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b), 'image/jpeg', q));
}
async function makeImageVersions(file) {
  const bmp = await loadBitmap(file);
  const display = await resizeTo(bmp, 1920, 0.86), thumb = await resizeTo(bmp, 480, 0.8);
  return { display, thumb, width: bmp.width, height: bmp.height };
}
function videoThumb(file) {
  return new Promise((res) => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'metadata';
    const done = (b) => { try { URL.revokeObjectURL(v.src); } catch (e) { } res(b); };
    const t = setTimeout(() => done(null), 8000);
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) { clearTimeout(t); done(null); } };
    v.onseeked = () => { clearTimeout(t); resizeTo(v.videoWidth ? v : { width: 1, height: 1 }, 480, 0.8).then(done).catch(() => done(null)); };
    v.onerror = () => { clearTimeout(t); done(null); };
    v.src = URL.createObjectURL(file);
  });
}
function kindOf(file) {
  const t = file.type || '', n = (file.name || '').toLowerCase();
  if (t.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic|heif)$/.test(n)) return 'photo';
  if (t.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/.test(n)) return 'video';
  if (t.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac|amr|opus)$/.test(n)) return 'audio';
  return 'document';
}

/* ---------- מצב האפליקציה ---------- */
const S = { ready: false, settings: {}, albums: [], media: [], stories: [], timeline: [], tree: [], members: [], me: null, uid: null, aal: 'aal1', factors: [] };
const isFamily = () => !!(S.me && S.me.status === 'approved');
const isAdminRole = () => isFamily() && ['owner', 'admin'].includes(S.me.role);
const isAdmin = () => isAdminRole() && S.aal === 'aal2';
const isOwner = () => isAdmin() && S.me.role === 'owner';
const canEdit = (row) => !STATIC && (isAdmin() || (isFamily() && (row.created_by === S.uid || S.me.can_edit_all)));
const alive = (arr) => arr.filter(x => !x.deleted_at);
const effPublic = (m) => m.is_public && (!m.album_id || (S.albums.find(a => a.id === m.album_id) || {}).is_public);

async function loadAll() {
  if (STATIC) {
    Object.assign(S, { settings: STATIC.settings || {}, albums: STATIC.albums || [], media: STATIC.media || [], stories: STATIC.stories || [], timeline: STATIC.timeline || [], tree: STATIC.tree || [], members: [] });
    S.ready = true; return;
  }
  S.uid = Auth.uid(); S.aal = Auth.aal();
  if (S.uid) {
    try { const me = await db.sel('mem_members', 'user_id=eq.' + S.uid + '&select=*'); S.me = me[0] || null; }
    catch (e) { if (e.status === 401) { Auth.s = null; S.uid = null; } S.me = null; }
  } else S.me = null;
  const ord = 'order=sort.asc,created_at.asc';
  const [st, al, me, sr, tl, tr] = await Promise.all([
    db.sel('mem_settings', 'id=eq.1&select=*'),
    db.sel('mem_albums', 'select=*&' + ord),
    db.sel('mem_media', 'select=*&order=taken_on.asc.nullslast,sort.asc,created_at.asc'),
    db.sel('mem_stories', 'select=*&' + ord),
    db.sel('mem_timeline', 'select=*&order=year.asc.nullslast,sort.asc,created_at.asc'),
    db.sel('mem_tree', 'select=*&' + ord),
  ]);
  S.settings = st[0] || {}; S.albums = al; S.media = me; S.stories = sr; S.timeline = tl; S.tree = tr;
  if (isFamily()) { try { S.members = await db.sel('mem_members', 'select=user_id,display_name,relation,role,status,can_edit_all,email,created_at&order=created_at.asc'); } catch (e) { S.members = []; } }
  S.ready = true;
}
async function reload() { await loadAll(); render(); }

/* ---------- ניתוב ---------- */
function route() { const h = (location.hash || '#/').slice(1); const parts = h.split('/').filter(Boolean); return { name: parts[0] || 'home', a: parts[1], b: parts[2] }; }
function go(h) { if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', () => { stopShows(); render(); window.scrollTo(0, 0); });

const NAV = [['home', 'בית'], ['albums', 'אלבום התמונות'], ['life', 'סיפור חיים'], ['memories', 'זיכרונות והספדים'], ['media', 'סרטונים והקלטות'], ['tree', 'עץ משפחה'], ['yahrzeit', 'יום הזיכרון']];
function renderChrome() {
  const r = route().name; const s = S.settings;
  $('#brand').textContent = s.full_name ? ('לזכרה של ' + s.full_name) : 'אלבום זיכרון לדורות';
  document.title = s.full_name ? (s.full_name + ' – אלבום זיכרון') : 'אלבום זיכרון לדורות';
  let links = NAV.map(([k, t]) => `<a href="#/${k === 'home' ? '' : k}" class="${r === k ? 'on' : ''}">${t}</a>`).join('');
  if (!STATIC) {
    if (isAdminRole()) links += `<a href="#/admin" class="${r === 'admin' ? 'on' : ''}">ניהול</a>`;
    links += S.uid ? `<a href="#/account" class="${r === 'account' ? 'on' : ''}">${esc(S.me ? S.me.display_name : 'החשבון שלי')}</a>` : `<a href="#/login" class="${r === 'login' ? 'on' : ''}">כניסת משפחה</a>`;
  }
  $('#nav').innerHTML = links; $('#nav').classList.remove('open');
  $('#foot').innerHTML = `<div class="tntzbh" style="font-size:1rem;margin:0 0 6px">${esc(s.inscription || 'תהא נשמתה צרורה בצרור החיים')}</div>
    <div>אלבום משפחתי ללא פרסומות · גרסה ${esc(VERSION)}${STATIC ? ' · עותק עצמאי מיום ' + esc(fmtDate(STATIC.exported_at)) : ''}</div>
    <div class="small" style="margin-top:4px">תוכנן ויוצר ע״י איתן נוה</div>`;
  renderMusic();
}
let audioEl = null;
function renderMusic() {
  let b = $('#musicBtn'); const p = S.settings.music_path;
  if (!p) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'musicBtn'; b.className = 'music-btn'; b.dataset.act = 'music'; document.body.appendChild(b); }
  b.textContent = audioEl && !audioEl.paused ? '❚❚ עצירת המוזיקה' : '♪ ' + (S.settings.music_title || 'מוזיקת רקע');
}

/* ---------- תצוגות ---------- */
function render() {
  if (!S.ready) return;
  renderChrome();
  const r = route(); const v = $('#view');
  const views = { home: vHome, albums: vAlbums, album: vAlbum, life: vLife, memories: vMemories, media: vMedia, tree: vTree, yahrzeit: vYahrzeit, login: vLogin, join: vJoin, account: vAccount, admin: vAdmin, mfa: vMfa };
  const f = views[r.name] || vHome;
  try { v.innerHTML = f(r); } catch (e) { console.error(e); v.innerHTML = `<div class="empty">אירעה שגיאה בהצגת העמוד: ${esc(e.message)}</div>`; }
  hydrate(v); afterRender(r);
}
function hydrate(root) {
  const els = $$('[data-path]', root); if (!els.length) return;
  signPaths(els.map(e => e.dataset.path)).then(() => {
    els.forEach(e => { const u = furl(e.dataset.path); if (!u) return; if (e.dataset.bg) e.style.backgroundImage = `url("${u}")`; else if (e.tagName === 'A') e.href = u; else e.src = u; });
  });
}
function pubBadge(x, effective) { if (!isFamily()) return ''; const pub = effective === undefined ? x.is_public : effective; return pub ? '<span class="badge ok">ציבורי</span>' : '<span class="badge priv">משפחה בלבד</span>'; }
function addBtn(act, label, extra = '') { return isFamily() && !STATIC ? `<button class="btn sm" data-act="${act}" ${extra}>＋ ${label}</button>` : ''; }
function editBtns(table, row) {
  if (!canEdit(row)) return '';
  return `<span class="row"><button class="btn ghost sm" data-act="edit" data-t="${table}" data-id="${row.id}">עריכה</button><button class="btn ghost sm" data-act="trash" data-t="${table}" data-id="${row.id}">מחיקה</button></span>`;
}
function photosForShow() { return alive(S.media).filter(m => m.kind === 'photo' && m.path_display); }

function vHome() {
  const s = S.settings;
  if (!s.full_name && !isFamily()) return `<div class="hero"><div class="frame"><div class="inner"><div class="ph">✡</div></div></div><h1>אלבום זיכרון לדורות</h1><p class="muted">האלבום נמצא בהקמה על ידי המשפחה.</p>${STATIC ? '' : '<a class="btn ghost" href="#/login">כניסת משפחה</a>'}</div>`;
  const death = s.death_date ? parseISO(s.death_date) : null; const deathH = death ? new Date(death) : null; if (deathH && s.died_after_sunset) deathH.setDate(deathH.getDate() + 1);
  const birth = s.birth_date ? parseISO(s.birth_date) : null;
  const ny = nextYahrzeits(s, 1)[0];
  const days = ny ? Math.round((ny - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), 12)) / 86400000) : null;
  const pics = photosForShow();
  return `
  <section class="hero">
    <div class="frame"><div class="inner">${s.portrait_path ? `<img data-path="${esc(s.portrait_path)}" alt="${esc(s.full_name)}">` : '<div class="ph">✡</div>'}</div></div>
    <h1>${esc(s.full_name || 'שם הנפטרת')}</h1>
    ${s.hebrew_name ? `<div class="sub">${esc(s.hebrew_name)}</div>` : ''}${s.subtitle ? `<div class="sub">${esc(s.subtitle)}</div>` : ''}
    <div class="dates">
      ${birth || s.birth_hebrew ? `<div><div class="lbl">נולדה</div><div class="heb">${esc(s.birth_hebrew || hebDateStr(birth))}</div><div class="greg">${esc(fmtDate(s.birth_date))}</div></div>` : ''}
      ${death || s.death_hebrew ? `<div><div class="lbl">נפטרה</div><div class="heb">${esc(s.death_hebrew || hebDateStr(deathH))}</div><div class="greg">${esc(fmtDate(s.death_date))}</div></div>` : ''}
    </div>
    <div class="candle-box" aria-label="נר נשמה"><div class="candle"><div class="glow"></div><div class="flame"></div><div class="wick"></div><div class="wax"></div></div></div>
    <div class="tntzbh">${esc(s.inscription || 'תהא נשמתה צרורה בצרור החיים')}<span class="abbr">ת.נ.צ.ב.ה</span></div>
  </section>
  ${ny ? `<div class="yz card"><div class="muted small">יום האזכרה הבא</div><div class="big">${days === 0 ? 'היום' : days === 1 ? 'מחר' : 'בעוד ' + days + ' ימים'}</div><div>${esc(hebDateStr(ny))} · ${esc(fmtDate(isoDay(ny)))}</div><a class="small" href="#/yahrzeit">פרטים ותזכורות</a></div>` : ''}
  ${pics.length ? `<div class="show" id="homeShow">${pics.slice(0, 40).map((m, i) => `<img data-path="${esc(m.path_display)}" class="${i === 0 ? 'on' : ''}" alt="" data-cap="${esc(m.title || m.caption || '')}">`).join('')}<div class="cap" id="homeCap">${esc(pics[0].title || pics[0].caption || '')}</div></div>` : ''}
  <div class="tiles">
    <a class="tile" href="#/albums"><span class="ic">🖼️</span><span class="t">אלבום התמונות</span></a>
    <a class="tile" href="#/life"><span class="ic">📜</span><span class="t">סיפור חיים</span></a>
    <a class="tile" href="#/memories"><span class="ic">🕊️</span><span class="t">זיכרונות והספדים</span></a>
    <a class="tile" href="#/media"><span class="ic">🎞️</span><span class="t">סרטונים והקלטות</span></a>
    <a class="tile" href="#/tree"><span class="ic">🌳</span><span class="t">עץ משפחה</span></a>
    <a class="tile" href="#/yahrzeit"><span class="ic">🕯️</span><span class="t">יום הזיכרון</span></a>
    ${!STATIC && !S.uid ? '<a class="tile" href="#/login"><span class="ic">🔑</span><span class="t">כניסת משפחה</span></a>' : ''}
    ${isAdminRole() ? '<a class="tile" href="#/admin"><span class="ic">⚙️</span><span class="t">ניהול</span></a>' : ''}
  </div>`;
}

function vAlbums() {
  const albums = alive(S.albums);
  const counts = {}; alive(S.media).forEach(m => { if (m.album_id) counts[m.album_id] = (counts[m.album_id] || 0) + 1; });
  const loose = alive(S.media).filter(m => !m.album_id && (m.kind === 'photo')).length;
  const cover = (a) => { const c = a.cover_media_id && S.media.find(m => m.id === a.cover_media_id && !m.deleted_at); const f = c || alive(S.media).find(m => m.album_id === a.id && m.path_thumb); return f ? f.path_thumb : ''; };
  return `<h2>אלבום התמונות</h2>
  <div class="row" style="justify-content:center;margin-bottom:16px">${addBtn('upload', 'העלאת תמונות')}${addBtn('newAlbum', 'אלבום חדש')}
  ${isFamily() && !STATIC && !albums.length ? '<button class="btn gold sm" data-act="seedAlbums">יצירת 8 האלבומים המוצעים</button>' : ''}</div>
  ${albums.length || loose ? `<div class="albums">${albums.map(a => { const c = cover(a); return `<button class="album" data-act="open" data-h="#/album/${a.id}"><div class="cv" ${c ? `data-path="${esc(c)}" data-bg="1"` : ''}>${c ? '' : '🖼️'}</div><div class="meta"><b>${esc(a.title)}</b><span class="small muted">${counts[a.id] || 0} פריטים</span> ${pubBadge(a)}</div></button>`; }).join('')}
  ${loose ? `<button class="album" data-act="open" data-h="#/album/none"><div class="cv">📁</div><div class="meta"><b>תמונות ללא אלבום</b><span class="small muted">${loose} פריטים</span></div></button>` : ''}</div>`
      : `<div class="empty">עדיין אין אלבומים${isFamily() ? '' : ' ציבוריים'}.</div>`}`;
}
function albumItems(id) { return alive(S.media).filter(m => id === 'none' ? (!m.album_id && m.kind === 'photo') : m.album_id === id); }
function vAlbum(r) {
  const a = r.a === 'none' ? { id: 'none', title: 'תמונות ללא אלבום' } : S.albums.find(x => x.id === r.a && !x.deleted_at);
  if (!a) return `<div class="empty">האלבום לא נמצא או שאינו ציבורי. <a href="#/albums">חזרה</a></div>`;
  const items = albumItems(a.id);
  return `<div class="row" style="justify-content:space-between"><a href="#/albums">→ כל האלבומים</a>${a.id !== 'none' ? editBtns('mem_albums', a) : ''}</div>
  <h2>${esc(a.title)}</h2>${a.category && a.category !== a.title ? `<p class="center muted">${esc(a.category)}</p>` : ''}${a.description ? `<p class="center prose" style="font-size:1rem">${paras(a.description)}</p>` : ''}
  <div class="row" style="justify-content:center;margin-bottom:14px">${a.id !== 'none' ? pubBadge(a) : ''}${items.length ? `<button class="btn gold sm" data-act="slideshow" data-list="album:${a.id}">▶ מצגת</button>` : ''}${a.id !== 'none' ? addBtn('upload', 'הוספת תמונות', `data-album="${a.id}"`) : ''}</div>
  ${items.length ? gallery(items, 'album:' + a.id) : '<div class="empty">אין עדיין פריטים באלבום זה.</div>'}`;
}
function gallery(items, listKey) {
  return `<div class="gallery">${items.map((m, i) => `<button class="gi" data-act="lb" data-list="${listKey}" data-i="${i}">
    ${m.path_thumb ? `<img loading="lazy" data-path="${esc(m.path_thumb)}" alt="${esc(m.title || '')}">` : `<span class="ic">${m.kind === 'audio' ? '🎙️' : m.kind === 'video' ? '🎞️' : m.kind === 'document' ? '📄' : '🖼️'}</span>`}
    ${m.kind === 'video' ? '<span class="play">▶</span>' : ''}${isFamily() && !effPublic(m) ? '<span class="lock">🔒</span>' : ''}</button>`).join('')}</div>`;
}
function listByKey(key) {
  const [k, v] = key.split(':');
  if (k === 'album') return albumItems(v);
  if (k === 'kind') return alive(S.media).filter(m => m.kind === v);
  if (k === 'section') return alive(S.media).filter(m => m.section === v);
  if (k === 'show') return photosForShow();
  return [];
}

function vLife(r) {
  const tab = r.a || 'story';
  const tabs = `<div class="tabs"><a href="#/life" class="${tab === 'story' ? 'on' : ''}">סיפור חייה</a><a href="#/life/timeline" class="${tab === 'timeline' ? 'on' : ''}">ציר זמן</a><a href="#/life/values" class="${tab === 'values' ? 'on' : ''}">ערכים ומסרים</a></div>`;
  if (tab === 'timeline') {
    const items = alive(S.timeline);
    return `<h2>תחנות בחייה</h2>${tabs}<div class="center" style="margin-bottom:14px">${addBtn('newTimeline', 'תחנה חדשה')}</div>
    ${items.length ? `<div class="tl">${items.map(t => `<div class="it"><div class="yr">${esc(t.year || '')} ${t.date_text ? '· ' + esc(t.date_text) : ''}</div><div class="story"><div class="hd"><h3 style="margin:0">${esc(t.title)}</h3>${pubBadge(t)}</div>${t.body ? `<div class="body">${paras(t.body)}</div>` : ''}${editBtns('mem_timeline', t)}</div></div>`).join('')}</div>` : '<div class="empty">עדיין לא נוספו תחנות.</div>'}`;
  }
  if (tab === 'values') {
    const items = alive(S.stories).filter(x => x.kind === 'value');
    return `<h2>משפטים, ערכים ומסרים</h2>${tabs}<div class="center" style="margin-bottom:14px">${addBtn('newStory', 'משפט או ערך', 'data-kind="value"')}</div>
    ${items.length ? `<div class="grid2">${items.map(x => `<div class="quote">${x.title ? `<b>${esc(x.title)}</b><br>` : ''}${paras(x.body)}<span class="by">${esc(x.author_name || '')} ${pubBadge(x)}</span>${editBtns('mem_stories', x)}</div>`).join('')}</div>` : '<div class="empty">עדיין לא נוספו משפטים וערכים.</div>'}`;
  }
  const ls = alive(S.stories).filter(x => x.kind === 'life_story');
  const lifeMedia = alive(S.media).filter(m => m.section === 'life');
  return `<h2>סיפור חייה</h2>${tabs}
  ${ls.length ? ls.map(x => `<article class="card stack">${x.title ? `<h3 class="center">${esc(x.title)}</h3>` : ''}<div class="prose">${paras(x.body)}</div><div class="row" style="justify-content:space-between"><span class="muted small">${esc(x.author_name || '')}</span>${pubBadge(x)}${editBtns('mem_stories', x)}</div></article>`).join('')
      : `<div class="empty">סיפור החיים עדיין לא נכתב.</div>`}
  <div class="center" style="margin-top:14px">${addBtn('newStory', ls.length ? 'פרק נוסף בסיפור החיים' : 'כתיבת סיפור החיים', 'data-kind="life_story"')}</div>
  ${lifeMedia.length ? `<h3>תמונות ומסמכים לסיפור</h3>${gallery(lifeMedia, 'section:life')}` : ''}`;
}

function storyCards(items) {
  return items.map(x => `<div class="story"><div class="hd"><div>${x.title ? `<h3 style="margin:0">${esc(x.title)}</h3>` : ''}<div class="by">${esc(x.author_name || '')}${x.story_date ? ' · ' + esc(x.story_date) : ''}</div></div>${pubBadge(x)}</div>
    <div class="body ${String(x.body || '').length > 600 ? 'clamp' : ''}" id="b-${x.id}">${paras(x.body)}</div>
    <div class="row" style="justify-content:space-between;margin-top:6px">${String(x.body || '').length > 600 ? `<button class="btn ghost sm" data-act="expand" data-id="${x.id}">להמשך קריאה</button>` : '<span></span>'}${editBtns('mem_stories', x)}</div></div>`).join('<div style="height:12px"></div>');
}
function vMemories(r) {
  const tab = r.a || 'memories';
  const tabs = `<div class="tabs"><a href="#/memories" class="${tab === 'memories' ? 'on' : ''}">זיכרונות המשפחה</a><a href="#/memories/eulogies" class="${tab === 'eulogies' ? 'on' : ''}">דברי הספד</a><a href="#/memories/letters" class="${tab === 'letters' ? 'on' : ''}">מכתבים ומסמכים</a></div>`;
  if (tab === 'eulogies') { const it = alive(S.stories).filter(x => x.kind === 'eulogy'); const md = alive(S.media).filter(m => m.section === 'eulogy'); return `<h2>דברי הספד</h2>${tabs}<div class="row" style="justify-content:center;margin-bottom:14px">${addBtn('newStory', 'דברי הספד', 'data-kind="eulogy"')}${addBtn('upload', 'הקלטה או סרטון של הספד', 'data-section="eulogy"')}</div>${it.length ? storyCards(it) : '<div class="empty">עדיין לא נוספו דברי הספד.</div>'}${md.length ? '<h3>הקלטות וסרטונים</h3>' + gallery(md, 'section:eulogy') : ''}`; }
  if (tab === 'letters') { const it = alive(S.stories).filter(x => x.kind === 'letter'); const docs = alive(S.media).filter(m => m.section === 'letters'); return `<h2>מכתבים, מסמכים וכתבי יד</h2>${tabs}<div class="row" style="justify-content:center;margin-bottom:14px">${addBtn('upload', 'סריקה / צילום מסמך', 'data-section="letters"')}${addBtn('newStory', 'הקלדת מכתב', 'data-kind="letter"')}</div>${docs.length ? gallery(docs, 'section:letters') : ''}${it.length ? '<div style="height:14px"></div>' + storyCards(it) : ''}${!docs.length && !it.length ? '<div class="empty">עדיין לא נוספו מכתבים ומסמכים.</div>' : ''}`; }
  const it = alive(S.stories).filter(x => x.kind === 'memory');
  return `<h2>זיכרונות וסיפורים</h2>${tabs}<div class="center" style="margin-bottom:14px">${addBtn('newStory', 'שיתוף זיכרון', 'data-kind="memory"')}</div>${it.length ? storyCards(it) : '<div class="empty">עדיין לא שותפו זיכרונות.</div>'}`;
}
function vMedia(r) {
  const tab = r.a || 'videos';
  const tabs = `<div class="tabs"><a href="#/media" class="${tab === 'videos' ? 'on' : ''}">סרטונים משפחתיים</a><a href="#/media/audio" class="${tab === 'audio' ? 'on' : ''}">הקלטות קול</a></div>`;
  const kind = tab === 'audio' ? 'audio' : 'video'; const items = alive(S.media).filter(m => m.kind === kind);
  return `<h2>${kind === 'audio' ? 'הקלטות קול מקוריות' : 'סרטוני וידאו משפחתיים'}</h2>${tabs}<div class="center" style="margin-bottom:14px">${addBtn('upload', kind === 'audio' ? 'העלאת הקלטה' : 'העלאת סרטון', `data-accept="${kind}/*"`)}</div>
  ${items.length ? (kind === 'audio' ? `<div class="stack">${items.map(m => `<div class="story"><div class="hd"><h3 style="margin:0">${esc(m.title || 'הקלטה')}</h3>${pubBadge(m, effPublic(m))}</div>${m.caption ? `<div class="by">${esc(m.caption)}</div>` : ''}<audio controls preload="none" style="width:100%;margin-top:8px" data-path="${esc(m.path_original)}"></audio>${m.story ? `<div class="body">${paras(m.story)}</div>` : ''}${editBtns('mem_media', m)}</div>`).join('')}</div>` : gallery(items, 'kind:video'))
      : `<div class="empty">עדיין לא נוספו ${kind === 'audio' ? 'הקלטות' : 'סרטונים'}.</div>`}`;
}
function vTree() {
  const items = alive(S.tree); const root = items.find(x => x.is_root) || items.find(x => !x.parent_id);
  const kids = (id) => items.filter(x => x.parent_id === id && x.id !== id);
  const node = (p, depth) => `<li><div class="person ${p.is_root ? 'root' : ''}"><b>${esc(p.full_name)}</b>${p.spouse ? ` <span class="small">ו${esc(p.spouse)}</span>` : ''}<div class="r">${esc(p.relation || '')}${p.born ? ' · ' + esc(p.born) : ''}</div>${p.notes ? `<div class="small muted">${esc(p.notes)}</div>` : ''}${canEdit(p) ? `<div class="row" style="margin-top:4px"><button class="btn ghost sm" data-act="newTree" data-parent="${p.id}">＋ צאצא</button><button class="btn ghost sm" data-act="edit" data-t="mem_tree" data-id="${p.id}">עריכה</button></div>` : (isFamily() && !STATIC ? `<button class="btn ghost sm" data-act="newTree" data-parent="${p.id}">＋ צאצא</button>` : '')}</div>
    ${depth < 12 && kids(p.id).length ? `<ul>${kids(p.id).map(k => node(k, depth + 1)).join('')}</ul>` : ''}</li>`;
  const orphans = root ? items.filter(x => x !== root && x.parent_id && !items.find(y => y.id === x.parent_id)) : [];
  return `<h2>עץ המשפחה</h2><p class="center muted">ילדים, נכדים ונינים</p>
  ${root ? `<div class="tree" style="overflow-x:auto"><ul>${node(root, 0)}</ul></div>${orphans.length ? `<h3>ללא שיוך</h3><div class="tree"><ul>${orphans.map(o => node(o, 0)).join('')}</ul></div>` : ''}`
      : `<div class="empty">עץ המשפחה עדיין לא נבנה. ${isFamily() && !STATIC ? '<br><br><button class="btn" data-act="treeRoot">התחלת העץ</button>' : ''}</div>`}`;
}
function vYahrzeit() {
  const s = S.settings; const list = nextYahrzeits(s, 10);
  if (!list.length) return `<h2>יום הזיכרון</h2><div class="empty">תאריך הפטירה עדיין לא הוזן.${isAdminRole() ? ' ניתן להזין אותו בעמוד הניהול.' : ''}</div>`;
  const ny = list[0]; const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), 12);
  const days = Math.round((ny - today) / 86400000); const eve = new Date(ny); eve.setDate(eve.getDate() - 1);
  const base = yahrzeitBase(s);
  return `<h2>יום הזיכרון השנתי</h2>
  <div class="yz card"><div class="candle-box" style="margin-top:0"><div class="candle"><div class="glow"></div><div class="flame"></div><div class="wick"></div><div class="wax"></div></div></div>
  <div class="muted small">האזכרה הקרובה</div><div class="big">${days === 0 ? 'היום' : days === 1 ? 'מחר' : 'בעוד ' + days + ' ימים'}</div>
  <div style="font-family:var(--serif);font-size:1.2rem">${esc(hebDateStr(ny))}</div><div>${esc(fmtDate(isoDay(ny)))} · היום העברי מתחיל בשקיעה של ${esc(fmtDate(isoDay(eve)))}</div>
  <div class="row" style="justify-content:center;margin-top:14px"><button class="btn gold" data-act="ics">📅 הוספת תזכורות ליומן</button><button class="btn ghost" data-act="shareYz">שיתוף לבני המשפחה</button></div>
  <p class="small muted">קובץ היומן כולל את 10 ימי האזכרה הבאים, עם תזכורת שבוע מראש ויום מראש. מתאים לאנדרואיד, אייפון ומחשב.</p></div>
  <div class="card"><h3>ימי האזכרה בשנים הבאות</h3><div class="list">${list.map(d => `<div class="li"><span style="font-family:var(--serif)">${esc(hebDateStr(d))}</span><span class="muted">${esc(fmtDate(isoDay(d)))}</span></div>`).join('')}</div>
  <p class="small muted">החישוב לפי ${s.yahrzeit_basis === 'burial' ? 'יום הקבורה' : 'יום הפטירה'} – ${esc(hebDateStr(base))}${s.died_after_sunset && s.yahrzeit_basis !== 'burial' ? ' (הפטירה הייתה אחרי השקיעה)' : ''}. ${hebParts(base).month.startsWith('Adar') ? 'מנהג אדר בשנה מעוברת: ' + ({ adar1: 'אדר א׳', adar2: 'אדר ב׳', both: 'אדר א׳ וגם אדר ב׳' }[s.adar_custom] || 'אדר א׳') + '. ' : ''}במקרי ספק מומלץ להתייעץ עם רב.</p></div>`;
}

/* ---------- כניסה, הצטרפות, חשבון ---------- */
function vLogin() {
  if (STATIC) return '<div class="empty">זהו עותק עצמאי לצפייה בלבד.</div>';
  if (S.uid && S.me) return `<div class="card center">את/ה מחובר/ת. <a href="#/">לדף הבית</a></div>`;
  return `<h2>כניסת בני משפחה</h2><div class="card" style="max-width:440px;margin:0 auto">
  <label class="f"><span>אימייל</span><input type="email" id="li_email" autocomplete="username" dir="ltr"></label>
  <label class="f"><span>סיסמה</span><input type="password" id="li_pw" autocomplete="current-password" dir="ltr"></label>
  <button class="btn" style="width:100%" data-act="login">כניסה</button>
  <p class="small muted" style="margin-bottom:0">ההצטרפות לאלבום היא בהזמנה אישית בלבד. מי ששכח סיסמה – מנהל האלבום יכול לאפס אותה.</p>
  ${S.uid && !S.me ? '<p class="small">החשבון שלך מחובר אך אינו משויך לאלבום. פתח את קישור ההזמנה שקיבלת.</p><button class="btn ghost sm" data-act="logout">התנתקות</button>' : ''}</div>`;
}
let joinState = { mode: 'new', info: null };
function vJoin(r) {
  const token = r.a || '';
  if (!joinState.info || joinState.token !== token) {
    joinState = { mode: 'new', info: null, token };
    db.rpc('mem_check_invite', { p_token: token }).then(i => { joinState.info = i || { ok: false }; render(); }).catch(() => { joinState.info = { ok: false }; render(); });
    return '<div class="loading">בודק את ההזמנה…</div>';
  }
  if (!joinState.info.ok) return '<div class="empty">קישור ההזמנה אינו בתוקף (פג תוקפו, בוטל או כבר נוצל). פנה למנהל האלבום לקבלת קישור חדש.</div>';
  const owner = joinState.info.role === 'owner';
  const logged = !!S.uid;
  return `<h2>${owner ? 'הקמת חשבון המנהל הראשי' : 'הצטרפות לאלבום המשפחתי'}</h2>
  <div class="card" style="max-width:480px;margin:0 auto">
  ${owner ? '<p>קישור זה מיועד למנהל הראשי של האלבום. לאחר ההרשמה תתבקש להפעיל אימות דו שלבי.</p>' : '<p>לאחר ההרשמה, מנהל האלבום יאשר את הצטרפותך.</p>'}
  <label class="f"><span>השם שלך (כפי שיופיע לבני המשפחה)</span><input type="text" id="j_name" value="${esc(joinState.info.label || '')}"></label>
  <label class="f"><span>קרבה לנפטרת (לדוגמה: נכדה, בן, אחיין)</span><input type="text" id="j_rel"></label>
  ${logged ? `<p class="small muted">את/ה מחובר/ת כבר לחשבון. לחיצה על "הצטרפות" תשייך אותו לאלבום.</p>` : `
  <div class="tabs" style="justify-content:flex-start"><a href="javascript:void 0" data-act="joinMode" data-m="new" class="${joinState.mode === 'new' ? 'on' : ''}">חשבון חדש</a><a href="javascript:void 0" data-act="joinMode" data-m="old" class="${joinState.mode === 'old' ? 'on' : ''}">כבר יש לי חשבון</a></div>
  <label class="f"><span>אימייל</span><input type="email" id="j_email" dir="ltr" autocomplete="username"></label>
  <label class="f"><span>${joinState.mode === 'new' ? 'בחר סיסמה (לפחות 8 תווים)' : 'הסיסמה שלך'}</span><input type="password" id="j_pw" dir="ltr" autocomplete="${joinState.mode === 'new' ? 'new-password' : 'current-password'}"></label>`}
  <button class="btn" style="width:100%" data-act="join">הצטרפות</button></div>`;
}
function vAccount() {
  if (!S.uid) return vLogin();
  const st = S.me ? ({ pending: 'ממתין לאישור המנהל', approved: 'מאושר', blocked: 'חסום' }[S.me.status]) : 'לא משויך לאלבום';
  const role = S.me ? ({ owner: 'מנהל ראשי', admin: 'מנהל', family: 'בן/בת משפחה' }[S.me.role]) : '';
  return `<h2>החשבון שלי</h2><div class="card stack" style="max-width:520px;margin:0 auto">
  <div><b>${esc(S.me ? S.me.display_name : '')}</b> <span class="badge">${esc(role)}</span> <span class="badge ${S.me && S.me.status === 'approved' ? 'ok' : 'priv'}">${esc(st)}</span></div>
  <div class="small muted">אימות דו שלבי: ${S.aal === 'aal2' ? 'פעיל בחיבור זה ✓' : 'לא פעיל בחיבור זה'}</div>
  ${isAdminRole() && S.aal !== 'aal2' ? '<a class="btn gold" href="#/mfa">הפעלת אימות דו שלבי (חובה למנהלים)</a>' : ''}
  ${!isAdminRole() && S.me && S.aal !== 'aal2' ? '<a class="btn ghost sm" href="#/mfa">הפעלת אימות דו שלבי (רשות)</a>' : ''}
  <h3>החלפת סיסמה</h3><label class="f"><span>סיסמה חדשה</span><input type="password" id="ac_pw" dir="ltr" autocomplete="new-password"></label><button class="btn ghost" data-act="changePw">שמירת סיסמה</button>
  <hr style="border:0;border-top:1px solid var(--line)"><button class="btn danger" data-act="logout">התנתקות</button></div>`;
}
let mfaState = null;
function vMfa() {
  if (!S.uid) return vLogin();
  if (S.aal === 'aal2') return `<div class="card center">אימות דו שלבי פעיל ✓ <a href="#/${isAdminRole() ? 'admin' : ''}">המשך</a></div>`;
  const verified = (S.factors || []).filter(f => f.status === 'verified' && f.factor_type === 'totp');
  if (verified.length) return `<h2>אימות דו שלבי</h2><div class="card" style="max-width:440px;margin:0 auto">
    <p>פתח את אפליקציית האימות בטלפון (למשל Google Authenticator) והקלד את הקוד בן 6 הספרות של "אלבום הזיכרון".</p>
    <label class="f"><span>קוד אימות</span><input type="text" inputmode="numeric" maxlength="6" id="mfa_code" dir="ltr" autocomplete="one-time-code"></label>
    <button class="btn" style="width:100%" data-act="mfaVerify" data-f="${verified[0].id}">אישור</button>
    <p class="small muted">איבדת את הטלפון? מנהל חלופי יכול לאפס לך את האימות הדו שלבי.</p></div>`;
  if (!mfaState) return `<h2>הפעלת אימות דו שלבי</h2><div class="card stack" style="max-width:480px;margin:0 auto">
    <p>אימות דו שלבי מגן על האלבום: גם מי שיודע את הסיסמה לא יוכל לנהל אותו בלי הטלפון שלך.</p>
    <ol><li>התקן בטלפון את האפליקציה Google Authenticator (חינמית, מחנות Google Play או App Store).</li><li>לחץ על הכפתור למטה.</li></ol>
    <button class="btn gold" data-act="mfaEnroll">התחלה</button></div>`;
  return `<h2>הפעלת אימות דו שלבי</h2><div class="card stack" style="max-width:480px;margin:0 auto">
    <ol><li>באפליקציית Google Authenticator לחץ על ＋.</li><li>בחר "הזנת מפתח הגדרה" והעתק את המפתח שלמטה (או סרוק את הקוד ממכשיר אחר).</li><li>הקלד כאן את הקוד בן 6 הספרות שמופיע באפליקציה.</li></ol>
    <div class="center"><img alt="קוד הגדרה" style="width:200px;height:200px;background:#fff;border-radius:8px" src="${esc(mfaState.totp.qr_code)}"></div>
    <pre class="code">${esc(mfaState.totp.secret)}</pre><button class="btn ghost sm" data-act="copy" data-v="${esc(mfaState.totp.secret)}">העתקת המפתח</button>
    <label class="f"><span>קוד מהאפליקציה</span><input type="text" inputmode="numeric" maxlength="6" id="mfa_code" dir="ltr" autocomplete="one-time-code"></label>
    <button class="btn" data-act="mfaVerify" data-f="${mfaState.id}">הפעלה</button></div>`;
}

/* ---------- ניהול ---------- */
let adminCache = { invites: null, audit: null, admin: null, trash: null };
function vAdmin(r) {
  if (STATIC) return '<div class="empty">אין ניהול בעותק עצמאי.</div>';
  if (!isAdminRole()) return '<div class="empty">עמוד זה מיועד למנהלי האלבום.</div>';
  if (S.aal !== 'aal2') { setTimeout(() => go('#/mfa'), 0); return '<div class="loading">נדרש אימות דו שלבי…</div>'; }
  const tab = r.a || 'details';
  const T = [['details', 'פרטי ההנצחה'], ['family', 'בני משפחה'], ['trash', 'סל מחזור'], ['log', 'יומן פעולות'], ['qr', 'קוד QR למצבה'], ['backup', 'גיבוי וייצוא'], ['upkeep', 'שימור לדורות']];
  const tabs = `<div class="tabs">${T.map(([k, t]) => `<a href="#/admin/${k}" class="${tab === k ? 'on' : ''}">${t}</a>`).join('')}</div>`;
  const body = ({ details: aDetails, family: aFamily, trash: aTrash, log: aLog, qr: aQr, backup: aBackup, upkeep: aUpkeep }[tab] || aDetails)();
  return `<h2>ניהול האלבום</h2>${tabs}${body}`;
}
function aDetails() {
  const s = S.settings; const v = (k) => esc(s[k] || '');
  const sel = (k, opts) => `<select id="s_${k}">${opts.map(([val, t]) => `<option value="${val}" ${s[k] === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="card">
  <div class="grid2"><label class="f"><span>שם הנפטרת</span><input type="text" id="s_full_name" value="${v('full_name')}"></label>
  <label class="f"><span>שם עברי מלא (לדוגמה: שרה בת אברהם ורבקה)</span><input type="text" id="s_hebrew_name" value="${v('hebrew_name')}"></label></div>
  <label class="f"><span>שורת תיאור קצרה (רשות)</span><input type="text" id="s_subtitle" value="${v('subtitle')}" placeholder="אם, סבתא וסבתא רבה אוהבת"></label>
  <div class="grid2"><label class="f"><span>תאריך לידה לועזי</span><input type="date" id="s_birth_date" value="${v('birth_date')}"></label>
  <label class="f"><span>תאריך לידה עברי (נמלא אוטומטית אם ריק)</span><input type="text" id="s_birth_hebrew" value="${v('birth_hebrew')}"></label>
  <label class="f"><span>תאריך פטירה לועזי</span><input type="date" id="s_death_date" value="${v('death_date')}"></label>
  <label class="f"><span>תאריך פטירה עברי (נמלא אוטומטית אם ריק)</span><input type="text" id="s_death_hebrew" value="${v('death_hebrew')}"></label></div>
  <label class="chk"><input type="checkbox" id="s_died_after_sunset" ${s.died_after_sunset ? 'checked' : ''}> הפטירה הייתה אחרי השקיעה (התאריך העברי הוא של היום הבא)</label>
  <div id="hebPreview" class="small muted"></div>
  <label class="f"><span>הכיתוב המרכזי</span><input type="text" id="s_inscription" value="${v('inscription') || 'תהא נשמתה צרורה בצרור החיים'}"></label>
  <h3>מנהג המשפחה ליום האזכרה</h3>
  <div class="grid2"><label class="f"><span>לפי</span>${sel('yahrzeit_basis', [['death', 'יום הפטירה (המקובל)'], ['burial', 'יום הקבורה']])}</label>
  <label class="f"><span>תאריך קבורה (אם שונה)</span><input type="date" id="s_burial_date" value="${v('burial_date')}"></label>
  <label class="f"><span>פטירה באדר – בשנה מעוברת</span>${sel('adar_custom', [['adar1', 'אדר א׳'], ['adar2', 'אדר ב׳'], ['both', 'גם אדר א׳ וגם אדר ב׳']])}</label>
  <label class="f"><span>פטירה ביום ל׳ בחודש שאין בו ל׳ השנה</span>${sel('missing30', [['next1', 'א׳ בחודש הבא'], ['day29', 'כ״ט בחודש']])}</label></div>
  <button class="btn" data-act="saveSettings">שמירת הפרטים</button></div>
  <div class="grid2" style="margin-top:14px">
  <div class="card stack"><h3 style="margin:0">תמונת ההנצחה המרכזית</h3>${s.portrait_path ? `<img data-path="${esc(s.portrait_path)}" style="max-width:160px;border-radius:12px">` : '<p class="muted">טרם נבחרה תמונה</p>'}<input type="file" id="portraitFile" accept="image/*"><button class="btn ghost sm" data-act="savePortrait">העלאת התמונה</button></div>
  <div class="card stack"><h3 style="margin:0">מוזיקת רקע (מופעלת ידנית בלבד)</h3>${s.music_path ? `<audio controls preload="none" style="width:100%" data-path="${esc(s.music_path)}"></audio><button class="btn danger sm" data-act="removeMusic">הסרת המוזיקה</button>` : '<p class="muted">לא נבחרה מוזיקה</p>'}
  <label class="f"><span>שם היצירה</span><input type="text" id="s_music_title" value="${v('music_title')}"></label><input type="file" id="musicFile" accept="audio/*"><button class="btn ghost sm" data-act="saveMusic">שמירת המוזיקה</button></div></div>`;
}
function aFamily() {
  if (!adminCache.invites) { db.sel('mem_invites', 'select=*&order=created_at.desc').then(x => { adminCache.invites = x; render(); }).catch(e => toast(errMsg(e), 1)); }
  const roleName = { owner: 'מנהל ראשי', admin: 'מנהל חלופי', family: 'בן/בת משפחה' };
  const mem = S.members.slice().sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0));
  const admins = S.members.filter(m => m.status === 'approved' && ['owner', 'admin'].includes(m.role)).length;
  const base = location.href.split('#')[0];
  const invs = (adminCache.invites || []).filter(i => !i.used_at && !i.revoked && new Date(i.expires_at) > new Date());
  return `${admins < 2 ? '<div class="card" style="border-color:var(--gold);margin-bottom:14px">💡 מומלץ למנות לפחות מנהל חלופי אחד מקרב המשפחה, כדי שהאלבום יישאר מנוהל לאורך שנים.</div>' : ''}
  <div class="card"><h3 style="margin-top:0">הזמנת בן משפחה</h3><label class="f"><span>שם המוזמן (לזיהוי)</span><input type="text" id="inv_label"></label>
  <label class="f"><span>תפקיד</span><select id="inv_role"><option value="family">בן/בת משפחה</option><option value="admin">מנהל חלופי</option></select></label>
  <button class="btn" data-act="newInvite">יצירת קישור הזמנה</button>
  ${invs.length ? `<h3>הזמנות פתוחות</h3><div class="list">${invs.map(i => `<div class="li"><span>${esc(i.label || 'ללא שם')} <span class="badge">${roleName[i.role]}</span> <span class="small muted">בתוקף עד ${fmtDate(i.expires_at)}</span></span><span class="row"><button class="btn ghost sm" data-act="copy" data-v="${esc(base + '#/join/' + i.token)}">העתקה</button><button class="btn ghost sm" data-act="waInvite" data-v="${esc(base + '#/join/' + i.token)}">וואטסאפ</button><button class="btn danger sm" data-act="revokeInvite" data-id="${i.id}">ביטול</button></span></div>`).join('')}</div>` : ''}</div>
  <div class="card" style="margin-top:14px"><h3 style="margin-top:0">חברי האלבום</h3><div class="list">${mem.map(m => `<div class="li"><span><b>${esc(m.display_name)}</b> ${m.relation ? `<span class="small muted">(${esc(m.relation)})</span>` : ''}<br><span class="small muted" dir="ltr">${esc(m.email || '')}</span><br><span class="badge">${roleName[m.role]}</span> <span class="badge ${m.status === 'approved' ? 'ok' : 'priv'}">${({ pending: 'ממתין לאישור', approved: 'מאושר', blocked: 'חסום' })[m.status]}</span>${m.can_edit_all ? ' <span class="badge">עורך כללי</span>' : ''}</span>
    <span class="row">${m.status !== 'approved' ? `<button class="btn sm" data-act="mem" data-op="approve" data-id="${m.user_id}">אישור</button>` : ''}
    ${m.role !== 'owner' ? `${m.status === 'approved' ? `<button class="btn ghost sm" data-act="mem" data-op="block" data-id="${m.user_id}">חסימה</button>` : ''}
      <button class="btn ghost sm" data-act="mem" data-op="${m.role === 'admin' ? 'demote' : 'promote'}" data-id="${m.user_id}">${m.role === 'admin' ? 'הסרת ניהול' : 'מינוי למנהל חלופי'}</button>
      <button class="btn ghost sm" data-act="mem" data-op="editall" data-id="${m.user_id}">${m.can_edit_all ? 'ביטול עריכה כללית' : 'הרשאת עריכה כללית'}</button>` : ''}
    ${m.user_id !== S.uid ? `<button class="btn ghost sm" data-act="mem" data-op="resetpw" data-id="${m.user_id}">איפוס סיסמה</button><button class="btn ghost sm" data-act="mem" data-op="resetmfa" data-id="${m.user_id}">איפוס אימות דו שלבי</button>` : ''}
    ${isOwner() && m.user_id !== S.uid && m.status === 'approved' ? `<button class="btn gold sm" data-act="mem" data-op="transfer" data-id="${m.user_id}">העברת בעלות</button>` : ''}
    ${m.role !== 'owner' && m.user_id !== S.uid ? `<button class="btn danger sm" data-act="mem" data-op="remove" data-id="${m.user_id}">הסרה</button>` : ''}</span></div>`).join('')}</div>
  <p class="small muted">"עורך כללי" יכול לערוך גם תכנים שהעלו אחרים. בן משפחה רגיל עורך רק את מה שהוא העלה.</p></div>`;
}
function aTrash() {
  const tables = [['mem_media', 'קבצים'], ['mem_albums', 'אלבומים'], ['mem_stories', 'סיפורים וטקסטים'], ['mem_timeline', 'ציר זמן'], ['mem_tree', 'עץ משפחה']];
  const label = (t, x) => t === 'mem_media' ? (x.title || x.caption || x.kind) : (x.title || x.full_name || (x.body || '').slice(0, 40));
  let html = ''; let n = 0;
  for (const [t, name] of tables) {
    const arr = (t === 'mem_media' ? S.media : t === 'mem_albums' ? S.albums : t === 'mem_stories' ? S.stories : t === 'mem_timeline' ? S.timeline : S.tree).filter(x => x.deleted_at);
    if (!arr.length) continue; n += arr.length;
    html += `<h3>${name}</h3><div class="list">${arr.map(x => `<div class="li"><span>${t === 'mem_media' && x.path_thumb ? `<img data-path="${esc(x.path_thumb)}" style="width:48px;height:48px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-left:8px">` : ''}${esc(label(t, x))} <span class="small muted">נמחק ${fmtDate(x.deleted_at)}</span></span><span class="row"><button class="btn sm" data-act="restore" data-t="${t}" data-id="${x.id}">שחזור</button><button class="btn danger sm" data-act="purge" data-t="${t}" data-id="${x.id}">מחיקה לצמיתות</button></span></div>`).join('')}</div>`;
  }
  return `<div class="card">${n ? html : '<div class="empty">סל המחזור ריק.</div>'}<p class="small muted">פריטים שנמחקו נשמרים כאן עד שמנהל משחזר אותם או מוחק אותם לצמיתות.</p></div>`;
}
function aLog() {
  if (!adminCache.audit) { db.sel('mem_audit', 'select=id,at,actor_name,action,table_name,row_id,new_row->>title,new_row->>full_name,new_row->>display_name&order=at.desc&limit=300').then(x => { adminCache.audit = x; render(); }).catch(e => toast(errMsg(e), 1)); return '<div class="loading">טוען יומן…</div>'; }
  const A = { insert: 'הוספה', update: 'עדכון', delete: 'מחיקה לצמיתות', soft_delete: 'העברה לסל', restore: 'שחזור', reset_password: 'איפוס סיסמה', reset_mfa: 'איפוס אימות דו שלבי' };
  const Tn = { mem_media: 'קובץ', mem_albums: 'אלבום', mem_stories: 'טקסט', mem_timeline: 'ציר זמן', mem_tree: 'עץ משפחה', mem_settings: 'פרטי הנצחה', mem_members: 'חבר', mem_invites: 'הזמנה', mem_admin_settings: 'תחזוקה', auth: 'חשבון' };
  const tz = { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">300 הפעולות האחרונות</h3><button class="btn ghost sm" data-act="refreshLog">רענון</button></div><div class="list">${adminCache.audit.map(a => `<div class="li"><span>${esc(A[a.action] || a.action)} · ${esc(Tn[a.table_name] || a.table_name)} ${esc(a.title || a.full_name || a.display_name || '')}</span><span class="small muted">${esc(a.actor_name || 'מערכת')} · ${new Date(a.at).toLocaleString('he-IL', tz)}</span></div>`).join('') || '<div class="empty">אין פעולות</div>'}</div><p class="small muted">השעות לפי שעון ישראל.</p></div>`;
}
function siteUrl() { return (S.settings.site_url || '').trim(); }
function aQr() {
  const u = siteUrl();
  return `<div class="card stack"><p>קוד ה-QR הוא <b>סטטי וקבוע</b>: הכתובת מקודדת בתוכו ישירות, ללא שירות QR חיצוני, ללא מנוי וללא תאריך תפוגה. הסריקה פותחת את עמוד ההנצחה בדפדפן, בלי להתקין שום אפליקציה.</p>
  <p class="small muted">חשוב: הכתובת חייבת להיות בדומיין שבבעלות המשפחה. אם בעתיד יוחלף שרת או ספק אחסון – מפנים את הדומיין לשרת החדש, והקוד על המצבה ממשיך לעבוד כמו שהוא.</p>
  <label class="f"><span>הכתובת הקבועה של אלבום הזיכרון</span><input type="url" id="qr_url" dir="ltr" value="${esc(u)}" placeholder="https://www.example.co.il/"></label>
  <button class="btn ghost sm" data-act="saveQrUrl">שמירת הכתובת</button>
  ${u ? `<div class="center"><div class="qrbox" id="qrPreview">${qrSvg(u, 4)}</div><div class="small muted" dir="ltr">${esc(u)}</div></div>
  <div class="row" style="justify-content:center"><button class="btn gold" data-act="qrDl" data-f="svg">הורדת SVG (לחריטה)</button><button class="btn gold" data-act="qrDl" data-f="pdf">הורדת PDF</button><button class="btn gold" data-act="qrDl" data-f="png">הורדת PNG</button></div>
  <p class="small muted">רמת תיקון שגיאות גבוהה (H): הקוד ימשיך להיסרק גם אם כ-30% ממנו יישחק או יתלכלך. לחריטה מומלץ גודל של 4×4 ס״מ לפחות, בניגודיות גבוהה (כהה על בהיר).</p>
  <p class="small"><b>לפני חריטה:</b> סרוק את הקוד מהמסך עם שני טלפונים שונים ווודא שנפתח עמוד ההנצחה.</p>` : '<div class="empty">הזן את הכתובת הקבועה כדי ליצור את הקוד.</div>'}</div>`;
}
function aBackup() {
  const files = alive(S.media); const total = files.reduce((a, m) => a + (+m.size_bytes || 0), 0);
  return `<div class="card stack"><h3 style="margin:0">ייצוא וגיבוי</h3>
  <p class="small muted">באלבום ${files.length} קבצים בנפח כולל של כ-${sizeTxt(total) || '0'}.</p>
  <div class="list">
  <div class="li"><span><b>קובץ גיבוי מלא</b><br><span class="small muted">כל הטקסטים, הפרטים וכל הקבצים המקוריים באיכות מלאה, בקובץ ZIP אחד.</span></span><button class="btn" data-act="exportZip" data-mode="full">יצירה והורדה</button></div>
  <div class="li"><span><b>אתר עצמאי</b><br><span class="small muted">עותק של אלבום ההנצחה שפועל בכל שרת אחר, או ממחשב ביתי, בלי שום תלות. כולל את כל התכנים.</span></span><button class="btn" data-act="exportZip" data-mode="site">יצירה והורדה</button></div>
  <div class="li"><span><b>אתר עצמאי – תכנים ציבוריים בלבד</b><br><span class="small muted">מתאים לפרסום פתוח.</span></span><button class="btn ghost" data-act="exportZip" data-mode="sitepub">יצירה והורדה</button></div>
  <div class="li"><span><b>נתונים בלבד (JSON)</b><br><span class="small muted">קובץ קטן עם כל הטקסטים והפרטים, בלי הקבצים.</span></span><button class="btn ghost" data-act="exportJson">הורדה</button></div>
  </div><div id="expProg"></div>
  <h3>בדיקת תקינות</h3><p class="small muted">בודק שכל הרשומות קריאות, ומוריד מדגם של קבצים כדי לוודא שהם שלמים ונגישים.</p><button class="btn ghost" data-act="integrity">הרצת בדיקה</button><div id="intRes"></div>
  <p class="small muted">גיבוי אוטומטי יומי של מסד הנתונים מתבצע אצל ספק השרת. מומלץ בנוסף להוריד "קובץ גיבוי מלא" פעם בכמה חודשים ולשמור אותו בשני מקומות נפרדים (למשל Google Drive ודיסק חיצוני).</p></div>`;
}
function aUpkeep() {
  if (!adminCache.admin) { db.sel('mem_admin_settings', 'id=eq.1&select=*').then(x => { adminCache.admin = x[0] || {}; render(); }).catch(e => toast(errMsg(e), 1)); return '<div class="loading">טוען…</div>'; }
  const a = adminCache.admin; const v = (k) => esc(a[k] || '');
  const soon = (d) => d && (parseISO(d) - new Date()) / 86400000 < 60;
  const admins = S.members.filter(m => m.status === 'approved' && ['owner', 'admin'].includes(m.role));
  return `<div class="card stack"><h3 style="margin:0">חידושים ותזכורות</h3>
  ${soon(a.domain_renewal) ? '<div class="badge priv">⚠️ חידוש הדומיין מתקרב!</div>' : ''}${soon(a.hosting_renewal) ? '<div class="badge priv">⚠️ חידוש האחסון מתקרב!</div>' : ''}
  <div class="grid2"><label class="f"><span>שם הדומיין</span><input type="text" id="u_domain_name" dir="ltr" value="${v('domain_name')}"></label>
  <label class="f"><span>תאריך חידוש הדומיין</span><input type="date" id="u_domain_renewal" value="${v('domain_renewal')}"></label>
  <label class="f"><span>ספק האחסון והערות</span><input type="text" id="u_hosting_notes" value="${v('hosting_notes')}"></label>
  <label class="f"><span>תאריך חידוש האחסון</span><input type="date" id="u_hosting_renewal" value="${v('hosting_renewal')}"></label></div>
  <label class="f"><span>הנחיות לדור הבא (איפה הדומיין רשום, מי משלם, פרטי קשר)</span><textarea id="u_notes">${v('notes')}</textarea></label>
  <div class="row"><button class="btn" data-act="saveUpkeep">שמירה</button><button class="btn ghost" data-act="upkeepIcs">תזכורות חידוש ליומן</button></div>
  <p class="small muted">בדיקת גיבוי אחרונה: ${a.last_backup_check ? fmtDate(a.last_backup_check) : 'טרם בוצעה'}</p></div>
  <div class="card stack" style="margin-top:14px"><h3 style="margin:0">העברת הניהול לדור הבא</h3>
  <p>מנהלים כיום: ${admins.map(m => `<b>${esc(m.display_name)}</b>${m.role === 'owner' ? ' (ראשי)' : ''}`).join(', ') || '—'}</p>
  <ol class="small"><li>מזמינים את בן המשפחה שימשיך את הניהול (בלשונית "בני משפחה") בתפקיד "מנהל חלופי".</li><li>הוא נרשם ומפעיל אימות דו שלבי.</li><li>המנהל הראשי לוחץ אצלו על "העברת בעלות".</li><li>מעבירים אליו גם את הבעלות על הדומיין ועל חשבונות השרת (לפי ההנחיות שנשמרו למעלה).</li></ol>
  <p class="small muted">אם המנהל הראשי איבד גישה – מנהל חלופי יכול לאפס לו סיסמה ואימות דו שלבי.</p></div>`;
}

/* ---------- QR ---------- */
function qrMatrix(text) {
  const { QRCode, QRErrorCorrectLevel } = window.QRCodeLib;
  const q = new QRCode(-1, QRErrorCorrectLevel.H); q.addData(text); q.make();
  const n = q.getModuleCount(); const m = [];
  for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
  return m;
}
function qrPath(m, quiet) { let d = ''; m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + quiet},${r + quiet}h1v1h-1z`; })); return d; }
function qrSvg(text, quiet = 4) {
  const m = qrMatrix(text); const n = m.length + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#ffffff"/><path fill="#000000" d="${qrPath(m, quiet)}"/></svg>`;
}
function qrPng(text, px = 4096) {
  const m = qrMatrix(text); const quiet = 4, n = m.length + quiet * 2, k = Math.floor(px / n), size = k * n;
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.fillStyle = '#000';
  m.forEach((row, r) => row.forEach((on, cc) => { if (on) x.fillRect((cc + quiet) * k, (r + quiet) * k, k, k); }));
  return new Promise(r => c.toBlob(r, 'image/png'));
}
function qrPdf(text) {
  // PDF וקטורי: עמוד A4 עם קוד ברוחב 10 ס"מ במרכז
  const m = qrMatrix(text); const quiet = 4, n = m.length + quiet * 2;
  const W = 595.28, H = 841.89, side = 283.46, mod = side / n, x0 = (W - side) / 2, y0 = (H - side) / 2;
  let ops = `1 1 1 rg ${x0.toFixed(2)} ${y0.toFixed(2)} ${side.toFixed(2)} ${side.toFixed(2)} re f 0 0 0 rg\n`;
  m.forEach((row, r) => row.forEach((on, c) => { if (on) ops += `${(x0 + (c + quiet) * mod).toFixed(3)} ${(y0 + side - (r + quiet + 1) * mod).toFixed(3)} ${mod.toFixed(3)} ${mod.toFixed(3)} re\n`; }));
  ops += 'f\n';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << >> >>`,
    `<< /Length ${ops.length} >>\nstream\n${ops}endstream`];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([out], { type: 'application/pdf' });
}
function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/* ---------- יומן ---------- */
function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function icsFile(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//memorial-album//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  events.forEach((e, i) => {
    const d = isoDay(e.date).replace(/-/g, ''); const nx = new Date(e.date); nx.setDate(nx.getDate() + 1);
    lines.push('BEGIN:VEVENT', `UID:mem-${d}-${i}@memorial`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${isoDay(nx).replace(/-/g, '')}`, `SUMMARY:${icsEscape(e.title)}`, `DESCRIPTION:${icsEscape(e.desc)}`);
    (e.alarms || []).forEach(a => lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(e.title)}`, `TRIGGER:${a}`, 'END:VALARM'));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}

/* ---------- חלונות ועריכה ---------- */
function modal(title, html, buttons) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog"><h3>${esc(title)}</h3><div class="mbody">${html}</div><div class="row" style="justify-content:flex-start;margin-top:14px">${(buttons || []).map((b, i) => `<button class="btn ${b.cls || ''}" data-mb="${i}">${esc(b.label)}</button>`).join('')}<button class="btn ghost" data-mb="x">סגירה</button></div></div>`;
  $('#layer').appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener('click', async (e) => {
    if (e.target === bg) return close();
    const t = e.target.closest('[data-mb]'); if (!t) return;
    if (t.dataset.mb === 'x') return close();
    const b = buttons[+t.dataset.mb]; t.disabled = true;
    try { const keep = await b.run(bg, close); if (!keep) close(); } catch (err) { toast(errMsg(err), 1); } finally { t.disabled = false; }
  });
  hydrate(bg);
  return bg;
}
const fv = (root, id) => { const el = $('#' + id, root); if (!el) return null; if (el.type === 'checkbox') return el.checked; const v = el.value.trim(); return v === '' ? null : v; };
function visField(cur) { return `<label class="chk"><input type="checkbox" id="e_pub" ${cur ? 'checked' : ''}> ציבורי – גלוי לכל מבקר (אחרת: לבני המשפחה בלבד)</label>`; }
function albumOptions(sel) { return `<option value="">ללא אלבום</option>` + alive(S.albums).map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.title)}</option>`).join(''); }

function editStory(row, kind) {
  row = row || { kind, is_public: kind === 'value' || kind === 'life_story' };
  const k = row.kind;
  modal((row.id ? 'עריכה: ' : 'הוספה: ') + STORY_KINDS[k], `
    ${k !== 'value' ? `<label class="f"><span>כותרת</span><input type="text" id="e_title" value="${esc(row.title || '')}"></label>` : ''}
    <label class="f"><span>${k === 'value' ? 'המשפט / הערך / המסר' : 'הטקסט'}</span><textarea id="e_body" style="min-height:${k === 'value' ? 90 : 220}px">${esc(row.body || '')}</textarea></label>
    <div class="grid2"><label class="f"><span>${k === 'value' ? 'הקשר (רשות)' : 'נכתב על ידי'}</span><input type="text" id="e_author" value="${esc(row.author_name != null ? row.author_name : (S.me ? S.me.display_name : ''))}"></label>
    ${k !== 'value' ? `<label class="f"><span>מועד (רשות)</span><input type="text" id="e_date" value="${esc(row.story_date || '')}" placeholder="לדוגמה: ${k === 'eulogy' ? 'בהלוויה' : 'קיץ 1972'}"></label>` : ''}</div>
    ${visField(row.is_public)}`, [{
      label: 'שמירה', run: async (r) => {
        const body = fv(r, 'e_body'); if (!body) throw new Error('יש למלא טקסט');
        const data = { kind: k, title: fv(r, 'e_title'), body, author_name: fv(r, 'e_author'), story_date: fv(r, 'e_date'), is_public: fv(r, 'e_pub') };
        if (row.id) await db.upd('mem_stories', 'id=eq.' + row.id, data); else await db.ins('mem_stories', data);
        toast('נשמר'); await reload();
      }
    }]);
}
function editTimeline(row) {
  row = row || { is_public: true };
  modal(row.id ? 'עריכת תחנה' : 'תחנה חדשה בציר הזמן', `
    <div class="grid2"><label class="f"><span>שנה</span><input type="number" id="e_year" value="${esc(row.year || '')}" inputmode="numeric"></label>
    <label class="f"><span>תאריך / תקופה (רשות)</span><input type="text" id="e_dt" value="${esc(row.date_text || '')}"></label></div>
    <label class="f"><span>כותרת</span><input type="text" id="e_title" value="${esc(row.title || '')}" placeholder="לדוגמה: עלייה לארץ"></label>
    <label class="f"><span>תיאור</span><textarea id="e_body">${esc(row.body || '')}</textarea></label>${visField(row.is_public)}`, [{
      label: 'שמירה', run: async (r) => {
        const title = fv(r, 'e_title'); if (!title) throw new Error('יש למלא כותרת');
        const data = { year: fv(r, 'e_year') ? +fv(r, 'e_year') : null, date_text: fv(r, 'e_dt'), title, body: fv(r, 'e_body'), is_public: fv(r, 'e_pub') };
        if (row.id) await db.upd('mem_timeline', 'id=eq.' + row.id, data); else await db.ins('mem_timeline', data);
        toast('נשמר'); await reload();
      }
    }]);
}
function editTree(row, parent) {
  row = row || { parent_id: parent || null, is_public: true };
  const opts = alive(S.tree).filter(p => p.id !== row.id).map(p => `<option value="${p.id}" ${p.id === row.parent_id ? 'selected' : ''}>${esc(p.full_name)}</option>`).join('');
  modal(row.id ? 'עריכת פרטים בעץ' : 'הוספה לעץ המשפחה', `
    <label class="f"><span>שם מלא</span><input type="text" id="e_name" value="${esc(row.full_name || '')}"></label>
    ${row.is_root ? '' : `<label class="f"><span>ילד/ה של</span><select id="e_parent">${opts}</select></label>`}
    <div class="grid2"><label class="f"><span>קרבה לנפטרת</span><input type="text" id="e_rel" value="${esc(row.relation || '')}" placeholder="בת / נכד / נינה"></label>
    <label class="f"><span>בן/בת זוג (רשות)</span><input type="text" id="e_sp" value="${esc(row.spouse || '')}"></label>
    <label class="f"><span>שנת לידה (רשות)</span><input type="text" id="e_born" value="${esc(row.born || '')}"></label></div>
    <label class="f"><span>הערה (רשות)</span><input type="text" id="e_notes" value="${esc(row.notes || '')}"></label>${visField(row.is_public)}`, [{
      label: 'שמירה', run: async (r) => {
        const name = fv(r, 'e_name'); if (!name) throw new Error('יש למלא שם');
        const data = { full_name: name, relation: fv(r, 'e_rel'), spouse: fv(r, 'e_sp'), born: fv(r, 'e_born'), notes: fv(r, 'e_notes'), is_public: fv(r, 'e_pub') };
        if (!row.is_root) data.parent_id = fv(r, 'e_parent');
        if (row.id) await db.upd('mem_tree', 'id=eq.' + row.id, data); else await db.ins('mem_tree', data);
        toast('נשמר'); await reload();
      }
    }]);
}
function editAlbum(row) {
  row = row || { is_public: false };
  modal(row.id ? 'עריכת אלבום' : 'אלבום חדש', `
    <label class="f"><span>שם האלבום</span><input type="text" id="e_title" value="${esc(row.title || '')}" list="catlist"><datalist id="catlist">${CATEGORIES.map(c => `<option value="${c}">`).join('')}</datalist></label>
    <label class="f"><span>קטגוריה</span><select id="e_cat">${['', ...CATEGORIES, 'אחר'].map(c => `<option ${c === (row.category || '') ? 'selected' : ''} value="${c}">${c || 'ללא'}</option>`).join('')}</select></label>
    <label class="f"><span>תיאור (רשות)</span><textarea id="e_desc" style="min-height:70px">${esc(row.description || '')}</textarea></label>
    ${row.id ? `<label class="f"><span>תמונת שער</span><select id="e_cover"><option value="">אוטומטי</option>${alive(S.media).filter(m => m.album_id === row.id && m.path_thumb).map(m => `<option value="${m.id}" ${m.id === row.cover_media_id ? 'selected' : ''}>${esc(m.title || m.caption || fmtDate(m.created_at))}</option>`).join('')}</select></label>` : ''}
    ${visField(row.is_public)}<p class="small muted">אלבום שאינו ציבורי מסתיר את כל התמונות שבו ממבקרים.</p>`, [{
      label: 'שמירה', run: async (r) => {
        const title = fv(r, 'e_title'); if (!title) throw new Error('יש למלא שם');
        const data = { title, category: fv(r, 'e_cat'), description: fv(r, 'e_desc'), is_public: fv(r, 'e_pub') };
        if (row.id) data.cover_media_id = fv(r, 'e_cover');
        if (row.id) await db.upd('mem_albums', 'id=eq.' + row.id, data); else { const x = await db.ins('mem_albums', data); toast('האלבום נוצר'); await loadAll(); go('#/album/' + x[0].id); return; }
        toast('נשמר'); await reload();
      }
    }]);
}
function editMedia(m) {
  modal('פרטי הפריט', `
    <label class="f"><span>כותרת</span><input type="text" id="e_title" value="${esc(m.title || '')}"></label>
    <label class="f"><span>תיאור</span><input type="text" id="e_cap" value="${esc(m.caption || '')}"></label>
    <div class="grid2"><label class="f"><span>תאריך מדויק (אם ידוע)</span><input type="date" id="e_date" value="${esc(m.taken_on || '')}"></label>
    <label class="f"><span>או תקופה משוערת</span><input type="text" id="e_dtxt" value="${esc(m.taken_on_text || '')}" placeholder="לדוגמה: שנות ה-60"></label></div>
    <label class="f"><span>שמות המצולמים</span><input type="text" id="e_people" value="${esc(m.people || '')}"></label>
    <label class="f"><span>סיפור קצר</span><textarea id="e_story">${esc(m.story || '')}</textarea></label>
    <div class="grid2"><label class="f"><span>אלבום</span><select id="e_album">${albumOptions(m.album_id)}</select></label>
    <label class="f"><span>מדור</span><select id="e_sec">${[['gallery', 'אלבום התמונות'], ['life', 'סיפור חיים'], ['letters', 'מכתבים ומסמכים'], ['eulogy', 'הספדים'], ['videos', 'סרטונים'], ['recordings', 'הקלטות']].map(([k, t]) => `<option value="${k}" ${m.section === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${visField(m.is_public)}`, [{
      label: 'שמירה', run: async (r) => {
        const data = { title: fv(r, 'e_title'), caption: fv(r, 'e_cap'), taken_on: fv(r, 'e_date'), taken_on_text: fv(r, 'e_dtxt'), people: fv(r, 'e_people'), story: fv(r, 'e_story'), album_id: fv(r, 'e_album'), section: fv(r, 'e_sec'), is_public: fv(r, 'e_pub') };
        await db.upd('mem_media', 'id=eq.' + m.id, data); toast('נשמר'); closeLb(); await reload();
      }
    }]);
}
function openUpload(opts) {
  opts = opts || {};
  const accept = opts.accept || (opts.section === 'letters' ? 'image/*,application/pdf' : 'image/*,video/*,audio/*,application/pdf');
  const albumSel = opts.album || '';
  const defaultPub = opts.album ? !!(S.albums.find(a => a.id === opts.album) || {}).is_public : false;
  modal('העלאת קבצים', `
    <label class="f"><span>בחירת קבצים (אפשר כמה בבת אחת)</span><input type="file" id="up_files" multiple accept="${accept}"></label>
    <label class="f"><span>אלבום</span><select id="up_album">${albumOptions(albumSel)}</select></label>
    <details><summary class="small">פרטים משותפים לכל הקבצים (רשות)</summary>
    <label class="f"><span>תיאור</span><input type="text" id="up_cap"></label>
    <div class="grid2"><label class="f"><span>תאריך</span><input type="date" id="up_date"></label><label class="f"><span>או תקופה</span><input type="text" id="up_dtxt"></label></div>
    <label class="f"><span>שמות המצולמים</span><input type="text" id="up_people"></label>
    <label class="f"><span>סיפור קצר</span><textarea id="up_story" style="min-height:70px"></textarea></label></details>
    <label class="chk"><input type="checkbox" id="up_pub" ${defaultPub ? 'checked' : ''}> ציבורי – גלוי לכל מבקר</label>
    <p class="small muted">הקבצים המקוריים נשמרים באיכות מלאה, ולצידם נוצרת גרסה מותאמת לצפייה מהירה. אפשר להוסיף תיאור לכל תמונה בנפרד אחר כך (בלחיצה על התמונה ← "פרטים").</p>
    <div id="up_list" class="stack"></div>`, [{
      label: 'העלאה', run: async (r) => {
        const files = Array.from($('#up_files', r).files || []); if (!files.length) throw new Error('לא נבחרו קבצים');
        const common = { album_id: fv(r, 'up_album'), caption: fv(r, 'up_cap'), taken_on: fv(r, 'up_date'), taken_on_text: fv(r, 'up_dtxt'), people: fv(r, 'up_people'), story: fv(r, 'up_story'), is_public: fv(r, 'up_pub') };
        const list = $('#up_list', r);
        list.innerHTML = files.map((f, i) => `<div><div class="small">${esc(f.name)} <span class="muted">${sizeTxt(f.size)}</span> <span id="ups${i}"></span></div><div class="prog"><i id="upp${i}"></i></div></div>`).join('');
        let ok = 0, fail = 0;
        for (let i = 0; i < files.length; i++) {
          const f = files[i]; const set = (p) => { $('#upp' + i, r).style.width = Math.round(p * 100) + '%'; };
          try {
            if (f.size > 200 * 1024 * 1024) throw new Error('גדול מ-200MB');
            await uploadOne(f, common, opts.section, set); ok++; $('#ups' + i, r).textContent = '✓';
          } catch (e) { fail++; $('#ups' + i, r).textContent = '✗ ' + errMsg(e); console.error(e); }
        }
        toast(`הועלו ${ok} קבצים${fail ? `, ${fail} נכשלו` : ''}`, fail > 0);
        await loadAll(); render();
        return fail > 0;
      }
    }]);
}
async function uploadOne(f, common, section, setP) {
  const id = uuid(); const kind = kindOf(f);
  const ext = ((f.name || '').match(/\.([a-z0-9]{1,5})$/i) || [, 'bin'])[1].toLowerCase();
  const base = `m/${id}/`; const row = { id, kind, mime: f.type || null, size_bytes: f.size, title: (f.name || '').replace(/\.[^.]+$/, ''), ...common };
  row.section = section || (kind === 'video' ? 'videos' : kind === 'audio' ? 'recordings' : kind === 'document' ? 'letters' : 'gallery');
  row.path_original = base + 'original.' + ext;
  let versions = null;
  if (kind === 'photo') { try { versions = await makeImageVersions(f); } catch (e) { versions = null; } }
  else if (kind === 'video') { const t = await videoThumb(f); if (t) versions = { thumb: t }; }
  const steps = 1 + (versions && versions.display ? 1 : 0) + (versions && versions.thumb ? 1 : 0); let done = 0;
  const prog = (p) => setP((done + p) / steps);
  await uploadFile(row.path_original, f, prog); done++;
  if (versions && versions.display) { row.path_display = base + 'display.jpg'; row.width = versions.width; row.height = versions.height; await uploadFile(row.path_display, versions.display, prog); done++; }
  if (versions && versions.thumb) { row.path_thumb = base + 'thumb.jpg'; await uploadFile(row.path_thumb, versions.thumb, prog); done++; }
  if (kind === 'photo' && !row.path_display && /image\/(jpeg|png|gif|webp)/.test(f.type)) { row.path_display = row.path_original; row.path_thumb = row.path_original; }
  await db.ins('mem_media', row); setP(1);
}

/* ---------- צפייה במסך מלא ומצגת ---------- */
let LB = null;
function openLb(list, i, slideshow) {
  if (!list.length) return;
  closeLb();
  LB = { list, i: Math.max(0, Math.min(i, list.length - 1)), timer: null };
  const el = document.createElement('div'); el.className = 'lb'; el.id = 'lb';
  el.innerHTML = `<div class="tb"><button data-lb="close" aria-label="סגירה">✕</button><span class="small" id="lbCount" dir="ltr"></span><span class="row"><button data-lb="play" id="lbPlay">▶ מצגת</button><button data-lb="info">ℹ︎</button><button data-lb="fs">⛶</button>${isFamily() && !STATIC ? '<button data-lb="edit">פרטים</button>' : ''}<button data-lb="dl" title="הורדת המקור">⬇</button></span></div>
    <div class="stage" id="lbStage"><button class="nav prev" data-lb="prev" aria-label="הקודם">›</button><button class="nav next" data-lb="next" aria-label="הבא">‹</button></div><div class="info" id="lbInfo"></div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  let sx = null;
  const st = $('#lbStage', el);
  st.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  st.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) lbStep(dx > 0 ? 1 : -1); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-lb]'); if (!b) return; const a = b.dataset.lb;
    if (a === 'close') closeLb(); else if (a === 'prev') lbStep(-1); else if (a === 'next') lbStep(1); else if (a === 'info') el.classList.toggle('hide-info');
    else if (a === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => { }); }
    else if (a === 'play') lbToggle(); else if (a === 'edit') { const m = LB.list[LB.i]; if (canEdit(m)) editMedia(m); else toast('ניתן לערוך רק פריטים שהעלית', 1); }
    else if (a === 'dl') lbDownload(); });
  lbShow(); if (slideshow) lbToggle(true);
}
function lbShow() {
  if (!LB) return; const m = LB.list[LB.i]; const st = $('#lbStage');
  $$('img,video,audio,.doc', st).forEach(x => { if (x.tagName === 'IMG') { x.style.opacity = 0; setTimeout(() => x.remove(), 900); } else x.remove(); });
  $('#lbCount').textContent = `${LB.i + 1} / ${LB.list.length}`;
  const p = m.kind === 'photo' ? (m.path_display || m.path_original) : m.path_original;
  signPaths([p, m.path_thumb]).then(() => {
    if (!LB || LB.list[LB.i] !== m) return; const u = furl(p); let node;
    if (m.kind === 'photo') { node = document.createElement('img'); node.style.opacity = 0; node.onload = () => { node.style.opacity = 1; }; node.src = u; node.alt = m.title || ''; }
    else if (m.kind === 'video') { node = document.createElement('video'); node.controls = true; node.playsInline = true; node.preload = 'metadata'; if (m.path_thumb) node.poster = furl(m.path_thumb); node.src = u; }
    else if (m.kind === 'audio') { node = document.createElement('audio'); node.controls = true; node.src = u; }
    else { node = document.createElement('div'); node.className = 'doc'; node.innerHTML = `<div style="font-size:3rem">📄</div><a class="btn gold" target="_blank" rel="noopener" href="${esc(u)}">פתיחת המסמך</a>`; }
    $('#lbStage').appendChild(node);
  });
  const when = m.taken_on ? fmtDate(m.taken_on) : (m.taken_on_text || '');
  $('#lbInfo').innerHTML = `<h3>${esc(m.title || '')}</h3>${m.caption ? `<div>${esc(m.caption)}</div>` : ''}<div class="m">${[when, m.people ? 'בתמונה: ' + m.people : ''].filter(Boolean).map(esc).join(' · ')}</div>${m.story ? `<div style="white-space:pre-wrap;margin-top:6px;font-family:var(--serif)">${esc(m.story)}</div>` : ''}`;
  // טעינה מוקדמת של הבא
  const nx = LB.list[(LB.i + 1) % LB.list.length]; if (nx && nx.kind === 'photo') signPaths([nx.path_display || nx.path_original]).then(() => { const im = new Image(); im.src = furl(nx.path_display || nx.path_original); });
}
function lbStep(d) { if (!LB) return; const m = LB.list[LB.i]; if (m.kind === 'video' || m.kind === 'audio') { const pl = $('#lbStage video,#lbStage audio'); if (pl) pl.pause(); } LB.i = (LB.i + d + LB.list.length) % LB.list.length; lbShow(); }
function lbToggle(force) {
  if (!LB) return; const on = force !== undefined ? force : !LB.timer;
  if (LB.timer) { clearInterval(LB.timer); LB.timer = null; }
  if (on) { const photos = LB.list.filter(m => m.kind === 'photo'); if (photos.length > 1 && photos.length !== LB.list.length) { LB.list = photos; LB.i = 0; lbShow(); } LB.timer = setInterval(() => lbStep(1), 5500); }
  const b = $('#lbPlay'); if (b) b.textContent = on ? '❚❚ עצירה' : '▶ מצגת';
}
async function lbDownload() { const m = LB.list[LB.i]; try { await signPaths([m.path_original]); const u = furl(m.path_original); const r = await fetch(u); const b = await r.blob(); saveBlob(b, (m.title || 'file') + '.' + (m.path_original.split('.').pop())); } catch (e) { toast('ההורדה נכשלה', 1); } }
function closeLb() { if (!LB) return; if (LB.timer) clearInterval(LB.timer); LB = null; const el = $('#lb'); if (el) el.remove(); document.body.style.overflow = ''; if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); }
document.addEventListener('keydown', e => { if (!LB) return; if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') lbStep(1); else if (e.key === 'ArrowRight') lbStep(-1); });

let homeTimer = null;
function stopShows() { if (homeTimer) { clearInterval(homeTimer); homeTimer = null; } }
function afterRender(r) {
  stopShows();
  if (r.name === 'home') {
    const imgs = $$('#homeShow img'); if (imgs.length > 1) { let k = 0; homeTimer = setInterval(() => { imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on'); const c = $('#homeCap'); if (c) c.textContent = imgs[k].dataset.cap || ''; }, 6000); }
    const sh = $('#homeShow'); if (sh) sh.onclick = () => openLb(photosForShow(), 0, true);
  }
  if (r.name === 'admin' && (r.a || 'details') === 'details') {
    const upd = () => { const d = $('#s_death_date') && $('#s_death_date').value; const b = $('#s_birth_date') && $('#s_birth_date').value; const after = $('#s_died_after_sunset') && $('#s_died_after_sunset').checked; let t = '';
      if (b) t += 'לידה: ' + hebDateStr(parseISO(b)) + '  '; if (d) { const x = parseISO(d); if (after) x.setDate(x.getDate() + 1); t += 'פטירה: ' + hebDateStr(x); } const el = $('#hebPreview'); if (el) el.textContent = t ? 'תאריך עברי מחושב – ' + t : ''; };
    ['s_death_date', 's_birth_date', 's_died_after_sunset'].forEach(id => { const el = $('#' + id); if (el) el.addEventListener('change', upd); }); upd();
  }
}

/* ---------- ייצוא ---------- */
/* כותב ZIP פשוט (ללא דחיסה) – ללא תלות בספריות חיצוניות */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function ZipWriter() {
  const entries = [];
  const mk = (prefix) => ({
    file(name, data) { entries.push({ name: prefix + name, data: data instanceof Blob ? data : new Blob([data]) }); return this; },
    folder(name) { return mk(prefix + name.replace(/\/?$/, '/')); },
  });
  const api = mk('');
  api.generateAsync = async (_opts, onUpdate) => {
    const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
    const d = new Date(); const dosT = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const dosD = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]; const nm = enc.encode(e.name); const buf = new Uint8Array(await e.data.arrayBuffer()); const crc = crc32(buf); const size = buf.length;
      if (off + size > 0xFFFFFFF0) throw new Error('הגיבוי גדול מ-4GB. יש לבצע גיבוי של נתונים בלבד ולהוריד קבצים בחלקים');
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, nm, e.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dosT, true); c.setUint16(14, dosD, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, nm);
      off += 30 + nm.length + size;
      onUpdate && onUpdate({ percent: (i + 1) / entries.length * 100 });
    }
    let csize = 0; central.forEach(x => { csize += x.byteLength; });
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
  };
  return api;
}
async function exportZip(mode) {
  const prog = $('#expProg'); const say = (t) => { if (prog) prog.innerHTML = `<p class="small">${esc(t)}</p>`; };
  say('אוסף נתונים…');
  const data = await db.rpc('mem_export_all');
  const pubOnly = mode === 'sitepub';
  const pick = (arr) => pubOnly ? arr.filter(x => x.is_public) : arr;
  const albums = pick(data.albums || []);
  let media = data.media || [];
  if (pubOnly) media = media.filter(m => m.is_public && (!m.album_id || albums.find(a => a.id === m.album_id)));
  const zip = ZipWriter(); const root = mode === 'full' ? zip.folder('memorial-backup') : zip.folder('memorial-site');
  const paths = new Set();
  media.forEach(m => { if (mode === 'full') paths.add(m.path_original); else { if (m.kind === 'photo') { paths.add(m.path_display || m.path_original); if (m.path_thumb) paths.add(m.path_thumb); } else { paths.add(m.path_original); if (m.path_thumb) paths.add(m.path_thumb); } } });
  if (data.settings && data.settings.portrait_path) paths.add(data.settings.portrait_path);
  if (data.settings && data.settings.music_path) paths.add(data.settings.music_path);
  const list = [...paths].filter(Boolean); let i = 0, failed = [];
  for (const p of list) {
    i++; say(`מוריד קבצים ${i} מתוך ${list.length}…`);
    try { const b = await downloadBlob(p); (mode === 'full' ? root.folder('files') : root.folder('media')).file(p, b); } catch (e) { failed.push(p); }
  }
  const strip = (arr) => arr.map(x => { const y = { ...x }; delete y.created_by; delete y.deleted_by; return y; });
  const out = { version: VERSION, exported_at: new Date().toISOString(), settings: data.settings, albums: strip(albums), media: strip(media), stories: strip(pick(data.stories || [])), timeline: strip(pick(data.timeline || [])), tree: strip(pick(data.tree || [])) };
  if (mode === 'full') {
    out.members = data.members;
    root.file('data.json', JSON.stringify(out, null, 2));
    root.file('קרא-אותי.txt', `גיבוי מלא של אלבום הזיכרון\nנוצר: ${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}\n\ndata.json – כל הטקסטים והפרטים.\nfiles/ – כל הקבצים המקוריים באיכות מלאה, לפי הנתיב שמופיע ב-data.json (שדה path_original).\n${failed.length ? '\nקבצים שלא הורדו: ' + failed.join(', ') : ''}`);
  } else {
    say('אורז את האתר…');
    const [html, app, qr] = await Promise.all(['index.html', 'app.js', 'vendor/qrcode.js'].map(f => fetch(f, { cache: 'no-store' }).then(r => r.text())));
    root.file('index.html', html.replace('<meta name="robots" content="noindex">', pubOnly ? '' : '<meta name="robots" content="noindex">'));
    root.file('app.js', app); root.file('vendor/qrcode.js', qr);
    root.file('config.js', '/* עותק עצמאי – הנתונים בקובץ זה */\nwindow.MEM_STATIC = ' + JSON.stringify(out) + ';\n');
    root.file('קרא-אותי.txt', `עותק עצמאי של אלבום הזיכרון\nנוצר: ${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}\n\nכדי לפרסם: מעלים את כל תוכן התיקייה לכל שרת אחסון אתרים (כמו GitHub Pages, Netlify או Cloudflare Pages) ומפנים אליו את הדומיין.\nלצפייה במחשב: פותחים את index.html בדפדפן.\n${failed.length ? '\nקבצים שלא הורדו: ' + failed.join(', ') : ''}`);
  }
  say('יוצר קובץ ZIP… (בגיבוי גדול זה עשוי לקחת כמה דקות)');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) => say(`יוצר קובץ ZIP… ${Math.round(m.percent)}%`));
  const name = (mode === 'full' ? 'גיבוי-אלבום-זיכרון-' : 'אתר-אלבום-זיכרון-') + isoDay(new Date()) + '.zip';
  saveBlob(blob, name); say(`הקובץ נוצר (${sizeTxt(blob.size)}).${failed.length ? ' ' + failed.length + ' קבצים לא הורדו.' : ''}`);
}
async function integrityCheck() {
  const box = $('#intRes'); const say = (t) => { box.innerHTML = t; };
  say('<p class="small">בודק…</p>');
  const data = await db.rpc('mem_export_all');
  const med = data.media || []; const sample = med.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(10, med.length));
  let ok = 0; const bad = [];
  for (const m of sample) { try { const b = await downloadBlob(m.path_original); if (b.size > 0 && (!m.size_bytes || Math.abs(b.size - m.size_bytes) < 16)) ok++; else bad.push(m.title || m.id); } catch (e) { bad.push(m.title || m.id); } }
  const today = isoDay(new Date());
  await db.upd('mem_admin_settings', 'id=eq.1', { last_backup_check: today }); adminCache.admin = null;
  say(`<div class="card" style="margin-top:8px"><p>רשומות: ${(data.albums || []).length} אלבומים, ${med.length} קבצים, ${(data.stories || []).length} טקסטים, ${(data.timeline || []).length} תחנות, ${(data.tree || []).length} בני משפחה בעץ.</p><p>${ok} מתוך ${sample.length} קבצים שנבדקו תקינים ושלמים${bad.length ? ' ✗ בעייתיים: ' + esc(bad.join(', ')) : ' ✓'}</p></div>`);
}

/* ---------- טיפול בלחיצות ---------- */
const ACT = {
  menu: () => $('#nav').classList.toggle('open'),
  open: (b) => go(b.dataset.h),
  music: async () => {
    if (!audioEl) { await signPaths([S.settings.music_path]); audioEl = new Audio(furl(S.settings.music_path)); audioEl.loop = true; audioEl.onpause = audioEl.onplay = renderMusic; }
    if (audioEl.paused) audioEl.play().catch(() => toast('לא ניתן לנגן', 1)); else audioEl.pause();
  },
  expand: (b) => { const el = $('#b-' + b.dataset.id); if (el) { el.classList.remove('clamp'); b.remove(); } },
  lb: (b) => openLb(listByKey(b.dataset.list), +b.dataset.i),
  slideshow: (b) => openLb(listByKey(b.dataset.list).filter(m => m.kind === 'photo'), 0, true),
  upload: (b) => openUpload({ album: b.dataset.album, section: b.dataset.section, accept: b.dataset.accept }),
  newAlbum: () => editAlbum(null),
  seedAlbums: async () => { for (let i = 0; i < CATEGORIES.length; i++) await db.ins('mem_albums', { title: CATEGORIES[i], category: CATEGORIES[i], sort: i, is_public: false }); toast('האלבומים נוצרו (כרגע למשפחה בלבד)'); await reload(); },
  newStory: (b) => editStory(null, b.dataset.kind),
  newTimeline: () => editTimeline(null),
  newTree: (b) => editTree(null, b.dataset.parent),
  treeRoot: async () => { await db.ins('mem_tree', { full_name: S.settings.full_name || 'הנפטרת', relation: 'הנפטרת', is_root: true, is_public: true }); await reload(); },
  edit: (b) => {
    const t = b.dataset.t, id = b.dataset.id; const arr = { mem_stories: S.stories, mem_timeline: S.timeline, mem_tree: S.tree, mem_albums: S.albums, mem_media: S.media }[t]; const row = arr.find(x => x.id === id); if (!row) return;
    ({ mem_stories: editStory, mem_timeline: editTimeline, mem_tree: editTree, mem_albums: editAlbum, mem_media: editMedia })[t](row);
  },
  trash: (b) => modal('מחיקה', '<p>הפריט יועבר לסל המחזור. מנהל האלבום יוכל לשחזר אותו.</p>', [{ label: 'העברה לסל', cls: 'danger', run: async () => { await db.upd(b.dataset.t, 'id=eq.' + b.dataset.id, { deleted_at: new Date().toISOString() }); toast('הועבר לסל המחזור'); await reload(); } }]),
  restore: async (b) => { await db.upd(b.dataset.t, 'id=eq.' + b.dataset.id, { deleted_at: null }); toast('שוחזר'); await reload(); },
  purge: (b) => modal('מחיקה לצמיתות', '<p><b>פעולה זו אינה ניתנת לביטול.</b> הפריט וכל הקבצים שלו יימחקו לגמרי.</p>', [{ label: 'מחיקה לצמיתות', cls: 'danger', run: async () => {
    const t = b.dataset.t, id = b.dataset.id;
    if (t === 'mem_media') { const m = S.media.find(x => x.id === id); if (m) await removeFiles([m.path_original, m.path_display, m.path_thumb].filter((p, i, a) => p && a.indexOf(p) === i)); }
    await db.del(t, 'id=eq.' + id); toast('נמחק לצמיתות'); await reload(); } }]),
  login: async () => {
    const e = $('#li_email').value.trim(), p = $('#li_pw').value; if (!e || !p) return toast('יש למלא אימייל וסיסמה', 1);
    await authApi.signIn(e, p); await afterLogin();
  },
  logout: async () => { await authApi.signOut(); S.me = null; S.uid = null; S.factors = []; mfaState = null; adminCache = {}; await reload(); go('#/'); },
  joinMode: (b) => { joinState.mode = b.dataset.m; render(); },
  join: async () => {
    const name = $('#j_name').value.trim(); const rel = $('#j_rel').value.trim(); if (!name) return toast('יש למלא שם', 1);
    if (!S.uid) {
      const email = $('#j_email').value.trim(), pw = $('#j_pw').value; if (!email || !pw) return toast('יש למלא אימייל וסיסמה', 1);
      if (joinState.mode === 'new') { try { await fn('mem-join', { token: joinState.token, email, password: pw }); } catch (e) { if (e.data && e.data.error) throw new Error(e.data.error); throw e; } }
      await authApi.signIn(email, pw);
    }
    const st = await db.rpc('mem_redeem_invite', { p_token: joinState.token, p_name: name, p_relation: rel || null });
    joinState = { mode: 'new', info: null };
    toast(st === 'approved' ? 'ברוך הבא!' : 'נרשמת בהצלחה. ההצטרפות ממתינה לאישור המנהל');
    await afterLogin();
  },
  changePw: async () => { const p = $('#ac_pw').value; if (p.length < 8) return toast('לפחות 8 תווים', 1); await authApi.setPassword(p); toast('הסיסמה עודכנה'); $('#ac_pw').value = ''; },
  mfaEnroll: async () => { mfaState = await authApi.enroll(); render(); },
  mfaVerify: async (b) => { const c = $('#mfa_code').value.trim(); if (!/^\d{6}$/.test(c)) return toast('יש להקליד 6 ספרות', 1); await authApi.verify(b.dataset.f, c); mfaState = null; toast('האימות הדו שלבי פעיל'); await afterLogin(true); },
  copy: async (b) => { try { await navigator.clipboard.writeText(b.dataset.v); toast('הועתק'); } catch (e) { modal('העתקה', `<pre class="code">${esc(b.dataset.v)}</pre>`, []); } },
  waInvite: (b) => window.open('https://wa.me/?text=' + encodeURIComponent('הוזמנת להצטרף לאלבום הזיכרון המשפחתי' + (S.settings.full_name ? ' של ' + S.settings.full_name : '') + ':\n' + b.dataset.v), '_blank'),
  saveSettings: async () => {
    const g = (id) => { const el = $('#s_' + id); if (!el) return undefined; if (el.type === 'checkbox') return el.checked; const v = el.value.trim(); return v === '' ? null : v; };
    const keys = ['full_name', 'hebrew_name', 'subtitle', 'birth_date', 'birth_hebrew', 'death_date', 'death_hebrew', 'died_after_sunset', 'inscription', 'yahrzeit_basis', 'burial_date', 'adar_custom', 'missing30'];
    const data = {}; keys.forEach(k => { const v = g(k); if (v !== undefined) data[k] = v; }); if (!data.inscription) data.inscription = 'תהא נשמתה צרורה בצרור החיים';
    await db.upd('mem_settings', 'id=eq.1', data);
    const root = S.tree.find(x => x.is_root && !x.deleted_at); if (root && data.full_name && root.full_name !== data.full_name && root.full_name === S.settings.full_name) await db.upd('mem_tree', 'id=eq.' + root.id, { full_name: data.full_name });
    toast('הפרטים נשמרו'); await reload();
  },
  savePortrait: async () => {
    const f = ($('#portraitFile').files || [])[0]; if (!f) return toast('בחר תמונה', 1);
    const v = await makeImageVersions(f); const p = `site/portrait-${Date.now()}.jpg`; const po = `site/portrait-${Date.now()}-original.${(f.name.split('.').pop() || 'jpg').toLowerCase()}`;
    await uploadFile(po, f); await uploadFile(p, v.display);
    await db.upd('mem_settings', 'id=eq.1', { portrait_path: p }); toast('התמונה עודכנה'); await reload();
  },
  saveMusic: async () => {
    const f = ($('#musicFile').files || [])[0]; const title = $('#s_music_title').value.trim() || null;
    if (f) { if (f.size > 30 * 1024 * 1024) return toast('קובץ המוזיקה גדול מדי (עד 30MB)', 1); const p = `site/music-${Date.now()}.${(f.name.split('.').pop() || 'mp3').toLowerCase()}`; await uploadFile(p, f); await db.upd('mem_settings', 'id=eq.1', { music_path: p, music_title: title }); if (audioEl) { audioEl.pause(); audioEl = null; } }
    else await db.upd('mem_settings', 'id=eq.1', { music_title: title });
    toast('נשמר'); await reload();
  },
  removeMusic: async () => { await db.upd('mem_settings', 'id=eq.1', { music_path: null }); if (audioEl) { audioEl.pause(); audioEl = null; } await reload(); },
  newInvite: async () => {
    const label = $('#inv_label').value.trim() || null; const role = $('#inv_role').value;
    const x = await db.ins('mem_invites', { label, role, created_by: S.uid }); adminCache.invites = null;
    const link = location.href.split('#')[0] + '#/join/' + x[0].token;
    modal('קישור ההזמנה נוצר', `<p>שלח את הקישור ל${esc(label || 'בן המשפחה')}. הוא בתוקף ל-30 יום ולשימוש חד פעמי.</p><pre class="code">${esc(link)}</pre>`, [
      { label: 'העתקה', run: async () => { try { await navigator.clipboard.writeText(link); toast('הועתק'); } catch (e) { } return true; } },
      { label: 'שליחה בוואטסאפ', cls: 'gold', run: async () => { ACT.waInvite({ dataset: { v: link } }); return true; } }]);
    render();
  },
  revokeInvite: async (b) => { await db.upd('mem_invites', 'id=eq.' + b.dataset.id, { revoked: true }); adminCache.invites = null; render(); },
  mem: async (b) => {
    const id = b.dataset.id, op = b.dataset.op; const m = S.members.find(x => x.user_id === id); if (!m) return;
    const upd = async (data, msg) => { await db.upd('mem_members', 'user_id=eq.' + id, data); toast(msg); await reload(); };
    if (op === 'approve') return upd({ status: 'approved' }, 'אושר');
    if (op === 'block') return upd({ status: 'blocked' }, 'נחסם');
    if (op === 'promote') return upd({ role: 'admin' }, 'מונה למנהל חלופי');
    if (op === 'demote') return upd({ role: 'family' }, 'הניהול הוסר');
    if (op === 'editall') return upd({ can_edit_all: !m.can_edit_all }, 'עודכן');
    if (op === 'remove') return modal('הסרת חבר', `<p>להסיר את ${esc(m.display_name)} מהאלבום? התכנים שהעלה יישארו.</p>`, [{ label: 'הסרה', cls: 'danger', run: async () => { await db.del('mem_members', 'user_id=eq.' + id); toast('הוסר'); await reload(); } }]);
    if (op === 'transfer') return modal('העברת בעלות', `<p>${esc(m.display_name)} יהפוך למנהל הראשי, ואתה תהפוך למנהל חלופי. יש לוודא שהוא הפעיל אימות דו שלבי.</p>`, [{ label: 'העברת הבעלות', cls: 'gold', run: async () => { await db.rpc('mem_transfer_owner', { p_user: id }); toast('הבעלות הועברה'); await reload(); } }]);
    if (op === 'resetpw') return modal('איפוס סיסמה', `<p>קבע סיסמה זמנית עבור ${esc(m.display_name)} ומסור לו אותה. הוא יוכל להחליף אותה בעמוד "החשבון שלי".</p><label class="f"><span>סיסמה זמנית (לפחות 8 תווים)</span><input type="text" id="rp_pw" dir="ltr" value="${esc(Math.random().toString(36).slice(2, 7) + '-' + Math.random().toString(36).slice(2, 7))}"></label>`, [{ label: 'איפוס', run: async (r) => { await fn('mem-admin', { action: 'reset_password', user_id: id, new_password: $('#rp_pw', r).value.trim() }).catch(e => { throw new Error((e.data && e.data.error) || e.message); }); toast('הסיסמה אופסה'); } }]);
    if (op === 'resetmfa') return modal('איפוס אימות דו שלבי', `<p>מתאים כשבן המשפחה איבד את הטלפון. בכניסה הבאה הוא יגדיר אימות מחדש.</p>`, [{ label: 'איפוס', run: async () => { await fn('mem-admin', { action: 'reset_mfa', user_id: id }).catch(e => { throw new Error((e.data && e.data.error) || e.message); }); toast('האימות אופס'); } }]);
  },
  refreshLog: () => { adminCache.audit = null; render(); },
  saveQrUrl: async () => {
    let u = $('#qr_url').value.trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    if (u) { try { const x = new URL(u); if (!x.hostname.includes('.')) throw 0; u = x.href; } catch (e) { return toast('כתובת לא תקינה', 1); } }
    await db.upd('mem_settings', 'id=eq.1', { site_url: u || null }); toast('הכתובת נשמרה'); await reload();
  },
  qrDl: async (b) => {
    const u = siteUrl(); const host = (() => { try { return new URL(u).hostname; } catch (e) { return 'site'; } })(); const f = b.dataset.f;
    if (f === 'svg') saveBlob(new Blob([qrSvg(u, 4)], { type: 'image/svg+xml' }), `qr-${host}.svg`);
    if (f === 'png') saveBlob(await qrPng(u, 4096), `qr-${host}.png`);
    if (f === 'pdf') saveBlob(qrPdf(u), `qr-${host}.pdf`);
  },
  exportZip: async (b) => { b.disabled = true; try { await exportZip(b.dataset.mode); } catch (e) { toast(errMsg(e), 1); } finally { b.disabled = false; } },
  exportJson: async () => { const d = await db.rpc('mem_export_all'); saveBlob(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), 'נתוני-אלבום-זיכרון-' + isoDay(new Date()) + '.json'); },
  integrity: async (b) => { b.disabled = true; try { await integrityCheck(); } catch (e) { toast(errMsg(e), 1); } finally { b.disabled = false; } },
  saveUpkeep: async () => {
    const g = (id) => { const v = $('#u_' + id).value.trim(); return v === '' ? null : v; };
    await db.upd('mem_admin_settings', 'id=eq.1', { domain_name: g('domain_name'), domain_renewal: g('domain_renewal'), hosting_notes: g('hosting_notes'), hosting_renewal: g('hosting_renewal'), notes: g('notes') });
    adminCache.admin = null; toast('נשמר'); render();
  },
  upkeepIcs: () => {
    const a = adminCache.admin || {}; const ev = [];
    if (a.domain_renewal) ev.push({ date: parseISO(a.domain_renewal), title: 'חידוש דומיין אלבום הזיכרון' + (a.domain_name ? ' – ' + a.domain_name : ''), desc: 'יש לחדש את הדומיין כדי שקוד ה-QR על המצבה ימשיך לעבוד.', alarms: ['-P30D', '-P7D', '-P1D'] });
    if (a.hosting_renewal) ev.push({ date: parseISO(a.hosting_renewal), title: 'חידוש שירותי האחסון של אלבום הזיכרון', desc: a.hosting_notes || '', alarms: ['-P30D', '-P7D'] });
    if (!ev.length) return toast('יש להזין תאריכי חידוש ולשמור', 1);
    saveBlob(icsFile(ev), 'תזכורות-חידוש.ics');
  },
  ics: () => {
    const s = S.settings; const list = nextYahrzeits(s, 10);
    const ev = list.map(d => ({ date: d, title: 'יום האזכרה של ' + (s.full_name || 'הנפטרת') + ' – ' + hebDateStr(d), desc: 'היום העברי מתחיל בשקיעה של הערב הקודם.' + (s.site_url ? '\n' + s.site_url : ''), alarms: ['-P7D', '-P1D'] }));
    saveBlob(icsFile(ev), 'ימי-אזכרה.ics');
  },
  shareYz: async () => {
    const s = S.settings; const ny = nextYahrzeits(s, 1)[0]; if (!ny) return;
    const txt = `יום האזכרה של ${s.full_name || ''} יחול ב${hebDateStr(ny)} (${fmtDate(isoDay(ny))}).` + (s.site_url ? `\nאלבום הזיכרון: ${s.site_url}` : '');
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { } }
    window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  },
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = ACT[b.dataset.act]; if (!f) return;
  e.preventDefault();
  if (b.dataset.busy) return; b.dataset.busy = '1';
  try { await f(b); } catch (err) { console.error(err); toast(errMsg(err), 1); } finally { delete b.dataset.busy; }
});

async function afterLogin(fromMfa) {
  S.uid = Auth.uid(); S.aal = Auth.aal();
  try { const u = await authApi.user(); S.factors = u.factors || []; } catch (e) { S.factors = []; }
  await loadAll();
  if (!S.me) { render(); toast('החשבון אינו משויך לאלבום. השתמש בקישור ההזמנה', 1); return go('#/login'); }
  if (S.me.status === 'pending') { toast('ההצטרפות ממתינה לאישור מנהל האלבום'); return go('#/account'); }
  if (S.me.status === 'blocked') { toast('הגישה נחסמה. פנה למנהל האלבום', 1); await authApi.signOut(); S.me = null; S.uid = null; return reload(); }
  const hasTotp = S.factors.some(f => f.status === 'verified');
  if (S.aal !== 'aal2' && (isAdminRole() || hasTotp)) return go('#/mfa');
  go(fromMfa && isAdminRole() ? '#/admin' : '#/');
}

/* ---------- הפעלה ---------- */
(async function start() {
  try {
    if (!STATIC && Auth.s) { try { await ensureFresh(); const u = await authApi.user(); S.factors = u.factors || []; } catch (e) { if (e.status === 401 || e.status === 403) Auth.s = null; } }
    await loadAll();
    // חובת אימות דו שלבי למי שהגדיר אותו
    if (!STATIC && S.uid && S.aal !== 'aal2' && (isAdminRole() || (S.factors || []).some(f => f.status === 'verified')) && route().name === 'admin') location.hash = '#/mfa';
    render();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<div class="empty">לא ניתן לטעון את האלבום כרגע. נסו שוב מאוחר יותר.<br><span class="small">${esc(errMsg(e))}</span><br><br><button class="btn ghost" onclick="location.reload()">ניסיון נוסף</button></div>`;
  }
})();

window.__mem = { S, nextYahrzeits, hebDateStr, hebParts, gematria, qrMatrix, qrSvg, qrPdf, render, ACT };
})();
