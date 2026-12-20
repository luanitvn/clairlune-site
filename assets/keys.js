/* Clairlune site keyboard (phase 05, #525): Clair.keys and the segmented key strip between blocks.
   Geometry of design/screens/tools/lib.py > kb_layout / keyboard (the Player D2 keyboard), numbers from
   docs/plans/m9-site/README.md section 4, Contract in docs/plans/m9-site/00-nen.md > Contract.
   layout() and noteName() are pure: tools/test_site_js.mjs runs them in Node with a bare window and no document.
   Without this file the page still reads: a divider stays the 1 px hairline of site.css. */
(function (window) {
  "use strict";

  var WHITE = [0, 2, 4, 5, 7, 9, 11];                          /* pitch classes of the white keys */
  var BLACK = 0.58;                                            /* black key width / white key width */
  var SHIFT = { 1: -0.12, 3: 0.12, 6: -0.15, 8: 0, 10: 0.15 }; /* black key offset, x black key width */
  var HANDS = { right: "--moonbeam", left: "--ember" };
  var STRIP_KEY = 28;   /* px, a white key of the divider strip, its 1 px right border included */
  var STRIP_STEP = 18;  /* ms between two white keys of the ripple */
  var WAVE_STEPS = 16;  /* gradient stops per half of the ripple band */
  var CURVES = {        /* CSS easing keywords as cubic-bezier points */
    linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1],
    "ease-in-out": [0.42, 0, 0.58, 1]
  };

  /* note_names_letters / note_names_solfege of android/app/src/main/res/values{,-vi}/strings.xml: the white keys,
     each black key is the white key below it with a sharp. Escapes keep the file ASCII: \u266F is the sharp sign,
     "\u0110\u00F4" is Do and "R\u00EA" is Re with Vietnamese marks. */
  var SHARP = "\u266F";
  var NAMES = {
    letter: { en: ["C", "D", "E", "F", "G", "A", "B"] },
    solfege: {
      en: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
      vi: ["\u0110\u00F4", "R\u00EA", "Mi", "Fa", "Sol", "La", "Si"]
    }
  };

  function pitch(midi) { return ((midi % 12) + 12) % 12; }
  function isWhite(midi) { return WHITE.indexOf(pitch(midi)) >= 0; }

  /* Key boxes for MIDI lo..hi across width (any unit): { keys: [{ midi, black, x, w }], white: white key width }.
     The numbers of kb_layout before its rounding to 0.1; a black key sits on the white key just below it. */
  function layout(lo, hi, width) {
    var count = 0;
    var m;
    for (m = lo; m <= hi; m++) if (isWhite(m)) count++;
    var ww = width / count;
    var bw = ww * BLACK;
    var keys = [];
    var index = -1;
    for (m = lo; m <= hi; m++) {
      if (isWhite(m)) {
        index++;
        keys.push({ midi: m, black: false, x: index * ww, w: ww });
      } else {
        keys.push({ midi: m, black: true, x: (index + 1) * ww - bw / 2 + SHIFT[pitch(m)] * bw, w: bw });
      }
    }
    return { keys: keys, white: ww };
  }

  /* Name of a key: system "letter" | "solfege" | "none", lang "en" | "vi". As on the canvas keyboard, only a C
     carries its octave number, and only in letters (C4 is middle C). "none" gives "". */
  function noteName(midi, system, lang) {
    var table = NAMES[system];
    if (!table) return "";
    var names = table[lang] || table.en;
    var pc = pitch(midi);
    var white = WHITE.indexOf(pc);
    var name = white >= 0 ? names[white] : names[WHITE.indexOf(pc - 1)] + SHARP;
    if (system === "letter" && pc === 0) name += Math.floor(midi / 12) - 1;
    return name;
  }

  /* Points [x, y] along a CSS easing, at WAVE_STEPS + 1 even steps of the curve's own parameter: close together
     where it bends. cubic-bezier(x1, y1, x2, y2) or a keyword; anything else (steps(), linear(), an empty token)
     is ease, the CSS default. */
  function curve(css) {
    var text = String(css || "").trim();
    var match = /^cubic-bezier\(([^)]*)\)$/.exec(text);
    var p = match ? match[1].split(",").map(Number) : CURVES[text];
    if (!p || p.length !== 4 || p.some(isNaN)) p = CURVES.ease;
    function at(a, b, t) { return 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t; }
    var points = [];
    for (var k = 0; k <= WAVE_STEPS; k++) {
      var t = k / WAVE_STEPS;
      points.push([at(p[0], p[2], t), at(p[1], p[3], t)]);
    }
    return points;
  }

  /* The divider ripple as one band of --brass-tint that slides across the strip (#573): the compositor only moves
     it, nothing repaints per key. The band is one fade laid out in space, STRIP_KEY px per STRIP_STEP ms, so the
     middle of white key n fades 0 -> 1 -> 0 over dur ms with ease on each half, n x STRIP_STEP ms after the first:
     the per-key keyframes (0 / 50 / 100 %) it replaced. whites: white keys in the strip, ease: a CSS easing.
     Returns { width (px), from, to (translateX in px, linear), duration (ms), stops: [[% from the left, opacity]] }. */
  function wave(whites, dur, ease) {
    var speed = STRIP_KEY / STRIP_STEP;
    var width = dur * speed;
    var middle = (STRIP_KEY - 1) / 2;
    var stops = [];
    /* p: progress of the fade, 0 at the band's leading right edge; first the rise, then the fall without its
       repeated peak. Listed right to left, then turned to read left to right. */
    var points = curve(ease);
    points.forEach(function (xy) { stops.push([xy[0] / 2, xy[1]]); });
    points.slice(1).forEach(function (xy) { stops.push([0.5 + xy[0] / 2, 1 - xy[1]]); });
    stops = stops.reverse().map(function (s) { return [+((1 - s[0]) * 100).toFixed(2), +s[1].toFixed(4)]; });
    var duration = (whites - 1) * STRIP_STEP + dur;
    return { width: width, from: middle - width, to: middle - width + duration * speed, duration: duration,
      stops: stops };
  }

  var Clair = window.Clair = window.Clair || {};
  var document = window.document;

  function make(tag, cls) {
    var el = document.createElement(tag);
    el.className = cls;
    return el;
  }

  function pct(n) { return +n.toFixed(4) + "%"; }

  function pageLang() { return /^vi\b/i.test(document.documentElement.lang) ? "vi" : "en"; }

  /* Fills el with a keyboard: felt strip, then white and black keys placed in % of el, so it follows the block's
     size without measuring. The block's CSS sets el's height. opts: lo, hi (else data-keys="lo-hi"), labels
     ("letter" default, "solfege", "none"), lang (else <html lang>), all (name every white key, not only C),
     felt (false: no felt strip), tag ("span" default, "button" for a playable keyboard). Every key gets data-midi
     and an i.glow lit layer at opacity 0. Keys already in the HTML (a static keyboard written so the page reads
     without JS) are kept: build only adds a missing lit layer. Returns el. */
  function build(el, opts) {
    opts = opts || {};
    el.classList.add("keys");
    var written = el.querySelectorAll(".key");
    if (written.length) {
      Array.prototype.forEach.call(written, function (key) {
        if (!key.querySelector(".glow")) key.insertBefore(make("i", "glow"), key.firstChild);
      });
      return el;
    }
    var range = /^(\d+)-(\d+)$/.exec(el.getAttribute("data-keys") || "") || [];
    var lo = opts.lo != null ? opts.lo : +range[1];
    var hi = opts.hi != null ? opts.hi : +range[2];
    if (!(hi >= lo)) return el;
    el.setAttribute("data-keys", lo + "-" + hi);
    var system = opts.labels || "letter";
    var lang = opts.lang || pageLang();
    var tag = opts.tag || "span";
    var frag = document.createDocumentFragment();
    if (opts.felt !== false) frag.appendChild(make("i", "felt"));
    layout(lo, hi, 100).keys.forEach(function (k) {
      var key = make(tag, "key " + (k.black ? "black" : "white"));
      if (tag === "button") key.type = "button";
      key.setAttribute("data-midi", k.midi);
      key.style.left = pct(k.x);
      key.style.width = k.black ? pct(k.w) : "calc(" + pct(k.w) + " - 2px)";
      key.appendChild(make("i", "glow"));
      var name = k.black || !(opts.all || pitch(k.midi) === 0) ? "" : noteName(k.midi, system, lang);
      if (name) {
        var label = make("b", "label");
        label.textContent = name;
        key.appendChild(label);
      }
      frag.appendChild(key);
    });
    el.appendChild(frag);
    return el;
  }

  function keyOf(el, midi) { return el.querySelector('.key[data-midi="' + midi + '"]'); }

  /* Lights a key (on !== false) or puts it out. hand: "right" (--moonbeam, default), "left" (--ember) or a colour
     token such as "--danger". The lit layer shows at once and fades over --dur-fast (keys.css). Returns the key. */
  function light(el, midi, hand, on) {
    var key = keyOf(el, midi);
    if (!key) return null;
    var lit = on !== false;
    if (lit) {
      var token = HANDS[hand] || (/^--[\w-]+$/.test(hand || "") ? hand : HANDS.right);
      key.style.setProperty("--lit", "var(" + token + ")");
    }
    key.classList.toggle("is-lit", lit);
    return key;
  }

  /* Key travel: down 2 px over --dur-instant, back up over --dur-fast with --ease-key (keys.css). */
  function press(el, midi) {
    var key = keyOf(el, midi);
    if (key) key.classList.add("is-down");
    return key;
  }

  function release(el, midi) {
    var key = keyOf(el, midi);
    if (key) key.classList.remove("is-down");
    return key;
  }

  Clair.keys = {
    layout: layout,
    build: build,
    light: light,
    press: press,
    release: release,
    noteName: noteName,
    wave: wave            /* for tools/test_site_js.mjs */
  };

  if (!document) return;

  /* Divider strip: white keys of 28 px from a C at the left edge, as many as the window can get wide on this screen
     (topped up if it grows past that); .divider clips the rest, so the page never scrolls sideways. */
  function whitesWanted() {
    var screen = window.screen || {};
    var widest = Math.max(window.innerWidth || 0, screen.width || 0, screen.height || 0);
    return Math.ceil(widest / STRIP_KEY) + 1;
  }

  function whiteMidi(n) { return 12 * Math.floor(n / 7) + WHITE[n % 7]; }

  function fillStrip(el, whites) {
    var have = el.querySelectorAll(".seg.white").length;
    if (whites <= have) return;
    var after = have ? whiteMidi(have - 1) : -1;
    var frag = document.createDocumentFragment();
    layout(0, whiteMidi(whites - 1), whites * STRIP_KEY).keys.forEach(function (k) {
      if (k.midi <= after) return;
      var seg = make("i", "seg " + (k.black ? "black" : "white"));
      seg.style.left = +k.x.toFixed(2) + "px";
      seg.style.width = +k.w.toFixed(2) + "px";
      frag.appendChild(seg);
    });
    el.appendChild(frag);
  }

  function token(name) {
    return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function ms(name, fallback) {
    var value = parseFloat(token(name));
    return isNaN(value) ? fallback : value;
  }

  /* The ripple layer, built with the strip so that a ripple only starts an animation (no new element, no layout):
     .wash shows through the inside of the white keys only (keys.css), its band of wave() waits left of the strip. */
  function addWash(el, shape) {
    var band = make("i", "");
    band.style.width = +shape.width.toFixed(2) + "px";
    band.style.backgroundImage = "linear-gradient(to right, " + shape.stops.map(function (s) {
      return "color-mix(in srgb, var(--brass-tint) " + +(s[1] * 100).toFixed(2) + "%, transparent) " + s[0] + "%";
    }).join(", ") + ")";
    var wash = make("i", "wash");
    wash.appendChild(band);
    el.insertBefore(wash, el.firstChild);
    return band;
  }

  /* One left-to-right ripple the first time the strip comes on screen; none under reduced motion. Only the band's
     transform moves, linearly (the fade is in its gradient), so the compositor runs it and nothing repaints. */
  function ripple(el, band, dur, ease) {
    if (!Clair.onScreen || !band.animate) return;
    var done = false;
    Clair.onScreen(el, function () {
      if (done) return;
      done = true;
      if (Clair.still && Clair.still()) return;
      var w = wave(el.querySelectorAll(".seg.white").length, dur, ease);
      band.animate([{ transform: "translateX(" + +w.from.toFixed(2) + "px)" },
        { transform: "translateX(" + +w.to.toFixed(2) + "px)" }], { duration: w.duration, easing: "linear" });
    });
  }

  var dividers = Array.prototype.slice.call(document.querySelectorAll("[data-divider]"));
  if (dividers.length) {
    var whites = whitesWanted();
    var dur = ms("--dur-medium", 320);
    var ease = token("--ease-standard");
    var shape = wave(whites, dur, ease);
    dividers.forEach(function (el) {
      fillStrip(el, whites);
      ripple(el, addWash(el, shape), dur, ease);
    });
    var queued = false;
    window.addEventListener("resize", function () {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () {
        queued = false;
        var wanted = whitesWanted();
        if (wanted > whites) {
          whites = wanted;
          dividers.forEach(function (el) { fillStrip(el, whites); });
        }
      });
    }, { passive: true });
  }

  /* A keyboard left empty in the HTML (data-keys="lo-hi") is filled with the defaults; a written one gets its lit
     layers. A block that wants other options leaves data-keys off and calls build itself. */
  Array.prototype.forEach.call(document.querySelectorAll("[data-keys]"), function (el) { build(el); });
})(window);
