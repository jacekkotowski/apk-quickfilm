// A scene slide (0.40, slides plan 2026-12-20 §2-3): Gemini reads a section and answers a scene spec in a closed
// vocabulary (prompts/scene.md: the idea, a recipe of js/core/recipes.js, its params, one cue word a step, the numbers
// as formulas); this file checks it by rules before he may accept it, and turns an accepted one into kit shapes.
// Checks: the recipe is one of RECIPES; every number on the slide is in his text or computed here from FORMULAS; every
// cue word is in his narration, in order; what a formula makes is what the slide says (0.56, untrue); the frame rules (kit.problems), nothing overlapping, at most 3 things moving
// a step. Gemini writes no code and no number of its own. layout needs no DOM (node: require).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var K = node ? require('./kit.js') : root.QFKit, R = node ? require('./recipes.js') : root.QFRecipes, P = node ? require('./plots.js') : root.QFPlots, X = node ? require('./schemes.js') : root.QFSchemes, Y = node ? require('./things.js') : root.QFThings;

  var MAX_DOTS = 10000;   // T02: one dot a person; 10,000 is the desktop's largest population (scr-accuracy)
  var MAX_MOVING = 3;     // the desktop's rule: at most 3 things move in a step
  var SLACK = 0.02;       // units two boxes may share before they overlap (ink is narrower than the advance)

  // ---- numbers as he writes them: "95%", "3,5", "10 000", "1.250.000"; "10,000" is ambiguous: both readings ----
  var NUM = /(?<![\p{L}\p{N}.,])(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)/gu;
  function readings(s) {
    var t = String(s).replace(/[%\s\u00a0\u202f]/g, ''), commas = (t.match(/,/g) || []).length, dots = (t.match(/\./g) || []).length;
    var dec = function (x, sep) { var k = x.lastIndexOf(sep); return { value: Number(x.slice(0, k).replace(/[.,]/g, '') + '.' + x.slice(k + 1)), decimals: x.length - k - 1 }; };
    var whole = function (x) { return { value: Number(x.replace(/[.,]/g, '')), decimals: 0 }; };
    if (!commas && !dots) return [whole(t)];
    if (commas && dots) return [dec(t, t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.')];
    var sep = commas ? ',' : '.';
    if (commas + dots > 1) return [whole(t)];
    if (t.length - t.indexOf(sep) - 1 === 3) return [whole(t), dec(t, sep)];
    return [dec(t, sep)];
  }
  function numbersOf(text) {
    var out = [], m; NUM.lastIndex = 0;
    while ((m = NUM.exec(String(text || '')))) out.push({ text: m[0], readings: readings(m[0]) });
    return out;
  }
  function saidValues(said) {
    var out = [];
    numbersOf(said).forEach(function (n) { n.readings.forEach(function (r) { out.push(r.value); }); });
    spokenValues(said).forEach(function (v) { out.push(v); });
    if (/\b(?:day|week|month|year|hour|minute|step|part)\s+one\b|\bone\s+(?:day|week|month|year|hour|minute|metre|meter|kilometre)\b/i.test(said)) out.push(1);   // 0.75: "day one" is his 1, "no one" is not
    return out;
  }
  function near(a, b) { return Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a)); }

  // ---- formulas: Gemini names one and its inputs (numbers of his text, or names computed before); the app computes ----
  var FORMULAS = {
    sum: function (x) { return x.reduce(function (a, b) { return a + b; }, 0); },
    difference: function (x) { return x[0] - x[1]; },
    product: function (x) { return x.reduce(function (a, b) { return a * b; }, 1); },
    ratio: function (x) { return x[0] / x[1]; },
    percent: function (x) { return x[0] * 100 / x[1]; },        // what percent x0 is of x1
    percent_of: function (x) { return x[0] * x[1] / 100; }      // x0 percent of x1
  };
  var ARITY = { sum: 0, product: 0, difference: 2, ratio: 2, percent: 2, percent_of: 2 };
  var NAMES = Object.keys(FORMULAS);

  // A value Gemini gave as text: a name computed before, or a number that is in his text. null + a problem otherwise.
  function resolve(s, values, said, where, problems) {
    var t = String(s == null ? '' : s).trim();
    if (Object.prototype.hasOwnProperty.call(values, t)) return values[t];
    var toks = numbersOf(t), spoken = toks.length ? [] : saidValues(t);   // 0.76: "day one" is 1
    if (spoken.length === 1) toks = [{ readings: [{ value: spoken[0] }] }];
    if (toks.length !== 1) { problems.push(where + ': "' + t + '" is not a number.'); return null; }
    var his = saidValues(said);
    for (var i = 0; i < toks[0].readings.length; i++) {
      var v = toks[0].readings[i].value;
      if (his.some(function (h) { return near(h, v); })) return v;
    }
    problems.push(where + ': "' + t + '" is not in your text, nor computed before it.');
    return null;
  }
  // script (0.51, his yes): the whole film's text; a number may come from any section of it.
  function compute(numbers, said, script) {
    if (script) said = String(said || '') + '\n' + script;
    var values = {}, problems = [];
    (numbers || []).forEach(function (nb) {
      nb = nb || {};
      var name = String(nb.name || '').trim(), f = String(nb.formula || '').trim(), where = 'Number "' + name + '"';
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) { problems.push('A number has no usable name ("' + name + '").'); return; }
      if (NAMES.indexOf(f) < 0) { problems.push(where + ': "' + f + '" is not one of ' + NAMES.join(', ') + '.'); return; }
      var ins = Array.isArray(nb.inputs) ? nb.inputs : [];
      if (ARITY[f] ? ins.length !== ARITY[f] : ins.length < 2) { problems.push(where + ': ' + f + ' takes ' + (ARITY[f] || '2 or more') + ' inputs, given ' + ins.length + '.'); return; }
      var x = ins.map(function (s) { return resolve(s, values, said, where, problems); });
      if (x.some(function (v) { return v === null; })) return;
      if ((f === 'ratio' || f === 'percent') && x[1] === 0) { problems.push(where + ': ' + f + ' divides by zero.'); return; }
      values[name] = Math.round(FORMULAS[f](x) * 1e9) / 1e9;
    });
    return { values: values, problems: problems };
  }
  // A computed number as he writes numbers: at most 2 decimals, no trailing zeros, a decimal comma when his text uses one.
  function written(v, said) {
    var t = String(Math.round(v * 100) / 100);
    return /\d,\d/.test(String(said)) && !/\d\.\d/.test(String(said)) ? t.replace('.', ',') : t;
  }
  // Numbers written on the slide that are neither his nor computed (each within its own rounding: "19.0" is 19).
  function strangeNumbers(text, known) {
    return numbersOf(text).filter(function (n) {
      return !n.readings.some(function (r) { var tol = 0.5 * Math.pow(10, -r.decimals) + 1e-9; return known.some(function (v) { return Math.abs(v - r.value) <= tol; }); });
    }).map(function (n) { return n.text; });
  }

  // ---- 0.56: is the slide true? The app works the formula out itself ("1 / 1,024 = 1,024" could be accepted live) ----
  // An expression of numbers, + - × ÷ ^ ( ) and % ("5 % of 1,200", "1 in 1,024") -> every value it may have ("1,024" has
  // two readings); null when it holds anything else (words, units inside): then nothing is judged.
  var NUMAT = /^(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)/;
  // read (0.63): his typed numbers have one reading each (plots.js digits), Gemini's and old ones every one.
  function valuesOf(text, read) {
    var t = String(text).replace(/[€$£]|zł/g, ' ').replace(/[×·*]/g, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-')
      .replace(/(\d|%|\))\s*x\s*(?=[\d(])/g, '$1*').replace(/([\d%)])\s*(?:of|z|ze)\s+(?=[\d(])/gi, '$1*').replace(/(\d)\s+(?:in|na)\s+(?=\d)/gi, '$1/');
    var toks = [], sets = [[]], m;
    while ((t = t.trim())) {
      if ((m = NUMAT.exec(t))) {
        toks.push({ num: sets[0].length }); var rs = read ? [{ value: read(m[0]) }] : readings(m[0]), next = [];
        if (read && rs[0].value === null) return null;
        sets.forEach(function (s) { rs.forEach(function (r) { next.push(s.concat(r.value)); }); });
        if (next.length > 256) return null;
        sets = next; t = t.slice(m[0].length);
      } else if (/^[-+*\/^()%]/.test(t)) { toks.push({ op: t[0] }); t = t.slice(1); } else return null;
    }
    if (!toks.length) return null;
    var out = sets.map(function (nums) { return evaluate(toks, nums); });
    return out.some(function (v) { return v === null; }) ? null : out;
  }
  function evaluate(toks, nums) {
    var i = 0, bad = false;
    function op(list) { return i < toks.length && toks[i].op && list.indexOf(toks[i].op) >= 0 ? toks[i++].op : ''; }
    function atom() {
      var v;
      if (op('-')) return -atom();
      if (op('(')) { v = sum(); if (!op(')')) bad = true; } else if (i < toks.length && toks[i].num !== undefined) v = nums[toks[i++].num]; else { bad = true; return 0; }
      while (op('%')) v /= 100;
      return v;
    }
    function power() { var v = atom(); return op('^') ? Math.pow(v, power()) : v; }
    function product() { var v = power(), o; while ((o = op('*/'))) { var w = power(); v = o === '*' ? v * w : v / w; } return v; }
    function sum() { var v = product(), o; while ((o = op('+-'))) { var w = product(); v = o === '+' ? v + w : v - w; } return v; }
    var r = sum();
    return bad || i < toks.length || !isFinite(r) ? null : r;
  }
  // 0.63: the result of a formula he types himself (null: words in it, or it is not finished), and how the app writes it:
  // whole numbers with commas, up to 2 decimals as they are, more as ≈ with 3 digits.
  function result(text) { var v = valuesOf(text, P.digits); return v ? Math.round(v[0] * 1e12) / 1e12 : null; }
  function writeResult(v) {
    var two = Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, big = Math.abs(v) >= 100, r = two ? Math.round(v * 100) / 100 : big ? Math.round(v) : Number(v.toPrecision(3));
    var t = String(r); if (/e/.test(t)) t = r.toFixed(20).replace(/0+$/, '');
    t = t.replace(/^(-?\d+)/, function (d) { return Math.abs(r) >= 1000 ? d.replace(/\B(?=(\d{3})+$)/g, ',') : d; });
    return (Math.abs(r - v) > 1e-12 * Math.max(1, Math.abs(v)) ? '≈ ' : '') + t;
  }
  function isBare(t) { var m = NUMAT.exec(t = String(t).replace(/[€$£%]|zł/g, ' ').trim()); return !!m && m[0].length === t.length; }
  // Does this written result say one of these values? Its own rounding is allowed ("0.67" for 2 / 3; after ≈ the rounding
  // of its last digit that is not 0: "≈ 100"), but never a 0 for something. null: it cannot be read.
  function says(result, vals) {
    var t = String(result).trim(), about = /^[≈~]/.test(t); t = t.replace(/^[=≈~\s]+/, '');
    var list = numbersOf(t);
    if (/^[<>≤≥]/.test(t) || !list.length) return null;
    if (list.length === 1 && !/[-+*\/×÷^(]/.test(t.replace(/^[-−]/, ''))) {
      var pct = /\d\s*%/.test(t) ? 100 : 1, sign = /^[-−]/.test(t) ? -1 : 1;
      return list[0].readings.some(function (r) {
        var unit = Math.pow(10, -r.decimals);
        if (about && r.value) while (Math.abs(r.value / (unit * 10) - Math.round(r.value / (unit * 10))) < 1e-9) unit *= 10;
        return vals.some(function (v) { v *= pct; return Math.abs(v - sign * r.value) <= 0.5 * unit + 1e-9 * Math.max(1, Math.abs(v)) && (r.value !== 0 || near(v, 0)); });
      });
    }
    var w = valuesOf(t);
    return w && w.some(function (x) { return vals.some(function (v) { return Math.abs(v - x) <= 1e-6 * Math.max(Math.abs(v), Math.abs(x)); }); });
  }
  function makes(formula, result) {
    var vals = valuesOf(formula);
    if (!vals || says(result, vals) !== false) return [];
    return ['"' + String(formula).trim() + '" makes ' + Number(vals[0].toPrecision(vals[0] % 1 && Math.abs(vals[0]) < 1000 ? 3 : 9)) + ', not ' + String(result).trim().replace(/^[=\s]+/, '') + ': the slide would be false.'];
  }
  // What is false on a slide, in words ([] = nothing found; a formula with words in it cannot be judged).
  function untrue(slide) {
    var p = slide.params || {}, out = [];
    if (slide.recipe === 'T08') {
      var parts = String(p.formula || '').split(/[=≈]/), last = parts[parts.length - 1];
      if (parts.length > 1 && isBare(last)) return ['The formula "' + p.formula + '" already holds its result; the app writes the result itself.'];
      out = makes(last, p.result);
    } else if (slide.recipe === 'T07') {
      (p.rows || []).forEach(function (r) { var s = String(r).split(/(?=[=≈])/); for (var i = 1; i < s.length; i++) out = out.concat(makes(s[i - 1].replace(/^[=≈]/, ''), s[i])); });
    } else if (slide.recipe === 'T05') {
      if (p.a && p.b && p.a.value !== null && near(p.a.value, p.b.value)) out.push('Both dials show ' + p.a.value + ': there is nothing to compare.');
    } else if (slide.recipe === 'T11') {
      if (words(p.said).length && words(p.said).join(' ') === words(p.truth).join(' ')) out.push('What is said and the truth are the same ("' + p.truth + '").');
    }
    return out;
  }

  // ---- cue words: copied exactly from his narration, each after the one before (whole words, any case) ----
  function words(s) { return (String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu)) || []; }
  function findFrom(hay, cue, from) {
    for (var j = from; j + cue.length <= hay.length; j++) {
      var ok = true;
      for (var q = 0; q < cue.length && ok; q++) ok = hay[j + q] === cue[q];
      if (ok) return j;
    }
    return -1;
  }
  function cueProblems(cues, said) {
    var hay = words(said), pos = -1, out = [];
    (cues || []).forEach(function (c, k) {
      var cw = words(c), name = 'Step ' + (k + 1);
      if (!cw.length) { out.push(name + ': no cue word.'); return; }
      var j = findFrom(hay, cw, pos + 1);
      if (j >= 0) { pos = j; return; }
      if (findFrom(hay, cw, 0) >= 0) out.push(name + ': "' + String(c).trim() + '" is in your text only before the cue of the step before it; each cue word must come after the one before.');
      else out.push(name + ': "' + String(c).trim() + '" is not in your text (cue words are copied exactly from your narration).');
    });
    return out;
  }

  // ---- recipes (recipes.js) and their places on the frame ----
  var RECIPES = {
    T02: { name: 'a share "k of n" as dots', steps: function () { return 1; } },
    T05: { name: 'two values on two dials', steps: function () { return 2; } },
    T07: { name: 'a calculation in steps', steps: function (p) { return p.rows.length; } },
    T08: { name: 'a formula with its numbers', steps: function () { return 2; } },
    T11: { name: 'a common answer vs the truth', steps: function () { return 2; } },
    T12: { name: 'a count becomes people', steps: function () { return 2; } },
    T10: { name: 'a sequence in time', steps: function (p) { return p.times.length; } },
    // 0.73: pictures of things (things.js), for what has no numbers
    T21: { name: 'ways between two ends', steps: function (p) { return 1 + p.things.length; } },
    T22: { name: 'things in one place', steps: function (p) { return 1 + p.things.length; } },
    T23: { name: 'one thing in numbered parts', steps: function () { return 3; } },
    T24: { name: 'one thing after another', steps: function (p) { return p.things.length; } },
    T25: { name: 'symbols', steps: function (p) { return p.things.length; } }   // 0.74; 0.77: from Gemini too, for groups side by side
  };
  var RECIPE_NAMES = Object.keys(RECIPES);   // Gemini's; the library's plots (0.63) are filled by hand and have no pattern in scene.md
  var PLOTS = { P01: 'bars', P02: 'histogram', P03: 'bubbles', P04: 'curve' };
  var SCHEMES = { P05: 'outcomes', P06: 'cutoff', P07: 'faroff', P08: 'wayback', P09: 'compass', P10: 'points' };   // 0.64: schemes.js
  // Under a title (one line, or two) the picture starts lower; T02's grid leaves room for its label above the bottom quarter.
  var PLACE = { gridTop: [6.8, 5.6, 5.2], gridBottom: [-3.8, -2.8, -1.95], label: -3.55, row: 0.85, chainTop: [6.2, 4.9, 4.6], things: [6.9, 5.6, 5.1] };
  function labelLines(t) { return String(t || '').split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l; }).slice(0, 2); }
  function labelAt(lines, o) { return lines.map(function (l, i) { var t = K.text(l, 0, PLACE.label + PLACE.row * (lines.length - 1 - i), o); if (lines.length > 1) t.group = 'label'; return t; }); }

  // T02's cases spread among the n by a fixed seed (Park-Miller, seed 21, as the desktop's seed), so a kept slide
  // draws the same every time.
  function spread(n, k) {
    var idx = [], seed = 21, i;
    for (i = 0; i < n; i++) idx.push(i);
    for (i = 0; i < k; i++) {
      seed = seed * 16807 % 2147483647;
      var j = i + seed % (n - i), t = idx[i]; idx[i] = idx[j]; idx[j] = t;
    }
    return idx.slice(0, k);
  }

  function peopleHeight(u, label) { return PLACE.gridTop[u] - PLACE.gridBottom[labelLines(label).length]; }
  function build(slide, measure) {
    var p = slide.params || {}, title = String(slide.title || '').trim(), bg = [], steps, u = 0;
    if (PLOTS[slide.recipe] || SCHEMES[slide.recipe]) {
      var q = { title: title, measure: measure }; Object.keys(p).forEach(function (k) { q[k] = p[k]; });
      return PLOTS[slide.recipe] ? P[PLOTS[slide.recipe]](q) : X[SCHEMES[slide.recipe]](q);
    }
    if (title) { bg = K.titles(title, measure) || [K.title(title, measure)]; u = bg.length; }
    if (slide.recipe === 'T02') {
      var label = labelLines(p.label), top = PLACE.gridTop[u], height = peopleHeight(u, p.label);
      // Over 400 dots a case is drawn a pitch wide: the grid leaves half a pitch free at each side for it (0.45, it stuck out).
      var big = p.n > 400, g = K.pitchFor(p.n, 2 * K.SIDE, height), w = big ? 2 * K.SIDE - g.pitch : 2 * K.SIDE;
      if (big) g = K.pitchFor(p.n, w, height);
      steps = R.T02({ n: p.n, k: p.k, top: top, width: w, height: height, cases: p.spread ? spread(p.n, p.k) : null, caseDot: big ? g.pitch : null });
      steps[0] = steps[0].concat(labelAt(label));
    } else if (slide.recipe === 'T05') {
      var dec = Number.isInteger(p.a.value) && Number.isInteger(p.b.value) ? 0 : 1;
      steps = R.T05({ a: p.a, b: p.b, scale: p.scale, unit: p.unit || '', decimals: dec, texts: p.a.text && p.b.text ? [p.a.text, p.b.text] : null, measure: measure });
    } else if (slide.recipe === 'T07') {
      steps = R.T07({ rows: p.rows, top: PLACE.chainTop[u] });
    } else if (slide.recipe === 'T08') {
      steps = R.T08({ formula: p.formula, result: p.result, top: PLACE.chainTop[u], measure: measure });
    } else if (slide.recipe === 'T11') {
      steps = R.T11({ said: p.said, saidBy: p.saidBy, truth: p.truth, truthBy: p.truthBy, top: PLACE.chainTop[u], measure: measure });
    } else if (slide.recipe === 'T12') {
      // as T02's grid: the people from gridTop, the label (ACCENT, with the recoloured ones) above the bottom quarter
      var lab = labelLines(p.label), t12 = R.T12({ n: p.n, k: p.k, places: spread(p.n, Math.ceil(p.k - 1e-9)), top: PLACE.gridTop[u], height: peopleHeight(u, p.label) });
      bg = bg.concat(t12.background); steps = t12.steps;
      steps[1] = steps[1].concat(labelAt(lab, { color: K.ACCENT }));
    } else if (slide.recipe === 'T10') {
      steps = R.T10({ times: p.times, labels: p.labels, per: p.per, top: PLACE.chainTop[u] + R.TIMELINE.below });   // the first label where T07's first row is
    } else if (/^T2[1-5]$/.test(slide.recipe)) {
      var y = { top: PLACE.things[u], measure: measure }; Object.keys(p).forEach(function (k) { y[k] = p[k]; });
      steps = Y[slide.recipe](y);
    } else throw new Error('no recipe ' + slide.recipe);
    return { background: bg, steps: steps };
  }

  // ---- 0.63: a picture he fills himself has no cue words. What he will probably say at each step: its name, its number ----
  function stepWords(slide, scene) {
    var p = slide.params || {}, s = function (x) { return String(x == null ? '' : x); };
    if (scene && scene.says) return scene.says;
    if (slide.recipe === 'T05') return [p.a, p.b].map(function (d) { return (d.words || []).concat([s(d.value)]); });
    if (slide.recipe === 'T07') return p.rows.map(function (r) { return [r]; });
    if (slide.recipe === 'T08') return [[s(p.formula)], [s(p.result)]];
    if (slide.recipe === 'T10') return p.labels.map(function (l, i) { return [l, s(p.times[i])]; });
    if (slide.recipe === 'T11') return [[s(p.said), s(p.saidBy)], [s(p.truth), s(p.truthBy)]];
    if (/^T2[1245]$/.test(slide.recipe)) return (/^T2[45]$/.test(slide.recipe) ? [] : [[Y.titleOf(s(p.from || p.holder))]]).concat(p.things.map(function (t) { return [t.label || Y.titleOf(t.thing)]; }));
    if (slide.recipe === 'T23') return [[Y.titleOf(s(p.from))], [s(p.n)], [Y.titleOf(s(p.holder))]];
    if (slide.recipe === 'T12') return [[s(p.n)], [s(p.k), s(p.label)]];
    return [[s(p.label), s(p.k), s(p.n)]];
  }
  var SPOKEN = {}, SMALL = /^(?:the|and|for|with|from|that|this|than|are|was|were|has|have|you|your|not|only|about|nie|jest|dla|oraz|lub)$/;
  'zero one two three four five six seven eight nine ten eleven twelve'.split(' ').forEach(function (w, i) { SPOKEN[w] = i; });
  'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć'.split(' ').forEach(function (w, i) { SPOKEN[w] = i; });
  'twenty thirty forty fifty sixty seventy eighty ninety hundred'.split(' ').forEach(function (w, i) { SPOKEN[w] = 20 + 10 * i; });
  'dwadzieścia trzydzieści czterdzieści pięćdziesiąt sześćdziesiąt siedemdziesiąt osiemdziesiąt dziewięćdziesiąt sto'.split(' ').forEach(function (w, i) { SPOKEN[w] = 20 + 10 * i; });
  // His text cut into one piece a step, each beginning where that step's name is said (or its number, when it stands just
  // before the name or there is no name); steps he does not name share the words between. The pieces together are his text, so
  // Maker finds each step at its first words (Slides.starts), or by its letters. Fewer words than steps: the names.
  function pieces(said, list) {
    var text = String(said || ''), n = list.length, toks = [], m, re = /\S+/g, at = [], prev = -1, k, i;
    while ((m = re.exec(text))) {
      var w = words(m[0]), num = numbersOf(m[0]);
      if (w.length) toks.push({ at: m.index, w: w[0], v: num.length ? num[0].readings.map(function (r) { return r.value; }) : SPOKEN[w[0]] !== undefined ? [SPOKEN[w[0]]] : [] });
    }
    if (toks.length < n) return list.map(function (c) { return c.filter(function (x) { return x; })[0] || ''; });
    function find(ok) { for (var j = prev + 1; j < toks.length; j++) if (ok(toks[j])) return j; return -1; }
    list.forEach(function (cands, step) {
      var name = -1, number = -1;
      cands.forEach(function (c) {
        numbersOf(c).forEach(function (q) { var j = find(function (t) { return t.v.some(function (v) { return q.readings.some(function (r) { return near(v, r.value); }); }); }); if (j >= 0 && (number < 0 || j < number)) number = j; });
        var w = words(c).filter(function (x) { return !/^\d/.test(x) && x.length > 1 && !SMALL.test(x); })[0]; if (!w) return;
        var stem = w.slice(0, w.length > 4 ? Math.max(4, w.length - 2) : w.length), j2 = find(function (t) { return t.w.indexOf(stem) === 0; });
        if (j2 >= 0 && (name < 0 || j2 < name)) name = j2;
      });
      var j = name < 0 ? number : number >= 0 && number < name && name - number <= 4 ? number : name;
      if (j >= 0) prev = j;
      at.push(step ? j : 0);
    });
    for (k = 1; k < n; k++) if (at[k] < 0) {
      for (i = k; i < n && at[i] < 0; i++);
      var from = at[k - 1], to = i < n ? at[i] : toks.length;
      for (var q = k; q < i; q++) at[q] = Math.round(from + (to - from) * (q - k + 1) / (i - k + 1));
    }
    for (k = 1; k < n; k++) at[k] = Math.max(at[k], at[k - 1] + 1);
    for (k = n - 1; k > 0; k--) at[k] = Math.min(at[k], toks.length - (n - k));
    return at.map(function (a, k2) { return text.slice(k2 ? toks[a].at : 0, k2 + 1 < n ? toks[at[k2 + 1]].at : text.length).trim(); });
  }

  // ---- checks on the drawn picture ----
  function overlaps(scene, measure) {
    var all = [], out = [];
    [].concat.apply((scene.background || []).slice(), scene.steps).forEach(function (s) { if (s.t === 'text' || s.t === 'dots' || s.t === 'people') all.push(s); });
    for (var i = 0; i < all.length; i++) for (var j = i + 1; j < all.length; j++) {
      var a = all[i], b = all[j];
      if (a.t !== 'text' && b.t !== 'text') continue;
      if ((a.over && b.t === 'dots') || (b.over && a.t === 'dots')) continue;   // 0.63: a bubble's name beside other bubbles (plots.js has looked for the freest place)
      var A = K.bounds(a, measure), B = K.bounds(b, measure);
      if (Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > SLACK && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > SLACK) {
        var name = function (s) { return s.t === 'text' ? '"' + s.s + '"' : 'the ' + s.t; };
        out.push(name(a) + ' and ' + name(b) + ' overlap.');
      }
    }
    return out;
  }
  function moving(scene) {
    var out = [];
    scene.steps.forEach(function (st, k) {
      var seen = {}, n = 0;
      st.forEach(function (s, i) { var g = s.group ? 'g:' + s.group : 'i:' + i; if (!seen[g]) { seen[g] = 1; n++; } });
      if (n > MAX_MOVING) out.push('Step ' + (k + 1) + ': ' + n + ' things move at once (at most ' + MAX_MOVING + ').');
    });
    return out;
  }
  // ---- 0.73: the words of a picture of things are his: each word of a title or a name stands somewhere in his script, in
  // any form ("connected" for "connect"); small words, numbers (checked on their own) and "no" are free. ----
  var FREE = /^(?:a|an|the|and|or|of|to|in|on|at|by|it|is|i|my|no|not|non|without|your|for|with|from|are|nie|bez|nic|i|w|z|ze|na|do|o|jest|to|dla|od)$/;
  function notHis(text, script) {
    var his = words(script);
    return words(text).filter(function (w) {
      if (FREE.test(w) || /^\d+$/.test(w)) return false;
      var stem = w.slice(0, w.length > 4 ? Math.max(4, w.length - 2) : w.length);
      return !his.some(function (h) { return h.indexOf(stem) === 0 || (h.length > 3 && w.indexOf(h) === 0); });
    });
  }
  // A name as he writes it: a word he capitalizes inside a sentence ("Lantern") is never small on the slide.
  function hisCase(text, script) {
    var names = {}, m, re = /[^.!?:\s\n"„“]\s+["„“]?(\p{Lu}[\p{L}\p{N}]*(?:-\p{Lu}[\p{L}\p{N}]*)*)/gu, s = String(script || '');
    while ((m = re.exec(s))) { names[m[1].toLowerCase()] = m[1]; re.lastIndex = m.index + m[0].length - 1; }
    Object.keys(names).forEach(function (k) { if (new RegExp('(?<![\\p{L}\\p{N}])' + k + '(?![\\p{L}\\p{N}])', 'u').test(s)) delete names[k]; });   // he also writes it small ("Internet", "internet")
    return String(text).replace(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu, function (w) { return w === w.toLowerCase() && names[w] || w; });
  }
  function capital(t) { return t.replace(/^(\p{Ll})/u, function (c) { return c.toUpperCase(); }); }
  function spokenValues(text) { return words(text).filter(function (w) { return SPOKEN[w] > 1; }).map(function (w) { return SPOKEN[w]; }); }   // "twelve" is his 12
  // The params of T21-T24 from Gemini's fields, or null; what is wrong goes to problems.
  // 0.77: "mild day: 2 to 4" -> "... 2 to 4 centimetres": numbers alone take the word that follows them in his text.
  function withUnit(label, said) {
    var value = label.replace(/^[^:]*:\s*/, ''), num = /^(?:(?:by|from|up to|od|o|do)\s+)?\d[\d.,]*(?:\s*(?:to|or|do|lub|-|–)\s*\d[\d.,]*)?$/i.test(value); if (!num || /^(?:1[0-9]|20)\d\d$/.test(value)) return label;   // a year has no unit
    var at = value.replace(/^[^\d]+/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    var m = new RegExp('(?<![\\d.,])' + at + '\\s+(\\p{L}{2,})', 'iu').exec(said);
    return m && !/^(?:and|or|but|to|in|of|on|at|by|for|from|is|was|are|were|it|the|oraz|lub|ale|do|na|od|jest|then|as|than|more|times)$/i.test(m[1]) ? label + ' ' + m[1] : label;
  }
  function thingsOf(recipe, spec, said, problems) {
    var bad = problems.length, p = {}, draws = function (n, what, list) { n = String(n || '').trim(); if ((list || Y.NAMES).indexOf(n) < 0) problems.push(recipe + ': ' + what + ' "' + n + '" is not one of the drawings' + (list ? ' it can be (' + list.join(', ') + ')' : '') + '.'); return n; };
    if (recipe === 'T21') { p.from = draws(spec.from, 'the first end'); p.to = draws(spec.to, 'the other end'); }
    if (recipe === 'T22') p.holder = draws(spec.holder, 'the place', Y.HOLDERS);
    if (recipe === 'T23') {
      p.from = draws(spec.from, 'the thing'); p.holder = draws(spec.holder, 'the place');
      var cue = ((Array.isArray(spec.steps) ? spec.steps : [])[1] || {}).cue, of = [spec.parts, spec.n, cue].map(function (x) { var q = numbersOf(x); return q.length === 1 ? q[0].readings[0].value : words(x).map(function (w) { return SPOKEN[w]; }).filter(function (v) { return v > 1; })[0]; });
      var n = of.filter(function (v) { return v !== undefined; })[0];   // left out (seen live): the number he says at the step that shows them
      if (!Number.isInteger(n) || n < 2 || n > Y.MOST.parts) problems.push('T23 shows 2 to ' + Y.MOST.parts + ' parts, not "' + String(spec.parts || spec.n || '') + '".');
      else if (saidValues(said).concat(spokenValues(said)).indexOf(n) < 0) problems.push('"' + n + '" is not in your text.');
      p.n = n;
    } else {
      var most = recipe === 'T21' ? Y.MOST.ways : recipe === 'T22' ? Y.MOST.into : Y.MOST.chain, least = recipe === 'T24' || recipe === 'T25' ? 2 : 1, list = Array.isArray(spec.things) ? spec.things : [];
      if (list.length < least || list.length > most) problems.push(recipe + ' shows ' + least + ' to ' + most + ' things, the answer has ' + list.length + '.');
      p.things = list.map(function (t, i) { t = t || {}; var o = { thing: draws(t.thing, 'thing ' + (i + 1)), label: hisCase(String(t.label || '').trim(), said) }; if (recipe === 'T24' || recipe === 'T25') o.label = withUnit(capital(o.label), said); if (t.off === true) o.off = true; return o; });
      if (p.things.some(function (t) { return !t.label; })) problems.push(recipe + ': every thing needs its words.');
      if (p.things.length && p.things.every(function (t) { return t.off; })) problems.push(recipe + ': everything is crossed out.');
    }
    return problems.length > bad ? null : p;
  }
  // Everything wrong with a slide's picture, in words ([] = may be drawn).
  function check(slide, measure) {
    var scene;
    try { scene = build(slide, measure); } catch (e) { return [String(e && e.message || e)]; }
    return untrue(slide).concat(K.problems(scene, measure), overlaps(scene, measure), moving(scene), lines(slide, scene, measure));
  }
  function lines(slide, scene, measure) { return /^T2/.test(slide.recipe) ? Y.crossed(scene, measure) : []; }

  // ---- Gemini's spec for one section -> {slide, scene, problems}; slide null when there is nothing to accept ----
  // ---- 0.76: a share says what it is, and the clock goes on past midnight (his slide 6) ----
  // A label of numbers and units only ("1 of 5", "11 of 45 min") does not say what the k are.
  var PLAIN = /^(?:of|in|out|every|from|the|per|na|ze?|spośród|osób|ludzi|min|minut\p{L}*|hours?|godzin\p{L}*|days?|dni|percent|procent\p{L}*|people|dots?|parts?|części)$/iu;
  function bare(t) { return !(String(t || '').match(/\p{L}{2,}/gu) || []).some(function (w) { return !PLAIN.test(w); }); }
  // Lines of at most w units; "12 000" stays on one line.
  function wrapped(t, w, measure) { return K.wrap(t.replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1\ue000'), w, K.MIN_FONT, measure).map(function (l) { return l.replace(/\ue000/g, ' '); }); }
  // The label in at most two lines; a bare one is replaced by the idea, the sentence he reads on the card. null = nothing says it.
  function shareLabel(label, idea, k, measure) {
    var two = function (t) { var l = [].concat.apply([], String(t).split('\n').map(function (x) { return wrapped(x.trim(), 2 * K.SIDE - 0.2, measure); })); return l.length <= 2 && l.every(function (x) { return K.fits(x, K.MIN_FONT, measure) <= 2 * K.SIDE - 0.2; }) ? l.join('\n') : null; };
    if (!bare(label)) return two(label) || label;
    idea = String(idea || '').trim().replace(/\.$/, '');
    if (bare(idea) || (idea.match(/\p{L}+/gu) || []).length < 3) return null;
    var has = numbersOf(idea).some(function (q) { return q.readings.some(function (r) { return near(r.value, k); }); });
    return two(has || !label ? idea : label + '\n' + idea) || (has || !label ? null : two(idea));
  }
  // "3 p.m.", "3:30 am", "15:00" -> {text, hour: 15}; null: no clock time at the start of the text.
  var CLOCK = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*([ap])\\.?\\s?m(?![\\p{L}])\\.?|(\\d{1,2}):(\\d{2})(?!\\d)';
  function hourOf(m) { return m[3] ? Number(m[1]) % 12 + (/p/i.test(m[3]) ? 12 : 0) + Number(m[2] || 0) / 60 : Number(m[4]) + Number(m[5]) / 60; }
  function clock(t) { var m = new RegExp('^\\s*(?:' + CLOCK + ')', 'iu').exec(String(t || '')); return m ? { text: m[0].trim(), hour: hourOf(m) } : null; }
  function clocksIn(t) { var re = new RegExp('(?<![\\p{L}\\p{N}.,:])(?:' + CLOCK + ')', 'giu'), out = [], m; while ((m = re.exec(String(t || '')))) out.push(hourOf(m)); return out; }
  // T10 by the clock: {times: hours going on past midnight, labels: the time, his words under it}; null = not all are clock times.
  function byClock(times, labels, said, problems) {
    var his = clocksIn(said), c = times.map(function (t, i) { return clock(t) || clock(labels[i]); });
    if (!c.length || labels.length !== c.length || c.some(function (x) { return !x; })) return null;
    c.forEach(function (x) { if (!his.some(function (h) { return near(h, x.hour); })) problems.push('"' + x.text + '" is not in your text.'); });
    var at = []; c.forEach(function (x, i) { at.push(i && x.hour <= at[i - 1] % 24 ? x.hour + 24 * (Math.floor(at[i - 1] / 24) + 1) : x.hour + (i ? 24 * Math.floor(at[i - 1] / 24) : 0)); });
    return { times: at, labels: labels.map(function (l, i) { var own = clock(l), rest = own ? l.slice(l.indexOf(own.text) + own.text.length) : l; return c[i].text + '\n' + rest.replace(/^[\s:,\u2013-]+/, ''); }) };
  }
  // A time's label in lines: what is too long for one goes under its time.
  function timeLines(l, measure, split) {
    var w = K.SIDE - R.TIMELINE.textX - 0.1; if (!split && K.fits(l, K.MIN_FONT, measure) <= w && l.indexOf('\n') < 0) return l;
    var m = l.indexOf('\n') >= 0 ? [0, l.split('\n')[0], l.split('\n').slice(1).join(' ')] : /^(.*?\d\S*)\s+(.+)$/.exec(l);
    return m ? [m[1]].concat(m[2] ? wrapped(m[2], w, measure) : []).join('\n') : l;
  }

  function strs(a) { return Array.isArray(a) ? a.map(function (x) { return String(x == null ? '' : x); }) : []; }
  // said = his words of this section (cue words come from it); script (0.51, his yes) = the whole film's text, where the
  // numbers may come from; without it, only this section's numbers.
  function proposal(spec, said, measure, script) {
    var cueText = said;
    if (script) said = String(said || '') + '\n' + script;
    spec = spec || {};
    var recipe = String(spec.recipe || '').trim(), problems = [];
    if (!recipe || recipe === 'none') return { none: true, slide: null, scene: null, problems: ['Gemini found no picture for this section' + (spec.why ? ' (' + spec.why + ')' : '') + '; it keeps its simple slide.'] };
    if (RECIPE_NAMES.indexOf(recipe) < 0) return { slide: null, scene: null, problems: ['The recipe "' + recipe + '" is not one of ' + RECIPE_NAMES.join(', ') + '.'] };
    var c = compute(spec.numbers, said), values = c.values, params = null, texts = [];
    problems = problems.concat(c.problems);
    var title = String(spec.title || '').trim(), things = /^T2/.test(recipe);
    if (things && notHis(title, said).length) title = '';   // a title is no must: his words, or none
    if (things) title = capital(hisCase(title, said));
    if (title) texts.push(title);
    // 0.74: the quick model often leaves out the step of the two ends (or of the place): it is there from the section's first word.
    if (/^T2[12]$/.test(recipe) && Array.isArray(spec.steps) && Array.isArray(spec.things) && spec.steps.length && spec.steps.length === spec.things.length) {
      var open = (/[\p{L}\p{N}][\p{L}\p{N}'’-]*/u.exec(String(cueText || '')) || [''])[0], cue0 = String((spec.steps[0] || {}).cue || '').trim();
      if (open && cue0.toLowerCase().indexOf(open.toLowerCase()) !== 0) { var more = {}; Object.keys(spec).forEach(function (k) { more[k] = spec[k]; }); more.steps = [{ cue: open, show: '' }].concat(spec.steps); spec = more; }
    }
    if (recipe === 'T02' && Array.isArray(spec.steps) && spec.steps.length > 1) { var first = {}; Object.keys(spec).forEach(function (k) { first[k] = spec[k]; }); first.steps = spec.steps.slice(0, 1); spec = first; }   // 0.77: the dots come at once; a second step has nothing to show
    var bad = problems.length;
    if (recipe === 'T02') {
      var n = resolve(spec.n, values, said, 'n', problems), k = resolve(spec.k, values, said, 'k', problems), label = String(spec.label || '').trim();
      if (n !== null && k !== null) {
        if (!Number.isInteger(n) || !Number.isInteger(k) || n < 1 || k < 0) problems.push('n and k are whole numbers of people (n ' + n + ', k ' + k + ').');
        else if (k > n) problems.push('k (' + k + ') is more than n (' + n + ').');
        else if (n > MAX_DOTS) problems.push('n is ' + n + ': at most 10,000 dots (one dot a person).');
      }
      if (n !== null && k !== null) {
        var says = shareLabel(label, spec.idea, k, measure);
        if (says === null) problems.push('It does not say what the ' + k + ' of ' + n + ' are.'); else label = says;
      }
      if (label) texts.push(label);
      params = { n: n, k: k, label: label, spread: !!spec.spread };
    } else if (recipe === 'T05') {
      var a = resolve(spec.a_value, values, said, 'A', problems), b = resolve(spec.b_value, values, said, 'B', problems);
      var lo = numbersOf(spec.scale_low)[0], hi = numbersOf(spec.scale_high)[0];
      lo = lo ? lo.readings[0].value : 0; hi = hi ? hi.readings[0].value : 100;
      var aw = strs(spec.a_words), bw = strs(spec.b_words), unit = String(spec.unit || '').trim();
      if (aw.length > 2 || bw.length > 2) problems.push('A dial has at most 2 label lines.');
      if (unit.length > 4 && aw.length < 2 && bw.length < 2) { if (aw.concat(bw).indexOf(unit) < 0) { aw = aw.concat(unit); bw = bw.concat(unit); } unit = ''; }   // 0.75: "points" stands under both dials' names
      if (unit.length > 4) problems.push('The unit "' + unit + '" is longer than 4 characters.');
      if (!(lo < hi)) problems.push('The scale runs from ' + lo + ' to ' + hi + ': its start must be below its end.');
      [['A', a], ['B', b]].forEach(function (x) { if (x[1] !== null && lo < hi && !(x[1] >= lo && x[1] <= hi)) problems.push(x[0] + ' (' + x[1] + ') is off the scale ' + lo + '..' + hi + '.'); });
      texts = texts.concat(aw, bw);
      params = { a: { value: a, words: aw.slice(0, 2) }, b: { value: b, words: bw.slice(0, 2) }, scale: [lo, hi], unit: unit };
    } else if (recipe === 'T08') {
      // the result: the name of a computed number (written here, as his text writes decimals) or text checked below
      var formula = String(spec.formula || '').trim(), result = String(spec.result || '').trim();
      if (Object.prototype.hasOwnProperty.call(values, result)) result = written(values[result], said);
      if (!formula || !result) problems.push('T08 needs a formula and a result.');
      texts = texts.concat([formula, result]);
      params = { formula: formula, result: result };
    } else if (recipe === 'T12') {
      var n12 = resolve(spec.n, values, said, 'n', problems), k12 = resolve(spec.k, values, said, 'k', problems), lab12 = String(spec.label || '').trim();
      if (n12 !== null && k12 !== null) {
        var h12 = peopleHeight(title ? 1 : 0, lab12);
        if (!Number.isInteger(n12) || n12 < 1 || k12 < 0) problems.push('n is a whole number of people and k not below 0 (n ' + n12 + ', k ' + k12 + ').');
        else if (k12 > n12) problems.push('k (' + k12 + ') is more than n (' + n12 + ').');
        else if (!R.figures(n12, h12)) problems.push('n is ' + n12 + ': at most ' + R.PEOPLE.cols * Math.floor(h12 / R.PEOPLE.py + 1e-9) + ' people as figures here (T02 shows more, as dots).');
      }
      if (k12 !== null) lab12 = shareLabel(lab12, spec.idea, k12, measure) || lab12;
      if (lab12) texts.push(lab12);
      params = { n: n12, k: k12, label: lab12 };
    } else if (recipe === 'T10') {
      var labs = strs(spec.labels).map(function (x) { return x.trim(); }), day = byClock(strs(spec.times), labs, said, problems);
      var times = day ? day.times : strs(spec.times).map(function (x, i) { return resolve(x, values, said, 'Time ' + (i + 1), problems); });
      labs = (day ? day.labels : labs).map(function (l) { return timeLines(l, measure); });
      if (labs.some(function (l) { return l.indexOf('\n') >= 0; })) labs = labs.map(function (l) { return timeLines(l, measure, true); });   // one in lines: all
      if (!times.length) problems.push('T10 needs at least one time.');
      else if (labs.length !== times.length || labs.some(function (x) { return !x; })) problems.push('T10 needs one label a time (' + times.length + ' times, ' + labs.length + ' labels).');
      else if (times.every(function (x) { return x !== null; }) && times.some(function (x, i) { return i && !(x > times[i - 1]); })) problems.push('The times must rise (' + times.join(', ') + ').');
      texts = texts.concat(labs);
      params = { times: times, labels: labs };
      // Too far apart for the frame, and every label says its time: in equal steps, as the library's Dates.
      var high = K.rowStep() * Math.max.apply(null, labs.map(function (l) { return l.split('\n').length; }).concat(1)), room = PLACE.chainTop[title ? 1 : 0] - K.BOTTOM - high, near2 = Infinity;
      times.forEach(function (x, i) { if (i) near2 = Math.min(near2, x - times[i - 1]); });
      if (times.length > 2 && near2 > 0 && (times[times.length - 1] - times[0]) * high / near2 > room && labs.every(function (l) { return /\d/.test(l); }))
        params = { times: times.map(function (_, i) { return i; }), labels: labs, per: Math.min(Math.max(2.4, high + 0.7), room / (times.length - 1)) };
      if (times.length === 2 && times[1] > times[0]) params.per = Math.max(3, K.rowStep() * Math.max.apply(null, labs.map(function (l) { return l.split('\n').length; })) + 0.8) / (times[1] - times[0]);   // two events: far enough apart to be seen as a line
    } else if (recipe === 'T11') {
      var t11 = ['said', 'said_by', 'truth', 'truth_by'].map(function (f) { return String(spec[f] || '').trim(); });
      if (!t11[0] || !t11[2]) problems.push('T11 needs what is said and the truth.');
      texts = texts.concat(t11.filter(function (x) { return x; }));
      params = { said: t11[0], saidBy: t11[1], truth: t11[2], truthBy: t11[3] };
    } else if (things) {
      params = thingsOf(recipe, spec, said, problems);
      texts = texts.concat((params && params.things || []).map(function (t) { return t.label; }));
      texts.forEach(function (t) { var w = notHis(t, said); if (w.length) problems.push('"' + w.join(' ') + '" in "' + t + '" is not one of your words.'); });
      if (!params) bad = -1;   // nothing to draw
    } else {
      var rows = strs(spec.rows).map(function (r) { return r.trim(); }).filter(function (r) { return r; });
      if (!rows.length) problems.push('T07 needs at least one row.');
      texts = texts.concat(rows);
      params = { rows: rows };
    }
    var blocked = (things ? bad < 0 : problems.length > bad) || c.problems.length > 0;   // the params could not be read: nothing to draw
    var known = saidValues(said).concat(Object.keys(values).map(function (k2) { return values[k2]; }), things ? spokenValues(said) : []);
    texts.forEach(function (t) { strangeNumbers(t, known).forEach(function (x) { problems.push('"' + x + '" on the slide is not in your text and not computed.'); }); });
    var steps = Array.isArray(spec.steps) ? spec.steps : [], cues = steps.map(function (s) { return String(s && s.cue || '').trim(); });
    var slide = { kind: 'scene', idea: String(spec.idea || '').trim(), recipe: recipe, title: title, params: params, cues: cues,
      shows: steps.map(function (s) { return String(s && s.show || '').trim(); }) };
    if (blocked) return { slide: null, scene: null, problems: problems.concat(cueProblems(cues, cueText)) };
    var need = RECIPES[recipe].steps(params);
    if (cues.length !== need) problems.push(recipe + ' has ' + need + (need === 1 ? ' step' : ' steps') + ', the answer ' + cues.length + '.');
    problems = problems.concat(cueProblems(cues, cueText));
    var scene;
    try { scene = build(slide, measure); } catch (e) { return { slide: null, scene: null, problems: problems.concat(String(e && e.message || e)) }; }   // 0.73: names too long to be placed
    problems = problems.concat(untrue(slide), K.problems(scene, measure), overlaps(scene, measure), moving(scene), lines(slide, scene, measure));
    return { slide: slide, scene: scene, problems: problems };
  }

  var api = { MAX_DOTS: MAX_DOTS, MAX_MOVING: MAX_MOVING, FORMULAS: FORMULAS, RECIPES: RECIPES, RECIPE_NAMES: RECIPE_NAMES,
    readings: readings, numbersOf: numbersOf, compute: compute, cueProblems: cueProblems, untrue: untrue, notHis: notHis, hisCase: hisCase, build: build, overlaps: overlaps,
    moving: moving, check: check, proposal: proposal, spread: spread, PLOTS: PLOTS, SCHEMES: SCHEMES, stepWords: stepWords, pieces: pieces, result: result, writeResult: writeResult };
  if (node) module.exports = api; else root.QFScene = api;
})(this);
