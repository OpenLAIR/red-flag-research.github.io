#!/usr/bin/env python3
"""Builds data/venues.json: arXiv id -> {"venue": name, "year": int or null[, "accepted": true]} for the earlier papers of the Flagged list.

Two sources, the second one wins where it has the paper:
  1. conference proceedings lists (RF-PUBCOUNT-01: DBLP plus conference sites, 21 venues 2020-2026), the "in" rows of status.jsonl.
  2. Semantic Scholar batch result (fields venue, publicationVenue, externalIds), plus an OpenReview title check for papers it files under ICLR.
A paper with no venue, or arXiv / CoRR / a preprint server, is left out: the page shows "No published version found" for any id not in the file.
Workshop papers are written "Workshop: <name>"; the page counts them as published.
A paper whose only ICLR record is an ICLR 2027 submission is left out too.
"accepted": the programme of a conference whose proceedings are not out yet (NeurIPS 2026); the page writes "Accepted: NeurIPS 2026".

Usage: build_venues.py venue2.json openreview-iclr-match.json status-in.jsonl data/board-index.json > data/venues.json
"""
import json, re, sys

SHORT = [  # (pattern on the Semantic Scholar venue string, short name); first match wins
    (r'^International Conference on Learning Representations$|^ICLR', 'ICLR'),
    (r'Neural Information Processing Systems.*Datasets|NeurIPS Datasets', 'NeurIPS Datasets and Benchmarks'),
    (r'^Neural Information Processing Systems$|^NeurIPS$|^Advances in Neural Information', 'NeurIPS'),
    (r'FINDINGS Track \(CVPRF\)|CVPR.*Findings', 'CVPR Findings'),
    (r'^Computer Vision and Pattern Recognition$|Conference on Computer Vision and Pattern Recognition$|^CVPR', 'CVPR'),
    (r'^International Conference on Machine Learning$|^ICML', 'ICML'),
    (r'^Annual Meeting of the Association for Computational Linguistics$|^ACL$', 'ACL'),
    (r'^AAAI Conference on Artificial Intelligence$|^AAAI$', 'AAAI'),
    (r'Conference on Empirical Methods in Natural Language Processing', 'EMNLP'),
    (r'^European Conference on Computer Vision$', 'ECCV'),
    (r'^IEEE International Conference on Computer Vision$|^International Conference on Computer Vision$', 'ICCV'),
    (r'Conference on Language Modeling', 'COLM'),
    (r'^Knowledge Discovery and Data Mining$', 'KDD'),
    (r'^The Web Conference$', 'The Web Conference'),
    (r'^Trans\. Mach\. Learn\. Res\.$|^Transactions on Machine Learning Research$', 'TMLR'),
    (r'^International Joint Conference on Artificial Intelligence$', 'IJCAI'),
    (r'^International Conference on Artificial Intelligence and Statistics$', 'AISTATS'),
    (r'^IEEE Transactions on Pattern Analysis and Machine Intelligence$', 'TPAMI'),
    (r'^International Conference on Medical Image Computing and Computer-Assisted Intervention$', 'MICCAI'),
    (r'^North American Chapter of the Association for Computational Linguistics$|^NAACL', 'NAACL'),
    (r'^Conference of the European Chapter of the Association for Computational Linguistics$', 'EACL'),
    (r'^Adaptive Agents and Multi-Agent Systems$', 'AAMAS'),
    (r'ACM International Conference on Multimedia$|^ACM Multimedia$', 'ACM Multimedia'),
    (r'^IEEE Workshop/Winter Conference on Applications of Computer Vision$', 'WACV'),
    (r'^Journal of machine learning research$', 'JMLR'),
    (r'^International Conference on Principles of Knowledge Representation and Reasoning$', 'KR'),
    (r'^Annual International ACM SIGIR Conference', 'SIGIR'),
    (r'^IJCAI/ECAI$', 'IJCAI-ECAI'),
    (r'^Embedded Systems and Applications$', 'ESA'),  # Semantic Scholar's expansion of the European Symposium on Algorithms (checked on the one paper that has it)
    (r'International Conference on Automated Planning and Scheduling$', 'ICAPS'),
    (r'^Annual Conference Computational Learning Theory$', 'COLT'),
    (r'^Conference on Uncertainty in Artificial Intelligence$', 'UAI'),
    (r'^British Machine Vision Conference$', 'BMVC'),
    (r'^Transactions of the Association for Computational Linguistics$', 'TACL'),
    (r'^European Conference on Artificial Intelligence$', 'ECAI'),
    (r'^IEEE Conference on Decision and Control$', 'CDC'),
    (r'^IEEE International Conference on Multimedia and Expo$', 'ICME'),
    (r'^International Symposium on Information Theory$', 'ISIT'),
    (r'^International Colloquium on Automata, Languages and Programming$', 'ICALP'),
    (r'^International Conference on Computer Aided Verification$', 'CAV'),
    (r'^International Conference on Architectural Support for Programming Languages and Operating Systems$', 'ASPLOS'),
    (r'^International Conference on Human Factors in Computing Systems$', 'CHI'),
    (r'^International Conference on Language Resources and Evaluation$', 'LREC'),
    (r'^ACM-SIAM Symposium on Discrete Algorithms$', 'SODA'),
    (r'^ACM Conference on Economics and Computation$', 'EC'),
    (r'SIGGRAPH Asia|Computer Graphics and Interactive Techniques in Asia', 'SIGGRAPH Asia'),
    (r'^International Conference on Computer Graphics and Interactive Techniques$', 'SIGGRAPH'),
    (r'ACM SIGSAC Conference on Computer and Communications Security$', 'CCS'),
    (r'^Measurement and Modeling of Computer Systems$', 'SIGMETRICS'),
    (r'^Conference on Fairness, Accountability and Transparency$', 'FAccT'),
    (r'^International Conference on Automated Software Engineering$', 'ASE'),
    (r'^IEEE International Joint Conference on Neural Network', 'IJCNN'),
    (r'^International Conference on Neural Information Processing$', 'ICONIP'),
    (r'^International Conference on Parallel Processing$', 'ICPP'),
    (r'^International Symposium on Imprecise Probabilities and Their Applications$', 'ISIPTA'),
    (r'^International Conference on AI in Finance$', 'ICAIF'),
    (r'^USENIX Security Symposium$', 'USENIX Security'),
    (r'^IEEE International Symposium on Robot and Human Interactive Communication$', 'RO-MAN'),
    # journals: Semantic Scholar's spelling and casing replaced by the journal's own name
    (r'^Machine-mediated learning$', 'Machine Learning'),  # the one paper has a Springer Machine Learning DOI (10.1007/s10994-...)
    (r'^Management Sciences$', 'Management Science'),
    (r'^IEEE transactions on circuits and systems for video technology', 'IEEE Transactions on Circuits and Systems for Video Technology'),
    (r'^Mathematical programming$', 'Mathematical Programming'),
    (r'^Statistics and computing$', 'Statistics and Computing'),
    (r'^The VLDB journal$', 'The VLDB Journal'),
    (r'^Journal of The Royal Statistical Society Series B', 'Journal of the Royal Statistical Society Series B: Statistical Methodology'),
    (r'^Proc\. ACM Manag\. Data$', 'Proceedings of the ACM on Management of Data'),
    (r'^PLoS Comput\. Biol\.$', 'PLOS Computational Biology'),
]

