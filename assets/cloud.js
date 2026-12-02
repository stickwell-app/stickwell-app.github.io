// Общее для страниц notes.html («Мои стикеры» на телефоне) и s.html (ссылка на стикеры).
// Говорит с тем же сервером, что и расширение (Supabase, адрес и публичный ключ — в sync-config.js).
const Cloud = (() => {
  const SESSION = 'stickwell.session';   // вход на этом сайте; хранится только в этом браузере

  async function http(path, { method = 'POST', body, token } = {}) {
    let res;
    try {
      res = await fetch(SYNC.supabaseUrl + path, {
        method, cache: 'no-store', credentials: 'omit',
        headers: { apikey: SYNC.anonKey, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (e) { throw Object.assign(new Error('network'), { code: 'network' }); }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const c = String(data && (data.code || data.error_code || data.error) || '');
      const m = String(data && (data.msg || data.message || data.error_description) || '');
      const code = c === 'P0402' ? 'inactive' : /not.?confirmed/i.test(m + c) ? 'unconfirmed'
        : /invalid/i.test(m + c) && path.startsWith('/auth/') ? 'credentials' : res.status === 401 || c === '28000' ? 'auth'
        : res.status === 429 ? 'ratelimit' : 'server';
      throw Object.assign(new Error(code), { code });
    }
    return data;
  }

  // ---------- Вход ----------
  const toSession = d => ({ access: d.access_token, refresh: d.refresh_token,
    expires: d.expires_at ? Number(d.expires_at) * 1000 : Date.now() + (Number(d.expires_in) || 3600) * 1000 });
  const load = () => { try { return JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch (e) { return null; } };
  const store = s => { try { if (s) localStorage.setItem(SESSION, JSON.stringify(s)); else localStorage.removeItem(SESSION); } catch (e) {} };

  async function signIn(email, password) {
    store(toSession(await http('/auth/v1/token?grant_type=password', { body: { email: String(email).trim(), password } })));
  }
  // Вход через Google: возвращаемся на эту же страницу с токенами после #
  function googleUrl() {
    const back = location.origin + location.pathname;
    return SYNC.supabaseUrl + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
  }
  // Токены из адреса после входа через Google — сохраняем и сразу убираем из адреса
  function takeRedirect() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('access_token') && !p.get('error')) return null;
    history.replaceState(null, '', location.pathname + location.search);
    if (p.get('error')) return { error: p.get('error_description') || p.get('error') };
    store(toSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in'), expires_at: p.get('expires_at') }));
    return { ok: true };
  }
  async function token(force) {
    const s = load();
    if (!s) throw Object.assign(new Error('auth'), { code: 'auth' });
    if (!force && s.expires - Date.now() > 60000) return s.access;
    try {
      const n = toSession(await http('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }));
      store(n); return n.access;
    } catch (e) {
      if (e.code !== 'network') store(null);
      throw Object.assign(new Error('auth'), { code: 'auth' });
    }
  }
  async function rpc(name, args) {
    try { return await http('/rest/v1/rpc/' + name, { body: args || {}, token: await token(false) }); }
    catch (e) { if (e.code === 'auth') return http('/rest/v1/rpc/' + name, { body: args || {}, token: await token(true) }); throw e; }
  }
  async function user() { return http('/auth/v1/user', { method: 'GET', token: await token(false) }); }
  async function signOut() {
    const s = load();
    store(null);
    if (s) http('/auth/v1/logout', { token: s.access }).catch(() => {});
  }

  // ---------- Стикеры из облака (формат p1: JSON в base64, как в расширении) ----------
  const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
  const dec = new TextDecoder();
  async function myNotes() {
    const got = await rpc('pull_records', { since: 0 });
    const out = [];
    for (const r of got.records || []) {
      if (r.deleted || !r.blob || r.id === '_check' || !String(r.blob).startsWith('p1.')) continue;
      try { const n = JSON.parse(dec.decode(unb64(r.blob.slice(3)))); if (n && n.id) out.push(n); } catch (e) {}
    }
    return out;
  }

  // ---------- Ссылка на стикеры: ключ — в части адреса после #, на сервер он не уходит ----------
  const unb64u = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  function parseLink(hash) {
    const m = /^#?([A-Za-z0-9_-]{16,32})\.([A-Za-z0-9_-]{22})$/.exec(hash || '');
    return m ? { id: m[1], key: m[2] } : null;
  }
  async function openShare(hash) {
    const p = parseLink(hash);
    if (!p) throw Object.assign(new Error('badlink'), { code: 'badlink' });
    const r = await http('/rest/v1/rpc/get_share', { body: { sid: p.id } });
    if (!r || !r.blob || !String(r.blob).startsWith('e1.')) throw Object.assign(new Error('gone'), { code: 'gone' });
    const all = unb64(r.blob.slice(3));
    const key = await crypto.subtle.importKey('raw', unb64u(p.key), 'AES-GCM', false, ['decrypt']);
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
      return JSON.parse(dec.decode(pt));
    } catch (e) { throw Object.assign(new Error('gone'), { code: 'gone' }); }
  }

  // ---------- Показ текста стикера: только жирный, курсив, подчёркнутый, списки и чек-листы ----------
  const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P', 'UL', 'OL', 'LI', 'SPAN']);
  function noteBody(n) {
    const out = document.createDocumentFragment();
    if (typeof n.html !== 'string' || !n.html) {
      String(n.text || '').split('\n').forEach((l, i) => { if (i) out.append(document.createElement('br')); out.append(l); });
      return out;
    }
    const src = new DOMParser().parseFromString('<!doctype html><body>' + n.html, 'text/html').body;
    const copy = (from, to) => {
      for (const node of [...from.childNodes]) {
        if (node.nodeType === 3) { to.append(node.nodeValue); continue; }
        if (node.nodeType !== 1) continue;
        if (!ALLOWED.has(node.tagName)) { copy(node, to); continue; }
        const el = document.createElement(node.tagName.toLowerCase());
        if (node.tagName === 'UL' && node.hasAttribute('data-check')) el.setAttribute('data-check', '1');
        if (node.tagName === 'LI' && node.hasAttribute('data-done')) el.setAttribute('data-done', '1');
        to.append(el); copy(node, el);
      }
    };
    copy(src, out);
    return out;
  }
  function plain(n) {
    const d = document.createElement('div'); d.append(noteBody(n));
    return (d.textContent || '').toLowerCase();
  }
  const isDark = c => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
    if (!m) return false;
    const lin = i => { const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
    return 1.05 / (L + 0.05) > (L + 0.05) / 0.065;
  };
  // Карточка стикера (общая для обеих страниц)
  function card(n, { link = true } = {}) {
    const el = document.createElement('article');
    el.className = 'card' + (isDark(n.color) ? ' dark' : '');
    el.style.background = n.color || '#FFF1A8';
    if (n.quote && n.quote.text) {
      const q = document.createElement('blockquote'); q.textContent = n.quote.text; el.append(q);
    }
    const body = document.createElement('div'); body.className = 'body'; body.append(noteBody(n));
    if (!body.textContent.trim()) { body.textContent = T('Empty note', 'Пустой стикер'); body.classList.add('empty'); }
    el.append(body);
    const meta = document.createElement('div'); meta.className = 'meta';
    if (link && n.scope !== 'global' && /^https?:/i.test(n.url || '')) {
      const a = document.createElement('a'); a.href = n.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = n.title || n.url.replace(/^https?:\/\//, '');
      meta.append(a);
    } else if (n.scope === 'global') {
      meta.append(T('On all sites', 'На всех сайтах'));
    }
    if (n.folder) { const f = document.createElement('span'); f.className = 'folder'; f.textContent = '📁 ' + n.folder; meta.append(f); }
    el.append(meta);
    return el;
  }

  return { signIn, googleUrl, takeRedirect, signOut, user, myNotes, openShare, parseLink, card, plain, hasSession: () => !!load() };
})();
