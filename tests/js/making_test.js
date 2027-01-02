// 0.60: making the film, on the Write page (js/screens/write.js) with a stand-in for the phone: what the app says stands
// above the main button, the finished film opens over the page and opens again another day, the phone is kept awake, and
// a page that Android took away goes on. Each test's name is a sentence that must be true. Run by tests/run.sh.
'use strict';
const B = require('./browser.js');

// The phone, kept in the browser's sessionStorage, so it outlives a page as the phone does. S.x = what the test sets or reads.
const PHONE = `(function(){
  function get(k, d){ var v = sessionStorage.getItem('ph.' + k); return v === null ? d : JSON.parse(v); }
  function put(k, v){ sessionStorage.setItem('ph.' + k, JSON.stringify(v)); }
  function add(k, v){ var l = get(k, []); l.push(v); put(k, l); }
  window.S = { get: get, put: put };
  window.Android = {
    log: function(t){ add('log', t); return 'ok'; },
    filmSave: function(id, json){ if (get('full', false)) return 'error:the phone is full'; sessionStorage.setItem('film.' + id, json); return '/films/' + id + '.json'; },
    filmLoad: function(id){ return sessionStorage.getItem('film.' + id) || ''; },
    filmList: function(){ return JSON.stringify(Object.keys(sessionStorage).filter(function(k){ return k.indexOf('film.') === 0; }).map(function(k){ return k.slice(5); })); },
    filmRemove: function(){ return 'ok'; }, exportFile: function(){ return '/x'; },
    takeList: function(id, key){ return JSON.stringify({ pick: 'take1', takes: [{ name: 'take1', files: ['take1.wav'], info: {} }] }); },
    takePick: function(){ return 'ok'; },
    busy: function(what){ add('busy', what); return 'ok'; },
    pageLost: function(){ return ''; },
    lostTimes: function(what){ return get('lost.' + what, 0); },
    download: function(url, sha, name){ add('download', name); setTimeout(function(){ window.onDownload(name, 'progress', 5e6, 0); window.onDownload(name, 'done', 1, 1); }, 5); return 'started'; },
    depthState: function(){ return get('depth', 'current'); }, depthSave: function(){ return '/x'; },
    cleanState: function(){ return get('clean', 'current'); }, cleanPut: function(id, key, take, at, b){ add('put', [key, take, at, atob(b).length]); return get('putSays', 'ok'); }, cleanDone: function(id, key, take){ add('cleaned', key); return 'ok'; },
    wordsState: function(){ return get('words', 'current'); },
    wordsMake: function(id, key, text){ add('whisper', text); setTimeout(function(){ window.onWords(key, '/x'); }, 5); return 'started'; },
    filmMake: function(id, title, secs, notes){ add('make', { id: id, title: title, secs: JSON.parse(secs), notes: JSON.parse(notes) }); return get('answer', 'started'); },
    filmMade: function(id){ return get('made.' + id, ''); },
    makeState: function(id){ var s = get('state.' + id, ''); if (s.indexOf('error:') === 0) put('state.' + id, ''); return s; },
    filmShare: function(id){ add('share', id); return get('shared', 'ok'); },
    copyText: function(t){ add('copied', t); return get('copySays', 'ok'); },
    geminiAsk: function(task, input){ add('asked', [task, input]); return get('aiSays', 'ok'); }
  };
  document.addEventListener('DOMContentLoaded', function(){
    if (window.QFClean) { window.QFClean.load = function(){ return get('noNet', false) ? Promise.reject(new Error('the model cannot be read')) : Promise.resolve({ free: function(){ add('freed', 1); } }); };
      window.QFClean.run = function(net, url, tick){ add('cleanRun', url); return Promise.resolve(tick(0.5)).then(function(){ add('cleanSays', document.getElementById('make-out').textContent); return { pcm: new Uint8Array(1000000), audio: 10.4, ms: 5 }; }); }; }
    if (window.QFDepth) window.QFDepth.make = function(){ add('depthRun', 1); return Promise.resolve({ png: 'data:image/png;base64,AA', w: 1, h: 1, ms: 1 }); };
  });
})();`;
const words = function (n, w) { return Array(n).fill(w).join(' ') + '.'; };
const film = { version: 1, id: 'coin', title: 'Ten heads', length: 60, rate: 2.14, created: '2026-12-01T00:00:00.000Z', updated: '2026-12-01T00:00:00.000Z', sections: [
  { kind: 'intro', key: 'intro', text: 'Can a fair coin land heads ten times in a row?' }, { kind: 'middle', key: 'sa', text: words(12, 'raz') }, { kind: 'middle', key: 'sb', text: words(12, 'dwa'), photo: { move: 'auto' } },
  { kind: 'middle', key: 'sc', text: words(12, 'trzy') }, { kind: 'middle', key: 'sd', text: words(12, 'cztery') }, { kind: 'outro', key: 'outro', text: 'So a streak is what chance looks like.' }] };
