    var KEY = "bible_verses_v4";
    var BG_KEY = "bible_bg_v4";
    var BG_IDX_KEY = "bible_bg_idx_v4";
    var FAV_KEY = "bible_favs_v4";
    var MASTER_KEY = "bible_mastered_v4";

    // ===== v1.3.0 经文库升级（211 → 500）=====
    // 标记键 bible_lib_v1 为独立迁移状态键，不改动六个业务存储键。
    // 值: "500" 已升级到 500 条版本；"500:declined" 用户选择保留现有经文库。
    // 未来扩充到 1000 条时，只需提升 LIB_VERSION 并换用上一版基线 keys，标记机制无需重做。
    var LIB_KEY = "bible_lib_v1";
    var LIB_VERSION = 500;
    var libPending = null; // 待用户确认的升级（旧库有删改或完全自定义时）
    var libWasFresh = false; // 本次启动没有任何已保存经文库（新用户 / 经文库键缺失）

    function readLibMarker() {
      try { return localStorage.getItem(LIB_KEY) || ""; } catch (e) { return ""; }
    }
    function libMarkerVersion(m) {
      var n = parseInt(String(m || "").split(":")[0], 10);
      return isNaN(n) ? 0 : n;
    }
    function writeLibMarker(v) {
      try { localStorage.setItem(LIB_KEY, v); return true; } catch (e) { return false; }
    }
    // 任何新版本整库写入成功后调用，表示当前库已处于本版本状态
    function markLibCurrent() {
      return writeLibMarker(String(LIB_VERSION));
    }
    function buildLibraryUpgrade(saved) {
      var have = {}, i, k;
      for (i = 0; i < saved.length; i++) have[verseKey(saved[i])] = 1;
      var oldSet = {};
      for (i = 0; i < LEGACY_KEYS_211.length; i++) oldSet[LEGACY_KEYS_211[i]] = 1;
      var merged = saved.slice();
      for (i = 0; i < DEFAULTS.length; i++) {
        var d = DEFAULTS[i], dk = verseKey(d);
        if (oldSet[dk]) continue;   // 旧 211 条不参与追加：不补回用户曾主动删除的旧经文
        if (have[dk]) continue;     // 已有同 key（含自定义同文）不重复
        have[dk] = 1;
        merged.push(d);
      }
      return merged;
    }
    function validateLibrary(arr) {
      if (!Array.isArray(arr) || !arr.length) return false;
      var seen = {};
      for (var i = 0; i < arr.length; i++) {
        var v = arr[i];
        if (!v || typeof v.ref !== "string" || typeof v.text !== "string") return false;
        var k = verseKey(v);
        if (seen[k]) return false;
        seen[k] = 1;
      }
      return true;
    }
    // 构建 → 校验 → 持久化 → 成功后才写标记；任一步失败均不破坏原数据
    function upgradeLibraryNow(saved, userConfirmed) {
      var merged;
      try { merged = buildLibraryUpgrade(saved); } catch (e) { return saved; }
      if (merged.length < saved.length || !validateLibrary(merged)) return saved;
      if (merged.length === saved.length) {
        writeLibMarker(String(LIB_VERSION));
        return saved;
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(merged));
      } catch (e) {
        if (userConfirmed && typeof alert === "function") {
          alert("经文库保存失败：本地存储可能已满或不可用。你的原有经文未做任何改变，请清理空间后重试。");
        }
        return saved; // 不写标记，下次启动重试
      }
      writeLibMarker(String(LIB_VERSION)); // 保存成功后才写；若此处失败，下次启动按已含新增经文识别并补写
      return merged;
    }
    function loadLibrary() {
      var saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(KEY) || "null");
      } catch (e) {}
      if (!Array.isArray(saved) || !saved.length) { libWasFresh = true; return DEFAULTS.slice(); } // 新用户：直接 500 条
      if (libMarkerVersion(readLibMarker()) >= LIB_VERSION) return saved;
      var have = {}, i;
      for (i = 0; i < saved.length; i++) {
        try { have[verseKey(saved[i])] = 1; } catch (e) {}
      }
      var oldPresent = 0;
      for (i = 0; i < LEGACY_KEYS_211.length; i++) if (have[LEGACY_KEYS_211[i]]) oldPresent++;
      // 1) 原始 211 条未经修改（全部旧 key 都在）：自动追加 291 条新增经文
      if (oldPresent === LEGACY_KEYS_211.length) return upgradeLibraryNow(saved, false);
      // 2) 防御：已包含大量新增经文（如保存成功但标记写入失败）：补写标记，不重复追加
      var oldSet = {}, newPresent = 0;
      for (i = 0; i < LEGACY_KEYS_211.length; i++) oldSet[LEGACY_KEYS_211[i]] = 1;
      for (i = 0; i < DEFAULTS.length; i++) {
        var dk = verseKey(DEFAULTS[i]);
        if (!oldSet[dk] && have[dk]) newPresent++;
      }
      if (newPresent >= 100) { writeLibMarker(String(LIB_VERSION)); return saved; }
      // 3) 旧库有删改或完全自定义：不强制追加，首次渲染后提供可取消的一次性确认
      libPending = { saved: saved };
      return saved;
    }
    function maybePromptLibraryUpgrade() {
      if (!libPending) return;
      var saved = libPending.saved;
      libPending = null;
      var msg = "Bible Daily 新版本新增了 291 条经文。\n\n" +
        "确定：把新增经文合并到你的经文库（保留你现有的全部经文、自定义和删除记录）\n" +
        "取消：保留现有经文库不变（以后仍可在「经文库」中通过导入合并）";
      var ok = false;
      try { ok = window.confirm(msg); } catch (e) { ok = false; }
      if (ok) {
        var merged = upgradeLibraryNow(saved, true);
        if (merged !== saved) {
          verses = merged;
          activeTag = "";
          idx = dayIndex(); // 合并后回到「每日一经」定位
          if (typeof render === "function") render();
          if (typeof resetReadHistory === "function") resetReadHistory();
        }
      } else {
        writeLibMarker(String(LIB_VERSION) + ":declined");
      }
    }

    var verses = loadLibrary();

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

    // 旧版记录兜底：未保存 bible_verses_v4、但收藏/已掌握引用了 v1.3.0 默认库去重的两条旧经文时，
    // 仅将其补入内存经文库（不写 localStorage、不写迁移标记），保证收藏列表、统计与跳转可正常访问。
    function appendLegacyDupsForRecords() {
      if (!libWasFresh || typeof LEGACY_DUP_VERSES === "undefined") return;
      for (var i = 0; i < LEGACY_DUP_VERSES.length; i++) {
        var dv = LEGACY_DUP_VERSES[i], dk = verseKey(dv);
        if (favs.indexOf(dk) < 0 && mastered.indexOf(dk) < 0) continue;
        var exists = false;
        for (var j = 0; j < verses.length; j++) {
          if (verseKey(verses[j]) === dk) { exists = true; break; }
        }
        if (!exists) verses.push(dv);
      }
    }
    appendLegacyDupsForRecords();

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
