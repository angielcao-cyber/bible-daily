    var KEY = "bible_verses_v4";
    var BG_KEY = "bible_bg_v4";
    var BG_IDX_KEY = "bible_bg_idx_v4";
    var FAV_KEY = "bible_favs_v4";
    var MASTER_KEY = "bible_mastered_v4";

    // ===== v1.3.2 存储安全层（纯内存工具，不新增持久化键）=====
    var storageReadable = true;
    var storageWritable = true;
    var storageQuarantined = false; // 多键回滚失败后置位：暂停后续写入，保留安全阅读
    var storageNotices = {};        // 会话级一次性提示，避免重复弹窗
    var unsavedKeys = {};           // 记录未成功持久化的业务键
    var libState = "MISSING";       // MISSING | OK | EMPTY | CORRUPT | UNREADABLE
    var libIsTemporary = false;     // 临时默认经文，不得当作用户正式经文库写回

    function storageNoticeOnce(tag, msg) {
      if (storageNotices[tag]) return;
      storageNotices[tag] = true;
      try {
        var el = document.getElementById("storageNotice");
        if (!el) {
          el = document.createElement("div");
          el.id = "storageNotice";
          el.className = "bk-msg";
          el.style.cssText = "position:fixed;left:14px;right:14px;bottom:16px;z-index:9999;padding:10px 14px;border-radius:10px;background:rgba(60,44,32,.92);color:#fbf7f0;font-size:13px;line-height:1.5;box-shadow:0 6px 22px rgba(0,0,0,.22);text-align:center;";
          document.body.appendChild(el);
        }
        el.textContent = msg;
      } catch (e) {}
    }
    function safeGetRaw(key) {
      try {
        var raw = localStorage.getItem(key);
        return { ok: true, present: raw !== null, raw: raw === null ? "" : String(raw) };
      } catch (e) {
        storageReadable = false;
        return { ok: false, present: false, raw: "" };
      }
    }
    function safeSetRaw(key, str) {
      if (storageQuarantined) { storageWritable = false; return false; }
      try { localStorage.setItem(key, str); return true; }
      catch (e) { storageWritable = false; return false; }
    }
    function safeRemoveRaw(key) {
      if (storageQuarantined) { storageWritable = false; return false; }
      try { localStorage.removeItem(key); return true; }
      catch (e) { storageWritable = false; return false; }
    }
    function snapshotKeys(keys) {
      var snap = {};
      for (var i = 0; i < keys.length; i++) snap[keys[i]] = safeGetRaw(keys[i]);
      return snap;
    }
    function commitKey(key, value) {
      var ok = value === null ? safeRemoveRaw(key) : safeSetRaw(key, value);
      if (ok) delete unsavedKeys[key];
      else {
        unsavedKeys[key] = true;
        storageNoticeOnce("writeFail", "本地存储不可写入，本次更改未能保存到本机；原有数据未被覆盖。");
      }
      return ok;
    }
    // 多键确定性写入 + 失败按逆序尽力回滚并逐键读回核验（localStorage 无原生事务，不宣称绝对原子性）
    function commitKeys(changes, snap) {
      var keys = [], i;
      for (i = 0; i < changes.length; i++) keys.push(changes[i].key);
      var before = snap || snapshotKeys(keys);
      if (storageQuarantined) {
        return { ok: false, applied: [], failed: keys[0] || "", rolledBack: false,
                 quarantined: true, actual: before, rollbackFailed: [] };
      }
      var applied = [], failed = null;
      for (i = 0; i < changes.length; i++) {
        var ch = changes[i];
        var ok = ch.value === null ? safeRemoveRaw(ch.key) : safeSetRaw(ch.key, ch.value);
        if (ok) { applied.push(ch.key); delete unsavedKeys[ch.key]; }
        else { failed = ch.key; unsavedKeys[ch.key] = true; break; }
      }
      if (failed === null) {
        return { ok: true, applied: applied, failed: null, rolledBack: false,
                 quarantined: false, actual: snapshotKeys(keys) };
      }
      var rollbackFailed = [];
      for (i = applied.length - 1; i >= 0; i--) {
        var rk = applied[i], s = before[rk];
        var rok = (s && s.present) ? safeSetRaw(rk, s.raw) : safeRemoveRaw(rk);
        if (!rok) { rollbackFailed.push(rk); continue; }
        var now = safeGetRaw(rk);
        if (!now.ok || now.present !== !!s.present || (s.present && now.raw !== s.raw)) rollbackFailed.push(rk);
      }
      if (rollbackFailed.length) storageQuarantined = true;
      return { ok: false, applied: applied, failed: failed,
               rolledBack: rollbackFailed.length === 0,
               quarantined: rollbackFailed.length > 0,
               rollbackFailed: rollbackFailed, actual: snapshotKeys(keys) };
    }
    function safeParse(key, fallback, check) {
      var r = safeGetRaw(key);
      if (!r.ok) return { state: "UNREADABLE", value: fallback, raw: "" };
      if (!r.present) return { state: "MISSING", value: fallback, raw: "" };
      if (r.raw === "") return { state: "CORRUPT", value: fallback, raw: r.raw };
      var parsed;
      try { parsed = JSON.parse(r.raw); } catch (e) { return { state: "CORRUPT", value: fallback, raw: r.raw }; }
      if (check && !check(parsed)) return { state: "INVALID", value: fallback, raw: r.raw };
      return { state: "OK", value: parsed, raw: r.raw };
    }
    function safeIdx(raw, max, fallback) {
      var n = Number(raw);
      if (!isFinite(n) || n < 0 || n >= max) return fallback;
      return Math.floor(n);
    }
    // 临时默认经文（损坏/不可读）的写回保护：必须经用户独立确认，且写入成功后才解除临时状态
    function confirmTempLibraryWrite() {
      if (!libIsTemporary) return true;
      var ok = false;
      try {
        ok = window.confirm("当前经文库数据损坏或不可读取，页面仅临时加载默认经文供阅读，原有数据未被覆盖。\n" +
          "继续保存将用当前显示内容替换原有经文库且不可撤销。\n确定要保存当前内容作为新经文库吗？");
      } catch (e) {}
      if (!ok) storageNoticeOnce("tempWriteBlocked", "已取消保存：当前仅为临时默认经文，原有数据未被覆盖。");
      return ok;
    }
    function noteLibraryWriteResult(ok, serialized) {
      if (!ok || !libIsTemporary) return;
      var cur = safeGetRaw(KEY);
      if (cur.ok && cur.present && cur.raw === serialized) {
        libIsTemporary = false;
        libState = "OK";
      }
    }

    // ===== v1.3.0 经文库升级（211 → 500）=====
    // 标记键 bible_lib_v1 为独立迁移状态键，不改动六个业务存储键。
    // 值: "500" 已升级到 500 条版本；"500:declined" 用户选择保留现有经文库。
    // 未来扩充到 1000 条时，只需提升 LIB_VERSION 并换用上一版基线 keys，标记机制无需重做。
    var LIB_KEY = "bible_lib_v1";
    var LIB_VERSION = 500;
    var libPending = null; // 待用户确认的升级（旧库有删改或完全自定义时）
    var libWasFresh = false; // 本次启动没有任何已保存经文库（仅新用户 / 经文库键缺失）

    function readLibMarker() {
      var r = safeGetRaw(LIB_KEY);
      return r.ok ? (r.raw || "") : "";
    }
    function libMarkerVersion(m) {
      var n = parseInt(String(m || "").split(":")[0], 10);
      return isNaN(n) ? 0 : n;
    }
    function writeLibMarker(v) {
      var ok = safeSetRaw(LIB_KEY, v);
      if (ok) delete unsavedKeys[LIB_KEY];
      else unsavedKeys[LIB_KEY] = true;
      return ok;
    }
    // 任何新版本整库写入成功后调用，表示当前库已处于本版本状态
    function markLibCurrent() {
      var ok = writeLibMarker(String(LIB_VERSION));
      if (!ok) storageNoticeOnce("markerFail", "经文已保存，但版本标记未能写入，下次打开时会重试。");
      return ok;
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
    function validateLibraryItems(arr) {
      if (!Array.isArray(arr)) return false;
      for (var i = 0; i < arr.length; i++) {
        var v = arr[i];
        if (!v || typeof v !== "object" || typeof v.ref !== "string" || typeof v.text !== "string") return false;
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
      if (!safeSetRaw(KEY, JSON.stringify(merged))) {
        if (userConfirmed) storageNoticeOnce("upgradeFail", "经文库保存失败：本地存储可能已满或不可用。你的原有经文未做任何改变，请清理空间后重试。");
        return saved; // 不写标记，下次启动重试
      }
      writeLibMarker(String(LIB_VERSION)); // 保存成功后才写；若此处失败，下次启动按已含新增经文识别并补写
      return merged;
    }
    function loadLibrary() {
      var r = safeParse(KEY, null, validateLibraryItems);
      if (r.state === "UNREADABLE") {
        libState = "UNREADABLE";
        libIsTemporary = true;
        storageNoticeOnce("readFail", "本地存储不可读取，已临时加载默认经文供阅读；原有数据未被修改。");
        return DEFAULTS.slice();
      }
      if (r.state === "MISSING") {
        libState = "MISSING";
        libWasFresh = true;
        return DEFAULTS.slice(); // 新用户：直接 500 条
      }
      if (r.state === "CORRUPT" || r.state === "INVALID") {
        libState = "CORRUPT";
        libIsTemporary = true;
        storageNoticeOnce("libCorrupt", "经文库数据损坏，已临时加载默认经文供阅读；原有数据未被覆盖。");
        return DEFAULTS.slice(); // 临时阅读，不写回存储
      }
      var saved = r.value;
      if (!saved.length) { libState = "EMPTY"; return []; } // 合法空库：不自动恢复 500
      libState = "OK";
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
    var fxRead = safeGetRaw(FX_KEY);
    if (fxRead.ok && (fxRead.raw === "slide" || fxRead.raw === "flip")) fx = fxRead.raw;

    var bgIdxRead = safeGetRaw(BG_IDX_KEY);
    var bgIdx = safeIdx(bgIdxRead.raw, BGS.length, 0);
    var bgPreRead = safeGetRaw(BG_KEY);
    var customBg = bgPreRead.ok ? bgPreRead.raw : "";
    var hasBgPref = bgPreRead.present || bgIdxRead.present;
    if (!hasBgPref && PHOTO_BGS.length) customBg = PHOTO_BGS[0].data; // 默认「窗光」
    function isFlatShade(data) {
      for (var i = 0; i < PHOTO_BGS.length; i++) {
        if (PHOTO_BGS[i].data === data) return !!PHOTO_BGS[i].flatShade;
      }
      return false;
    }

    var favParse = safeParse(FAV_KEY, [], function (a) {
      return Array.isArray(a) && a.every(function (k) { return typeof k === "string"; });
    });
    var favs = favParse.state === "OK" ? favParse.value : [];
    if (favParse.state === "CORRUPT" || favParse.state === "INVALID") {
      storageNoticeOnce("recCorrupt", "收藏或已掌握记录格式异常，已暂按空列表加载；原有数据未被覆盖。");
    }

    var masterParse = safeParse(MASTER_KEY, [], function (a) {
      return Array.isArray(a) && a.every(function (k) { return typeof k === "string"; });
    });
    var mastered = masterParse.state === "OK" ? masterParse.value : [];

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
    function isFav(v) { return !!v && favs.indexOf(verseKey(v)) >= 0; }
    function isMastered(v) { return !!v && mastered.indexOf(verseKey(v)) >= 0; }
    function saveFavs() {
      return commitKey(FAV_KEY, JSON.stringify(favs));
    }
    function saveMastered() {
      return commitKey(MASTER_KEY, JSON.stringify(mastered));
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
      if (!list.length) return null;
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
