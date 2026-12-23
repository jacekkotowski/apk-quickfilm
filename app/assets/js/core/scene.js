// A scene slide (0.40, slides plan 2026-12-20 §2-3): Gemini reads a section and answers a scene spec in a closed
// vocabulary (prompts/scene.md: the idea, a recipe of js/core/recipes.js, its params, one cue word a step, the numbers
// as formulas); this file checks it by rules before he may accept it, and turns an accepted one into kit shapes.
// Checks: the recipe is one of RECIPES; every number on the slide is in his text or computed here from FORMULAS; every
// cue word is in his narration, in order; what a formula makes is what the slide says (0.56, untrue); the frame rules (kit.problems), nothing overlapping, at most 3 things moving
// a step. Gemini writes no code and no number of its own. layout needs no DOM (node: require).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var K = node ? require('./kit.js') : root.QFKit, R = node ? require('./recipes.js') : root.QFRecipes;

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
    var toks = numbersOf(t);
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
  function valuesOf(text) {
    var t = String(text).replace(/[€$£]|zł/g, ' ').replace(/[×·*]/g, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-')
      .replace(/(\d|%|\))\s*x\s*(?=[\d(])/g, '$1*').replace(/([\d%)])\s*(?:of|z|ze)\s+(?=[\d(])/gi, '$1*').replace(/(\d)\s+(?:in|na)\s+(?=\d)/gi, '$1/');
    var toks = [], sets = [[]], m;
    while ((t = t.trim())) {
      if ((m = NUMAT.exec(t))) {
        toks.push({ num: sets[0].length }); var rs = readings(m[0]), next = [];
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
    T10: { name: 'a sequence in time', steps: function (p) { return p.times.length; } }
  };
  var RECIPE_NAMES = Object.keys(RECIPES);
  // Under a title the picture starts lower; T02's grid leaves room for its label above the bottom quarter.
  var PLACE = { gridTop: [6.8, 5.6], gridBottom: [-3.8, -2.8], label: -3.55, chainTop: [6.2, 4.9] };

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

  function peopleHeight(u, label) { return PLACE.gridTop[u] - PLACE.gridBottom[label ? 1 : 0]; }
  function build(slide, measure) {
    var p = slide.params || {}, title = String(slide.title || '').trim(), bg = [], steps, u = title ? 1 : 0;
    if (title) bg.push(K.title(title, measure));
    if (slide.recipe === 'T02') {
      var label = String(p.label || '').trim(), top = PLACE.gridTop[u], height = top - PLACE.gridBottom[label ? 1 : 0];
      // Over 400 dots a case is drawn a pitch wide: the grid leaves half a pitch free at each side for it (0.45, it stuck out).
      var big = p.n > 400, g = K.pitchFor(p.n, 2 * K.SIDE, height), w = big ? 2 * K.SIDE - g.pitch : 2 * K.SIDE;
      if (big) g = K.pitchFor(p.n, w, height);
      steps = R.T02({ n: p.n, k: p.k, top: top, width: w, height: height, cases: p.spread ? spread(p.n, p.k) : null, caseDot: big ? g.pitch : null });
      if (label) steps[0].push(K.text(label, 0, PLACE.label));
    } else if (slide.recipe === 'T05') {
      var dec = Number.isInteger(p.a.value) && Number.isInteger(p.b.value) ? 0 : 1;
      steps = R.T05({ a: p.a, b: p.b, scale: p.scale, unit: p.unit || '', decimals: dec, measure: measure });
    } else if (slide.recipe === 'T07') {
      steps = R.T07({ rows: p.rows, top: PLACE.chainTop[u] });
    } else if (slide.recipe === 'T08') {
      steps = R.T08({ formula: p.formula, result: p.result, top: PLACE.chainTop[u], measure: measure });
    } else if (slide.recipe === 'T11') {
      steps = R.T11({ said: p.said, saidBy: p.saidBy, truth: p.truth, truthBy: p.truthBy, top: PLACE.chainTop[u], measure: measure });
    } else if (slide.recipe === 'T12') {
      // as T02's grid: the people from gridTop, the label (ACCENT, with the recoloured ones) above the bottom quarter
      var lab = String(p.label || '').trim(), t12 = R.T12({ n: p.n, k: p.k, places: spread(p.n, Math.ceil(p.k - 1e-9)), top: PLACE.gridTop[u], height: peopleHeight(u, lab) });
      bg = bg.concat(t12.background); steps = t12.steps;
      if (lab) steps[1].push(K.text(lab, 0, PLACE.label, { color: K.ACCENT }));
    } else if (slide.recipe === 'T10') {
      steps = R.T10({ times: p.times, labels: p.labels, top: PLACE.chainTop[u] + R.TIMELINE.below });   // the first label where T07's first row is
    } else throw new Error('no recipe ' + slide.recipe);
    return { background: bg, steps: steps };
  }

  // ---- checks on the drawn picture ----
  function overlaps(scene, measure) {
    var all = [], out = [];
    [].concat.apply((scene.background || []).slice(), scene.steps).forEach(function (s) { if (s.t === 'text' || s.t === 'dots' || s.t === 'people') all.push(s); });
    for (var i = 0; i < all.length; i++) for (var j = i + 1; j < all.length; j++) {
      var a = all[i], b = all[j];
      if (a.t !== 'text' && b.t !== 'text') continue;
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
  // Everything wrong with a slide's picture, in words ([] = may be drawn).
  function check(slide, measure) {
    var scene;
    try { scene = build(slide, measure); } catch (e) { return [String(e && e.message || e)]; }
    return untrue(slide).concat(K.problems(scene, measure), overlaps(scene, measure), moving(scene));
  }

  // ---- Gemini's spec for one section -> {slide, scene, problems}; slide null when there is nothing to accept ----
  function strs(a) { return Array.isArray(a) ? a.map(function (x) { return String(x == null ? '' : x); }) : []; }
  // said = his words of this section (cue words come from it); script (0.51, his yes) = the whole film's text, where the
  // numbers may come from; without it, only this section's numbers.
  function proposal(spec, said, measure, script) {
    var cueText = said;
    if (script) said = String(said || '') + '\n' + script;
    spec = spec || {};
    var recipe = String(spec.recipe || '').trim(), problems = [];
    if (!recipe || recipe === 'none') return { slide: null, scene: null, problems: ['Gemini found no picture for this section' + (spec.why ? ' (' + spec.why + ')' : '') + '; it keeps its simple slide.'] };
    if (RECIPE_NAMES.indexOf(recipe) < 0) return { slide: null, scene: null, problems: ['The recipe "' + recipe + '" is not one of ' + RECIPE_NAMES.join(', ') + '.'] };
    var c = compute(spec.numbers, said), values = c.values, params = null, texts = [];
    problems = problems.concat(c.problems);
    var title = String(spec.title || '').trim();
    if (title) texts.push(title);
    var bad = problems.length;
    if (recipe === 'T02') {
      var n = resolve(spec.n, values, said, 'n', problems), k = resolve(spec.k, values, said, 'k', problems), label = String(spec.label || '').trim();
      if (n !== null && k !== null) {
        if (!Number.isInteger(n) || !Number.isInteger(k) || n < 1 || k < 0) problems.push('n and k are whole numbers of people (n ' + n + ', k ' + k + ').');
        else if (k > n) problems.push('k (' + k + ') is more than n (' + n + ').');
        else if (n > MAX_DOTS) problems.push('n is ' + n + ': at most 10,000 dots (one dot a person).');
      }
      if (label) texts.push(label);
      params = { n: n, k: k, label: label, spread: !!spec.spread };
    } else if (recipe === 'T05') {
      var a = resolve(spec.a_value, values, said, 'A', problems), b = resolve(spec.b_value, values, said, 'B', problems);
      var lo = numbersOf(spec.scale_low)[0], hi = numbersOf(spec.scale_high)[0];
      lo = lo ? lo.readings[0].value : 0; hi = hi ? hi.readings[0].value : 100;
      var aw = strs(spec.a_words), bw = strs(spec.b_words), unit = String(spec.unit || '').trim();
      if (aw.length > 2 || bw.length > 2) problems.push('A dial has at most 2 label lines.');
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
      if (lab12) texts.push(lab12);
      params = { n: n12, k: k12, label: lab12 };
    } else if (recipe === 'T10') {
      var times = strs(spec.times).map(function (x, i) { return resolve(x, values, said, 'Time ' + (i + 1), problems); });
      var labs = strs(spec.labels).map(function (x) { return x.trim(); });
      if (!times.length) problems.push('T10 needs at least one time.');
      else if (labs.length !== times.length || labs.some(function (x) { return !x; })) problems.push('T10 needs one label a time (' + times.length + ' times, ' + labs.length + ' labels).');
      else if (times.every(function (x) { return x !== null; }) && times.some(function (x, i) { return i && !(x > times[i - 1]); })) problems.push('T10: the times must rise (' + times.join(', ') + ').');
      texts = texts.concat(labs);
      params = { times: times, labels: labs };
    } else if (recipe === 'T11') {
      var t11 = ['said', 'said_by', 'truth', 'truth_by'].map(function (f) { return String(spec[f] || '').trim(); });
      if (!t11[0] || !t11[2]) problems.push('T11 needs what is said and the truth.');
      texts = texts.concat(t11.filter(function (x) { return x; }));
      params = { said: t11[0], saidBy: t11[1], truth: t11[2], truthBy: t11[3] };
    } else {
      var rows = strs(spec.rows).map(function (r) { return r.trim(); }).filter(function (r) { return r; });
      if (!rows.length) problems.push('T07 needs at least one row.');
      texts = texts.concat(rows);
      params = { rows: rows };
    }
    var blocked = problems.length > bad || c.problems.length > 0;   // the params could not be read: nothing to draw
    var known = saidValues(said).concat(Object.keys(values).map(function (k2) { return values[k2]; }));
    texts.forEach(function (t) { strangeNumbers(t, known).forEach(function (x) { problems.push('"' + x + '" on the slide is not in your text and not computed.'); }); });
    var steps = Array.isArray(spec.steps) ? spec.steps : [], cues = steps.map(function (s) { return String(s && s.cue || '').trim(); });
    var slide = { kind: 'scene', idea: String(spec.idea || '').trim(), recipe: recipe, title: title, params: params, cues: cues,
      shows: steps.map(function (s) { return String(s && s.show || '').trim(); }) };
    if (blocked) return { slide: null, scene: null, problems: problems.concat(cueProblems(cues, cueText)) };
    var need = RECIPES[recipe].steps(params);
    if (cues.length !== need) problems.push(recipe + ' has ' + need + (need === 1 ? ' step' : ' steps') + ', the answer ' + cues.length + '.');
    problems = problems.concat(cueProblems(cues, cueText));
    var scene = build(slide, measure);
    problems = problems.concat(untrue(slide), K.problems(scene, measure), overlaps(scene, measure), moving(scene));
    return { slide: slide, scene: scene, problems: problems };
  }

  var api = { MAX_DOTS: MAX_DOTS, MAX_MOVING: MAX_MOVING, FORMULAS: FORMULAS, RECIPES: RECIPES, RECIPE_NAMES: RECIPE_NAMES,
    readings: readings, numbersOf: numbersOf, compute: compute, cueProblems: cueProblems, untrue: untrue, build: build, overlaps: overlaps,
    moving: moving, check: check, proposal: proposal, spread: spread };
  if (node) module.exports = api; else root.QFScene = api;
})(this);