PREPRINT = re.compile(r'^(arxiv(\.org)?|corr|biorxiv|medrxiv|ssrn|social science research network|research square|techrxiv|authorea|osf preprints|preprints\.org|openreview)$', re.I)
WORKSHOP = re.compile(r'workshop|^EuroMLSys@', re.I)
NOT_WORKSHOP = re.compile(r'^IEEE Workshop/Winter Conference on Applications of Computer Vision$')

# Rows of the proceedings lists that are not the board paper, found by reading both papers (title, authors, arXiv abstract).
NOT_SAME = {('2306.08470', 'ICML', 2022), ('2605.23797', 'ICML', 2026)}
# Hand decisions. 2502.17424 is in both ICML 2025 and Nature 2025; 1908.00261: Semantic Scholar's COLT 2020 is kept over the JMLR 2021 row.
OVERRIDE = {
    '2502.17424': {'venue': 'ICML 2025; Nature 2025', 'year': None},
    '1908.00261': None,
    # found by hand, the proceedings lists and Semantic Scholar have none of them:
    '2501.16271': {'venue': 'Machine Learning: Science and Technology', 'year': 2025},  # retitled "Does this smell the same?", https://iopscience.iop.org/article/10.1088/2632-2153/adfffc
    '2507.14805': {'venue': 'Nature', 'year': 2026},  # retitled "Language models transmit behavioural traits through hidden signals in data", https://www.nature.com/articles/s41586-026-10319-8
    '2410.10393': {'venue': 'Workshop: NeurIPS 2024 TSALM', 'year': None},  # https://mlanthology.org/neuripsw/2024/aksu2024neuripsw-gifteval
}
# Semantic Scholar venue with only an arXiv DOI and no publication page found: treated as not found.
DROP = {'2602.23843', '2606.17634', '2604.00489'}
LIST_NAME = {'WWW': 'The Web Conference'}
LIST_VOL = {'findings': ' Findings', 'industry': ' Industry'}


