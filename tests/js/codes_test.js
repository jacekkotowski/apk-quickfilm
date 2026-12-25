// 0.63 tests of js/core/codes.js, the code templates. The R, SQL, Python, Excel and JavaScript of every idea were really run
// by tests/codes/run.py, which wrote tests/codes/ran.json: here every template must still be the one that ran, so a template
// changed without running it again fails. Plain node. Test names are sentences. Run by tests/run.sh.
'use strict';
const fs = require('fs'), path = require('path');
const C = require('../../app/assets/js/core/codes.js');
const ran = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'codes', 'ran.json'), 'utf8')).ideas;
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const len = function (l) { return Array.from(l).length; }, longest = function (t) { return Math.max.apply(null, t.split('\n').map(len)); };

const every = []; C.IDEAS.forEach(function (k) { C.langsOf(k.id).forEach(function (l) { every.push([k.id, l]); }); });
check('there are 12 ideas, each with a name, a sentence to fill and at least two languages', C.IDEAS.length === 12 && C.IDEAS.every(function (k) { return k.name && k.say && C.langsOf(k.id).length >= 2; }));
const changed = every.filter(function (e) { return e[1] !== 'dax' && !(ran[e[0]] && ran[e[0]][e[1]] && ran[e[0]][e[1]].code === C.code(e[0], e[1])); });
check('every template is the one that really ran (tests/codes/run.py --write after a change)', changed.length === 0, changed);
check('every record of a run has an answer, and DAX says that it was not run', every.every(function (e) { const x = ran[e[0]][e[1]]; return e[1] === 'dax' ? /not run/.test(JSON.stringify(x)) : JSON.stringify(x.answer || '').length > 2; }));
const long = every.filter(function (e) { return longest(C.code(e[0], e[1])) > C.MAX; });
check('every line of every template is 18 characters or less', long.length === 0, long);
const blanks = C.IDEAS.filter(function (k) { const said = (k.say.match(/\{(\w+)\}/g) || []).map(function (x) { return x.slice(1, -1); }).filter(function (x, i, l) { return l.indexOf(x) === i; }).sort().join(); return said !== Object.keys(k.ask).sort().join(); });
check('the sentence of every idea has all its blanks and no other', blanks.length === 0, blanks.map(function (k) { return k.id; }));
const unknown = every.filter(function (e) { return (C.idea(e[0]).code[e[1]].join('\n').match(/\{\.?(\w+)\}/g) || []).some(function (x) { return !C.idea(e[0]).ask[x.replace(/[{}.]/g, '')]; }); });
check('no template has a blank its sentence does not ask for', unknown.length === 0, unknown);

// ---- his names ----
const his = { value: 'units sold', group: 'Województwo', table: 'My Sales' };
check('his names are quoted as each language wants them', C.code('total', 'r', his) === '`My Sales` |>\n  summarise(\n    sum(`units sold`),\n    .by = Województwo)' && /SUM\("units sold"\)/.test(C.code('total', 'sql', his)) && /My_Sales\[units sold\]/.test(C.code('total', 'excel', his)) && /'My Sales'\[units sold\]/.test(C.code('total', 'dax', his)) && /My_Sales\.groupby\(/.test(C.code('total', 'python', his)), [C.code('total', 'r', his), C.code('total', 'sql', his)]);
check('a name that is a word of the language is quoted: a column called group or in', /"group"/.test(C.code('total', 'sql', { group: 'group' })) && /`in`/.test(C.code('total', 'r', { group: 'in' })) && !/`region`/.test(C.code('total', 'r')));
check('an empty blank shows the example\'s name, so the code is always whole', C.code('total', 'sql', { group: 'city', value: '', table: '  ' }) === C.code('total', 'sql', { group: 'city' }) && /city/.test(C.code('total', 'sql', { group: 'city' })) && /qty/.test(C.code('total', 'sql', { group: 'city' })));
check('a number is a number, a word is quoted, a date is the language\'s date', /> 1000\b/.test(C.code('keep', 'sql', { limit: '1 000' })) && /> 2\.5/.test(C.code('keep', 'r', { limit: '2,5' })) && /'north'/.test(C.code('keep', 'sql', { limit: 'north', sign: 'is' })) && /"north"/.test(C.code('keep', 'python', { limit: 'north', sign: 'is' })) && /DATE\(2025,1,31\)/.test(C.code('keep', 'excel', { limit: '2025-01-31' })));
check('"is" is = in SQL and Excel, == in R and Python, === in JavaScript', ['sql', 'excel', 'dax', 'r', 'python', 'js'].map(function (l) { return /[^=]===[^=]/.test(C.code('keep', l, { sign: 'is' })) ? 3 : /[^=]==[^=]/.test(C.code('keep', l, { sign: 'is' })) ? 2 : 1; }).join() === '1,1,1,2,2,3');
const wide = { value: 'revenue', group: 'district', table: 'orders', price: 'price_net', weight: 'pieces', time: 'month', col: 'pieces', what: 'district', other: 'people', key: 'staff_no', x: 'floor_m2', y: 'rent', c1: 'reactions', c2: 'reposts', c3: 'answers' };
const over = every.map(function (e) { return [e[0], e[1], longest(C.code(e[0], e[1], wide))]; }).filter(function (x) { return x[2] > C.WIDEST; });
check('names of six to nine letters still give lines of 26 characters at most in every language', over.length === 0, over);
check('a name too long for that gives its whole line, never a cut one: the screen then says so', longest(C.code('total', 'excel', { table: 'orders_of_2025', value: 'revenue_total' })) === 2 + 'orders_of_2025[[revenue_total]],'.length, C.code('total', 'excel', { table: 'orders_of_2025', value: 'revenue_total' }));
check('longer names never lose the code\'s shape: the lines keep their indent', C.code('total', 'excel', wide).split('\n').slice(1).every(function (l) { return /^ {2}/.test(l); }), C.code('total', 'excel', wide));

// ---- what his text is about ----
check('his text says which idea it is about', C.ideaOf('SUMIFS adds up the sales of each region') === 'total' && C.ideaOf('A lookup brings a column from another table') === 'join' && C.ideaOf('The score: a like is 1 point, a comment 30 points') === 'score' && C.ideaOf('It rained all day') === null, [C.ideaOf('SUMIFS adds up the sales of each region'), C.ideaOf('A lookup brings a column from another table')]);
check('and which languages, in the order he names them', C.langsIn('In Excel you write SUMIFS, in DAX a measure').join() === 'excel,dax' && C.langsIn('First SQL, then R with dplyr').join() === 'sql,r' && C.langsIn('Are you sure?').join() === '', [C.langsIn('First SQL, then R with dplyr'), C.langsIn('Are you sure?')]);

console.log('codes_test: ' + (checks - fails) + ' of ' + checks + ' checks passed (' + every.length + ' templates, ' + every.filter(function (e) { return e[1] !== 'dax'; }).length + ' of them really run)');
process.exit(fails ? 1 : 0);
