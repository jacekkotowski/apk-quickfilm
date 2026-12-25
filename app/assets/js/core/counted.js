// 0.60: every number in a text with the words that say what it counts, exactly as he wrote them: "50 percent", "$300,000",
// "one in 1,024", "about 130,000 citizens", "week 15". The number slide shows them (film.js autoSlide); until 0.59 it showed
// the digits alone. Plain rules, no AI: after the number, the words up to the first plural ("300 new clients"), else the next
// one ("95 percent accurate"); a word like "of", "is" or "to" ends them. Tried on the 899 sentences of his films in
// ai-film-lab-v2 (2026-12-25). Plain JS, no DOM: the same file runs in the WebView and in node (tests).
(function (root) {
  'use strict';
  function anyOf(list) { return new RegExp('^(?:' + list.trim().split(/\s+/).join('|') + ')$', 'iu'); }

  // Digits, thousands ("1,000,000", "10 000"), a decimal part, an optional %. Not inside a word (H2O, mp4, Covid-19).
  var NUMBER = /(?<![\p{L}\p{N}.,]|\p{L}[-–])(?:\d{1,3}(?:[,. \u00a0]\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(\s?%)?(?![\p{L}\p{N}]|[.,]\d)/gu;

  // Words that are never what a number counts: they end it.
  var STOP = anyOf('the a an and or but nor so yet if then than that this these those there here which who whom whose what when where why how'
    + ' of in on at to for from by with without about over under into onto as is are was were be been being am has have had having do does did'
    + ' will would can could may might must shall should not no only just also even still already it its he she they we you i his her their our your my'
    + ' him them us all any some each every both either one because while until since before after during between against through across around near per'
    + ' gets goes comes takes makes says gives dies knows thinks sees wants needs pays costs means shows keeps begins becomes'
    + ' went came got made said gave took knew thought saw wanted needed paid spent meant showed kept began became died'
    + ' i oraz lub albo ale a że bo więc jednak niż to ta ten te ci tym tego tej się jest są był była było były będzie ma mają miał miała mieli może można'
    + ' nie w we z ze na do od po za pod nad przed przy przez dla o u bez między jak gdy kiedy gdzie który która które którzy co czyli czy już tylko'
    + ' jeszcze też także by aby żeby');
  // Counted words with no -s at the end, and units that are whole by themselves.
  var WHOLE = anyOf('people men women children feet teeth percent police staff euro kg g km cm mm m ml l kcal kWh km/h m/s mph osób ludzi procent');
  function plural(w) { return WHOLE.test(w) || (/s$/i.test(w) && !/(?:ss|us|is)$/i.test(w)); }

  var THOUSANDS = /^\s(?:hundred|thousand|million|billion|trillion|tys\.?|tysi[ąę]c[ye]?|tysięcy|mln|milion(?:y|ów)?|mld|miliard(?:y|ów)?|bln)(?!\p{L})/iu;
  var UNIT = /^(?:\s?(?:°[CFK]?|‰|€|£|zł|PLN|USD|EUR)(?!\p{L})|-\p{L}+| per ?cent(?!\p{L}))/u;   // 21 °C, 300 zł, 10-year, 50 percent
  var A_TIME = new RegExp('^\\s+(?:an?|per|each|every|na|za)\\s+(?:second|minute|hour|day|night|week|month|quarter|year|person|head|kilo|kilogram|lit(?:re|er)|met(?:re|er)'
    + '|sekundę|minutę|godzinę|dzień|dobę|tydzień|miesiąc|rok|osobę|litr|metr)(?!\\p{L})', 'iu');                  // 8 hours a night

  // Before the number: "one in", "less than", "about", "minus".
  var ONE_IN = '(?:one|two|three|four|five|six|seven|eight|nine|ten) (?:in|out of)|(?:jeden|jedna|jedno|dwa|dwie|trzy|cztery|pięć) (?:na|z)';
  var BEFORE = new RegExp('(?:^|[\\s(„“"\'])((?:' + ONE_IN + '|(?:no |not )?(?:more|less|fewer) than|at (?:least|most)|up to|about|around|roughly|almost|nearly'
    + '|over|under|above|below|every|minus|(?:nie )?(?:więcej|mniej) niż|co (?:najmniej|najwyżej)|około|prawie|niemal|ponad|powyżej|poniżej|przynajmniej|najwyżej|co)\\s+)$', 'iu');
  var SHARE = new RegExp('^(?:' + ONE_IN + ')\\s', 'iu');
  // A number that names something: "week 15", "page 12"; "January 2024", "Excel 2016".
  var NAMED = new RegExp('(?:^|\\s)((?:week|day|step|part|rule|point|number|no\\.|level|type|page|chapter|phase|stage|version|table|figure|line|column|row|lesson|top'
    + '|tydzień|tygodni[ua]|dzień|dniu|krok|część|zasada|punkt|numer|nr|poziom|typ|strona|rozdział|etap|wersja|wiersz|kolumna|lekcja)\\s+)$', 'iu');
  var NAME = /[^\s.?!:]\s+(\p{Lu}[\p{L}\d]+\s+)$/u;
  var YEAR = /^(?:1[5-9]|20)\d\d$/, IN_YEAR = /(?:^|[\s(])(?:in|since|by|until|till|from|after|before|of|around|year|and|w|we|od|do|po|przed|około|roku|rok|i)\s+$/iu;

  // What stands after the number (it ends at `at` in `line`): the text to add to it, '' for nothing.
  function unitAfter(line, at, num, money) {
    var rest = line.slice(at), big = THOUSANDS.exec(rest), out = big ? big[0] : '', own = UNIT.exec(rest.slice(out.length)), w = [], x, pos, k;
    if (own) out += own[0];
    if (!money && !(own && /[°‰€£]|zł|[A-Z]{3}/.test(own[0]))) {
      pos = out.length;
      while (w.length < 3 && (x = /^\s+(\p{L}[\p{L}\p{N}'’/²³-]*)/u.exec(rest.slice(pos))) && !STOP.test(x[1])) { pos += x[0].length; w.push(x); }
      for (k = 0; k < w.length && !plural(w[k][1]); k++);
      if (num === '1') k = 0;                                                    // "1 metre"
      else if (k === w.length) k = w.length > 1 && /[yi]ch$/i.test(w[0][1]) ? 1 : big ? -1 : 0;   // "300 nowych klientów"; "5 million in all"
      if (YEAR.test(num) && !out && (IN_YEAR.test(line.slice(0, at - num.length)) || !w.length || k !== 0 || !plural(w[0][1]))) return '';
      w.slice(0, k + 1).forEach(function (y) { out += y[0]; });
    }
    if (out || money) { x = A_TIME.exec(rest.slice(out.length)); if (x) out += x[0]; }
    return out;
  }

  // Every number: [{num: "1,024", unit: "" (the words after it), text: "one in 1,024", joined: true for "50/50", "9:30", "5-10"}].
  function counted(text) {
    var out = [];
    String(text == null ? '' : text).split('\n').forEach(function (line) {
      var m; NUMBER.lastIndex = 0;
      while ((m = NUMBER.exec(line))) {
        var a = m.index, b = a + m[0].length, before = line.slice(0, a), num = m[0].replace(/\s?%$/, '%'), unit = '', x;
        if (/\d[/:\-–]$/.test(before) || /^[/:\-–]\d/.test(line.slice(b))) { out.push({ num: num, unit: '', text: num, joined: true }); continue; }
        var sign = /(?:^|[\s(„“"'])([-−+±~≈<>≤≥]{0,2}([$€£¥]?))$/u.exec(before);
        if (sign) a -= sign[1].length;
        var named = NAMED.exec(before);
        if (!named) {
          unit = unitAfter(line, b, num, !!(sign && sign[2]));
          x = YEAR.test(num) && !unit ? null : BEFORE.exec(line.slice(0, a));
          if (x && SHARE.test(x[1]) && unit && !WHOLE.test(unit.trim())) unit = '';   // "One in 1,024 works"
          b += unit.length;
          if (x) a -= x[1].length;
          else if (!unit && !/%$/.test(num) && a === m.index) named = NAME.exec(before);
        }
        if (named) a -= named[1].length;
        out.push({ num: num, unit: unit.trim(), text: line.slice(a, b).trim() });
      }
    });
    return out;
  }
  // The one number of a text, with its words; null when there is none or more than one (the same number counting two things
  // is two). Said twice, the fuller one is taken: "1080 osób ... jeszcze raz 1080".
  function one(text) {
    var all = counted(text), unit = '';
    for (var i = 0; i < all.length; i++) {
      if (all[i].joined || all[i].num !== all[0].num || (all[i].unit && unit && all[i].unit !== unit)) return null;
      unit = unit || all[i].unit;
    }
    return all.length ? all.reduce(function (p, x) { return x.text.length > p.text.length ? x : p; }).text : null;
  }
  function numbersIn(text) { return counted(text).map(function (x) { return x.num; }); }

  var api = { counted: counted, one: one, numbersIn: numbersIn, stop: function (w) { return STOP.test(w); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFCounted = api;
})(typeof self !== 'undefined' ? self : this);
