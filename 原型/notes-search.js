/* notes-search.js: the prototype's search. A classic script (no module, no fetch) that reads
   window.NOTES_DATA (notes-data.js, written by tools/build-data.mjs from the vault).
   It does two jobs, by what it finds on the page:
   - on the home page, the search window in the hero follows what the visitor types in the hero's field;
     the button and the Enter key open the notes list with the typed words (?q=);
   - on the notes list, the filter field hides the rows that do not match and reads ?q= and ?tag= from
     the address bar. A tag from the address bar sits in the field: while the field holds it unchanged,
     only the notes carrying that tag are shown; the first change to the field switches back to matching.
   What was typed is matched, case-insensitively, against every note's title, summary (the first lines of
   its text), tags and full body; title matches come first; up to six results are shown, each with its
   title, the sentence around the first match and its topic; the match count is updated.
   tools/build-pages.mjs loads this same file in Node to write the window's first rows, so a page without
   scripts shows the same results as a page with them. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.NotesSearch = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', api.wire, { once: true });
  else api.wire();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var DEFAULT_QUERY = 'PendSV';   // what the window shows while the field is empty
  var MAX = 6;                    // results in the hero's window
  var LIST = '笔记列表.html';      // where the hero's button and Enter key go
  var NO_MATCH = '没有匹配的笔记。换个词，或者只写标识符的一部分。';

  function lower(s) { return String(s == null ? '' : s).toLowerCase(); }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // where q (lower-case) first occurs in text (lower-case): a whole token before a longer word's part
  // (PendSV before PENDSVSET); an ASCII-free query takes its first occurrence
  function find(text, q) {
    var i = text.indexOf(q);
    if (i < 0 || !/^[a-z0-9_]+$/.test(q)) return i;
    var m = new RegExp('(^|[^a-z0-9_])' + escapeRe(q) + '(?=$|[^a-z0-9_])').exec(text);
    return m ? m.index + m[1].length : i;
  }

  function match(n, ql) {
    return !ql || find(lower(n.t), ql) >= 0 || n.tags.some(function (t) { return lower(t).indexOf(ql) >= 0; }) || find(lower(n.text), ql) >= 0;
  }

  // the notes that match, title matches first, each of the two groups in the map's order
  function search(notes, q) {
    var ql = lower(String(q).trim());
    var title = [], other = [];
    notes.forEach(function (n) {
      if (!match(n, ql)) return;
      (find(lower(n.t), ql) >= 0 ? title : other).push(n);
    });
    var all = title.concat(other);
    return { list: all.slice(0, MAX), total: all.length, titleCount: title.length };
  }

  // the sentence around the first match in the note's text: whole if short, else the clause the match sits
  // in; a note that matches only by title or tag shows its first sentence. Returns HTML with the match in <b>
  function snippet(text, q) {
    var hit = q, i = find(lower(text), lower(q));
    if (i < 0) { i = 0; hit = ''; }
    var END = '。！？；\n', CLAUSE = '，、：';
    var s = i, e = i + hit.length;
    while (s > 0 && END.indexOf(text[s - 1]) < 0) s--;
    while (e < text.length && END.indexOf(text[e]) < 0) e++;
    var cs = i, ce = e;
    if (e - s > 72) {
      cs = i; ce = i + hit.length;
      while (cs > s && CLAUSE.indexOf(text[cs - 1]) < 0) cs--;
      while (ce < e && CLAUSE.indexOf(text[ce]) < 0) ce++;
      if (ce - cs > 72 || ce - cs < 12) { cs = Math.max(s, i - 22); ce = Math.min(e, i + hit.length + 32); }
    }
    var before = text.slice(cs, i).replace(/^\s+/, ''), after = text.slice(i + hit.length, ce).replace(/\s+$/, '');
    return (cs > s ? '…' : '') + esc(before) + (hit ? '<b>' + esc(text.slice(i, i + hit.length)) + '</b>' : '') + esc(after) + (ce < e ? '…' : '');
  }

  // one result of the hero's window: the title, the sentence around the match, the topic
  function rowHtml(n, q) {
    var t = n.t, ql = lower(q), i = find(lower(t), ql);
    var title = i < 0 ? esc(t) : esc(t.slice(0, i)) + '<b>' + esc(t.slice(i, i + ql.length)) + '</b>' + esc(t.slice(i + ql.length));
    return '<a class="kb-row" tabindex="-1" href="' + esc(n.href) + '"><span class="kb-row__t">' + title + '</span>' +
      '<span class="kb-row__s">' + snippet(n.text, q) + '</span><span class="kb-row__m">' + esc(n.topic) + '</span></a>';
  }

  function windowHtml(notes, q) {
    var r = search(notes, q);
    var rows = r.list.map(function (n) { return '<li>' + rowHtml(n, q) + '</li>'; }).join('');
    if (!rows) rows = '<li class="kb-window__empty">' + esc(NO_MATCH) + '</li>';
    return { q: q, count: countWindow(r.total), html: rows };
  }
  function countWindow(total) { return total ? total + ' 篇笔记匹配' : '没有笔记匹配'; }
  function countList(total, q, all) {
    if (!q) return all + ' 篇笔记';
    return total ? total + ' 篇笔记匹配「' + q + '」' : '没有笔记匹配「' + q + '」';
  }

  // ---------------------------------------------------------------- the pages
  function wire() {
    var notes = (window.NOTES_DATA && window.NOTES_DATA.notes) || [];
    if (!notes.length) return;
    var win = document.querySelector('[data-notes-window]');
    if (win) wireWindow(win, notes);
    var list = document.querySelector('[data-notes-filter]');
    if (list) wireList(list, notes);
  }

  function wireWindow(win, notes) {
    var input = document.querySelector('[data-notes-search] input[name="q"]');
    var qEl = win.querySelector('[data-search-q]'), list = win.querySelector('[data-search-list]'), count = win.querySelector('[data-search-count]');
    var go = document.getElementById('hero-go');
    if (!input || !qEl || !list || !count) return;
    function show() {
      var typed = input.value.trim();
      var out = windowHtml(notes, typed || DEFAULT_QUERY);
      qEl.textContent = out.q;
      list.innerHTML = out.html;
      count.textContent = out.count;
      if (go) go.href = typed ? LIST + '?q=' + encodeURIComponent(typed) : LIST;
    }
    input.addEventListener('input', show);
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      window.location.href = go ? go.href : LIST;
    });
  }

  function wireList(root, notes) {
    var input = root.querySelector('input[name="q"]');
    var rows = Array.prototype.slice.call(document.querySelectorAll('.note[data-id]'));
    var groups = Array.prototype.slice.call(document.querySelectorAll('.note-group'));
    var count = root.querySelector('[data-filter-count]'), empty = root.querySelector('[data-filter-empty]');
    if (!input || !rows.length || !count) return;
    var byId = {};
    notes.forEach(function (n) { byId[n.id] = n; });
    var params = new URLSearchParams(window.location.search);
    var tag = params.get('tag'), q = params.get('q');
    input.value = tag || q || '';
    function filter() {
      var typed = input.value.trim(), ql = lower(typed), shown = 0;
      var byTag = tag && typed === tag;   // the field still holds the tag from the address bar
      rows.forEach(function (li) {
        var n = byId[li.getAttribute('data-id')], on = !n;
        if (n && byTag) on = (li.getAttribute('data-tags') || '').split('|').indexOf(ql) >= 0;
        else if (n) on = match(n, ql);
        li.hidden = !on;
        if (on) shown++;
      });
      groups.forEach(function (g) { g.hidden = !g.querySelector('.note:not([hidden])'); });
      count.textContent = byTag ? shown + ' 篇笔记带标签「' + tag + '」' : countList(shown, typed, rows.length);
      if (empty) empty.hidden = shown > 0;
    }
    input.addEventListener('input', function () { tag = null; filter(); });
    filter();
  }

  return { DEFAULT_QUERY: DEFAULT_QUERY, MAX: MAX, NO_MATCH: NO_MATCH, LIST: LIST, find: find, match: match, search: search, snippet: snippet, rowHtml: rowHtml, windowHtml: windowHtml, wire: wire };
});
