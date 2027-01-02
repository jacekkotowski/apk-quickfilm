// 0.75: the title and the notes for YouTube (js/core/youtube.js) and the pattern in prompts/notes.md. Each name is a sentence
// that must be true. The texts are made up.
'use strict';
const fs = require('fs'), path = require('path'), F = require('../../app/assets/js/core/film.js'), Y = require('../../app/assets/js/core/youtube.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const TEXT = 'Why ducks float\n\nDucks float because their feathers hold air [1]. Oil from a gland keeps the water out [2].\n\nA duck of 1.2 kg pushes 1.2 litres of water aside [3].\n\nSoap takes the oil away, and the duck sinks.\n\nSources\n1. Swann 1990: abstract\n2. Jacob 1976\n3. Archimedes <On Floating Bodies>';
function film() { const f = F.newFilm('', 60); F.pasteInto(f, TEXT, { intro: true, outro: true }); return f; }
const ANS = { lead: 'Soap sinks a duck: it takes the oil away.', points: [{ text: 'Oil from a gland keeps the water out.', source: '2' }, { text: '• A duck of 1.2 kg pushes 1.2 litres of water aside [1].', source: '[1, 3]' }, { text: 'A duck has 12,000 feathers.', source: '1' }],
  title: 'Something else', title_tags: ['#ducks', 'physics', 'Nature'], tags: ['Water Birds', 'ducks', '#science!', '2024', 'Shorts', 'a', 'b'] };
const f = film(), r = Y.read(f, ANS, 40);
check('his title stays word for word, with at most two hashtags', r.title === 'Why ducks float #ducks #physics', r.title);
check('the notes: the lead, a line a fact with the mark his text has there, his sources as he wrote them, the hashtags', r.notes === 'Soap sinks a duck: it takes the oil away.\n\n• Oil from a gland keeps the water out. [2]\n• A duck of 1.2 kg pushes 1.2 litres of water aside. [3]\n\nSources\n1. Swann 1990: abstract\n2. Jacob 1976\n3. Archimedes ‹On Floating Bodies›\n\n#ducks #physics #WaterBirds #science #a #Shorts', r.notes);
check('a line with a number that is not in his text is left out and named', r.out.length === 1 && /12,000/.test(r.out[0]), r.out);
check('a point that says the lead again is left out, and there are at most eight', Y.read(f, Object.assign({}, ANS, { points: [{ text: 'Soap sinks a duck, because it takes the oil away.', source: '' }].concat(['hold', 'air', 'oil', 'gland', 'keeps', 'water', 'out', 'pushes', 'aside', 'feathers'].map(function (w) { return { text: 'Ducks and ' + w, source: '' }; })) }), 40).notes.match(/^• .*/gm).join('|').replace(/ \[[^|]*/g, '') === '• Ducks and hold|• Ducks and air|• Ducks and oil|• Ducks and gland|• Ducks and keeps|• Ducks and water|• Ducks and out|• Ducks and pushes', Y.read(f, ANS, 40).notes);
check('YouTube refuses < and >: none is left', !/[<>]/.test(r.title + r.notes));
check('a film longer than three minutes is no Short', !/#Shorts/.test(Y.read(f, ANS, 200).notes));
const long = film(); F.setTitle(long, Array(20).fill('duck').join(' '));
check('a title of 99 characters keeps its words and takes no hashtag', Y.read(long, ANS, 40).title === long.title && long.title.length === 99, long.title.length);
F.setTitle(long, 'D' + 'u'.repeat(91)); check('a hashtag that does not fit is left out, the one that fits stays', Y.read(long, ANS, 40).title === long.title + ' #ducks' , Y.read(long, ANS, 40).title.length);
const none = film(); none.title = F.UNTITLED;
check('without a title of his Gemini writes one', /^Something else #ducks/.test(Y.read(none, ANS, 40).title) && /TITLE: \(none: write one\)/.test(Y.input(none)));
const many = film(); many.sources = Array(30).fill('1. ' + 's'.repeat(130)); const big = Y.read(many, Object.assign({}, ANS, { points: Array(8).fill({ text: 'Oil keeps the water out. '.repeat(6), source: '2' }) }), 40);
check('notes over 5,000 characters lose points from the end, never a source', big.notes.length <= Y.NOTES_MAX && big.left > 0 && (big.notes.match(/s{130}/g) || []).length === 30, [big.notes.length, big.left]);
check('the app\'s own version: his title, his first sentence, his sources', Y.plain(f, 40).title === 'Why ducks float' && /^Ducks float because their feathers hold air\.\n\nSources\n1\. Swann/.test(Y.plain(f, 40).notes), Y.plain(f, 40));
check('an answer that cannot be read is null', Y.read(f, 'x', 40) === null && Y.read(f, '[]', 40) === null && Y.read(f, '{}', 40) !== null);
check('Gemini gets his title, the film, the whole text with its marks and the sources', /^TITLE: Why ducks float\n\nTHE FILM SAYS:\nDucks float because their feathers hold air\. Oil/.test(Y.input(f)) && /MY FULL TEXT \(\[n\] names a source\):\nDucks float because their feathers hold air \[1\]/.test(Y.input(f)) && /SOURCES:\n1\. Swann/.test(Y.input(f)), Y.input(f));
f.sections.forEach(function (s) { s.text = 'Now this film tells about trains, tickets and stations instead.'; });
check('a whole text that is no longer this film\'s is not sent', Y.full(f) === '' && !/MY FULL TEXT/.test(Y.input(f)));
check('hashtags: letters and digits, words joined, no number alone', JSON.stringify(Y.tags(['#sleep science', 'kawa i sen', 'Żółw', '2024', '', 'sleepScience'], 9)) === '["#SleepScience","#KawaISen","#Żółw"]', Y.tags(['#sleep science', 'kawa i sen', 'Żółw', '2024', '', 'sleepScience'], 9));

// prompts/notes.md: its pattern goes through the same rules, and loses nothing
const md = fs.readFileSync(path.join(__dirname, '../../prompts/notes.md'), 'utf8'), m = /\nINPUT\n([\s\S]*?)\n\nANSWER\n(\{.*\})/.exec(md), a = JSON.parse(m[2]), g = F.newFilm('', 60);
F.pasteInto(g, /TITLE: (.*)/.exec(m[1])[1] + '\n\n' + /MY FULL TEXT.*\n([\s\S]*?)\n\nSOURCES/.exec(m[1])[1] + '\n\nSources\n' + /SOURCES:\n([\s\S]*)/.exec(m[1])[1], { intro: true, outro: true });
const p = Y.read(g, a, 30);
check('the pattern in notes.md keeps its own rules: no line is thrown out, every mark stays', p.out.length === 0 && a.points.every(function (x) { return p.notes.indexOf('• ' + x.text + ' [' + x.source + ']') >= 0; }) && a.lead.length <= 150 && a.points.every(function (x) { return x.text.length <= 160; }), p);
check('notes.md has no INPUT block to fill (the input comes after it)', !/\n## INPUT/.test(md));
console.log('youtube_test: ' + (checks - fails) + ' of ' + checks + ' checks passed'); process.exit(fails ? 1 : 0);
