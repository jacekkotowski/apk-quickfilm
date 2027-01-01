// 0.63: the library of pictures, his "manim style of predefined codes ... only to fill". One entry a picture: its shelf, its
// name, its blanks with an example, and how the filled form becomes a slide the film can draw (film.js section.slide with
// form = {pic, v}, so it opens again). Rules: every number is his or worked out here; an empty blank is asked for, never
// filled with the example's value (only code shows the example's names: they change nothing that is true); a picture that
// would be false or does not fit is refused in one plain sentence. fits(text): what suits his text, with his own numbers.
// put: what a tap on one of his words does. No DOM: the sheet is js/screens/pictures.js. Runs in node too (library_test.js).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var F = node ? require('./film.js') : root.QFFilm, N = node ? require('./counted.js') : root.QFCounted, K = node ? require('./kit.js') : root.QFKit;
  var P = node ? require('./plots.js') : root.QFPlots, Q = node ? require('./scene.js') : root.QFScene, X = node ? require('./schemes.js') : root.QFSchemes, C = node ? require('./codes.js') : root.QFCodes, Y = node ? require('./things.js') : root.QFThings;

  var SHELVES = [{ id: 'plots', name: 'Plots' }, { id: 'numbers', name: 'Numbers' }, { id: 'tests', name: 'Tests' }, { id: 'map', name: 'Map' }, { id: 'words', name: 'Words' }, { id: 'symbols', name: 'Symbols' }, { id: 'code', name: 'Code' }, { id: 'photo', name: 'Photo' }];

  function s(x) { return String(x == null ? '' : x).trim(); }
  function clone(v) { return JSON.parse(JSON.stringify(v || {})); }
  function need(t, what) { var n = P.num(t); if (!n) throw new Error('"' + s(t) + '" is not a number' + (what ? ' (' + what + ')' : '') + '.'); return n; }
  function scene(recipe, title, params) { return { kind: 'scene', idea: '', recipe: recipe, title: s(title), params: params, cues: [], shows: [] }; }
  function many(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }
  function most(a) { return a.reduce(function (m, x, i) { return x > a[m] ? i : m; }, 0); }

  // 0.64: "90%" is a percent, "18" a count of people.
  function share(t, what) { var n = need(t, what); return { value: n.value, percent: /%$/.test(n.text) || /per ?cent|procent/i.test(n.text) }; }
  // An error of a cut-off, always a percent: "5", "5%", "5 percent" -> 5.
  function percent(t) { var n = need(t); if (!/^[\d.,\s]+(?:%|per ?cent|procent)?$/i.test(n.text)) throw new Error('"' + n.text + '" must be a percent, like 5%.'); return n.value; }
  function circle(v) { return v.unit === 'mils' ? 6400 : 360; }

  // ---- the pictures. parts = what he sees, in order: {say: "text with {blanks}"}, {rows: columns, min, max, star}, {area}.
  // ask: a blank's kind: text, num (one number), count (a number with its words), pick (one of `of`), list (many numbers),
  // code (lines of code), name (of a table or a column). opt: may stay empty; late: such a part comes after his words on the
  // page. eg: the example, also the placeholder. keys: signs a phone's keyboard hides, offered beside the main button. ----
  var TITLE = { say: 'Title: {title}', opt: true, late: true };
  // 0.74: a symbol's blank (kind sym) holds a drawing's name of things.js, '-' before it = crossed out. A row = a symbol and its words.
  function sym(t) { t = s(t); var off = t.charAt(0) === '-', n = off ? t.slice(1) : t; if (!Object.prototype.hasOwnProperty.call(Y.THINGS, n)) throw new Error('There is no symbol "' + n + '".'); return off ? { thing: n, off: true } : { thing: n }; }
  function symbols(v) { return full(v).map(function (x) { var o = sym(x.c[0]); o.label = s(x.c[1]); return o; }); }
  var PICS = [
    { id: 'bars', shelf: 'plots', name: 'Bars', when: 'A few things with one number each.',
      parts: [{ rows: [['name', 'text'], ['number', 'num']], min: 2, max: 11, star: true }, TITLE], ask: { title: { opt: true } },
      eg: { title: 'Points for a post', rows: [['like', '1'], ['emoji', '5'], ['comment', '30']] },
      slide: function (v, m) {
        var r = full(v), rows = r.map(function (x) { var n = need(x.c[1], x.c[0]); return { label: s(x.c[0]), value: n.value, text: n.text }; }), mark = marked(v, r, most(rows.map(function (x) { return x.value; })));
        if (rows.length <= 6) {
          var sl = scene('P01', v.title, { rows: rows, mark: mark });
          try { P.bars({ title: sl.title, rows: rows, mark: mark, measure: m }); return sl; } catch (e) { if (!/names are too long/.test(e.message)) throw e; }
        }
        if (rows.some(function (x) { return x.value < 0; })) throw new Error('Bars start at 0, so a number under 0 cannot be a bar. A curve can go under 0.');
        return { kind: 'chart', rows: rows };
      }, note: function (v, sl) { return sl.kind === 'chart' && s(v.title) ? 'So many bars, or such long names, leave no room for the title.' : ''; } },
    { id: 'many', shelf: 'plots', name: 'Many values', when: 'How values spread, and how many pass a limit.',
      parts: [{ area: 'values', name: 'All the values, a space between them' }, { say: 'How many are {side} {limit}?', opt: true }, { say: 'This limit is: {limitName}', opt: true, late: true }, TITLE, { say: 'Counted in: {axis}', opt: true, late: true }],
      ask: { values: { kind: 'list' }, side: { kind: 'pick', of: ['up to', 'over'] }, limit: { kind: 'num', opt: true }, limitName: { opt: true }, title: { opt: true }, axis: { opt: true } },
      eg: { values: '1.0 1.2 1.5 1.6 1.8 1.9 2.0 2.1 2.2 2.3 2.4 2.4 2.5 2.6 2.7 2.8 2.9 3.4 4.1 5.2', side: 'up to', limit: '3', limitName: 'a Short', title: 'My films', axis: 'minutes' },
      slide: function (v) {
        var vals = valuesIn(v.values).map(function (t) { return need(t).value; }), lim = s(v.limit) ? need(v.limit) : null;
        if (vals.length < 10) throw new Error('Many values need at least 10 numbers (now ' + vals.length + '). For fewer, take Bars.');
        return scene('P02', v.title, { values: vals, limit: lim, limitName: s(v.limitName), side: v.side === 'over' ? 'over' : 'up to', axis: s(v.axis) });
      } },
    { id: 'bubbles', shelf: 'plots', name: 'Bubbles', when: 'Two numbers for each thing, and its size.',
      parts: [{ rows: [['name', 'text'], ['across', 'num'], ['up', 'num'], ['size', 'num', true]], min: 3, max: 30, star: true }, { say: 'Across is {xName}, up is {yName}.', opt: true, late: true }, TITLE],
      ask: { xName: { opt: true }, yName: { opt: true }, title: { opt: true } },
      eg: { rows: [['Film 1', '150', '1.0', '5'], ['Film 2', '320', '2.3', '9'], ['Film 3', '510', '3.6', '21'], ['Film 4', '880', '6.3', '62']], xName: 'words', yName: 'minutes', title: 'My films' },
      need: function (v) { var r = full(v), some = r.some(function (x) { return s(x.c[3]); }); return some ? r.filter(function (x) { return !s(x.c[3]); }).map(function (x) { return 'rows.' + x.i + '.3'; }) : []; },
      slide: function (v) {
        var r = full(v), pts = r.map(function (x) { var a = need(x.c[1], x.c[0]), b = need(x.c[2], x.c[0]); return { name: s(x.c[0]), x: a.value, xText: a.text, y: b.value, yText: b.text, size: s(x.c[3]) ? need(x.c[3], x.c[0]).value : null }; });
        var by = pts.map(function (q) { return q.size == null ? q.y : q.size; });
        return scene('P03', v.title, { points: pts, mark: marked(v, r, most(by)), xName: s(v.xName), yName: s(v.yName) });
      } },
    { id: 'curve', shelf: 'plots', name: 'Curve', when: 'One thing that goes up and down over time.',
      parts: [{ rows: [['when', 'text'], ['number', 'num']], min: 3, max: 30, star: true }, TITLE], ask: { title: { opt: true } },
      eg: { title: 'People who tried it', rows: [['2019', '12%'], ['2020', '9%'], ['2021', '14%'], ['2022', '21%'], ['2023', '19%'], ['2024', '31%']] },
      slide: function (v) {
        var r = full(v), xs = r.map(function (x) { return P.num(x.c[0]); }), scaled = xs.every(function (x) { return x; });
        if (scaled) xs.forEach(function (x, i) { if (i && !(x.value > xs[i - 1].value)) throw new Error(x.text + ' comes after ' + xs[i - 1].text + ': the first column must go up.'); });
        var pts = r.map(function (x, i) { var y = need(x.c[1], x.c[0]); return { x: scaled ? xs[i].value : null, xText: s(x.c[0]), y: y.value, yText: y.text }; });
        return scene('P04', v.title, { points: pts, mark: marked(v, r, pts.length - 1) });
      } },

    { id: 'people', shelf: 'numbers', name: 'People', when: 'So many out of so many.',
      parts: [{ say: '{k} of {n} {label}' }, TITLE], ask: { k: { kind: 'num' }, n: { kind: 'num' }, label: { opt: true }, title: { opt: true } },
      eg: { k: '20', n: '1,000', label: 'women are ill', title: '' },
      slide: function (v, m) {
        var k = need(v.k), n = need(v.n), of = n.text.replace(/\D+$/, ''), own = s(v.label), both = k.text + ' of ' + of;
        if (k.value > n.value) throw new Error(k.text + ' of ' + of + ': the first number is more than the second.');
        if (!(n.value >= 1) || k.value < 0 || n.value !== Math.floor(n.value)) throw new Error('The second number counts people: a whole number, 1 or more.');
        if (n.value > Q.MAX_DOTS) throw new Error('This picture has a dot for each person, at most 10,000 (now ' + of + ').');
        // Under the people: the count and his words, on one line when they fit; an old label that holds the numbers stays.
        var label = !own ? both : own.replace(/(\d)[ ,.\u00a0](?=\d{3}(?!\d))/g, '$1').split(/[^\d.]+/).indexOf(String(n.value)) >= 0 ? own : K.fits(both + ' ' + own, K.MIN_FONT, m) <= 2 * K.SIDE ? both + ' ' + own : both + '\n' + own;
        var a = scene('T12', v.title, { n: n.value, k: k.value, label: label });
        if (!Q.check(a, m).some(function (p) { return /do not fit as figures/.test(p); })) return a;
        if (k.value !== Math.floor(k.value)) throw new Error('With so many people the first number must be whole.');
        return scene('T02', v.title, { n: n.value, k: k.value, label: label, spread: k.value / n.value < 0.05 });
      } },
    { id: 'number', shelf: 'numbers', name: 'One number', when: 'One number, very large, and what it is.', plain: true,
      parts: [{ say: '{number}' }, { say: '{caption}', opt: true }], ask: { number: { kind: 'count' }, caption: { opt: true } }, eg: { number: '1 in 20', caption: 'positive tests are true' },
      slide: function (v) { return { kind: 'number', number: s(v.number), caption: s(v.caption) }; } },
    { id: 'dials', shelf: 'numbers', name: 'Two dials', when: 'Two numbers side by side on one scale.',
      parts: [{ rows: [['number', 'num'], ['what it is', 'text']], min: 2, max: 2 }, TITLE], ask: { title: { opt: true } },
      eg: { rows: [['95%', 'the test'], ['99.8%', 'always "healthy"']], title: 'How often right?' },
      slide: function (v) {
        var d = full(v).map(function (x) { var n = need(x.c[0], x.c[1]); return { value: n.value, words: [s(x.c[1])], text: n.text }; }), lo = Math.min(d[0].value, d[1].value), hi = Math.max(d[0].value, d[1].value);
        var unit = d.map(function (q) { return /[^\d.,\s]*$/.exec(q.text)[0]; }), scale = lo >= 90 && hi <= 100 ? [90, 100] : lo >= 0 && hi <= 10 ? [0, 10] : lo >= 0 && hi <= 100 ? [0, 100] : [lo < 0 ? P.axis(lo, 0, 2).lo : 0, P.axis(0, Math.max(hi, 1), 2).hi];
        return scene('T05', v.title, { a: d[0], b: d[1], scale: scale, unit: unit[0] === unit[1] ? unit[0] : '' });
      } },
    { id: 'formula', shelf: 'numbers', name: 'Formula', when: 'The app works out the result.',
      parts: [{ say: '{formula} = {result}' }, TITLE], ask: { formula: { keys: ['×', '÷', '+', '−', '%'] }, result: { opt: true }, title: { opt: true } }, eg: { formula: '499 × 0.3%', result: '', title: 'Lost for nothing' },
      need: function (v) { return s(v.formula) && !s(v.result) && Q.result(v.formula) === null ? ['result'] : []; },
      slide: function (v) {
        var f = s(v.formula).replace(/([\d%)])\s*x\s*(?=[\d(])/g, '$1 × ');
        return scene('T08', v.title, { formula: f, result: s(v.result) || Q.writeResult(Q.result(f)) });
      } },
    { id: 'sum', shelf: 'numbers', name: 'Calculation', when: 'Line after line, an arrow between them.',
      parts: [{ rows: [['line', 'text']], min: 2, max: 7 }, TITLE], ask: { title: { opt: true } }, eg: { rows: [['499 × 0.3% ≈ 1.5'], ['healthy babies lost'], ['for 10,000 tests']], title: '' },
      slide: function (v) { return scene('T07', v.title, { rows: full(v).map(function (x) { return s(x.c[0]); }) }); } },

    // ---- 0.64: Tests and Map (js/core/schemes.js draws them; what he does not give is worked out there) ----
    { id: 'outcomes', shelf: 'tests', name: 'Four outcomes', when: 'A test on a crowd: who is found, who is alarmed.',
      parts: [{ say: 'Of {n} people {ill} are ill.' }, { say: 'The test finds {found} of the ill.' }, { say: 'False alarm: {alarms} of the healthy.' }, TITLE, { say: 'Not ill? Write {illName} and {wellName}', opt: true, late: true }],
      ask: { n: { kind: 'num' }, ill: { kind: 'num', share: true }, found: { kind: 'num', share: true }, alarms: { kind: 'num', share: true }, title: { opt: true }, illName: { opt: true }, wellName: { opt: true } },
      eg: { n: '10,000', ill: '20', found: '90%', alarms: '5%', title: 'Four outcomes', illName: 'ill', wellName: 'healthy' },
      slide: function (v, m) {
        var p = { n: need(v.n).value, ill: share(v.ill), found: share(v.found), alarms: share(v.alarms), foundText: s(v.found), alarmsText: s(v.alarms), illName: s(v.illName), wellName: s(v.wellName) };
        X.crowd(p); return scene('P05', v.title, p);
      },
      note: function (v, sl, m) {
        var c = X.crowd(sl.params), all = c.tp + c.fp, big = X.outcomes(Object.assign({ title: sl.title, measure: m }, sl.params)).larger;
        var t = !all ? 'There is no alarm at all.' : !c.tp ? 'None of the ' + many(all) + ' alarms is true.' : !c.fp ? 'Every alarm is true.' : 'Of ' + many(all) + ' alarms ' + many(c.tp) + ' are true: about 1 in ' + many(Math.round(all / c.tp)) + '.';
        return t + (big ? ' The dots of the ' + (s(v.illName) || 'ill') + ' are larger, so that they can be seen.' : '');
      } },
    { id: 'cutoff', shelf: 'tests', name: 'Cut-off', when: 'A line between two groups, and its two errors.',
      parts: [{ say: 'False alarms: {alarms} of the healthy' }, { say: 'Missed: {missed} of the ill' }, { say: 'The line is at {cut}', opt: true, late: true }, TITLE, { say: 'Not ill? Write {illName} and {wellName}', opt: true, late: true }],
      ask: { alarms: { kind: 'num', share: true }, missed: { kind: 'num', share: true }, cut: { opt: true }, title: { opt: true }, illName: { opt: true }, wellName: { opt: true } },
      eg: { alarms: '5%', missed: '10%', cut: '37.5 °C', title: 'One line, two errors', illName: 'ill', wellName: 'healthy' },
      slide: function (v) {
        var a = percent(v.alarms), b = percent(v.missed), t = function (x) { return s(x).replace(/\s*(?:%|per ?cent|procent)$/i, '') + '%'; };
        return scene('P06', v.title, { alarms: a, missed: b, alarmsText: t(v.alarms), missedText: t(v.missed), cut: s(v.cut), illName: s(v.illName), wellName: s(v.wellName) });
      },
      note: function () { return 'The two shares are yours. The shape of the two curves is only drawn, as two equal bells.'; } },
    { id: 'faroff', shelf: 'tests', name: 'How far off', when: 'Guesses and the truth: the mean miss and the RMSE.',
      parts: [{ rows: [['guess', 'num'], ['truth', 'num']], min: 3, max: 8 }, TITLE], ask: { title: { opt: true } },
      eg: { title: 'One big miss', rows: [['11', '10'], ['8', '10'], ['12', '10'], ['7', '10'], ['20', '10']] },
      slide: function (v) { var p = full(v).map(function (x) { return [need(x.c[0], 'guess').value, need(x.c[1], 'truth').value]; }); X.misses(p); return scene('P07', v.title, { pairs: p }); },
      note: function (v, sl, m) { return X.faroff({ title: sl.title, pairs: sl.params.pairs, measure: m }).big ? 'The big miss comes last, so one sees what it does. The RMSE squares each miss, so a big one weighs more.' : 'The RMSE squares each miss, so a big one weighs more.'; } },
    { id: 'wayback', shelf: 'map', name: 'Way back', when: 'A bearing there, and the bearing back.',
      parts: [{ say: 'The way there: {there} {unit}' }, TITLE], ask: { there: { kind: 'num', keys: [] }, unit: { kind: 'pick', of: ['degrees', 'mils'] }, title: { opt: true } }, eg: { there: '120', unit: 'degrees', title: 'There and back' },
      slide: function (v) { var b = need(v.there).value; X.back(b, circle(v)); return scene('P08', v.title, { there: b, full: circle(v) }); } },
    { id: 'compass', shelf: 'map', name: 'Compass', when: 'A compass bearing, corrected to the map\'s north.',
      parts: [{ say: 'The compass says {compass} {unit}' }, { say: 'Its north is {corr} {side} of the map\'s' }, TITLE],
      ask: { compass: { kind: 'num', keys: [] }, unit: { kind: 'pick', of: ['degrees', 'mils'] }, corr: { kind: 'num', keys: [] }, side: { kind: 'pick', of: ['east', 'west'] }, title: { opt: true } }, eg: { compass: '61', unit: 'degrees', corr: '6', side: 'east', title: 'Compass and map' },
      slide: function (v) { var a = need(v.compass).value, b = need(v.corr).value; X.toMap(a, b, v.side, circle(v)); return scene('P09', v.title, { compass: a, corr: b, side: v.side, full: circle(v) }); },
      note: function () { return 'The correction, and whether it is east or west, stand in the margin of the map.'; } },
    { id: 'atob', shelf: 'map', name: 'From A to B', when: 'How far and which way, from the map\'s numbers.',
      parts: [{ say: 'A: east {e1} north {n1}' }, { say: 'B: east {e2} north {n2}' }, { say: 'The map is in {in}' }, { say: 'The bearing in {unit}' }, { say: 'Call them {from} and {to}', opt: true, late: true }, TITLE],
      ask: { e1: { kind: 'num', keys: [] }, n1: { kind: 'num', keys: [] }, e2: { kind: 'num', keys: [] }, n2: { kind: 'num', keys: [] }, in: { kind: 'pick', of: ['metres', 'kilometres'] }, unit: { kind: 'pick', of: ['degrees', 'mils'] }, from: { opt: true }, to: { opt: true }, title: { opt: true } },
      eg: { e1: '34500', n1: '21800', e2: '32100', n2: '20300', in: 'metres', unit: 'degrees', from: 'camp', to: 'lake', title: 'How far?' },
      slide: function (v) {
        var q = ['e1', 'n1', 'e2', 'n2'].map(function (k) { if (/°/.test(v[k])) throw new Error('"' + s(v[k]) + '" is in degrees. This picture takes the map\'s grid, in metres or kilometres.'); return need(v[k]).value; });
        var p = { from: [q[0], q[1]], to: [q[2], q[3]], unit: v.in === 'kilometres' ? 1000 : 1, full: circle(v) };
        X.way(p.from, p.to, p.unit, p.full); if (s(v.from) || s(v.to)) p.names = [s(v.from) || 'A', s(v.to) || 'B'];
        return scene('P10', v.title, p);
      } },

    // ---- 0.74: Symbols (js/core/things.js draws them). The last four are what ☢️ Slides makes too, so he can change those here ----
    { id: 'symbols', shelf: 'symbols', name: 'Side by side', when: 'One to six symbols, with your words or without.',
      parts: [{ rows: [['symbol', 'sym'], ['words', 'text', true]], min: 1, max: 6 }, TITLE], ask: { title: { opt: true } }, eg: { rows: [['man', 'Jan'], ['woman', 'Ola']], title: '' },
      slide: function (v) { return scene('T25', v.title, { things: symbols(v) }); } },
    { id: 'steps', shelf: 'symbols', name: 'Step by step', when: 'One thing after another, a symbol each.',
      parts: [{ rows: [['symbol', 'sym'], ['words', 'text']], min: 2, max: 5 }, TITLE], ask: { title: { opt: true } }, eg: { rows: [['oven', 'Heat the oven'], ['pot', 'Close the lid'], ['bread', 'Bread']], title: '' },
      slide: function (v) { return scene('T24', v.title, { things: symbols(v) }); } },
    { id: 'ways', shelf: 'symbols', name: 'Ways', when: 'Two ends, and the ways between them.',
      parts: [{ say: 'Between {from} and {to}' }, { rows: [['symbol', 'sym'], ['words', 'text', true]], min: 1, max: 4 }, TITLE], ask: { from: { kind: 'sym' }, to: { kind: 'sym' }, title: { opt: true } },
      eg: { from: 'house', to: 'medical', rows: [['car', 'car'], ['bicycle', 'bicycle'], ['train', 'train']], title: '' },
      slide: function (v) { return scene('T21', v.title, { from: sym(v.from).thing, to: sym(v.to).thing, things: symbols(v) }); } },
    { id: 'inside', shelf: 'symbols', name: 'Inside', when: 'What is in a phone, in a house or on paper.',
      parts: [{ say: 'In the {holder}' }, { rows: [['symbol', 'sym'], ['words', 'text', true]], min: 1, max: 3 }, TITLE], ask: { holder: { kind: 'pick', of: ['house', 'phone', 'paper'] }, title: { opt: true } },
      eg: { holder: 'house', rows: [['bed', 'bed'], ['-phone', 'no phone']], title: 'Bedroom' },
      slide: function (v) { return scene('T22', v.title, { holder: v.holder, things: symbols(v) }); } },
    { id: 'inparts', shelf: 'symbols', name: 'In parts', when: 'One thing in numbered parts, and where they are kept.',
      parts: [{ say: '{from} in {n} parts, kept in {holder}' }, TITLE], ask: { from: { kind: 'sym' }, n: { kind: 'num', keys: [] }, holder: { kind: 'sym' }, title: { opt: true } }, eg: { from: 'key', n: '8', holder: 'paper', title: 'Eight words' },
      slide: function (v) {
        var n = need(v.n).value; if (n !== Math.floor(n) || n < 2 || n > Y.MOST.parts) throw new Error('This picture shows 2 to ' + Y.MOST.parts + ' parts.');
        return scene('T23', v.title, { from: sym(v.from).thing, n: n, holder: sym(v.holder).thing });
      } },

    { id: 'title', shelf: 'words', name: 'Title', when: 'A few large words.', plain: true,
      parts: [{ say: '{title}' }, { say: '{subtitle}', opt: true }], ask: { title: {}, subtitle: { opt: true } }, eg: { title: 'Who reads the score?', subtitle: 'A film about points' },
      slide: function (v) { return { kind: 'title', title: s(v.title), subtitle: s(v.subtitle) }; } },
    { id: 'points', shelf: 'words', name: 'Points', when: 'Two to five points, one after another.', plain: true,
      parts: [{ rows: [['point', 'text']], min: 2, max: 5 }], ask: {}, eg: { rows: [['Say it'], ['Show it'], ['Stop']] },
      slide: function (v) { return { kind: 'points', points: full(v).map(function (x) { return s(x.c[0]); }) }; } },
    { id: 'arrows', shelf: 'words', name: 'Arrows', when: 'One thing leads to the next.', plain: true,
      parts: [{ rows: [['from', 'text', true], ['to', 'text']], min: 1, max: 11 }], ask: {}, eg: { rows: [['Idea', 'Voice'], ['', 'Film']] },
      // An empty "from" is the box the arrow before came to; only the first row needs its own.
      need: function (v) { var r = full(v)[0]; return r && !s(r.c[0]) ? ['rows.' + r.i + '.0'] : []; },
      slide: function (v) { var last = ''; return { kind: 'diagram', edges: full(v).map(function (x) { var e = { from: s(x.c[0]) || last, to: s(x.c[1]) }; last = e.to; return e; }) }; } },
    { id: 'said', shelf: 'words', name: 'Said and true', when: 'What people say, crossed out, and the truth.',
      parts: [{ say: 'They say: {said}' }, { say: 'Who says it: {saidBy}', opt: true }, { say: 'The truth: {truth}' }, { say: 'Who knows it: {truthBy}', opt: true }, TITLE],
      ask: { said: { kind: 'count' }, saidBy: { opt: true }, truth: { kind: 'count' }, truthBy: { opt: true }, title: { opt: true } }, eg: { said: '9 in 10', saidBy: 'doctors', truth: '1 in 10', truthBy: 'the numbers', title: 'Is she ill?' },
      slide: function (v) { return scene('T11', v.title, { said: s(v.said), saidBy: s(v.saidBy), truth: s(v.truth), truthBy: s(v.truthBy) }); } },
    { id: 'dates', shelf: 'words', name: 'Dates', when: 'What happened when, one after another.',
      parts: [{ rows: [['when', 'count'], ['what', 'text']], min: 2, max: 8 }, TITLE], ask: { title: { opt: true } }, eg: { rows: [['1969', 'the Moon'], ['1989', 'the Wall falls'], ['2007', 'the iPhone']], title: '' },
      slide: function (v, m) {
        var r = full(v), when = r.map(function (x) { return s(x.c[0]); }), t = when.map(function (w) { var a = w.match(/\d[\d.,]*/g); return P.num(w) || (a && a.length === 1 ? P.num(a[0]) : null); });
        var one = r.map(function (x, i) { return when[i] + (/[:,]$/.test(when[i]) ? ' ' : ' ') + s(x.c[1]); }), wide = one.some(function (l) { return K.fits(l, K.MIN_FONT, m) > K.SIDE + 3.1; }), labels = wide ? r.map(function (x, i) { return when[i] + '\n' + s(x.c[1]); }) : one;
        // To scale when every date is a number, they go up and it fits; else in equal steps (the dates are written anyway).
        if (t.every(function (x, i) { return x && (!i || x.value > t[i - 1].value); })) {
          var a = scene('T10', v.title, { times: t.map(function (x) { return x.value; }), labels: labels }); if (!Q.check(a, m).length) return a;
        }
        var room = (s(v.title) ? 4.9 : 6.2) - K.BOTTOM - 0.4 - (wide ? 0.86 : 0), step = Math.min(wide ? 2.4 : 1.6, room / Math.max(1, r.length - 1));
        return scene('T10', v.title, { times: r.map(function (x, i) { return i; }), labels: labels, per: step });
      } }
  ].concat(C.IDEAS.map(function (k) {
    var ask = {}, eg = {}; Object.keys(k.ask).forEach(function (n) { var kind = k.ask[n][0]; ask[n] = kind === 'sign' ? { kind: 'pick', of: C.SIGNS } : { kind: 'name', opt: true }; eg[n] = k.ask[n][1]; });
    return { id: 'code:' + k.id, idea: k.id, shelf: 'code', name: k.name, parts: [{ say: k.say }], ask: ask, eg: eg,
      slide: function (v) { var l = langs('code:' + k.id, v.langs); return { kind: 'code', a: C.code(k.id, l[0], v), b: C.code(k.id, l[1], v), cross: '', langs: l }; },
      note: function (v) { var l = langs('code:' + k.id, v.langs); return l.map(function (g) { return (k.notes || {})[g]; }).filter(function (t) { return t; }).map(function (t) { return t.replace(/\{(\w+)\}/g, function (q, n) { return s(v[n]) || k.ask[n][1]; }); }).join(' '); } };
  }), [
    { id: 'code', shelf: 'code', name: 'Your own code', when: 'Two pieces of code, the view moves from A to B.', plain: true,
      parts: [{ area: 'a', name: 'A' }, { area: 'b', name: 'B' }, { say: 'The view moves to B at the word {cross}', opt: true }], ask: { a: { kind: 'code' }, b: { kind: 'code' }, cross: { opt: true } },
      eg: { a: 'for (i in x) {\n  s <- s + i\n}', b: 's <- sum(x)', cross: 'then' },
      slide: function (v) { var c = { kind: 'code', a: String(v.a || '').replace(/\s+$/, ''), b: String(v.b || '').replace(/\s+$/, ''), cross: s(v.cross) }; if (v.langs) c.langs = v.langs; return c; } },
    { id: 'photo', shelf: 'photo', name: 'Your photo', when: 'From the gallery or the camera; it moves slowly.', parts: [], ask: {}, eg: {} }
  ]);
  PICS.forEach(function (p) { Object.keys(p.ask).forEach(function (k) { p.ask[k].kind = p.ask[k].kind || 'text'; }); });

  function pic(id) { return PICS.filter(function (p) { return p.id === id; })[0] || null; }
  function onShelf(shelf) { return PICS.filter(function (p) { return p.shelf === shelf; }); }
  function rowsOf(p) { return p.parts.filter(function (x) { return x.rows; })[0] || null; }
  function langs(id, wanted) {
    var can = C.langsOf(pic(id).idea), w = wanted || [], ok = function (l) { return can.indexOf(l) >= 0 ? l : null; }, a = ok(w[0]), b = ok(w[1]);
    if (b === a) b = null;
    a = a || can.filter(function (l) { return l !== b; })[0]; b = b || can.filter(function (l) { return l !== a; })[0];
    return [a, b];
  }

  // ---- the form's values: {blank: text, rows: [[cells]], star: a row or null, langs} ----
  // Rows with something in them: [{i: its place, c: its cells}].
  function full(v) { return (v.rows || []).map(function (c, i) { return { i: i, c: c }; }).filter(function (x) { return x.c.some(function (t) { return s(t); }); }); }
  function marked(v, r, other) { var k = r.map(function (x) { return x.i; }).indexOf(v.star); return v.star == null || k < 0 ? other : k; }
  function valuesIn(t) { return s(t).replace(/,\s+/g, ' ').split(/[\s;]+/).filter(function (x) { return x; }); }
  function emptyRow(part) { return part.rows.map(function () { return ''; }); }
  function empty(id) {
    var p = pic(id), v = {}, r = rowsOf(p);
    Object.keys(p.ask).forEach(function (k) { v[k] = p.ask[k].kind === 'pick' ? p.eg[k] || p.ask[k].of[0] : ''; });
    if (r) { v.rows = []; for (var i = 0; i < r.min; i++) v.rows.push(emptyRow(r)); if (r.star) v.star = null; }
    return v;
  }
  function example(id) { var v = empty(id), e = clone(pic(id).eg); Object.keys(e).forEach(function (k) { v[k] = e[k]; }); return v; }
  // One empty row always waits (up to the most); a row he emptied goes, the star and the ringed blank stay with their rows.
  function tidy(id, v, ring) {
    var r = rowsOf(pic(id)); v = clone(v); if (!r) return { v: v, ring: ring };
    var keep = full(v), at = /^rows\.(\d+)\.(\d+)$/.exec(ring || ''), pos = function (i) { return keep.map(function (x) { return x.i; }).indexOf(i); };
    if (r.star) v.star = v.star != null && pos(v.star) >= 0 ? pos(v.star) : null;
    if (at) ring = 'rows.' + (pos(+at[1]) >= 0 ? pos(+at[1]) : Math.min(keep.length, r.max - 1)) + '.' + at[2];
    v.rows = keep.map(function (x) { return x.c.slice(); });
    while (v.rows.length < r.min || (v.rows.length < r.max && v.rows.length === keep.length)) v.rows.push(emptyRow(r));
    return { v: v, ring: ring };
  }
  // Row r goes out of the form.
  function drop(id, v, r) { v = clone(v); v.rows[r] = v.rows[r].map(function () { return ''; }); return tidy(id, v).v; }
  // Did he fill in anything (a choice that has its own beginning, as "up to", does not count)?
  function filled(id, v) { return blanks(id, v).some(function (b) { return !!get(v, b.id); }); }
  // What he filled in one picture, in the form of another: the title, and the rows when their columns ask for the same; a
  // template's code into "Your own code", to be changed by hand. null when nothing that must be filled goes over.
  function carry(from, v, to) {
    if (to === 'code' && pic(from).idea) { var c = pic(from).slide(v); return Object.assign(empty('code'), { a: c.a, b: c.b, langs: c.langs }); }
    var a = rowsOf(pic(from)), b = rowsOf(pic(to)), kinds = function (r) { return r.rows.map(function (c) { return c[1]; }).join(); };
    if (from === to || !a || !b || kinds(a) !== kinds(b) || !full(v).length) return null;
    var o = empty(to); o.rows = full(v).slice(0, b.max).map(function (x) { return x.c.slice(); });
    if (pic(to).ask.title && v.title) o.title = v.title;
    return tidy(to, o).v;
  }
  function get(v, id) { var m = /^rows\.(\d+)\.(\d+)$/.exec(id); return s(m ? (v.rows[m[1]] || [])[m[2]] : v[id]); }
  function set(v, id, t) { var m = /^rows\.(\d+)\.(\d+)$/.exec(id); if (m) { while (v.rows.length <= +m[1]) v.rows.push(v.rows[0].map(function () { return ''; })); v.rows[m[1]][m[2]] = t; } else v[id] = t; return v; }
  function keysOf(a) { return a.keys || (a.kind === 'num' || a.kind === 'count' ? ['%'] : []); }
  // Every blank he can type into, in reading order: [{id, kind, opt, eg, keys}].
  function blanks(id, v) {
    var p = pic(id), out = [];
    p.parts.forEach(function (part) {
      if (part.rows) (v.rows || []).forEach(function (c, i) { part.rows.forEach(function (col, j) { out.push({ id: 'rows.' + i + '.' + j, kind: col[1], opt: !!col[2], eg: ((p.eg.rows || [])[i] || [])[j] || '', keys: keysOf({ kind: col[1] }) }); }); });
      else (part.area ? [part.area] : (part.say.match(/\{(\w+)\}/g) || []).map(function (x) { return x.slice(1, -1); })).forEach(function (k) {
        if (p.ask[k].kind !== 'pick') out.push({ id: k, kind: p.ask[k].kind, opt: !!p.ask[k].opt, share: !!p.ask[k].share, eg: p.eg[k] || '', keys: keysOf(p.ask[k]) });
      });
    });
    return out;
  }
  // The blanks that must still be filled, in reading order.
  function missing(id, v) {
    var p = pic(id), r = rowsOf(p), out = [], used = r ? full(v).map(function (x) { return x.i; }) : [], short = r ? r.min - used.length : 0, extra = p.need ? p.need(v) : [];
    blanks(id, v).forEach(function (b) {
      var m = /^rows\.(\d+)\./.exec(b.id);
      if (get(v, b.id)) return;
      if (extra.indexOf(b.id) >= 0) { out.push(b.id); return; }
      if (b.opt) return;
      if (!m) { out.push(b.id); return; }
      if (used.indexOf(+m[1]) >= 0) out.push(b.id);
      else if (short > 0) { out.push(b.id); if (b.id.split('.')[2] === String(r.rows.length - 1)) short--; }
    });
    return out;
  }

  // The kit's findings in his words. A sentence of the pictures' own stays.
  function plainly(t) {
    var q = /"([^"]+)" runs past the side/.exec(t);
    if (q) return '"' + q[1] + '" is too long for the picture.';
    if (/runs past the side|reaches .*bottom quarter|is above TOP|do not fit/.test(t)) return 'Too much for one picture: fewer rows, or shorter words.';
    if (/ overlap\.?$/.test(t)) return 'The words are too long: they run into each other.';
    return t;
  }
  // {missing: [blanks], slide or null, problem: one sentence or '', note}. The slide is what the film would draw.
  function state(id, v, m) {
    var p = pic(id), out = { missing: missing(id, v), slide: null, problem: '', note: '' }, sl;
    if (id === 'photo') return out;
    if (out.missing.length) {
      // A word where a number belongs is told at once, not only when all is filled.
      blanks(id, v).forEach(function (b) { if (b.kind === 'num' && get(v, b.id) && !P.num(get(v, b.id)) && !out.problem) out.problem = '"' + get(v, b.id) + '" is not a number.'; });
      return out;
    }
    try {
      sl = p.slide(v, m);
      var bad = sl.kind === 'scene' ? Q.check(sl, m) : [];
      if (!p.plain) sl.form = { pic: id, v: kept(id, v) };
      if (sl.kind !== 'scene') bad = F.slideProblems(sl);
      if (bad.length) out.problem = plainly(bad[0].replace(/^(?:step \d+|background): /, '')); else { out.slide = sl; out.note = p.note ? p.note(v, sl, m) : ''; }
    } catch (e) { out.problem = plainly(String(e && e.message || e)); }
    return out;
  }
  // What is kept in the film: his values without the rows that wait.
  function kept(id, v) {
    var o = clone(v), r = rowsOf(pic(id)); if (r) { var f = full(o); if (r.star && o.star != null) { var k = f.map(function (x) { return x.i; }).indexOf(o.star); o.star = k < 0 ? null : k; } o.rows = f.map(function (x) { return x.c; }); }
    return o;
  }
  // The formula's result while he types ('' = he must write it).
  function worked(id, v) { var x = id === 'formula' && s(v.formula) ? Q.result(v.formula) : null; return x === null ? '' : Q.writeResult(x); }

  // ---- a slide -> the form it can be changed in: what he filled, or the fields of a slide from before (also ☢️ Slides') ----
  function read(sl) {
    if (!sl) return null;
    var v, p = sl.params || {}, f = sl.form && pic(sl.form.pic) ? sl.form : null, num = function (x) { return String(x).replace(/^(-?\d{4,})$/, function (d) { return d.replace(/\B(?=(\d{3})+$)/g, ','); }); };
    if (f) { v = empty(f.pic); Object.keys(f.v).forEach(function (k) { v[k] = clone({ x: f.v[k] }).x; }); return { pic: f.pic, v: tidy(f.pic, v).v }; }
    var made = function (id, o) { v = empty(id); Object.keys(o).forEach(function (k) { v[k] = o[k]; }); return { pic: id, v: tidy(id, v).v }; };
    switch (sl.kind) {
      case 'title': return made('title', { title: sl.title, subtitle: sl.subtitle });
      case 'points': return made('points', { rows: sl.points.map(function (x) { return [x]; }) });
      case 'number': return made('number', { number: sl.number, caption: sl.caption });
      case 'chart': return made('bars', { rows: sl.rows.map(function (r) { return [r.label, r.text || String(r.value)]; }) });
      case 'diagram': return made('arrows', { rows: sl.edges.map(function (e) { return [e.from, e.to]; }) });
      case 'code': return made('code', sl.langs ? { a: sl.a, b: sl.b, cross: sl.cross, langs: sl.langs } : { a: sl.a, b: sl.b, cross: sl.cross });
    }
    switch (sl.recipe) {
      case 'T02': case 'T12': return made('people', { k: num(p.k), n: num(p.n), label: String(p.label || '').replace(/^[\d.,]+ of [\d.,]+\s*/, ''), title: sl.title });
      case 'T05': return made('dials', { title: sl.title, rows: [p.a, p.b].map(function (d) { return [d.text || d.value + (p.unit || ''), (d.words || []).join(' ')]; }) });
      case 'T07': return made('sum', { title: sl.title, rows: p.rows.map(function (r) { return [r]; }) });
      case 'T08': return made('formula', { title: sl.title, formula: p.formula, result: p.result });
      case 'T11': return made('said', { title: sl.title, said: p.said, saidBy: p.saidBy || '', truth: p.truth, truthBy: p.truthBy || '' });
      case 'T10': return made('dates', { title: sl.title, rows: p.labels.map(function (l, i) {
        var m = /^([^:\n]*\d[^:\n]*?)\s*[:\n]\s*(.+)$/.exec(l), t = String(p.times[i]); return m ? [m[1], m[2]] : l.indexOf(t) === 0 ? [t, l.slice(t.length).trim()] : [t, l]; }) });
    }
    var things = function () { return p.things.map(function (t) { return [(t.off ? '-' : '') + t.thing, t.label || '']; }); };
    switch (sl.recipe) {   // 0.74: also what ☢️ Slides made
      case 'T21': return made('ways', { title: sl.title, from: p.from, to: p.to, rows: things() });
      case 'T22': return made('inside', { title: sl.title, holder: p.holder, rows: things() });
      case 'T23': return made('inparts', { title: sl.title, from: p.from, n: String(p.n), holder: p.holder });
      case 'T24': return made('steps', { title: sl.title, rows: things() });
      case 'T25': return made('symbols', { title: sl.title, rows: things() });
    }
    return null;
  }
  function nameOf(sl) { var r = read(sl); return r ? pic(r.pic).name : sl ? 'Picture' : ''; }

  // ---- what fits his text, by rules (no AI): the best first, with his own words and numbers, at most three ----
  var YEAR = /^(?:1[5-9]|20)\d\d$/, PLACE_WORDS = /^(?:number|share|rate|amount|average|price|cost|total|worth|get|give|gave|have|make|result|liczba|udział|średnia|cena|koszt)$/i;
  var COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, jeden: 1, jedna: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4 };
  function clauses(t) { return t.split(/\n|;|,(?!\d)|[.!?](?=\s|$)|\s(?:and|but|while|or|i|oraz|ale|natomiast)\s/i).map(s).filter(function (x) { return x; }); }
  // The first words together that name something: "a like is worth" -> "like".
  function nameIn(t) {
    var run = [], out = '';
    (t + ' .').split(/\s+/).forEach(function (w) {
      var c = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), end = !c || N.stop(c) || PLACE_WORDS.test(c) || /^\d/.test(c);
      if (!end) run.push(c); else { if (run.length && !out) out = run.slice(0, 3).join(' '); run = []; }
      if (!out && run.length && /[,:;]$/.test(w)) { out = run.slice(0, 3).join(' '); run = []; }
    });
    return out;
  }
  function numberText(x) { return (/^[$€£]/.exec(x.text) || [''])[0] + x.num + (/%$/.test(x.num) ? '' : /per ?cent|procent/i.test(x.unit) ? '%' : ''); }
  // One name and one number a clause: [{name, num: text, unit, year}]; clauses without a number are passed over.
  function pairs(text) {
    var lines = text.split('\n').map(s).filter(function (x) { return x; }), own = lines.map(function (l) { return /^(.+?)\s*[:=]\s*(\S.*)$/.exec(l); });
    if (lines.length >= 2 && own.every(function (m) { return m && P.num(m[2]); })) return own.map(function (m) { return { name: m[1], num: m[2], unit: '', year: '' }; });
    var out = [];
    clauses(text).forEach(function (c) {
      var all = N.counted(c).filter(function (x) { return !x.joined; }), years = all.filter(function (x) { return YEAR.test(x.num) && !x.unit; }), rest = all.filter(function (x) { return years.indexOf(x) < 0; });
      if (rest.length !== 1) return;
      var at = c.indexOf(rest[0].num), before = c.slice(0, at), after = c.slice(at + rest[0].num.length).replace(rest[0].unit, ' ');
      out.push({ name: nameIn(before.replace(/\d+/g, ' ')) || nameIn(after), num: numberText(rest[0]), unit: rest[0].unit.toLowerCase().replace(/s$/, ''), year: years.length === 1 ? years[0].num : '' });
    });
    return out;
  }
  // 0.64: what fits the shelves Tests and Map, only when the text has their words: [{pic, v}], each value as he wrote it.
  function schemesIn(t, k) {
    var out = [], parts = t.split(/[.!?](?=\s|$)|\n|;|,(?!\d)|\s(?:and|but|while)\s/i), it = function (id, v) { out.push({ pic: id, v: v }); };
    var N1 = '(\\d[\\d.,]*\\d|\\d)', pct = function (x) { return s(x).replace(/\s*(?:per ?cent|procent)\w*/i, '%').replace(/\s+%/, '%'); };
    // The number of the piece that has this word: "finds 90 percent", "49 false alarms".
    var by = function (re) { for (var i = 0; i < parts.length; i++) if (re.test(parts[i])) { var l = parts[i].match(new RegExp(N1 + '(?:\\s*%|\\s*per ?cent)?', 'gi')); if (l) return pct(re.exec(parts[i]).index > parts[i].indexOf(l[0]) && l.length > 1 ? l[l.length - 1] : l[0]); } return ''; };
    var alarms = by(/false (?:alarm|positive)/i), missed = by(/\bmiss(?:es|ed)?\b|overlook/i), found = by(/\b(?:finds?|found|catch(?:es)?|caught|detects?|detected)\b/i), x;
    if (alarms && found && /\btest|screening|scan|detector|filter|model/i.test(t)) {
      x = new RegExp('\\b(?:of|out of|among)\\s+(?:every\\s+)?' + N1 + '\\s+[^\\d.!?]*?' + N1 + '(?:\\s*%|\\s*per ?cent)?\\s+(?:\\S+\\s+)?(?:is|are|have|has)\\b', 'i').exec(t);
      if (x && P.num(x[1])) it('outcomes', { n: x[1], ill: pct(x[2]), found: found, alarms: alarms }); else if (k) it('outcomes', { n: k.n, ill: k.k, found: found, alarms: alarms });
    }
    if (/%$/.test(alarms) && /%$/.test(missed)) it('cutoff', { alarms: alarms, missed: missed });
    if (/\bguess|predict|forecast|estimat/i.test(t)) {
      x = t.split(/[.!?](?=\s|$)|\n|;/).map(function (q) { return (q.match(/(?:^|\s)\d+(?:[.,]\d+)*(?=[\s,]|$)/g) || []).map(s); }).filter(function (q) { return q.length; });
      if (x.length >= 3 && x.length <= 8 && x.every(function (q) { return q.length === 2; })) it('faroff', { rows: x });
    }
    var e = [], n = [], re = new RegExp('(?:^|[\\s(,])(E|N|east|north)(?:ing)?[\\s:=]*' + N1 + '(?![\\d%])', 'gi');
    while ((x = re.exec(t))) (/^e/i.test(x[1]) ? e : n).push(x[2]);
    if (e.length === 2 && n.length === 2) it('atob', { e1: e[0], n1: n[0], e2: e[1], n2: n[1] });
    if (/\bbearing|azimuth|compass|heading\b/i.test(t)) {
      var turns = [], r2 = new RegExp(N1 + '\\s*(°|degrees?\\b|mils?\\b)', 'gi');
      while ((x = r2.exec(t))) turns.push({ v: x[1], full: /^m/i.test(x[2]) ? 'mils' : 'degrees' });
      turns = turns.filter(function (q) { var a = (P.num(q.v) || {}).value; return a !== 360 && a !== 6400; });
      x = /\b(east|west)\b/i.exec(t);
      if (turns.length === 2 && x && /north|correct|declination/i.test(t) && turns[0].full === turns[1].full) it('compass', { compass: turns[0].v, corr: turns[1].v, side: x[1].toLowerCase(), unit: turns[0].full });
      else if (turns.length && /\bback\b|return/i.test(t)) it('wayback', { there: turns[0].v, unit: turns[0].full });
    }
    return out;
  }
  function fits(text, o) {
    o = o || {}; text = s(text);
    var out = [], m = o.measure, t1 = text.replace(/\u00a0/g, ' '), nums = N.counted(t1), pct = nums.filter(function (x) { return /%$/.test(x.num) || /per ?cent|procent/i.test(x.unit); }), ps = text ? pairs(t1) : [], x, l;
    function add(id, vals) { if (!out.some(function (q) { return q.pic === id; })) out.push({ pic: id, v: Object.assign(empty(id), vals) }); }
    if (!text) return [];
    var spoken = C.langsIn(t1), idea = spoken.length ? C.ideaOf(t1) : null, auto = F.autoSlide(text, { first: o.first });
    if (idea) add('code:' + idea, { langs: langs('code:' + idea, spoken) });
    var crowd = /(?:^|[^\p{L}\p{N}.,])(\d[\d.,]*)\s+(?:of|out of|in)\s+(?:every\s+)?(\d{1,3}(?:[ ,.]\d{3})+|\d+)(?![\d%]|[.,]\d)/iu.exec(t1);
    schemesIn(t1, crowd && { k: crowd[1], n: crowd[2] }).forEach(function (q) { add(q.pic, q.v); });
    var lines = text.split('\n').map(s).filter(function (q) { return q; });
    l = lines.map(function (q) { return /^(\S*\d\S*?)\s*(?::|\s[–-])\s*(.+)$/.exec(q); });          // lines "1969: the Moon"
    if (lines.length >= 2 && l.every(function (q) { return q && !P.num(q[2]); })) add('dates', { rows: l.map(function (q) { return [q[1], q[2]]; }) });
    if (auto && (auto.kind === 'diagram' || (auto.kind === 'points' && !ps.length))) { x = read(auto); add(x.pic, x.v); }
    // "499 × 0.3%": two numbers at least and a sign between them; "/" and "-" only with spaces (50/50, 5-10 are no sums).
    if ((x = /(?:\d[\d.,]*%?|\()(?:\s*[×x*·÷+^]\s*|\s[\/−–-]\s|[\d.,%()]|\s(?=[()]))*\d%?\)?/.exec(t1)) && /[×x*·÷+^]|\s[\/−–-]\s/.test(x[0]) && Q.result(x[0]) !== null) add('formula', { formula: x[0] });
    // "20 of 1,000", "one in 1,024"
    if ((x = /(?:^|[^\p{L}\p{N}.,])(\d[\d.,]*|one|two|three|four|five|six|seven|eight|nine|ten|jeden|jedna|dwa|dwie|trzy|cztery)\s+(?:of|out of|in|na|z|ze|spośród)\s+(?:every\s+|about\s+|each\s+)?(\d{1,3}(?:[ ,.]\d{3})+|\d+)(?![\d%]|[.,]\d|\s*percent)([^.,;!?\n]*)/iu.exec(t1)) && !YEAR.test(x[2])) {
      var k = COUNT[x[1].toLowerCase()] || (P.num(x[1]) || {}).value, n = (P.num(x[2]) || {}).value, w = s(x[3]).split(/\s+/).filter(function (q) { return q; }).slice(0, 4);
      if (k <= n && n >= 2) {
        while (w.length && (N.stop(w[w.length - 1]) || K.fits(w.join(' '), K.MIN_FONT, m) > 2 * K.SIDE)) w.pop();
        add('people', { k: COUNT[x[1].toLowerCase()] ? String(k) : x[1], n: x[2], label: w.join(' ') });
      }
    }
    // a year and a number a clause; a name and a number a clause
    var ys = ps.filter(function (q) { return q.year; });
    if (ys.length >= 3) add('curve', { rows: ys.map(function (q) { return [q.year, q.num]; }) });
    if (pct.length === 2 && nums.length === 2 && ps.length === 2 && ps[0].name && ps[1].name) add('dials', { rows: ps.map(function (q) { return [q.num, q.name]; }) });
    var named = ps.filter(function (q) { return q.name && !q.year; }), units = named.map(function (q) { return q.unit; }).filter(function (u, i, a) { return u && a.indexOf(u) === i; }), names = named.map(function (q) { return q.name.toLowerCase(); });
    if (named.length >= 2 && named.length <= 11 && units.length <= 1 && names.every(function (q, i) { return names.indexOf(q) === i; })) add('bars', { rows: named.map(function (q) { return [q.name, q.num]; }) });
    // ten numbers and few words between them
    l = (t1.match(/(?:^|\s)\d+(?:[.,]\d+)?(?=[\s,;.]|$)/g) || []).map(s);
    if (l.length >= 10 && l.length >= t1.split(/\s+/).length / 2) add('many', { values: l.join(' ') });
    if (pct.length === 1 && nums.length === 1) add('people', { k: pct[0].num.replace(/%$/, ''), n: '100', label: '' });
    if (auto) { x = read(auto); if (x) add(x.pic, x.v); }
    return out.map(function (q) { return { pic: q.pic, v: tidy(q.pic, q.v).v }; }).filter(function (q) { return !!state(q.pic, q.v, m).slide; }).slice(0, 3);
  }

  // ---- a tap on one of his words ----
  // His text in words: t as he wrote it, w without the commas around it, num: a number, nl: a new line begins with it.
  function tokens(text) {
    var out = [], re = /(\s*)([^\s\d]*\d{1,3}(?:[ \u00a0]\d{3})+(?!\d)\S*|\S+)/g, m;
    while ((m = re.exec(String(text || '')))) {
      var w = m[2].replace(/^[("„“”'«\[]+|[)"”“'»\].,;:!?…]+$/g, '');
      if (w) out.push({ t: m[2], w: w, num: !!P.num(w), nl: out.length > 0 && /\n/.test(m[1]) }); else if (out.length) out[out.length - 1].t += ' ' + m[2];
    }
    return out;
  }
  function typed(b) { return b.kind !== 'sym'; }   // 0.74: a symbol is picked, not typed
  // The next blank to type into, in reading order.
  function next(id, v, from) { var b = blanks(id, v).filter(typed).map(function (x) { return x.id; }), i = b.indexOf(from); return b[i + 1] || null; }
  // Where word i goes: beside the word before it (a name of two words), else a number to a number's blank and a word to a
  // word's: the ringed one, else the next empty one, else the ringed one again. The ring then moves to the next empty blank.
  // chosen: he put his finger on the ringed blank himself, so a word replaces what stands in it.
  function put(id, v, ring, toks, i, last, chosen) {
    v = clone(v);
    if (/^rows\.\d+\.0$/.test(ring || '') && blanks(id, v).some(function (q) { return q.id === ring && !typed(q); })) ring = ring.replace(/0$/, '1');   // 0.74: beside the symbol
    var tk = toks[i], b = blanks(id, v).filter(typed), at = function (x) { return b.map(function (q) { return q.id; }).indexOf(x); }, here = Math.max(0, at(ring)), has = function (q) { return !!get(v, q.id); };
    var takes = function (q) { return q.kind === 'code' ? false : q.kind === 'num' || q.kind === 'list' ? tk.num : q.kind === 'count' ? true : !tk.num || !b.some(function (z) { return z.kind === 'num' && !has(z); }); };
    var order = b.slice(here).concat(b.slice(0, here)), free = order.filter(function (q) { return (!has(q) || q.kind === 'list') && takes(q); }), to = null, side = 0;
    if (last && at(last.id) >= 0 && ['num', 'list'].indexOf(b[at(last.id)].kind) < 0 && (i === last.hi + 1 || i === last.lo - 1) && !(tk.num && b.some(function (q) { return q.kind === 'num' && !has(q); }))) { to = b[at(last.id)]; side = i > last.hi ? 1 : -1; }
    else if ((chosen || !has(b[here]) || b[here].kind === 'list') && (takes(b[here]) || (chosen && b[here].kind !== 'num'))) to = b[here];
    else if (tk.num && b[here].kind !== 'num') to = free.filter(function (q) { return q.kind === 'num'; })[0] || free[0] || b[here];
    else to = free[0] || (takes(b[here]) ? b[here] : null);
    if (!to) return { v: v, ring: ring, last: null };
    if (to.kind === 'list' && has(to)) side = 1;
    var word = to.share && tk.num && !/%$/.test(tk.w) && toks[i + 1] && /^(?:per ?cent|procent)/i.test(toks[i + 1].w) ? tk.w + '%' : tk.w;   // 0.64: "90 percent"
    set(v, to.id, side > 0 ? get(v, to.id) + ' ' + word : side < 0 ? word + ' ' + get(v, to.id) : word);
    var ti = tidy(id, v, to.id), b2 = blanks(id, ti.v).filter(typed), p2 = b2.map(function (q) { return q.id; }).indexOf(ti.ring), open = function (q) { return !get(ti.v, q.id); }, must = missing(id, ti.v);
    var after = b2.slice(p2 + 1).concat(b2.slice(0, p2)), ringed = after.filter(function (q) { return must.indexOf(q.id) >= 0; })[0] || after.filter(open)[0], stay = b[here].id !== to.id && !get(ti.v, ring) ? ring : null;
    return { v: ti.v, ring: stay || (ringed ? ringed.id : ti.ring), last: { id: ti.ring, lo: side > 0 && last ? last.lo : i, hi: side < 0 ? last.hi : i } };
  }

  var api = { SHELVES: SHELVES, PICS: PICS, pic: pic, onShelf: onShelf, langs: langs, empty: empty, example: example, tidy: tidy, drop: drop, carry: carry, filled: filled, kept: kept, get: get, set: set, blanks: blanks, missing: missing, state: state,
    worked: worked, read: read, nameOf: nameOf, fits: fits, tokens: tokens, next: next, put: put };
  if (node) module.exports = api; else root.QFLibrary = api;
})(this);
