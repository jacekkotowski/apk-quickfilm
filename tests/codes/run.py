#!/usr/bin/env python3
"""0.63: runs every code template of app/assets/js/core/codes.js on small tables, each in its own language, compares the
answers of all languages idea by idea, and writes tests/codes/ran.json (each snippet's text and its answer). codes_test.js
then refuses a snippet that is not in ran.json, so a changed template must be run again before it can be released.

  python3 tests/codes/run.py [--write]

Three rounds: the example's names; awkward names (spaces, Polish letters, an underscore, words a language keeps for itself);
the filter with a word and with a date. The answers must be the same in every language and in every round.
Needs R with dplyr, R with parsnip (Tidymodels), Python with pandas, numpy and openpyxl, LibreOffice 25.8 or newer (XLOOKUP,
FILTER, SORTBY, TAKE) and node; where they are: RSCRIPT, RSCRIPT_TM, SOFFICE (a command that takes soffice's arguments and
sees the folder CODES_TMP). DAX runs only inside Power BI and Excel: its snippets are written from Microsoft's documentation
and stand in ran.json as "not run"."""
import ast, datetime as dt, json, os, re, shutil, sqlite3, subprocess, sys
import numpy as np, pandas as pd
from openpyxl import Workbook, load_workbook
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.table import Table
from openpyxl.worksheet.formula import ArrayFormula

HERE = os.path.dirname(os.path.abspath(__file__)); CODES = os.path.join(HERE, '../../app/assets/js/core/codes.js')
TMP = os.environ.get('CODES_TMP', '/tmp/codes'); shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP + '/out')
RSCRIPT = os.environ.get('RSCRIPT', 'Rscript').split(); RSCRIPT_TM = os.environ.get('RSCRIPT_TM', 'Rscript').split()
SOFFICE = os.environ.get('SOFFICE', 'soffice').split()

# ---- the small tables ----
SALES = {'month': ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01'], 'rep': ['Ann', 'Cat', 'Bob', 'Dan', 'Ann', 'Cat'],
         'region': ['N', 'S', 'N', 'S', 'N', 'S'], 'qty': [12, 20, 8, 5, 10, 15], 'price': [2.5, 2, 3, 4, 2.5, 2]}
TABLES = {'join': {'sales': {k: v for k, v in SALES.items() if k != 'region'}, 'staff': {'rep': ['Ann', 'Bob', 'Cat', 'Dan'], 'region': ['N', 'N', 'S', 'S']}},
          'score': {'posts': {'like': [100, 10, 0], 'emoji': [3, 20, 1], 'comment': [0, 2, 9]}},
          'line': {'flats': {'size': [30, 45, 50, 62, 80], 'cost': [210, 300, 345, 400, 540]}},
          'yesno': {'people': {'age': [25, 31, 38, 44, 47, 52, 58, 63, 70, 77], 'sick': ['no', 'no', 'yes', 'no', 'no', 'yes', 'no', 'yes', 'yes', 'yes']}}}
AWKWARD = {'total': {'value': 'Sold items', 'group': 'Sales region', 'table': 'Sales 2026'}, 'count': {'table': 'Sales 2026', 'group': 'in'},
           'keep': {'table': 'Sprzedaż', 'col': 'Ilość sztuk'}, 'join': {'table': 'Sales 2026', 'what': 'Sales region', 'other': 'Staff list', 'key': 'rep_id'},
           'weighted': {'price': 'Unit price', 'weight': 'Sold items', 'table': 'Sales 2026'}, 'share': {'value': 'Sold items', 'group': 'group', 'table': 'Sales 2026'},
           'change': {'value': 'sold_items', 'time': 'First day', 'table': 'Sales 2026'}, 'running': {'value': 'Sold items', 'time': 'First day', 'table': 'Sales 2026'},
           'top': {'table': 'Sales 2026', 'value': 'order'}, 'score': {'table': 'My posts', 'c1': 'Likes', 'c2': 'Emoji %', 'c3': 'New comments'},
           'line': {'y': 'Cost, k', 'x': 'Size m2', 'table': 'Flats here'}, 'yesno': {'y': 'Is sick', 'x': 'Age (years)', 'table': 'All people'}}
