/* Real Estate CRM Compare: small helpers on every page. Copied to site/site.js by the pipeline.
   The review feed pauses while it is tapped or focused.
   The section guide on the left bolds the link to the section being read.
   On a comparison page, one button opens (or closes) every feature group where the two CRMs differ.
   Compare: "Add to Compare" and the Compare button on a product card (a click on the card itself does
   nothing), and the bar that slides up from the bottom, with a slot for each of the two CRMs' logos. The picks are kept in localStorage, so they carry from page to page. */
(function () {
  document.querySelectorAll(".feed-window").forEach(function (w) {
    w.addEventListener("click", function () { w.classList.toggle("paused"); });
  });

  // Section guide: the current section is the last one whose heading has passed a line a third of
  // the way down the window; at the very bottom of the page it is the last section.
  var links = Array.prototype.slice.call(document.querySelectorAll(".section-guide a[href^='#']"));
  var pairs = links.map(function (a) {
    return { a: a, h: document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))) };
  }).filter(function (p) { return p.h; });
  if (!pairs.length) return;
  var current = null, queued = false;
  function update() {
    queued = false;
    var line = window.innerHeight / 3, pick = null;
    var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atBottom) {
      pick = pairs[pairs.length - 1];
    } else {
      pairs.forEach(function (p) { if (p.h.getBoundingClientRect().top <= line) pick = p; });
    }
    if (pick === current) return;
    if (current) current.a.removeAttribute("aria-current");
    if (pick) pick.a.setAttribute("aria-current", "location");
    current = pick;
  }
  function queue() { if (!queued) { queued = true; window.requestAnimationFrame(update); } }
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
})();

(function () {
  document.querySelectorAll(".ss-open").forEach(function (b) {
    b.hidden = false;
    b.addEventListener("click", function () {
      var open = b.dataset.open !== "1";
      document.querySelectorAll(".ss-det[data-diff]").forEach(function (d) { d.open = open; });
      b.dataset.open = open ? "1" : "0";
      b.textContent = open ? "Close every group" : "Open every group that differs";
    });
  });
})();

