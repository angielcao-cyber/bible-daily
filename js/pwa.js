// 1B-1A 安卓使用入口优化：浏览器环境识别、引导提示展示、关闭状态管理
// 1B-1B 增加：standalone 运行状态检测（已从桌面图标独立启动时不再提示添加到桌面）
// 仅读取 UA 区分四类环境（微信 / iOS / 安卓 / 其他），不识别手机品牌，不假设各品牌浏览器能力相同
(function () {
  var HINT_KEY = "bible_ui_hint_v1";
  var DELAY_MS = 800;

  // 纯函数：根据 UA 判定环境（供测试直接调用）
  function detectEnv(ua, maxTouchPoints) {
    var u = typeof ua === "string" ? ua : "";
    var touch = Number(maxTouchPoints) || 0;
    if (/MicroMessenger/i.test(u)) return "wechat";
    if (/iPhone|iPad|iPod/i.test(u) || (/Macintosh/i.test(u) && touch > 1)) return "ios";
    if (/Android/i.test(u)) return "android";
    return "other";
  }

  // 读取关闭状态：任何异常都静默降级，返回空对象
  function readHintState() {
    try {
      var raw = localStorage.getItem(HINT_KEY);
      if (!raw) return {};
      var o = JSON.parse(raw);
      return (o && typeof o === "object") ? o : {};
    } catch (e) {
      return {};
    }
  }

  // 写入关闭状态：失败静默，不影响页面
  function saveHintState(state) {
    try {
      localStorage.setItem(HINT_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  // 对应环境是否已关闭过提示
  function isHintDismissed(env) {
    var st = readHintState();
    return !!st[env];
  }

  function currentEnv() {
    try {
      var ua = (navigator && navigator.userAgent) || "";
      var tp = (navigator && navigator.maxTouchPoints) || 0;
      return detectEnv(ua, tp);
    } catch (e) {
      return "other";
    }
  }

  // 1B-1B：是否已以独立窗口（standalone）方式运行
  // 桌面图标以独立窗口启动时为 true；普通浏览器标签页为 false。
  // 任何不支持或抛异常的情况一律降级为 false（按普通标签页处理），不阻断页面。
  function isStandalone() {
    try {
      if (navigator && navigator.standalone === true) return true;
      if (typeof window.matchMedia === "function") {
        var mq = window.matchMedia("(display-mode: standalone)");
        if (mq && mq.matches) return true;
        // 少数实现使用 minimal-ui / fullscreen 变体，同样视为独立窗口
        var mq2 = window.matchMedia("(display-mode: minimal-ui)");
        if (mq2 && mq2.matches) return true;
        var mq3 = window.matchMedia("(display-mode: fullscreen)");
        if (mq3 && mq3.matches) return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  // 任意弹窗已打开时不叠加提示；打开弹窗时自动收起提示
  function anyModalOpen() {
    try {
      var modals = document.querySelectorAll(".modal.open");
      return modals && modals.length > 0;
    } catch (e) {
      return false;
    }
  }

  function hideHint() {
    var el = document.getElementById("entryHint");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // 监听现有弹窗的 open 类变化（如收藏、统计、备份等），弹窗打开时收起提示
  function observeModals() {
    try {
      if (typeof MutationObserver === "undefined") return;
      var modals = document.querySelectorAll(".modal");
      if (!modals || !modals.length) return;
      var obs = new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var m = list[i].target;
          if (m && m.classList && m.classList.contains("open")) { hideHint(); break; }
        }
      });
      for (var i = 0; i < modals.length; i++) {
        obs.observe(modals[i], { attributes: true, attributeFilter: ["class"] });
      }
    } catch (e) {}
  }

  function showHint(env) {
    if (document.getElementById("entryHint")) return;
    if (anyModalOpen()) return;
    var text = env === "wechat"
      ? { title: "想用手机浏览器打开？", body: "点右上角 ··· → 在浏览器打开" }
      : { title: "添加到手机桌面", body: "点浏览器菜单 → 添加到桌面，下次打开更快捷" };

    var bar = document.createElement("div");
    bar.id = "entryHint";
    bar.className = "entry-hint";
    bar.setAttribute("role", "status");

    var txt = document.createElement("div");
    txt.className = "entry-hint-text";
    var t = document.createElement("div");
    t.className = "entry-hint-title";
    t.textContent = text.title;
    var b = document.createElement("div");
    b.className = "entry-hint-body";
    b.textContent = text.body;
    txt.appendChild(t);
    txt.appendChild(b);

    var close = document.createElement("button");
    close.type = "button";
    close.className = "entry-hint-close";
    close.setAttribute("aria-label", "关闭提示");
    close.textContent = "\u00D7";
    close.onclick = function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      var st = readHintState();
      st[env] = true;
      saveHintState(st);
      hideHint();
    };

    bar.appendChild(txt);
    bar.appendChild(close);
    document.body.appendChild(bar);
  }

  // 首屏 render 完成后约 800ms 展示（每个环境仅展示一次，已关闭则不再展示）
  // 1B-1B：已处于独立窗口运行时（从桌面图标启动）不再显示「添加到桌面」提示
  function scheduleEntryHint() {
    var env = currentEnv();
    if (env !== "wechat" && env !== "android") return;
    if (isStandalone()) return;
    if (isHintDismissed(env)) return;
    setTimeout(function () {
      try {
        if (isStandalone()) return;
        if (isHintDismissed(env)) return;
        showHint(env);
      } catch (e) {}
    }, DELAY_MS);
  }

  // 暴露供测试与调试使用
  window.BG_ENTRY_HINT = {
    detectEnv: detectEnv,
    currentEnv: currentEnv,
    isStandalone: isStandalone,
    readHintState: readHintState,
    isHintDismissed: isHintDismissed,
    scheduleEntryHint: scheduleEntryHint,
    showHint: showHint,
    hideHint: hideHint,
    HINT_KEY: HINT_KEY
  };

  try {
    observeModals();
    scheduleEntryHint();
  } catch (e) {}
})();
