/* Clairlune site core (phase 01, #521): window.Clair, shared by every block script.
   Adapted from Tapcadence site/assets/site.js (commit 1dd5abb): still(), onScreen(), scroll reveals.
   Contract: docs/plans/m9-site/00-nen.md > State và event. The page reads in full without this file:
   CSS hides [data-reveal] only under html.js and shows it again when the user prefers reduced motion.
   No library, nothing kept between visits, no request. */
(function () {
  "use strict";

  var TICK = 150;   /* ms, a quarter of a beat: every decorative delay is a multiple of it */
  var BEAT = 600;   /* ms, one beat of the hero tune */
  var SCROLLED = 8; /* px scrolled before the header border firms up */

  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var hasIO = "IntersectionObserver" in window;
  var stillListeners = [];

  /* True while the user asks for reduced motion. */
  function still() { return reduce.matches; }

  /* cb(isStill) runs when the setting changes while the page is open. */
  function onStill(cb) { stillListeners.push(cb); }

  function stillChanged() {
    var now = still();
    stillListeners.slice().forEach(function (cb) { cb(now); });
  }
  if (reduce.addEventListener) reduce.addEventListener("change", stillChanged);
  else if (reduce.addListener) reduce.addListener(stillChanged);

  /* start() when el is on screen and the tab is visible, stop() when either ends; the calls alternate,
     so a block can restart its clock in start() instead of catching up on missed notes. */
  function onScreen(el, start, stop) {
    var seen = !hasIO;
    var running = false;
    function sync() {
      var want = seen && !document.hidden;
      if (want === running) return;
      running = want;
      if (want) { if (start) start(); }
      else if (stop) stop();
    }
    if (hasIO) {
      new IntersectionObserver(function (entries) {
        seen = entries[entries.length - 1].isIntersecting;
        sync();
      }, { rootMargin: "60px 0px" }).observe(el);
    }
    document.addEventListener("visibilitychange", sync);
    sync();
  }

  /* Reveal on scroll: each [data-reveal] rises into place once, data-reveal-step="n" waits n ticks.
     Safe to call again after a block adds elements. Reduced motion or no IntersectionObserver: all at once. */
  var revealer = null;

  function enter(el) {
    var step = parseInt(el.getAttribute("data-reveal-step"), 10) || 0;
    if (step > 0) {
      el.style.transitionDelay = step * TICK + "ms";
      el.addEventListener("transitionend", function clear(e) {
        if (e.target !== el) return;
        el.style.transitionDelay = "";
        el.removeEventListener("transitionend", clear);
      });
    }
    el.classList.add("is-in");
  }

  function reveal() {
    var waiting = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]:not(.is-in)"));
    if (!hasIO || still()) {
      if (revealer) { revealer.disconnect(); revealer = null; }
      waiting.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    if (!revealer) {
      revealer = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          revealer.unobserve(e.target);
          enter(e.target);
        });
      }, { rootMargin: "0px 0px -8% 0px" });
    }
    waiting.forEach(function (el) { revealer.observe(el); });
  }

  onStill(function (now) { if (now) reveal(); });

  /* Header: firmer bottom border once the page has scrolled a little. */
  var header = document.querySelector("[data-header]");
  if (header) {
    var queued = false;
    var syncHeader = function () {
      queued = false;
      header.classList.toggle("scrolled", (window.scrollY || doc.scrollTop) > SCROLLED);
    };
    window.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(syncHeader);
    }, { passive: true });
    syncHeader();
  }

  window.Clair = {
    still: still,
    onStill: onStill,
    onScreen: onScreen,
    reveal: reveal,
    TICK: TICK,
    BEAT: BEAT
  };

  reveal();
})();