// Compare. Each card (product_card() in build_site.py) has data-slug, data-name and data-vs (the CRMs
// it has a comparison page with). Two CRMs can be compared only when that page exists, so once one is
// picked, cards without a page for that pair can't be added. With two picked, a third replaces the
// lower-scoring one (or, if the new CRM has no comparison page with the higher-scoring one, the other
// one). The bar (page() in build_site.py) names the picks and opens the comparison page once there are two.
(function () {
  var KEY = "crmCompare";
  var bar = document.getElementById("compare-bar");
  if (!bar) return;
  var cards = Array.prototype.slice.call(document.querySelectorAll(".review-card[data-slug]"));
  var names = document.getElementById("compare-names");
  var go = document.getElementById("compare-go");
  var slot1 = document.getElementById("compare-slot-1"), slot2 = document.getElementById("compare-slot-2");
  var root = bar.getAttribute("data-root") || "";
  var picks = [];

  function load() {
    try { picks = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { picks = []; }
    picks = picks.filter(function (p) { return p && p.slug; }).slice(0, 2);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (e) { /* private mode: this page only */ } }
  function info(card) {
    return { slug: card.dataset.slug, name: card.dataset.name, logo: card.dataset.logo || "",
             score: +card.dataset.score || 0, vs: (card.dataset.vs || "").split(" ").filter(Boolean) };
  }
  function has(slug) { return picks.some(function (p) { return p.slug === slug; }); }
  function pairs(x, p) { return x.vs.indexOf(p.slug) !== -1 || p.vs.indexOf(x.slug) !== -1; }
  // With two picked, which one a third CRM would replace: the lower-scoring one, unless the new CRM
  // has no comparison page with the one that would stay. -1 when it can't be added at all.
  function replaces(x) {
    var low = (picks[0].score || 0) <= (picks[1].score || 0) ? 0 : 1, high = 1 - low;
    if (pairs(x, picks[high])) return low;
    if (pairs(x, picks[low])) return high;
    return -1;
  }
  // Can this CRM be added next to what is already picked?
  function canAdd(x) {
    if (has(x.slug)) return true;
    if (picks.length >= 2) return replaces(x) !== -1;
    if (picks.length === 1) return pairs(x, picks[0]);
    return true;
  }
  function href() {
    var s = [picks[0].slug, picks[1].slug].sort();
    return root + "compare/" + s[0] + "-vs-" + s[1];
  }
  function text(el, t, extra) {
    el.textContent = t;
    if (extra) { var m = document.createElement("span"); m.className = "muted"; m.textContent = extra; el.appendChild(m); }
  }

  // One slot of the bar: the CRM's logo (or its initials when it has none), or an empty dashed box.
  function slot(el, p) {
    el.textContent = "";
    el.classList.toggle("empty", !p);
    el.title = p ? p.name : "Pick a second CRM";
    if (!p) return;
    if (p.logo) {
      var img = document.createElement("img");
      img.src = root + p.logo;
      img.alt = p.name;
      el.appendChild(img);
    } else {
      var m = document.createElement("span");
      m.className = "compare-mono";
      m.textContent = p.name.slice(0, 2);
      el.appendChild(m);
    }
  }

  function render() {
    cards.forEach(function (c) {
      var x = info(c), box = c.querySelector(".pick-box"), btn = c.querySelector(".rc-compare-btn");
      if (!box) return;
      var on = has(x.slug), ok = canAdd(x);
      box.checked = on;
      box.disabled = !ok;
      if (btn) btn.disabled = !ok;
      c.classList.toggle("picked", on);
      var swap = !on && picks.length >= 2 && ok ? picks[replaces(x)] : null;
      var why = !ok ? (picks.length >= 2 ? "No comparison page with " + picks[0].name + " or " + picks[1].name + " yet"
                                         : "No comparison page with " + picks[0].name + " yet")
                    : swap ? "Add to Compare, in place of " + swap.name : "Add to Compare";
      box.parentNode.title = why;
      if (btn) btn.title = !ok ? why : swap ? "Compare with " + picks[1 - picks.indexOf(swap)].name + ", in place of " + swap.name
                                    : picks.length === 1 && !on ? "Compare with " + picks[0].name : "Compare " + x.name;
    });
    if (!picks.length) {
      bar.classList.remove("open");
      bar.hidden = true;
      return;
    }
    slot(slot1, picks[0]);
    slot(slot2, picks[1]);
    if (picks.length === 2) {
      text(names, picks[0].name + " vs " + picks[1].name);
      go.href = href();
      go.removeAttribute("aria-disabled");
      go.hidden = false;
    } else {
      text(names, picks[0].name, " · add one more CRM to compare");
      go.removeAttribute("href");
      go.hidden = true;
    }
    bar.hidden = false;
    requestAnimationFrame(function () { bar.classList.add("open"); });
  }
  function nudge() {
    bar.classList.remove("nudge");
    void bar.offsetWidth;
    bar.classList.add("nudge");
  }
  function add(card) {
    var x = info(card);
    if (has(x.slug) || !canAdd(x)) return false;
    if (picks.length >= 2) picks.splice(replaces(x), 1);
    picks.push(x);
    save();
    return true;
  }

  cards.forEach(function (c) {
    var box = c.querySelector(".pick-box"), btn = c.querySelector(".rc-compare-btn");
    if (!box) return;
    box.addEventListener("change", function () {
      if (box.checked) add(c);
      else { picks = picks.filter(function (p) { return p.slug !== c.dataset.slug; }); save(); }
      render();
    });
    if (btn) btn.addEventListener("click", function () {
      add(c);
      render();
      if (picks.length === 2) window.location.href = href();
      else nudge();
    });
  });
  document.getElementById("compare-clear").addEventListener("click", function () { picks = []; save(); render(); });
  // Picks made on another page (or another tab) show when coming back to this one.
  window.addEventListener("pageshow", function () { load(); render(); });
  window.addEventListener("storage", function (ev) { if (ev.key === KEY) { load(); render(); } });

  Array.prototype.forEach.call(document.querySelectorAll(".rc-compare.js-only"), function (el) { el.hidden = false; });
  load();
  render();
})();
