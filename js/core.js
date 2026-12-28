    var KEY = "bible_verses_v4";
    var BG_KEY = "bible_bg_v4";
    var BG_IDX_KEY = "bible_bg_idx_v4";
    var FAV_KEY = "bible_favs_v4";
    var MASTER_KEY = "bible_mastered_v4";

    var verses = DEFAULTS.slice();
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (Array.isArray(saved) && saved.length) verses = saved;
    } catch (e) {}

    // 按本地日期定位「每日一经」：同一天固定、跨天自动轮换
    function dayIndex() {
      var d = new Date();
      return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    }
    var idx = dayIndex();
    var activeTag = "";   // "" 表示全部主题
    var FX_KEY = "bible_fx_v4";
    var fx = "slide";     // slide | flip
    try {
      var savedFx = localStorage.getItem(FX_KEY);
      if (savedFx === "slide" || savedFx === "flip") fx = savedFx;
    } catch (e) {}
    var bgIdx = Number(localStorage.getItem(BG_IDX_KEY) || 0) % BGS.length;
    var customBg = "";
    var hasBgPref = false;
    try {
      customBg = localStorage.getItem(BG_KEY) || "";
      hasBgPref = !!(localStorage.getItem(BG_KEY) || localStorage.getItem(BG_IDX_KEY));
    } catch (e) {}
    if (!hasBgPref && PHOTO_BGS.length) customBg = PHOTO_BGS[0].data; // 默认「窗光」
    function isFlatShade(data) {
      for (var i = 0; i < PHOTO_BGS.length; i++) {
        if (PHOTO_BGS[i].data === data) return !!PHOTO_BGS[i].flatShade;
      }
      return false;
    }

    var favs = [];
    try {
      var savedFavs = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      if (Array.isArray(savedFavs)) favs = savedFavs;
    } catch (e) {}

    var mastered = [];
    try {
      var savedMastered = JSON.parse(localStorage.getItem(MASTER_KEY) || "[]");
      if (Array.isArray(savedMastered)) mastered = savedMastered;
    } catch (e) {}

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    function verseKey(v) { return (v.ref || "") + "\u0001" + (v.text || ""); }
    function isFav(v) { return favs.indexOf(verseKey(v)) >= 0; }
    function isMastered(v) { return mastered.indexOf(verseKey(v)) >= 0; }
    function saveFavs() {
      try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {}
    }
    function saveMastered() {
      try { localStorage.setItem(MASTER_KEY, JSON.stringify(mastered)); } catch (e) {}
    }

    function getTags() {
      var tags = [];
      verses.forEach(function (v) {
        var t = v.tag || "默想";
        if (tags.indexOf(t) < 0) tags.push(t);
      });
      return tags;
    }

    function getVisible() {
      return activeTag ? verses.filter(function (v) { return (v.tag || "默想") === activeTag; }) : verses;
    }

    function currentVerse() {
      var list = getVisible();
      if (!list.length) { activeTag = ""; list = verses; }
      return list[idx % list.length];
    }

    // 1A 会话级阅读历史：仅内存态，使用 verseKey 记录身份，不写入 localStorage
    var historyKeys = [];
    var histPos = -1;
    function resetReadHistory() {
      if (!verses.length) { historyKeys = []; histPos = -1; return; }
      var list = getVisible();
      if (!list.length) { activeTag = ""; list = verses; }
      historyKeys = [verseKey(list[idx % list.length])];
      histPos = 0;
    }
    function syncIdxToKey(key) {
      if (!verses.length) { historyKeys = []; histPos = -1; return false; }
      var list = getVisible();
      if (!list.length) { activeTag = ""; list = verses; }
      for (var i = 0; i < list.length; i++) {
        if (verseKey(list[i]) === key) { idx = i; return true; }
      }
      resetReadHistory();
      return false;
    }
    function recordRead(key) {
      if (!historyKeys.length) { resetReadHistory(); return; }
      if (historyKeys[historyKeys.length - 1] !== key) {
        historyKeys.push(key);
        histPos = historyKeys.length - 1;
      }
    }
    resetReadHistory();
