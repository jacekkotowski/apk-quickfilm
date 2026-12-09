// The slide engine (0.14, 0.19): a section's slide (film.js section.slide) drawn as one 1080x1920 PNG per step, for
// Maker.java to show one after another on his speech.
// Steps: title = [title, + subtitle]; points = [empty frame, + point 1, + point 2, ...]; number = [number, + caption];
// code = [A, + B under it] (B where he says the cross word); chart = [empty frame, + one bar per row];
// diagram = [first box, + one arrow (and its new box) per line "A -> B"].
// Each step's text (slide.json "texts") is what Maker shares the speaking time by (Captions.java, by letters).
// Drawn with the vendored manim-web (three.js WebGL); where WebGL or manim-web fails the same layout is drawn with
// Canvas 2D, and the result names the engine used. Text never overflows: one size per block, shrunk in 4 px steps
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
  // manim-web: 192 pixels per scene unit. At this scale (and at whole-pixel positions) its text texture lands one
  // texel per pixel; measured in headless Chrome at pixel ratio 1 and 2.625: the steepest edge step 206 of 255, as
  // Canvas 2D's fillText (without the snap: 134, visibly soft).
  var UNIT = 192;
  var KINDS = ['title', 'points', 'number', 'code', 'chart', 'diagram'];
  var MONO = 'monospace';                       // code
  var ACCENT = '#f2b134';                       // the chart's bars
  var LINE = 6;                                 // pixels of a box's edge or an arrow; manim-web strokeWidth 3 (measured: 2 px per unit)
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

  // Sizes are multiples of 4: manim-web sets the font in whole points of size * 2 or * 4 (its pixel ratio), so these
  // sizes come out exact there as well.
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
  function codeLines(t) { return String(t || '').replace(/\s+$/, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); }); }

  // Code A above, B below a line; one monospace size for both, as large as fits (at most 80 px). Lines never wrap.
  function layoutCode(slide, measure, said) {
    var a = codeLines(slide.a), b = codeLines(slide.b), gap, best = null;
    for (var px = 80; px >= 4 && !best; px -= 4) {
      var wa = widest(a, px, function (t, p) { return measure(t, p, MONO); }), wb = widest(b, px, function (t, p) { return measure(t, p, MONO); });
      gap = Math.round(px * 1.6);
      var h = (a.length + b.length) * px * LH + 2 * gap;
      if (wa <= MAXW && wb <= MAXW && h <= MAXH) best = { px: px, wa: wa, wb: wb, h: h, gap: gap };
    }
    if (!best) throw new Error('the code does not fit even at 4 px');
    var y = Math.max(TOP, Math.round(H * 0.46 - best.h / 2)), ha = a.length * best.px * LH;
    var items = [];
    var ia = item(0, { px: best.px, lines: a, w: best.wa, h: ha }, MARGIN, y, 'left'); ia.font = MONO; items.push(ia);
    var ly = Math.round(y + ha + best.gap - LINE / 2);
    items.push({ type: 'rect', step: 1, x: MARGIN, y: ly, w: MAXW, h: LINE, fill: FG });
    var ib = item(1, { px: best.px, lines: b, w: best.wb, h: b.length * best.px * LH }, MARGIN, y + ha + 2 * best.gap, 'left'); ib.font = MONO; items.push(ib);
    var parts = splitAt(said, slide.cross);
    return { kind: 'code', steps: 2, texts: parts || [a.join('\n'), b.join('\n')], items: items, cross: !!parts };
  }

  function numText(v) { return String(v); }

  // One row per step: its name on a line, under it a bar as long as its share of the largest value, the value at the bar's end.
  function layoutChart(slide, measure) {
    var rows = (slide.rows || []).filter(function (r) { return r && String(r.label).trim(); });
    if (rows.length + 1 > MAX_STEPS) throw new Error('a chart shows at most ' + (MAX_STEPS - 1) + ' rows');
    var max = rows.reduce(function (m, r) { return Math.max(m, r.value); }, 0), best = null;
    for (var px = 64; px >= 4 && !best; px -= 4) {
      var vw = widest(rows.map(function (r) { return numText(r.value); }), px, measure), barMax = MAXW - vw - Math.round(px * 0.4);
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
      var b = best.blocks[k], len = max > 0 ? Math.max(0, r.value) / max * best.barMax : 0, vt = numText(r.value);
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

  // Canvas 2D: the same lines at the same places as manim-web draws them (textBaseline top, line n at y + n * px * LH).
  function drawCanvas(lay) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'), out = [];
    for (var k = 0; k < lay.steps; k++) {
      x.fillStyle = BG; x.fillRect(0, 0, W, H); x.textBaseline = 'top';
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
        x.fillStyle = FG; x.font = fontOf(it.px, it.font); x.textAlign = it.align;
        it.lines.forEach(function (l, n) { x.fillText(l, it.align === 'center' ? it.x + it.w / 2 : it.x, it.y + n * it.px * LH); });
      });
      out.push(c.toDataURL('image/png'));
    }
    return { pngs: out, bounds: lay.items.map(boundsOf) };
  }

  var manim = null;
  function loadManim() {
    if (!manim) manim = import(new URL('vendor/manim-web/manim-web.browser.js', document.baseURI).href);
    return manim;
  }

  // Bright pixels in a 54 x 96 copy of the WebGL canvas: zero means it drew nothing.
  function brightPixels(canvas) {
    var s = document.createElement('canvas'); s.width = 54; s.height = 96;
    var x = s.getContext('2d'); x.drawImage(canvas, 0, 0, 54, 96);
    var d = x.getImageData(0, 0, 54, 96).data, n = 0;
    for (var i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 360) n++;
    return n;
  }

  // manim-web: one Text per item in a 1080x1920 scene of 5.625 x 10 units, placed on whole pixels, one capture per step.
  async function drawManim(lay) {
    var M = await loadManim();
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + W + 'px;height:' + H + 'px;pointer-events:none';
    document.body.appendChild(box);
    var scene = null;
    try {
      scene = new M.Scene(box, { width: W, height: H, frameWidth: W / UNIT, frameHeight: H / UNIT, backgroundColor: BG,
        preserveDrawingBuffer: true, autoResize: false, autoRender: false, pixelRatio: 1, pauseRenderingWhenHidden: false });
      var canvas = box.querySelector('canvas');
      if (!canvas || canvas.width !== W || canvas.height !== H) throw new Error('manim-web made no 1080x1920 canvas');
      var U = function (px, py) { return [(px - W / 2) / UNIT, (H / 2 - py) / UNIT, 0]; };
      var objs = lay.items.map(function (it) {
        if (it.type === 'rect') {
          var c = U(it.x + it.w / 2, it.y + it.h / 2), o = { width: it.w / UNIT, height: it.h / UNIT, center: c,
            color: it.fill || it.stroke, fillOpacity: it.fill ? 1 : 0, strokeWidth: it.stroke ? LINE / 2 : 0 };
          it.drawn = boundsOf(it);
          if (it.radius) { o.cornerRadius = it.radius / UNIT; return [new M.RoundedRectangle(o)]; }
          return [new M.Rectangle(o)];
        }
        if (it.type === 'arrow') {
          it.drawn = boundsOf(it);
          var p = it.pts, segs = [];
          for (var i = 0; i < p.length - 2; i++) segs.push(new M.Line({ start: U(p[i][0], p[i][1]), end: U(p[i + 1][0], p[i + 1][1]), color: FG, strokeWidth: LINE / 2 }));
          var a = p[p.length - 2], b = p[p.length - 1];
          segs.push(new M.Arrow({ start: U(a[0], a[1]), end: U(b[0], b[1]), color: FG, strokeWidth: LINE / 2, tipLength: TIP / UNIT, tipWidth: TIPW / UNIT }));
          return segs;
        }
        // manim-web 0.42 sets the font in points (size x 4/3 pixels) but spaces lines and pads by the point number, so
        // its line height is given as LH / 0.75 and its padding is 0.2 x 0.75 of the pixel size (Text._measureText).
        var t = new M.Text({ text: it.lines.join('\n'), fontSize: it.px * 72 / UNIT, color: FG, fontFamily: it.font || FONT, lineHeight: LH / 0.75, textAlign: it.align });
        // The text's own box on whole pixels.
        var mw = t.getWidth() * UNIT, mh = t.getHeight() * UNIT, pad = 0.15 * it.px;
        var left = Math.round(it.x - pad), top = Math.round(it.y - pad);
        t.moveTo([(left + mw / 2 - W / 2) / UNIT, (H / 2 - (top + mh / 2)) / UNIT, 0]);
        it.drawn = [left + pad, top + pad, left + mw - pad, top + mh - pad];
        return [t];
      });
      var out = [];
      for (var k = 0; k < lay.steps; k++) {
        lay.items.forEach(function (it, i) { if (it.step === k) objs[i].forEach(function (o) { scene.add(o); }); });
        scene.render();
        if (lay.items.some(function (it) { return it.step <= k && (it.type || it.lines.join('').trim()); }) && brightPixels(canvas) === 0) throw new Error('manim-web drew nothing');
        out.push(canvas.toDataURL('image/png'));
      }
      return { pngs: out, bounds: lay.items.map(function (it) { return it.drawn; }) };
    } finally {
      try { if (scene) scene.dispose(); } catch (e) {}
      box.remove();
    }
  }

  // Draws the slide: {engine: 'manim-web'|'canvas', why (why not manim-web), kind, steps, texts, pngs: [data URL],
  // bounds: [[left, top, right, bottom]] of every text block as drawn}. opts.engine 'canvas' skips manim-web.
  // opts.said: the section's words (a code slide's B appears where he says its cross word).
  async function render(slide, opts) {
    opts = opts || {};
    var lay = layout(slide, canvasMeasure(), opts.said), d = null, engine = 'manim-web', why = '';
    if (opts.engine !== 'canvas') {
      try { d = await drawManim(lay); } catch (e) { why = String(e && e.message || e); d = null; }
    } else why = 'asked for Canvas 2D';
    if (!d) { engine = 'canvas'; d = drawCanvas(lay); }
    var out = d.bounds.filter(function (b) { return !inside(b); });
    if (out.length) throw new Error('slide text outside the frame: ' + JSON.stringify(out));
    return { engine: engine, why: why, kind: lay.kind, steps: lay.steps, texts: lay.texts, pngs: d.pngs, bounds: d.bounds, cross: lay.cross };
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
    res = String(bridge.saveResult(base + 'slide.json', JSON.stringify({ kind: r.kind, steps: r.steps, texts: r.texts, engine: r.engine })));
    if (res.indexOf('error:') === 0) throw new Error('slide.json was not saved: ' + res.slice(6));
    return res;
  }
  // No slide for this section: the film shows the text card (an empty slide.json removes the folder).
  function remove(bridge, filmId, key) { return String(bridge.saveResult(folder(filmId, key) + 'slide.json', '')); }

  var api = { W: W, H: H, MARGIN: MARGIN, TOP: TOP, LH: LH, UNIT: UNIT, KINDS: KINDS, BG: BG, FG: FG, ACCENT: ACCENT, LINE: LINE, splitAt: splitAt, boundsOf: boundsOf,
    wrap: wrap, fitBlock: fitBlock, layout: layout, inside: inside, render: render, save: save, remove: remove, folder: folder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFSlides = api;
})(typeof window !== 'undefined' ? window : this);
