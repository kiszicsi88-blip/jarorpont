/**
 * JárőrPont – Beépített hibabejelentő modul (js/feedback.js).
 *
 * Működés:
 * - Közvetlen, bejelentkezés nélküli háttér-beküldés a JárőrPont Google Űrlapra ->
 *   Google Táblázatba (0 db privát e-mail!).
 * - Mindig elérhető, offline is működő 1 kattintásos „Jelentés másolása” tartalék.
 * - Automatikusan kitölti az éppen nyitott fület és tételt (pl. #b038),
 *   személyes adatot nem gyűjt és nem továbbít.
 */
(function (root) {
  "use strict";

  /**
   * Bekötött JárőrPont Google Űrlap végpont és pontos mezőazonosítók:
   * - entry.1818897890 : Észrevétel tárgya ("Hiba" | "Javaslat" | "Egyéb")
   * - entry.1088319479 : Hol észlelte? / Helyes érték / javaslat (Bekezdés)
   * - entry.1774792270 : Leírás (Rövid válasz, kötelező)
   * - entry.25729749   : Értékelje a JárőrPontot ("1".."5", kötelező)
   */
  var HIBABEJELENTO_CONFIG = {
    googleFormPrefilledUrl: "",
    googleFormActionUrl:
      "https://docs.google.com/forms/d/e/1FAIpQLSdvKV9ymtvGIk-kEnl8LS7LE6Czp5dOreZPdJHQTPGdhtdazg/formResponse",
    googleFormFields: {
      targy: "entry.1818897890",
      holEsJavaslat: "entry.1088319479",
      leiras: "entry.1774792270",
      ertekeles: "entry.25729749"
    },
    googleFormUrl:
      "https://docs.google.com/forms/d/e/1FAIpQLSdvKV9ymtvGIk-kEnl8LS7LE6Czp5dOreZPdJHQTPGdhtdazg/viewform?usp=header",
    web3formsAccessKey: "",
    formspreeUrl: ""
  };

  var kategoria = "Jogszabály / bírságösszeg";
  var ertekeles = "5";
  var getContextFn = null;
  var kuldesFolyamatban = false;

  /**
   * A JárőrPont belső kategóriáját pontosan a Google Űrlap
   * feleletválasztós értékeire ("Hiba", "Javaslat", "Egyéb") képezi le.
   */
  function mapKategoriaGoogleTargyra(kat) {
    if (kat === "Ötlet / kiegészítés") return "Javaslat";
    if (
      kat === "Jogszabály / bírságösszeg" ||
      kat === "KRESZ-tábla / hiányzó opció" ||
      kat === "Felület / működési hiba"
    ) {
      return "Hiba";
    }
    return "Egyéb";
  }

  function parseGoogleFormConfig(cfg) {
    if (!cfg) return null;

    if (cfg.googleFormActionUrl && cfg.googleFormFields && cfg.googleFormFields.leiras) {
      return {
        actionUrl: cfg.googleFormActionUrl.trim(),
        fields: cfg.googleFormFields
      };
    }

    var rawUrl = (cfg.googleFormPrefilledUrl || "").trim();
    if (!rawUrl) return null;

    try {
      var u = new URL(rawUrl);
      var actionUrl = u.origin + u.pathname.replace(/\/viewform\/?$/, "/formResponse");
      if (actionUrl.indexOf("/formResponse") === -1) return null;

      var fields = { targy: "", holEsJavaslat: "", leiras: "", ertekeles: "" };
      var orderedEntries = [];

      u.searchParams.forEach(function (val, key) {
        if (!/^entry\.\d+$/.test(key)) return;
        orderedEntries.push(key);
        var norm = String(val || "").trim().toUpperCase();
        if (norm === "TIPUS" || norm === "TÍPUS" || norm === "TARGY") fields.targy = key;
        else if (norm === "TETEL" || norm === "TÉTEL" || norm === "HOL") fields.holEsJavaslat = key;
        else if (norm === "LEIRAS" || norm === "LEÍRÁS" || norm === "HIBA") fields.leiras = key;
        else if (norm === "ERTEKELES" || norm === "ÉRTÉKELÉS") fields.ertekeles = key;
      });

      if (!fields.leiras && orderedEntries.length >= 1) {
        fields.leiras = orderedEntries[0];
      }
      if (!fields.leiras) return null;
      return { actionUrl: actionUrl, fields: fields };
    } catch (e) {
      return null;
    }
  }

  function frissitStatusz(tipus, szoveg) {
    var box = document.getElementById("bug-status-box");
    if (!box) return;
    if (!szoveg) {
      box.style.display = "none";
      box.textContent = "";
      box.className = "bug-status-box";
      return;
    }
    box.style.display = "block";
    box.className = "bug-status-box " + (tipus || "info");
    box.textContent = szoveg;
  }

  function vanOnlineVegpont() {
    return Boolean(
      parseGoogleFormConfig(HIBABEJELENTO_CONFIG) ||
      (HIBABEJELENTO_CONFIG.googleFormUrl && HIBABEJELENTO_CONFIG.googleFormUrl.trim()) ||
      (HIBABEJELENTO_CONFIG.web3formsAccessKey && HIBABEJELENTO_CONFIG.web3formsAccessKey.trim()) ||
      (HIBABEJELENTO_CONFIG.formspreeUrl && HIBABEJELENTO_CONFIG.formspreeUrl.trim())
    );
  }

  function osszeallitJelentesAdatok() {
    var ctxInput = document.getElementById("bug-context-input");
    var descInput = document.getElementById("bug-desc-input");
    var corrInput = document.getElementById("bug-correction-input");
    var ctxObj = typeof getContextFn === "function" ? getContextFn() : {};

    return {
      kategoria: kategoria,
      googleTargy: mapKategoriaGoogleTargyra(kategoria),
      erintett: ctxInput ? ctxInput.value.trim() : "",
      leiras: descInput ? descInput.value.trim() : "",
      javaslat: corrInput ? corrInput.value.trim() : "",
      ertekeles: ertekeles || "5",
      adatallapot: ctxObj.adatallapot || "ismeretlen",
      url: location.href,
      idopont: new Date().toISOString().slice(0, 16).replace("T", " ")
    };
  }

  function formazottSzoveg(adat) {
    var sorok = [
      "=== JÁRŐRPONT HIBABEJELENTÉS ===",
      "Típus: " + adat.kategoria + " (" + adat.googleTargy + ")",
      "Érintett hely / tétel: " + (adat.erintett || "—"),
      "Hiba leírása: " + (adat.leiras || "—")
    ];
    if (adat.javaslat) {
      sorok.push("Helyes érték / javaslat: " + adat.javaslat);
    }
    sorok.push("Értékelés: " + adat.ertekeles + " / 5");
    sorok.push("Adatállapot: " + adat.adatallapot);
    sorok.push("Időpont: " + adat.idopont);
    return sorok.join("\n");
  }

  function masolVagolapra(szoveg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(szoveg);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = szoveg;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("A böngésző nem engedélyezte a másolást."));
      } catch (err) {
        reject(err);
      }
    });
  }

  function megnyit() {
    var dialog = document.getElementById("bug-dialog");
    if (!dialog) return;

    var infoDialog = document.getElementById("info-dialog");
    if (infoDialog && infoDialog.open && typeof infoDialog.close === "function") {
      infoDialog.close();
    }

    var ctxObj = typeof getContextFn === "function" ? getContextFn() : {};
    var ctxInput = document.getElementById("bug-context-input");
    if (ctxInput) {
      ctxInput.value = ctxObj.cimke || "Általános";
    }

    frissitStatusz("", "");

    var hintEl = document.getElementById("bug-config-hint");
    if (hintEl) {
      hintEl.style.display = "none";
    }

    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function bezar() {
    var dialog = document.getElementById("bug-dialog");
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function osszeallitGoogleFormTorzs(adat, fields) {
    var params = new URLSearchParams();
    var holSorok = [
      "Alkategória: " + adat.kategoria,
      "Hol észlelte: " + (adat.erintett || "—")
    ];
    if (adat.javaslat) {
      holSorok.push("Helyes érték / javaslat: " + adat.javaslat);
    }
    holSorok.push("Adatállapot: " + adat.adatallapot);

    // A Google Űrlap Leírás mezője Rövid válasz (egysoros), ezért a sortöréseket szóközzel fűzzük össze
    var egySorosLeiras = String(adat.leiras || "").replace(/\s*\r?\n\s*/g, " | ").trim();

    if (fields.targy) params.append(fields.targy, adat.googleTargy);
    if (fields.holEsJavaslat) params.append(fields.holEsJavaslat, holSorok.join("\n"));
    if (fields.leiras) params.append(fields.leiras, egySorosLeiras);
    if (fields.ertekeles) params.append(fields.ertekeles, adat.ertekeles);
    params.append("fvv", "1");
    params.append("pageHistory", "0");
    return params;
  }

  function kuldesKezeles(ev) {
    ev.preventDefault();
    if (kuldesFolyamatban) return;

    var honeypot = document.getElementById("bug-botcheck");
    if (honeypot && honeypot.checked) return;

    var adat = osszeallitJelentesAdatok();
    if (!adat.leiras || adat.leiras.length < 5) {
      frissitStatusz("warning", "Kérlek, írj legalább 1 rövid mondatot a talált hibáról!");
      var descEl = document.getElementById("bug-desc-input");
      if (descEl) descEl.focus();
      return;
    }

    var szoveg = formazottSzoveg(adat);
    var googleDirect = parseGoogleFormConfig(HIBABEJELENTO_CONFIG);

    if (!vanOnlineVegpont()) {
      masolVagolapra(szoveg)
        .then(function () {
          frissitStatusz("info", "📋 A hibajelentést vágólapra másoltuk!");
        })
        .catch(function () {
          frissitStatusz("warning", "Használd a „Jelentés másolása” gombot!");
        });
      return;
    }

    if (!navigator.onLine) {
      frissitStatusz(
        "warning",
        "📡 Jelenleg offline vagy – a közvetlen küldéshez térerő szükséges. Nyomd meg a „Jelentés másolása” gombot, vagy próbáld újra online!"
      );
      return;
    }

    var submitBtn = document.getElementById("btn-bug-submit");
    kuldesFolyamatban = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "⏳ Küldés…";
    }
    frissitStatusz("info", "⏳ Hibabejelentés küldése folyamatban…");

    var reqPromise;
    if (googleDirect) {
      var params = osszeallitGoogleFormTorzs(adat, googleDirect.fields);
      reqPromise = fetch(googleDirect.actionUrl, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        },
        body: params.toString()
      });
    } else if (HIBABEJELENTO_CONFIG.web3formsAccessKey.trim()) {
      reqPromise = fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          access_key: HIBABEJELENTO_CONFIG.web3formsAccessKey.trim(),
          subject: "[JárőrPont Hiba] " + adat.kategoria + " – " + (adat.erintett || "Általános"),
          from_name: "JárőrPont Hibabejelentő",
          message: szoveg
        })
      }).then(function (resp) {
        return resp.json().then(function (json) {
          if (!resp.ok || !json || json.success === false) {
            throw new Error((json && json.message) || "HTTP " + resp.status);
          }
          return json;
        });
      });
    } else {
      reqPromise = fetch(HIBABEJELENTO_CONFIG.formspreeUrl.trim(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          _subject: "[JárőrPont Hiba] " + adat.kategoria + " – " + (adat.erintett || "Általános"),
          kategoria: adat.kategoria,
          erintett: adat.erintett,
          leiras: adat.leiras,
          javaslat: adat.javaslat,
          ertekeles: adat.ertekeles,
          adatallapot: adat.adatallapot
        })
      }).then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.json().catch(function () { return { ok: true }; });
      });
    }

    reqPromise
      .then(function () {
        frissitStatusz("success", "✅ Köszönjük! A hibabejelentést sikeresen elküldtük.");
        var descInput = document.getElementById("bug-desc-input");
        var corrInput = document.getElementById("bug-correction-input");
        if (descInput) descInput.value = "";
        if (corrInput) corrInput.value = "";
      })
      .catch(function (hiba) {
        frissitStatusz(
          "danger",
          "❌ Nem sikerült elküldeni (" +
            (hiba && hiba.message ? hiba.message : "hálózati hiba") +
            "). A szöveg megmaradt – használd a „Jelentés másolása” gombot!"
        );
      })
      .finally(function () {
        kuldesFolyamatban = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "📤 Hibabejelentés küldése";
        }
      });
  }

  function init(options) {
    getContextFn = options && typeof options.getContext === "function" ? options.getContext : null;

    var openHeaderBtn = document.getElementById("btn-open-bug");
    var openInfoBugBtn = document.getElementById("btn-info-open-bug");
    var closeBtn = document.getElementById("btn-close-bug");
    var dialog = document.getElementById("bug-dialog");
    var form = document.getElementById("bug-report-form");
    var copyBtn = document.getElementById("btn-bug-copy");

    if (openHeaderBtn) openHeaderBtn.addEventListener("click", megnyit);
    if (openInfoBugBtn) openInfoBugBtn.addEventListener("click", megnyit);
    if (closeBtn) closeBtn.addEventListener("click", bezar);

    if (dialog) {
      dialog.addEventListener("click", function (ev) {
        if (ev.target === dialog) bezar();
      });
    }

    var catBtns = document.querySelectorAll("button[data-bug-cat]");
    for (var i = 0; i < catBtns.length; i++) {
      catBtns[i].addEventListener("click", function (ev) {
        var btn = ev.currentTarget;
        kategoria = btn.getAttribute("data-bug-cat") || "Jogszabály / bírságösszeg";
        for (var j = 0; j < catBtns.length; j++) {
          var isAct = catBtns[j] === btn;
          catBtns[j].classList.toggle("active", isAct);
          catBtns[j].setAttribute("aria-pressed", isAct ? "true" : "false");
        }
      });
    }

    var ratingBtns = document.querySelectorAll("button[data-bug-rating]");
    for (var r = 0; r < ratingBtns.length; r++) {
      ratingBtns[r].addEventListener("click", function (ev) {
        var btn = ev.currentTarget;
        ertekeles = btn.getAttribute("data-bug-rating") || "5";
        for (var k = 0; k < ratingBtns.length; k++) {
          var isAct = ratingBtns[k] === btn;
          ratingBtns[k].classList.toggle("active", isAct);
          ratingBtns[k].setAttribute("aria-pressed", isAct ? "true" : "false");
        }
      });
    }

    if (form) {
      form.addEventListener("submit", kuldesKezeles);
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var adat = osszeallitJelentesAdatok();
        if (!adat.leiras) {
          frissitStatusz("warning", "Előbb írd le röviden a hibát a leírás mezőbe!");
          var descEl = document.getElementById("bug-desc-input");
          if (descEl) descEl.focus();
          return;
        }
        masolVagolapra(formazottSzoveg(adat))
          .then(function () {
            frissitStatusz("success", "✅ Jelentés vágólapra másolva! Bárhová beillesztheted (e-mail, üzenet).");
          })
          .catch(function () {
            frissitStatusz("danger", "Nem sikerült a másolás – jelöld ki és másold ki kézzel a szöveget.");
          });
      });
    }
  }

  root.JarorFeedback = {
    init: init,
    megnyit: megnyit,
    bezar: bezar,
    parseGoogleFormConfig: parseGoogleFormConfig,
    osszeallitGoogleFormTorzs: osszeallitGoogleFormTorzs,
    config: HIBABEJELENTO_CONFIG
  };
})(window);
