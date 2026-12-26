// Shared by the Flagged list and the pair page. Loads data/concerns.json (case pages) and the pairs file, makes both the same shape and searches them.
const RF = (() => {
  const PAIRS_URL = '../data/board-index.json';
  const orUrl = (id) => 'https://openreview.net/forum?id=' + encodeURIComponent(id);
  const arxivUrl = (id) => 'https://arxiv.org/abs/' + id;
  const strip = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const norm = (s) => strip(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const arxivId = (u) => { const m = String(u || '').match(/arxiv\.org\/(?:abs|pdf)\/([^?#\s]+?)(?:v\d+)?(?:\.pdf)?(?:[?#]|$)/i); return m ? m[1] : ''; };
  async function get(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json(); }

  // One row shape for both lists.
  function fromCase(c) {
    return { id: c.slug, kind: 'case', subId: c.submission, subNumber: null, title: c.title, subAuthors: [], srcTitle: c.source, srcUrl: c.sourceUrl, srcArxiv: arxivId(c.sourceUrl), srcAuthors: [], stats: [{ label: c.overlaps === 1 ? 'overlap' : 'overlaps', value: c.overlaps }], casePage: c.href, note: c.summary, checked: c.checked === true, discussion: c.discussion || '', reviewedKind: c.reviewedKind || '', closed: c.discussion === 'corrected' || c.discussion === 'resolved', n: { words: 0, longest: 0, runs: 0, ideas: 0 } };
  }
  // A single-paper case page (data/singles.json): a problem in one paper's own figures or data, no earlier paper.
  function fromPaper(c) {
    return { id: c.slug, kind: 'case', single: true, subId: c.submission, subNumber: null, title: c.title, subAuthors: [], srcTitle: '', srcUrl: '', srcArxiv: '', srcAuthors: [], stats: [{ label: c.points === 1 ? 'point' : 'points', value: c.points }], casePage: c.href || '', note: c.summary, closedNote: c.closedNote || '', discussion: c.closedNote ? 'closed' : '', reviewedKind: '', closed: !!c.closedNote, n: { words: 0, longest: 0, runs: 0, ideas: 0, points: c.points } };
  }
  // Row of the pairs file (board-index.json): flat fields, one row per pair.
  // discussion ('open' = in progress | 'corrected' | 'resolved') is set on the row when the pair has a Discussion. A corrected or resolved pair is closed (closed: true): the list shows it under Closed and out of the All total, and its row stays here so the pair page opens.
  function fromPair(p) {
    const stats = [['longestRunWords', 'words in the longest identical run'], ['identicalWords', 'identical words in all'], ['matchingPassages', 'identical runs of 12 or more words'], ['ideaPoints', 'places with the same specific approach'], ['packEntries', 'places in the list of what corresponds']].filter(([k]) => p[k]).map(([k, label]) => ({ label, value: p[k] }));
    return { id: p.pairId, kind: 'pair', subId: p.submission || '', subNumber: p.number ?? null, title: p.title, subAuthors: p.submissionAuthors || p.authors || [], status: p.status || '', srcTitle: p.source, srcUrl: p.sourceUrl || (p.sourceArxiv ? arxivUrl(p.sourceArxiv) : ''), srcArxiv: p.sourceArxiv || arxivId(p.sourceUrl), srcAuthors: p.sourceAuthors || [], srcFirstPublic: p.sourceFirstPublic || '', srcVersion: p.sourceVersion || '', cites: p.cites || '', reported: p.reported === true, reviewed: p.reviewed === true, pages: p.pages || null, reviewedKind: p.reviewedKind || '', discussion: p.discussion || '', closed: p.discussion === 'corrected' || p.discussion === 'resolved', stats, n: { words: p.identicalWords || 0, longest: p.longestRunWords || 0, runs: p.matchingPassages || 0, ideas: p.ideaPoints || 0, pack: p.packEntries || 0 }, detail: p.detail || '', casePage: '', note: p.note || '', checked: p.checked === true };
  }
  function index(r) {
    const parts = [r.id, r.subId, r.subId && orUrl(r.subId), r.subNumber, r.title, ...r.subAuthors, r.srcTitle, r.srcArxiv, r.srcArxiv && arxivUrl(r.srcArxiv), r.srcUrl, ...r.srcAuthors].filter((x) => x != null && x !== '');
    r.fields = parts.map((x) => ' ' + norm(x) + ' ');
    r.names = [...r.subAuthors, ...r.srcAuthors].map((x) => ' ' + norm(x) + ' ');
    r.hay = r.fields.join('');
    return r;
  }
  async function load() {
    const [cs, site, vs, lab, sg] = await Promise.all([get('../data/concerns.json'), get('../data/site.json'), get('../data/venues.json').catch(() => ({})), get('../data/labels.json').catch(() => ({})), get('../data/singles.json').catch(() => ({ papers: [] }))]);
    // The pairs list is published only when site.json says so ("pairsPublic": true); until then its file is not even fetched.
    const pairsPublic = site.pairsPublic === true;
    const ps = pairsPublic ? await get(PAIRS_URL) : { pairs: [], sample: false };
    const cases = [...cs.concerns.map(fromCase), ...sg.papers.map(fromPaper)].map(index), pairs = ps.pairs.map(fromPair);
    // Where the earlier paper was formally published (data/venues.json, by arXiv id). No entry means preprint. Workshop papers count as published.
    [...cases, ...pairs].forEach((r) => { r.venue = vs[r.srcArxiv] || null; r.pub = !!r.venue; });
    // The marks of each entry (data/labels.json, key = pair id, or submission id for a single-paper case): the name of a kind of finding and how to recompute it.
    [...cases, ...pairs].forEach((r) => { r.labels = lab[r.id] || lab[r.subId + '--' + r.srcArxiv] || lab[r.subId] || []; });
    // A pair that is also a case page gets its link, and the case row takes the fields only the pairs file has (earlier-paper authors, dates, status).
    pairs.forEach((r) => { const c = cases.find((x) => x.subId && x.subId === r.subId && x.srcArxiv && x.srcArxiv === r.srcArxiv); if (c) { c.matched = true; r.casePage = c.casePage; r.checked = r.checked || c.checked; r.reviewedKind = r.reviewedKind || c.reviewedKind; c.reviewedKind = c.reviewedKind || r.reviewedKind; r.discussion = r.discussion || c.discussion; c.discussion = c.discussion || r.discussion; r.closed = c.closed = r.discussion === 'corrected' || r.discussion === 'resolved'; if (!c.srcAuthors.length) c.srcAuthors = r.srcAuthors; c.srcFirstPublic = r.srcFirstPublic; c.status = r.status; c.cites = r.cites; c.subAuthors = c.subAuthors.length ? c.subAuthors : r.subAuthors; c.subNumber = r.subNumber; index(c); } index(r); });
    return { cases, pairs, pairsPublic, sample: ps.sample ? ps.note : '', email: site.contactEmail };
  }
  // Links, "arXiv:", "#" and version suffixes are reduced to the id. A query with nothing searchable in it (no a-z or digit) matches no row.
  function terms(q) {
    q = String(q || '').replace(/https?:\/\/openreview\.net\/[^\s]*?[?&]id=([A-Za-z0-9_-]+)[^\s]*/gi, '$1').replace(/https?:\/\/(?:www\.)?arxiv\.org\/[^\s]+/gi, (u) => arxivId(u) || u).replace(/\barxiv:\s*/gi, '').replace(/\b(\d{4}\.\d{4,5})v\d+\b/gi, '$1').replace(/\bsubmission\s+#?(?=\d)/gi, '');
    const w = norm(q).split(' ').filter(Boolean); return w.length || !q.trim() ? w : [q];
  }
  // The first of these that finds anything: a full author name; word starts within one field (one title, one name, one id); word starts anywhere in the row; any part of a word.
  function search(rows, ts) {
    if (!ts.length) return rows;
    const has = (pre, post) => (f) => ts.every((t) => f.includes(pre + t + post)), whole = has(' ', ' '), start = has(' ', ''), part = has('', '');
    for (const ok of [(r) => ts.length > 1 && r.names.some(whole), (r) => r.fields.some(start), (r) => start(r.hay), (r) => part(r.hay)]) { const h = rows.filter(ok); if (h.length) return h; }
    return [];
  }
  // Status of a public pair, one label at a time, the furthest step it has reached:
  // Open (found by our program; the default) < Reviewed (a case page exists for this pair, or the pair row says reviewed: true) < In discussion < Closed (Corrected or Resolved).
  // Reviewed is derived from the case pages (data/concerns.json), never written on a pair; In discussion and Closed come from the pair's discussion
  // state ('open' = in progress, 'corrected', 'resolved'), written on its row in data/board-index.json (case pages: on the data/concerns.json row).
  const STATUS = {
    flagged: { label: 'Open', text: 'Found by our program. No person has read it yet.' },
    reviewed: { label: 'Reviewed', text: 'A person has read both papers.' },
    checked: { label: 'Checked by program', text: 'Found by our program and checked against the PDF by an AI model. No person has read the full paper yet.', pair: 'Found by our program and checked against both PDFs by an AI model. No person has read the papers in full yet.' },   // a one-paper case page (data/singles.json): no record that a person read it
    discussion: { label: 'In discussion', text: 'Both sides agreed to a public discussion. They have not reached a shared view.' },
    corrected: { label: 'Closed · Corrected', text: 'The submission was changed and the authors of the earlier paper accept the change.' },
    resolved: { label: 'Closed · Resolved', text: 'The authors of the earlier paper no longer have a concern.' },
    closed: { label: 'Closed', text: 'The authors have explained the finding. The page and its evidence stay public.' },   // a one-paper entry (data/singles.json closedNote)
  };
  const statusKey = (d, hasCase) => (d === 'open' ? 'discussion' : d === 'corrected' || d === 'resolved' || d === 'closed' ? d : hasCase ? 'reviewed' : 'flagged');
  // Who signs a statement: the names the entry gives (either side), else the side's own label (Submission authors / Authors of the earlier paper).
  const signer = (e, sd) => (typeof e.names === 'string' && e.names.trim() ? e.names.trim() : sd.who);
  // Under Reviewed, two kinds, judged from the evidence on our page (not from any reply): copied = the same text adding up to 100 words or more, or tables or numbers identical cell by cell, or a figure identical pixel by pixel or point by point; approach = the same method. Written on the pair row (reviewedKind) or the data/concerns.json case row.
  const KINDS = {
    copied: { label: 'Identical content', text: 'Both papers contain the same text, tables, numbers or figures.' },
    approach: { label: 'Same approach', text: 'Both papers use the same specific approach.' },
  };
  const statusOf = (r) => (((r.single && r.casePage) || r.checked) && !r.discussion ? 'checked' : statusKey(r.discussion, !!r.casePage || r.reviewed === true));   // checked: a one-paper case page, or a pair row with checked: true (an AI model checked one point of it against both PDFs)
  const S = (d) => '<path d="' + d + '"/>';
  const ICON = {
    flagged: S('M4 14V2.4') + S('M4 3h8.2l-1.7 2.7 1.7 2.7H4'),
    reviewed: S('M1.4 8S3.6 3.8 8 3.8 14.6 8 14.6 8 12.4 12.2 8 12.2 1.4 8 1.4 8z') + '<circle cx="8" cy="8" r="1.9"/>',
    discussion: S('M2.4 3h11.2a.8.8 0 0 1 .8.8v6.4a.8.8 0 0 1-.8.8H8.2L4.8 13.8V11H2.4a.8.8 0 0 1-.8-.8V3.8a.8.8 0 0 1 .8-.8z'),
    corrected: S('M10.9 2.5l2.6 2.6-7.7 7.7-3.4.8.8-3.4z') + S('M9.3 4.1l2.6 2.6'),
    resolved: '<circle cx="8" cy="8" r="6"/>' + S('M5.2 8.2l2 2 3.6-4'),
    closed: '<circle cx="8" cy="8" r="6"/>' + S('M5.2 8.2l2 2 3.6-4'),
    checked: S('M3.8 1.8h5.4l3 3.1v9.3H3.8z') + S('M5.8 9.4l1.6 1.6 3-3.2'),
    doc: S('M3.8 1.8h5.4l3 3.1v9.3H3.8z') + S('M9 1.9v3.2h3.1'),
    paper: S('M2.4 3.3c2-.9 3.8-.8 5.6.5 1.8-1.3 3.6-1.4 5.6-.5v9.2c-2-.9-3.8-.8-5.6.5-1.8-1.3-3.6-1.4-5.6-.5z') + S('M8 3.8v9.2'),
    person: '<circle cx="8" cy="5.4" r="2.5"/>' + S('M3 13.6c.5-2.6 2.4-4 5-4s4.5 1.4 5 4'),
  };
  const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.5'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = ICON[name]; return s; };
  // pill: the large status label (icon, words, solid colour); dot: the same colours as a round icon, for list rows
  const pill = (k) => { const p = document.createElement('span'); p.className = 'stp stp-' + k; p.appendChild(icon(k)); p.appendChild(document.createTextNode(STATUS[k].label)); return p; };
  const dot = (k) => { const p = document.createElement('span'); p.className = 'sti stp-' + k; p.title = STATUS[k].label; p.setAttribute('role', 'img'); p.setAttribute('aria-label', 'Status: ' + STATUS[k].label); p.appendChild(icon(k)); return p; };
  // Titles carry a little LaTeX ($\tau^2$-Bench, SC$^{2}$-WM). No math library: the symbols are mapped to Unicode and ^ / _ become <sup> / <sub>.
  const SYM = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω', Phi: 'Φ', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', ell: 'ℓ', times: '×', neq: '≠', leq: '≤', geq: '≥', infty: '∞', cdot: '·', to: '→', ldots: '…', dots: '…' };
  const mathNodes = (m) => {
    const out = []; let buf = '';
    const flush = () => { if (buf) { out.push(document.createTextNode(buf)); buf = ''; } };
    const arg = (i) => { if (m[i] === '{') { let d = 1, j = i + 1; while (j < m.length && d) { d += m[j] === '{' ? 1 : m[j] === '}' ? -1 : 0; j++; } return [m.slice(i + 1, j - 1), j]; } return [m[i] || '', i + 1]; };
    for (let i = 0; i < m.length;) {
      const c = m[i];
      if (c === '^' || c === '_') { const [a, j] = arg(i + 1); flush(); const s = document.createElement(c === '^' ? 'sup' : 'sub'); mathNodes(a).forEach((n) => s.appendChild(n)); out.push(s); i = j; }
      else if (c === '\\') {
        const w = /^\\([A-Za-z]+)/.exec(m.slice(i)); if (!w) { buf += m[i + 1] || ''; i += 2; continue; }
        i += w[0].length; const name = w[1];
        if (/^(text|mathrm|mathcal|mathbb|mathbf|mathit|operatorname)$/.test(name)) { const [a, j] = arg(i); mathNodes(a).forEach((n) => { flush(); out.push(n); }); i = j; }
        else if (name === 'left' || name === 'right') { /* dropped */ }
        else buf += SYM[name] || '';
      }
      else if (c === '{' || c === '}') i++;
      else { buf += c; i++; }
    }
    flush(); return out;
  };
  // tex(s): a DocumentFragment (text and <sup>/<sub>); plain(s): the same words as one string.
  const tex = (s) => { const f = document.createDocumentFragment(); String(s ?? '').split(/(\$[^$]*\$)/).forEach((part) => { if (part.length > 1 && part[0] === '$' && part.endsWith('$')) mathNodes(part.slice(1, -1)).forEach((n) => f.appendChild(n)); else if (part) f.appendChild(document.createTextNode(part)); }); return f; };
  const plain = (s) => tex(s).textContent;
  // "Published: ICLR 2025", "Accepted: NeurIPS 2026" (proceedings not out yet), "Workshop: CVPRW 2025" or "No published version found".
  const venueLabel = (r) => !r.venue ? 'No published version found' : (r.venue.accepted ? 'Accepted: ' : /^Workshop:/.test(r.venue.venue) ? '' : 'Published: ') + r.venue.venue + (r.venue.year ? ' ' + r.venue.year : '');
  // The line under the title of a pair page; "No person has read it." only while the pair is Flagged.
  const pairHint = (r) => 'Pair page, made by program from the screening: the matching passages of both papers, with page images where the passage could be found in the PDFs.' + (statusOf(r) === 'flagged' ? ' No person has read it.' : '');
  // The group of a passage on a pair a person has read: text | table | figure | idea. p.group when the data says it, else a "Table 3" / "Figure 2" heading of the passage,
  // else its kind (a table-or-figure passage with a number like 77.67 or 12% in it is a table, else a figure).
  const groupOf = (p) => {
    if (['text', 'table', 'figure', 'idea'].includes(p.group)) return p.group;
    const head = [p.submission, p.source].map((x) => (x && x.section) || '');
    if (head.some((t) => /^\s*Table\s*[A-Z]?\d/i.test(t))) return 'table';
    if (head.some((t) => /^\s*(Figure|Fig\.)\s*[A-Z]?\d/i.test(t))) return 'figure';
    if (p.kind === 'same specific approach' || p.kind === 'idea' || p.kind === 'idea point') return 'idea';
    if (p.kind === 'table or figure') return /\d\.\d|%/.test((p.submission || {}).quote || '') ? 'table' : 'figure';
    return 'text';
  };
  // The page map of a pair (the drawing "Where the overlaps are" of the case pages): one bar per page of each paper, the pages with an overlap lit, one line per passage from its page in the
  // submission to its page in the earlier paper. Pages come from the passages (the page of its crop, else its quoted page); the page counts from head.pages ({submission, source}; null for a paper whose PDF we could not count),
  // and where a count is missing, or lower than a page seen (so the bar would run out of the drawing), the highest page seen stands in (known: false). Both papers are drawn at one scale, 1000 wide in all. Returns null when no passage has a page on both sides.
  const pagesOf = (p, k) => {
    const crops = p.img && p.img[k], x = p[k === 's' ? 'submission' : 'source'] || {};
    return (crops && crops.length ? crops.map((c) => c.pg) : x.page != null ? [x.page] : []).filter((n) => Number.isInteger(n) && n > 0);
  };
  const pageMap = (passages, pages) => {
    const counts = { s: pages && pages.submission, e: pages && pages.source };
    const lines = [], hit = { s: new Set(), e: new Set() }, first = { s: new Map(), e: new Map() }, seen = { s: 0, e: 0 };
    (passages || []).forEach((p) => {
      // a quoted page beyond the count also says the count is not the one of the version quoted: the count then only counts as "at least"
      ['s', 'e'].forEach((k) => { const q = (p[k === 's' ? 'submission' : 'source'] || {}).page; if (Number.isInteger(q)) seen[k] = Math.max(seen[k], q); });
      const a = pagesOf(p, 's'), b = pagesOf(p, 'e');
      if (!a.length || !b.length) return;
      lines.push({ id: p.id, s: a[0], e: b[0], group: groupOf(p) });
      [['s', a], ['e', b]].forEach(([k, ps]) => ps.forEach((n) => { hit[k].add(n); seen[k] = Math.max(seen[k], n); if (!first[k].has(n)) first[k].set(n, p.id); }));
    });
    if (!lines.length) return null;
    const ok = (k) => Number.isInteger(counts[k]) && counts[k] >= seen[k];
    const ns = ok('s') ? counts.s : seen.s, ne = ok('e') ? counts.e : seen.e, n = Math.max(ns, ne), step = 1000 / n, w = step * 0.78;
    // lines that share a page are spread over the width of that bar
    ['s', 'e'].forEach((k) => {
      const by = new Map(); lines.forEach((l) => { if (!by.has(l[k])) by.set(l[k], []); by.get(l[k]).push(l); });
      by.forEach((ls, pg) => ls.forEach((l, i) => { l['x' + k] = (pg - 1) * step + w * (i + 1) / (ls.length + 1); }));
    });
    return { ns, ne, step, w, known: { s: ok('s'), e: ok('e') }, hit, first, lines };
  };
  const kindOf = (r) => (statusOf(r) === 'reviewed' && KINDS[r.reviewedKind] ? r.reviewedKind : '');
  return { load, fromPair, STATUS, statusKey, statusOf, signer, pairHint, groupOf, pageMap, KINDS, kindOf, icon, pill, dot, venueLabel, terms, search, orUrl, arxivUrl, tex, plain, get: (u) => get(u) };
})();
