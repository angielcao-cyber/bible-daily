    function showTab(name) {
      document.getElementById("panelCard").classList.toggle("active", name === "card");
      document.getElementById("panelMgr").classList.toggle("active", name === "mgr");
      document.getElementById("tabCard").classList.toggle("active", name === "card");
      document.getElementById("tabMgr").classList.toggle("active", name === "mgr");
      if (name === "mgr") renderList();
    }

    function renderBgButtons() {
      var grid = document.getElementById("bgGrid");
      grid.innerHTML = BGS.map(function (b, i) {
        var active = !customBg && i === bgIdx ? " active" : "";
        return '<button class="bg-btn' + active + '" style="background:linear-gradient(155deg,' + esc(b.c1) + ',' + esc(b.c2) + ');" onclick="setBg(' + i + ')">' + esc(b.name) + '</button>';
      }).join("");
      var pgrid = document.getElementById("photoGrid");
      pgrid.innerHTML = PHOTO_BGS.map(function (p, i) {
        var active = customBg === p.data ? " active" : "";
        return '<button class="photo-btn' + active + '" style="background-image:url(\'' + esc(p.data) + '\');" onclick="setPhotoBg(' + i + ')" title="' + esc(p.name) + '"></button>';
      }).join("");
    }

    function renderTagFilter() {
      var tags = getTags();
      if (activeTag && tags.indexOf(activeTag) < 0) activeTag = "";
      var items = ["全部"].concat(tags);
      document.getElementById("tagFilter").innerHTML = items.map(function (t, i) {
        var active = (i === 0 ? "" : t) === activeTag ? " active" : "";
        return '<button class="tag-chip' + active + '" onclick="setTag(' + (i - 1) + ')">' + esc(t) + '</button>';
      }).join("");
    }

    function renderModeButtons() {
      var fxIds = { slide: "fxSlide", flip: "fxFlip" };
      for (var f in fxIds) {
        document.getElementById(fxIds[f]).classList.toggle("active", fx === f);
      }
    }

    function render() {
      var d = new Date();
      document.getElementById("dateText").textContent = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
      var list = getVisible();
      if (!list.length) { activeTag = ""; list = verses; }
      var v = list.length ? list[idx % list.length] : null;
      document.getElementById("refText").textContent = v ? (v.ref || "") : "经文库为空";
      document.getElementById("verseText").textContent = v ? (v.text || "") :
        "当前没有可显示的经文。可在「管理」页添加经文，或点击「恢复内置500条」（需确认）恢复默认经文库。";

      var card = document.getElementById("card");
      if (customBg) {
        card.style.backgroundImage = 'url("' + customBg + '")';
        if (isFlatShade(customBg)) card.classList.remove("has-photo");
        else card.classList.add("has-photo");
      } else {
        var b = BGS[bgIdx % BGS.length] || BGS[0];
        card.style.backgroundImage = "linear-gradient(155deg, " + b.c1 + ", " + b.c2 + ")";
        card.classList.remove("has-photo");
      }
      renderBgButtons();
      renderTagFilter();
      renderModeButtons();
      updateFavButton();
    }

    function updateFavButton() {
      var v = currentVerse();
      var on = isFav(v);
      var btn = document.getElementById("favBtn");
      btn.disabled = !v;
      btn.style.opacity = v ? "" : "0.45";
      btn.textContent = on ? "★" : "☆";
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      document.getElementById("favListBtn").textContent = "收藏 (" + verses.filter(isFav).length + ")";

      var m = isMastered(v);
      var mBtn = document.getElementById("markBtn");
      mBtn.disabled = !v;
      mBtn.style.opacity = v ? "" : "0.45";
      mBtn.textContent = "✓";
      mBtn.classList.toggle("on", m);
      mBtn.setAttribute("aria-pressed", m ? "true" : "false");
    }

    function renderFavList() {
      var box = document.getElementById("favList");
      var items = verses.filter(isFav);
      if (!items.length) {
        box.innerHTML = '<div class="fav-empty">还没有收藏的经文，点卡片右上角的 ☆ 即可收藏。</div>';
        return;
      }
      box.innerHTML = items.map(function (v) {
        var k = encodeURIComponent(verseKey(v)).replace(/'/g, "%27");
        return '<div class="item" onclick="jumpToFav(\'' + k + '\')">' +
          '<div class="fav-item-ref"><strong>' + esc(v.ref || "无出处") + '</strong> · ' + esc(v.tag || "默想") + '</div>' +
          '<div class="fav-item-text">' + esc(v.text) + '</div>' +
          '</div>';
      }).join("");
    }

    function renderStat() {
      var total = verses.length;
      var done = verses.filter(isMastered).length;
      var pct = total ? Math.round(done / total * 100) : 0;
      var html = '<div class="stat-summary">已掌握 <strong>' + done + '</strong> / ' + total +
        ' 条（' + pct + '%）</div>' +
        '<div class="stat-bar"><i style="width:' + pct + '%"></i></div>';

      var tags = getTags();
      var rows = tags.map(function (t) {
        var group = verses.filter(function (v) { return (v.tag || "默想") === t; });
        var gDone = group.filter(isMastered).length;
        var gPct = group.length ? Math.round(gDone / group.length * 100) : 0;
        return '<div class="stat-tag-row"><span>' + esc(t) + '</span>' +
          '<div class="stat-bar"><i style="width:' + gPct + '%"></i></div>' +
          '<span>' + gDone + '/' + group.length + '</span></div>';
      }).join("");
      html += '<div class="stat-tags">' + rows + '</div>';
      document.getElementById("statBody").innerHTML = html;
    }

    var FX_CLASSES = ["fx-slide-next", "fx-slide-prev", "fx-flip-next", "fx-flip-prev"];
    function flashCard(dir) {
      var card = document.getElementById("card");
      card.classList.remove.apply(card.classList, FX_CLASSES);
      void card.offsetWidth;
      var cls = "fx-" + fx + "-" + (dir === "prev" ? "prev" : "next");
      card.classList.add(cls);
    }

    var touchX = 0, touchY = 0, swiped = false;
    (function () {
      var card = document.getElementById("card");
      card.addEventListener("touchstart", function (e) {
        if (e.touches.length !== 1) return;
        touchX = e.touches[0].clientX;
        touchY = e.touches[0].clientY;
      }, { passive: true });
      card.addEventListener("touchend", function (e) {
        if (!e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - touchX;
        var dy = e.changedTouches[0].clientY - touchY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          swiped = true;
          setTimeout(function () { swiped = false; }, 400);
          if (dx < 0) nextVerse(); else prevVerse();
        }
      }, { passive: true });
      // 点卡片左半边 → 上一条，右半边 → 下一条
      card.addEventListener("click", function (e) {
        if (swiped) return;
        if (e.target.closest("button")) return;
        var rect = card.getBoundingClientRect();
        if (e.clientX - rect.left < rect.width / 2) prevVerse(); else nextVerse();
      });
    })();

    function renderList() {
      var box = document.getElementById("listBox");
      box.innerHTML = verses.map(function (v, i) {
        return '<div class="item"><strong>' + esc(v.ref || "无出处") + '</strong> · ' + esc(v.tag || "") +
          '<div style="margin:6px 0;">' + esc(v.text) + '</div>' +
          '<button onclick="delVerse(' + i + ')">删除</button></div>';
      }).join("");
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closePreview(); closeFavList(); closeStat(); closeBackup(); }
    });
