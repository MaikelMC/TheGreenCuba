
(function () {
  "use strict";

  /* ---------- Tema claro / oscuro ---------- */
  var root = document.documentElement;
  var themeBtn = document.getElementById("theme-toggle");
  var themeIcon = document.getElementById("theme-icon");

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (themeIcon) {
      var use = themeIcon.querySelector("use");
      if (use) use.setAttribute("href", theme === "dark" ? "#i-sun" : "#i-moon");
    }
    try { localStorage.setItem("lv-landing-theme", theme); } catch (e) {}
  }

  var saved = null;
  try { saved = localStorage.getItem("lv-landing-theme"); } catch (e) {}
  applyTheme(saved === "dark" ? "dark" : "light");

  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      applyTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });
  }

  /* ---------- Cabecera que se esconde al bajar ---------- */
  var header = document.getElementById("site-header");
  var lastY = window.scrollY;
  window.addEventListener("scroll", function () {
    var y = window.scrollY;
    if (y <= 24 || y < lastY) header.classList.remove("is-hidden");
    else if (y > lastY) header.classList.add("is-hidden");
    lastY = y;
  }, { passive: true });

  /* ---------- Menú móvil ---------- */
  var menu = document.getElementById("mobile-menu");
  var openBtn = document.getElementById("menu-open");

  function setMenu(open) {
    if (!menu) return;
    menu.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
    if (openBtn) openBtn.setAttribute("aria-expanded", String(open));
  }

  if (openBtn) openBtn.addEventListener("click", function () { setMenu(true); });
  if (menu) {
    menu.querySelectorAll("[data-close-menu]").forEach(function (el) {
      el.addEventListener("click", function () { setMenu(false); });
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setMenu(false);
  });

  /* ---------- Filtro por provincia ---------- */
  var pills = document.querySelectorAll("#province-pills .pill");
  var groups = document.querySelectorAll("#places-track .marquee-group");
  var track = document.getElementById("places-track");

  /*
   * El carril necesita al menos 8 fichas por vuelta para no dejar un hueco al
   * desplazarse: al filtrar por una provincia quedan dos o tres, así que se
   * repiten clones hasta llegar a ocho. Es la misma regla que aplica
   * PlaceStrip en el componente real.
   */
  function rebuildReel() {
    groups.forEach(function (group) {
      group.querySelectorAll("[data-clone]").forEach(function (clone) {
        clone.parentNode.removeChild(clone);
      });

      /* Solo las fichas originales y visibles sirven de molde. */
      var originals = Array.prototype.slice
        .call(group.querySelectorAll(".place-card"))
        .filter(function (card) {
          return !card.hasAttribute("data-clone") && !card.hidden;
        });

      if (!originals.length) return;

      var added = 0;
      while (originals.length + added < 8) {
        var clone = originals[added % originals.length].cloneNode(true);
        clone.setAttribute("data-clone", "true");
        clone.setAttribute("tabindex", "-1");
        group.appendChild(clone);
        added++;
      }
    });

    if (track) {
      track.style.animation = "none";
      void track.offsetWidth;
      track.style.animation = "";
    }
  }

  pills.forEach(function (pill) {
    pill.addEventListener("click", function () {
      var province = pill.getAttribute("data-province") || "";
      pills.forEach(function (p) {
        p.setAttribute("aria-pressed", String(p === pill));
      });
      document.querySelectorAll(".place-card").forEach(function (card) {
        var match = !province || card.getAttribute("data-province") === province;
        card.hidden = !match;
      });
      rebuildReel();
    });
  });

  /* ---------- Reveal por palabras (equivalente a Reveal.tsx) ---------- */
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));

  reveals.forEach(function (el) {
    var text = el.textContent.trim().replace(/\s+/g, " ");
    var accent = (el.getAttribute("data-accent") || "").toLowerCase().split(/\s+/).filter(Boolean);
    var delay = parseInt(el.getAttribute("data-delay") || "0", 10) || 0;
    var words = text.split(" ");

    function clean(w) { return w.toLowerCase().replace(/[.,;:!?¿¡]/g, ""); }
    function isAccent(i) {
      if (!accent.length) return false;
      return accent.every(function (w, off) {
        return words[i + off] && clean(words[i + off]) === clean(w);
      });
    }

    var accentIdx = {};
    if (accent.length) {
      words.forEach(function (_, i) {
        if (isAccent(i)) {
          for (var k = 0; k < accent.length; k++) accentIdx[i + k] = true;
        }
      });
    }

    var html = "";
    words.forEach(function (w, i) {
      html += '<span class="word"><span style="transition-delay:' + (delay + i * 60) + 'ms"' +
        (accentIdx[i] ? ' class="accent"' : '') + '>' + w + "</span></span>";
      if (i < words.length - 1) html += " ";
    });
    el.innerHTML = html;

    var rect = el.getBoundingClientRect();
    var inView = rect.top < window.innerHeight && rect.bottom > 0;

    if (reduced || inView || typeof IntersectionObserver === "undefined") {
      el.setAttribute("data-shown", "true");
      return;
    }

    el.setAttribute("data-armed", "true");
    var obs = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      el.setAttribute("data-shown", "true");
      obs.disconnect();
    }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
    obs.observe(el);
  });

  /* ---------- Enlaces internos: cierran el menú ---------- */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function () { setMenu(false); });
  });
})();
