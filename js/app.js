/**
 * JárőrPont – Fő alkalmazásvezérlő (js/app.js).
 * - Betölti a JSON adatfájlokat (hálózat-első PWA háttérrel).
 * - Kezeli a 4 alsó fület (Intézkedés, Döntés, Bírságoló, Kedvencek).
 * - Kizárólag helyi tárhelyen (localStorage) tárolja a témát és a kedvenceket;
 *   semmilyen személyes adat vagy előzmény nem kerül szerverre.
 */
(function (root) {
  "use strict";

  var TEMA_KULCS = "jarorpont_tema";
  var STILUS_KULCS = "jarorpont_stilus";
  var KEDVENC_KULCS = "jarorpont_kedvencek";

  var memoriaTema = null;
  var memoriaStilus = "standard";
  var kedvencek = { kartya: [], birsag: [] };
  var aktivFul = "intezkedes";

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* --- Téma- és felületstílus-kezelés (black | dark | stealth | light | system) + (standard | mdt | dok) --- */
  function olvasTema() {
    try {
      var v = window.localStorage.getItem(TEMA_KULCS);
      if (v === "light" || v === "dark" || v === "stealth" || v === "black") {
        memoriaTema = v;
        return v;
      }
    } catch (e) {}
    return memoriaTema;
  }

  function mentTema(temaVagyNull) {
    memoriaTema =
      temaVagyNull === "light" || temaVagyNull === "dark" || temaVagyNull === "stealth" || temaVagyNull === "black"
        ? temaVagyNull
        : null;
    try {
      if (memoriaTema) {
        window.localStorage.setItem(TEMA_KULCS, memoriaTema);
      } else {
        window.localStorage.removeItem(TEMA_KULCS);
      }
    } catch (e) {}
  }

  function olvasStilus() {
    try {
      var s = window.localStorage.getItem(STILUS_KULCS);
      if (s === "standard" || s === "mdt" || s === "dok") {
        memoriaStilus = s;
        return s;
      }
    } catch (e) {}
    return memoriaStilus;
  }

  function mentStilus(stilus) {
    memoriaStilus = stilus === "mdt" || stilus === "dok" ? stilus : "standard";
    try {
      window.localStorage.setItem(STILUS_KULCS, memoriaStilus);
    } catch (e) {}
  }

  function alkalmazStilus() {
    var stilus = olvasStilus();
    var rootEl = document.documentElement;
    if (stilus === "mdt" || stilus === "dok") {
      rootEl.setAttribute("data-style", stilus);
    } else {
      rootEl.removeAttribute("data-style");
    }
    var styleBtns = document.querySelectorAll("button[data-set-style]");
    for (var i = 0; i < styleBtns.length; i++) {
      var akt = styleBtns[i].getAttribute("data-set-style") === stilus;
      styleBtns[i].classList.toggle("active", akt);
      styleBtns[i].setAttribute("aria-pressed", akt ? "true" : "false");
    }
  }

  function alkalmazTema() {
    var mentett = olvasTema();
    var rootEl = document.documentElement;
    if (mentett === "light" || mentett === "dark" || mentett === "stealth" || mentett === "black") {
      rootEl.setAttribute("data-theme", mentett);
    } else {
      rootEl.removeAttribute("data-theme");
    }
    var aktivKulcs = mentett || "system";
    var feliratMap = {
      black: "Fekete",
      dark: "Grafit",
      stealth: "Éjjeli",
      light: "Nappali",
      system: "Kinézet"
    };
    var btn = document.getElementById("theme-toggle-btn");
    if (btn) {
      var nev = feliratMap[aktivKulcs] || "Kinézet";
      btn.innerHTML = '◐ <span class="btn-hide-xs">' + escapeHtml(nev) + "</span>";
      btn.setAttribute("aria-label", "Megjelenés váltása (jelenlegi: " + nev + ")");
    }
    var themeBtns = document.querySelectorAll("button[data-set-theme]");
    for (var i = 0; i < themeBtns.length; i++) {
      var akt = themeBtns[i].getAttribute("data-set-theme") === aktivKulcs;
      themeBtns[i].classList.toggle("active", akt);
      themeBtns[i].setAttribute("aria-pressed", akt ? "true" : "false");
    }
  }

  /* --- Helyi kedvencek (könyvjelzők) kezelése --- */
  function betoltKedvencek() {
    try {
      var nyers = window.localStorage.getItem(KEDVENC_KULCS);
      if (nyers) {
        var parsed = JSON.parse(nyers);
        if (parsed && Array.isArray(parsed.kartya) && Array.isArray(parsed.birsag)) {
          kedvencek = parsed;
        }
      }
    } catch (e) {
      kedvencek = { kartya: [], birsag: [] };
    }
    frissitKedvencSzamlalo();
  }

  function mentKedvencek() {
    try {
      window.localStorage.setItem(KEDVENC_KULCS, JSON.stringify(kedvencek));
    } catch (e) {}
    frissitKedvencSzamlalo();
  }

  function isKedvenc(tipus, id) {
    var lista = kedvencek[tipus] || [];
    return lista.indexOf(id) !== -1;
  }

  function valtoztatKedvenc(tipus, id) {
    var lista = kedvencek[tipus];
    if (!Array.isArray(lista)) return;
    var idx = lista.indexOf(id);
    if (idx === -1) {
      lista.push(id);
    } else {
      lista.splice(idx, 1);
    }
    mentKedvencek();
    renderKedvencek();
  }

  function torolMindenKedvencet() {
    kedvencek = { kartya: [], birsag: [] };
    try {
      window.localStorage.removeItem(KEDVENC_KULCS);
    } catch (e) {}
    frissitKedvencSzamlalo();
    renderKedvencek();
    if (root.JarorTactical) root.JarorTactical.render();
    if (root.JarorBirsagUI) root.JarorBirsagUI.renderResultCard();
  }

  function frissitKedvencSzamlalo() {
    var osszes = (kedvencek.kartya || []).length + (kedvencek.birsag || []).length;
    var badge = document.getElementById("nav-fav-count");
    if (badge) {
      badge.textContent = String(osszes);
      badge.style.display = osszes > 0 ? "inline-block" : "none";
    }
  }

  function renderKedvencek() {
    var container = document.getElementById("favorites-container");
    if (!container) return;

    var kartyaIds = kedvencek.kartya || [];
    var birsagIds = kedvencek.birsag || [];

    if (kartyaIds.length === 0 && birsagIds.length === 0) {
      container.innerHTML =
        '<div class="empty-state">Még nincs mentett kedvenced.<br>Érintsd meg a <strong>☆</strong> csillagot bármelyik eljárási kártyán vagy bírságtételen a gyors eléréshez!</div>';
      return;
    }

    var html = "";
    if (kartyaIds.length > 0) {
      html += '<section class="fav-section"><h3 class="fav-section-title">🛡️ Mentett eljárási kártyák (' + kartyaIds.length + ')</h3><div class="fav-list">';
      for (var i = 0; i < kartyaIds.length; i++) {
        var cid = kartyaIds[i];
        var k = root.JarorTactical ? root.JarorTactical.kartyaById(cid) : null;
        if (!k) continue;
        html +=
          '<div class="fav-row">' +
          '<button type="button" class="fav-open-btn" data-fav-open-card="' + escapeHtml(cid) + '">' +
          '<div class="fav-open-title">' + escapeHtml(k.cim) + "</div>" +
          '<div class="fav-open-sub">' + escapeHtml(k.fejezet + " • " + (k.jogalapok || []).join(", ")) + "</div>" +
          "</button>" +
          '<button type="button" class="fav-star-btn is-fav" data-fav-remove="kartya:' + escapeHtml(cid) + '" title="Eltávolítás">★</button>' +
          "</div>";
      }
      html += "</div></section>";
    }

    if (birsagIds.length > 0) {
      html += '<section class="fav-section"><h3 class="fav-section-title">🚔 Mentett bírságoló tételek (' + birsagIds.length + ')</h3><div class="fav-list">';
      for (var j = 0; j < birsagIds.length; j++) {
        var bid = birsagIds[j];
        var b = root.JarorBirsagUI ? root.JarorBirsagUI.tetelById(bid) : null;
        var cim = b ? b.jogforras + " – " + b.tenyallas : bid;
        var sub = b ? b.minosites : "KRESZ / Szabs. tv. tétel";
        html +=
          '<div class="fav-row">' +
          '<button type="button" class="fav-open-btn" data-fav-open-fine="' + escapeHtml(bid) + '">' +
          '<div class="fav-open-title">' + escapeHtml(cim) + "</div>" +
          '<div class="fav-open-sub">' + escapeHtml(sub) + "</div>" +
          "</button>" +
          '<button type="button" class="fav-star-btn is-fav" data-fav-remove="birsag:' + escapeHtml(bid) + '" title="Eltávolítás">★</button>' +
          "</div>";
      }
      html += "</div></section>";
    }

    container.innerHTML = html;

    var openCardBtns = container.querySelectorAll("button[data-fav-open-card]");
    for (var oc = 0; oc < openCardBtns.length; oc++) {
      openCardBtns[oc].addEventListener("click", function (ev) {
        megnyitKartyat(ev.currentTarget.getAttribute("data-fav-open-card"));
      });
    }

    var openFineBtns = container.querySelectorAll("button[data-fav-open-fine]");
    for (var ofb = 0; ofb < openFineBtns.length; ofb++) {
      openFineBtns[ofb].addEventListener("click", function (ev) {
        megnyitBirsagolot(ev.currentTarget.getAttribute("data-fav-open-fine"));
      });
    }

    var remBtns = container.querySelectorAll("button[data-fav-remove]");
    for (var r = 0; r < remBtns.length; r++) {
      remBtns[r].addEventListener("click", function (ev) {
        var parts = ev.currentTarget.getAttribute("data-fav-remove").split(":");
        valtoztatKedvenc(parts[0], parts.slice(1).join(":"));
        if (root.JarorTactical) root.JarorTactical.render();
        if (root.JarorBirsagUI) root.JarorBirsagUI.renderResultCard();
      });
    }
  }

  /* --- Navigáció a 4 fül között --- */
  function valtFulre(tabId) {
    aktivFul = tabId;
    var panelek = document.querySelectorAll(".tab-panel");
    for (var i = 0; i < panelek.length; i++) {
      var isTarget = panelek[i].id === "tab-" + tabId;
      panelek[i].hidden = !isTarget;
      panelek[i].classList.toggle("active", isTarget);
    }

    var gombok = document.querySelectorAll(".bottom-nav .nav-btn");
    for (var j = 0; j < gombok.length; j++) {
      var active = gombok[j].getAttribute("data-tab") === tabId;
      gombok[j].classList.toggle("active", active);
      if (active) {
        gombok[j].setAttribute("aria-current", "page");
      } else {
        gombok[j].removeAttribute("aria-current");
      }
    }

    if (tabId === "kedvencek") {
      renderKedvencek();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function megnyitKartyat(cardId) {
    valtFulre("intezkedes");
    if (root.JarorTactical) {
      root.JarorTactical.ugrikKartyara(cardId);
    }
  }

  function megnyitDontest(wizId) {
    valtFulre("dontes");
    if (root.JarorWizards) {
      root.JarorWizards.kivalasztSeged(wizId);
    }
  }

  function megnyitBirsagolot(fineKey) {
    valtFulre("birsag");
    if (root.JarorBirsagUI) {
      root.JarorBirsagUI.megnyitTetelt(fineKey);
    }
  }

  /* --- Online / Offline jelző és jogforrás dialog --- */
  function frissitKapcsolatJelzo() {
    var dot = document.getElementById("connection-badge");
    var dialogText = document.getElementById("dialog-conn-text");
    if (navigator.onLine) {
      if (dot) {
        dot.className = "conn-dot online";
        dot.title = "Online – mindig a legfrissebb verziót keresi";
        dot.setAttribute("aria-label", "Online kapcsolat");
      }
      if (dialogText) dialogText.textContent = "Online (élő hálózat)";
    } else {
      if (dot) {
        dot.className = "conn-dot offline";
        dot.title = "Offline tartalék mód – helyi PWA gyorsítótárból fut";
        dot.setAttribute("aria-label", "Offline tartalék mód");
      }
      if (dialogText) dialogText.textContent = "Offline tartalék mód";
    }
  }

  function renderJogforrasok(legalSources) {
    var forrasok = Array.isArray(legalSources && legalSources.forrasok) ? legalSources.forrasok : [];
    var checkDate = "";
    for (var i = 0; i < forrasok.length; i++) {
      var ld = forrasok[i].lekerdezes_datuma || "";
      if (ld > checkDate) checkDate = ld;
    }
    if (!checkDate) checkDate = "2026-11-01";

    var dateBadge = document.getElementById("header-data-date");
    if (dateBadge) {
      dateBadge.textContent = "Adatállapot: " + checkDate;
    }
    var dialogDate = document.getElementById("dialog-data-date");
    if (dialogDate) {
      dialogDate.textContent = checkDate;
    }

    var listEl = document.getElementById("legal-sources-list");
    if (listEl && forrasok.length > 0) {
      var html = "";
      for (var j = 0; j < forrasok.length; j++) {
        var f = forrasok[j];
        html +=
          "<li><strong>" + escapeHtml(f.azonosito || "") + "</strong> – " +
          escapeHtml(f.tartalom || "") +
          " <em>(" + escapeHtml(f.allapot_a_fajlban || "hatályos") +
          ", ellenőrizve: " + escapeHtml(f.lekerdezes_datuma || checkDate) + ")</em></li>";
      }
      listEl.innerHTML = html;
    }

    // 90 napos elavulási figyelmeztetés
    var bannerEl = document.getElementById("staleness-banner");
    if (bannerEl && /^\d{4}-\d{2}-\d{2}$/.test(checkDate)) {
      var diffDays = Math.floor((Date.now() - Date.parse(checkDate + "T00:00:00Z")) / (1000 * 60 * 60 * 24));
      if (diffDays > 90) {
        bannerEl.style.display = "block";
        bannerEl.textContent =
          "FIGYELEM: A jogszabály-adatbázis ellenőrzési dátuma (" +
          checkDate +
          ") több mint 90 napja (" +
          diffDays +
          " napja) volt. Ellenőrizd a frissítéseket és az njt.hu hatályos szövegét!";
      } else {
        bannerEl.style.display = "none";
      }
    }
  }

  /* --- PWA háttér-gyorsítótár (Service Worker) regisztráció --- */
  function regisztralServiceWorker() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").catch(function () {
        // Ha a böngésző korlátozza, az online működés zavartalanul megy tovább
      });
    }
  }

  function betoltJson(utvonal) {
    return fetch(utvonal, { cache: "no-cache" }).then(function (resp) {
      if (!resp.ok) {
        throw new Error("Nem sikerült betölteni: " + utvonal + " (HTTP " + resp.status + ")");
      }
      return resp.json();
    });
  }

  function init() {
    alkalmazTema();
    alkalmazStilus();
    betoltKedvencek();
    frissitKapcsolatJelzo();
    regisztralServiceWorker();

    window.addEventListener("online", frissitKapcsolatJelzo);
    window.addEventListener("offline", frissitKapcsolatJelzo);

    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (mq.addEventListener) mq.addEventListener("change", alkalmazTema);
    }

    // Megjelenés (Színvilág + Felületstílus) felugró választó ablak
    var appearanceDialog = document.getElementById("appearance-dialog");
    var themeBtn = document.getElementById("theme-toggle-btn");
    var closeAppearanceBtn = document.getElementById("btn-close-appearance");
    if (themeBtn && appearanceDialog) {
      themeBtn.addEventListener("click", function () {
        alkalmazTema();
        alkalmazStilus();
        if (typeof appearanceDialog.showModal === "function") appearanceDialog.showModal();
        else appearanceDialog.setAttribute("open", "");
      });
    }
    if (closeAppearanceBtn && appearanceDialog) {
      closeAppearanceBtn.addEventListener("click", function () {
        if (typeof appearanceDialog.close === "function") appearanceDialog.close();
        else appearanceDialog.removeAttribute("open");
      });
    }
    if (appearanceDialog) {
      appearanceDialog.addEventListener("click", function (ev) {
        if (ev.target === appearanceDialog && typeof appearanceDialog.close === "function") {
          appearanceDialog.close();
        }
      });
    }
    var themeChoiceBtns = document.querySelectorAll("button[data-set-theme]");
    for (var tc = 0; tc < themeChoiceBtns.length; tc++) {
      themeChoiceBtns[tc].addEventListener("click", function (ev) {
        var val = ev.currentTarget.getAttribute("data-set-theme");
        mentTema(val === "system" ? null : val);
        alkalmazTema();
      });
    }
    var styleChoiceBtns = document.querySelectorAll("button[data-set-style]");
    for (var sc = 0; sc < styleChoiceBtns.length; sc++) {
      styleChoiceBtns[sc].addEventListener("click", function (ev) {
        mentStilus(ev.currentTarget.getAttribute("data-set-style"));
        alkalmazStilus();
      });
    }

    // Jogforrás & Adatvédelem felugró ablak
    var infoDialog = document.getElementById("info-dialog");
    var openInfoBtn = document.getElementById("btn-open-info");
    var closeInfoBtn = document.getElementById("btn-close-info");
    if (openInfoBtn && infoDialog) {
      openInfoBtn.addEventListener("click", function () {
        if (typeof infoDialog.showModal === "function") infoDialog.showModal();
        else infoDialog.setAttribute("open", "");
      });
    }
    if (closeInfoBtn && infoDialog) {
      closeInfoBtn.addEventListener("click", function () {
        if (typeof infoDialog.close === "function") infoDialog.close();
        else infoDialog.removeAttribute("open");
      });
    }
    if (infoDialog) {
      infoDialog.addEventListener("click", function (ev) {
        if (ev.target === infoDialog && typeof infoDialog.close === "function") {
          infoDialog.close();
        }
      });
    }

    // Beépített hibabejelentő inicializálása automatikus kontextussal
    if (root.JarorFeedback) {
      root.JarorFeedback.init({
        getContext: function () {
          var fulNevek = {
            intezkedes: "Intézkedés",
            dontes: "Döntés",
            birsag: "Bírságoló",
            kedvencek: "Kedvencek"
          };
          var fulCim = fulNevek[aktivFul] || aktivFul;
          var reszlet = "";
          if (aktivFul === "birsag" && root.JarorBirsagUI && root.JarorBirsagUI.aktivKontextus) {
            reszlet = root.JarorBirsagUI.aktivKontextus();
          } else if (aktivFul === "intezkedes" && root.JarorTactical && root.JarorTactical.aktivKontextus) {
            reszlet = root.JarorTactical.aktivKontextus();
          } else if (aktivFul === "dontes") {
            var aktWiz = document.querySelector(".wizard-tile-btn.active .wizard-tile-head");
            if (aktWiz) reszlet = aktWiz.textContent.trim();
          }
          var adatEl = document.getElementById("dialog-data-date");
          return {
            cimke: reszlet ? fulCim + " – " + reszlet : fulCim,
            adatallapot: adatEl ? adatEl.textContent.trim() : "2026-11-01"
          };
        }
      });
    }

    var clearFavBtn = document.getElementById("btn-clear-favorites");
    if (clearFavBtn) {
      clearFavBtn.addEventListener("click", function () {
        torolMindenKedvencet();
      });
    }

    var navBtns = document.querySelectorAll(".bottom-nav .nav-btn");
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener("click", function (ev) {
        valtFulre(ev.currentTarget.getAttribute("data-tab"));
      });
    }

    // Összes JSON adatfájl párhuzamos betöltése
    Promise.all([
      betoltJson("data/intezkedesek.json"),
      betoltJson("data/dontesek.json"),
      betoltJson("data/fines.json"),
      betoltJson("data/pontok_236_2000.json"),
      betoltJson("data/szabalyok.json"),
      betoltJson("data/legal_sources.json")
    ])
      .then(function (eredmenyek) {
        var intezkedesAdatok = eredmenyek[0];
        var dontesAdatok = eredmenyek[1];
        var finesData = eredmenyek[2];
        var pontokData = eredmenyek[3];
        var szabalyokData = eredmenyek[4];
        var legalSourcesData = eredmenyek[5];

        var birsagDb = root.BirsagEngine.createDatabase(
          finesData,
          pontokData,
          szabalyokData,
          legalSourcesData
        );

        var bridge = {
          isKedvenc: isKedvenc,
          valtoztatKedvenc: valtoztatKedvenc,
          megnyitKartyat: megnyitKartyat,
          megnyitDontest: megnyitDontest,
          megnyitBirsagolot: megnyitBirsagolot,
          keresBirsagban: function (q, limit) {
            return root.JarorBirsagUI.keres(q, limit);
          }
        };

        renderJogforrasok(legalSourcesData);
        root.JarorBirsagUI.init(birsagDb, bridge);
        root.JarorTactical.init(intezkedesAdatok, bridge);
        root.JarorWizards.init(dontesAdatok, bridge);
        renderKedvencek();
      })
      .catch(function (hiba) {
        var errBanner = document.getElementById("load-error-banner");
        if (errBanner) {
          errBanner.style.display = "block";
          errBanner.textContent =
            "Adatbetöltési hiba: " +
            (hiba && hiba.message ? hiba.message : String(hiba)) +
            " – Tipp: helyi indításhoz használd az inditas.bat fájlt (webszerver szükséges a JSON adatok betöltéséhez).";
        }
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
