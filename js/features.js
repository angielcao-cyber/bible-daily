    function toggleMastered() {
      var v = currentVerse();
      if (!v) return;
      var key = verseKey(v);
      var i = mastered.indexOf(key);
      var next = mastered.slice();
      if (i >= 0) next.splice(i, 1);
      else next.push(key);
      if (!commitKey(MASTER_KEY, JSON.stringify(next))) return;
      mastered = next;
      updateFavButton();
      if (document.getElementById("statModal").classList.contains("open")) renderStat();
    }

    function toggleFav() {
      var v = currentVerse();
      if (!v) return;
      var key = verseKey(v);
      var i = favs.indexOf(key);
      var next = favs.slice();
      if (i >= 0) next.splice(i, 1);
      else next.push(key);
      if (!commitKey(FAV_KEY, JSON.stringify(next))) return;
      favs = next;
      updateFavButton();
      if (document.getElementById("favModal").classList.contains("open")) renderFavList();
    }

    function openFavList() {
      renderFavList();
      document.getElementById("favModal").classList.add("open");
      document.body.style.overflow = "hidden";
    }

    function closeFavList(e) {
      if (e && e.target !== document.getElementById("favModal")) return;
      document.getElementById("favModal").classList.remove("open");
      document.body.style.overflow = "";
    }

    function jumpToFav(encodedKey) {
      var key = decodeURIComponent(encodedKey);
      activeTag = "";
      for (var i = 0; i < verses.length; i++) {
        if (verseKey(verses[i]) === key) { idx = i; break; }
      }
      closeFavList();
      render();
      flashCard("next");
      resetReadHistory();
    }

    function openStat() {
      renderStat();
      document.getElementById("statModal").classList.add("open");
      document.body.style.overflow = "hidden";
    }

    function closeStat(e) {
      if (e && e.target !== document.getElementById("statModal")) return;
      document.getElementById("statModal").classList.remove("open");
      document.body.style.overflow = "";
    }

    function setFx(name) {
      if (name !== "slide" && name !== "flip") return;
      if (!commitKey(FX_KEY, name)) return;
      fx = name;
      render();
    }

    function prevVerse() {
      var n = getVisible().length;
      if (!n) return;
      if (!historyKeys.length || histPos < 0) { resetReadHistory(); return; }
      if (histPos <= 0) return; // 已到历史起点：无动作，不随机、不改按钮样式
      histPos--;
      if (!syncIdxToKey(historyKeys[histPos])) { render(); return; }
      render();
      flashCard("prev");
    }
    function nextVerse() {
      var n = getVisible().length;
      if (!n) return;
      if (!historyKeys.length || histPos < 0) { resetReadHistory(); return; }
      if (histPos < historyKeys.length - 1) {
        histPos++;
        if (!syncIdxToKey(historyKeys[histPos])) { render(); return; }
        render();
        flashCard("next");
        return;
      }
      // 已到历史最新位置：保持原有随机抽取算法不变
      if (n > 1) {
        var cur = idx % n;
        var offset = 1 + Math.floor(Math.random() * (n - 1)); // 随机且避开当前这条
        idx = (cur + offset) % n;
      } else {
        idx = 0;
      }
      recordRead(verseKey(getVisible()[idx % n]));
      render();
      flashCard("next");
    }
    function setTag(i) {
      activeTag = i < 0 ? "" : (getTags()[i] || "");
      idx = dayIndex();
      render();
      resetReadHistory();
    }
    function setBg(i) {
      var nextIdx = ((i % BGS.length) + BGS.length) % BGS.length;
      var snap = snapshotKeys([BG_KEY, BG_IDX_KEY]);
      var changes = [];
      if (snap[BG_KEY].present) changes.push({ key: BG_KEY, value: null });
      changes.push({ key: BG_IDX_KEY, value: String(nextIdx) });
      var res = commitKeys(changes, snap);
      if (!res.ok) {
        if (!res.rolledBack) storageNoticeOnce("prefQuarantine", "背景更改未保存：本地存储状态异常，已暂停写入；其余数据未被修改。");
        return;
      }
      customBg = "";
      bgIdx = nextIdx;
      render();
    }

    function setPhotoBg(i) {
      var item = PHOTO_BGS[i];
      if (!item) return;
      if (!commitKey(BG_KEY, item.data)) return;
      customBg = item.data;
      render();
    }

    function uploadBg(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var data = String(r.result || "");
        if (!commitKey(BG_KEY, data)) return;
        customBg = data;
        render();
      };
      r.readAsDataURL(f);
    }

    function addVerse() {
      if (!confirmTempLibraryWrite()) return;
      var ref = document.getElementById("inRef").value.trim();
      var tag = document.getElementById("inTag").value.trim() || "默想";
      var text = document.getElementById("inText").value.trim();
      if (!text) return alert("请先填写经文内容");
      var next = [{ ref: ref, tag: tag, text: text }].concat(verses);
      var serialized;
      try { serialized = JSON.stringify(next); } catch (e) { return alert("经文保存失败，原有经文未做任何改变。"); }
      var saved = commitKey(KEY, serialized);
      noteLibraryWriteResult(saved, serialized);
      if (!saved) return;
      verses = next;
      markLibCurrent();
      document.getElementById("inRef").value = "";
      document.getElementById("inTag").value = "";
      document.getElementById("inText").value = "";
      activeTag = "";
      idx = 0;
      render();
      resetReadHistory();
      renderList();
      alert("已保存");
    }

    function delVerse(i) {
      if (!confirmTempLibraryWrite()) return;
      if (verses.length <= 1) return alert("至少保留一条经文");
      if (i < 0 || i >= verses.length) return;
      var next = verses.slice();
      next.splice(i, 1);
      var serialized = JSON.stringify(next);
      var saved = commitKey(KEY, serialized);
      noteLibraryWriteResult(saved, serialized);
      if (!saved) return;
      verses = next;
      markLibCurrent();
      if (activeTag && !getVisible().length) activeTag = "";
      idx = 0;
      renderList();
      render();
      resetReadHistory();
    }

    function resetDefaults() {
      if (!confirmTempLibraryWrite()) return;
      if (!confirm("恢复为内置的 500 条经文？当前自定义修改会被覆盖。")) return;
      var serialized = JSON.stringify(DEFAULTS);
      var saved = commitKey(KEY, serialized);
      noteLibraryWriteResult(saved, serialized);
      if (!saved) return;
      verses = DEFAULTS.slice();
      markLibCurrent();
      activeTag = "";
      idx = 0;
      render();
      resetReadHistory();
      renderList();
    }

    function exportJson() {
      if (storageQuarantined || libIsTemporary) {
        storageNoticeOnce("exportBlocked", storageQuarantined
          ? "存储状态不确定，已暂停导出，避免将不完整数据保存为备份。"
          : "当前仅为临时默认经文，原有数据未被覆盖；已阻止导出，避免误存为完整备份。");
        return;
      }
      var blob = new Blob([JSON.stringify(verses, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "verses.json";
      a.click();
    }

    var pendingImport = null; // 暂存校验通过的导入数据，等用户选择合并/覆盖

    function validateVerseItem(o) {
      if (!o || typeof o !== "object" || Array.isArray(o)) return null;
      if (typeof o.ref !== "string" || typeof o.text !== "string") return null;
      if (o.tag !== undefined && typeof o.tag !== "string") return null;
      var ref = o.ref.trim(), text = o.text.trim();
      var tag = (o.tag || "").trim() || "默想";
      if (!ref || !text) return null;
      return { ref: ref, tag: tag, text: text };
    }

    function importMsg(text, cls) {
      var el = document.getElementById("importMsg");
      el.textContent = text;
      el.className = "bk-msg" + (cls ? " " + cls : "");
    }

    function importJson(e) {
      var input = e.target;
      var f = input.files && input.files[0];
      if (!f) return;
      var panel = document.getElementById("importPanel");
      var info = document.getElementById("importInfo");
      pendingImport = null;
      panel.style.display = "block";
      info.textContent = "";
      importMsg("正在校验文件…");
      var r = new FileReader();
      r.onload = function () {
        var arr, parsed;
        try {
          parsed = JSON.parse(String(r.result || ""));
        } catch (err) {
          importMsg("导入失败：JSON 格式无法解析，请检查文件内容。现有经文未做任何改变。", "err");
          return;
        }
        if (!Array.isArray(parsed)) {
          importMsg("导入失败：根节点必须是数组（形如 [{ref, tag, text}, ...]）。现有经文未做任何改变。", "err");
          return;
        }
        if (!parsed.length) {
          importMsg("导入失败：文件是空数组，没有可导入的经文。现有经文未做任何改变。", "err");
          return;
        }
        var valid = [], invalid = 0, fileDup = 0;
        var seen = {};
        for (var i = 0; i < parsed.length; i++) {
          var item = validateVerseItem(parsed[i]);
          if (!item) { invalid++; continue; }
          var k = verseKey(item);
          if (seen[k]) { fileDup++; continue; }
          seen[k] = 1;
          valid.push(item);
        }
        if (!valid.length) {
          importMsg("导入失败：没有合法的经文（每条需含非空的 ref 和 text，tag 可选）。共 " + invalid + " 条无效。现有经文未做任何改变。", "err");
          return;
        }
        var existKeys = {};
        for (var j = 0; j < verses.length; j++) existKeys[verseKey(verses[j])] = 1;
        var dupWithCurrent = 0;
        for (var m = 0; m < valid.length; m++) if (existKeys[verseKey(valid[m])]) dupWithCurrent++;
        var willAdd = valid.length - dupWithCurrent;
        pendingImport = { valid: valid, invalid: invalid, fileDup: fileDup, total: parsed.length };
        info.textContent = "校验通过：原有 " + verses.length + " 条 · 文件 " + parsed.length +
          " 条 · 有效 " + valid.length + " 条 · 无效 " + invalid + " 条 · 文件内重复 " + fileDup +
          " 条 · 与现有重复 " + dupWithCurrent + " 条 · 预计新增 " + willAdd + " 条。" +
          "\n请选择「合并导入」（保留现有，跳过重复）或「覆盖导入」（替换全部，需二次确认）。";
        importMsg("");
      };
      r.onerror = function () {
        importMsg("导入失败：文件读取出错。现有经文未做任何改变。", "err");
      };
      r.readAsText(f);
      input.value = ""; // 允许重复选择同一文件
    }

    function applyImport(mode) {
      if (!pendingImport) { importMsg("请先选择并校验一个 JSON 文件。", "err"); return; }
      if (!confirmTempLibraryWrite()) { importMsg("已取消导入：当前仅为临时默认经文，原有数据未被覆盖。", "err"); return; }
      var data = pendingImport;
      var before = verses.length;
      var added = 0, dup = data.fileDup + 0;
      var nextVerses;
      if (mode === "overwrite") {
        var ok = confirm("警告：覆盖导入将删除当前全部 " + before + " 条经文，并用文件中的 " +
          data.valid.length + " 条有效经文替换，此操作不可撤销。\n确定要覆盖吗？");
        if (!ok) { importMsg("已取消覆盖导入，现有经文未做任何改变。"); return; }
        nextVerses = data.valid.slice();
        added = nextVerses.length;
      } else {
        nextVerses = verses.slice();
        var existKeys = {};
        for (var i = 0; i < nextVerses.length; i++) existKeys[verseKey(nextVerses[i])] = 1;
        for (var j = 0; j < data.valid.length; j++) {
          var v = data.valid[j];
          var k = verseKey(v);
          if (existKeys[k]) { dup++; continue; }
          existKeys[k] = 1;
          nextVerses.push(v);
          added++;
        }
      }
      var serialized;
      try { serialized = JSON.stringify(nextVerses); }
      catch (err) {
        importMsg("保存失败：经文数据无法序列化，导入未生效。原有经文和本地数据均未改变。", "err");
        return;
      }
      if (!commitKey(KEY, serialized)) {
        importMsg("保存失败：本地存储可能已满或不可用，导入未生效。原有经文和本地数据均未改变，请清理空间后重试。", "err");
        return;
      }
      noteLibraryWriteResult(true, serialized);
      var markerOk = markLibCurrent();
      verses = nextVerses;
      activeTag = "";
      idx = 0;
      render();
      resetReadHistory();
      renderList();
      pendingImport = null;
      document.getElementById("importPanel").style.display = "none";
      importMsg("导入完成（" + (mode === "overwrite" ? "覆盖" : "合并") + "）：原有 " + before +
        " 条 · 文件 " + data.total + " 条 · 新增 " + added + " 条 · 重复 " + dup +
        " 条 · 无效 " + data.invalid + " 条 · 现有总计 " + verses.length + " 条。" +
        (markerOk ? "" : "（版本标记未写入，下次打开时会重试）"), "ok");
    }

    function cancelImport() {
      pendingImport = null;
      document.getElementById("importPanel").style.display = "none";
      importMsg("已取消导入，现有经文未做任何改变。");
    }

    function openPreview(dataUrl) {
      document.getElementById("previewImg").src = dataUrl;
      document.getElementById("downloadLink").href = dataUrl;
      document.getElementById("previewModal").classList.add("open");
      document.body.style.overflow = "hidden";
    }

    function closePreview() {
      document.getElementById("previewModal").classList.remove("open");
      document.body.style.overflow = "";
    }

    function saveImage() {
      // 等内嵌字体就绪后再绘制，避免手机首次生成分享图回退到系统字体
      if (document.fonts && document.fonts.load) {
        var done = function () { drawShareImage(); };
        document.fonts.load('58px "VerseSerif"').then(done, done);
      } else {
        drawShareImage();
      }
    }

    function drawShareImage() {
      var v = currentVerse();
      if (!v) { storageNoticeOnce("emptyShare", "经文库为空，暂不能生成分享图。"); return; }
      var b = BGS[bgIdx % BGS.length] || BGS[0];
      var c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1440;
      var ctx = c.getContext("2d");

      function drawGradientBg() {
        var g = ctx.createLinearGradient(0, 0, 1080, 1440);
        g.addColorStop(0, b.c1);
        g.addColorStop(1, b.c2);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1080, 1440);
      }

      function drawTextAndShow() {
        if (customBg && !isFlatShade(customBg)) {
          var shade = ctx.createLinearGradient(0, 0, 0, 1440);
          shade.addColorStop(0, "rgba(28,22,16,0.14)");
          shade.addColorStop(0.26, "rgba(28,22,16,0.28)");
          shade.addColorStop(0.50, "rgba(28,22,16,0.46)");
          shade.addColorStop(0.74, "rgba(28,22,16,0.28)");
          shade.addColorStop(1, "rgba(28,22,16,0.16)");
          ctx.fillStyle = shade;
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
        }
        ctx.fillRect(0, 0, 1080, 1440);

        // 与卡片一致：内嵌思源宋体，手机/电脑/分享图统一
        var verseFont = '58px "VerseSerif", "Songti SC", "Noto Serif SC", Georgia, serif';
        ctx.fillStyle = "#fbf7f0";
        ctx.font = verseFont;
        ctx.textAlign = "center";
        var chars = (v.text || "").split("");
        var line = "";
        var lines = [];
        var noStart = "。，、；：！？）】》」』”’…·"; // 避头标点：不单独出现在行首
        for (var i = 0; i < chars.length; i++) {
          var test = line + chars[i];
          if (ctx.measureText(test).width > 860 && line) {
            if (noStart.indexOf(chars[i]) >= 0) {
              line = test; // 标点挤在本行末尾，避免第二行只孤零零一个句号
            } else {
              lines.push(line);
              line = chars[i];
            }
          } else {
            line = test;
          }
        }
        if (line) lines.push(line);

        var lineHeight = 96;
        var totalHeight = lines.length * lineHeight;
        var y = (1440 - totalHeight) / 2 + 24;

        ctx.fillStyle = "rgba(251,247,240,0.26)";
        ctx.font = '150px Georgia, serif';
        ctx.textAlign = "left";
        ctx.fillText("\u201C", 96, y - 110);
        ctx.textAlign = "right";
        ctx.fillText("\u201D", 984, y + totalHeight + 75);

        ctx.fillStyle = "#fbf7f0";
        ctx.font = verseFont;
        ctx.textAlign = "center";
        for (var j = 0; j < lines.length; j++) {
          ctx.fillText(lines[j], 540, y + j * lineHeight);
        }

        ctx.font = '40px "PingFang SC", "Microsoft YaHei", sans-serif';
        var refW = ctx.measureText(v.ref || "").width;
        ctx.fillStyle = "rgba(251,247,240,0.4)";
        ctx.fillRect(540 - refW / 2 - 27 - 50, 1306, 50, 1);
        ctx.fillRect(540 + refW / 2 + 27, 1306, 50, 1);

        ctx.fillStyle = "#fbf7f0";
        ctx.fillText(v.ref || "", 540, 1320);

        try {
          openPreview(c.toDataURL("image/png"));
        } catch (err) {
          drawGradientBg();
          drawTextAndShow();
        }
      }

      if (customBg) {
        var img = new Image();
        img.onload = function () {
          var scale = Math.max(1080 / img.width, 1440 / img.height);
          var dw = img.width * scale;
          var dh = img.height * scale;
          ctx.drawImage(img, (1080 - dw) / 2, (1440 - dh) / 2, dw, dh);
          drawTextAndShow();
        };
        img.onerror = function () {
          drawGradientBg();
          drawTextAndShow();
        };
        img.src = customBg;
      } else {
        drawGradientBg();
        drawTextAndShow();
      }
    }

    // ===== 备份码：压缩 + Base64URL，手机端复制粘贴即可迁移 =====
    function bkToB64url(bytes) {
      var s = "";
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    function bkFromB64url(str) {
      var s = str.replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      var bin = atob(s), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    async function bkDeflate(bytes) {
      if (typeof CompressionStream === "undefined") return null;
      try {
        var cs = new CompressionStream("deflate-raw");
        var w = cs.writable.getWriter();
        w.write(bytes); w.close();
        return new Uint8Array(await new Response(cs.readable).arrayBuffer());
      } catch (e) { return null; }
    }
    async function bkInflate(bytes) {
      try {
        var ds = new DecompressionStream("deflate-raw");
        var w = ds.writable.getWriter();
        w.write(bytes); w.close();
        return new Uint8Array(await new Response(ds.readable).arrayBuffer());
      } catch (e) {
        throw new Error("备份码不完整或已损坏");
      }
    }
    function bkMakePayload() {
      var defKeys = {};
      for (var i = 0; i < DEFAULTS.length; i++) defKeys[verseKey(DEFAULTS[i])] = 1;
      var curKeys = {};
      for (var j = 0; j < verses.length; j++) curKeys[verseKey(verses[j])] = 1;
      var added = verses.filter(function (v) { return !defKeys[verseKey(v)]; });
      var removed = DEFAULTS.filter(function (v) { return !curKeys[verseKey(v)]; })
                            .map(function (v) { return verseKey(v); });
      var p = -1;
      for (var k = 0; k < PHOTO_BGS.length; k++) if (customBg === PHOTO_BGS[k].data) { p = k; break; }
      if (p < 0 && !customBg) p = -2;
      return { v: 1, f: favs, m: mastered, x: fx, b: bgIdx, p: p, a: added, r: removed };
    }
    function bkMsg(text, cls) {
      var el = document.getElementById("backupMsg");
      el.textContent = text;
      el.className = "bk-msg" + (cls ? " " + cls : "");
    }
    function openBackup() {
      document.getElementById("backupModal").classList.add("open");
      document.body.style.overflow = "hidden";
    }
    function closeBackup(e) {
      if (e && e.target !== document.getElementById("backupModal")) return;
      document.getElementById("backupModal").classList.remove("open");
      document.body.style.overflow = "";
    }
    async function genBackup() {
      if (storageQuarantined) {
        document.getElementById("backupOut").value = "";
        bkMsg("已暂停生成备份码：本地存储状态不确定，当前内容可能不是完整有效的用户数据；请先清理空间或稍后重试。", "err");
        return;
      }
      if (libIsTemporary) {
        document.getElementById("backupOut").value = "";
        bkMsg("已阻止生成备份码：当前仅临时显示默认经文，原始经文库数据损坏或不可读取且未被覆盖；此状态不能作为完整用户数据备份。", "err");
        return;
      }
      try {
        var raw = new TextEncoder().encode(JSON.stringify(bkMakePayload()));
        var comp = await bkDeflate(raw);
        var code;
        if (comp && comp.length < raw.length) code = "DB1." + bkToB64url(comp);
        else code = "DB0." + bkToB64url(raw);
        document.getElementById("backupOut").value = code;
        bkMsg("已生成，共 " + code.length + " 个字符。点「一键复制」发给自己存好。", "ok");
      } catch (e) {
        bkMsg("生成失败：" + e.message, "err");
      }
    }
    function copyBackup() {
      var box = document.getElementById("backupOut");
      var text = box.value;
      if (!text) { bkMsg("请先点「生成备份码」", "err"); return; }
      function ok() { bkMsg("已复制，发到微信或备忘录存好即可。", "ok"); }
      function fallback() {
        box.focus(); box.select();
        try { box.setSelectionRange(0, text.length); } catch (e) {}
        var done = false;
        try { done = document.execCommand("copy"); } catch (e) {}
        if (done) ok();
        else bkMsg("自动复制受限，请长按文本框全选后复制。");
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(ok, fallback);
      } else fallback();
    }
    function bkInvalid(msg) {
      var e = new Error(msg);
      e.validationError = true;
      return e;
    }
    function bkIsInt(n, min, max) {
      return typeof n === "number" && isFinite(n) && Math.floor(n) === n && n >= min && n <= max;
    }
    function bkStrArray(v) {
      return Array.isArray(v) && v.every(function (x) { return typeof x === "string"; });
    }
    async function restoreBackup() {
      var code = (document.getElementById("backupIn").value || "").trim().replace(/\s+/g, "");
      if (!code) { bkMsg("请先粘贴备份码", "err"); return; }
      try {
        var m = /^(DB[01])\.(.+)$/.exec(code);
        if (!m) throw new Error("格式不对，应以 DB1. 或 DB0. 开头");
        var bytes = bkFromB64url(m[2]);
        if (m[1] === "DB1") bytes = await bkInflate(bytes);
        var obj = JSON.parse(new TextDecoder().decode(bytes));
        if (!obj || obj.v !== 1) throw bkInvalid("备份码内容无法识别");

        // 1) 完整结构校验（允许旧版合法可选字段缺省，但出现的字段必须类型与范围合法）
        if (obj.f !== undefined && !bkStrArray(obj.f)) throw bkInvalid("收藏字段格式不合法");
        if (obj.m !== undefined && !bkStrArray(obj.m)) throw bkInvalid("已掌握字段格式不合法");
        if (obj.r !== undefined && !bkStrArray(obj.r)) throw bkInvalid("删除经文字段格式不合法");
        if (obj.a !== undefined && !Array.isArray(obj.a)) throw bkInvalid("自定义经文字段格式不合法");
        var addList = [];
        for (var ai = 0; ai < (obj.a || []).length; ai++) {
          var norm = validateVerseItem(obj.a[ai]);
          if (!norm) throw bkInvalid("自定义经文字段包含无效经文");
          addList.push(norm);
        }
        if (obj.x !== undefined && obj.x !== "slide" && obj.x !== "flip") throw bkInvalid("动效字段格式不合法");
        if (obj.b !== undefined && !bkIsInt(obj.b, 0, BGS.length - 1)) throw bkInvalid("背景索引字段格式不合法");
        if (obj.p !== undefined && !(obj.p === -2 || bkIsInt(obj.p, 0, PHOTO_BGS.length - 1))) {
          throw bkInvalid("背景偏好字段格式不合法");
        }

        // 2) 仅在内存中构建完整候选恢复状态（此步之前不触碰任何持久化键）
        var backupFavs = obj.f || [], backupMastered = obj.m || [], removedKeys = obj.r || [];
        var nextVerses = verses.slice(), nextKeys = {};
        for (var i = 0; i < nextVerses.length; i++) nextKeys[verseKey(nextVerses[i])] = 1;
        var na = 0, nr = 0;
        for (i = 0; i < addList.length; i++) {
          var ak = verseKey(addList[i]);
          if (!nextKeys[ak]) { nextVerses.push(addList[i]); nextKeys[ak] = 1; na++; }
        }
        if (removedKeys.length) {
          var rmSet = {};
          for (i = 0; i < removedKeys.length; i++) rmSet[removedKeys[i]] = 1;
          var beforeLen = nextVerses.length;
          nextVerses = nextVerses.filter(function (v) { return !rmSet[verseKey(v)]; });
          nextKeys = {};
          for (i = 0; i < nextVerses.length; i++) nextKeys[verseKey(nextVerses[i])] = 1;
          nr = beforeLen - nextVerses.length;
        }
        // 旧备份兼容兜底：旧版默认库包含腓立比书 4:6 / 诗篇 107:1，新版默认库已移除。
        // 仅当备份的收藏/已掌握引用了该条、且用户未主动删除（不在 r 列表）时补入，保证记录可访问。
        var nd = 0;
        if (typeof LEGACY_DUP_VERSES !== "undefined") {
          for (var di = 0; di < LEGACY_DUP_VERSES.length; di++) {
            var dv = LEGACY_DUP_VERSES[di], dk = verseKey(dv);
            if (removedKeys.indexOf(dk) >= 0) continue;
            if (backupFavs.indexOf(dk) < 0 && backupMastered.indexOf(dk) < 0) continue;
            if (!nextKeys[dk]) { nextVerses.push(dv); nextKeys[dk] = 1; nd++; }
          }
        }
        if (!nextVerses.length) throw bkInvalid("恢复后经文库将为空，已取消恢复；当前数据未做任何改变");
        if (!validateLibraryItems(nextVerses)) throw bkInvalid("恢复后的经文库结构不合法");

        var nextFavs = favs.slice(), nf = 0;
        for (i = 0; i < backupFavs.length; i++) {
          if (nextFavs.indexOf(backupFavs[i]) < 0) { nextFavs.push(backupFavs[i]); nf++; }
        }
        var nextMastered = mastered.slice(), nm = 0;
        for (i = 0; i < backupMastered.length; i++) {
          if (nextMastered.indexOf(backupMastered[i]) < 0) { nextMastered.push(backupMastered[i]); nm++; }
        }
        var orphanCount = 0, seenRec = {};
        function countOrphans(arr) {
          for (var j = 0; j < arr.length; j++) {
            if (seenRec[arr[j]]) continue;
            seenRec[arr[j]] = 1;
            if (!nextKeys[arr[j]]) orphanCount++;
          }
        }
        countOrphans(nextFavs); countOrphans(nextMastered);

        var nextFx = obj.x || fx;
        var nextCustomBg = customBg, nextBgIdx = bgIdx;
        if (obj.p === -2) {
          nextCustomBg = "";
          nextBgIdx = obj.b !== undefined ? obj.b : bgIdx;
        } else if (bkIsInt(obj.p, 0, PHOTO_BGS.length - 1)) {
          nextCustomBg = PHOTO_BGS[obj.p].data;
        }

        // 3) 保存恢复前快照（严格区分键不存在、空字符串与实际值），按确定性顺序持久化
        var keys = [KEY, FAV_KEY, MASTER_KEY, FX_KEY, BG_IDX_KEY, BG_KEY];
        var snap = snapshotKeys(keys);
        var changes = [];
        var nextLibRaw = JSON.stringify(nextVerses);
        if (!snap[KEY].present || snap[KEY].raw !== nextLibRaw) changes.push({ key: KEY, value: nextLibRaw });
        var nextFavRaw = JSON.stringify(nextFavs);
        if (!snap[FAV_KEY].present || snap[FAV_KEY].raw !== nextFavRaw) changes.push({ key: FAV_KEY, value: nextFavRaw });
        var nextMasterRaw = JSON.stringify(nextMastered);
        if (!snap[MASTER_KEY].present || snap[MASTER_KEY].raw !== nextMasterRaw) changes.push({ key: MASTER_KEY, value: nextMasterRaw });
        if (obj.x && (!snap[FX_KEY].present || snap[FX_KEY].raw !== nextFx)) changes.push({ key: FX_KEY, value: nextFx });
        if (obj.p === -2) {
          // 先写新索引、后移除旧背景键，避免删旧键后写入失败导致偏好丢失；失败由 commitKeys 逆序回滚并读回核验
          if (!snap[BG_IDX_KEY].present || snap[BG_IDX_KEY].raw !== String(nextBgIdx)) {
            changes.push({ key: BG_IDX_KEY, value: String(nextBgIdx) });
          }
          if (snap[BG_KEY].present) changes.push({ key: BG_KEY, value: null });
        } else if (bkIsInt(obj.p, 0, PHOTO_BGS.length - 1)) {
          if (!snap[BG_KEY].present || snap[BG_KEY].raw !== nextCustomBg) changes.push({ key: BG_KEY, value: nextCustomBg });
        }
        var res = commitKeys(changes, snap);
        if (!res.ok) {
          if (res.rolledBack) {
            bkMsg("恢复失败：本地存储写入未完成，已还原到恢复前状态（已逐键核验）。", "err");
          } else {
            var affected = res.applied.concat(res.failed ? [res.failed] : []).join("、");
            bkMsg("恢复失败且回滚未完成：存储状态不确定，可能受影响的键为 " + affected +
              "；已暂停进一步写入以保护剩余数据。请先导出当前可用经文或稍后重试。", "err");
          }
          return;
        }

        // 4) 全部持久化成功后才提交内存与界面
        verses = nextVerses;
        favs = nextFavs;
        mastered = nextMastered;
        fx = nextFx;
        customBg = nextCustomBg;
        bgIdx = nextBgIdx;
        libIsTemporary = false;
        libState = "OK";
        markLibCurrent();
        render();
        resetReadHistory();
        bkMsg("恢复成功：新增收藏 " + nf + " 条、已掌握 " + nm + " 条" +
          (na ? "、自定义经文 " + na + " 条" : "") + (nd ? "、旧版经文 " + nd + " 条" : "") +
          (nr ? "、移除经文 " + nr + " 条" : "") +
          (orphanCount ? "（其中 " + orphanCount + " 条记录暂无对应经文，已保留）" : "") + "。", "ok");
      } catch (e) {
        if (e && e.validationError) bkMsg("恢复失败：" + e.message + "。", "err");
        else bkMsg("恢复失败：" + e.message + "（请确认备份码完整、无遗漏字符）", "err");
      }
    }
