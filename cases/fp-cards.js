// Marks on Flagged: one card per mark = its name and how a reader recomputes it, with the number of Flagged entries that carry it and the case pages that do.
// Reads data/fingerprints.json (cards) and data/labels.json (marks of each entry), both written by Experiment/core_code/fingerprints/render_site.py.
// <div data-fp-cards data-base="../"></div>: data-base is the path from this page to the site root.
(function () {
  var host = document.querySelector('[data-fp-cards]');
  if (!host) return;
  var base = host.getAttribute('data-base') || '../';
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var add = function (p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; };
  var get = function (u, fb) { return fetch(base + u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function (e) { if (fb) return fb; throw e; }); };
  function card(i, n) {
    var a = el('article', 'fpcard'); a.id = 'fp-' + i.slug;
    add(a, el('h3', null, i.name), el('p', 'fpre', i.recheck.replace('{loc}', 'the place the entry names')));
    var c = el('p', 'fpcount');
    if (n) { var l = el('a', null, n + (n === 1 ? ' Flagged entry carries this mark' : ' Flagged entries carry this mark')); l.href = '?mark=' + encodeURIComponent(i.name); c.appendChild(l); }
    else c.textContent = 'No Flagged entry carries this mark yet.';
    a.appendChild(c);
    if (i.cases.length) {
      var ul = el('ul', 'fpcases');
      i.cases.forEach(function (k) { var l2 = el('a'); l2.href = base + 'cases/' + k.slug + '/'; add(l2, el('span', 'caseno', k.no), document.createTextNode(' ' + k.title)); ul.appendChild(add(el('li'), l2)); });
      a.appendChild(ul);
    }
    return a;
  }
  function open() {
    var t = location.hash && document.getElementById(location.hash.slice(1));
    if (t && t.classList.contains('fpcard')) t.scrollIntoView();
  }
  Promise.all([get('data/fingerprints.json'), get('data/labels.json', {})]).then(function (r) {
    var n = {}; Object.keys(r[1]).forEach(function (k) { r[1][k].forEach(function (l) { n[l.name] = (n[l.name] || 0) + 1; }); });
    var fams = [];
    r[0].items.forEach(function (i) { var g = fams.filter(function (f) { return f.k === i.familyKey; })[0]; if (!g) fams.push(g = { k: i.familyKey, name: i.family, items: [] }); g.items.push(i); });
    fams.forEach(function (g) {
      var s = el('section', 'fpgroup'), c = el('div', 'fpcards');
      g.items.forEach(function (i) { c.appendChild(card(i, n[i.name] || 0)); });
      host.appendChild(add(s, el('h3', 'fpgh', g.name), c));
    });
    open();
  }).catch(function () { host.appendChild(el('p', 'fpnote', 'The marks could not be loaded.')); });
  window.addEventListener('hashchange', open);
})();
