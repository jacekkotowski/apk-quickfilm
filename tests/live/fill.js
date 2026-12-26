// The live test of "☢️ Fill it for me": invented texts and what each blank should get (written before the first request,
// 2026-12-26). The request and the reading are the app's own (core/filling.js, Gemini.java through Live.java).
//   node tests/live/fill.js input <case>       node tests/live/fill.js check <case> <answer.json>       (fill.sh does both)
'use strict';
const fs = require('fs'), path = require('path'), core = path.join(__dirname, '../../app/assets/js/core/');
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
    want: { value: 'Amount', group: 'Country', table: 'Orders' } }   // not asked yet
};
module.exports = { CASES: CASES };

if (require.main === module) {
  const G = require(core + 'filling.js'), L = require(core + 'library.js'), m = function (t, px) { return String(t).length * px * 0.5; }, c = CASES[process.argv[3]];
  if (process.argv[2] === 'input') process.stdout.write(G.ask(c.pic, c.text));
  else {
    const a = fs.readFileSync(process.argv[4], 'utf8'), got = G.read(c.pic, c.text, a);
    if (!got) { console.log(a); process.exit(1); }
    const r = G.merge(c.pic, L.empty(c.pic), got, m), st = L.state(c.pic, r.v, m);
    const v = Object.assign({}, r.v, r.v.rows ? { rows: r.v.rows.filter(function (q) { return q.some(Boolean); }) } : {});
    console.log('answer ' + a + '\nthrown out: ' + (got.out.join(' | ') || 'nothing') + '; to be checked: ' + (r.check.join(', ') || 'nothing'));
    Object.keys(v).forEach(function (k) { const w = c.want[k], same = JSON.stringify(v[k]) === JSON.stringify(w); console.log((!(k in c.want) ? 'also    ' : same ? 'ok      ' : 'DIFFERS ') + k + ' ' + JSON.stringify(v[k]) + (same || !(k in c.want) ? '' : ' wanted ' + JSON.stringify(w))); });
    console.log('the picture: ' + (st.slide ? 'whole' : st.missing.length ? 'still to fill: ' + st.missing.join(', ') : 'refused: ' + st.problem));
  }
}