WORDS = [('keep a word', 'keep', {'col': 'region', 'sign': 'is', 'limit': 'N'}), ('keep a date', 'keep', {'col': 'month', 'sign': 'at least', 'limit': '2026-04-01'})]

JS = r"""var C=require(process.argv[1]),q=JSON.parse(process.argv[2]);console.log(JSON.stringify(q?q.map(function(x){var k=C.idea(x[1]),ask={};
Object.keys(k.ask).forEach(function(b){ask[b]=k.ask[b][1]});var c={};C.langsOf(k.id).forEach(function(l){c[l]=C.code(k.id,l,x[2])});
return {id:x[0],idea:k.id,ask:ask,his:x[2],codes:c}}):C.IDEAS.map(function(k){return k.id})))"""
node = lambda q: json.loads(subprocess.check_output(['node', '-e', JS, os.path.abspath(CODES), json.dumps(q)]))
IDEAS = node(None); CASES = node([(i, i, {}) for i in IDEAS] + [(i + ' awkward', i, AWKWARD[i]) for i in IDEAS] + WORDS)
for c in CASES:                                  # the case's own tables: the example's names replaced by his
    ren = {c['ask'][b]: v for b, v in c['his'].items() if b in c['ask'] and c['id'].endswith('awkward')}
    c['name'] = lambda x, r=ren: r.get(x, x)
    c['tables'] = {ren.get(n, n): {ren.get(k, k): v for k, v in t.items()} for n, t in TABLES.get(c['idea'], {'sales': SALES}).items()}
of = lambda lang: [c for c in CASES if lang in c['codes']]
isday = lambda v: isinstance(v, str) and re.match(r'\d{4}-\d\d-\d\d$', v)

def norm(x):
    """An answer as plain numbers and words, 6 decimals; None = nothing there."""
    if isinstance(x, dict): return {str(k): norm(v) for k, v in sorted(x.items())}
    if isinstance(x, (list, tuple, np.ndarray, pd.Series)): return [norm(v) for v in list(x)]
    if x is None or x is pd.NA or (isinstance(x, float) and np.isnan(x)): return None
    return round(float(x), 6) if isinstance(x, (int, float, np.integer, np.floating)) else str(x)

