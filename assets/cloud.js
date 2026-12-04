// Страница s.html (ссылка на стикеры): скачать шифр, расшифровать в браузере, показать карточки.
// Говорит с тем же сервером, что и расширение (Supabase, адрес и публичный ключ — в sync-config.js).
const Cloud = (() => {
  async function http(path, { method = 'POST', body } = {}) {
    let res;
    try {
      res = await fetch(SYNC.supabaseUrl + path, {
        method, cache: 'no-store', credentials: 'omit',
        headers: { apikey: SYNC.anonKey, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (e) { throw Object.assign(new Error('network'), { code: 'network' }); }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const code = res.status === 429 ? 'ratelimit' : 'server';
      throw Object.assign(new Error(code), { code });
    }
    return data;
  }

  const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
  const dec = new TextDecoder();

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
  const isDark = c => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
    if (!m) return false;
    const lin = i => { const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
    return 1.05 / (L + 0.05) > (L + 0.05) / 0.065;
  };
  // Карточка стикера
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

  return { openShare, parseLink, card };
})();
