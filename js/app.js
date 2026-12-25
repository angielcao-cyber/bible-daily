
    function detectChannel(host) {
      var h = (host !== undefined ? host : (location.hostname || "")).toLowerCase();
      if (h.indexOf("github.io") !== -1) return "GitHub Pages";
      if (h.indexOf("workbuddy.cc") !== -1 || h.indexOf("workbuddy") !== -1) return "WorkBuddy";
      if (!h || h === "localhost" || h === "127.0.0.1") return "本地预览";
      return h;
    }
    function renderVersion() {
      var n = document.getElementById("verNum");
      var c = document.getElementById("verChannel");
      if (n) n.textContent = VERSION;
      if (c) c.textContent = detectChannel();
    }

    render();
    renderVersion();
