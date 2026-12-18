(function () {
  'use strict';

  var API_URL = 'https://yunju.99kpk.top/API/wd_query.php';
  var APPID = '2804', APPKEY = '1792579441', DOCID = '1';
  var KEY = 'app_lang', DEFAULT = 'zh-CN';
  var LANGS = ['zh-CN', 'zh-TW', 'en', 'ja'];
  var LABEL = { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', en: 'English', ja: '日本語' };

  var cur = DEFAULT;
  try {
    var saved = localStorage.getItem(KEY);
    if (LANGS.indexOf(saved) >= 0) cur = saved;
  } catch (e) {}

  var DATA = { twPairs: '', twFix: {}, dict: {}, pat: {} };
  var TW_MAP = null, READY = false;
  var NBSP = /\u00a0/g;
  var SKIP_TAG = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, SVG: 1, CANVAS: 1, IFRAME: 1 };
  var NO_TEXT_TAG = { TEXTAREA: 1, PRE: 1, CODE: 1, SCRIPT: 1, STYLE: 1 };
  var SKIP_SEL = '.fm,.file-name,.fname,.post-body,.p-body,.c-text,.comment-text,.msg-text,.chat-msg';
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var PATH_RE = /(\/storage\/|\/emulated\/|\/pan\/|^https?:\/\/)/;
  var queue = [], raf = 0, mo = null;

  function keyOf(s) { return s.replace(NBSP, ' ').replace(/\s+/g, ' ').trim(); }

  function twMap() {
    if (TW_MAP) return TW_MAP;
    TW_MAP = {};
    var p = DATA.twPairs || '';
    for (var i = 0; i < p.length; i += 2) TW_MAP[p.charAt(i)] = p.charAt(i + 1);
    return TW_MAP;
  }

  function toTW(s) {
    var m = twMap(), out = '', ch, fix = DATA.twFix || {};
    for (var i = 0; i < s.length; i++) { ch = s.charAt(i); out += m[ch] || ch; }
    for (var k in fix) if (out.indexOf(k) >= 0) out = out.split(k).join(fix[k]);
    return out;
  }

  function translateCore(core) {
    var k = keyOf(core);
    if (!k) return null;
    if (cur === 'zh-TW') return toTW(core);
    var d = DATA.dict[cur];
    if (d && Object.prototype.hasOwnProperty.call(d, k)) return d[k];
    var pats = DATA.pat[cur];
    if (pats) for (var i = 0; i < pats.length; i++) if (pats[i][0].test(k)) return k.replace(pats[i][0], pats[i][1]);
    return null;
  }

  function prefixTr(s, depth) {
    if (!/^[\u4e00-\u9fa5]/.test(s)) return null;
    var d = DATA.dict[cur];
    if (!d) return null;
    depth = depth || 0;
    var best = null, bestLen = 0;
    for (var k in d) {
      if (!/[：:]$/.test(k) && k !== '来自' && k.indexOf('文件保存于') !== 0) continue;
      if (k.length >= 2 && k.length > bestLen && s.indexOf(k) === 0) {
        var rest = s.slice(k.length);
        if (!rest || rest.length > 90) continue;
        var plain = !/[\u4e00-\u9fa5]/.test(rest) || /^\s*[/\\]/.test(rest);
        if (plain) { best = d[k] + rest; bestLen = k.length; continue; }
        if (depth < 2) {
          var t2 = trParts(rest.trim(), depth + 1);
          if (t2) { best = d[k] + ' ' + t2; bestLen = k.length; }
        }
      }
    }
    return best;
  }

  function trParts(s, depth) {
    if (s.indexOf('·') < 0) return null;
    var parts = s.split(' · ');
    if (parts.length < 2) return null;
    var res = [], changed = false;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].replace(/\s+/g, ' ').trim();
      if (!p) continue;
      var t = translateCore(p);
      if (t == null) t = prefixTr(p, (depth || 0) + 1);
      if (t != null) { res.push(t); changed = true; } else res.push(p);
    }
    return changed ? res.join(' · ') : null;
  }

  function tr(raw) {
    if (cur === 'zh-CN' || !raw) return raw;
    if (!/[\u4e00-\u9fa5]/.test(raw)) return raw;
    if (cur === 'zh-TW' && PATH_RE.test(raw)) return raw;
    var m = raw.match(/^([\s]*)([\s\S]*?)([\s]*)$/);
    var head = m[1], core = m[2], tail = m[3];
    var out = translateCore(core);
    if (out == null) out = trParts(core);
    if (out == null) out = prefixTr(core);
    if (out == null) return raw;
    return head + out + tail;
  }

  function inSkip(el) { try { return !!(el.closest && el.closest(SKIP_SEL)); } catch (e) { return false; } }

  function fixEl(el) {
    if (!el || el.nodeType !== 1) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var v = el.getAttribute(a), nv = tr(v);
      if (nv !== v) el.setAttribute(a, nv);
    }
    if (el.tagName === 'INPUT') {
      var t = (el.getAttribute('type') || '').toLowerCase();
      if (t === 'button' || t === 'submit' || t === 'reset') {
        var vv = el.value, nvv = tr(vv);
        if (nvv !== vv) el.value = nvv;
      }
    }
  }

  function walk(root) {
    if (!root || !READY) return;
    if (root.nodeType === 3) {
      var p = root.parentNode;
      if (!p || NO_TEXT_TAG[p.nodeName]) return;
      if (p.nodeType === 1 && inSkip(p)) return;
      if (root.__i18n) return;
      root.__i18n = 1;
      var v = tr(root.nodeValue);
      if (v !== root.nodeValue) root.nodeValue = v;
      return;
    }
    if (root.nodeType !== 1) return;
    if (SKIP_TAG[root.nodeName]) return;
    if (NO_TEXT_TAG[root.nodeName]) { fixEl(root); return; }
    if (root.hasAttribute && root.hasAttribute('data-i18n-skip')) return;
    if (inSkip(root)) return;
    fixEl(root);
    var stack = [root];
    while (stack.length) {
      var n = stack.pop(), kids = n.childNodes;
      if (!kids) continue;
      for (var i = 0; i < kids.length; i++) {
        var c = kids[i];
        if (c.nodeType === 3) {
          if (c.__i18n || NO_TEXT_TAG[n.nodeName]) continue;
          c.__i18n = 1;
          var nv = tr(c.nodeValue);
          if (nv !== c.nodeValue) c.nodeValue = nv;
        } else if (c.nodeType === 1) {
          if (SKIP_TAG[c.nodeName] || c.hasAttribute('data-i18n-skip') || inSkip(c)) continue;
          fixEl(c);
          if (!NO_TEXT_TAG[c.nodeName]) stack.push(c);
        }
      }
    }
  }

  function flush() {
    raf = 0;
    var arr = queue.splice(0, queue.length);
    for (var i = 0; i < arr.length; i++) walk(arr[i]);
  }

  function push(node) {
    if (!node || !READY) return;
    queue.push(node);
    if (!raf) raf = requestAnimationFrame(flush);
  }

  function observe() {
    if (mo || !window.MutationObserver) return;
    mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') {
          if (m.target.__i18n) continue;
          push(m.target);
        } else if (m.type === 'attributes') {
          if (m.target.__i18nEl) continue;
          m.target.__i18nEl = 1;
          fixEl(m.target);
          m.target.__i18nEl = 0;
        } else {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 1 || n.nodeType === 3) push(n);
          }
        }
      }
    });
    mo.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS
    });
  }

  function apply() {
    try {
      document.documentElement.lang = cur === 'zh-TW' ? 'zh-Hant' : cur;
      document.documentElement.setAttribute('data-lang', cur);
    } catch (e) {}
    if (cur === 'zh-CN') return;
    var t = document.title, nt = tr(t);
    if (nt !== t) document.title = nt;
    walk(document.body);
    observe();
  }

  function load(cb) {
    var done = false;
    function finish() { if (!done) { done = true; READY = true; cb(); } }
    try {
      var body = 'appid=' + encodeURIComponent(APPID) +
                 '&key=' + encodeURIComponent(APPKEY) +
                 '&id=' + encodeURIComponent(DOCID);
      fetch(API_URL, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body
      })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          if (String(j.code) !== '1' || !j.content) throw new Error('doc error');
          var d = JSON.parse(j.content);
          if (d.twPairs) DATA.twPairs = d.twPairs;
          if (d.twFix) DATA.twFix = d.twFix;
          if (d.dict) for (var k in d.dict) DATA.dict[k] = d.dict[k];
          if (d.pat) for (var k2 in d.pat)
            DATA.pat[k2] = d.pat[k2].map(function (x) { return [new RegExp(x[0]), x[1]]; });
        })
        .catch(function (e) { try { console.warn('[i18n] load failed', e); } catch (_) {} })
        .then(finish);
    } catch (e) { finish(); }
  }

  function set(code) {
    if (LANGS.indexOf(code) < 0) return;
    try { localStorage.setItem(KEY, code); } catch (e) {}
    cur = code;
    location.reload();
  }

  window.CN_LANG = { code: cur, langs: LANGS, label: LABEL, set: set, apply: apply, t: tr, data: DATA, dict: DATA.dict };

  function boot() {
    if (cur === 'zh-CN') {
      try {
        document.documentElement.lang = 'zh-CN';
        document.documentElement.setAttribute('data-lang', 'zh-CN');
      } catch (e) {}
      return;
    }
    load(function () { apply(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.addEventListener('pageshow', function () { if (cur !== 'zh-CN') apply(); });
})();