/* The home page (the Reports page): search, filters, and the first ten cards with a "Show all" button.
   Without JavaScript every card shows, the tag filters still work (CSS), and the
   search box, sliders, colour filters and button stay hidden.
   The search, filters and sort are kept in sessionStorage, so they are still set when the visitor comes
   back from another page. They are forgotten when the tab is closed. */
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll("#review-grid .review-card"));
  var search = document.getElementById("crm-search");
  var searchForm = document.getElementById("search-form");
  var filters = document.getElementById("card-filters");
  var tagBoxes = Array.prototype.slice.call(filters.querySelectorAll(".tag-opt input"));
  var sc = document.getElementById("score-min");
  var lo = document.getElementById("price-min");
  var hi = document.getElementById("price-max");
  var sortBy = document.getElementById("sort-by");
  var grid = document.getElementById("review-grid");
  var limit = +grid.dataset.limit || cards.length;
  var showAll = document.getElementById("show-all");
  var expanded = false;
  var norm = function (s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ""); };

  // Fuzzy name match. Lower is better; -1 means no match.
  function rank(q, name) {
    if (!q) return 0;
    var i = name.indexOf(q);
    if (i === 0) return 0;
    if (i > 0) return 1;
    var pos = -1, gaps = 0;
    for (var k = 0; k < q.length; k++) {
      var next = name.indexOf(q[k], pos + 1);
      if (next === -1) return -1;
      if (pos >= 0) gaps += next - pos - 1;
      pos = next;
    }
    return 2 + gaps / 10;
  }

  // A score's colour, the same bands as band() in build_site.py.
  function band(s) { return s >= 7.5 ? "good" : s >= 5.5 ? "ok" : "bad"; }

  // The colours ticked for each category: {category number: ["good", ...]}. A category with none
  // ticked, or all three, lets every CRM through, so it is left out.
  var colourBoxes = Array.prototype.slice.call(filters.querySelectorAll(".cf-opt input[data-cat]"));
  function pickedColours() {
    var picked = {};
    colourBoxes.forEach(function (b) {
      if (b.checked) (picked[b.dataset.cat] = picked[b.dataset.cat] || []).push(b.value);
    });
    Object.keys(picked).forEach(function (k) { if (picked[k].length === 3) delete picked[k]; });
    return picked;
  }

  // Price sliders are logarithmic: positions 0-1000 map to $0-max, halfway is $1,000, prices snap to $100.
  var steps = +hi.max, maxPrice = +lo.dataset.maxPrice, K = Math.log(maxPrice / 100 + 1);
  function toPrice(pos) { return Math.round(Math.exp(pos / steps * K) - 1) * 100; }
  function fmt(n) { return "$" + Number(n).toLocaleString("en-US") + " USD"; }

  // Every choice in the search box and the Filters panel, saved as {control: value or ticked}.
  var KEY = "crmFilters";
  var controls = [search].concat(Array.prototype.slice.call(filters.querySelectorAll("input:not([type=reset]), select")));
  function controlKey(el) { return el.id || "cat" + el.dataset.cat + "-" + el.value; }
  function saveFilters() {
    var saved = {};
    controls.forEach(function (el) { saved[controlKey(el)] = el.type === "checkbox" ? el.checked : el.value; });
    try { sessionStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* storage blocked: this page only */ }
  }
  function loadFilters() {
    var saved;
    try { saved = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* as if nothing was saved */ }
    if (!saved) return;
    controls.forEach(function (el) {
      var v = saved[controlKey(el)];
      if (v === undefined) return;
      if (el.type === "checkbox") el.checked = v; else el.value = v;
    });
    if (sortBy.selectedIndex < 0) sortBy.selectedIndex = 0;  // a sort that no longer exists
  }

  // A card's badge: its place in the list as it is shown now, with a medal for the top three.
  function setPlace(card, n) {
    var badge = card.querySelector(".place-badge");
    var tens = n % 100, suffix = tens > 10 && tens < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
    badge.className = "place-badge" + (n <= 3 ? " " + ["gold", "silver", "bronze"][n - 1] : "");
    badge.querySelector(".place-text").textContent = n + suffix + " Place";
    badge.hidden = false;
  }

  function run(ev) {
    var pa = +lo.value, pb = +hi.value;
    if (pa > pb) { if (ev && ev.target === lo) { pa = pb; lo.value = pb; } else { pb = pa; hi.value = pa; } }
    var a = toPrice(pa), b = toPrice(pb), s = +sc.value;
    lo.setAttribute("aria-valuetext", fmt(a)); hi.setAttribute("aria-valuetext", fmt(b));
    document.getElementById("price-lo").textContent = fmt(a) + "/year";
    document.getElementById("price-hi").textContent = fmt(b) + "/year";
    document.getElementById("price-fill").style.left = (pa / steps * 100) + "%";
    document.getElementById("price-fill").style.right = (100 - pb / steps * 100) + "%";
    var so = document.getElementById("score-out");
    so.textContent = s >= 10 ? "10" : s > 0 ? s.toFixed(1).replace(/\.0$/, "") + "+" : "Any";  // whole numbers without ".0", as everywhere
    so.className = "score" + (s <= 0 ? "" : " " + band(s));
    document.getElementById("score-fill").style.left = (s * 10) + "%";

    var q = norm(search.value);
    var ranks = cards.map(function (c) { return rank(q, norm(c.dataset.name)); });
    // Search company names only when no CRM name matches (so "real" doesn't match every "real estate").
    if (q.length >= 3 && ranks.every(function (r) { return r < 0; })) {
      ranks = cards.map(function (c) { return norm(c.dataset.extra).indexOf(q) !== -1 ? 50 : -1; });
    }
    // Sort: the "Sort by" choice, ties broken by overall score. While searching,
    // the closest name matches still come first.
    var parts = sortBy.value.split(":"), key = parts[0], dir = +parts[1];
    var place = {};
    cards.slice().sort(function (x, y) {
      return dir * (x.dataset[key] - y.dataset[key]) || (y.dataset.score - x.dataset.score);
    }).forEach(function (c, i) { place[c.dataset.slug] = i; });
    var colours = pickedColours(), colourCats = Object.keys(colours);
    // The market tags ticked; none ticked lets every CRM through.
    var tags = tagBoxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
    var matches = [];
    cards.forEach(function (c, i) {
      var ok = ranks[i] >= 0 && (!tags.length || tags.indexOf(c.dataset.market) !== -1) &&
               +c.dataset.score >= s && +c.dataset.price >= a && +c.dataset.price <= b &&
               colourCats.every(function (k) { return colours[k].indexOf(band(+c.dataset["cat" + k])) !== -1; });
      c.style.order = (q ? Math.round(ranks[i] * 10) * 100 : 0) + place[c.dataset.slug];
      if (ok) matches.push(c);
    });
    // Only the first `limit` matches show, in their order, until "Show all" is pressed.
    matches.sort(function (x, y) { return x.style.order - y.style.order; });
    var keep = expanded ? matches.length : Math.min(limit, matches.length);
    cards.forEach(function (c) { c.hidden = true; });
    matches.slice(0, keep).forEach(function (c, i) { c.hidden = false; setPlace(c, i + 1); });
    var shown = matches.length;
    showAll.parentNode.hidden = keep >= matches.length;
    showAll.textContent = "Show all " + matches.length + " CRMs";
    document.getElementById("filter-count").textContent = "Showing " + keep + " of " + cards.length + " CRMs";
    // While the Filters panel is closed, its header still says how many filters are on.
    var active = (tags.length ? 1 : 0) + (s > 0 ? 1 : 0) + (pa > 0 || pb < steps ? 1 : 0) + colourCats.length;
    var badge = document.getElementById("filter-active");
    badge.textContent = active + " active";
    badge.hidden = active === 0;
    document.getElementById("no-results").hidden = shown > 0;
    saveFilters();
  }
  search.addEventListener("input", run);
  filters.addEventListener("input", run);
  sortBy.addEventListener("change", run);
  showAll.addEventListener("click", function () {
    var next = matchesAfter();
    expanded = true;
    showAll.setAttribute("aria-expanded", "true");
    run();
    if (next) next.querySelector(".rc-review").focus();  // keyboard users land on the first new card
  });
  // The first card that "Show all" will reveal.
  function matchesAfter() {
    var hiddenOnes = cards.filter(function (c) { return c.hidden; })
                          .sort(function (x, y) { return x.style.order - y.style.order; });
    return hiddenOnes[0];
  }
  filters.addEventListener("reset", function () { setTimeout(function () { search.value = ""; run(); }, 0); });
  searchForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var first = cards.filter(function (c) { return !c.hidden; })
                     .sort(function (x, y) { return (+x.style.order || 0) - (+y.style.order || 0); })[0];
    if (first) first.querySelector(".rc-review").click();
  });

  // Compare (the Add to Compare button on each card) is in site.js: it works on every page.

  Array.prototype.forEach.call(document.querySelectorAll(".js-only"), function (el) { el.hidden = false; });
  searchForm.hidden = false;
  loadFilters();
  run();
  // The Back button can bring back an older copy of this page, so set the latest choices again.
  window.addEventListener("pageshow", function () { loadFilters(); run(); });
})();
