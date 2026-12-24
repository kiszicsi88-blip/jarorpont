/**
 * JárőrPont 2.0 – Csemperácsos irányítópult és fókuszált részletnézet (js/tactical.js).
 * - Mobilon (<960px): 2 oszlopos színkódolt helyzet-csempék → 1 érintésre tiszta részletnézet (← Vissza).
 * - Asztali gépen (>=960px): kétoszlopos Master–Detail parancsnoki nézet.
 * - A pipálható ellenőrzőlisták kizárólag a munkamenet memóriájában élnek.
 */
(function (root) {
  "use strict";

  var adatok = null;
  var appBridge = null;
  var allapot = {
    kereses: "",
    kategoria: "osszes",
    aktivKartyaId: null,
    mobilReszletNyitva: false,
    pipak: {}
  };

  // Szemantikus színkódolás kategória alapján
  var KATEGORIA_TONUS = {
    alapok: "tone-blue",
    taktika: "tone-blue",
    igazoltatas: "tone-blue",
    kozlekedes: "tone-amber",
    helyszin: "tone-amber",
    maganlakas: "tone-purple",
    szabadsag: "tone-purple",
    kenyszer: "tone-red",
    birsag_btk: "tone-red"
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function tonusKartyara(kartya) {
    return KATEGORIA_TONUS[kartya.kategoria] || "tone-blue";
  }

  function kategoriaIkon(katId) {
    if (!adatok || !Array.isArray(adatok.kategoriak)) return "📋";
    for (var i = 0; i < adatok.kategoriak.length; i++) {
      if (adatok.kategoriak[i].id === katId) return adatok.kategoriak[i].ikon || "📋";
    }
    return "📋";
  }

  function rovidFejezet(fejezet) {
    var m = String(fejezet || "").match(/^[\d\.–-]+/);
    return m ? m[0] : "";
  }

  function init(intezkedesAdatok, bridge) {
    adatok = intezkedesAdatok;
    appBridge = bridge;

    if (adatok && Array.isArray(adatok.kartyak) && adatok.kartyak.length > 0) {
      allapot.aktivKartyaId = adatok.kartyak[0].id;
    }

    var inputEl = document.getElementById("global-search-input");
    var clearBtn = document.getElementById("clear-global-search-btn");

    if (inputEl) {
      inputEl.addEventListener("input", function (ev) {
        allapot.kereses = ev.target.value;
        // Kereséskor mobilon térjünk vissza a rácsra, hogy látszódjanak a találatok
        allapot.mobilReszletNyitva = false;
        render();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        allapot.kereses = "";
        allapot.kategoria = "osszes";
        allapot.mobilReszletNyitva = false;
        if (inputEl) {
          inputEl.value = "";
          inputEl.focus();
        }
        render();
      });
    }

    render();
  }

  function renderKategoriak() {
    var wrap = document.getElementById("tactical-category-chips");
    if (!wrap || !adatok) return;
    var katok = adatok.kategoriak || [];
    var html = "";

    for (var i = 0; i < katok.length; i++) {
      var k = katok[i];
      var cls = allapot.kategoria === k.id ? "chip-btn active" : "chip-btn";
      html +=
        '<button type="button" class="' + cls + '" data-cat-id="' + escapeHtml(k.id) + '">' +
        escapeHtml(k.ikon + " " + k.nev) +
        "</button>";
    }

    wrap.innerHTML = html;
    var btns = wrap.querySelectorAll("button[data-cat-id]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (ev) {
        allapot.kategoria = ev.currentTarget.getAttribute("data-cat-id");
        allapot.mobilReszletNyitva = false;
        render();
      });
    }
  }

  function renderGlobalFineHits() {
    var box = document.getElementById("global-fine-hits");
    if (!box || !appBridge) return;

    var q = allapot.kereses.trim();
    if (q.length < 2) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }

    var hits = appBridge.keresBirsagban(q, 4);
    if (!hits || hits.length === 0) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }

    var html =
      '<div class="global-fine-title">🚔 Bírságoló találatok (' + hits.length + ' db) – koppints a megnyitáshoz:</div>' +
      '<div class="global-fine-list">';

    for (var i = 0; i < hits.length; i++) {
      var r = hits[i];
      html +=
        '<button type="button" class="global-fine-btn" data-open-fine="' + escapeHtml(r.id) + '">' +
        '<span><strong>' + escapeHtml(r.jogforras) + "</strong> – " + escapeHtml(r.tenyallas) + "</span>" +
        '<span style="font-weight:900;color:var(--primary);white-space:nowrap;">Megnyit →</span>' +
        "</button>";
    }
    html += "</div>";
    box.innerHTML = html;
    box.style.display = "block";

    var btns = box.querySelectorAll("button[data-open-fine]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (ev) {
        appBridge.megnyitBirsagolot(ev.currentTarget.getAttribute("data-open-fine"));
      });
    }
  }

  function renderCsempeHtml(kartya) {
    var isFav = appBridge && appBridge.isKedvenc("kartya", kartya.id);
    var isSelected = kartya.id === allapot.aktivKartyaId;
    var tonus = tonusKartyara(kartya);
    var ikon = kategoriaIkon(kartya.kategoria);
    var foJogalap = (kartya.jogalapok && kartya.jogalapok.length > 0) ? kartya.jogalapok[0] : "";
    var lepesDb = Array.isArray(kartya.ellenorzolista) ? kartya.ellenorzolista.length : 0;

    return (
      '<button type="button" class="tactical-tile ' + tonus + (isSelected ? " selected-tile" : "") + '" data-tile-id="' + escapeHtml(kartya.id) + '">' +
      '<div class="tile-top">' +
      '<span class="tile-badge">' + escapeHtml(ikon + " " + rovidFejezet(kartya.fejezet)) + "</span>" +
      (isFav ? '<span class="tile-star-ind" title="Kedvenc">★</span>' : "") +
      "</div>" +
      '<div class="tile-title">' + escapeHtml(kartya.cim) + "</div>" +
      '<div class="tile-footer">' +
      (foJogalap ? '<span class="tile-law-pill">' + escapeHtml(foJogalap) + "</span>" : "") +
      (lepesDb > 0 ? '<span class="tile-steps-pill">☑ ' + lepesDb + " lépés</span>" : "") +
      "</div>" +
      "</button>"
    );
  }

  function renderReszletNezet(kartya) {
    var detailEl = document.getElementById("tactical-detail-content");
    if (!detailEl) return;

    if (!kartya) {
      detailEl.innerHTML = '<div class="empty-state">Válassz egy helyzet-csempét a részletek megtekintéséhez.</div>';
      return;
    }

    var isFav = appBridge && appBridge.isKedvenc("kartya", kartya.id);
    var tonus = tonusKartyara(kartya);

    var html =
      '<div class="detail-topbar">' +
      '<button type="button" id="btn-back-to-grid" class="back-btn">← Vissza a rácsra</button>' +
      '<button type="button" class="fav-star-btn' + (isFav ? " is-fav" : "") + '" data-fav-card="' + escapeHtml(kartya.id) + '" aria-label="Kedvenc jelölése" title="' + (isFav ? "Eltávolítás a kedvencekből" : "Mentés a kedvencekbe") + '">' +
      (isFav ? "★" : "☆") +
      "</button>" +
      "</div>" +
      '<article class="tactical-detail-card ' + tonus + '" id="card-' + escapeHtml(kartya.id) + '">' +
      '<div class="detail-header">' +
      "<div>" +
      '<span class="card-chapter-tag">' + escapeHtml(kategoriaIkon(kartya.kategoria) + " " + kartya.fejezet) + "</span>" +
      '<h2 class="card-title">' + escapeHtml(kartya.cim) + "</h2>" +
      '<p class="card-summary">' + escapeHtml(kartya.rovid_leiras) + "</p>" +
      "</div>" +
      "</div>";

    // Jogalapok
    if (Array.isArray(kartya.jogalapok) && kartya.jogalapok.length > 0) {
      html += '<div class="law-badges">';
      for (var l = 0; l < kartya.jogalapok.length; l++) {
        html += '<span class="law-badge">' + escapeHtml(kartya.jogalapok[l]) + "</span>";
      }
      html += "</div>";
    }

    // 1. réteg: Kritikus TILOS / FIGYELEM sáv mindig legfelül
    if (Array.isArray(kartya.figyelmeztetesek) && kartya.figyelmeztetesek.length > 0) {
      html += '<div class="critical-alerts">';
      for (var f = 0; f < kartya.figyelmeztetesek.length; f++) {
        html += '<div class="critical-alert-item">⚠️ ' + escapeHtml(kartya.figyelmeztetesek[f]) + "</div>";
      }
      html += "</div>";
    }

    // 2. réteg: Pipálható ellenőrzőlista haladásjelző sávval
    if (Array.isArray(kartya.ellenorzolista) && kartya.ellenorzolista.length > 0) {
      var pipaDb = 0;
      for (var p = 0; p < kartya.ellenorzolista.length; p++) {
        if (allapot.pipak[kartya.id + ":" + p]) pipaDb++;
      }
      var szazalek = Math.round((pipaDb / kartya.ellenorzolista.length) * 100);

      html +=
        '<div class="checklist-block">' +
        '<div class="checklist-header">' +
        '<span class="checklist-title">✅ Ellenőrzőlista (' + pipaDb + " / " + kartya.ellenorzolista.length + ")</span>" +
        (pipaDb > 0
          ? '<button type="button" class="checklist-reset-btn" data-reset-card="' + escapeHtml(kartya.id) + '">Pipák törlése</button>'
          : "") +
        "</div>" +
        '<div class="checklist-progress"><div class="checklist-progress-bar" style="width:' + szazalek + '%;"></div></div>' +
        '<div class="checklist-items">';

      for (var c = 0; c < kartya.ellenorzolista.length; c++) {
        var kulcs = kartya.id + ":" + c;
        var checked = Boolean(allapot.pipak[kulcs]);
        html +=
          '<label class="checklist-label' + (checked ? " checked" : "") + '">' +
          '<input type="checkbox" data-check-key="' + escapeHtml(kulcs) + '"' + (checked ? " checked" : "") + ">" +
          "<span>" + escapeHtml(kartya.ellenorzolista[c]) + "</span>" +
          "</label>";
      }
      html += "</div></div>";
    }

    // 3. réteg: Összehasonlító táblázat
    if (kartya.tablazat && Array.isArray(kartya.tablazat.sorok)) {
      html +=
        '<div class="card-table-wrap">' +
        '<div class="card-table-title">' + escapeHtml(kartya.tablazat.cim || "Összefoglaló táblázat") + "</div>" +
        '<table class="card-table"><thead><tr>';
      var oszlopok = kartya.tablazat.oszlopok || [];
      for (var o = 0; o < oszlopok.length; o++) {
        html += "<th>" + escapeHtml(oszlopok[o]) + "</th>";
      }
      html += "</tr></thead><tbody>";
      for (var r = 0; r < kartya.tablazat.sorok.length; r++) {
        html += "<tr>";
        var sor = kartya.tablazat.sorok[r];
        for (var cell = 0; cell < sor.length; cell++) {
          html += "<td>" + escapeHtml(sor[cell]) + "</td>";
        }
        html += "</tr>";
      }
      html += "</tbody></table></div>";
    }

    // Kiegészítő pontok
    if (Array.isArray(kartya.pontok) && kartya.pontok.length > 0) {
      html += '<ul class="card-bullets">';
      for (var b = 0; b < kartya.pontok.length; b++) {
        html += "<li>" + escapeHtml(kartya.pontok[b]) + "</li>";
      }
      html += "</ul>";
    }

    // Kereszthivatkozások
    var hasFineLinks = Array.isArray(kartya.kapcsolodo_birsag) && kartya.kapcsolodo_birsag.length > 0;
    var hasWizLinks = Array.isArray(kartya.kapcsolodo_dontes) && kartya.kapcsolodo_dontes.length > 0;
    if (hasFineLinks || hasWizLinks) {
      html += '<div class="crosslinks-row">';
      if (hasWizLinks) {
        for (var w = 0; w < kartya.kapcsolodo_dontes.length; w++) {
          html +=
            '<button type="button" class="crosslink-btn wizard-link" data-open-wizard="' + escapeHtml(kartya.kapcsolodo_dontes[w]) + '">' +
            "🧭 Interaktív döntési segéd →</button>";
        }
      }
      if (hasFineLinks) {
        for (var fl = 0; fl < kartya.kapcsolodo_birsag.length; fl++) {
          var link = kartya.kapcsolodo_birsag[fl];
          html +=
            '<button type="button" class="crosslink-btn" data-open-fine="' + escapeHtml(link.kulcs) + '">' +
            "🚔 " + escapeHtml(link.cimke) + " →</button>";
        }
      }
      html += "</div>";
    }

    html += "</article>";
    detailEl.innerHTML = html;

    // Részletnézet eseménykezelői
    var backBtn = document.getElementById("btn-back-to-grid");
    if (backBtn) {
      backBtn.addEventListener("click", function () {
        allapot.mobilReszletNyitva = false;
        frissitLayoutAllapot();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    var favBtn = detailEl.querySelector("button[data-fav-card]");
    if (favBtn) {
      favBtn.addEventListener("click", function (ev) {
        var cid = ev.currentTarget.getAttribute("data-fav-card");
        if (appBridge) appBridge.valtoztatKedvenc("kartya", cid);
        render();
      });
    }

    var checks = detailEl.querySelectorAll("input[data-check-key]");
    for (var ci = 0; ci < checks.length; ci++) {
      checks[ci].addEventListener("change", function (ev) {
        var key = ev.currentTarget.getAttribute("data-check-key");
        if (ev.currentTarget.checked) allapot.pipak[key] = true;
        else delete allapot.pipak[key];
        renderReszletNezet(kartyaById(allapot.aktivKartyaId));
      });
    }

    var resetBtn = detailEl.querySelector("button[data-reset-card]");
    if (resetBtn) {
      resetBtn.addEventListener("click", function (ev) {
        var cardId = ev.currentTarget.getAttribute("data-reset-card");
        var prefix = cardId + ":";
        Object.keys(allapot.pipak).forEach(function (k) {
          if (k.indexOf(prefix) === 0) delete allapot.pipak[k];
        });
        renderReszletNezet(kartyaById(allapot.aktivKartyaId));
      });
    }

    var fineBtns = detailEl.querySelectorAll("button[data-open-fine]");
    for (var fb = 0; fb < fineBtns.length; fb++) {
      fineBtns[fb].addEventListener("click", function (ev) {
        if (appBridge) appBridge.megnyitBirsagolot(ev.currentTarget.getAttribute("data-open-fine"));
      });
    }

    var wizBtns = detailEl.querySelectorAll("button[data-open-wizard]");
    for (var wb = 0; wb < wizBtns.length; wb++) {
      wizBtns[wb].addEventListener("click", function (ev) {
        if (appBridge) appBridge.megnyitDontest(ev.currentTarget.getAttribute("data-open-wizard"));
      });
    }
  }

  function frissitLayoutAllapot() {
    var layoutEl = document.getElementById("tactical-layout");
    var toolbarEl = document.getElementById("tactical-toolbar");
    if (!layoutEl) return;
    layoutEl.classList.toggle("mobile-detail-open", allapot.mobilReszletNyitva);
    // Mobilon részletnézetben a keresősávot elrejtjük, hogy teljes teret kapjon a kártya
    if (toolbarEl) {
      var isMobile = window.innerWidth < 960;
      toolbarEl.style.display = isMobile && allapot.mobilReszletNyitva ? "none" : "";
    }
  }

  function render() {
    if (!adatok) return;
    renderKategoriak();
    renderGlobalFineHits();

    var container = document.getElementById("tactical-cards-container");
    var metaEl = document.getElementById("tactical-results-meta");
    if (!container) return;

    var talalatok = root.JarorSearch.keresKartyakat(
      adatok.kartyak,
      allapot.kereses,
      allapot.kategoria
    );

    if (metaEl) {
      metaEl.textContent = "Helyzetek: " + talalatok.length + " / " + (adatok.kartyak || []).length + " kártya";
    }

    // Ha az aktuálisan kijelölt kártya nincs a találatok között, válasszuk az első találatot
    var aktivLetezik = talalatok.some(function (t) { return t.id === allapot.aktivKartyaId; });
    if (!aktivLetezik && talalatok.length > 0) {
      allapot.aktivKartyaId = talalatok[0].id;
    }

    if (talalatok.length === 0) {
      container.innerHTML =
        '<div class="empty-state" style="grid-column:1/-1;">Nincs eljárási kártya erre a keresésre: <strong>' +
        escapeHtml(allapot.kereses) +
        "</strong>.<br>Próbálj más kulcsszót, vagy nézd meg a fenti Bírságoló találatokat!</div>";
      renderReszletNezet(null);
      frissitLayoutAllapot();
      return;
    }

    var html = "";
    for (var i = 0; i < talalatok.length; i++) {
      html += renderCsempeHtml(talalatok[i]);
    }
    container.innerHTML = html;

    var tileBtns = container.querySelectorAll("button[data-tile-id]");
    for (var t = 0; t < tileBtns.length; t++) {
      tileBtns[t].addEventListener("click", function (ev) {
        var cid = ev.currentTarget.getAttribute("data-tile-id");
        allapot.aktivKartyaId = cid;
        allapot.mobilReszletNyitva = true;
        render();
        if (window.innerWidth < 960) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    }

    renderReszletNezet(kartyaById(allapot.aktivKartyaId));
    frissitLayoutAllapot();
  }

  function ugrikKartyara(cardId) {
    allapot.kereses = "";
    allapot.kategoria = "osszes";
    allapot.aktivKartyaId = cardId;
    allapot.mobilReszletNyitva = true;
    var inputEl = document.getElementById("global-search-input");
    if (inputEl) inputEl.value = "";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function kartyaById(cardId) {
    if (!adatok || !Array.isArray(adatok.kartyak)) return null;
    for (var i = 0; i < adatok.kartyak.length; i++) {
      if (adatok.kartyak[i].id === cardId) return adatok.kartyak[i];
    }
    return null;
  }

  window.addEventListener("resize", frissitLayoutAllapot);

  function aktivKontextus() {
    var k = kartyaById(allapot.aktivKartyaId);
    if (!k) return "";
    return k.cim + " (" + k.id + ")";
  }

  root.JarorTactical = {
    init: init,
    render: render,
    ugrikKartyara: ugrikKartyara,
    kartyaById: kartyaById,
    aktivKontextus: aktivKontextus
  };
})(window);
