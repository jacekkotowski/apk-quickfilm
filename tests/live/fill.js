// The trial of "Fill it for me" (his yes to five real requests, 2026-12-26): Gemini fills the blanks of one picture of the
// library from his text; rules check that every number and word stands in the text. Not in the app: nothing there uses it.
//   node tests/live/fill.js request <case> -> the request's JSON    node tests/live/fill.js check <case> <reply.json>
// fill.sh sends it. The cases (invented texts) and what each blank should get were written before the first request.
'use strict';
const fs = require('fs'), path = require('path'), core = path.join(__dirname, '../../app/assets/js/core/');
const L = require(core + 'library.js');
const measure = function (t, px) { return String(t).length * px * 0.6; };   // about the kit's font; the page measures it for real

const CASES = {
  coffee: { pic: 'bars', text: 'Last week I counted my coffee. On Monday I had four cups, on Tuesday only two, and on Wednesday, when the report was due, seven. Thursday was quiet: three. My doctor says at most 4 a day.',
    want: { rows: [['Monday', '4'], ['Tuesday', '2'], ['Wednesday', '7'], ['Thursday', '3']] } },
  bags: { pic: 'outcomes', text: 'At the airport a scanner checks 20,000 bags a day. Only 40 of them hide something dangerous, and it catches 38 of those. But how often it rings for a harmless bag, nobody told us.',
    want: { n: '20,000', ill: '40', found: '38', alarms: '', illName: 'dangerous', wellName: 'harmless' } },
  jar: { pic: 'faroff', text: 'The jar held 120 sweets. Ana guessed 100, Piotr said 150, I said 125, and my grandfather, who never counts, said 400.',
    want: { rows: [['100', '120'], ['150', '120'], ['125', '120'], ['400', '120']] } },
  scouts: { pic: 'compass', text: 'The tower is 800 metres away. I hold the compass and read 1,650 mils. But the needle does not point where the map does: here its north lies 110 mils to the west of the north on the sheet.',
    want: { compass: '1,650', unit: 'mils', corr: '110', side: 'west' } },
  orders: { pic: 'code:total', text: 'My table is called Orders. It has a column Country and a column Amount, and a column Date that I do not need. How much did we sell in each country?',
    want: { value: 'Amount', group: 'Country', table: 'Orders' } }
};

