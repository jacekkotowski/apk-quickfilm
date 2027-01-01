// 0.65: "☢️ Fill it for me" (his yes, 2026-12-26): Gemini fills the empty blanks of one picture of the library from his text.
// ask(pic, text): what is sent: the picture's blanks as they stand on the form, his text word for word, and the answer's
// shape. read(pic, text, answer): what may go in: every number and word must stand in his text, the rest is thrown out, and
// a choice (east or west, degrees or mils) he does not say is named, never taken. merge: only empty blanks are filled.
// The prompt: prompts/fill.md, tried on the real Gemini (tests/live/fill.js). No DOM; runs in node too (filling_test.js).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, L = node ? require('./library.js') : root.QFLibrary;
  function s(x) { return String(x == null ? '' : x).trim(); }
  var KIND = { num: 'a number', count: 'a number with its words', list: 'many numbers, a space between them', name: 'a name, spelled as in the text', text: 'words', code: 'code' };
  function columns(p) { var r = p.parts.filter(function (x) { return x.rows; })[0]; return r ? r.rows.map(function (c) { return { key: c[0].replace(/\W+/g, '_'), name: c[0], kind: c[1], opt: !!c[2] }; }) : null; }

  function form(id) {
    var p = L.pic(id), out = [];
    p.parts.forEach(function (part) {
      if (part.rows) { out.push('- rows (' + part.min + ' to ' + part.max + '), each with: ' + columns(p).map(function (c) { return c.key + ' (' + KIND[c.kind] + (c.opt ? ', may stay empty' : '') + ')'; }).join(', ')); return; }
      if (part.area) { out.push('- ' + part.area + ' (' + KIND[p.ask[part.area].kind] + '): "' + part.name + '"'); return; }
      var say = part.say.replace(/\{(\w+)\}/g, '[$1]');
      (part.say.match(/\{(\w+)\}/g) || []).forEach(function (m) { var k = m.slice(1, -1), a = p.ask[k]; out.push('- ' + k + ' (' + (a.kind === 'pick' ? 'one of: ' + a.of.join(', ') : KIND[a.kind]) + (a.opt && a.kind !== 'name' ? ', may stay empty' : '') + '): "' + say + '"'); });
    });
    return 'PICTURE: ' + p.name + '. ' + p.when + '\nBLANKS:\n' + out.join('\n');
  }
  function schema(id) {
    var p = L.pic(id), props = {}, cols = columns(p), str = { type: 'STRING' }, obj = function (o) { return { type: 'OBJECT', properties: o, required: Object.keys(o), propertyOrdering: Object.keys(o) }; };
    if (cols) { var c = {}; cols.forEach(function (x) { c[x.key] = str; }); props.rows = { type: 'ARRAY', items: obj(c) }; }
    Object.keys(p.ask).forEach(function (k) { props[k] = p.ask[k].kind === 'pick' ? { type: 'STRING', 'enum': p.ask[k].of } : str; });
    return obj(props);
  }
  function ask(id, text) { return JSON.stringify({ input: form(id) + '\nTEXT:\n' + text, schema: JSON.stringify(schema(id)) }); }

  // ---- what stands in his text ----
  var ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), BIG = { thousand: 1e3, million: 1e6 };
  function digits(t) { return (String(t).replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1').match(/\d[\d.,]*/g) || []).map(function (d) { return d.replace(/[.,]+$/, '').replace(/,(?=\d{3}(?!\d))/g, ''); }); }
  // Every number of a text: in digits, and in English words ("four", "a hundred and twenty", "nineteen sixty-nine").
  function numbers(text) {
    var out = digits(text), sum = 0, now = null, joined = false;
    function end() { if (now !== null || sum) out.push(String(sum + (now || 0))); sum = 0; now = null; joined = false; }
    String(text).toLowerCase().replace(/[^a-z\s-]+/g, ' | ').split(/[\s-]+/).concat('|').forEach(function (w) {
      var o = ONES.indexOf(w), t = TENS.indexOf(w), v = o >= 0 ? o : t >= 0 ? 20 + 10 * t : -1;
      if (v >= 0) {
        if (now === null) now = v;
        else if (now % 100 === 0 && now > 0) now += v;                                   // a hundred (and) twenty
        else if (v > 0 && v < 10 && now % 100 >= 20 && now % 10 === 0) now += v;             // sixty-nine
        else if (v >= 10 && now >= 10 && now < 100) now = now * 100 + v;                     // nineteen sixty
        else { end(); now = v; }
      } else if (w === 'hundred') now = (now || 1) * 100;
      else if (BIG[w]) { sum += (now || 1) * BIG[w]; now = null; joined = true; }
      else if (w === 'and' && (joined || (now !== null && now % 100 === 0 && now > 0))) return;
      else end();
      if (v >= 0) joined = false;
    });
    return out;
  }
  function words(t) { return String(t).toLowerCase().match(/[\p{L}_][\p{L}\p{N}_]*/gu) || []; }
  // What of this value his text does not have: [] = all of it stands there.
  function foreign(value, text) {
    var nums = numbers(text), has = words(text), pct = /%|per ?cent|procent/i;
    var out = digits(value).filter(function (n) { return nums.indexOf(n) < 0; });
    if (/%/.test(value) && !pct.test(text)) out.push('%');
    if (/^[-−–]\s*\d/.test(value) && !/[-−–]\s*\d|\bminus\b|below zero/i.test(text)) out.push('a minus');
    return out.concat(words(value.replace(/per ?cent|procent/gi, '')).filter(function (w) { return has.indexOf(w) < 0; }));
  }
  var SIGNS = { degrees: /°|\bdegrees?\b/i, mils: /\bmils?\b/i, metres: /\bmet(?:re|er)s?\b|\d\s*m\b/i, kilometres: /\bkilomet(?:re|er)s?\b|\bkm\b/i, east: /\beast(?:ern|wards?)?\b/i, west: /\bwest(?:ern|wards?)?\b/i };
  function says(choice, text) { return SIGNS[choice] ? SIGNS[choice].test(text) : !foreign(choice, text).length; }

  // The answer's values as a form: {v, unsaid: [choices his text does not name], out: [values thrown out]}. null: unreadable.
  function read(id, text, answer) {
    var p = L.pic(id), v = L.empty(id), cols = columns(p), r = { v: v, picks: {}, unsaid: [], out: [] }, a;
    try { a = typeof answer === 'string' ? JSON.parse(answer) : answer; } catch (e) { return null; }
    if (!a || typeof a !== 'object') return null;
    function take(t) { t = typeof t === 'string' || typeof t === 'number' ? s(t) : ''; if (t && foreign(t, text).length) { r.out.push(t); return ''; } return t; }
    Object.keys(p.ask).forEach(function (k) {
      if (p.ask[k].kind !== 'pick') { v[k] = take(a[k]); return; }
      if (p.ask[k].of.indexOf(a[k]) >= 0 && says(a[k], text)) r.picks[k] = v[k] = a[k]; else r.unsaid.push(k);
    });
    if (cols) {
      var part = p.parts.filter(function (x) { return x.rows; })[0];
      v.rows = (Array.isArray(a.rows) ? a.rows : []).slice(0, part.max).map(function (q) { return cols.map(function (c) { return take(q && q[c.key]); }); });
    }
    r.v = L.tidy(id, v).v;
    return r;
  }
  function anyRow(v) { return (v.rows || []).some(function (c) { return c.some(function (t) { return s(t); }); }); }
  // Is there a blank Gemini could fill? Rows he has begun are his: they are filled only when all are empty.
  function room(id, v) {
    var p = L.pic(id); if (id === 'code' || id === 'photo' || p.shelf === 'symbols') return false;   // 0.74: symbols from his text are ☢️ Slides' work
    return L.missing(id, v).some(function (k) { return !/^rows\./.test(k) || !anyRow(v); }) || (!!p.idea && Object.keys(p.ask).some(function (k) { return p.ask[k].kind === 'name' && !s(v[k]); }));
  }
  // Words that may stay empty and are too long for the picture are left out, with the others of their sentence ("ill" beside
  // "harmless" would be half his): tried one by one in the example, since his own numbers may not be there yet.
  function tooLong(id, vals, measure) {
    var p = L.pic(id), bad = []; if (p.idea) return bad;
    p.parts.forEach(function (part) {
      if (!part.say) return;
      var ks = part.say.match(/\{(\w+)\}/g).map(function (x) { return x.slice(1, -1); }).filter(function (k) { return p.ask[k].opt && p.ask[k].kind === 'text' && vals[k]; });
      if (ks.some(function (k) { var t = L.example(id); t[k] = vals[k]; return !!L.state(id, t, measure).problem; })) bad = bad.concat(ks);
    });
    return bad;
  }
  // got into his form: empty blanks only; a choice only while it is the one the form began with. {v, n: blanks filled, check: choices, long: words left out}.
  function merge(id, v, got, measure) {
    var p = L.pic(id), o = JSON.parse(JSON.stringify(v)), first = L.empty(id), n = 0, bad = tooLong(id, got.v, measure), long = [];
    Object.keys(p.ask).forEach(function (k) {
      if (p.ask[k].kind === 'pick') { if (got.picks[k] && o[k] === first[k]) o[k] = got.picks[k]; }
      else if (!s(o[k]) && got.v[k] && bad.indexOf(k) >= 0) long.push(got.v[k]);
      else if (!s(o[k]) && got.v[k]) { o[k] = got.v[k]; n++; }
    });
    if (o.rows && !anyRow(o) && anyRow(got.v)) { o.rows = got.v.rows; o.rows.forEach(function (c) { c.forEach(function (t) { if (s(t)) n++; }); }); }
    return { v: L.tidy(id, o).v, n: n, long: long, check: got.unsaid.filter(function (k) { return o[k] === first[k]; }).map(function (k) { return o[k]; }) };
  }
  var api = { form: form, schema: schema, ask: ask, numbers: numbers, foreign: foreign, read: read, room: room, merge: merge };
  if (node) module.exports = api; else root.QFFilling = api;
})(typeof window !== 'undefined' ? window : this);
