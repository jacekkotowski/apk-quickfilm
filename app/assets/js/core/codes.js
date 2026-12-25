// 0.63: the code shelf of the library (js/core/library.js): one idea ("Total for each group") written in several languages
// with the same blanks (table, columns, a number), so a board can show it twice: A in Excel, B in DAX. He fills the names
// once; both sides change. The ideas are those of his films and cards (SUMIFS SUMPRODUCT vs DAX, Averages, Lookup vs Data
// Model, Lags and Windows, The Social Reckoning; apk-code-cards).
// Every R, SQL, Python, Excel and JavaScript snippet was run on one small table and all languages gave the same answer
// (tests/codes/run.py writes tests/codes/ran.json; codes_test.js refuses a snippet that is not in it). DAX cannot be run
// outside Power BI and Excel: it is written from Microsoft's documentation and his films.
// A template line: {name} = a blank, ¦ = where the line may break when it is longer than MAX characters.
// Plain JS, no DOM: the same file runs in the WebView and in node (tests).
(function (root) {
  'use strict';
  var MAX = 18, WIDEST = 26;   // characters a line: the desktop's rule (film.js CODE_MAX), and with his longer names
  var LANGS = { r: 'R', tidymodels: 'Tidymodels', sql: 'SQL', excel: 'Excel', dax: 'DAX', python: 'Python', js: 'JavaScript' };

  // kind: 'table', 'col' (a column), 'num', 'val' (a number or a word to compare with), 'sign'.
  // say = the sentence he fills; words = what in his text points here.
  var IDEAS = [
    { id: 'total', name: 'Total for each group', say: 'The total of {value} for each {group}, from the table {table}.',
      words: /\b(?:totals?|sums?|sumifs?|adds? up|group(?:ed|_by| by)?)\b|\bsum[ay]\b|\bgrup/i,
      ask: { value: ['col', 'qty'], group: ['col', 'region'], table: ['table', 'sales'] },
      code: {
        r: ['{table} |>', '  summarise(', '    sum({value}),', '    .by =¦ {group})'],
        sql: ['SELECT {group},', '  SUM({value})', 'FROM {table}', 'GROUP BY¦ {group}'],
        excel: ['=SUMIFS(', '  {table}[{value}],', '  {table}[{group}],', '  A2)'],
        dax: ['Total := SUM(', '  {table}[{value}])'],
        python: ['{table}.groupby(', '  "{group}"', ')["{value}"].sum()'] } },
    { id: 'count', name: 'How many in each group', say: 'How many rows of {table} there are for each {group}.',
      words: /\b(?:how many|counts?|countifs?|counted|number of)\b|\bile\b|\blicz/i,
      ask: { table: ['table', 'sales'], group: ['col', 'region'] },
      code: {
        r: ['{table} |>', '  count(¦{group})'],
        sql: ['SELECT {group},', '  COUNT(*)', 'FROM {table}', 'GROUP BY¦ {group}'],
        excel: ['=COUNTIFS(', '  {table}[{group}],', '  A2)'],
        dax: ['Rows := COUNTROWS(', '  {table})'],
        python: ['({table}[¦"{group}"]', '  .value_counts())'] } },
    { id: 'keep', name: 'Only some rows', say: 'The rows of {table} where {col} is {sign} {limit}.',
      words: /\b(?:filter(?:s|ed)?|where|only (?:the )?rows|keeps? only)\b|\bfiltr/i,
      ask: { table: ['table', 'sales'], col: ['col', 'qty'], sign: ['sign', 'over'], limit: ['val', '10'] },
      code: {
        r: ['{table} |>', '  filter(¦{col}¦ {sign} {limit})'],
        sql: ['SELECT *', 'FROM {table}', 'WHERE {col}¦ {sign} {limit}'],
        excel: ['=FILTER(¦{table},', '  {table}[{col}]¦ {sign} {limit})'],
        dax: ['EVALUATE', 'FILTER(¦{table},', '  {table}[{col}]¦ {sign} {limit})'],
        python: ['{table}[', '  {table}["{col}"]¦ {sign} {limit}]'],
        js: ['{table}.filter(', '  s => s{.col}¦ {sign} {limit})'] } },
    { id: 'join', name: 'A column from another table', say: 'To {table}, add {what} from {other}, where {key} is the same.',
      words: /\b(?:joins?|joined|lookup|[vx]lookup|index and match|merge[sd]?|related|relationships?)\b|\bzłącz/i,
      ask: { table: ['table', 'sales'], what: ['col', 'region'], other: ['table', 'staff'], key: ['col', 'rep'] },
      code: {
        r: ['{table} |>', '  left_join(¦{other},', '    by =¦ "{key}")'],
        sql: ['SELECT s.*,¦ t.{what}', 'FROM {table} s', 'LEFT JOIN¦ {other} t', '  ON t.{key}¦ = s.{key}'],
        excel: ['=XLOOKUP(¦[@{key}],', '  {other}[{key}],', '  {other}[{what}])'],
        dax: ['=RELATED(', '  {other}[{what}])'],
        python: ['{table}.merge(', '  {other},¦ on="{key}",', '  how="left")'] } },
    { id: 'weighted', name: 'Weighted average', say: 'The average {price}, each weighted by {weight}, from {table}.',
      words: /\b(?:weighted|weights?|sumproduct|sumx)\b|\bważon/i,
      ask: { price: ['col', 'price'], weight: ['col', 'qty'], table: ['table', 'sales'] },
      code: {
        r: ['{table} |>', '  summarise(', '    weighted.mean(', '      {price},¦ {weight}))'],
        sql: ['SELECT 1.0 *', '  SUM({price}¦ * {weight})', '  / SUM({weight})', 'FROM {table}'],
        excel: ['=SUMPRODUCT(', '  {table}[{price}],', '  {table}[{weight}])', '/ SUM(¦{table}[{weight}])'],
        dax: ['Avg := DIVIDE(', '  SUMX(¦{table},', '    {table}[{price}]', '    * {table}[{weight}]),', '  SUM(¦{table}[{weight}]))'],
        python: ['np.average(', '  {table}["{price}"],', '  weights=¦{table}["{weight}"])'] } },
    { id: 'share', name: 'Share of the group', say: 'Each {value} as a share of the total of its {group}, from {table}.',
      words: /\b(?:shares?|proportions?|percent of (?:the )?total|part of (?:the )?(?:total|whole))\b|\budział/i,
      ask: { value: ['col', 'qty'], group: ['col', 'region'], table: ['table', 'sales'] },
      code: {
        r: ['{table} |>', '  mutate(', '    share = {value} /', '      sum({value}),', '    .by =¦ {group})'],
        sql: ['SELECT *, 1.0 *', '  {value} /¦ SUM({value})', '  OVER (PARTITION', '  BY {group})', 'FROM {table}'],
        excel: ['=[@{value}] /¦ SUMIFS(', '  {table}[{value}],', '  {table}[{group}],', '  [@{group}])'],
        dax: ['={table}[{value}] /', 'CALCULATE(', '  SUM(¦{table}[{value}]),', '  ALLEXCEPT(¦{table},', '   {table}[{group}]))'],
        python: ['q = {table}["{value}"]', 'q / q.groupby(', '  {table}["{group}"]', ').transform("sum")'] } },
    { id: 'change', name: 'Change since last time', say: 'How much {value} changed since the {time} before, from {table}.',
      notes: { excel: 'The first {time} has nothing before it: Excel shows its whole {value}.', dax: 'cal is the calendar table: one row a day, joined to {table}. The first {time} shows its whole {value}.' },
      words: /\b(?:change[ds]?|lags?|previous|the (?:row|month|day|week|year) before|last month|since last|dateadd)\b|\bpoprzedni|\bzmian/i,
      ask: { value: ['col', 'qty'], time: ['col', 'month'], table: ['table', 'sales'] },
      code: {
        r: ['{table} |>', '  arrange(¦{time}) |>', '  mutate(change =', '   {value} -¦ lag({value}))'],
        sql: ['SELECT *,¦ {value} -', '  LAG({value})¦ OVER (', '  ORDER BY {time})', 'FROM {table}'],
        excel: ['=[@{value}] -¦ SUMIFS(', '  {table}[{value}],', '  {table}[{time}],', '  EDATE(¦[@{time}],', '    -1))'],
        dax: ['Change :=', 'SUM({table}[{value}]) -', 'CALCULATE(', '  SUM(¦{table}[{value}]),', '  DATEADD(', '    cal[date],', '    -1, MONTH))'],
        python: ['{table}.sort_values(', '  "{time}"', ')["{value}"].diff()'] } },
    { id: 'running', name: 'Total so far', say: 'The total of {value} so far, for each {time}, from {table}.',
      notes: { dax: 'cal is the calendar table: one row a day, joined to {table}.' },
      words: /\b(?:so far|running|cumulative|cumsum|year to date|accumulat\w+)\b|\bnarastając/i,
      ask: { value: ['col', 'qty'], time: ['col', 'month'], table: ['table', 'sales'] },
      code: {
        r: ['{table} |>', '  arrange(¦{time}) |>', '  mutate(so_far =', '    cumsum({value}))'],
        sql: ['SELECT *,', '  SUM({value})¦ OVER (', '  ORDER BY {time})', 'FROM {table}'],
        excel: ['=SUMIFS(', '  {table}[{value}],', '  {table}[{time}],', '  "<=" &¦ [@{time}])'],
        dax: ['So far := VAR d =', '  MAX(cal[date])', 'RETURN CALCULATE(', '  SUM(¦{table}[{value}]),', '  cal[date] <= d,', '  ALL(cal))'],
        python: ['{table}.sort_values(', '  "{time}"', ')["{value}"].cumsum()'] } },
    { id: 'top', name: 'The top few', say: 'The {n} rows of {table} with the most {value}.',
      words: /\b(?:top|largest|biggest|highest|best|rank(?:s|ed|ing)?)\b|\bnajwięk|\bnajlep/i,
      ask: { n: ['num', '3'], table: ['table', 'sales'], value: ['col', 'qty'] },
      code: {
        r: ['{table} |>', '  slice_max(¦{value},', '    n = {n})'],
        sql: ['SELECT *', 'FROM {table}', 'ORDER BY {value}¦ DESC', 'LIMIT {n}'],
        excel: ['=TAKE(SORTBY(', '  {table},', '  {table}[{value}],¦ -1),', '  {n})'],
        dax: ['EVALUATE', 'TOPN({n},¦ {table},', '  {table}[{value}])'],
        python: ['{table}.nlargest(', '  {n},¦ "{value}")'],
        js: ['{table}.toSorted(', '  (a, b) =>', '   b{.value} -¦ a{.value})', '  .slice(0, {n})'] } },
    { id: 'score', name: 'A score from three numbers', say: 'The score of each of {table}: {w1} for {c1}, {w2} for {c2}, {w3} for {c3}.',
      words: /\b(?:scores?|points?|weights?)\b|\bpunkt/i,
      ask: { table: ['table', 'posts'], w1: ['num', '1'], c1: ['col', 'like'], w2: ['num', '5'], c2: ['col', 'emoji'], w3: ['num', '30'], c3: ['col', 'comment'] },
      code: {
        r: ['{table} |>', '  mutate(score =', '  {w1} * {c1} +', '  {w2} * {c2} +', '  {w3} * {c3})'],
        sql: ['SELECT *,', '  {w1} * {c1} +', '  {w2} * {c2} +', '  {w3} * {c3}', '  AS score', 'FROM {table}'],
        excel: ['={w1} * [@{c1}] +', ' {w2} * [@{c2}] +', ' {w3} * [@{c3}]'],
        dax: ['={w1} * [{c1}] +', ' {w2} * [{c2}] +', ' {w3} * [{c3}]'],
        python: ['p = {table}', 'p["score"] = (', '{w1} * p["{c1}"] +', '{w2} * p["{c2}"] +', '{w3} * p["{c3}"])'],
        js: ['{table}.map(p =>', '  {w1} * p{.c1} +', '  {w2} * p{.c2} +', '  {w3} * p{.c3})'] } },
    { id: 'line', name: 'A line through points', say: 'The line that gives {y} from {x}, from {table}.',
      words: /\b(?:regression|linear|slope|trend|linest|predicts?)\b|\bregresj/i,
      ask: { y: ['col', 'cost'], x: ['col', 'size'], table: ['table', 'flats'] },
      code: {
        r: ['lm(¦{y} ~¦ {x},', '  data =¦ {table})'],
        tidymodels: ['linear_reg() |>', '  fit(¦{y} ~¦ {x},', '    data =¦ {table})'],
        excel: ['=LINEST(', '  {table}[{y}],', '  {table}[{x}])'],
        python: ['np.polyfit(', '  {table}["{x}"],', '  {table}["{y}"],', '  deg=1)'] } },
    { id: 'yesno', name: 'A yes or no model', say: 'How likely {y} is, given {x}, from {table}.',
      words: /\b(?:logistic|logit|classif\w+|glm|odds|probabilit\w+)\b|\bprawdopodob/i,
      ask: { y: ['col', 'sick'], x: ['col', 'age'], table: ['table', 'people'] },
      code: {
        r: ['glm(¦{y} ~¦ {x},', '  binomial,', '  data =¦ {table})'],
        tidymodels: ['logistic_reg() |>', '  fit(¦{y} ~¦ {x},', '    data =¦ {table})'] } }
  ];
  var ORDER = Object.keys(LANGS);

  function idea(id) { return IDEAS.filter(function (x) { return x.id === id; })[0] || null; }
  function langsOf(id) { var k = idea(id); return k ? ORDER.filter(function (l) { return k.code[l]; }) : []; }

  // ---- names and values as each language writes them (checked with awkward names by tests/codes/run.py) ----
  // A sign: SQL, Excel, DAX / R, Python / JavaScript.
  var SIGNS = { over: ['>', '>', '>'], under: ['<', '<', '<'], 'at least': ['>=', '>=', '>='], 'at most': ['<=', '<=', '<='], is: ['=', '==', '==='] };
  var SQL_WORDS = /^(?:all|and|as|by|case|default|desc|end|from|group|in|index|into|is|join|left|like|limit|not|null|on|or|order|right|select|set|table|then|to|union|values|when|where)$/i;
  var R_WORDS = /^(?:if|else|repeat|while|function|for|next|break|TRUE|FALSE|NULL|Inf|NaN|NA|in)$/;
  var PLAIN = /^[\p{L}_][\p{L}\p{N}_]*$/u;
  function under(t) { return t.replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '') || 'x'; }
  // A column's or a table's name. R, SQL and DAX quote one with a space; an Excel or a Python table has none in its name, so
  // it gets _. Excel's brackets are Microsoft's rule: one of the listed characters (the underscore too) needs a second
  // pair, a space only after @; [ ] # ' @ are escaped by '. DAX: a table with anything but English letters in quotes.
  function nameIn(lang, kind, t, at) {
    if (lang === 'r' || lang === 'tidymodels') return /^[\p{L}.][\p{L}\p{N}._]*$/u.test(t) && !R_WORDS.test(t) ? t : '`' + t.replace(/`/g, '') + '`';
    if (lang === 'sql') return PLAIN.test(t) && !SQL_WORDS.test(t) ? t : '"' + t.replace(/"/g, '') + '"';
    if (lang === 'dax') return kind === 'table' ? (/^[A-Za-z_][A-Za-z0-9_]*$/.test(t) ? t : "'" + t.replace(/'/g, "''") + "'") : t.replace(/\]/g, ']]');
    if (kind === 'table') return PLAIN.test(t) ? t : under(t);
    if (lang === 'excel') { var e = t.replace(/[[\]#'@]/g, "'$&"); return /[^\p{L}\p{N} ]/u.test(t) || (at && / /.test(t)) ? '[' + e + ']' : e; }
    return t.replace(/["\\]/g, '');
  }
  function digits(t) {       // "1 000" and "1,000" = 1000, "2,5" = 2.5, anything else as it is
    t = t.replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1');
    return t.replace(/^(-?)(\d+),(\d+)$/, function (m, s, a, b) { return s + (b.length === 3 && a.length <= 3 && a !== '0' ? a + b : a + '.' + b); });
  }
  function valueIn(lang, t) {
    var n = digits(t), d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t);
    if (/^-?\d+(?:\.\d+)?$/.test(n)) return n;
    if (d && (lang === 'excel' || lang === 'dax')) return 'DATE(' + d[1] + ',' + Number(d[2]) + ',' + Number(d[3]) + ')';
    return lang === 'sql' ? "'" + t.replace(/'/g, "''") + "'" : '"' + t.replace(/"/g, lang === 'excel' || lang === 'dax' ? '""' : '\\"') + '"';
  }

  // One template line, filled, in lines of at most L characters: it breaks at ¦ (the rest goes two further in). null when a
  // piece is still too long.
  function broken(line, L) {
    var parts = line.split('¦'), whole = parts.join(''), len = function (t) { return Array.from(t).length; };
    if (len(whole) <= L) return [whole];
    var pad = /^ */.exec(whole)[0] + '  ', out = [], cur = parts[0];
    parts.slice(1).forEach(function (p) {
      if (len(cur + p) <= L) { cur += p; return; }
      out.push(cur.replace(/\s+$/, '')); cur = pad + p.replace(/^\s+/, '');
    });
    out.push(cur); return out.every(function (t) { return len(t) <= L; }) ? out : null;
  }

  // The idea in one language with his names (a name left empty = the example's). -> the code as text.
  function code(id, lang, names) {
    var k = idea(id), tpl = k && k.code[lang];
    if (!tpl) throw new Error('no ' + (LANGS[lang] || lang) + ' for ' + id);
    var w = 0, get = function (n) { var v = names && names[n] != null ? String(names[n]).trim() : ''; return v || k.ask[n][1]; };
    Object.keys(k.ask).forEach(function (n) { if (/^w\d$/.test(n)) w = Math.max(w, valueIn(lang, get(n)).length); });
    var filled = tpl.map(function (line) {
      return line.replace(/\{(\.?)(\w+)\}/g, function (m, dot, n, pos) {
        var v = get(n), kind = k.ask[n][0];
        if (dot) return PLAIN.test(v) ? '.' + v : '["' + v.replace(/["\\]/g, '') + '"]';
        if (kind === 'sign') return (SIGNS[v] || SIGNS.over)[lang === 'sql' || lang === 'excel' || lang === 'dax' ? 0 : lang === 'js' ? 2 : 1];
        if (kind === 'num' || kind === 'val') { v = valueIn(lang, v); while (/^w\d$/.test(n) && v.length < w) v = ' ' + v; return v; }
        return nameIn(lang, kind, v, line.charAt(pos - 1) === '@');
      });
    });
    // Longer names: longer lines in a smaller letter, the shape kept (WIDEST characters still read: 56 px on the board).
    for (var L = MAX; L <= WIDEST; L++) {
      var lines = filled.map(function (t) { return broken(t, L); });
      if (lines.indexOf(null) < 0) return [].concat.apply([], lines).join('\n');
    }
    return filled.map(function (t) { return t.replace(/¦/g, ''); }).join('\n');
  }

  // The idea his text is about: the one with the most of its words in it, null for none. langs = those he names.
  function ideaOf(text) {
    var t = String(text || ''), best = null, most = 0;
    IDEAS.forEach(function (k) { var n = (t.match(new RegExp(k.words.source, 'gi')) || []).length; if (n > most) { most = n; best = k.id; } });
    return best;
  }
  function langsIn(text) {
    var t = String(text || ''), re = { r: /(?:^|[^\p{L}\p{N}])R(?![\p{L}\p{N}])|\b(?:tidyverse|dplyr)\b/u, tidymodels: /\btidymodels\b/i, sql: /\bSQL\b/i, excel: /\bexcel\b|\b(?:SUMIFS|COUNTIFS|SUMPRODUCT|XLOOKUP|INDEX)\b/, dax: /\bDAX\b|\bpower ?pivot\b|\bmeasure\b/i, python: /\b(?:python|pandas)\b/i, js: /\bjava ?script\b|\bJS\b/i };
    return ORDER.filter(function (l) { return re[l].test(t); }).sort(function (a, b) { return re[a].exec(t).index - re[b].exec(t).index; });
  }

  var api = { MAX: MAX, WIDEST: WIDEST, LANGS: LANGS, IDEAS: IDEAS, SIGNS: Object.keys(SIGNS), idea: idea, langsOf: langsOf, code: code, ideaOf: ideaOf, langsIn: langsIn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFCodes = api;
})(typeof self !== 'undefined' ? self : this);