def short(venue):
    for pat, name in SHORT:
        if re.search(pat, venue, re.I):
            return name
    return None


def dblp_year(dblp):
    """Year in a DBLP conference key such as conf/iclr/Author25; None for anything else."""
    m = re.match(r'conf/[^/]+/.*?((?:19|20)?\d{2})[a-z]?$', dblp or '')
    if not m:
        return None
    y = m.group(1)
    y = int(y) if len(y) == 4 else (2000 + int(y) if int(y) <= 26 else 1900 + int(y))
    return y if 1990 <= y <= 2026 else None


def from_s2(aid, rec, orm):
    venue = (rec.get('venue') or '').strip()
    if not venue or PREPRINT.match(venue):
        return None
    name = short(venue)
    wk = bool(WORKSHOP.search(venue)) and not NOT_WORKSHOP.match(venue)
    year = dblp_year((rec.get('externalIds') or {}).get('DBLP'))
    if name == 'ICLR':
        m = orm.get(aid) or {}
        if m.get('2027') and not any(m.get(y) for y in ('2026', '2025', '2024', '2023')) and year is None:
            return None  # only an ICLR 2027 submission on record: not published
        for y in (2026, 2025, 2024, 2023):
            hits = m.get(str(y)) or []
            if hits and not isinstance(hits, str):
                year = year or y
    if wk:
        ab = re.search(r'\(([A-Za-z]{3,12})\)\s*$', venue)
        label = 'Workshop: ' + (name or (ab.group(1) if ab else re.sub(r'^(Proceedings of the |EuroMLSys@)', '', venue)))
        if venue.startswith('EuroMLSys@'):
            label = 'Workshop: EuroMLSys'
    else:
        label = name or venue
    if not year:
        m = re.search(r'\b(19|20)\d{2}\b', venue)
        year = int(m.group(0)) if m else None
    return {'venue': label, 'year': year}


def from_list(rows):
    """One entry from the proceedings-list rows of one paper; with two venues the earlier year."""
    rows = sorted(rows, key=lambda r: r['year'])
    r = rows[0]
    name = r['venue']
    if r['vol'] == 'datasets':
        name = 'NeurIPS Datasets and Benchmarks'
    name = LIST_NAME.get(name, name) + LIST_VOL.get(r['vol'], '')
    e = {'venue': name, 'year': r['year']}
    if r['src'] == 'programme' and r['venue'] == 'NeurIPS':
        e['accepted'] = True  # COLM 2026 is also programme-only here, but its proceedings are out
    return e


def build(src, orm, rows, ids):
    out = {}
    for aid, rec in sorted(src.items()):
        if aid in DROP:
            continue
        e = from_s2(aid, rec, orm) if rec else None
        if e:
            out[aid] = e
    L = {}
    for r in rows:
        if r['status'] != 'in':
            continue
        for a in r['arxiv']:
            if a in ids and (a, r['venue'], r['year']) not in NOT_SAME:
                L.setdefault(a, []).append(r)
    for a, rs in L.items():
        e = from_list(rs)
        s = out.get(a)
        if s and s['venue'].startswith(e['venue'] + ' ') and not e['venue'].endswith(('Findings', 'Industry')):
            e['venue'] = s['venue']  # Semantic Scholar is more exact (NeurIPS Datasets and Benchmarks)
        out[a] = e
    for a, v in OVERRIDE.items():
        if v is None:
            out[a] = from_s2(a, src[a], orm)
        else:
            out[a] = v
    return dict(sorted(out.items()))


if __name__ == '__main__':
    src = json.load(open(sys.argv[1]))
    orm = json.load(open(sys.argv[2]))
    rows = [json.loads(l) for l in open(sys.argv[3])]
    ids = {p['sourceArxiv'] for p in json.load(open(sys.argv[4]))['pairs']}
    json.dump(build(src, orm, rows, ids), sys.stdout, ensure_ascii=False, indent=0, separators=(',', ':'))
    sys.stdout.write('\n')
