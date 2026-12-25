// The slide engine (0.14, 0.19): a section's slide (film.js section.slide) drawn as one 1080x1920 PNG per step, for
// Maker.java to show one after another on his speech.
// Steps: title = [title, + subtitle]; points = [empty frame, + point 1, + point 2, ...]; number = [number, + caption];
// code (0.30) = one 2160x1920 board, A in the left column and B in the right, panned on his words; chart = [empty frame, + one bar per row];
// diagram = [first box, + one arrow (and its new box) per line "A -> B"].
// Each step's text (slide.json "texts") is what Maker shares the speaking time by (Captions.java, by letters).
// Drawn with Canvas 2D (0.28; manim-web drew it before, the same layout). Text never overflows: one size per block, shrunk in 4 px steps
// until every line is inside the frame, then the drawn bounds are measured again.
// Plain script (window.QFSlides; node: require). layout() needs no DOM; render() needs a browser.
(function (root) {
  'use strict';

  var W = 1080, H = 1920;
  var BG = '#14202e', FG = '#e8edf3';           // Maker.cardBitmap's colours
  var FONT = 'serif';                           // Maker.cardBitmap's Typeface.SERIF
  var MARGIN = 90, TOP = 200;                   // the text stays in x 90..990, y 200..1720
  var MAXW = W - 2 * MARGIN, MAXH = H - 2 * TOP;
  var LH = 1.25;                                // line height, times the font size
  var KINDS = ['title', 'points', 'number', 'code', 'chart', 'diagram', 'scene'];   // 0.40: scene = js/core/scene.js
  var MONO = 'monospace';                       // code
  var ACCENT = '#f2b134';                       // the chart's bars
  var LINE = 6;                                 // pixels of a box's edge or an arrow
  var MAX_STEPS = 12;                           // Slides.MAX_STEPS

  function fontOf(px, font) { return px + 'px ' + (font || FONT); }

  // Greedy word wrap at spaces (a line break in the text is kept). A word wider than maxW stays on its own line;
  // the fit then shrinks the size until it fits.
  function wrap(text, px, maxW, measure) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(function (w) { return w; }), line = '';
      words.forEach(function (w) {
        var next = line ? line + ' ' + w : w;
        if (line && measure(next, px) > maxW) { out.push(line); line = w; } else line = next;
      });
      out.push(line);
    });
    return out;
  }
  function widest(lines, px, measure) { return lines.reduce(function (m, l) { return Math.max(m, measure(l, px)); }, 0); }

  // Sizes are multiples of 4 (kept from manim-web, 0.14-0.27, so the layouts stay as they were).
  function down4(px) { return Math.max(4, Math.floor(px / 4) * 4); }

  // One block of text, as large as allowed (maxPx) and no larger than fits maxW x maxH.
  function fitBlock(text, maxPx, maxW, maxH, measure) {
    for (var px = down4(maxPx); px >= 4; px -= 4) {
      var lines = wrap(text, px, maxW, measure), w = widest(lines, px, measure), h = lines.length * px * LH;
      if (w <= maxW && h <= maxH) return { px: px, lines: lines, w: w, h: h };
    }
    var l = wrap(text, 4, maxW, measure);
    return { px: 4, lines: l, w: widest(l, 4, measure), h: l.length * 4 * LH };
  }

  function item(step, block, x, y, align) {
    return { step: step, lines: block.lines, px: block.px, x: x, y: y, w: block.w, h: block.h, align: align };
  }
  function centred(step, block, y) { return item(step, block, (W - block.w) / 2, y, 'center'); }

  // The steps' texts and the items to draw, each with the step it first appears in. Positions are the final
  // layout's, so nothing moves when a step is added. measure(text, px) gives a line's width in pixels.
  function layout(slide, measure, said) {
    if (!slide || KINDS.indexOf(slide.kind) < 0) throw new Error('no slide engine for ' + (slide ? slide.kind : 'none') + ' yet');
    if (slide.kind === 'code') return layoutCode(slide, measure, said);
    if (slide.kind === 'chart') return layoutChart(slide, measure);
    if (slide.kind === 'diagram') return layoutDiagram(slide, measure);
    var items = [], texts = [], gap, y;
    if (slide.kind === 'title') {
      var title = String(slide.title || '').trim(), sub = String(slide.subtitle || '').trim();
      texts.push(title);
      var tb = fitBlock(title, 112, MAXW, sub ? MAXH * 0.62 : MAXH, measure), sb = null;
      if (sub) { texts.push(sub); sb = fitBlock(sub, 64, MAXW, MAXH - tb.h - 60, measure); }
      gap = sb ? Math.round(tb.px * 0.6) : 0;
      y = Math.max(TOP, Math.round(H * 0.46 - (tb.h + gap + (sb ? sb.h : 0)) / 2));
      items.push(centred(0, tb, y));
      if (sb) items.push(centred(1, sb, y + tb.h + gap));
    } else if (slide.kind === 'points') {
      var pts = (slide.points || []).map(function (p) { return String(p).trim(); }).filter(function (p) { return p; });
      texts.push('');
      pts.forEach(function (p) { texts.push(p); });
      var bullet = '•', best = null;
      for (var px = 72; px >= 4 && !best; px -= 4) {
        var ind = Math.ceil(measure(bullet + ' ', px)), sp = Math.round(px * 0.55), blocks = [], hh = 0, ok = true;
        pts.forEach(function (p, k) {
          var lines = wrap(p, px, MAXW - ind, measure), w = widest(lines, px, measure);
          if (w > MAXW - ind) ok = false;
          blocks.push({ px: px, lines: lines, w: w, h: lines.length * px * LH });
          hh += lines.length * px * LH + (k ? sp : 0);
        });
        if (ok && hh <= MAXH) best = { px: px, ind: ind, sp: sp, blocks: blocks, h: hh };
      }
      if (!best) throw new Error('the points do not fit even at 4 px');
      y = Math.max(TOP, Math.round(H * 0.46 - best.h / 2));
      best.blocks.forEach(function (b, k) {
        var bw = measure(bullet, best.px);
        items.push(item(k + 1, { px: best.px, lines: [bullet], w: bw, h: best.px * LH }, MARGIN, y, 'left'));
        items.push(item(k + 1, b, MARGIN + best.ind, y, 'left'));
        y += b.h + best.sp;
      });
    } else {
      var num = String(slide.number || '').trim(), cap = String(slide.caption || '').trim();
      texts.push(num);
      var nb = fitBlock(num, 320, MAXW, MAXH * 0.5, measure), cb = null;
      if (cap) { texts.push(cap); cb = fitBlock(cap, 64, MAXW, MAXH - nb.h - 60, measure); }
      gap = cb ? Math.round(nb.px * 0.25) : 0;
      y = Math.max(TOP, Math.round(H * 0.46 - (nb.h + gap + (cb ? cb.h : 0)) / 2));
      items.push(centred(0, nb, y));
      if (cb) items.push(centred(1, cb, y + nb.h + gap));
    }
    return { kind: slide.kind, steps: texts.length, texts: texts, items: items };
  }


  // ---- 0.19: code A|B, chart, diagram ----

  // His words before the cross word and from it on (the first word starting with it, any case); null when not found.
  function splitAt(said, cross) {
    said = String(said || ''); cross = String(cross || '').trim().toLowerCase();
    if (!said.trim() || !cross) return null;
    var re = /\S+/g, m;
    while ((m = re.exec(said))) {
      if (m.index > 0 && m[0].toLowerCase().replace(/^[^\p{L}\p{N}]+/u, '').indexOf(cross.replace(/^[^\p{L}\p{N}]+/u, '')) === 0)
        return [said.slice(0, m.index).trim(), said.slice(m.index).trim()];
    }
    return null;
  }
  // 0.30: his words above the first empty line and below it; null when there is no empty line with words on both sides.
  function splitAtBlank(said) {
    var m = /\n[ \t]*\n\s*/.exec(String(said || '').trim());
    if (!m) return null;
    var t = String(said).trim(), a = t.slice(0, m.index).trim(), b = t.slice(m.index).trim();
    return a && b ? [a, b] : null;
  }
  // 0.63: his words before the second language's name and from it on ("In Excel ... | DAX ..."); null when he does not say it.
  var LANG_SAID = { r: /^R$/, tidymodels: /^tidymodels$/i, sql: /^sql$/i, excel: /^excel$/i, dax: /^dax$/i, python: /^python$/i, js: /^(?:javascript|js)$/i };
  function splitAtName(said, lang) {
    var re = /\S+/g, m, t = String(said || '');
    while (LANG_SAID[lang] && (m = re.exec(t))) if (m.index > 0 && LANG_SAID[lang].test(m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))) return [t.slice(0, m.index).trim(), t.slice(m.index).trim()];
    return null;
  }
  function codeLines(t) { return String(t || '').replace(/\s+$/, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); }); }

  // 0.30: code on a board of two columns, 2160x1920 (the desktop's pan boards): A in the left column, B in the right,
  // each column the frame's shape with the frame's margins; one monospace size for both, as large as fits (at most
  // 80 px), both starting at the same height. Lines never wrap. One step: the film's camera pans from A to B
  // (Moves.columns) on his words, which are split into his part about A and his part about B at the cross word, or,
  // failing that, at the empty line in his text (parts [] = neither: the camera pans by the clock).
  var BOARD_W = 2 * W;

  // 0.37 (his yes, 2026-12-20): token colours, new (the desktop drew code in one colour). A small rule tokenizer per line
  // for R, Python, Power Query M and Excel formulas: keywords (Excel: function names and TRUE/FALSE), strings, numbers,
  // comments; everything else in FG. The language is told from A and B together (langOf).
  var CODE_COLORS = { kw: '#82aaff', str: '#c3e88d', num: '#f78c6c', com: '#8b9bb0' };
  var KEYWORDS = {
    r: 'if else for while repeat function return next break in TRUE FALSE NULL NA Inf NaN library',
    python: 'def return if elif else for while in not and or is import from as class lambda None True False with try except finally pass break continue yield global',
    m: 'let in each if then else and or not true false null try otherwise as is type meta error section shared',
    excel: 'TRUE FALSE',
    // 0.63, the library's other languages: SQL and DAX in any case, a name before "(" a function (as in Excel)
    sql: 'SELECT FROM WHERE GROUP BY ORDER HAVING LIMIT AS ON JOIN LEFT RIGHT INNER OUTER FULL UNION ALL DISTINCT AND OR NOT IN IS NULL LIKE BETWEEN CASE WHEN THEN ELSE END DESC ASC OVER PARTITION WITH',
    dax: 'VAR RETURN EVALUATE TRUE FALSE',
    js: 'const let var function return if else for of in new true false null undefined typeof class'
  };
  var ANY_CASE = { excel: 1, sql: 1, dax: 1 };
  // The languages of the library's columns (codes.js LANGS): the name over the column, and the colours' rules.
  var LANG_NAMES = { r: 'R', tidymodels: 'R, tidymodels', sql: 'SQL', excel: 'Excel', dax: 'DAX', python: 'Python', js: 'JavaScript' };
  Object.keys(KEYWORDS).forEach(function (k) { var o = {}; KEYWORDS[k].split(' ').forEach(function (w) { o[w] = 1; }); KEYWORDS[k] = o; });
  function langOf(text) {
    var t = String(text || ''), first = (t.split('\n').filter(function (l) { return l.trim(); })[0] || '').trim();
    if (first.charAt(0) === '=') return 'excel';
    if (/(^|\s)let\b|\beach\b|#"|\b(Table|List|Text|Number|Date|Record)\.[A-Z]/.test(t)) return 'm';
    if (/<-|\|>|%>%|\bfunction\s*\(|\b(TRUE|FALSE|NULL)\b/.test(t)) return 'r';
    if (/^\s*(def|import|from|class|elif)\b|\b(None|True|False|lambda)\b|:\s*$/m.test(t)) return 'python';
    return 'r';
  }
  // [{t: text, c: 'kw'|'str'|'num'|'com'|''}]; the texts put together are the line.
  function tokens(line, lang) {
    var s = String(line), out = [], i = 0, n = s.length, kw = KEYWORDS[lang] || KEYWORDS.r, m;
    function push(t, c) { var last = out[out.length - 1]; if (!c && last && !last.c) last.t += t; else out.push({ t: t, c: c }); }
    function quoted(q, from, doubled) {             // index past the closing quote, or n when the string is left open
      for (var j = from + 1; j < n; j++) {
        if (!doubled && s.charAt(j) === '\\') { j++; continue; }
        if (s.charAt(j) === q) { if (doubled && s.charAt(j + 1) === q) { j++; continue; } return j + 1; }
      }
      return n;
    }
    while (i < n) {
      var ch = s.charAt(i), rest = s.slice(i), e;
      if ((lang === 'r' || lang === 'python') && ch === '#') { push(rest, 'com'); break; }
      if ((lang === 'm' || lang === 'dax' || lang === 'js') && rest.slice(0, 2) === '//') { push(rest, 'com'); break; }
      if (lang === 'sql' && rest.slice(0, 2) === '--') { push(rest, 'com'); break; }
      if ((lang === 'sql' && ch === '"') || (lang === 'dax' && ch === "'")) { e = quoted(ch, i, true); push(s.slice(i, e), ''); i = e; continue; }   // a name, no text
      if (lang === 'dax' && ch === '[') { e = s.indexOf(']', i); e = e < 0 ? n : e + 1; push(s.slice(i, e), ''); i = e; continue; }
      if (lang === 'm' && rest.slice(0, 2) === '/*') { e = s.indexOf('*/', i + 2); e = e < 0 ? n : e + 2; push(s.slice(i, e), 'com'); i = e; continue; }
      if (lang === 'm' && rest.slice(0, 2) === '#"') { e = quoted('"', i + 1, true); push(s.slice(i, e), ''); i = e; continue; }
      if (ch === '"' || (ch === "'" && (lang === 'r' || lang === 'python' || lang === 'sql' || lang === 'js')) || (ch === '`' && lang === 'js')) {
        e = quoted(ch, i, lang === 'm' || lang === 'excel' || lang === 'sql' || lang === 'dax'); push(s.slice(i, e), 'str'); i = e; continue;
      }
      if ((m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?L?/.exec(rest))) { push(m[0], 'num'); i += m[0].length; continue; }
      if ((m = (lang === 'excel' ? /^[A-Za-z_$][\w.$]*/ : /^[A-Za-z_.][\w.]*/).exec(rest))) {
        var w = m[0], isKw = ANY_CASE[lang] ? (/^\s*\(/.test(s.slice(i + w.length)) || kw[w.toUpperCase()] === 1) : kw[w] === 1;
        push(w, isKw ? 'kw' : ''); i += w.length; continue;
      }
      push(ch, ''); i++;
    }
    return out;
  }
  // WCAG contrast of two '#rrggbb' colours.
  function contrast(a, b) {
    var lum = function (h) {
      var c = [1, 3, 5].map(function (i) { var v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    var x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  var HEAD_PX = 72, HEAD_GAP = 50;                // 0.63: a language's name over its column
  function layoutCode(slide, measure, said) {
    var a = codeLines(slide.a), b = codeLines(slide.b), best = null, mono = function (t, p) { return measure(t, p, MONO); }, heads = slide.langs && slide.langs.length === 2 ? slide.langs : null;
    var MAXH = H - 2 * TOP - (heads ? HEAD_PX * LH + HEAD_GAP : 0);
    for (var px = 80; px >= 4 && !best; px -= 4) {
      var wa = widest(a, px, mono), wb = widest(b, px, mono), h = Math.max(a.length, b.length) * px * LH;
      if (wa <= MAXW && wb <= MAXW && h <= MAXH) best = { px: px, wa: wa, wb: wb, h: h };
    }
    if (!best) throw new Error('the code does not fit even at 4 px');
    var y = Math.max(TOP + (heads ? HEAD_PX * LH + HEAD_GAP : 0), Math.round(H * 0.46 - best.h / 2));
    var ia = item(0, { px: best.px, lines: a, w: best.wa, h: a.length * best.px * LH }, MARGIN, y, 'left'); ia.font = MONO;
    var ib = item(0, { px: best.px, lines: b, w: best.wb, h: b.length * best.px * LH }, W + MARGIN, y, 'left'); ib.font = MONO;
    var lang = langOf(a.join('\n') + '\n' + b.join('\n')), items = [ia, ib];
    [ia, ib].forEach(function (it, i) { var g = heads ? (heads[i] === 'tidymodels' ? 'r' : heads[i]) : lang; it.lang = g; it.tokens = it.lines.map(function (l) { return tokens(l, g); }); });
    if (heads) heads.forEach(function (g, i) {
      var name = LANG_NAMES[g] || g, w = measure(name, HEAD_PX), it = item(0, { px: HEAD_PX, lines: [name], w: w, h: HEAD_PX * LH }, i * W + MARGIN, y - HEAD_GAP - HEAD_PX * LH, 'left');
      it.color = ACCENT; items.push(it);
    });
    var parts = splitAt(said, slide.cross) || splitAtBlank(said) || (heads && splitAtName(said, heads[1])) || [];
    var all = String(said || '').trim() || (a.join('\n') + '\n' + b.join('\n'));
    return { kind: 'code', w: BOARD_W, steps: 1, texts: [all], items: items, columns: true, parts: parts, cross: parts.length === 2 };
  }
  // Every item of a board inside its own column's margins.
  function insideBoard(lay) {
    return lay.items.every(function (it) {
      var b = boundsOf(it), off = b[0] >= W - 1 ? W : 0;
      return inside([b[0] - off, b[1], b[2] - off, b[3]]);
    });
  }

  function numText(r) { return r.text || String(r.value); }   // 0.63: as he typed it, when the library made the chart

  // One row per step: its name on a line, under it a bar as long as its share of the largest value, the value at the bar's end.
  function layoutChart(slide, measure) {
    var rows = (slide.rows || []).filter(function (r) { return r && String(r.label).trim(); });
    if (rows.length + 1 > MAX_STEPS) throw new Error('a chart shows at most ' + (MAX_STEPS - 1) + ' rows');
    var max = rows.reduce(function (m, r) { return Math.max(m, r.value); }, 0), best = null;
    for (var px = 64; px >= 4 && !best; px -= 4) {
      var vw = widest(rows.map(numText), px, measure), barMax = MAXW - vw - Math.round(px * 0.4);
      var bh = Math.round(px * 0.9), sp = Math.round(px * 0.7), ok = barMax >= MAXW * 0.4, blocks = [], h = 0;
      rows.forEach(function (r, k) {
        var lines = wrap(String(r.label).trim(), px, MAXW, measure), w = widest(lines, px, measure);
        if (w > MAXW) ok = false;
        blocks.push({ px: px, lines: lines, w: w, h: lines.length * px * LH });
        h += lines.length * px * LH + bh + (k ? sp : 0);
      });
      if (ok && h <= MAXH) best = { px: px, barMax: barMax, bh: bh, sp: sp, blocks: blocks, h: h };
    }
    if (!best) throw new Error('the chart does not fit even at 4 px');
    var y = Math.max(TOP, Math.round(H * 0.46 - best.h / 2)), items = [], texts = [''];
    rows.forEach(function (r, k) {
      var b = best.blocks[k], len = max > 0 ? Math.max(0, r.value) / max * best.barMax : 0, vt = numText(r);
      texts.push(String(r.label).trim() + ' ' + vt);
      items.push(item(k + 1, b, MARGIN, y, 'left'));
      var by = Math.round(y + b.h);
      if (len >= 1) items.push({ type: 'rect', step: k + 1, x: MARGIN, y: by, w: Math.round(len), h: best.bh, fill: ACCENT });
      var vb = { px: best.px, lines: [vt], w: measure(vt, best.px), h: best.px * LH };
      items.push(item(k + 1, vb, MARGIN + Math.round(len) + Math.round(best.px * 0.4), Math.round(by + (best.bh - vb.h) / 2), 'left'));
      y += b.h + best.bh + best.sp;
    });
    return { kind: 'chart', steps: texts.length, texts: texts, items: items };
  }

  // Boxes stacked in the order the names first appear; an arrow per line. Next box down (or up): a straight arrow
  // between them; any other pair (or a box to itself): an arrow out on its own lane on the right and back in.
  function layoutDiagram(slide, measure) {
    var edges = (slide.edges || []).filter(function (e) { return e && String(e.from).trim() && String(e.to).trim(); })
      .map(function (e) { return { from: String(e.from).trim(), to: String(e.to).trim() }; });
    if (!edges.length) throw new Error('a diagram needs at least one line "A -> B"');
    if (edges.length + 1 > MAX_STEPS) throw new Error('a diagram shows at most ' + (MAX_STEPS - 1) + ' arrows');
    var names = [];
    edges.forEach(function (e) { [e.from, e.to].forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    var idx = function (n) { return names.indexOf(n); };
    var lanes = edges.filter(function (e) { return Math.abs(idx(e.from) - idx(e.to)) !== 1; }).length, LANE = 44;
    var best = null;
    for (var px = 80; px >= 4 && !best; px -= 4) {
      var pad = Math.round(px * 0.5), boxMax = MAXW - lanes * LANE - (lanes ? 20 : 0), g = Math.max(Math.round(px * 1.6), 70), blocks = [], h = 0, ok = boxMax > 200;
      names.forEach(function (n, k) {
        var lines = wrap(n, px, boxMax - 2 * pad, measure), w = widest(lines, px, measure);
        if (w > boxMax - 2 * pad) ok = false;
        blocks.push({ px: px, lines: lines, w: w, h: lines.length * px * LH });
        h += lines.length * px * LH + 2 * pad + (k ? g : 0);
      });
      if (ok && h <= MAXH) best = { px: px, pad: pad, g: g, blocks: blocks, h: h, boxMax: boxMax };
    }
    if (!best) throw new Error('the diagram does not fit even at 4 px');
    var cx = MARGIN + best.boxMax / 2, y = Math.max(TOP, Math.round(H * 0.46 - best.h / 2)), boxes = [];
    best.blocks.forEach(function (b) {
      var bw = Math.round(b.w + 2 * best.pad), bh = Math.round(b.h + 2 * best.pad);
      boxes.push({ x: Math.round(cx - bw / 2), y: Math.round(y), w: bw, h: bh, b: b });
      y += bh + best.g;
    });
    var right = boxes.reduce(function (m, bx) { return Math.max(m, bx.x + bx.w); }, 0);
    var items = [], texts = [], shown = {}, lane = 0, step = 0;
    function show(n, st) {
      if (shown[n]) return; shown[n] = true;
      var bx = boxes[idx(n)];
      items.push({ type: 'rect', step: st, x: bx.x, y: bx.y, w: bx.w, h: bx.h, stroke: FG, radius: Math.round(best.px * 0.35) });
      items.push(item(st, bx.b, bx.x + best.pad, bx.y + best.pad, 'left'));
    }
    show(edges[0].from, 0); texts.push(edges[0].from);
    edges.forEach(function (e) {
      step++;
      var A = boxes[idx(e.from)], B = boxes[idx(e.to)], d = idx(e.to) - idx(e.from), pts;
      var back = edges.some(function (o) { return o.from === e.to && o.to === e.from; }) ? (d > 0 ? -18 : 18) : 0;
      if (d === 1) pts = [[cx + back, A.y + A.h], [cx + back, B.y]];
      else if (d === -1) pts = [[cx + back, A.y], [cx + back, B.y + B.h]];
      else {
        var lx = right + 20 + LANE / 2 + lane * LANE, ay = A.y + A.h / 2 - (d === 0 ? A.h / 4 : 0), by = B.y + B.h / 2 + (d === 0 ? B.h / 4 : 0);
        lane++;
        pts = [[A.x + A.w, ay], [lx, ay], [lx, by], [B.x + B.w, by]];
      }
      var said = [];
      if (!shown[e.from]) { show(e.from, step); said.push(e.from); }
      items.push({ type: 'arrow', step: step, pts: pts });
      if (!shown[e.to]) { show(e.to, step); said.push(e.to); }
      texts.push(said.length ? said.join(' ') : e.from + ' ' + e.to);
    });
    return { kind: 'diagram', steps: texts.length, texts: texts, items: items };
  }

  // The box of any item: [left, top, right, bottom].
  function boundsOf(it) {
    if (it.type === 'arrow') {
      var xs = it.pts.map(function (p) { return p[0]; }), ys = it.pts.map(function (p) { return p[1]; });
      return [Math.min.apply(null, xs) - LINE / 2, Math.min.apply(null, ys) - LINE / 2, Math.max.apply(null, xs) + LINE / 2, Math.max.apply(null, ys) + LINE / 2];
    }
    return [it.x, it.y, it.x + it.w, it.y + it.h];
  }

  // Inside the frame's margins (1 px for rounding)?
  function inside(b) { return b[0] >= MARGIN - 1 && b[2] <= W - MARGIN + 1 && b[1] >= TOP - 1 && b[3] <= H - TOP + 1; }

  // ---- drawing ----

  var measurer = null;
  function canvasMeasure() {
    if (!measurer) measurer = document.createElement('canvas').getContext('2d');
    return function (text, px, font) { measurer.font = fontOf(px, font); return measurer.measureText(text).width; };
  }

  var TIP = 36, TIPW = 30;                      // an arrow's head: length and width in pixels

  // An arrow's last segment ends TIP short of its point, where the head starts.
  function shaftEnd(pts) {
    var a = pts[pts.length - 2], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
    return [b[0] - dx / l * TIP, b[1] - dy / l * TIP];
  }

  // Canvas 2D: textBaseline top, line n at y + n * px * LH. Step k, with everything before it.
  function paint(x, lay, k) {
    x.fillStyle = BG; x.fillRect(0, 0, lay.w || W, H); x.textBaseline = 'top';
      lay.items.forEach(function (it) {
        if (it.step > k) return;
        if (it.type === 'rect') {
          if (it.fill) { x.fillStyle = it.fill; x.fillRect(it.x, it.y, it.w, it.h); }
          if (it.stroke) {
            x.strokeStyle = it.stroke; x.lineWidth = LINE; x.beginPath();
            if (x.roundRect) x.roundRect(it.x, it.y, it.w, it.h, it.radius || 0); else x.rect(it.x, it.y, it.w, it.h);
            x.stroke();
          }
          return;
        }
        if (it.type === 'arrow') {
          var p = it.pts, e = shaftEnd(p), b = p[p.length - 1], a = p[p.length - 2];
          x.strokeStyle = FG; x.fillStyle = FG; x.lineWidth = LINE; x.lineJoin = 'round'; x.beginPath(); x.moveTo(p[0][0], p[0][1]);
          for (var i = 1; i < p.length - 1; i++) x.lineTo(p[i][0], p[i][1]);
          x.lineTo(e[0], e[1]); x.stroke();
          var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * TIPW / 2, ny = dx / l * TIPW / 2;
          x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(e[0] + nx, e[1] + ny); x.lineTo(e[0] - nx, e[1] - ny); x.closePath(); x.fill();
          return;
        }
        x.fillStyle = it.color || FG; x.font = fontOf(it.px, it.font); x.textAlign = it.align;
        if (it.tokens) {                            // 0.37: code, left-aligned, each token in its colour
          x.textAlign = 'left';
          it.tokens.forEach(function (line, n) {
            var at = it.x;
            line.forEach(function (tk) { x.fillStyle = CODE_COLORS[tk.c] || FG; x.fillText(tk.t, at, it.y + n * it.px * LH); at += x.measureText(tk.t).width; });
          });
          return;
        }
        it.lines.forEach(function (l, n) { x.fillText(l, it.align === 'center' ? it.x + it.w / 2 : it.x, it.y + n * it.px * LH); });
      });
  }
  function drawCanvas(lay) {
    var c = document.createElement('canvas'); c.width = lay.w || W; c.height = H;
    var x = c.getContext('2d'), out = [];
    for (var k = 0; k < lay.steps; k++) { paint(x, lay, k); out.push(c.toDataURL('image/png')); }
    return { pngs: out, bounds: lay.items.map(boundsOf) };
  }
  // 0.63: a small picture of the slide on his canvas (the library's sheet), as wide as the canvas, cut off at its foot: the
  // last step, or step k. Returns the count of steps. Drawn small, never encoded.
  // A board on a canvas higher than wide (a card): its two columns one under the other, else no letter could be made out.
  function thumb(canvas, slide, said, k, known) {
    var x = canvas.getContext('2d'), a = known || about(slide, said), step = k == null ? a.steps - 1 : k, card = a.wide && canvas.height > canvas.width, s = canvas.width / (a.wide && !card ? BOARD_W : W);
    if (card) {
      var h = canvas.height / 2, mid = a.lay.items.reduce(function (m, it) { return [Math.min(m[0], it.y), Math.max(m[1], it.y + it.h)]; }, [H, 0]);
      [0, 1].forEach(function (n) {
        x.save(); x.beginPath(); x.rect(0, n * h, canvas.width, h); x.clip();
        x.setTransform(s, 0, 0, s, -n * W * s, n * h + h / 2 - (mid[0] + mid[1]) / 2 * s); paint(x, a.lay, step); x.restore();
      });
      return a.steps;
    }
    x.setTransform(s, 0, 0, s, 0, 0);
    if (a.scene) root.QFKit.draw(x, a.scene, step, 1); else paint(x, a.lay, step);
    x.setTransform(1, 0, 0, 1, 0, 0);
    return a.steps;
  }
  // What the library's sheet has to know of a slide: its steps, how low it reaches (px of 1920), whether it is a board of two
  // columns, and his words before and after its move.
  function about(slide, said, measure) {
    if (slide.kind === 'scene') { var sc = root.QFScene.build(slide, measure || root.QFKit.canvasMeasure()); return { steps: sc.steps.length, foot: H * 0.75, wide: false, parts: [], scene: sc }; }
    var lay = layout(slide, measure || canvasMeasure(), said);
    return { steps: lay.steps, foot: Math.max.apply(null, lay.items.map(function (it) { return boundsOf(it)[3]; })), wide: !!lay.columns, parts: lay.parts || [], lay: lay };
  }

  // Draws the slide: {engine: 'canvas', kind, steps, texts, pngs: [data URL], bounds: [[left, top, right, bottom]] of every
  // text block}. 0.28: Canvas 2D only (manim-web removed, 3.4 MB; it drew the same layout, mean difference under 3 of 255).
  // opts.said: the section's words (a code slide's B appears where he says its cross word).
  async function render(slide, opts) {
    opts = opts || {};
    if (slide && slide.kind === 'scene') return renderScene(slide, opts.said);
    var lay = layout(slide, canvasMeasure(), opts.said), d = drawCanvas(lay);
    var out = lay.columns ? (insideBoard(lay) ? [] : d.bounds) : d.bounds.filter(function (b) { return !inside(b); });
    if (out.length) throw new Error('slide text outside the frame: ' + JSON.stringify(out));
    return { engine: 'canvas', why: '', kind: lay.kind, steps: lay.steps, texts: lay.texts, pngs: d.pngs, bounds: d.bounds, cross: lay.cross,
      columns: !!lay.columns, parts: lay.parts || [] };
  }

  // 0.40: a scene slide (☢️ Slides): the desktop's kit draws each step whole (way A's frames between steps come later);
  // a step's text is its cue word, so Maker puts the step on that word (Slides.starts). The picture is checked again
  // here (frame, overlaps, at most 3 moving): a fault is not drawn. 0.63: a picture he filled himself has no cue words: its
  // steps' texts are pieces of his own text, each from where he names that step (scene.js pieces).
  function renderScene(slide, said) {
    var K = root.QFKit, Q = root.QFScene, measure = K.canvasMeasure(), bad = Q.check(slide, measure);
    if (bad.length) throw new Error(bad.join(' '));
    var scene = Q.build(slide, measure);
    var texts = slide.form ? Q.pieces(said, Q.stepWords(slide, scene)) : slide.cues.slice();
    if (scene.steps.length !== texts.length) throw new Error('the picture has ' + scene.steps.length + ' steps and ' + texts.length + ' cue words');
    if (scene.steps.length > MAX_STEPS) throw new Error('more than ' + MAX_STEPS + ' steps');
    var c = document.createElement('canvas'); c.width = K.W; c.height = K.H;
    var g = c.getContext('2d'), pngs = [];
    for (var k = 0; k < scene.steps.length; k++) { K.draw(g, scene, k, 1); pngs.push(c.toDataURL('image/png')); }
    return { engine: 'kit', why: '', kind: 'scene', steps: pngs.length, texts: texts, pngs: pngs, bounds: [], cross: null, columns: false, parts: [] };
  }

  // ---- files on the phone: films/<film>/<key>/slide/stepN.png and slide.json (Slides.java) ----

  function folder(filmId, key) { return 'films/' + filmId + '/' + key + '/slide/'; }
  // Writes the steps, then slide.json {kind, steps, texts, engine}; Java removes older steps past the new count.
  function save(bridge, filmId, key, r) {
    var base = folder(filmId, key), res;
    for (var k = 0; k < r.pngs.length; k++) {
      res = String(bridge.savePng(base + 'step' + k + '.png', r.pngs[k]));
      if (res.indexOf('error:') === 0) throw new Error('step ' + k + ' was not saved: ' + res.slice(6));
    }
    var info = { kind: r.kind, steps: r.steps, texts: r.texts, engine: r.engine };
    if (r.columns) { info.columns = true; info.parts = r.parts; }   // 0.30: a board (Slides.java Info.columns)
    res = String(bridge.saveResult(base + 'slide.json', JSON.stringify(info)));
    if (res.indexOf('error:') === 0) throw new Error('slide.json was not saved: ' + res.slice(6));
    return res;
  }
  // No slide for this section: the film shows the text card (an empty slide.json removes the folder).
  function remove(bridge, filmId, key) { return String(bridge.saveResult(folder(filmId, key) + 'slide.json', '')); }

  var api = { W: W, H: H, BOARD_W: BOARD_W, MARGIN: MARGIN, TOP: TOP, LH: LH, KINDS: KINDS, BG: BG, FG: FG, ACCENT: ACCENT, LINE: LINE, splitAt: splitAt, splitAtBlank: splitAtBlank, insideBoard: insideBoard, boundsOf: boundsOf,
    CODE_COLORS: CODE_COLORS, tokens: tokens, langOf: langOf, contrast: contrast,
    LANG_NAMES: LANG_NAMES, wrap: wrap, fitBlock: fitBlock, layout: layout, inside: inside, thumb: thumb, about: about, render: render, save: save, remove: remove, folder: folder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFSlides = api;
})(typeof window !== 'undefined' ? window : this);
