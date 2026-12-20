/* Clairlune site hero (phase 06, #526): the moon of keys rises and the keyboard plays "Au clair de la lune" with
   falling notes, as on the Player D2 canvas (design/screens/tools/boards_play.py:50-119). Numbers from
   docs/plans/m9-site/README.md section 4, Contract in docs/plans/m9-site/00-nen.md > Contract.
   The HTML already holds the still frame of t = 3.0 s (frame() below): without JS or with reduced motion that is all.
   With motion, one Web Animation per moving part loops the whole tune (transform / opacity only, no timer per note):
   12 pooled notes, then per played key its lit layer, its travel and its spark, and the halo of the moon.
   timeline(), slots(), frame(), fallFrames() and pulseFrames() are pure: tools/test_site_js.mjs runs them in Node. */
(function (window) {
  "use strict";

  var BEAT = 600;     /* ms, Clair.BEAT */
  var LEAD = 2400;    /* ms a note takes to fall the height of the stage */
  var REST = 1200;    /* ms of silence before the tune starts again */
  var GAP = 40;       /* ms a key goes dark before its note ends */
  var SPARK = 360;    /* ms the spark at the line takes to fade */
  var HALO = 2400;    /* ms the halo of the moon widens, once every BREATH */
  var BREATH = 6000;
  var NARROW = 600;   /* px: a narrower view shows C4-C5 only and the left hand rests */
  var POOL = 12;      /* falling note elements, reused */
  var WIDE = [48, 72];
  var SMALL = [60, 72];

  /* "Au clair de la lune" in C, [MIDI, beats], each hand played `times` times. */
  var MELODY = {
    right: [[60, 1], [60, 1], [60, 1], [62, 1], [64, 2], [62, 2], [60, 1], [64, 1], [62, 1], [62, 1], [60, 4]],
    left: [[48, 4], [48, 2], [55, 2], [48, 2], [55, 2], [48, 4]],
    times: 2
  };

  /* Keys on show for a view `width` px wide. */
  function range(width) { return width < NARROW ? SMALL : WIDE; }

  function beats(list) { return list.reduce(function (sum, note) { return sum + note[1]; }, 0); }

  /* Length of one loop in ms: the first fall, the tune, then a rest (2.4 + 19.2 + 1.2 = 22.8 s). */
  function cycle(melody, opts) {
    opts = opts || {};
    var beat = opts.beat || BEAT;
    var lead = opts.lead != null ? opts.lead : LEAD;
    var tune = Math.max(beats(melody.right || []), beats(melody.left || [])) * (melody.times || 1) * beat;
    return lead + tune + (opts.rest != null ? opts.rest : REST);
  }

  /* Notes of one loop, in ms from its start: { midi, hand, start, fall, hit, dur }. A note enters the top of the
     stage at start, its lower edge meets the line at hit = start + lead, its key sounds for dur, and at
     start + fall (fall = lead + dur) it has gone below the line. opts: beat, lead, stage (px wide: under 600 the
     left hand rests and only C4-C5 play). Sorted by hit, the right hand first on a tie. */
  function timeline(melody, opts) {
    opts = opts || {};
    var beat = opts.beat || BEAT;
    var lead = opts.lead != null ? opts.lead : LEAD;
    var width = opts.stage != null ? opts.stage : Infinity;
    var keys = range(width);
    var out = [];
    ["right", "left"].forEach(function (hand) {
      if (hand === "left" && width < NARROW) return;
      var at = 0;
      for (var n = 0; n < (melody.times || 1); n++) {
        (melody[hand] || []).forEach(function (note) {
          var dur = note[1] * beat;
          var hit = lead + at;
          at += dur;
          if (note[0] < keys[0] || note[0] > keys[1]) return;
          out.push({ midi: note[0], hand: hand, start: hit - lead, fall: lead + dur, hit: hit, dur: dur });
        });
      }
    });
    return out.sort(function (a, b) { return a.hit - b.hit || (a.hand === "right" ? -1 : 1); });
  }

  /* Shares the notes out to pooled elements: one element carries notes of one hand and one length (so its colour
     and height never change), never two at once. Returns [{ hand, dur, notes }]. */
  function slots(notes) {
    var out = [];
    notes.slice().sort(function (a, b) { return a.start - b.start; }).forEach(function (n) {
      var slot = out.filter(function (s) {
        var last = s.notes[s.notes.length - 1];
        return s.hand === n.hand && s.dur === n.dur && last.start + last.fall <= n.start;
      })[0];
      if (!slot) out.push(slot = { hand: n.hand, dur: n.dur, notes: [] });
      slot.notes.push(n);
    });
    return out;
  }

  /* The loop at time t as the HTML still frame draws it: notes on the stage, top and height in % of the stage height
     (hero.css takes 4 px off the top of each), and the keys lit at t. */
  function frame(notes, t, opts) {
    var lead = opts && opts.lead != null ? opts.lead : LEAD;
    var shown = [];
    var lit = [];
    notes.forEach(function (n) {
      if (t <= n.start || t >= n.start + n.fall) return;
      var height = 100 * n.dur / lead;
      shown.push({ midi: n.midi, hand: n.hand, top: 100 * (t - n.start) / lead - height, height: height });
      if (t >= n.hit && t < n.hit + n.dur - GAP) lit.push({ midi: n.midi, hand: n.hand });
    });
    return { notes: shown, lit: lit };
  }

  function px(n) { return +n.toFixed(2) + "px"; }

  /* Keyframes of one pooled note over a loop of `loop` ms. It waits just above the stage (bottom: 100%), falls
     `speed` px/ms straight down through each of its notes, and while out of sight below the line jumps back up
     over the key of its next note; x(midi) is that key's left edge in px. */
  function fallFrames(notes, loop, speed, x) {
    function at(t, n, y) { return { offset: t / loop, transform: "translate(" + px(x(n.midi)) + ", " + px(y) + ")" }; }
    var frames = [at(0, notes[0], 0)];
    notes.forEach(function (n, i) {
      var end = n.start + n.fall;
      frames.push(at(n.start, n, 0), at(end, n, n.fall * speed), at(end, notes[(i + 1) % notes.length], 0));
    });
    frames.push(at(loop, notes[0], 0));
    return frames;
  }

  /* Keyframes of one key's prop over a loop: `rest` between notes, shape(note) -> [[ms, value, easing?], ...] at
     each of its notes, each cut short where the key's next note begins. */
  function pulseFrames(notes, loop, prop, rest, shape) {
    function key(t, value, easing) {
      var f = { offset: t / loop };
      f[prop] = value;
      if (easing) f.easing = easing;
      return f;
    }
    var frames = [key(0, rest)];
    notes.forEach(function (n, i) {
      var next = i + 1 < notes.length ? notes[i + 1].hit : loop;
      shape(n).forEach(function (s) { frames.push(key(Math.min(s[0], next), s[1], s[2])); });
    });
    frames.push(key(loop, rest));
    return frames;
  }

  var Clair = window.Clair = window.Clair || {};
  Clair.hero = {
    MELODY: MELODY,
    POOL: POOL,
    range: range,
    cycle: cycle,
    timeline: timeline,
    slots: slots,
    frame: frame,
    fallFrames: fallFrames,
    pulseFrames: pulseFrames
  };

  var document = window.document;
  if (!document) return;

  var hero = document.querySelector('[data-block="hero"]');
  var stage = hero && hero.querySelector("[data-hero-stage]");
  var lane = stage && stage.querySelector(".hero-lane");
  var board = hero && hero.querySelector(".hero-keys");
  var halo = hero && hero.querySelector(".hero-halo");
  if (!lane || !board) return;

  /* Without CSS anchor positioning the moon centres on --stage-now (hero.css): the stage's height as laid out, which
     under 600 px follows the room the copy leaves. Kept up to date whether the fall plays or stands still. */
  if (!(window.CSS && window.CSS.supports && window.CSS.supports("anchor-name: --a"))) {
    var fit = function () { hero.style.setProperty("--stage-now", stage.clientHeight + "px"); };
    fit();
    if (typeof window.ResizeObserver === "function") new window.ResizeObserver(fit).observe(stage);
    else window.addEventListener("resize", fit, { passive: true });
  }

  if (!Clair.keys || !Clair.onScreen || !Clair.still || typeof lane.animate !== "function") {
    hero.classList.add("is-still");
    return;
  }

  var root = window.getComputedStyle(document.documentElement);
  function token(name, fallback) { return root.getPropertyValue(name).trim() || fallback; }
  function ms(name, fallback) {
    var value = parseFloat(token(name, ""));
    return isNaN(value) ? fallback : value;
  }
  var EASE = {
    standard: token("--ease-standard", "ease"),
    exit: token("--ease-exit", "ease-in"),
    key: token("--ease-key", "ease-out")
  };
  var INSTANT = ms("--dur-instant", 60);
  var FAST = ms("--dur-fast", 120);
  var HAND = { right: "var(--moonbeam)", left: "var(--ember)" };
  var LOOP = cycle(MELODY);

  function make(tag, cls) {
    var el = document.createElement(tag);
    el.className = cls;
    return el;
  }

  var pool = [];
  for (var i = 0; i < POOL; i++) pool.push(lane.appendChild(make("i", "note")));
  var sparks = {};

  function now() { return document.timeline ? document.timeline.currentTime : window.performance.now(); }

  var plan = null;     /* [{ el, frames, duration, delay }] for the current size */
  var size = "";
  var anims = [];
  var base = 0;        /* timeline time of the loop's t = 0 */
  var haloDelay = 0;
  var risen = now() + ms("--dur-cinematic", 900);  /* the halo waits for the moon to rise */
  var seen = false;
  var elapsed = null;  /* ms into the loop when it stopped off screen, to go on from there */

  function measure() {
    return [window.innerWidth, lane.getBoundingClientRect().width, stage.clientHeight].join(" ");
  }

  /* Tracks for the keyboard on show: the lane spans C3-C5 (cropped to C4-C5 by hero.css under 600 px). */
  function build() {
    size = measure();
    var width = lane.getBoundingClientRect().width;
    var speed = stage.clientHeight / LEAD;
    var notes = timeline(MELODY, { stage: window.innerWidth });
    var boxes = {};
    Clair.keys.layout(WIDE[0], WIDE[1], width).keys.forEach(function (k) { boxes[k.midi] = k; });
    var left = function (midi) { return boxes[midi].x; };
    plan = [];

    slots(notes).slice(0, POOL).forEach(function (slot, n) {
      var el = pool[n];
      el.className = "note " + slot.hand;
      el.style.height = px(slot.dur * speed - 4);
      plan.push({ el: el, frames: fallFrames(slot.notes, LOOP, speed, left) });
    });

    var byKey = {};
    notes.forEach(function (n) { (byKey[n.midi] = byKey[n.midi] || []).push(n); });
    Object.keys(sparks).forEach(function (midi) { if (!byKey[midi]) sparks[midi].style.display = "none"; });
    Object.keys(byKey).forEach(function (midi) {
      var list = byKey[midi];
      var hand = list[0].hand;
      var key = board.querySelector('.key[data-midi="' + midi + '"]');
      var glow = key && key.querySelector(".glow");
      if (!glow) return;
      key.style.setProperty("--lit", HAND[hand]);
      var spark = sparks[midi] = sparks[midi] || lane.appendChild(make("i", "spark"));
      spark.className = "spark " + hand;
      spark.style.display = "";
      spark.style.setProperty("--x", +(100 * (boxes[midi].x + boxes[midi].w / 2) / width).toFixed(4) + "%");
      plan.push({ el: glow, frames: pulseFrames(list, LOOP, "opacity", 0, function (n) {
        var off = n.hit + n.dur - GAP;
        return [[n.hit, 0], [n.hit, 1], [off, 1, EASE.standard], [off + FAST, 0]];
      }) });
      plan.push({ el: key, frames: pulseFrames(list, LOOP, "transform", "none", function (n) {
        var off = n.hit + n.dur - GAP;
        return [[n.hit, "none", EASE.standard], [n.hit + INSTANT, "translateY(2px)"],
          [off, "translateY(2px)", EASE.key], [off + FAST, "none"]];
      }) });
      plan.push({ el: spark, frames: pulseFrames(list, LOOP, "opacity", 0, function (n) {
        return [[n.hit, 0], [n.hit, 1, EASE.exit], [n.hit + SPARK, 0]];
      }) });
    });

    if (halo) {
      plan.push({ el: halo, duration: BREATH, halo: true, frames: [
        { transform: "scale(.9)", opacity: 0.7, easing: EASE.standard },
        { offset: HALO / BREATH, transform: "scale(1.5)", opacity: 0 },
        { transform: "scale(1.5)", opacity: 0 }
      ] });
    }
  }

  function halt() {
    anims.forEach(function (a) { a.cancel(); });
    anims = [];
  }

  /* Every part on one clock: the loop's t = 0 is `from` on the document timeline. */
  function play(from) {
    halt();
    if (!plan || size !== measure()) build();
    base = from;
    anims = plan.map(function (p) {
      var a = p.el.animate(p.frames, { duration: p.duration || LOOP, iterations: Infinity });
      a.startTime = from + (p.halo ? haloDelay : 0);
      return a;
    });
  }

  function start() {
    seen = true;
    if (Clair.still()) return;
    var t = now();
    if (elapsed == null) haloDelay = Math.max(0, risen - t);
    play(elapsed == null ? t : t - elapsed);
    elapsed = null;
  }

  /* Off screen: stop, and go on from the same note on the way back. Tab hidden: a new loop when it shows again,
     so no notes pile up. */
  function stop() {
    seen = false;
    elapsed = anims.length && !document.hidden ? now() - base : null;
    halt();
  }

  Clair.onScreen(hero, start, stop);

  Clair.onStill(function (isStill) {
    if (isStill) {
      elapsed = null;
      halt();
    } else if (seen) {
      start();
    }
  });

  /* A new size (the 600 px step, the stage height, the lane width) needs new tracks: rebuilt on the same clock. Under
     600 px the stage takes the room the copy leaves, so a web font swap or a new text size changes it as well. */
  var queued = false;
  function resized() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () {
      queued = false;
      if (anims.length && size !== measure()) play(base);
    });
  }
  window.addEventListener("resize", resized, { passive: true });
  if (typeof window.ResizeObserver === "function") new window.ResizeObserver(resized).observe(stage);
})(window);
