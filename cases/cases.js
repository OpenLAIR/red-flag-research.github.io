// Pointing at a match in the list or the drawing lights up the same match in both.
for (const type of ['pointerover', 'focusin']) document.addEventListener(type, e => {
  const id = e.target.closest?.('[data-e]')?.dataset.e;
  for (const el of document.querySelectorAll('[data-e]')) el.classList.toggle('on', el.dataset.e === id);
});

// A link to a smaller overlap opens the closed section it sits in (by hash, and by click, which also works when the hash is already there).
const reveal = id => {
  let el = null;
  try { el = document.getElementById(decodeURIComponent(id)); } catch (e) {}
  const box = el && el.closest('details:not([open])');
  if (box) { box.open = true; el.scrollIntoView(); }
};
addEventListener('hashchange', () => reveal(location.hash.slice(1)));
document.addEventListener('click', e => {
  const href = e.target.closest?.('a[href^="#"]')?.getAttribute('href');
  if (href && href.length > 1) reveal(href.slice(1));
});
reveal(location.hash.slice(1));

// "Scroll sideways for more" only where a table is wider than its card (a closed section has no width yet: check again when it opens).
const fits = () => document.querySelectorAll('.scroll').forEach(el =>
  el.classList.toggle('fits', el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1));
addEventListener('resize', fits);
document.addEventListener('toggle', fits, true);
fits();

// Status of the pair: a case page is Reviewed; data/concerns.json can say further (row "discussion": open | corrected | resolved).
const stat = document.querySelector('.pstat[data-slug]');
if (stat) fetch('../../data/concerns.json').then(r => (r.ok ? r.json() : null)).then(d => {
  const row = d && d.concerns.find(c => c.slug === stat.dataset.slug);
  const k = { open: 'discussion', corrected: 'corrected', resolved: 'resolved' }[row && row.discussion] || 'reviewed';
  stat.querySelectorAll('[data-s]').forEach(e => { e.hidden = e.dataset.s !== k; });
  // Under Reviewed, the kind (data/concerns.json row "reviewedKind"); same words as concerns/concerns.js.
  const kd = { copied: ['Identical content', 'Both papers contain the same text, tables, numbers or figures.'], approach: ['Same approach', 'Both papers use the same specific approach.'] }[row && row.reviewedKind];
  const pk = stat.querySelector('.pkind');
  if (kd && pk && k === 'reviewed') { pk.textContent = ''; pk.append(Object.assign(document.createElement('b'), { textContent: kd[0] }), ' ' + kd[1]); pk.hidden = false; }
}).catch(() => {});
