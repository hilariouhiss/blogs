/* zh-labels.js: every word of interface text on these pages is Chinese. The kit's own scripts write two
   button names in English when they create their pause buttons (the marquee row's moment and the diagram):
   their files are not edited, so the names are translated here as soon as the kit writes them. */
(function () {
  'use strict';
  var WORDS = {
    'Pause': '暂停滚动', 'Play': '继续滚动',
    'Pause animation': '暂停动画', 'Play animation': '继续动画'
  };
  function translate(el) {
    if (!el || !el.getAttribute) return;
    ['aria-label', 'title'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v != null && WORDS[v]) el.setAttribute(attr, WORDS[v]);
    });
  }
  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    translate(node);
    if (node.querySelectorAll) node.querySelectorAll('.loop-pause, [aria-label], [title]').forEach(translate);
  }
  function start() {
    scan(document.body);
    if (!window.MutationObserver) return;
    new MutationObserver(function (changes) {
      changes.forEach(function (c) {
        if (c.type === 'attributes') translate(c.target);
        else c.addedNodes.forEach(scan);
      });
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label', 'title'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
