// 0.63: what "Slide N" opens (app/assets/js/screens/pictures.js), in headless Chrome at his phone's size (393 x 800, the
// keyboard leaves 470): choose a picture, fill its blanks, for someone in a hurry. What fits, what a tap on a word does and
// what a filled form draws: library_test.js. ☢️ Code among the pictures: slides_test.js. A photo's way: screens_test.js.
'use strict';
const B = require('./browser.js');
const TEXT = ['Who decides what you see?', 'A like is worth 1 point, an emoji 5 points and a comment 30 points. So the one who argues with you helps you the most.',
  'You add them up with SUMIFS for one group. A measure does it for all of them.', '20 of 1,000 women are ill, and the test finds nearly all of them.', 'So argue politely.'];

B.run('pictures_test', async function (p) {
  const check = p.check, js = p.js;
  const film = function () { return js('JSON.parse(localStorage.getItem("qf.film.pics"))'); };
  const saved = async function () { await p.sleep(1000); return film(); };   // the page saves 0.8 s after the last change
  const page = async function () {
    await p.go('films.html');
    await js('(function(){var F=window.QFFilm,f=F.fromText("How a post travels",60,' + JSON.stringify(TEXT.join('\n\n')) + ',{intro:true,outro:true}); f.id="pics"; F.ensureKeys(f); localStorage.clear(); localStorage.setItem("qf.film.pics",F.toJSON(f));})()');
    await p.go('write.html?id=pics'); await p.until('document.getElementById("slidestat-3")');
  };
  // The first card (or name) of this picture that can be seen, tapped.
  const card = async function (name) {
    const ok = await js('(function(){var b=[].filter.call(document.querySelectorAll(".piccard,.names button"),function(b){return b.textContent.replace("✓ ","")===' + JSON.stringify(name) + '&&b.offsetParent})[0];if(!b)return false;b.click();return true})()');
    check('the picture "' + name + '" can be tapped', ok); await p.sleep(60);
  };
  const word = async function (w) { await js('[].filter.call(document.querySelectorAll(".word"),function(b){return b.textContent===' + JSON.stringify(w) + '})[0].click()'); await p.sleep(40); };
  // A real press of the finger at the middle of an element (only this moves the focus, and only this is stopped by "inert").
  const press = async function (sel, text) {
    const at = await js('(function(){var e=[].filter.call(document.querySelectorAll(' + JSON.stringify(sel) + '),function(e){return ' + (text == null ? 'true' : 'e.textContent===' + JSON.stringify(text)) + '&&e.offsetParent})[0],r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()');
    for (const t of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type: t, x: at[0], y: at[1], button: 'left', buttons: t === 'mousePressed' ? 1 : 0, clickCount: 1 });
    await p.sleep(60);
  };
  const enter = async function () { for (const t of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type: t, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: t === 'keyDown' ? '\r' : undefined }); await p.sleep(40); };
  const main = function () { return p.txt('#pics-main'); };
  const head = function () { return p.txt('.picshead b'); };
  const open = function () { return js('!document.getElementById("pics").hidden'); };
  const vals = function () { return js('[].map.call(document.querySelectorAll(".picrow:not(.heads)"),function(r){return [].map.call(r.querySelectorAll("input"),function(f){return f.value}).join("|")})'); };
  const stat = function (n) { return p.txt('#slidestat-' + n); };
  await p.size(393, 800);

  // ---- looking changes nothing ----
  await page();
  await js('window.scrollTo(0, 300)'); await p.sleep(60);
  const y0 = await js('scrollY'), f0 = JSON.stringify(await film());
  await p.tap('Slide 2');
  check('"Slide 2" opens the pictures over the whole page, and the page behind cannot be touched', await js('(function(){var r=document.getElementById("pics").getBoundingClientRect();return r.top===0&&r.left===0&&r.width===innerWidth&&r.height===innerHeight&&[[20,20],[200,400],[200,790]].every(function(q){return !!document.elementFromPoint(q[0],q[1]).closest("#pics")})&&document.querySelector(".wrap").inert&&document.getElementById("dock").inert})()'));
  check('it says which slide this is and shows his own words', (await head()) === 'Slide 2' && (await p.txt('.saidline')) === TEXT[2], [await head(), await p.txt('.saidline')]);
  await js('[].forEach.call(document.querySelectorAll(".shelves button"),function(b){if(b.textContent!=="Photo")b.click()})');
  await card('Total for each group'); await p.tap('‹ All pictures'); await p.tap('‹ Back');
  check('looking around and going back changes nothing in the film, says nothing, and the page is where it was', !(await open()) && (await js('scrollY')) === y0 && y0 > 100 && JSON.stringify(await saved()) === f0 && (await p.txt('#toast')) === '' && !(await js('document.querySelector(".wrap").inert')), [await js('scrollY'), y0, await p.txt('#toast')]);

  // ---- what fits comes first, with his own numbers: two taps ----
  await p.tap('Slide 1');
  const first = await js('(function(){var h=document.querySelector(".picsbody h2"),c=document.querySelector(".piccards .piccard");return [h.textContent,c.textContent,c.getBoundingClientRect().bottom<innerHeight/2]})()');
  check('what fits his text is at the top, without scrolling', JSON.stringify(first) === JSON.stringify(['Fits your text', 'Bars', true]), first);
  check('eight shelves, one open', JSON.stringify(await js('[].map.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent})')) === JSON.stringify(['Plots', 'Numbers', 'Tests', 'Map', 'Words', 'Symbols', 'Code', 'Photo']) && (await js('document.querySelectorAll(".shelves button.on").length')) === 1);
  await js('document.querySelector(".piccards .piccard").click()'); await p.sleep(60);
  check('the card opens as a form filled with his own names and numbers', JSON.stringify(await vals()) === JSON.stringify(['like|1', 'emoji|5', 'comment|30', '|']) && (await head()) === 'Slide 1: Bars', await vals());
  check('nothing is changed yet, and the one button says "Use it"', (await main()) === 'Use it' && JSON.stringify(await saved()) === f0, await main());
  await p.tap('Use it');
  check('"Use it" goes back to the page, which says what changed, with Undo', !(await open()) && /^Slide 1 is now Bars\./.test(await p.txt('#toast')) && (await stat(1)) === 'Bars', [await p.txt('#toast'), await stat(1)]);
  let f = await saved();
  check('the film has the picture and the form it was filled in', f.sections[1].slide.recipe === 'P01' && f.sections[1].slide.form.pic === 'bars' && f.sections[1].slide.form.v.rows.length === 3 && !f.sections[1].fill, f.sections[1]);
  check('its last step is drawn small beside "Slide 1"', await p.until('document.querySelector("#slidethumb-1 img")'));
  await p.tap('Undo');
  check('Undo takes the picture away again', (await saved()).sections[1].slide === undefined && (await stat(1)) === 'Your face', await stat(1));

  // ---- typing: a whole picture is the slide at once, a broken one never is ----
  await p.tap('Slide 1'); await js('document.querySelector(".piccards .piccard").click()'); await p.sleep(60);
  await p.type('#f-rows-1-1', '7');
  check('from the first change the picture is his slide, and the button says "Done"', (await main()) === 'Done' && (await saved()).sections[1].slide.params.rows[1].value === 7, await main());
  const long = 'What a like, an emoji and a comment are worth to the one who counts them all day and all night long';
  await p.type('#f-title', long);
  f = await saved();
  check('a title that does not fit is told in red above the button, and the film keeps what it had before this picture, never half a title', /too long|Too much|do not fit/.test(await p.txt('.picsfoot .bad')) && /too long|Too much|do not fit/.test(await p.seen('.picsfoot .bad')) && f.sections[1].slide === undefined && f.sections[1].fill.v.title === long, [await p.txt('.picsfoot .bad'), f.sections[1]]);
  await p.type('#f-title', 'What it is worth');
  check('shortened, it is the slide again and the red line is gone', (await p.txt('.picsfoot .bad')) === '' && (await saved()).sections[1].slide.title === 'What it is worth' && (await film()).sections[1].fill === undefined);
  await p.type('#f-rows-0-1', 'few');
  check('a word where a number belongs is told at once', (await p.txt('.picsfoot .bad')) === '"few" is not a number (like).' || (await p.txt('.picsfoot .bad')) === '"few" is not a number.', await p.txt('.picsfoot .bad'));
  await p.type('#f-rows-0-1', '1');
  // the star: which one matters
  const stars = function () { return js('[].map.call(document.querySelectorAll(".starbtn"),function(b){return b.disabled?"-":b.classList.contains("on")?"on":"off"}).join(" ")'); };
  check('the largest has the star by itself, an empty row has none', (await stars()) === 'off off on -', await stars());
  await js('document.querySelectorAll(".starbtn")[1].click()'); await p.sleep(40);
  check('a tap on another star makes that one gold in the picture', (await stars()) === 'off on off -' && (await saved()).sections[1].slide.params.mark === 1, await stars());
  await p.tap('Done');
  check('a changed picture has Undo too', /^Slide 1 is now Bars\./.test(await p.txt('#toast')) && (await js('!![].filter.call(document.querySelectorAll("#toast button"),function(b){return b.textContent==="Undo"}).length')), await p.txt('#toast'));

  // ---- his own slide opens straight as its form; BACK ----
  await p.tap('Slide 1');
  check('the slide he has opens as its form', (await head()) === 'Slide 1: Bars' && JSON.stringify(await vals()) === JSON.stringify(['like|1', 'emoji|7', 'comment|30', '|']) && (await main()) === 'Done', [await head(), await vals(), await main()]);
  check('BACK from there is back to the page', (await js('window.onBack()')) === true && !(await open()));
  check('BACK on the page itself is the phone\'s', (await js('window.onBack()')) === false);
  await p.tap('Slide 1'); await p.tap('‹ All pictures');
  check('the picture he has is marked', (await js('document.querySelector(".piccard.on").textContent')) === '✓ Bars');
  await card('Curve');
  check('another picture with the same blanks takes his rows over', JSON.stringify(await vals()) === JSON.stringify(['like|1', 'emoji|7', 'comment|30', '|']) && (await head()) === 'Slide 1: Curve', await vals());
  check('BACK from a picture he only looks at is back to the pictures, then to the page', (await js('window.onBack()')) === true && (await head()) === 'Slide 1' && (await js('window.onBack()')) === true && !(await open()));
  check('and the slide is still Bars', (await saved()).sections[1].slide.form.pic === 'bars');

  // ---- only blanks to fill: his words are tapped in ----
  await p.tap('Slide 1'); await p.tap('‹ All pictures'); await card('Bubbles');
  check('an empty picture shows its example, pale, and says "Example"', (await js('document.querySelector(".picshow canvas").className')) === 'pale' && (await p.seen('.pictag')) === 'Example');
  check('the button says how much is missing', (await main()) === 'Fill 9 blanks', await main());
  await js('document.getElementById("pics-main").click()'); await p.sleep(40);
  check('and brings him to the first blank', (await js('document.activeElement.id')) === 'f-rows-0-0', await js('document.activeElement.id'));
  await press('.word', 'like');
  check('a tapped word goes into the blank, and he can go on typing in the next one', (await js('document.getElementById("f-rows-0-0").value')) === 'like' && (await js('document.activeElement.id')) === 'f-rows-0-1', await js('document.activeElement.id'));
  await press('.word.num', '1'); await press('.word.num', '5');
  check('numbers go into numbers', JSON.stringify((await vals())[0]) === '"like|1|5|"' && (await main()) === 'Fill 6 blanks', [await vals(), await main()]);
  await p.tap('‹ All pictures');
  check('the picture he began is kept while he looks at others', JSON.stringify((await film()).sections[1].fill || null) !== undefined && (await js('[].some.call(document.querySelectorAll(".piccard"),function(b){return b.textContent==="Bubbles"})')));
  await p.tap('‹ Back');
  check('a picture that is not whole: the page says what is missing and what the film shows until then', (await p.txt('#toast')) === 'Bubbles still needs 6 blanks. Until then the film shows Bars.' && (await stat(1)) === '6 blanks' && /todo/.test(await js('document.getElementById("slidestat-1").className')), [await p.txt('#toast'), await stat(1)]);
  f = await saved();
  check('in the film it waits beside the slide he had', f.sections[1].slide.form.pic === 'bars' && f.sections[1].fill.pic === 'bubbles' && f.sections[1].fill.v.rows.length === 1, f.sections[1]);
  await p.go('write.html?id=pics'); await p.until('document.getElementById("slidestat-1")');
  await p.tap('Slide 1');
  check('after a restart it opens as he left it', (await head()) === 'Slide 1: Bubbles' && (await vals())[0] === 'like|1|5|' && (await main()) === 'Fill 6 blanks', [await head(), await vals(), await main()]);
  await js('(function(){var v=["emoji","5","9","","comment","30","2"];[["1-0","1-1","1-2","1-3","2-0","2-1","2-2"]][0].forEach(function(id,k){var e=document.getElementById("f-rows-"+id);e.value=v[k];e.dispatchEvent(new Event("input"))})})()'); await p.sleep(40);
  check('filled, it takes the place of the old slide', (await main()) === 'Done' && (await saved()).sections[1].slide.form.pic === 'bubbles' && (await film()).sections[1].fill === undefined && (await p.seen('.pictag')) === '', await main());
  check('and a row more waits to be filled', (await vals()).length === 4, await vals());

  // ---- the keyboard: the picture, the blank and the button stay in sight ----
  await p.size(393, 470); await js('document.getElementById("f-rows-2-1").focus()'); await js('window.dispatchEvent(new Event("resize"))'); await p.sleep(80);
  const kb = await js('(function(){var q=function(s){var r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]};return {pic:q(".picshow canvas"),blank:q("#f-rows-2-1"),body:q(".picsbody"),main:q("#pics-main")}})()');
  check('with the keyboard open the picture, the blank he writes in and the button are all in sight', kb.pic[0] >= 0 && kb.pic[1] - kb.pic[0] >= 90 && kb.blank[0] >= kb.body[0] && kb.blank[1] <= kb.body[1] && kb.main[1] <= 470 && kb.main[1] - kb.main[0] >= 40, kb);
  check('the signs the keyboard hides stand beside the button, with "Remove row"', JSON.stringify(await js('[].map.call(document.querySelectorAll(".pickeys button"),function(b){return b.textContent})')) === JSON.stringify(['%', 'Remove row']));
  await js('document.getElementById("f-rows-2-1").setSelectionRange(2,2)');
  await press('.pickeys button', '%');
  check('"%" goes in at the cursor and the keyboard stays', (await js('[document.getElementById("f-rows-2-1").value,document.activeElement.id].join()')) === '30%,f-rows-2-1', await js('[document.getElementById("f-rows-2-1").value,document.activeElement.id].join()'));
  await enter();
  check('Enter goes to the next blank', (await js('document.activeElement.id')) === 'f-rows-2-2', await js('document.activeElement.id'));
  await press('.pickeys button', 'Remove row');
  check('"Remove row" takes the row out', JSON.stringify(await vals()) === JSON.stringify(['like|1|5|', 'emoji|5|9|', '|||']), await vals());
  await js('document.activeElement.blur()'); await p.size(393, 800);

  // ---- away from his own picture: the app's choice, or none ----
  await p.tap('‹ All pictures');
  await js('[].filter.call(document.querySelectorAll(".quiet button"),function(b){return /^No picture, only my words/.test(b.textContent)})[0].click()'); await p.sleep(60);
  check('"No picture, only my words" is one tap', !(await open()) && /^Slide 1 is off: the film shows only your words\./.test(await p.txt('#toast')) && (await stat(1)) === 'No slide', await p.txt('#toast'));
  f = await saved(); check('and stays so in the film', f.sections[1].noSlide === true && !f.sections[1].slide && !f.sections[1].fill, f.sections[1]);
  await p.type('#sec-1', 'Say it.\nShow it.\nStop.'); await p.tap('Slide 1');
  await js('[].filter.call(document.querySelectorAll(".quiet button"),function(b){return /^Let the app choose from my text/.test(b.textContent)})[0].click()'); await p.sleep(60);
  check('"Let the app choose from my text" is one tap and says what it chose', /^Slide 1 is left to the app: Points\./.test(await p.txt('#toast')) && (await stat(1)) === 'Points' && !(await saved()).sections[1].noSlide, await p.txt('#toast'));
  await p.tap('Slide 1');
  check('what the app chose is marked, and can be opened and changed', (await js('document.querySelector(".piccard.on").textContent')) === '✓ Points');
  await js('document.querySelector(".piccard.on").click()'); await p.sleep(60);
  check('its form has his lines', JSON.stringify(await vals()) === JSON.stringify(['Say it.', 'Show it.', 'Stop.', '']) && (await main()) === 'Use it', [await vals(), await main()]);
  // "Play": the steps one after another
  await js('(function(){window.__k=[];var t=QFSlides.thumb;QFSlides.thumb=function(c,s,x,k,a){window.__k.push(k==null?"all":k);return t(c,s,x,k,a)}})()');
  await p.tap('▶ Play'); await p.sleep(3100);
  check('"▶ Play" shows the steps one after another and stops at the last', JSON.stringify(await js('window.__k')) === '[0,1,2,3]', await js('window.__k'));
  check('a tap on it in the moment a blank becomes empty does nothing', (await js('(function(){var bad="";window.onerror=function(m){bad=m};["f-rows-1-0","f-rows-2-0"].forEach(function(id){var f=document.getElementById(id);f.value="";f.dispatchEvent(new Event("input",{bubbles:true}))});[].filter.call(document.querySelectorAll("#pics button"),function(b){return b.textContent==="\u25b6 Play"})[0].click();window.onerror=null;return bad})()')) === '');
  await p.type('#f-rows-1-0', 'Show it.'); await p.type('#f-rows-2-0', 'Stop.');
  await js('window.onBack()'); await js('window.onBack()');

  // ---- code: only the names to fill, the languages chosen by a tap ----
  await p.tap('Slide 2');
  check('his words about SUMIFS and a measure bring the total in Excel and DAX', (await js('document.querySelector(".piccards .piccard").textContent')) === 'Total for each group');
  await js('document.querySelector(".piccards .piccard").click()'); await p.sleep(60);
  const on = function () { return js('[].map.call(document.querySelectorAll(".piclangs button.on"),function(b){return b.textContent}).join()'); };
  check('it is whole as it is, in the two languages he names', (await main()) === 'Use it' && (await on()) === 'Excel,DAX', [await main(), await on()]);
  await p.type('#f-value', 'points'); await p.type('#f-table', 'posts');
  f = await saved();
  check('a name he fills in stands in both pieces of code', /posts\[points\]/.test(f.sections[2].slide.a) && /posts\[points\]/.test(f.sections[2].slide.b), f.sections[2].slide);
  await js('[].filter.call(document.querySelectorAll(".piclangs .bar:nth-child(2) button"),function(b){return b.textContent==="Python"})[0].click()'); await p.sleep(60);
  check('another language is one tap', (await on()) === 'Excel,Python' && /posts/.test((await saved()).sections[2].slide.b) && (await film()).sections[2].slide.langs[1] === 'python', (await film()).sections[2].slide);
  await js('[].filter.call(document.querySelectorAll(".piclangs .bar:nth-child(1) button"),function(b){return b.textContent==="Python"})[0].click()'); await p.sleep(60);
  check('the same language chosen twice changes places', (await on()) === 'Python,Excel', await on());
  check('it says where the view moves, and how to choose that', /^The view moves to Excel in the middle of your words\. Say "Excel" in your text to choose the moment\.$/.test(await p.txt('.picnote')), await p.txt('.picnote'));
  await p.tap('Done');
  await p.tap('Slide 3'); await js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent==="Code"})[0].click()'); await card('Weighted average');
  check('the languages he chose last are chosen for the next code', (await on()) === 'Python,Excel', await on());
  await js('window.onBack()'); await js('window.onBack()');

  // ---- Make film does not pass over an unfinished picture in silence ----
  await p.tap('Slide 3'); await js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent==="Plots"})[0].click()'); await card('Bars'); await word('women'); await js('window.onBack()'); await js('window.onBack()');
  await js('(function(){var A=window.Android=window.Android||{};A.filmMake=function(id,t,s,n){window.__notes=JSON.parse(n);return "started"};A.filmMade=function(){return ""}})()');
  await js('document.getElementById("b-make").click()'); await p.until('window.__notes');
  check('Make film says which picture is not filled in and what the film shows', (await js('window.__notes')).indexOf('Section 3: Bars is not filled in yet, so the film shows you.') >= 0, await js('window.__notes'));

  // ---- a tap in the very first moment, before the form is drawn (a random-tapping test found it) ----
  await page(); await p.tap('Slide 3');
  check('"\u25b6 Play" is not there before the picture is whole, not even in the first moment', (await js('(function(){var b=function(t){return [].filter.call(document.querySelectorAll("#pics button"),function(x){return x.textContent===t})[0]};b("Plots").click();b("Curve").click();var q=b("\u25b6 Play");return !!q&&q.hidden})()')) === true);

  // ---- 0.64: Tests and Map ----
  await p.size(393, 800); await page(); await p.type('#sec-3', 'Of 10,000 women 20 are ill. The test finds 90 percent of them, and gives a false alarm to 5 percent of the healthy.');
  await p.tap('Slide 3');
  check('a test on a crowd in his words: four outcomes comes first', (await js('document.querySelector(".piccards .piccard").textContent')) === 'Four outcomes');
  await js('document.querySelector(".piccards .piccard").click()'); await p.sleep(60);
  check('whole with his numbers, and the note says how many alarms are true', (await main()) === 'Use it' && /^Of 517 alarms 18 are true: about 1 in 29\./.test(await p.txt('.picnote')), [await main(), await p.txt('.picnote')]);
  await p.tap('Use it'); await saved(); await p.tap('Slide 3'); await p.tap('‹ All pictures');
  await js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent==="Tests"})[0].click()'); await card('Cut-off');
  await press('.word.num', '5'); await press('.word.num', '90');
  check('a tap on 5 of "5 percent" writes 5%, and an error of 90% is refused in plain words', (await js('document.getElementById("f-alarms").value+"|"+document.getElementById("f-missed").value')) === '5%|90%' && /under 50%/.test(await p.seen('.picsfoot .bad')), await p.txt('.picsfoot .bad'));
  check('and the film keeps the four outcomes until then', (await saved()).sections[3].slide.recipe === 'P05');
  await p.type('#f-missed', '10'); check('10 is a percent there: the cut-off is the slide', (await saved()).sections[3].slide.recipe === 'P06');
  await p.tap('‹ All pictures'); await js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent==="Map"})[0].click()'); await card('Way back');
  await p.type('#f-there', '1200');
  check('1200 degrees is refused and mils are offered', /Choose mils/.test(await p.seen('.picsfoot .bad')), await p.txt('.picsfoot .bad'));
  await js('(function(){var f=document.getElementById("f-unit");f.value="mils";f.dispatchEvent(new Event("change"))})()'); await p.sleep(60);
  f = await saved(); check('mils chosen: the way back is the slide', (await p.txt('.picsfoot .bad')) === '' && f.sections[3].slide.recipe === 'P08' && f.sections[3].slide.params.full === 6400, f.sections[3].slide);
  await js('window.onBack()'); await js('window.onBack()');

  // ---- 0.65: ☢️ Fill it for me, with a stand-in for Gemini ----
  const fake = function () { return js('window.__asks=[];window.Android={geminiAsk:function(t,x){__asks.push([t,x]);return window.__why||"ok"},log:function(){return "ok"}}'); };
  const reply = async function (a, t) { await js('window.onGemini(' + JSON.stringify(Object.assign({ t: t || 'done', task: 'fill' }, t ? { message: a } : { answer: JSON.stringify(a) })) + ')'); await p.sleep(80); };
  const shelf = function (n) { return js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent===' + JSON.stringify(n) + '})[0].click()'); };
  const helpText = function () { return p.txt('.pichelp .small'); };
  const canTap = function (t) { return js('[].some.call(document.querySelectorAll("button"),function(b){return b.textContent===' + JSON.stringify(t) + '&&b.offsetParent&&!b.disabled})'); };
  const BAGS = 'A scanner checks 2,000 bags a day. Only 40 of them hide something dangerous, and it catches 38 of those.';
  const GAVE = { n: '2,000', ill: '40', found: '38', alarms: '5%', title: '', illName: 'dangerous', wellName: '' };   // the name is too wide for its column in the real font
  await page(); await p.type('#sec-2', BAGS); await p.tap('Slide 2'); await shelf('Tests'); await card('Four outcomes');
  await p.tap('☢️ Fill it for me');
  check('without the phone it says so', (await helpText()) === 'AI help needs the phone.', await helpText());
  await fake(); await js('window.__why="error:No Gemini key yet. Open Settings and paste your key."'); await p.tap('☢️ Fill it for me');
  check('without a key it says where to put one, and nothing waits', /^No Gemini key yet/.test(await helpText()) && await canTap('☢️ Fill it for me'));
  await js('window.__why=""'); await p.tap('☢️ Fill it for me');
  check('one request with his words, and the button waits', await js('__asks.length===2&&__asks[1][0]==="fill"&&JSON.parse(__asks[1][1]).input.indexOf(' + JSON.stringify(BAGS) + ')>0') && !(await canTap('☢️ Fill it for me')) && /^Asking Gemini/.test(await helpText()));
  await p.type('#f-found', '39');
  await reply('gemini-3.5-flash-lite was busy. Asking gemini-3.5-flash...', 'asking');
  check('a second model is asked: he is told', /was busy/.test(await helpText()), await helpText());
  await reply(GAVE);
  check('the empty blanks are filled, his own 39 stays, a made-up 5% does not get in', (await js('["n","ill","found","alarms","illName"].map(function(k){return document.getElementById("f-"+k).value}).join("|")')) === '2,000|40|39||');
  check('it says how many, that the rest is not in his text, and the main button asks for the one left', /^Filled 2 blanks\. Read them once\. The rest is not in your text\. Too long for the picture, so left out: dangerous\.$/.test(await helpText()) && (await main()) === 'Fill 1 blank', [await helpText(), await main()]);
  await p.tap('Undo filling');
  check('Undo takes back only what Gemini filled', (await js('document.getElementById("f-n").value+"|"+document.getElementById("f-found").value')) === '|39');
  await p.tap('☢️ Fill it for me'); await reply('Gemini\'s free limit is reached for now. Try again later.', 'error');
  check('an error is said and he can ask again', /free limit/.test(await helpText()) && await canTap('☢️ Fill it for me'));
  await p.tap('☢️ Fill it for me'); await js('window.onBack()'); await js('window.onBack()'); await reply(GAVE);
  check('he left: the answer waits, and the page says so', (await open()) === false && /Four outcomes for slide 2 is filled/.test(await p.txt('#toast')), await p.txt('#toast'));
  await p.tap('See it');
  check('"See it" opens the picture with the blanks filled', (await head()) === 'Slide 2: Four outcomes' && (await js('document.getElementById("f-n").value')) === '2,000', await head());
  await js('delete window.Android'); await p.type('#f-alarms', '5%'); f = await saved(); await fake();   // without a phone the page keeps the film in localStorage
  check('he adds what was missing: it is the slide, and the button is gone', f.sections[2].slide.recipe === 'P05' && !(await canTap('☢️ Fill it for me')) && (await main()) === 'Done');
  await p.tap('‹ All pictures'); await shelf('Map'); await card('Compass');
  await js('window.__n=__asks.length'); await p.tap('☢️ Fill it for me'); await reply({ compass: '38', unit: 'mils', corr: '40', side: 'west', title: '' });
  check('a choice he does not say is not taken, and he is asked about it', (await js('document.getElementById("f-side").value+document.getElementById("f-unit").value')) === 'eastdegrees' && /Your text does not say "degrees" or "east": is it right\?/.test(await helpText()), await helpText());
  await p.tap('Undo filling'); await p.tap('☢️ Fill it for me'); await reply({ compass: '7', unit: 'mils', corr: '', side: 'west', title: '' });
  check('nothing of the answer stands in his text: said so, nothing changed', /found nothing/.test(await helpText()) && (await js('document.getElementById("f-compass").value')) === '');
  await js('window.onBack()'); await js('window.onBack()');

  // ---- 0.74: symbols are picked from the drawings ----
  const pickOne = function (n) { return js('[].filter.call(document.querySelectorAll(".chest .symbol"),function(b){return b.textContent===' + JSON.stringify(n) + '})[0].click()'); };
  await page(); await p.tap('Slide 3'); await js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent==="Symbols"})[0].click()'); await card('Side by side');
  await p.tap('Fill 1 blank');
  check('the main button opens all the symbols, in groups', (await head()) === 'Pick a symbol' && (await js('document.querySelectorAll(".chest .symbol").length')) === 64 && (await js('document.querySelectorAll(".chest h2").length')) === 6, await head());
  const wide = await js('(function(){var c=document.querySelector(".chest"),b=[].slice.call(c.querySelectorAll("button"));return c.scrollWidth<=c.clientWidth&&b.every(function(x){var r=x.getBoundingClientRect();return r.height>=36&&r.right<=innerWidth&&parseFloat(getComputedStyle(x).fontSize)>=15})})()');
  const sizes = await js('JSON.stringify([document.querySelector(".chest").scrollWidth,document.querySelector(".chest").clientWidth,[].map.call(document.querySelectorAll(".chest button"),function(x){var r=x.getBoundingClientRect();return [x.textContent,Math.round(r.height),Math.round(r.right),getComputedStyle(x).fontSize]}).slice(0,3)])');
  check('they fit the screen and can be hit', wide, sizes);
  await js('window.onBack()'); check('BACK closes them and changes nothing', (await head()) === 'Slide 3: Side by side' && !(await film()).sections[3].fill, await head());
  await js('document.getElementById("f-rows-0-0").click()'); await pickOne('man'); f = await saved();
  check('a symbol alone is the slide already', f.sections[3].slide.recipe === 'T25' && f.sections[3].slide.params.things[0].thing === 'man' && (await main()) === 'Done', f.sections[3]);
  await js('document.getElementById("f-rows-1-0").click()'); await p.tap('Crossed out'); await pickOne('standing woman'); f = await saved();
  check('the second one is crossed out', JSON.stringify(f.sections[3].slide.params.things[1]) === JSON.stringify({ thing: 'standing_woman', off: true, label: '' }), f.sections[3].slide.params);
  await js('document.getElementById("f-rows-1-0").click()'); await p.tap('✓ Crossed out'); await js('window.onBack()'); f = await saved();
  check('and not any more', !f.sections[3].slide.params.things[1].off && /^Symbol: standing woman$/.test(await js('document.getElementById("f-rows-1-0").getAttribute("aria-label")')));
  await p.tap('Done');

  // ---- every picture, on a narrow phone too: nothing runs out of the screen, everything can be hit and read ----
  for (const w of [393, 360]) {
    await p.size(w, 800); await page(); await p.tap('Slide 3');
    const all = await js('(function(){var out=[],bad=[],small=[],B=document.querySelector(".picsbody");'
      + 'function look(what){if(B.scrollWidth>B.clientWidth||document.documentElement.scrollWidth>innerWidth)bad.push(what);'
      + ' [].forEach.call(document.querySelectorAll("#pics button,#pics .blank"),function(e){var r=e.getBoundingClientRect(),z=parseFloat(getComputedStyle(e).fontSize);if(!r.height)return;if(r.right>innerWidth+0.5||r.left<-0.5)bad.push(what+": "+(e.textContent||e.id));if(r.height<36||z<15)small.push(what+": "+(e.textContent||e.id)+" "+Math.round(r.height)+" px, letters "+z)})}'
      + '["Plots","Numbers","Tests","Map","Words","Symbols","Code"].forEach(function(s){var tab=function(){[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent===s})[0].click()},cards=function(){return [].slice.call(document.querySelectorAll(".shelves + div button"))};'
      + ' tab(); look(s); for(var k=0,n=cards().length;k<n;k++){tab(); var name=cards()[k].textContent; cards()[k].click(); look(name);'
      + ' var c=document.querySelector(".picshow canvas"),h=document.querySelector(".picshow").getBoundingClientRect(); out.push(name); document.querySelector(".picshead button").click();}});'
      + 'return {all:out.length,bad:bad,small:small}})()');
    check('every picture\'s form fits a screen ' + w + ' wide', all.all === 39 - 1 && !all.bad.length, all);
    check('every button and blank is at least 36 high with letters of 15 or more (' + w + ' wide)', !all.small.length, all.small);
  }
  check('looking at all of them changed nothing', (await saved()).sections[3].slide === undefined && !(await film()).sections[3].fill, (await film()).sections[3]);
});