function columns(p) { const r = p.parts.filter(function (x) { return x.rows; })[0]; return r ? r.rows.map(function (c, i) { return { key: c[0].replace(/\W+/g, '_'), name: c[0], kind: c[1], opt: !!c[2] }; }) : null; }
const KIND = { num: 'a number', count: 'a number with its words', list: 'many numbers, a space between them', name: 'a name, spelled as in the text', text: 'words', code: 'code' };
// The form as Gemini reads it: each blank with the sentence it stands in.
function form(id) {
  const p = L.pic(id), out = [];
  p.parts.forEach(function (part) {
    if (part.rows) { out.push('- rows (' + part.min + ' to ' + part.max + '), each with: ' + columns(p).map(function (c) { return c.key + ' (' + KIND[c.kind] + (c.opt ? ', may stay empty' : '') + ')'; }).join(', ')); return; }
    if (part.area) { out.push('- ' + part.area + ' (' + KIND[p.ask[part.area].kind] + '): "' + part.name + '"'); return; }
    const say = part.say.replace(/\{(\w+)\}/g, '[$1]');
    (part.say.match(/\{(\w+)\}/g) || []).forEach(function (m) { const k = m.slice(1, -1), a = p.ask[k]; out.push('- ' + k + ' (' + (a.kind === 'pick' ? 'one of: ' + a.of.join(', ') : KIND[a.kind]) + (a.opt && a.kind !== 'name' ? ', may stay empty' : '') + '): "' + say + '"'); });
  });
  return 'PICTURE: ' + p.name + '. ' + p.when + '\nBLANKS:\n' + out.join('\n');
}
function schema(id) {
  const p = L.pic(id), props = {}, cols = columns(p);
  if (cols) { const c = {}; cols.forEach(function (x) { c[x.key] = { type: 'STRING' }; }); props.rows = { type: 'ARRAY', items: { type: 'OBJECT', properties: c, required: Object.keys(c), propertyOrdering: Object.keys(c) } }; }
  Object.keys(p.ask).forEach(function (k) { props[k] = p.ask[k].kind === 'pick' ? { type: 'STRING', enum: p.ask[k].of } : { type: 'STRING' }; });
  return { type: 'OBJECT', properties: props, required: Object.keys(props), propertyOrdering: Object.keys(props) };
}
function request(id, text, prompt) {
  return { contents: [{ parts: [{ text: prompt.trim() + '\n\n## Now this one\n\n' + form(id) + '\nTEXT:\n' + text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema(id) } };
}

// ---- the rules: what is not in his text goes out of the form ----
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function numbers(text) {   // every number of the text: in digits, and written as words ("four", "twenty-five", "two hundred")
  const out = (text.match(/\d[\d.,]*/g) || []).map(plain); let n = null;
  text.toLowerCase().split(/[^a-z]+/).concat('').forEach(function (w) {
    const o = ONES.indexOf(w), t = TENS.indexOf(w);
    if (o >= 0) n = (n || 0) + o; else if (t >= 0) n = (n || 0) + 20 + 10 * t; else if (w === 'hundred' && n) n *= 100; else if (w === 'thousand' && n) n *= 1000;
    else if (n !== null) { out.push(String(n)); n = null; }
  });
  return out;
}
function plain(t) { return t.replace(/[.,]+$/, '').replace(/,(?=\d{3}(?!\d))/g, ''); }
function words(t) { return (t.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []); }
function foreign(value, text) {   // what of this value his text does not have
  const nums = numbers(text), has = words(text);
  return (value.match(/\d[\d.,]*/g) || []).filter(function (n) { return nums.indexOf(plain(n)) < 0; }).concat(words(value.replace(/\d[\d.,]*/g, ' ')).filter(function (w) { return has.indexOf(w) < 0; }));
}
function read(id, text, a) {
  const p = L.pic(id), v = L.empty(id), cols = columns(p), out = [];
  const take = function (t, where) { t = String(t == null ? '' : t).trim(); const f = foreign(t, text); if (f.length) { out.push(where + ' "' + t + '": not in his text: ' + f.join(', ')); return ''; } return t; };
  Object.keys(p.ask).forEach(function (k) { if (p.ask[k].kind === 'pick') { if (p.ask[k].of.indexOf(a[k]) >= 0) v[k] = a[k]; } else v[k] = take(a[k], k); });
  if (cols) v.rows = (a.rows || []).map(function (r, i) { return cols.map(function (c) { return take(r[c.key], 'row ' + (i + 1) + ' ' + c.name); }); });
  return { v: L.tidy(id, v).v, out: out };
}
module.exports = { CASES: CASES, form: form, schema: schema, request: request, numbers: numbers, foreign: foreign, read: read };

if (require.main === module) {
  const c = CASES[process.argv[3]];
  if (process.argv[2] === 'request') process.stdout.write(JSON.stringify(request(c.pic, c.text, fs.readFileSync(path.join(__dirname, 'fill.md'), 'utf8'))));
  else {
    const rep = JSON.parse(fs.readFileSync(process.argv[4], 'utf8')), a = JSON.parse(rep.candidates[0].content.parts.map(function (x) { return x.text || ''; }).join('')), r = read(c.pic, c.text, a), st = L.state(c.pic, r.v, measure);
    const same = function (x, y) { return JSON.stringify(x).toLowerCase() === JSON.stringify(y).toLowerCase(); }, got = Object.assign({}, r.v, r.v.rows ? { rows: r.v.rows.filter(function (q) { return q.some(Boolean); }) } : {});
    console.log('model ' + rep.modelVersion + ', tokens ' + JSON.stringify(rep.usageMetadata && [rep.usageMetadata.promptTokenCount, rep.usageMetadata.thoughtsTokenCount || 0, rep.usageMetadata.candidatesTokenCount]));
    console.log('raw     ' + JSON.stringify(a)); console.log('thrown out: ' + (r.out.join(' | ') || 'nothing'));
    Object.keys(c.want || {}).forEach(function (k) { console.log((same(got[k], c.want[k]) ? 'ok      ' : 'DIFFERS ') + k + ' ' + JSON.stringify(got[k]) + (same(got[k], c.want[k]) ? '' : ' wanted ' + JSON.stringify(c.want[k]))); });
    Object.keys(got).filter(function (k) { return !(k in (c.want || {})); }).forEach(function (k) { console.log('also    ' + k + ' ' + JSON.stringify(got[k])); });
    console.log('the picture: ' + (st.slide ? 'whole' : st.missing.length ? 'still to fill: ' + st.missing.join(', ') : 'refused: ' + st.problem));
    console.log('by rules alone (no AI): ' + (JSON.stringify(L.fits(c.text, { measure: measure }).filter(function (f) { return f.pic === c.pic; }).map(function (f) { return f.v; })[0]) || 'not offered'));
  }
}