const MADE = JSON.stringify({ file: 'made/coin.mp4', name: 'Ten heads.mp4', where: 'Movies/QuickFilm/Ten heads.mp4', uri: 'content://x', seconds: 40.1, bytes: 9, at: 5, notes: ['2: the photo is flat.'] });

B.run('making_test', async function (p) {
  const check = p.check, js = p.js;
  const put = function (k, v) { return js('S.put(' + JSON.stringify(k) + ',' + JSON.stringify(v) + ')'); };
  const got = function (k) { return js('S.get(' + JSON.stringify(k) + ',[])'); };
  await p.before(PHONE); await p.size(393, 780);
  await p.go('films.html');
  await js('sessionStorage.setItem("film.coin",' + JSON.stringify(JSON.stringify(film)) + ')');

  // ---- 0.70: the room taken out from under his words, once a take, before the film is made ----
  await p.go('write.html?id=coin'); await put('clean', 'needed');
  await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  check('every take that needs it is cleaned from the microphone\'s own sound', (await got('cleanRun')).length === 6 && (await got('cleanRun'))[0] === 'takes/coin/intro/take1.raw.wav', await got('cleanRun'));
  check('the cleaned sound is handed over in order, whole', JSON.stringify((await got('put')).slice(0, 3)) === JSON.stringify([['intro', 'take1', 0, 480000], ['intro', 'take1', 480000, 480000], ['intro', 'take1', 960000, 40000]]) && (await got('cleaned')).length === 6, (await got('put')).slice(0, 4));
  check('it says so, and which part it is at', /^Taking the room out of your voice: 2 of 6/.test((await got('cleanSays'))[1]), await got('cleanSays'));
  check('the networks\' memory is given back, and nothing is noted under the film', (await got('freed')).length === 1 && (await got('make'))[0].notes.length === 0, (await got('make'))[0]);
  await js('window.onMake({t:"error",id:"coin",message:"x"})'); await put('make', []); await put('putSays', 'error:the phone is full');
  await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  check('a take that cannot be cleaned is used as recorded, and the film says so', (await got('make'))[0].notes.length === 6 && /the room was not taken out of your voice \(the phone is full\)/.test((await got('make'))[0].notes[0]), (await got('make'))[0].notes);
  await js('window.onMake({t:"error",id:"coin",message:"x"})'); await put('make', []); await put('noNet', true);
  await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  check('without the filter the film is still made, and it says why once', (await got('make'))[0].notes.length === 1 && /the model cannot be read/.test((await got('make'))[0].notes[0]), (await got('make'))[0].notes);
  await js('window.onMake({t:"error",id:"coin",message:"x"})'); await put('make', []); await put('clean', 'current'); await put('busy', []);

  // ---- in sight ----
  await p.go('write.html?id=coin');
  const top = await p.box('#dock');
  check('nothing is said above the main button while there is nothing to say', top.height < 70, top.height);
  check('there is no film to watch before one was made', (await js('document.getElementById("b-watch").hidden')) === true);
  await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  const say = await p.seen('#make-out'), b = await p.box('#b-make'), m = await p.box('#make-out');
  check('Make film says what it is doing right above its button, wherever the page is', /^Making the film: 0%/.test(say) && m.bottom <= b.top && b.top - m.bottom < 20 && (await js('scrollY')) === 0, [say, m, b]);
  check('and that the phone may be put down: the screen stays on', /You can put the phone down\. The screen stays on until the film is ready\./.test(say), say);
  await js('window.onMake({t:"progress",id:"coin",done:0.45,what:"video"})');
  check('it shows how far it is, in words and as a bar', /^Making the film: 45%/.test(await p.seen('#make-out')) && (await js('document.querySelector("#make-out .progress div").style.width')) === '45%', await p.seen('#make-out'));
  check('Make film cannot be tapped twice', (await js('document.getElementById("b-make").disabled')) === true);
  await js('window.onMake({t:"progress",id:"flood",done:0.9,what:"video"})'); await js('window.onMake({t:"done",id:"flood"})');
  check('another film being made says nothing on this page', /45%/.test(await p.seen('#make-out')) && (await js('document.getElementById("shade").hidden')) === true, await p.seen('#make-out'));
  await put('made.coin', MADE);
  await js('window.onMake({t:"done",id:"coin"})');
  check('the finished film opens over the page with Share film in sight, no scrolling', (await p.seen('#sheet button.main')) === 'Share film' && (await js('document.querySelector("#sheet video").getAttribute("src")')) === 'made/coin.mp4?t=5' && (await js('scrollY')) === 0, await p.txt('#sheet'));
  check('it says where the film is and what was said about it', /It is in your gallery: Movies\/QuickFilm\/Ten heads\.mp4/.test(await p.seen('#sheet')) && /2: the photo is flat\./.test(await p.seen('#sheet')), await p.txt('#sheet'));
  check('the note about the work is gone', (await p.txt('#make-out')) === '' && (await js('document.getElementById("b-make").disabled')) === false);
  await p.until('/does not play/.test(document.getElementById("sheet").textContent)');
  check('a film that does not play here says so, with the code, and where it is', /The film does not play here \(error 4/.test(await p.txt('#sheet')) && /It is in your gallery\./.test(await p.txt('#sheet')), await p.txt('#sheet'));
  await p.tap('Share film');
  check('Share film shares this film', JSON.stringify(await got('share')) === '["coin"]', await got('share'));
  await put('shared', 'error:no space left'); await p.tap('Share film');
  check('a film that cannot be shared says why, on the same sheet', /The film cannot be shared: no space left/.test(await p.seen('#sheet .bad')), await p.txt('#sheet'));
  check('BACK closes the film first and stays on the page, the next BACK leaves it', (await js('[window.onBack(),document.getElementById("shade").hidden,window.onBack()].join()')) === 'true,true,false');

  // ---- again, another day ----
  await p.go('films.html'); await p.go('write.html?id=coin');
  check('a film made before can be watched again: the button stands beside Make film', (await p.seen('#b-watch')) === 'Watch film' && (await p.seen('#b-make')) === 'Make film', await p.txt('#dock'));
  await p.tap('Watch film');
  check('and Share film is there again, with what was said about it', (await p.seen('#sheet button.main')) === 'Share film' && /the photo is flat/.test(await p.txt('#sheet')), await p.txt('#sheet'));
  await p.tap('Close film');
  // 0.62: finished, but the gallery did not take it
  await put('made.coin', JSON.stringify(Object.assign(JSON.parse(MADE), { where: '', uri: '', refused: 'the phone is full' })));
  await p.tap('Watch film');
  check('a film the gallery did not take can be watched, and says why it is not there and what to do', (await js('document.querySelector("#sheet video").getAttribute("src")')) === 'made/coin.mp4?t=5'
    && /It is not in your gallery: the phone is full\. It is kept in the app; Share film puts it there\./.test(await p.seen('#sheet')) && !/It is in your gallery/.test(await p.txt('#sheet')), await p.txt('#sheet'));
  await put('shared', 'ok'); await put('made.coin', MADE); await p.tap('Share film');
  check('once it was shared it says where in the gallery it is', /It is in your gallery: Movies\/QuickFilm\/Ten heads\.mp4/.test(await p.seen('#sheet')) && !/not in your gallery/.test(await p.txt('#sheet')), await p.txt('#sheet'));
  await p.tap('Close film');
  await put('made.coin', ''); await p.tap('Watch film');
  check('a film whose file is gone says so and takes the button away', /not on the phone/.test(await p.seen('#err')) && (await js('document.getElementById("b-watch").hidden')) === true, await p.txt('#err'));

  // ---- 0.75: the title and the notes for YouTube, from the finished film ----
  const ans = function (o) { return js('window.onGemini(' + JSON.stringify(Object.assign({ t: 'done', task: 'notes', by: 'Gemini Flash.' }, o)) + ')'); };
  const yt = function (id) { return js('document.getElementById("yt-' + id + '").value'); };
  await put('made.coin', MADE); await p.go('write.html?id=coin'); await p.tap('Watch film'); await p.tap('☢️ YouTube text');
  check('the window opens over the film with his title and words at once, while Gemini writes', (await yt('title')) === 'Ten heads' && /^Can a fair coin land heads ten times in a row\?\n\n#Shorts$/.test(await yt('notes')) && /Gemini is writing it/.test(await p.seen('#yt-say')) && (await got('asked')).length === 1 && (await got('asked'))[0][0] === 'notes', [await yt('notes'), await p.txt('#yt-say')]);
  await ans({ answer: JSON.stringify({ lead: 'A fair coin has no memory.', points: [{ text: 'So a streak is what chance looks like.', source: '' }, { text: 'It happens once in 1,024 tries.', source: '' }], title: 'x', title_tags: ['chance'], tags: ['statistics'] }) });
  check('the answer stands in the two boxes, with what was left out and why', (await yt('title')) === 'Ten heads #chance' && /^A fair coin has no memory\.\n\n• So a streak/.test(await yt('notes')) && /#chance #statistics #Shorts$/.test(await yt('notes')) && /Left out, with a number that is not in your text: It happens once in 1,024 tries\./.test(await p.seen('#yt-say')), [await yt('title'), await yt('notes'), await p.txt('#yt-say')]);
  check('each box says how full it is', (await js('[].map.call(document.querySelectorAll(".yt .count"),function(c){return c.textContent}).join("|")')) === '17 / 100|' + (await yt('notes')).length + ' / 5,000', await js('[].map.call(document.querySelectorAll(".yt .count"),function(c){return c.textContent}).join("|")'));
  await p.tap('Copy title'); await p.tap('Copy notes');
  check('Copy puts each text on the clipboard, and says so', JSON.stringify(await got('copied')) === JSON.stringify([await yt('title'), await yt('notes')]) && (await js('document.querySelectorAll(".yt .ythead button")[1].textContent')) === 'Copied ✓', await got('copied'));
  await p.type('#yt-title', 'Ten <heads> ' + 'x'.repeat(100));
  check('a title too long says by how much, in red; < and > become ‹ and ›', /112 \/ 100: YouTube takes 12 fewer/.test(await p.seen('.yt .count.over')) && /^Ten ‹heads›/.test(await yt('title')), [await p.txt('.yt .count'), await yt('title')]);
  await p.type('#yt-title', 'Mine');
  await put('aiSays', 'error:No Gemini key yet.'); await p.tap('☢️ Write it again');
  check('a refused request says why and his text stays', /No Gemini key yet\./.test(await p.seen('#yt-say')) && (await yt('title')) === 'Mine', await p.txt('#yt-say'));
  await put('aiSays', 'ok'); await p.tap('☢️ Write it again'); await ans({ answer: '{"lead":"Chance makes streaks."}' });
  check('a new text leaves a way back to the old one', (await yt('title')) === 'Ten heads' && /^Chance makes streaks\./.test(await yt('notes')), [await yt('title'), await yt('notes')]);
  await p.tap('Put the old one back');
  check('and it comes back', (await yt('title')) === 'Mine' && /^A fair coin has/.test(await yt('notes')), await yt('title'));
  check('BACK closes the window first, then the film', (await js('[window.onBack(),document.getElementById("youtube").hidden,document.getElementById("shade").hidden,window.onBack(),document.getElementById("shade").hidden].join()')) === 'true,true,false,true,true');
  await js('window.dispatchEvent(new Event("pagehide"))'); await p.go('write.html?id=coin'); await put('asked', []); await p.tap('Watch film'); await p.tap('☢️ YouTube text');
  check('another day his text is still there and Gemini is not asked again', (await yt('title')) === 'Mine' && (await got('asked')).length === 0, [await yt('title'), await got('asked')]);
  await js('window.onBack();window.onBack()');

  // ---- 0.75: a text with its title on top and its sources below ----
  await js('sessionStorage.setItem("film.duck",' + JSON.stringify(JSON.stringify({ version: 1, id: 'duck', title: 'Untitled film', length: 60, rate: 2.14, created: film.created, updated: film.updated, sections: [{ kind: 'intro', key: 'intro', text: '' }, { kind: 'middle', key: 'sa', text: '' }, { kind: 'outro', key: 'outro', text: '' }] })) + ')');
  await p.go('write.html?id=duck'); await js('document.getElementById("more").open=true');
  await js('document.getElementById("paste").value="Why ducks float\\n\\nFeathers hold air [1].\\n\\nOil keeps water out [2].\\n\\nSoap sinks the duck.\\n\\nSources\\n1. Swann: abstract\\n2. Jacob";var d=new DataTransfer();d.setData("text/html","<ol><li>Swann: <a href=\\"https://a.example/1\\">abstract</a></li></ol>");document.getElementById("paste").dispatchEvent(new ClipboardEvent("paste",{clipboardData:d}));document.getElementById("b-split").click()');
  const kept = JSON.parse(await js('(window.dispatchEvent(new Event("pagehide")),sessionStorage.getItem("film.duck"))'));
  check('Paste and split takes the title, keeps the sources with the address behind the word, and says so', kept.title === 'Why ducks float' && (await js('document.getElementById("title").value')) === 'Why ducks float' && JSON.stringify(kept.sources) === '["1. Swann: abstract https://a.example/1","2. Jacob"]' && kept.sections.map(function (s) { return s.text; }).join('|') === 'Feathers hold air.|Oil keeps water out.|Soap sinks the duck.'
    && /Your first line is the title\. 2 sources are kept for YouTube, not read out loud\./.test(await p.seen('#toast')), [kept, await p.txt('#toast')]);

  await p.go('write.html?id=coin');
  // ---- what went wrong, in sight too ----
  await put('answer', 'error:Section 2 has no take.'); await p.tap('Make film'); await p.until('/no take/.test(document.getElementById("make-out").textContent)');
  check('a film that cannot be made says why above the button, which works again', (await p.seen('#make-out')) === 'Section 2 has no take.' && (await js('document.getElementById("b-make").disabled')) === false, await p.txt('#make-out'));
  await put('answer', 'started'); await p.tap('Make film'); await p.until('/0%/.test(document.getElementById("make-out").textContent)');
  await js('window.onMake({t:"error",id:"coin",message:"no space left on the phone"})');
  check('a film that failed on the way says why', (await p.seen('#make-out')) === 'The film was not made: no space left on the phone', await p.txt('#make-out'));
  await js('scrollTo(0,document.documentElement.scrollHeight)'); await js('window.Android.exportFile=function(){return "error:disk full"}');
  await js('document.getElementById("b-export").click()');
  const e = await p.box('#err'), b2 = await p.box('#b-make');
  check('any other fault is said above the button too, at the end of the page as at its top', /disk full/.test(await p.seen('#err')) && e.bottom <= b2.top && (await js('scrollY')) > 300, [await p.txt('#err'), e, b2]);
  await p.type('#sec-1', words(11, 'raz'));
  check('the next change takes the fault away', (await p.txt('#err')) === '', await p.txt('#err'));
  await js('document.getElementById("sec-2").focus();document.getElementById("sec-2").setSelectionRange(20,20);[].filter.call(document.querySelectorAll("#sections .card:nth-child(3) .editrow button"),function(b){return b.textContent==="Split here"})[0].click()');
  const t = await p.box('#toast'), d = await p.box('.dockrow');
  check('Undo stands above the button and covers nothing', /split in two/.test(await p.seen('#toast')) && t.bottom <= d.top, [t, d]);
  await p.tap('Undo');

  // ---- made while he was away ----
  await put('state.coin', 'making'); await p.go('write.html?id=coin');
  check('coming back while the film is being made, the page says so and Make film waits', /^Making the film/.test(await p.seen('#make-out')) && (await js('document.getElementById("b-make").disabled')) === true, await p.txt('#make-out'));
  await js('window.onMake({t:"progress",id:"coin",done:0.8,what:"video"})');
  check('and goes on with how far it is', /80%/.test(await p.seen('#make-out')), await p.txt('#make-out'));
  // 0.63: no room for his words: he is told, and they are saved by themselves once there is room
  await p.go('write.html?id=coin'); await put('full', true); await p.type('#sec-0', 'Ten heads in a row?'); await p.sleep(1100);
  check('a film that cannot be saved says why, where he sees it, and that it goes on trying', (await p.seen('#err')) === 'Not saved: the phone is full. Make room: the app keeps trying.' && (await p.seen('#status')) === 'Not saved', [await p.txt('#err'), await p.txt('#status')]);
  await put('full', false); await p.until('document.getElementById("status").textContent === "Saved ✓"');
  check('once there is room his words are saved by themselves and the line is gone', (await p.txt('#status')) === 'Saved ✓' && (await p.txt('#err')) === '' && JSON.parse(await js('sessionStorage.getItem("film.coin")')).sections[0].text === 'Ten heads in a row?', [await p.txt('#status'), await p.txt('#err')]);
  await put('state.coin', 'error:the phone is full'); await p.go('write.html?id=coin');
  check('a film that failed while he was away says why, once', (await p.seen('#make-out')) === 'The film was not made: the phone is full', await p.txt('#make-out'));
  await put('state.coin', ''); await p.go('write.html?id=coin');
  check('and not again', (await p.txt('#make-out')) === '', await p.txt('#make-out'));

  // ---- the phone stays awake, and knows what the page was doing ----
  await js('sessionStorage.setItem("film.coin",' + JSON.stringify(JSON.stringify(film)) + ')');   // its text was changed above
  await put('depth', 'needed'); await put('words', 'needed'); await put('busy', []); await put('make', []);
  await p.go('write.html?id=coin'); await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  const did = await got('busy');
  check('the phone is told what the page does for the film, step by step, and when it is done', JSON.stringify(did.filter(function (x, k) { return x !== did[k - 1]; })) === JSON.stringify(['slides', 'download', 'depth sb', 'words intro', 'words sa', 'words sb', 'words sc', 'words sd', 'words outro', '']), did);
  check('with nothing gone wrong the film gets no notes', JSON.stringify((await got('make'))[0].notes) === '[]', (await got('make'))[0].notes);
  // The page was taken away twice while it timed his words: the third time that work is left out, and the film says so.
  await put('lost.words', 1); await put('whisper', []); await put('make', []); await p.go('write.html?id=coin'); await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  check('taken away once, the page tries that work again', (await got('whisper')).length === 6, await got('whisper'));
  await put('lost.words', 2); await put('lost.depth', 2); await put('whisper', []); await put('depthRun', []); await put('make', []); await p.go('write.html?id=coin'); await p.tap('Make film'); await p.until('S.get("make",[]).length===1');
  const notes = (await got('make'))[0].notes;
  check('taken away twice, it leaves that work out and the film is made', (await got('whisper')).length === 0 && (await got('depthRun')).length === 0 && notes.length === 2, notes);
  check('and the film says what was left out and why', notes[0] === 'The photos are flat: the phone closed this page twice while it did that.' && notes[1] === 'Captions and slides are timed by letters: the phone closed this page twice while it did that.', notes);
});