# ---- one runner a language; each returns {case id: answer} ----
def run_r(lang, cmd, lib):
    q = lambda s: json.dumps(s, ensure_ascii=False)
    out = ['suppressPackageStartupMessages(library(%s))' % lib, 'one <- function(x) if (length(x) == 0 || is.na(x)) "null" else if (is.numeric(x)) format(x, digits = 15) else paste0("\\"", x, "\\"")',
           'put <- function(id, x) { n <- names(x); v <- vapply(x, one, ""); cat(id, "\\t", if (!is.null(n)) paste0("{", paste0("\\"", n, "\\":", v, collapse = ","), "}") else if (is.list(x)) paste0("[", paste(v, collapse = ","), "]") else v, "\\n", sep = "") }']
    for c in of(lang):
        for n, t in c['tables'].items():
            cols = ['`%s` = %s' % (k, 'as.Date(c(%s))' % ', '.join(map(q, v)) if isday(v[0]) else 'factor(c(%s))' % ', '.join(map(q, v)) if v[0] == 'no' else 'c(%s)' % ', '.join(map(q, v))) for k, v in t.items()]
            out.append('`%s` <- data.frame(%s, check.names = FALSE)' % (n, ', '.join(cols)))
        read = {'total': 'setNames(as.list(r[[2]]), r[[1]])', 'count': 'setNames(as.list(r$n), r[[1]])', 'keep': 'as.list(r[[4]])', 'top': 'as.list(r[[4]])', 'weighted': 'r[[1]][1]',
                'line': 'as.list(unname(coef(if (inherits(r, "model_fit")) r$fit else r)))', 'yesno': 'as.list(unname(coef(if (inherits(r, "model_fit")) r$fit else r)))'}.get(c['idea'], 'as.list(r[[ncol(r)]])')
        out += ['r <- ' + c['codes'][lang], 'put(%s, %s)' % (q(c['id']), read)]
    f = '%s/%s.R' % (TMP, lang); open(f, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    p = subprocess.run(cmd + [f], capture_output=True, text=True, env=dict(os.environ, LC_ALL='C.UTF-8'))
    if p.returncode: print(lang, p.stderr)
    return {l.split('\t')[0]: norm(json.loads(l.split('\t')[1])) for l in p.stdout.splitlines() if '\t' in l}

def run_sql():
    got = {}
    for c in of('sql'):
        db = sqlite3.connect(':memory:'); idea = c['idea']
        for n, t in c['tables'].items(): pd.DataFrame(t).to_sql(n, db, index=False)
        cur = db.execute(c['codes']['sql']); names = [d[0] for d in cur.description]; rows = cur.fetchall(); at = {n: i for i, n in enumerate(names)}
        if 'month' not in at and c['name']('month') in at: at['month'] = at[c['name']('month')]
        if idea in ('total', 'count'): got[c['id']] = norm({r[0]: r[1] for r in rows})
        elif idea == 'weighted': got[c['id']] = norm(rows[0][0])
        elif idea in ('keep', 'top'): got[c['id']] = norm([r[3] for r in rows])
        else: got[c['id']] = norm([r[-1] for r in (sorted(rows, key=lambda r: r[at['month']]) if 'month' in at else rows)])
    return got

def run_python():
    got = {}
    for c in of('python'):
        env = {'np': np, 'pd': pd}; code = c['codes']['python']; idea = c['idea']
        for n, t in c['tables'].items():
            d = pd.DataFrame(t); env[re.sub(r'\W+', '_', n)] = d
            for k in t:
                if isday(t[k][0]): d[k] = pd.to_datetime(d[k])
        body = ast.parse(code).body; last = body[-1]
        exec(compile(ast.Module(body[:-1], []), 'before', 'exec'), env)
        if isinstance(last, ast.Expr): x = eval(compile(ast.Expression(last.value), 'last', 'eval'), env)
        else: exec(compile(ast.Module([last], []), 'last', 'exec'), env); x = env['p']['score']
        if idea in ('total', 'count'): x = x.to_dict()
        elif idea in ('keep', 'top'): x = x.iloc[:, 3].tolist()
        elif idea == 'join': x = x.iloc[:, -1].tolist()
        elif idea == 'line': x = [x[1], x[0]]       # polyfit gives the slope first, R the constant
        got[c['id']] = norm(x)
    return got

def run_js():
    got = {}
    for c in of('js'):
        src = ''.join('var %s=%s;' % (re.sub(r'\W+', '_', n), json.dumps([dict(zip(t, r)) for r in zip(*t.values())])) for n, t in c['tables'].items())
        x = json.loads(subprocess.check_output(['node', '-e', src + 'var x=' + c['codes']['js'] + ';console.log(JSON.stringify(x))']))
        got[c['id']] = norm([list(r.values())[3] for r in x] if c['idea'] in ('keep', 'top') else x)
    return got

# Excel as Excel saves it: [@qty] = sales[[#This Row],[qty]], a whole table = sales[], the newer functions with their file
# prefix, a formula that spills in an array of cells. LibreOffice reads the file, calculates it afresh and writes the values.
NEW = {'XLOOKUP': '_xlfn.XLOOKUP', 'FILTER': '_xlfn._xlws.FILTER', 'SORTBY': '_xlfn.SORTBY', 'TAKE': '_xlfn.TAKE'}
def run_excel():
    where, files = {}, []
    for i, c in enumerate(of('excel')):
        idea = c['idea']; wb = Workbook(); ws = wb.active; col = 1; first = None; tabs = [re.sub(r'\W+', '_', n) for n in c['tables']]
        x = c['codes']['excel']
        x = re.sub(r"\[@(\[(?:'.|[^\]'])+\]|[^\[\]]+)\]", lambda m: '%s[[#This Row],%s]' % (tabs[0], m.group(1) if m.group(1)[0] == '[' else '[' + m.group(1) + ']'), x)
        x = re.sub(r'\b(%s)\(' % '|'.join(NEW), lambda m: NEW[m.group(1)] + '(', x); x = re.sub(r'\s*\n\s*', '', x)
        for n in tabs: x = re.sub(r'(?<!\w)%s(?=[,)])' % n, n + '[]', x)
        calc = idea in ('join', 'share', 'change', 'running', 'score')
        for name, t in zip(tabs, c['tables'].values()):
            heads = list(t) + (['answer'] if calc and first is None else []); rows = len(next(iter(t.values())))
            for j, k in enumerate(heads):
                ws.cell(1, col + j, k)
                for r in range(rows):
                    v = x if k == 'answer' else t[k][r]
                    ws.cell(2 + r, col + j, dt.datetime.strptime(v, '%Y-%m-%d') if isday(v) else v)
            ws.add_table(Table(displayName=name, ref='%s1:%s%d' % (L(col), L(col + len(heads) - 1), rows + 1)))
            first = first or (col + len(heads) - 1, rows, len(heads)); col += len(heads) + 1
        if calc: cells = [(2 + r, first[0]) for r in range(first[1])]
        elif idea in ('total', 'count'):
            for r, g in enumerate('NS'): ws.cell(2 + r, col, g); ws.cell(2 + r, col + 1, x.replace('A2', '%s%d' % (L(col), 2 + r)))
            cells = [(2, col + 1), (3, col + 1)]
        elif idea == 'weighted': ws.cell(2, col, x); cells = [(2, col)]
        else:
            h, w = (1, 2) if idea == 'line' else (6, first[2]); ref = '%s2:%s%d' % (L(col), L(col + w - 1), 1 + h); ws['%s2' % L(col)] = ArrayFormula(ref, x)
            cells = [(2, col + 1), (2, col)] if idea == 'line' else [(2 + r, col + 3) for r in range(6)]
        f = '%s/x%02d.xlsx' % (TMP, i); wb.save(f); files.append(f); where[c['id']] = (f, idea, cells)
    p = subprocess.run(SOFFICE + ['--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', TMP + '/out'] + files, capture_output=True, text=True)
    got = {}
    for k, (f, idea, cells) in where.items():
        g = TMP + '/out/' + os.path.basename(f)
        if not os.path.isfile(g): print(p.stdout, p.stderr); continue
        ws = load_workbook(g, data_only=True).active; v = [ws.cell(r, q).value for r, q in cells]
        if idea in ('keep', 'top'): v = [n for n in v if n is not None and n != '#N/A']
        got[k] = norm(dict(zip('NS', v)) if idea in ('total', 'count') else v[0] if idea == 'weighted' else v)
    return got

answers = {'r': run_r('r', RSCRIPT, 'dplyr'), 'tidymodels': run_r('tidymodels', RSCRIPT_TM, 'parsnip'), 'sql': run_sql(), 'excel': run_excel(), 'python': run_python(), 'js': run_js()}
def same(a, b, idea):
    if idea == 'change' and isinstance(a, list) and isinstance(b, list): a, b = a[1:], b[1:]    # the first month: empty, in Excel the whole value (codes.js says so)
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b): return all(same(x, y, '') for x, y in zip(a, b))
    return abs(a - b) <= 1e-5 * max(1, abs(b)) if isinstance(a, float) and isinstance(b, float) else a == b
bad = n = 0; ran = {'note': 'Written by tests/codes/run.py: every template as it was run, with its answer on the small tables.', 'ideas': {}}; plain = {}
for c in CASES:
    ref = plain.get(c['idea']) if c['id'].endswith('awkward') else None; line = []
    for l, code in c['codes'].items():
        if l == 'dax': continue
        a = answers[l].get(c['id'], 'NO ANSWER'); n += 1
        if ref is None: ref = a
        ok = a != 'NO ANSWER' and same(a, ref, c['idea']); bad += not ok; line.append(l if ok else '%s OTHER %s\n%s\n' % (l, a, code))
    if c['id'] == c['idea']:
        plain[c['idea']] = ref
        ran['ideas'][c['id']] = {l: {'code': code, 'answer': 'not run' if l == 'dax' else answers[l].get(c['id'])} for l, code in c['codes'].items()}
    print('%-18s %-60s %s' % (c['id'], json.dumps(ref, ensure_ascii=False), ' '.join(line)))
print('%d answers, %d differ' % (n, bad))
if '--write' in sys.argv and not bad:
    json.dump(ran, open(os.path.join(HERE, 'ran.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('written')
sys.exit(1 if bad else 0)
