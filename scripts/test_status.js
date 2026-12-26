// node scripts/test_status.js : the status label of a pair on the list and the pair pages (concerns/concerns.js) and on the case pages (cases/cases.js).
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
globalThis.fetch = async (u) => { const f = path.join(root, 'concerns', u); if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => ({}) }; return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; };
const RF = new Function(read('concerns/concerns.js') + '; return RF;')();
const label = (discussion, hasCase) => RF.STATUS[RF.statusKey(discussion, hasCase)].label;

(async () => {
  // The five steps; the furthest one wins.
  assert.equal(label('', false), 'Open');
  assert.equal(label('', true), 'Reviewed');
  // a pair row with reviewed: true (a person read it, e.g. the authors of the earlier paper wrote back) is Reviewed without a case page
  assert.equal(RF.statusOf({ discussion: '', casePage: '', reviewed: true }), 'reviewed');
  assert.equal(RF.statusOf({ discussion: '', casePage: '', reviewed: false }), 'flagged');
  // a pair row with checked: true (an AI model checked its one listed point against both PDFs) is Checked by program, and its note is kept
  assert.equal(RF.statusOf(RF.fromPair({ pairId: 'X--1', submission: 'X', title: 't', source: 's', sourceArxiv: '1', checked: true, note: 'n' })), 'checked');
  assert.equal(RF.fromPair({ pairId: 'X--1', submission: 'X', title: 't', source: 's', sourceArxiv: '1', checked: true, note: 'n' }).note, 'n');
  assert.equal(RF.statusOf(RF.fromPair({ pairId: 'X--1', submission: 'X', title: 't', source: 's', sourceArxiv: '1' })), 'flagged');
  assert.equal(RF.statusOf({ discussion: 'open', casePage: '', checked: true }), 'discussion');
  assert.ok(RF.STATUS.checked.pair.includes('both PDFs'));
  // a pair case page with checked: true (data/concerns.json) is Checked by program, not Reviewed
  assert.equal(RF.statusOf({ discussion: '', casePage: 'cases/x/', checked: true }), 'checked');
  assert.equal(RF.statusOf({ discussion: 'open', casePage: '', reviewed: true }), 'discussion');
  assert.equal(RF.statusOf({ discussion: 'resolved', casePage: '', reviewed: true }), 'resolved');
  assert.equal(label('open', false), 'In discussion');
  assert.equal(label('open', true), 'In discussion');
  assert.equal(label('corrected', true), 'Closed · Corrected');
  assert.equal(label('resolved', false), 'Closed · Resolved');
  assert.equal(RF.STATUS.flagged.text, 'Found by our program. No person has read it yet.');
  assert.equal(RF.STATUS.reviewed.text, 'A person has read both papers.');
  for (const k of Object.keys(RF.STATUS)) assert.ok(!/\bOpen\b/.test(RF.STATUS[k].label + RF.STATUS[k].text), k);

  // The line under the title of a pair page says nobody has read it only while the pair is Flagged.
  const NOREAD = 'No person has read it.';
  assert.ok(RF.pairHint({ discussion: '', casePage: '' }).endsWith(NOREAD));
  for (const r of [{ discussion: '', casePage: 'cases/x/' }, { discussion: '', casePage: '', reviewed: true }, { discussion: 'open', casePage: '' }, { discussion: 'resolved', casePage: '' }]) assert.ok(!RF.pairHint(r).includes('No person'), JSON.stringify(r));
  assert.ok(RF.pairHint({ discussion: '', reviewed: true }).startsWith('Pair page, made by program from the screening'));

  // Groups of the passages on a pair a person has read: Text, Tables, Figures, Ideas.
  const sec = (a, b) => ({ submission: { section: a, quote: '' }, source: { section: b, quote: '' } });
  assert.equal(RF.groupOf({ kind: 'identical text', ...sec('5.1 DATASETS', 'Introduction') }), 'text');
  assert.equal(RF.groupOf({ kind: 'setup', ...sec('3.2 OVERALL RESULTS', 'Method') }), 'text');
  assert.equal(RF.groupOf({ kind: 'same specific approach', ...sec('4 METHODS', 'Introduction') }), 'idea');
  assert.equal(RF.groupOf({ kind: 'table or figure', ...sec('Table 3: Efficiency comparison', 'Table 4: Analysis') }), 'table');
  assert.equal(RF.groupOf({ kind: 'setup', ...sec('Table 8: Simulation settings', 'C.2. MuJoCo') }), 'table');
  assert.equal(RF.groupOf({ kind: 'same specific approach', ...sec('Figure 1: a steep head', 'Figure 2') }), 'figure');
  assert.equal(RF.groupOf({ kind: 'table or figure', submission: { section: 'E.3.1', quote: 'reaches a Recall@5 of 77.67' }, source: {} }), 'table');
  assert.equal(RF.groupOf({ kind: 'table or figure', submission: { section: 'E.3.1', quote: 'the gap is dominated by the high-entropy contribution.' }, source: {} }), 'figure');
  assert.equal(RF.groupOf({ kind: 'identical text', group: 'figure', ...sec('', '') }), 'figure');   // the data can say it
  assert.equal(RF.groupOf({ kind: 'identical text', group: 'nonsense', ...sec('', '') }), 'text');

  // The page map: pages from the crops (else the quoted page), counts from head.pages ({submission, source}), the highest page seen when a count is missing, lines spread over a shared bar.
  const pp = (id, s, e) => ({ id, kind: 'identical text', submission: { page: s, quote: '' }, source: { page: e, quote: '' } });
  let pm = RF.pageMap([pp('p1', 2, 3), pp('p2', 2, 5), pp('p3', 9, 1)], { submission: 12, source: 6 });
  assert.deepEqual([pm.ns, pm.ne, pm.known.s, pm.known.e, pm.lines.length], [12, 6, true, true, 3]);
  assert.deepEqual([...pm.hit.s].sort((a, b) => a - b), [2, 9]); assert.deepEqual([...pm.hit.e].sort((a, b) => a - b), [1, 3, 5]);
  assert.equal(pm.first.s.get(2), 'p1'); assert.equal(pm.first.e.get(5), 'p2');
  assert.ok(Math.abs(pm.step - 1000 / 12) < 1e-9);                      // one scale for both papers: the longer one fills the width
  assert.ok(pm.lines[0].xs > pm.step && pm.lines[0].xs < pm.step + pm.w && pm.lines[1].xs > pm.lines[0].xs);   // two lines on page 2 sit apart inside its bar
  pm = RF.pageMap([pp('p1', 2, 3)], { submission: 1, source: 2 });       // a count below the highest page seen is not believed: nothing drawn out of bounds
  assert.deepEqual([pm.ns, pm.ne, pm.known.s, pm.known.e], [2, 3, false, false]);
  assert.ok(pm.lines.every((l) => l.xs <= 1000 && l.xe <= 1000));
  pm = RF.pageMap([{ id: 'p1', kind: 'identical text', img: { s: [{ pg: 4 }], e: [{ pg: 31 }] }, submission: { page: 5 }, source: { page: 39 } }], { submission: 47, source: 37 });
  assert.deepEqual([pm.ne, pm.known.e, pm.known.s, pm.lines[0].e], [39, false, true, 31]);   // quoted page 39 > 37 pages: "at least 39", the line stays on its crop page
  pm = RF.pageMap([pp('p1', 2, 3)], { submission: 8, source: null });    // a null count (PDF not counted): the highest page seen stands in
  assert.deepEqual([pm.ns, pm.ne, pm.known.s, pm.known.e], [8, 3, true, false]);
  const crop = { s: [{ pg: 4 }, { pg: 5 }], e: [{ pg: 7 }] };
  pm = RF.pageMap([{ id: 'p1', kind: 'identical text', img: crop, submission: { page: 1 }, source: { page: 1 } }], null);
  assert.deepEqual([pm.lines[0].s, pm.lines[0].e, [...pm.hit.s].join()], [4, 7, '4,5']);   // the page of the crop wins over the quoted page
  assert.equal(RF.pageMap([{ id: 'p1', submission: { page: 3 }, source: {} }], {}), null);   // no page on one side: no drawing
  assert.equal(RF.pageMap([], {}), null);

  // Signature of a statement: names on either side are shown; without names the side's label.
  assert.equal(RF.signer({ side: 'submission', names: 'A. Author, B. Author' }, { who: 'Submission authors' }), 'A. Author, B. Author');
  assert.equal(RF.signer({ side: 'source', names: 'C. Placeholder' }, { who: 'Authors of the earlier paper' }), 'C. Placeholder');
  assert.equal(RF.signer({ side: 'submission' }, { who: 'Submission authors' }), 'Submission authors');
  assert.equal(RF.signer({ side: 'source', names: '  ' }, { who: 'Authors of the earlier paper' }), 'Authors of the earlier paper');

  // Kinds under Reviewed: copied | approach; only on a Reviewed pair, never on others, and an unknown value is none.
  assert.equal(RF.KINDS.copied.label, 'Identical content');
  assert.equal(RF.KINDS.copied.text, 'Both papers contain the same text, tables, numbers or figures.');
  assert.equal(RF.KINDS.approach.label, 'Same approach');
  assert.equal(RF.KINDS.approach.text, 'Both papers use the same specific approach.');
  assert.equal(RF.kindOf({ discussion: '', casePage: 'cases/x/', reviewedKind: 'copied' }), 'copied');
  assert.equal(RF.kindOf({ discussion: '', casePage: '', reviewed: true, reviewedKind: 'approach' }), 'approach');
  assert.equal(RF.kindOf({ discussion: '', casePage: '', reviewedKind: 'copied' }), '');           // Flagged: no kind
  assert.equal(RF.kindOf({ discussion: 'open', casePage: 'cases/x/', reviewedKind: 'copied' }), ''); // In discussion: no kind
  assert.equal(RF.kindOf({ discussion: '', casePage: 'cases/x/', reviewedKind: 'other' }), '');
  assert.equal(RF.kindOf({ discussion: '', casePage: 'cases/x/' }), '');

  // The data: Reviewed comes from the case pages only, for the pair the case page is about.
  const D = await RF.load();
  const rows = [...D.pairs, ...D.cases.filter((c) => !c.matched)], n = {};
  rows.forEach((r) => { const k = RF.statusOf(r); n[k] = (n[k] || 0) + 1; });
  D.pairs.forEach((r) => { if (r.casePage) assert.ok(D.cases.some((c) => c.matched && c.subId === r.subId && c.srcArxiv === r.srcArxiv), r.id + ': a case page row for this very pair'); });
  D.cases.filter((c) => c.casePage && !c.single).forEach((c) => assert.ok([c.checked ? 'checked' : 'reviewed', 'discussion', 'corrected', 'resolved', 'closed'].includes(RF.statusOf(c)), c.id + ': a case page is at least Reviewed (Checked by program when its row says checked: true)'));
  // A one-paper case page is Checked by program (no record that a person read it), Closed once the authors explained.
  D.cases.filter((c) => c.casePage && c.single).forEach((c) => assert.ok(['checked', 'closed'].includes(RF.statusOf(c)), c.id + ': a one-paper case page is Checked by program or Closed'));
  assert.equal(RF.statusOf({ single: true, discussion: '', casePage: 'cases/x/' }), 'checked');
  assert.equal(RF.statusOf({ single: true, discussion: 'closed', casePage: 'cases/x/' }), 'closed');
  assert.equal(RF.STATUS.checked.text, 'Found by our program and checked against the PDF by an AI model. No person has read the full paper yet.');
  rows.forEach((r) => { const k = RF.statusOf(r); if (k === 'reviewed') assert.ok((r.casePage || r.reviewed) && !r.discussion, r.id); if (k === 'flagged') assert.ok(!r.casePage && !r.reviewed && !r.discussion, r.id); assert.equal(!!r.closed, k === 'corrected' || k === 'resolved' || k === 'closed', r.id); });
  D.cases.filter((c) => !c.single).forEach((c) => assert.ok(RF.KINDS[c.reviewedKind], c.id + ': every case page row has reviewedKind copied or approach'));
  D.pairs.filter((r) => r.casePage && !r.checked).forEach((r) => assert.equal(RF.kindOf(r), D.cases.find((c) => c.casePage === r.casePage).reviewedKind, r.id + ': a pair takes the kind of its case page'));
  const kinds = {}; rows.forEach((r) => { const k = RF.kindOf(r); if (k) kinds[k] = (kinds[k] || 0) + 1; });
  console.log('rows per status:', JSON.stringify(n), 'kinds:', JSON.stringify(kinds), 'case pages:', D.cases.length, 'of them without a row of their own pair:', D.cases.filter((c) => !c.matched).length);

  // Every passage of every reviewed pair falls in one of the four groups.
  let np = 0;
  for (const r of D.pairs.filter((x) => x.reviewed === true || x.casePage)) {
    const f = r.detail && path.join(root, 'data', r.detail); if (!f || !fs.existsSync(f)) continue;
    const e = (JSON.parse(fs.readFileSync(f, 'utf8')).pairs || []).find((x) => x.pairId === r.id);
    (e && e.passages || []).forEach((p) => { assert.ok(['text', 'table', 'figure', 'idea'].includes(RF.groupOf(p)), r.id + ' ' + p.id); np++; });
  }
  console.log('passages grouped:', np);

  // The page counts of head.pages: whole numbers; every drawn pair has a map; a count below a page seen is never believed.
  let nmap = 0, nhave = 0, nlow = 0;
  for (const r of D.pairs) {
    if (r.pages) for (const [side, n] of Object.entries(r.pages)) assert.ok(['submission', 'source'].includes(side) && (n === null || (Number.isInteger(n) && n > 0)), r.id);
    const f = r.detail && path.join(root, 'data', r.detail); if (!f || !fs.existsSync(f)) continue;
    const e = (JSON.parse(fs.readFileSync(f, 'utf8')).pairs || []).find((x) => x.pairId === r.id), m = e && RF.pageMap(e.passages, r.pages);
    if (m) { nmap++; if (m.known.s && m.known.e) nhave++; if (r.pages && ((r.pages.submission && !m.known.s) || (r.pages.source && !m.known.e))) nlow++; assert.ok(m.lines.every((l) => l.xs <= 1000 && l.xe <= 1000), r.id + ': inside the drawing'); }
  }
  console.log('pairs with a page map:', nmap, 'with both page counts:', nhave, 'with a count lower than a page seen (shown as at least):', nlow);

  // Case pages: cases.js shows the block data/concerns.json names, Reviewed when it names none.
  const code = read('cases/cases.js'), cs = JSON.parse(read('data/concerns.json'));
  for (const [given, want] of [[undefined, 'reviewed'], ['open', 'discussion'], ['corrected', 'corrected'], ['resolved', 'resolved']]) {
    const blocks = ['flagged', 'reviewed', 'discussion', 'corrected', 'resolved'].map((s) => ({ dataset: { s }, hidden: s !== 'reviewed' }));
    const stat = { dataset: { slug: 'x' }, querySelectorAll: () => blocks };
    const data = { concerns: [{ slug: 'x', discussion: given }] };
    const ctx = { document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => stat, getElementById: () => null }, location: { hash: '' }, addEventListener() {}, decodeURIComponent, fetch: async () => ({ ok: true, json: async () => data }) };
    vm.runInNewContext(code, ctx);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(blocks.filter((b) => !b.hidden).map((b) => b.dataset.s), [want], String(given));
  }
  for (const k of Object.keys(RF.KINDS)) assert.ok(code.includes(RF.KINDS[k].label) && code.includes(RF.KINDS[k].text), 'cases.js says the same as concerns.js for ' + k);
  assert.ok(cs.concerns.length > 0);

  // A takedown removes its files: every data/pairs/<submission>.json is a submission on data/board-index.json and every data/pairimg/<pairId> is a pair on it, so a removed pair is not readable by its address.
  const live = JSON.parse(read('data/board-index.json')).pairs, liveSub = new Set(live.map((p) => p.submission)), livePair = new Set(live.map((p) => p.pairId));
  const strayPairs = fs.readdirSync(path.join(root, 'data/pairs')).filter((f) => !liveSub.has(f.replace(/\.json$/, '')));
  const strayImgs = fs.readdirSync(path.join(root, 'data/pairimg')).filter((d) => !livePair.has(d));
  assert.deepEqual(strayPairs, [], 'data/pairs files of submissions that are not on the list');
  assert.deepEqual(strayImgs, [], 'data/pairimg folders of pairs that are not on the list');
  console.log('ok');
})().catch((e) => { console.error(e); process.exit(1); });
