/**
 * JárőrPont – Interaktív helyszíni döntési segédek modul (js/wizards.js).
 * Lépésről lépésre végigvezet a kritikus terepi helyzeteken (elfogás/előállítás,
 * magánlakás, ittas vezetés, kényszerítő eszközök), előzmény-visszalépéssel.
 */
(function (root) {
  "use strict";

  var adatok = null;
  var appBridge = null;
  var aktivSegedId = null;
  var elozmeny = [];
  var aktualisCsomopont = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function segedById(id) {
    if (!adatok || !Array.isArray(adatok.segedek)) return null;
    for (var i = 0; i < adatok.segedek.length; i++) {
      if (adatok.segedek[i].id === id) return adatok.segedek[i];
    }
    return null;
  }

  function init(dontesAdatok, bridge) {
    adatok = dontesAdatok;
    appBridge = bridge;
    if (adatok && Array.isArray(adatok.segedek) && adatok.segedek.length > 0) {
      kivalasztSeged(adatok.segedek[0].id);
    }
  }

  function kivalasztSeged(segedId) {
    var s = segedById(segedId);
    if (!s) return;
    aktivSegedId = s.id;
    elozmeny = [];
    aktualisCsomopont = s.kezdo_lepes;
    render();
  }

  function renderValaszto() {
    var grid = document.getElementById("wizard-selector-grid");
    if (!grid || !adatok) return;
    var segedek = adatok.segedek || [];
    var html = "";

    for (var i = 0; i < segedek.length; i++) {
      var s = segedek[i];
      var cls = s.id === aktivSegedId ? "wizard-tile-btn active" : "wizard-tile-btn";
      html +=
        '<button type="button" class="' + cls + '" data-wiz-id="' + escapeHtml(s.id) + '">' +
        '<span class="wizard-tile-head">' + escapeHtml(s.ikon + " " + s.cim) + "</span>" +
        '<span class="wizard-tile-desc">' + escapeHtml(s.rovid_leiras) + "</span>" +
        "</button>";
    }

    grid.innerHTML = html;
    var btns = grid.querySelectorAll("button[data-wiz-id]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (ev) {
        kivalasztSeged(ev.currentTarget.getAttribute("data-wiz-id"));
      });
    }
  }

  function renderAktualis() {
    var stage = document.getElementById("wizard-stage-container");
    if (!stage) return;
    var seged = segedById(aktivSegedId);
    if (!seged) return;

    var lepes = seged.lepesek && seged.lepesek[aktualisCsomopont];
    var eredmeny = seged.eredmenyek && seged.eredmenyek[aktualisCsomopont];

    var navHtml =
      '<div class="wizard-step-header">' +
      '<span class="card-chapter-tag">' + escapeHtml(seged.ikon + " " + seged.cim) + "</span>" +
      '<div style="display:flex;gap:6px;">' +
      (elozmeny.length > 0
        ? '<button type="button" id="wiz-back-btn" class="wizard-nav-btn">◀ Vissza</button>'
        : "") +
      '<button type="button" id="wiz-reset-btn" class="wizard-nav-btn">↺ Újrakezdés</button>' +
      "</div>" +
      "</div>";

    var bodyHtml = "";

    if (lepes) {
      bodyHtml +=
        '<h3 class="wizard-question">' + escapeHtml(lepes.kerdes) + "</h3>" +
        (lepes.segito ? '<p class="wizard-helper">' + escapeHtml(lepes.segito) + "</p>" : "") +
        '<div class="wizard-options">';

      var opciok = lepes.opciok || [];
      for (var i = 0; i < opciok.length; i++) {
        bodyHtml +=
          '<button type="button" class="wizard-opt-btn" data-next-node="' +
          escapeHtml(opciok[i].kovetkezo) +
          '">' +
          escapeHtml(opciok[i].cimke) +
          "</button>";
      }
      bodyHtml += "</div>";
    } else if (eredmeny) {
      var tipus = eredmeny.tipus || "info";
      bodyHtml +=
        '<div class="wizard-result-box ' + escapeHtml(tipus) + '">' +
        '<h3 class="wizard-result-title">' + escapeHtml(eredmeny.cim) + "</h3>";

      if (Array.isArray(eredmeny.jogalapok) && eredmeny.jogalapok.length > 0) {
        bodyHtml += '<div class="law-badges">';
        for (var l = 0; l < eredmeny.jogalapok.length; l++) {
          bodyHtml += '<span class="law-badge">' + escapeHtml(eredmeny.jogalapok[l]) + "</span>";
        }
        bodyHtml += "</div>";
      }

      bodyHtml += '<p class="wizard-result-summary">' + escapeHtml(eredmeny.osszegzes) + "</p>";

      if (Array.isArray(eredmeny.teendok) && eredmeny.teendok.length > 0) {
        bodyHtml += '<ul class="card-bullets">';
        for (var t = 0; t < eredmeny.teendok.length; t++) {
          bodyHtml += "<li>" + escapeHtml(eredmeny.teendok[t]) + "</li>";
        }
        bodyHtml += "</ul>";
      }

      if (eredmeny.kapcsolodo_kartya || eredmeny.kapcsolodo_birsag) {
        bodyHtml += '<div class="crosslinks-row">';
        if (eredmeny.kapcsolodo_kartya) {
          bodyHtml +=
            '<button type="button" class="crosslink-btn wizard-link" data-wiz-open-card="' +
            escapeHtml(eredmeny.kapcsolodo_kartya) +
            '">🛡️ Kapcsolódó eljárási kártya →</button>';
        }
        if (eredmeny.kapcsolodo_birsag) {
          bodyHtml +=
            '<button type="button" class="crosslink-btn" data-wiz-open-fine="' +
            escapeHtml(eredmeny.kapcsolodo_birsag) +
            '">🚔 Megnyitás a Bírságolóban →</button>';
        }
        bodyHtml += "</div>";
      }

      bodyHtml += "</div>";
    }

    stage.innerHTML = '<div class="wizard-stage-card">' + navHtml + bodyHtml + "</div>";

    var backBtn = document.getElementById("wiz-back-btn");
    if (backBtn) {
      backBtn.addEventListener("click", function () {
        if (elozmeny.length > 0) {
          aktualisCsomopont = elozmeny.pop();
          renderAktualis();
        }
      });
    }

    var resetBtn = document.getElementById("wiz-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        kivalasztSeged(aktivSegedId);
      });
    }

    var optBtns = stage.querySelectorAll("button[data-next-node]");
    for (var o = 0; o < optBtns.length; o++) {
      optBtns[o].addEventListener("click", function (ev) {
        var kovetkezo = ev.currentTarget.getAttribute("data-next-node");
        elozmeny.push(aktualisCsomopont);
        aktualisCsomopont = kovetkezo;
        renderAktualis();
      });
    }

    var cardBtn = stage.querySelector("button[data-wiz-open-card]");
    if (cardBtn) {
      cardBtn.addEventListener("click", function (ev) {
        var cid = ev.currentTarget.getAttribute("data-wiz-open-card");
        if (appBridge) appBridge.megnyitKartyat(cid);
      });
    }

    var fineBtn = stage.querySelector("button[data-wiz-open-fine]");
    if (fineBtn) {
      fineBtn.addEventListener("click", function (ev) {
        var fk = ev.currentTarget.getAttribute("data-wiz-open-fine");
        if (appBridge) appBridge.megnyitBirsagolot(fk);
      });
    }
  }

  function render() {
    renderValaszto();
    renderAktualis();
  }

  root.JarorWizards = {
    init: init,
    kivalasztSeged: kivalasztSeged
  };
})(window);
