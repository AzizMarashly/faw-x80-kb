/* Two changes to Material's search, made from outside its script.

   1. The index (about 1 MB) loads when somebody opens the search, not on every page. Material asks for it
      at once; the request is held here until the search gets the focus.
   2. The words people type are turned into the words the pages use: search_words.json beside the index
      (from ops/site/glossary.yml, `say` -> `find`), and Arabic and Russian endings are cut, because the
      search only completes a word at its end. The article (ال) is cut in the index itself: split_search.py. */
(function () {
  "use strict";
  var X = XMLHttpRequest.prototype, open = X.open, send = X.send;
  var held = [], url = "", wanted = false, started = false, ready = false, words = {};
  var lang = document.documentElement.lang.slice(0, 2);

  X.open = function (method, address) {
    this.isIndex = /\/search\/search_index\.json$/.test(String(address)) && String(address);
    return open.apply(this, arguments);
  };
  X.send = function () {
    var request = this, args = arguments;
    if (!request.isIndex || ready) return send.apply(request, args);
    url = request.isIndex;
    held.push(function () { send.apply(request, args); });
    start();
  };
  function start() {
    if (!wanted || !url || started) return;
    started = true;
    fetch(url.replace("search_index", "search_words"))
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (w) { words = w; }, function () {})
      .then(function () { ready = true; held.splice(0).forEach(function (go) { go(); }); });
  }
  function want() { wanted = true; start(); }
  document.addEventListener("focusin", function (e) { if (e.target.closest && e.target.closest(".md-search")) want(); });
  document.addEventListener("change", function (e) { if (e.target.id === "__search") want(); });
  if (/[?&]q=/.test(location.search)) want();

  var AR = /^[\u0621-\u064a]+$/, ARTICLE = /^(?:[وفبك]?ال|لل)(?=[\u0621-\u064a]{3})/;
  var RU = /^[а-яё]{5,}$/, RU_END = /(?:ыми|ими|ого|его|ому|ему|ами|ями|ая|яя|ое|ее|ые|ие|ый|ий|ой|ую|юю|ов|ев|ей|ам|ям|ах|ях|ом|ем|[аяоеиыуюьй])$/;
  /* words that say nothing about the topic; the search completes every word, so "в" would match a tenth of the site */
  var SMALL = { en: "a an the of for in on to is it my and or", ar: "من في على عن الى إلى لا ما ماذا هل مع أو و",
                ru: "в во на и или с со к по от до из за у о не что как при для мой" }[lang] || "";
  SMALL = " " + SMALL + " ";
  function stem(w) {
    if (lang === "ar" && AR.test(w)) {
      w = w.replace(/^([\u0621-\u064a]{3,})[ةهى]$/, "$1");
      return w.replace(/^ا(?=[\u0621-\u064a]{3})/, "*");          /* people type اطارات for إطارات */
    }
    if (lang === "ru" && RU.test(w)) {
      var s = w.replace(RU_END, "");
      return s.length >= 4 ? s : w;
    }
    return w;
  }
  function translate(q) {
    if (/["*+~^:]/.test(q)) return q;                              /* somebody uses the search syntax */
    var all = q.toLowerCase().split(/\s+/).filter(Boolean);
    var list = all.filter(function (w) { return SMALL.indexOf(" " + w + " ") < 0; });
    if (!list.length) list = all;
    if (lang === "ar") list = list.map(function (w) { return w.replace(ARTICLE, ""); });
    var text = " " + list.join(" ") + " ";
    Object.keys(words).forEach(function (w) { text = text.split(" " + w + " ").join(" " + words[w] + " "); });
    return text.trim().split(" ").map(stem).join(" ");
  }
  var post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m) {                    /* Material asks its worker: {type: 2, data: "words"} */
    if (m && m.type === 2 && typeof m.data === "string") return post.call(this, { type: 2, data: translate(m.data) });
    return post.apply(this, arguments);
  };
})();
