/**
 * JárőrPont – Integrált Bírság- és Pontszám-segéd modul (js/birsag-ui.js).
 * Teljes funkcionalitással átveszi a meglévő bírságoló (birsag-program) felületét
 * (gyorsgombok, SVG KRESZ-jelzőtábla választó, kontextusfüggő kérdések, halmazati
 * pontszámító, Audit nézet), kiegészítve helyi kedvencekkel és az eljárási
 * kártyákra visszamutató kereszthivatkozásokkal.
 */
(function (root) {
  "use strict";

  var db = null;
  var appBridge = null;

  function maiDatumIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var nap = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + nap;
  }

  var state = {
    query: "",
    activeQuickId: "q_speed",
    onlyNonKresz: false,
    filterGroup: null,
    selectedOffenseKey: "14. § (1) d)",
    fromStopSign: false,
    korulmenyek: {
      elkovetes_ideje: maiDatumIso(),
      megengedett_sebesseg_kmh: 50,
      tullepes_kmh: 28,
      jarmuvezeto_ismert: true,
      ismetelt_6_honapon_belul: 0,
      rend_megzavarasa: false,
      konnyu_testi_sertes: false,
      buncselekmeny_gyanu: false,
      helyszin_tipus: "lakott_terulet",
      lejart_honap: 4,
      halmazatban: false,
      jarmu_kategoria: "gepi",
      alkohol_szint: "015_alatt",
      alkohol_mgl: 0.12
    },
    extraPointsText: "",
    auditMode: false,
    auditFilterChannel: "all",
    auditSearchQuery: ""
  };

  var QUICK_BUTTONS = [
    { id: "q_speed", label: "Sebességtúllépés", key: "14. § (1) d)", query: "14. § (1) d)" },
    { id: "q_phone", label: "Mobiltelefon", key: "3. § (2)", query: "3. § (2)" },
    { id: "q_belt", label: "Biztonsági öv", key: "48. § (4)", query: "48. § (4)" },
    { id: "q_red", label: "Piros lámpa", key: "9. § (4) d)", query: "9. § (4) d)" },
    { id: "q_zebra", label: "Gyalogátkelő", key: "43. § (1)", query: "43. §" },
    { id: "q_stop", label: "Megállni tilos", key: "15. § (1) a)", query: "15. § (1) a)" },
    { id: "q_drunk", label: "Ittas vezetés", key: "4. § (1) c)", query: "4. § (1) c)" },
    { id: "q_mot", label: "Lejárt műszaki", key: "5. § (1) c)", query: "5. § (1) c)" },
    { id: "q_kgfb", label: "KGFB hiánya", key: "b277", query: "kgfb" },
    {
      id: "q_roller",
      label: "🛴 Motoros roller (2027)",
      key: "b280",
      query: "",
      filterGroup: "roller"
    },
    {
      id: "q_szabs_kozrend",
      label: "Közrendvédelmi (Szabs. tv.)",
      key: "b248",
      query: "",
      filterGroup: "szabs_kozrend"
    },
    {
      id: "q_btk",
      label: "Btk. / Elhatárolás",
      key: "b264",
      query: "",
      filterGroup: "btk"
    },
    { id: "q_nonkresz", label: "Nem-KRESZ", key: "b225", query: "", onlyNonKresz: true }
  ];

  // KRESZ jelzőtáblák vizuális választója (vektoros SVG)
  var KRESZ_SIGN_TILES = [
    { id: "s_yield", kresz: "28. § (2) b)", label: "Elsőbbségadás kötelező", signType: "yield", text: "" },
    { id: "s_stop", kresz: "12. § (1) b)", label: "Állj! STOP (2 eset!)", signType: "stop", text: "STOP" },
    { id: "s_no_entry", kresz: "14. § (1) z)", label: "Behajtani tilos", signType: "no_entry", text: "" },
    { id: "s_mand_dir", kresz: "13. § (1) a)", label: "Kötelező haladási irány", signType: "mand_dir", text: "↑" },
    { id: "s_speed", kresz: "14. § (1) d)", label: "Sebességkorlátozás", signType: "prohib_text", text: "50" },
    { id: "s_overtake", kresz: "14. § (1) f)", label: "Előzni tilos", signType: "no_overtake", text: "" },
    { id: "s_no_turn", kresz: "14. § (1) b)", label: "Balra bekanyarodni tilos", signType: "no_turn", text: "↰" },
    { id: "s_no_uturn", kresz: "14. § (1) c)", label: "Megfordulni tilos", signType: "no_turn", text: "↶" },
    { id: "s_weight", kresz: "14. § (1) l)", label: "Súlykorlátozás", signType: "prohib_text", text: "7,5t" },
    { id: "s_both_ways", kresz: "14. § (1) n)", label: "Mindkét irányból tilos", signType: "both_ways", text: "" },
    { id: "s_no_truck", kresz: "14. § (1) r)", label: "Tehergépkocsival tilos", signType: "prohib_text", text: "TGK" },
    { id: "s_zone_p", kresz: "15. § (1) c)", label: "Korlátozott várakozási öv.", signType: "zone", text: "P" },
    { id: "s_zone_30", kresz: "14. § (1) z/1)", label: "Korlátozott sebességű öv.", signType: "zone", text: "30" },
    { id: "s_zone_tr", kresz: "14. § (1) z/2)", label: "Korlátozott forgalmú öv.", signType: "zone", text: "ZÓNA" },
    { id: "s_no_stop", kresz: "15. § (1) a)", label: "Megállni tilos", signType: "no_stopping", text: "" },
    { id: "s_no_park", kresz: "15. § (1) b)", label: "Várakozni tilos", signType: "no_parking", text: "" },
    { id: "s_dis_p", kresz: "17. § (1) e)", label: "Mozgáskorlátozott P", signType: "disabled_p", text: "P♿" },
    { id: "s_no_scooter", kresz: "14. § (1) v/1)", label: "Rollerrel tilos (2027)", signType: "no_scooter", text: "" },
    { id: "s_res_zone", kresz: "39/A. § (2)", label: "Lakó-pihenő övezet", signType: "residential", text: "20" }
  ];

  // Visszafelé mutató kapcsolatok a bírságoló tételeiből az eljárási/taktikai kártyákra
  function kapcsolodoEljarasiKartyak(row, res) {
    var linkek = [];
    if (!row && !res) return linkek;
    var id = row ? row.id : "";
    var kresz = row && row.kresz ? row.kresz : null;

    if ((kresz && kresz.szakasz === "4" && kresz.bekezdes === "1" && kresz.pont === "c") || id === "b266" || id === "b267") {
      linkek.push({ tipus: "kartya", id: "int-09-ittas-vezetes", cimke: "Ittas/bódult vezetés protokoll" });
      linkek.push({ tipus: "dontes", id: "wiz-ittas-vezetes", cimke: "Ittas vezetés döntési segéd" });
    }
    if (id === "b280" || id === "b281" || id === "b282" || id === "b283") {
      linkek.push({ tipus: "kartya", id: "int-14-motoros-roller", cimke: "Motoros rollerek ellenőrzése (682/2026.)" });
      linkek.push({ tipus: "dontes", id: "wiz-motoros-roller", cimke: "Motoros roller döntési segéd" });
    }
    if (id === "b003" || id === "b270" || id === "b277" || id === "b027" || (kresz && kresz.szakasz === "5" && kresz.bekezdes === "1" && (kresz.pont === "c" || kresz.pont === "f"))) {
      linkek.push({ tipus: "kartya", id: "int-08-kozlekedes-okmany", cimke: "Okmány- és rendszámelvétel (326/2011.)" });
    }
    if (id === "b263") {
      linkek.push({ tipus: "kartya", id: "int-04-igazoltatas", cimke: "Igazoltatás és megtagadás szabályai" });
    }
    if (id === "b261") {
      linkek.push({ tipus: "kartya", id: "int-05-atvizsgalas-kkve", cimke: "Átvizsgálás és KKVE szabályok" });
    }
    if (id === "b245") {
      linkek.push({ tipus: "kartya", id: "int-06-maganlakas", cimke: "Belépés magánlakásba (Rtv. 39. §)" });
    }
    if (id === "b246") {
      linkek.push({ tipus: "kartya", id: "int-11-hketv-bizt-iskola", cimke: "72 órás távoltartás (Hketv.)" });
    }
    if (id === "b273") {
      linkek.push({ tipus: "kartya", id: "int-12-kenyszerito-eszkozok", cimke: "Kényszerítő eszközök (Rtv. VI. fej.)" });
    }
    if (res && res.termeszet === "buncselekmeny_gyanu") {
      linkek.push({ tipus: "kartya", id: "int-10-elfogas-eloallitas", cimke: "Elfogás vs. Előállítás (Rtv. 33. §)" });
    } else if (res && res.termeszet === "szabalysertes") {
      linkek.push({ tipus: "kartya", id: "int-13-birsag-korrupcio-btk", cimke: "Helyszíni bírság aláírás / Btk. határok" });
    }
    return linkek;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatFt(num) {
    if (num === null || num === undefined) return "";
    var s = String(Math.trunc(Number(num)));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " Ft";
  }

  function formatNatureLabel(termeszet) {
    if (termeszet === "szabalysertes") return { text: "Szabálysértés", cls: "nature-szabalysertes" };
    if (termeszet === "kozigazgatasi") return { text: "Közigazgatási bírság", cls: "nature-kozigazgatasi" };
    if (termeszet === "buncselekmeny_gyanu") return { text: "Bűncselekmény gyanúja – STOP", cls: "nature-buncselekmeny" };
    return { text: "Nincs adat / Nem bírságolható", cls: "nature-nincs" };
  }

  function formatUtNev(u) {
    var raw = (u && (u.nev || u.csatorna)) || "Eljárási út";
    var map = {
      helyszini_birsag: "Helyszíni bírság",
      szabalysertesi_eljaras: "Szabálysértési pénzbírság",
      szabalysertesi_penzbirsag: "Szabálysértési pénzbírság",
      kozigazgatasi_birsag_jarmuvezeto: "Közigazgatási bírság (járművezető – C1)",
      kozigazgatasi_birsag_uzemelteto: "Közigazgatási bírság (üzemben tartó – C2)",
      kozigazgatasi_birsag_uzembentarto: "Közigazgatási bírság (üzemben tartó – C2)",
      buntetoeljaras: "Büntetőeljárás (Btk.)"
    };
    return map[raw] || raw;
  }

  function formatOsszeg(osszeg) {
    if (!osszeg) return "—";
    if (osszeg.fix !== null && osszeg.fix !== undefined) {
      return formatFt(osszeg.fix) + " (fix)";
    }
    if (osszeg.min !== null && osszeg.min !== undefined && osszeg.max !== null && osszeg.max !== undefined) {
      return formatFt(osszeg.min) + " – " + formatFt(osszeg.max);
    }
    if (osszeg.megjegyzes) {
      return osszeg.megjegyzes;
    }
    return "Jogszabály szerint";
  }

  function renderKreszSignSvg(signType, text) {
    var t = escapeHtml(text || "");
    if (signType === "yield") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="4,8 44,8 24,43" fill="#ffffff" stroke="#dc2626" stroke-width="5" stroke-linejoin="round"/></svg>';
    }
    if (signType === "stop") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="15,3 33,3 45,15 45,33 33,45 15,45 3,33 3,15" fill="#dc2626" stroke="#ffffff" stroke-width="2.5"/><text x="24" y="29" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="900" font-family="sans-serif">STOP</text></svg>';
    }
    if (signType === "no_entry") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#dc2626" stroke="#ffffff" stroke-width="2"/><rect x="9" y="20" width="30" height="8" rx="1.5" fill="#ffffff"/></svg>';
    }
    if (signType === "mand_dir") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#1d4ed8" stroke="#ffffff" stroke-width="2"/><text x="24" y="31" text-anchor="middle" fill="#ffffff" font-size="22" font-weight="900">' + (t || "↑") + "</text></svg>";
    }
    if (signType === "both_ways") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#ffffff" stroke="#dc2626" stroke-width="5.5"/></svg>';
    }
    if (signType === "no_overtake") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#ffffff" stroke="#dc2626" stroke-width="5"/><rect x="11" y="20" width="11" height="9" rx="2" fill="#dc2626"/><rect x="26" y="20" width="11" height="9" rx="2" fill="#0f172a"/></svg>';
    }
    if (signType === "no_turn") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#ffffff" stroke="#dc2626" stroke-width="5"/><text x="24" y="31" text-anchor="middle" fill="#0f172a" font-size="20" font-weight="900">' + (t || "↰") + '</text><line x1="11" y1="11" x2="37" y2="37" stroke="#dc2626" stroke-width="4"/></svg>';
    }
    if (signType === "no_stopping") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#1d4ed8" stroke="#dc2626" stroke-width="5"/><line x1="11" y1="11" x2="37" y2="37" stroke="#dc2626" stroke-width="4.5"/><line x1="37" y1="11" x2="11" y2="37" stroke="#dc2626" stroke-width="4.5"/></svg>';
    }
    if (signType === "no_parking") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#1d4ed8" stroke="#dc2626" stroke-width="5"/><line x1="11" y1="11" x2="37" y2="37" stroke="#dc2626" stroke-width="4.5"/></svg>';
    }
    if (signType === "zone") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><circle cx="24" cy="21" r="12" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/><text x="24" y="25" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="900">' + t + '</text><text x="24" y="41" text-anchor="middle" fill="#0f172a" font-size="7.5" font-weight="800">ZÓNA</text></svg>';
    }
    if (signType === "no_scooter") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#ffffff" stroke="#dc2626" stroke-width="5"/><circle cx="16" cy="32" r="3" fill="#0f172a"/><circle cx="32" cy="32" r="3" fill="#0f172a"/><path d="M16 32 L29 32 L26 17 L22 17" fill="none" stroke="#0f172a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    if (signType === "disabled_p") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="5" fill="#1d4ed8" stroke="#ffffff" stroke-width="2"/><text x="24" y="30" text-anchor="middle" fill="#ffffff" font-size="15" font-weight="900">' + (t || "P♿") + "</text></svg>";
    }
    if (signType === "residential") {
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="3" y="6" width="42" height="36" rx="4" fill="#1d4ed8" stroke="#ffffff" stroke-width="2"/><text x="24" y="23" text-anchor="middle" fill="#ffffff" font-size="8.5" font-weight="800">LAKÓ-PIHENŐ</text><text x="24" y="35" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="900">20 km/h</text></svg>';
    }
    var fSize = t.length > 3 ? "10.5" : "13.5";
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#ffffff" stroke="#dc2626" stroke-width="5"/><text x="24" y="29" text-anchor="middle" fill="#0f172a" font-size="' + fSize + '" font-weight="900" font-family="sans-serif">' + t + "</text></svg>";
  }

  function getSignHtmlForOffense(row, keyStr) {
    var k = row && row.kresz ? row.kresz : null;
    if (!k) {
      var parsed = root.BirsagEngine.parseKreszKey(keyStr || "");
      if (parsed) k = { szakasz: parsed[0], bekezdes: parsed[1], pont: parsed[2] };
    }
    if (!k) return "";
    var sz = k.szakasz;
    var bek = k.bekezdes;
    var pt = k.pont;

    if (sz === "12" && bek === "1" && pt === "b") return renderKreszSignSvg("stop", "STOP");
    if (sz === "28" && bek === "2" && pt === "b") {
      return state.fromStopSign ? renderKreszSignSvg("stop", "STOP") : renderKreszSignSvg("yield", "");
    }
    if (sz === "39" && bek === "3" && pt === "h") return renderKreszSignSvg("stop", "STOP");
    if (sz === "13" && bek === "1") {
      if (pt === "b") return renderKreszSignSvg("mand_dir", "↘");
      if (pt === "c") return renderKreszSignSvg("mand_dir", "↻");
      return renderKreszSignSvg("mand_dir", "↑");
    }
    if (sz === "14" && bek === "1") {
      if (pt === "a") return renderKreszSignSvg("no_turn", "↱");
      if (pt === "b") return renderKreszSignSvg("no_turn", "↰");
      if (pt === "c") return renderKreszSignSvg("no_turn", "↶");
      if (pt === "d") return renderKreszSignSvg("prohib_text", String(state.korulmenyek.megengedett_sebesseg_kmh || 50));
      if (pt === "f" || pt === "g") return renderKreszSignSvg("no_overtake", "");
      if (pt === "h") return renderKreszSignSvg("prohib_text", "VÁM");
      if (pt === "n") return renderKreszSignSvg("both_ways", "");
      if (pt === "r") return renderKreszSignSvg("prohib_text", "TGK");
      if (pt === "v/1") return renderKreszSignSvg("no_scooter", "");
      if (pt === "i" || pt === "j" || pt === "k" || pt === "l" || pt === "m") return renderKreszSignSvg("prohib_text", "t/m");
      if (pt === "z") return renderKreszSignSvg("no_entry", "");
      if (pt === "z/1") return renderKreszSignSvg("zone", "30");
      if (pt === "z/2") return renderKreszSignSvg("zone", "ZÓNA");
      return renderKreszSignSvg("both_ways", "");
    }
    if (sz === "15") {
      if (bek === "1" && pt === "a") return renderKreszSignSvg("no_stopping", "");
      if (bek === "1" && pt === "c") return renderKreszSignSvg("zone", "P");
      return renderKreszSignSvg("no_parking", "");
    }
    if (sz === "17" && bek === "1" && pt === "e") return renderKreszSignSvg("disabled_p", "P♿");
    if (sz === "26") return renderKreszSignSvg("prohib_text", String(state.korulmenyek.megengedett_sebesseg_kmh || 50));
    if (sz === "34") return renderKreszSignSvg("no_overtake", "");
    if (sz === "54/A" || sz === "54/B" || sz === "54/C") return renderKreszSignSvg("no_scooter", "");
    if (sz === "39/A") return renderKreszSignSvg("residential", "20");
    return "";
  }

  function formatRowKreszKey(row) {
    if (!row || !row.kresz) return row ? row.id : "";
    var s = row.kresz.szakasz + ". §";
    if (row.kresz.bekezdes) s += " (" + row.kresz.bekezdes + ")";
    if (row.kresz.pont) s += " " + row.kresz.pont + ")";
    return s;
  }

  function getSelectedRowInfo() {
    var key = state.selectedOffenseKey || state.query;
    if (db.fines_by_id[key]) return db.fines_by_id[key];
    var kt = root.BirsagEngine.parseKreszKey(key);
    if (kt) {
      var matches = root.BirsagEngine.searchOffenses(key, { limit: 5 }, db);
      if (matches.length > 0) return matches[0];
    }
    return null;
  }

  function detectSpecialGroup(row, keyStr) {
    var k = String(keyStr || "");
    if (row) {
      if (
        (row.kresz &&
          ((row.kresz.szakasz === "26" && (row.kresz.bekezdes === "1" || row.kresz.bekezdes === "2")) ||
            (row.kresz.szakasz === "14" && row.kresz.bekezdes === "1" && row.kresz.pont === "d"))) ||
        (row.csoport && row.csoport.indexOf("14. § (1) d)") !== -1)
      ) return "speeding";
      if (row.kresz && row.kresz.szakasz === "48" && row.kresz.bekezdes === "4") return "seatbelt_48_4";
      if (row.kresz && row.kresz.szakasz === "5" && row.kresz.bekezdes === "1" && row.kresz.pont === "c") return "expired_mot_5_1_c";
      if (row.kresz && row.kresz.szakasz === "33" && row.kresz.bekezdes === "2") return "turnaround_33_2";
      if (row.kresz && row.kresz.szakasz === "25" && row.kresz.bekezdes === "1") return "halmazat_25_1";
      if ((row.kresz && row.kresz.szakasz === "4" && row.kresz.bekezdes === "1" && row.kresz.pont === "c") || row.id === "b007" || row.id === "b266") return "drunk_4_1_c";
      if (row.id === "b038" || row.id === "b129" || row.id === "b175") return "stop_sign_elhatarolas";
      if (row.id === "b278") return "rend_megzavarasa_219";
    }
    if (/12\.\s*§\s*\(1\)\s*b|28\.\s*§\s*\(2\)\s*b|39\.\s*§\s*\(3\)\s*h/i.test(k)) return "stop_sign_elhatarolas";
    if (/26\.\s*§|14\.\s*§\s*\(1\)\s*d/i.test(k)) return "speeding";
    if (/48\.\s*§\s*\(4\)/i.test(k)) return "seatbelt_48_4";
    if (/5\.\s*§\s*\(1\)\s*c/i.test(k)) return "expired_mot_5_1_c";
    if (/33\.\s*§\s*\(2\)/i.test(k)) return "turnaround_33_2";
    if (/25\.\s*§\s*\(1\)/i.test(k)) return "halmazat_25_1";
    if (/4\.\s*§\s*\(1\)\s*c/i.test(k)) return "drunk_4_1_c";
    return "standard";
  }

  function renderSegBtn(field, val, label, isActive, isDanger) {
    var cls = "seg-btn";
    if (isActive) cls += isDanger ? " danger-active" : " active";
    return '<button type="button" class="' + cls + '" data-field="' + escapeHtml(field) + '" data-val="' + escapeHtml(String(val)) + '">' + escapeHtml(label) + "</button>";
  }

  function renderQuickButtons() {
    var wrap = document.getElementById("quick-chips-container");
    if (!wrap) return;
    var html = "";
    for (var i = 0; i < QUICK_BUTTONS.length; i++) {
      var qb = QUICK_BUTTONS[i];
      var cls = state.activeQuickId === qb.id ? "chip-btn active" : "chip-btn";
      html += '<button type="button" class="' + cls + '" data-quick-id="' + escapeHtml(qb.id) + '">' + escapeHtml(qb.label) + "</button>";
    }
    wrap.innerHTML = html;
    var btns = wrap.querySelectorAll("button[data-quick-id]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (ev) {
        selectQuickButton(ev.currentTarget.getAttribute("data-quick-id"));
      });
    }
  }

  function selectQuickButton(qid) {
    for (var i = 0; i < QUICK_BUTTONS.length; i++) {
      var qb = QUICK_BUTTONS[i];
      if (qb.id === qid) {
        state.activeQuickId = qb.id;
        state.onlyNonKresz = Boolean(qb.onlyNonKresz);
        state.filterGroup = qb.filterGroup || null;
        state.fromStopSign = false;
        state.query = qb.query;
        state.selectedOffenseKey = qb.key;
        var inputEl = document.getElementById("birsag-search-input");
        if (inputEl) inputEl.value = state.query;
        break;
      }
    }
    renderAll();
  }

  function renderSignPicker() {
    var gridEl = document.getElementById("sign-picker-grid");
    if (!gridEl) return;
    var html = "";
    for (var i = 0; i < KRESZ_SIGN_TILES.length; i++) {
      var tile = KRESZ_SIGN_TILES[i];
      var isAct =
        state.selectedOffenseKey === tile.kresz ||
        state.query === tile.kresz ||
        (tile.id === "s_stop" && state.fromStopSign && (state.selectedOffenseKey === "b038" || state.selectedOffenseKey === "b129" || state.selectedOffenseKey === "b175"));
      html +=
        '<button type="button" class="sign-tile-btn' + (isAct ? " active" : "") + '" data-sign-id="' + escapeHtml(tile.id) + '" data-sign-kresz="' + escapeHtml(tile.kresz) + '">' +
        '<span class="sign-tile-icon">' + renderKreszSignSvg(tile.signType, tile.text) + "</span>" +
        '<span class="sign-tile-ref">' + escapeHtml(tile.kresz) + "</span>" +
        '<span class="sign-tile-label">' + escapeHtml(tile.label) + "</span>" +
        "</button>";
    }
    gridEl.innerHTML = html;
    var btns = gridEl.querySelectorAll("button[data-sign-kresz]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (ev) {
        var kreszRef = ev.currentTarget.getAttribute("data-sign-kresz");
        var signId = ev.currentTarget.getAttribute("data-sign-id");
        state.activeQuickId = null;
        state.onlyNonKresz = false;
        state.filterGroup = null;
        state.fromStopSign = signId === "s_stop";
        state.query = kreszRef;
        state.selectedOffenseKey = kreszRef;
        var inputEl = document.getElementById("birsag-search-input");
        if (inputEl) inputEl.value = kreszRef;
        renderAll();
      });
    }
  }

  // STOP-tábla (és elsőbbségadás) elhatárolási választó: b038 <-> b129 <-> b175
  function switchStopOffense(targetRowId) {
    var targetRow = db && db.fines_by_id ? db.fines_by_id[targetRowId] : null;
    if (!targetRow) return;
    state.activeQuickId = null;
    state.onlyNonKresz = false;
    state.filterGroup = null;
    state.fromStopSign = true;
    state.selectedOffenseKey = targetRowId;
    var formattedRef = formatRowKreszKey(targetRow);
    state.query = formattedRef;
    var inputEl = document.getElementById("birsag-search-input");
    if (inputEl) inputEl.value = formattedRef;
    renderAll();
  }

  function renderStopDecisionCallout(rowId) {
    var isB038 = rowId === "b038";
    var isB129 = rowId === "b129";
    var isB175 = rowId === "b175";
    var titleText = isB175
      ? "⚠️ STOP-tábla elhatárolás: Vasúti átjáró vs. útkereszteződés"
      : isB129 && !state.fromStopSign
      ? "⚠️ STOP / Elsőbbségadás elhatárolás – sérült elsőbbségi jog?"
      : "⚠️ FIGYELEM: STOP-táblánál 2 szabálysértési opció van!";
    var descText = isB038
      ? "Jelenleg az enyhébb eset van kiválasztva (csak nem állt meg, 0 pont). Ha volt keresztirányú forgalom és ELSŐBBSÉGI JOG SÉRÜLT, válts a másik opcióra!"
      : isB129
      ? "Jelenleg az elsőbbségsértés van kiválasztva (FIX 32 500 Ft, 6 pont). Ha csak nem állt meg a STOP-vonalnál és nem volt keresztirányú forgalom, az enyhébb eset irányadó!"
      : "Jelenleg a vasúti átjáró előtti STOP-tábla van kiválasztva (közig. 50 000 Ft, 8 pont). Sima útkereszteződésben az alábbi 2 szabálysértés közül válassz!";

    return (
      '<div class="stop-decision-callout" role="region" aria-label="STOP-tábla elhatárolási figyelmeztetés">' +
      '<div class="stop-decision-title">' + escapeHtml(titleText) + "</div>" +
      '<p class="stop-decision-desc">' + escapeHtml(descText) + "</p>" +
      '<div class="stop-option-grid">' +
      '<button type="button" class="stop-opt-btn' + (isB038 ? " active" : "") + '" data-switch-stop="b038" aria-pressed="' + (isB038 ? "true" : "false") + '">' +
      '<span class="stop-opt-title">1. Nem sérült elsőbbségi jog</span>' +
      '<span class="stop-opt-sub">Csak nem állt meg a STOP-vonalnál</span>' +
      '<span class="stop-opt-meta">KRESZ 12. § (1) b) • Szabs. tv. 224. § • 6 500–65 000 Ft • 0 pont</span>' +
      "</button>" +
      '<button type="button" class="stop-opt-btn danger-opt' + (isB129 ? " active" : "") + '" data-switch-stop="b129" aria-pressed="' + (isB129 ? "true" : "false") + '">' +
      '<span class="stop-opt-title">2. SÉRÜLT elsőbbségi jog!</span>' +
      '<span class="stop-opt-sub">Keresztirányú járműnek nem adott elsőbbséget</span>' +
      '<span class="stop-opt-meta">KRESZ 28. § (2) b) • Szabs. tv. 218. § • FIX 32 500 Ft • 6 pont (1002)</span>' +
      "</button>" +
      "</div>" +
      '<button type="button" class="stop-rail-btn' + (isB175 ? " active" : "") + '" data-switch-stop="b175" aria-pressed="' + (isB175 ? "true" : "false") + '">' +
      "🚆 Vasúti átjáró előtti STOP-tábla? → KRESZ 39. § (3) h) • Közig. 50 000 Ft • 8 pont (17)" +
      "</button>" +
      "</div>"
    );
  }

  function renderOffenseList() {
    var listEl = document.getElementById("offense-list");
    var countEl = document.getElementById("results-count");
    if (!listEl) return;

    var matches;
    if (state.filterGroup === "szabs_kozrend" && !state.query.trim()) {
      matches = db.fines_rows.filter(function (r) {
        return r.csoport === "Szabs. tv. (Közrendvédelmi / vagyon elleni)";
      });
    } else if (state.filterGroup === "roller" && !state.query.trim()) {
      matches = db.fines_rows.filter(function (r) {
        return r.csoport === "Motoros roller (682/2026. Korm. r.)" || r.id === "b277" || r.id === "b003";
      });
    } else if (state.filterGroup === "btk" && !state.query.trim()) {
      matches = db.fines_rows.filter(function (r) {
        return r.csatorna === "buncselekmeny";
      });
    } else if (state.onlyNonKresz && !state.query.trim()) {
      matches = root.BirsagEngine.listNonKreszOffenses(db);
    } else {
      matches = root.BirsagEngine.searchOffenses(
        state.query,
        { only_non_kresz: state.onlyNonKresz, limit: 35 },
        db
      );
    }

    if (countEl) {
      if (state.filterGroup === "szabs_kozrend" && !state.query.trim()) {
        countEl.textContent = "Közrendvédelmi / vagyon elleni Szabs. tv. tényállások: " + matches.length + " db";
      } else if (state.filterGroup === "roller" && !state.query.trim()) {
        countEl.textContent = "Motoros roller tételek (682/2026. + KGFB / Jogsi): " + matches.length + " db";
      } else if (state.filterGroup === "btk" && !state.query.trim()) {
        countEl.textContent = "Btk. bűncselekményi tényállások és elhatárolások: " + matches.length + " db";
      } else if (state.onlyNonKresz && !state.query.trim()) {
        countEl.textContent = "Nem-KRESZ tételek: " + matches.length + " db";
      } else if (!state.query.trim()) {
        countEl.textContent = "Gyakori / első " + matches.length + " tétel (összesen " + db.fines_rows.length + " sor):";
      } else {
        countEl.textContent = "Találatok száma: " + matches.length + " db";
      }
    }

    if (matches.length === 0) {
      listEl.innerHTML =
        '<div style="font-size:0.84rem;color:var(--text-muted);padding:6px;">Nincs találat a táblázatban erre: <strong>' +
        escapeHtml(state.query) +
        "</strong></div>";
      return;
    }

    var html = "";
    for (var i = 0; i < matches.length; i++) {
      var r = matches[i];
      var isSelected =
        state.selectedOffenseKey === r.id ||
        (r.kresz && formatRowKreszKey(r) === state.selectedOffenseKey);
      html +=
        '<button type="button" class="offense-item-btn' + (isSelected ? " selected" : "") + '" data-row-id="' + escapeHtml(r.id) + '">' +
        '<div class="offense-item-top">' +
        '<span class="offense-law-ref">' + escapeHtml(r.jogforras) + "</span>" +
        '<span class="offense-id-tag">#' + escapeHtml(r.id) + "</span>" +
        "</div>" +
        '<div class="offense-title">' + escapeHtml(r.tenyallas) + "</div>" +
        "</button>";
    }
    listEl.innerHTML = html;

    var itemBtns = listEl.querySelectorAll("button[data-row-id]");
    for (var j = 0; j < itemBtns.length; j++) {
      itemBtns[j].addEventListener("click", function (ev) {
        state.selectedOffenseKey = ev.currentTarget.getAttribute("data-row-id");
        renderOffenseList();
        renderContextualQuestions(false);
        renderResultCard();
      });
    }
  }

  function renderContextualQuestions(preserveOpenState) {
    var container = document.getElementById("contextual-questions-body");
    var detailsEl = document.getElementById("questions-details");
    var badgeEl = document.getElementById("questions-status-badge");
    if (!container) return;

    var row = getSelectedRowInfo();
    var special = detectSpecialGroup(row, state.selectedOffenseKey);
    var kor = state.korulmenyek;
    var isCritical = special !== "standard";
    var hasActiveModifier =
      kor.ismetelt_6_honapon_belul > 0 ||
      kor.rend_megzavarasa === true ||
      kor.buncselekmeny_gyanu === true ||
      kor.jarmuvezeto_ismert === false;

    if (detailsEl) {
      if (!preserveOpenState) detailsEl.open = Boolean(isCritical || hasActiveModifier);
      detailsEl.classList.toggle("critical-open", isCritical);
    }

    if (badgeEl) {
      if (isCritical) {
        badgeEl.textContent = "Kritikus kérdés – nyitva";
        badgeEl.className = "questions-badge critical";
      } else if (hasActiveModifier) {
        badgeEl.textContent = "Módosított körülmény";
        badgeEl.className = "questions-badge critical";
      } else {
        badgeEl.textContent = "Alapértelmezett – lenyitható";
        badgeEl.className = "questions-badge";
      }
    }

    var html = "";
    if (special === "speeding") {
      var measuredSpd = (kor.megengedett_sebesseg_kmh || 50) + (kor.tullepes_kmh || 0);
      html +=
        '<div class="field-group"><label class="field-label">Megengedett sebesség a szakaszon (km/h):</label><div class="seg-group">' +
        renderSegBtn("megengedett_sebesseg_kmh", 30, "30 km/h", kor.megengedett_sebesseg_kmh === 30) +
        renderSegBtn("megengedett_sebesseg_kmh", 50, "50 km/h (≤50)", kor.megengedett_sebesseg_kmh === 50) +
        renderSegBtn("megengedett_sebesseg_kmh", 90, "90 km/h (50–100)", kor.megengedett_sebesseg_kmh === 90) +
        renderSegBtn("megengedett_sebesseg_kmh", 130, "130 km/h (>100)", kor.megengedett_sebesseg_kmh === 130) +
        '</div></div><div class="field-group"><div class="speed-calc-grid">' +
        '<div><label class="field-label" for="input-mert-sebesseg">Mért sebesség (km/h):</label><input id="input-mert-sebesseg" type="number" min="1" max="350" class="field-input" value="' + escapeHtml(measuredSpd) + '"></div>' +
        '<div><label class="field-label" for="input-tullepes">Túllépés (+km/h):</label><input id="input-tullepes" type="number" min="1" max="250" class="field-input" value="' + escapeHtml(kor.tullepes_kmh) + '"></div>' +
        '</div><div class="seg-group" style="margin-top:6px;">' +
        renderSegBtn("tullepes_kmh", 12, "+12 km/h (küszöb alatt)", kor.tullepes_kmh === 12) +
        renderSegBtn("tullepes_kmh", 20, "+20 km/h", kor.tullepes_kmh === 20) +
        renderSegBtn("tullepes_kmh", 28, "+28 km/h", kor.tullepes_kmh === 28) +
        renderSegBtn("tullepes_kmh", 45, "+45 km/h", kor.tullepes_kmh === 45) +
        "</div></div>";
    } else if (special === "drunk_4_1_c") {
      var mglVal = kor.alkohol_mgl !== null && kor.alkohol_mgl !== undefined ? Number(kor.alkohol_mgl) : 0.12;
      var glApprox = (mglVal * 2).toFixed(2).replace(".", ",");
      html +=
        '<div class="field-group"><label class="field-label">Jármű kategóriája (ittas vezetésnél):</label><div class="seg-group">' +
        renderSegBtn("jarmu_kategoria", "gepi", "Gépi jármű", kor.jarmu_kategoria === "gepi") +
        renderSegBtn("jarmu_kategoria", "kerekpar", "Kerékpár (4. § (1) b))", kor.jarmu_kategoria === "kerekpar") +
        renderSegBtn("jarmu_kategoria", "nem_gepi_mellekut", "Nem gépi (mellékút)", kor.jarmu_kategoria === "nem_gepi_mellekut") +
        renderSegBtn("jarmu_kategoria", "nem_gepi_fout", "Nem gépi (főút)", kor.jarmu_kategoria === "nem_gepi_fout") +
        '</div></div><div class="field-group"><label class="field-label" for="input-alkohol-mgl">Szondaérték – légalkohol (mg/l):</label>' +
        '<input id="input-alkohol-mgl" type="number" step="0.01" min="0.01" max="3.00" class="field-input" value="' + escapeHtml(mglVal.toFixed(2)) + '">' +
        '<div id="alcohol-calc-hint" class="alcohol-calc-hint">Becsült véralkohol: ≈ ' + escapeHtml(glApprox) + ' g/l (1 mg/l ≈ 2 g/l)</div>' +
        '<div class="seg-group" style="margin-top:6px;">' +
        renderSegBtn("alkohol_szint", "015_alatt", "≤ 0,15 mg/l", mglVal <= 0.15) +
        renderSegBtn("alkohol_szint", "015_025_kozott", "0,16–0,25 mg/l", mglVal > 0.15 && mglVal <= 0.25) +
        renderSegBtn("alkohol_szint", "025_felett", "> 0,25 mg/l (Btk.!)", mglVal > 0.25, true) +
        "</div></div>";
    } else if (special === "seatbelt_48_4") {
      html +=
        '<div class="field-group"><label class="field-label">Hol történt a biztonsági öv elmulasztása?</label><div class="seg-group">' +
        renderSegBtn("helyszin_tipus", "lakott_terulet", "Lakott területen (20e / 3p)", kor.helyszin_tipus === "lakott_terulet") +
        renderSegBtn("helyszin_tipus", "lakott_teruleten_kivul", "Lakott ter. kívül (30e / 3p)", kor.helyszin_tipus === "lakott_teruleten_kivul") +
        renderSegBtn("helyszin_tipus", "autout_autopalya", "Autóút / Autópálya (40e / 5p)", kor.helyszin_tipus === "autout_autopalya") +
        "</div></div>";
    } else if (special === "expired_mot_5_1_c") {
      html +=
        '<div class="field-group"><label class="field-label" for="input-lejart-honap">Műszaki érvényesség lejárta (hónap):</label>' +
        '<input id="input-lejart-honap" type="number" min="1" max="120" class="field-input" value="' + escapeHtml(kor.lejart_honap) + '">' +
        '<div class="seg-group" style="margin-top:6px;">' +
        renderSegBtn("lejart_honap", 4, "3–6 hónap (4 hó)", kor.lejart_honap === 4) +
        renderSegBtn("lejart_honap", 8, "6–12 hónap (8 hó)", kor.lejart_honap === 8) +
        renderSegBtn("lejart_honap", 14, ">12 hónap (14 hó)", kor.lejart_honap === 14) +
        "</div></div>";
    } else if (special === "turnaround_33_2") {
      html +=
        '<div class="field-group"><label class="field-label">Megfordulás / hátramenet helyszíne (33. § (2)):</label><div class="seg-group">' +
        renderSegBtn("helyszin_tipus", "autopalya", "Autópálya / Autóút", kor.helyszin_tipus === "autopalya") +
        renderSegBtn("helyszin_tipus", "egyiranyu_ut", "Egyirányú út / Körforgalom", kor.helyszin_tipus === "egyiranyu_ut") +
        renderSegBtn("helyszin_tipus", "vasuti_atjaro", "Vasúti átjáró / Alagút / Híd", kor.helyszin_tipus === "vasuti_atjaro") +
        "</div></div>";
    } else if (special === "halmazat_25_1") {
      html +=
        '<div class="field-group"><label class="field-label">Más szabályszegéssel halmazatban állapítják meg?</label><div class="seg-group">' +
        renderSegBtn("halmazatban", false, "Önállóan (0 pont)", !kor.halmazatban) +
        renderSegBtn("halmazatban", true, "Halmazatban (1 pont – 1514)", Boolean(kor.halmazatban)) +
        "</div></div>";
    } else if (special === "stop_sign_elhatarolas") {
      var activeStopId = row ? row.id : "b038";
      html +=
        '<div class="field-group"><label class="field-label">STOP-tábla – sérült elsőbbségi jog? (2 különböző szabálysértés!):</label><div class="seg-group">' +
        '<button type="button" class="seg-btn' + (activeStopId === "b038" ? " active" : "") + '" data-switch-stop="b038">Nem sérült (12. § (1) b) – 0 pont)</button>' +
        '<button type="button" class="seg-btn' + (activeStopId === "b129" ? " danger-active" : "") + '" data-switch-stop="b129">IGEN – Sérült (28. § (2) b) – FIX 32 500 Ft / 6 pont)</button>' +
        '<button type="button" class="seg-btn' + (activeStopId === "b175" ? " danger-active" : "") + '" data-switch-stop="b175">Vasúti átjárónál (39. § (3) h) – 50 000 Ft / 8 pont)</button>' +
        "</div></div>";
    } else if (special === "rend_megzavarasa_219") {
      html +=
        '<div class="field-group"><label class="field-label">Könnyű testi sértés (8 napon belül gyógyuló) bekövetkezett?</label><div class="seg-group">' +
        renderSegBtn("konnyu_testi_sertes", false, "Nem – Gondatlan veszélyeztetés (1201 – 5 pont)", !kor.konnyu_testi_sertes) +
        renderSegBtn("konnyu_testi_sertes", true, "Igen – Könnyű testi sértés (1202 – 6 pont)", Boolean(kor.konnyu_testi_sertes), true) +
        "</div></div>";
    }

    html +=
      '<div class="field-group"><label class="field-label">Járművezető személye a helyszínen ismert?</label><div class="seg-group">' +
      renderSegBtn("jarmuvezeto_ismert", true, "Igen (helyszíni / C1)", Boolean(kor.jarmuvezeto_ismert)) +
      renderSegBtn("jarmuvezeto_ismert", false, "Nem (távollét / C2)", !kor.jarmuvezeto_ismert) +
      '</div></div><div class="field-group"><label class="field-label">Ismételt elkövetés 6 hónapon belül (Szabs. tv. 99. § (2), (7)):</label><div class="seg-group">' +
      renderSegBtn("ismetelt_6_honapon_belul", 0, "0 (nincs)", kor.ismetelt_6_honapon_belul === 0) +
      renderSegBtn("ismetelt_6_honapon_belul", 1, "1 előzmény (2× FIX)", kor.ismetelt_6_honapon_belul === 1) +
      renderSegBtn("ismetelt_6_honapon_belul", 2, "2+ előzmény (3× FIX, max. 90e Ft)", kor.ismetelt_6_honapon_belul >= 2) +
      '</div></div><div class="field-group"><label class="field-label">Baleset / közlekedés rendjének megzavarása (Szabs. tv. 219. §):</label><div class="seg-group">' +
      renderSegBtn("rend_megzavarasa", false, "Nem", !kor.rend_megzavarasa) +
      renderSegBtn("rend_megzavarasa", true, "Igen (Baleset / Veszély)", Boolean(kor.rend_megzavarasa)) +
      "</div></div>";

    if (kor.rend_megzavarasa) {
      html +=
        '<div class="field-group"><label class="field-label">Könnyű testi sértés (8 napon belül gyógyuló) bekövetkezett?</label><div class="seg-group">' +
        renderSegBtn("konnyu_testi_sertes", false, "Nem (csak anyagi kár)", !kor.konnyu_testi_sertes) +
        renderSegBtn("konnyu_testi_sertes", true, "Igen (Könnyű testi sértés)", Boolean(kor.konnyu_testi_sertes), true) +
        "</div></div>";
    }

    html +=
      '<div class="field-group"><label class="field-label">Bűncselekmény gyanúja fennáll?</label><div class="seg-group">' +
      renderSegBtn("buncselekmeny_gyanu", false, "Nem", !kor.buncselekmeny_gyanu) +
      renderSegBtn("buncselekmeny_gyanu", true, "IGEN – Bűncselekmény gyanúja", Boolean(kor.buncselekmeny_gyanu), true) +
      '</div></div><div class="field-group"><label class="field-label" for="input-elkovetes-datuma">Elkövetés ideje (időbeli hatály):</label>' +
      '<input id="input-elkovetes-datuma" type="date" class="field-input" value="' + escapeHtml(kor.elkovetes_ideje) + '"></div>';

    container.innerHTML = html;

    var stopQBtns = container.querySelectorAll("button[data-switch-stop]");
    for (var sq = 0; sq < stopQBtns.length; sq++) {
      stopQBtns[sq].addEventListener("click", function (ev) {
        switchStopOffense(ev.currentTarget.getAttribute("data-switch-stop"));
      });
    }

    var segBtns = container.querySelectorAll("button[data-field]");
    for (var i = 0; i < segBtns.length; i++) {
      segBtns[i].addEventListener("click", function (ev) {
        var btn = ev.currentTarget;
        var field = btn.getAttribute("data-field");
        var rawVal = btn.getAttribute("data-val");
        var parsedVal = rawVal;
        if (rawVal === "true") parsedVal = true;
        else if (rawVal === "false") parsedVal = false;
        else if (/^-?\d+$/.test(rawVal)) parsedVal = parseInt(rawVal, 10);

        state.korulmenyek[field] = parsedVal;
        if (field === "alkohol_szint") {
          if (parsedVal === "015_alatt") state.korulmenyek.alkohol_mgl = 0.12;
          else if (parsedVal === "015_025_kozott") state.korulmenyek.alkohol_mgl = 0.20;
          else if (parsedVal === "025_felett") state.korulmenyek.alkohol_mgl = 0.30;
          state.selectedOffenseKey = "4. § (1) c)";
        } else if (field === "jarmu_kategoria") {
          state.selectedOffenseKey = "4. § (1) c)";
        }
        renderContextualQuestions(true);
        renderResultCard();
      });
    }

    var inputMert = document.getElementById("input-mert-sebesseg");
    var inputTull = document.getElementById("input-tullepes");
    if (inputMert) {
      inputMert.addEventListener("input", function (ev) {
        var mVal = parseInt(ev.target.value, 10);
        var lim = state.korulmenyek.megengedett_sebesseg_kmh || 50;
        if (!isNaN(mVal) && mVal > 0) {
          var diff = Math.max(1, mVal - lim);
          state.korulmenyek.tullepes_kmh = diff;
          if (inputTull) inputTull.value = String(diff);
          renderResultCard();
        }
      });
    }
    if (inputTull) {
      inputTull.addEventListener("input", function (ev) {
        var v = parseInt(ev.target.value, 10);
        var lim = state.korulmenyek.megengedett_sebesseg_kmh || 50;
        if (!isNaN(v) && v >= 0) {
          state.korulmenyek.tullepes_kmh = v;
          if (inputMert) inputMert.value = String(lim + v);
          renderResultCard();
        }
      });
    }

    var inputAlk = document.getElementById("input-alkohol-mgl");
    if (inputAlk) {
      inputAlk.addEventListener("input", function (ev) {
        var val = parseFloat(String(ev.target.value).replace(",", "."));
        if (!isNaN(val) && val >= 0) {
          state.korulmenyek.alkohol_mgl = val;
          if (val <= 0.15) state.korulmenyek.alkohol_szint = "015_alatt";
          else if (val <= 0.25) state.korulmenyek.alkohol_szint = "015_025_kozott";
          else state.korulmenyek.alkohol_szint = "025_felett";
          state.selectedOffenseKey = "4. § (1) c)";
          var hintEl = document.getElementById("alcohol-calc-hint");
          if (hintEl) {
            hintEl.textContent = "Becsült véralkohol: ≈ " + (val * 2).toFixed(2).replace(".", ",") + " g/l (1 mg/l ≈ 2 g/l)";
          }
          renderResultCard();
        }
      });
    }

    var inputLejart = document.getElementById("input-lejart-honap");
    if (inputLejart) {
      inputLejart.addEventListener("input", function (ev) {
        var v = parseInt(ev.target.value, 10);
        if (!isNaN(v) && v >= 0) {
          state.korulmenyek.lejart_honap = v;
          renderResultCard();
        }
      });
    }

    var inputDate = document.getElementById("input-elkovetes-datuma");
    if (inputDate) {
      inputDate.addEventListener("change", function (ev) {
        if (ev.target.value) {
          state.korulmenyek.elkovetes_ideje = ev.target.value;
          renderResultCard();
        }
      });
    }
  }

  function renderResultCard() {
    var cardEl = document.getElementById("result-card-container");
    if (!cardEl) return;

    var keyToDecide = state.selectedOffenseKey || state.query || "14. § (1) d)";
    var res = root.BirsagEngine.decide(keyToDecide, state.korulmenyek, db);
    var row = (res && res.sor_id && db.fines_by_id[res.sor_id]) ? db.fines_by_id[res.sor_id] : getSelectedRowInfo();
    var natureInfo = formatNatureLabel(res.termeszet);
    var favId = (res && res.sor_id) ? res.sor_id : (row ? row.id : keyToDecide);
    var isFav = appBridge && appBridge.isKedvenc("birsag", favId);

    var lawHeading =
      Array.isArray(res.jogalap) && res.jogalap.length > 0
        ? res.jogalap.join(" • ")
        : row
        ? row.jogforras
        : keyToDecide;
    var tenyallasHeading = res.tenyallas || (row ? row.tenyallas : keyToDecide);
    var signSvgHtml = getSignHtmlForOffense(row, keyToDecide);

    var html =
      '<section class="result-card nature-card-' + escapeHtml(res.termeszet || "nincs") + '" aria-live="polite">' +
      '<div class="card-disclaimer-top">' +
      '<span class="nature-badge ' + natureInfo.cls + '">' + escapeHtml(natureInfo.text) + "</span>" +
      '<button type="button" class="fav-star-btn' + (isFav ? " is-fav" : "") + '" id="btn-fav-fine" aria-label="Bírságtétel mentése kedvencekbe" title="' + (isFav ? "Eltávolítás a kedvencekből" : "Mentés a kedvencekbe") + '">' +
      (isFav ? "★" : "☆") +
      "</button>" +
      "</div>" +
      '<div class="result-offense-header">' +
      '<div class="result-offense-header-text">' +
      '<div class="result-law-title">' + escapeHtml(lawHeading) + "</div>" +
      '<h2 class="result-tenyallas">' + escapeHtml(tenyallasHeading) + "</h2>" +
      "</div>" +
      (signSvgHtml ? '<div class="result-sign-icon" title="KRESZ jelzőtábla">' + signSvgHtml + "</div>" : "") +
      "</div>";

    // STOP-tábla kiemelt 2-opciós elhatárolási figyelmeztetés közvetlenül a Hős KPI felett
    var activeRowId = (res && res.sor_id) ? res.sor_id : (row ? row.id : "");
    if (activeRowId === "b038" || activeRowId === "b129" || activeRowId === "b175") {
      html += renderStopDecisionCallout(activeRowId);
    }

    var pontVal =
      res.pont && res.pont.pont !== null && res.pont.pont !== undefined && res.pont.pont > 0
        ? res.pont.pont + " pont"
        : "0 pont";
    var pontCode =
      res.pont && res.pont.kodszam
        ? "Kód: " + res.pont.kodszam + (res.pont.megjegyzes ? " (" + res.pont.megjegyzes + ")" : "")
        : res.pont && res.pont.megjegyzes
        ? res.pont.megjegyzes
        : "Nem pontköteles";
    if (res.pont && res.pont.utkozo_forras_pont !== undefined && res.pont.utkozo_forras_pont !== null) {
      pontCode += " | Eltérő táblázat: " + res.pont.utkozo_forras_pont + " p";
    }

    // Hős KPI összefoglaló (Fő összeg / STOP + Előéleti pont azonnal 2 mp alatt leolvasható)
    var heroAmountTitle = "FŐ BÍRSÁGÖSSZEG";
    var heroAmountValue = "—";
    var heroAmountSub = "Nincs kiszabható bírság";
    var heroAmountCls = "hero-kpi-box kpi-amount";
    if (res.termeszet === "buncselekmeny_gyanu") {
      heroAmountTitle = "ELJÁRÁS";
      heroAmountValue = "BÍRSÁG TILOS";
      heroAmountSub = "Büntetőeljárási intézkedés (Btk.)";
      heroAmountCls = "hero-kpi-box kpi-danger";
    } else if (Array.isArray(res.utak) && res.utak.length > 0) {
      var elsoUt = res.utak[0];
      heroAmountTitle = formatUtNev(elsoUt).toUpperCase();
      heroAmountValue = formatOsszeg(elsoUt.osszeg);
      heroAmountSub = res.utak.length > 1 ? "Összesen " + res.utak.length + " eljárási út alább" : "Egyetlen irányadó út";
    }

    html +=
      '<div class="hero-kpi-grid">' +
      '<div class="' + heroAmountCls + '">' +
      '<span class="hero-kpi-label">' + escapeHtml(heroAmountTitle) + "</span>" +
      '<span class="hero-kpi-value" id="result-hero-amount">' + escapeHtml(heroAmountValue) + "</span>" +
      '<span class="hero-kpi-sub">' + escapeHtml(heroAmountSub) + "</span>" +
      "</div>" +
      '<div class="hero-kpi-box">' +
      '<span class="hero-kpi-label">ELŐÉLETI PONT</span>' +
      '<span class="hero-kpi-value" id="result-points-value">' + escapeHtml(pontVal) + "</span>" +
      '<span class="hero-kpi-sub" id="result-points-code">' + escapeHtml(pontCode) + "</span>" +
      "</div>" +
      "</div>";

    if (Array.isArray(res.utak) && res.utak.length > 0) {
      html += '<div class="paths-list">';
      for (var i = 0; i < res.utak.length; i++) {
        var u = res.utak[i];
        html +=
          '<div class="path-card">' +
          '<div class="path-header">' +
          '<span class="path-type">' + escapeHtml(formatUtNev(u)) + "</span>" +
          '<span class="path-amount">' + escapeHtml(formatOsszeg(u.osszeg)) + "</span>" +
          "</div>";
        if (u.osszeg && u.osszeg.utkozo_forras_fix !== undefined && u.osszeg.utkozo_forras_fix !== null) {
          html += '<div class="path-conflict-box">ELTÉRŐ JOGSZABÁLYI ÖSSZEG: ' + escapeHtml(formatFt(u.osszeg.utkozo_forras_fix)) + (u.osszeg.megjegyzes ? " (" + escapeHtml(u.osszeg.megjegyzes) + ")" : "") + "</div>";
        } else if (u.osszeg && u.osszeg.megjegyzes && u.osszeg.fix !== undefined) {
          html += '<div class="path-legal-basis">' + escapeHtml(u.osszeg.megjegyzes) + "</div>";
        }
        if (Array.isArray(u.ellenorzendo_feltetelek) && u.ellenorzendo_feltetelek.length > 0) {
          html += '<ul class="path-conditions">';
          for (var c = 0; c < u.ellenorzendo_feltetelek.length; c++) {
            html += "<li>" + escapeHtml(u.ellenorzendo_feltetelek[c]) + "</li>";
          }
          html += "</ul>";
        }
        html += "</div>";
      }
      html += "</div>";
    } else {
      html += '<div class="path-card" style="margin-bottom:12px;"><strong>Nincs kiszabható bírság / eljárási út a megadott feltételekkel.</strong></div>';
    }

    if (Array.isArray(res.figyelmeztetesek) && res.figyelmeztetesek.length > 0) {
      html += '<div class="warnings-box"><h3 class="warnings-title">Figyelmeztetések és eljárási szabályok</h3><ul class="warnings-list">';
      for (var w = 0; w < res.figyelmeztetesek.length; w++) {
        html += "<li>" + escapeHtml(res.figyelmeztetesek[w]) + "</li>";
      }
      html += "</ul></div>";
    }

    // Visszafelé mutató kereszthivatkozások az eljárási modulra
    var visszaLinkek = kapcsolodoEljarasiKartyak(row, res);
    if (visszaLinkek.length > 0) {
      html += '<div class="crosslinks-row" style="margin-bottom:10px;">';
      for (var vl = 0; vl < visszaLinkek.length; vl++) {
        var lk = visszaLinkek[vl];
        if (lk.tipus === "kartya") {
          html += '<button type="button" class="crosslink-btn wizard-link" data-fine-open-card="' + escapeHtml(lk.id) + '">🛡️ ' + escapeHtml(lk.cimke) + " →</button>";
        } else {
          html += '<button type="button" class="crosslink-btn wizard-link" data-fine-open-wiz="' + escapeHtml(lk.id) + '">🧭 ' + escapeHtml(lk.cimke) + " →</button>";
        }
      }
      html += "</div>";
    }

    // Halmazati pontszámító (Kpt. 4. § (2))
    var currentPts = res.pont && res.pont.pont ? res.pont.pont : 0;
    var extraArr = state.extraPointsText
      .split(/[,\s;]+/)
      .filter(Boolean)
      .map(function (x) { return parseInt(x, 10); })
      .filter(function (n) { return !isNaN(n) && n > 0; });
    var allPts = currentPts > 0 ? [currentPts].concat(extraArr) : extraArr;
    var combinedTotal = root.BirsagEngine.calculateCombinedPoints(allPts);

    html +=
      '<details class="combined-points-details">' +
      "<summary>Halmazati pontszámító (Kpt. 4. § (2) – több elkövetés egy eljárásban)</summary>" +
      '<div style="margin-top:6px;">Szabálysértés / közigazgatási szabályszegés (Kpt. 4. § (2) b)–c)): legmagasabb pontszám + a többi fele (felfelé kerekítve). <em>Több bűncselekmény együttes elbírálásánál (Kpt. 4. § (2) a)) a legmagasabb pontszám +5 ponttal nő.</em></div>' +
      '<div class="combined-inputs-row">' +
      '<input id="input-extra-points" type="text" class="field-input" style="min-height:40px;" placeholder="További pontok (pl. 4, 3)" value="' + escapeHtml(state.extraPointsText) + '">' +
      '<div style="font-weight:900;white-space:nowrap;">Összesen: ' + escapeHtml(String(combinedTotal)) + " pont</div>" +
      "</div></details>";

    var adatStr = "2026-11-01";
    if (res.adat_allapot && typeof res.adat_allapot === "object") {
      adatStr = res.adat_allapot.fines_json_allapot || "2026-11-01";
    } else if (typeof res.adat_allapot === "string") {
      adatStr = res.adat_allapot;
    }

    html +=
      '<div class="card-footer">' +
      "<div><strong>Javaslat, nem hatósági döntés.</strong> " + escapeHtml(res.merlegeles_megjegyzes || "") + "</div>" +
      "<div>Adatállapot: <strong>" + escapeHtml(adatStr) + "</strong> (njt.jog.gov.hu)</div>" +
      "</div></section>";

    cardEl.innerHTML = html;

    var stopCardBtns = cardEl.querySelectorAll("button[data-switch-stop]");
    for (var sc = 0; sc < stopCardBtns.length; sc++) {
      stopCardBtns[sc].addEventListener("click", function (ev) {
        switchStopOffense(ev.currentTarget.getAttribute("data-switch-stop"));
      });
    }

    var favBtn = document.getElementById("btn-fav-fine");
    if (favBtn) {
      favBtn.addEventListener("click", function () {
        if (appBridge) appBridge.valtoztatKedvenc("birsag", favId);
        renderResultCard();
      });
    }

    var cardLinks = cardEl.querySelectorAll("button[data-fine-open-card]");
    for (var cl = 0; cl < cardLinks.length; cl++) {
      cardLinks[cl].addEventListener("click", function (ev) {
        if (appBridge) appBridge.megnyitKartyat(ev.currentTarget.getAttribute("data-fine-open-card"));
      });
    }

    var wizLinks = cardEl.querySelectorAll("button[data-fine-open-wiz]");
    for (var wl = 0; wl < wizLinks.length; wl++) {
      wizLinks[wl].addEventListener("click", function (ev) {
        if (appBridge) appBridge.megnyitDontest(ev.currentTarget.getAttribute("data-fine-open-wiz"));
      });
    }

    var extraInput = document.getElementById("input-extra-points");
    if (extraInput) {
      extraInput.addEventListener("input", function (ev) {
        state.extraPointsText = ev.target.value;
        renderResultCard();
        var refocused = document.getElementById("input-extra-points");
        if (refocused) {
          refocused.focus();
          var len = refocused.value.length;
          refocused.setSelectionRange(len, len);
        }
      });
    }

    if (state.auditMode) {
      renderAuditStepper();
      renderAuditPanel();
    }
  }

  /* --- Audit / Hibakereső nézet --- */
  function runAuditDiagnostics() {
    var rows = db.fines_rows || [];
    var errors = [];
    var counts = { total: rows.length, kozigazgatasi: 0, szabalysertesi_fix: 0, szabalysertesi_generalis: 0, buncselekmeny: 0, withWarnings: 0 };
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r.id || !r.jogforras || !r.tenyallas || !r.minosites || !r.csatorna) {
        errors.push(r.id + ": hiányzó alapmező");
      }
      if (counts[r.csatorna] !== undefined) counts[r.csatorna]++;
      if (Array.isArray(r.figyelmeztetesek) && r.figyelmeztetesek.length > 0) counts.withWarnings++;
      var diagRes = root.BirsagEngine.decide(r.id, { elkovetes_ideje: "2026-11-01", megengedett_sebesseg_kmh: 50, tullepes_kmh: 28, jarmuvezeto_ismert: true, ismetelt_6_honapon_belul: 0, rend_megzavarasa: false, konnyu_testi_sertes: false, buncselekmeny_gyanu: false, helyszin_tipus: "lakott_terulet", lejart_honap: 4, halmazatban: false }, db);
      if (!diagRes || diagRes.termeszet === "nincs_adat") errors.push(r.id + ": nincs_adat eredmény");
    }
    return { counts: counts, errors: errors };
  }

  function selectAuditRowById(rowId) {
    if (!db.fines_by_id[rowId]) return;
    state.selectedOffenseKey = rowId;
    state.activeQuickId = null;
    renderAll();
  }

  function renderAuditStepper() {
    var stepperEl = document.getElementById("audit-stepper-container");
    if (!stepperEl) return;
    if (!state.auditMode) {
      stepperEl.style.display = "none";
      stepperEl.innerHTML = "";
      return;
    }
    stepperEl.style.display = "block";
    var rows = db.fines_rows || [];
    var currentRow = getSelectedRowInfo() || rows[0];
    var currentIdx = 0;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === currentRow.id) { currentIdx = i; break; }
    }
    var optionsHtml = "";
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var shortT = r.tenyallas.length > 52 ? r.tenyallas.slice(0, 52) + "…" : r.tenyallas;
      optionsHtml += '<option value="' + escapeHtml(r.id) + '"' + (r.id === currentRow.id ? " selected" : "") + ">[" + escapeHtml(r.id) + "] " + escapeHtml(r.jogforras) + " – " + escapeHtml(shortT) + "</option>";
    }
    stepperEl.innerHTML =
      '<div class="audit-stepper-box">' +
      '<div class="audit-stepper-header"><span>🔍 HIBAKERESŐ LÉPTETŐ (' + (currentIdx + 1) + " / " + rows.length + ')</span><span>#' + escapeHtml(currentRow.id) + " (" + escapeHtml(currentRow.csatorna) + ")</span></div>" +
      '<div class="audit-stepper-controls"><button type="button" id="btn-audit-prev" class="audit-nav-btn">◀ Előző</button><select id="select-audit-row" class="audit-row-select">' + optionsHtml + '</select><button type="button" id="btn-audit-next" class="audit-nav-btn">Következő ▶</button></div>' +
      '<details><summary>Nyers rekord (#' + escapeHtml(currentRow.id) + ')</summary><pre class="audit-raw-pre">' + escapeHtml(JSON.stringify(currentRow, null, 2)) + "</pre></details></div>";

    document.getElementById("btn-audit-prev").addEventListener("click", function () {
      selectAuditRowById(rows[(currentIdx - 1 + rows.length) % rows.length].id);
    });
    document.getElementById("btn-audit-next").addEventListener("click", function () {
      selectAuditRowById(rows[(currentIdx + 1) % rows.length].id);
    });
    document.getElementById("select-audit-row").addEventListener("change", function (ev) {
      selectAuditRowById(ev.target.value);
    });
  }

  function renderAuditPanel() {
    var panelEl = document.getElementById("audit-panel-container");
    if (!panelEl) return;
    if (!state.auditMode) {
      panelEl.style.display = "none";
      panelEl.innerHTML = "";
      return;
    }
    panelEl.style.display = "block";
    var diag = runAuditDiagnostics();
    var c = diag.counts;
    var diagHtml = diag.errors.length > 0
      ? '<div class="audit-diag-box has-error"><strong>❌ Hibák:</strong> ' + escapeHtml(diag.errors.join("; ")) + "</div>"
      : '<div class="audit-diag-box"><strong>✅ Öndiagnosztika rendben:</strong> ' + c.total + " / " + c.total + " tétel hibamentesen lefutott.</div>";

    var qNorm = state.auditSearchQuery.trim().toLowerCase();
    var filtered = (db.fines_rows || []).filter(function (r) {
      if (state.auditFilterChannel !== "all" && state.auditFilterChannel !== "warnings" && r.csatorna !== state.auditFilterChannel) return false;
      if (state.auditFilterChannel === "warnings" && (!r.figyelmeztetesek || r.figyelmeztetesek.length === 0)) return false;
      if (qNorm) {
        var hay = [r.id, r.jogforras, r.tenyallas, r.minosites].join(" ").toLowerCase();
        if (hay.indexOf(qNorm) === -1) return false;
      }
      return true;
    });

    var listHtml = "";
    for (var i = 0; i < Math.min(filtered.length, 60); i++) {
      var row = filtered[i];
      listHtml +=
        '<div class="audit-item-card">' +
        '<div class="audit-item-top"><strong>#' + escapeHtml(row.id) + " — " + escapeHtml(row.jogforras) + '</strong><span class="offense-id-tag">' + escapeHtml(row.csatorna) + "</span></div>" +
        "<div>" + escapeHtml(row.tenyallas) + "</div>" +
        '<button type="button" class="audit-load-btn" data-audit-load-id="' + escapeHtml(row.id) + '">Betöltés a kalkulátorba ▲</button></div>';
    }

    panelEl.innerHTML =
      '<h2 class="section-heading" style="margin-bottom:8px;"><span>🔍 Fejlesztői / Hibakereső Áttekintő</span><span class="questions-badge critical">' + filtered.length + " / " + c.total + "</span></h2>" +
      diagHtml +
      '<div class="field-group"><input id="audit-search-input" type="search" class="field-input" placeholder="Szűrés (ID, jogforrás, kulcsszó)…" value="' + escapeHtml(state.auditSearchQuery) + '"></div>' +
      '<div class="audit-items-list">' + listHtml + "</div>";

    var searchEl = document.getElementById("audit-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", function (ev) {
        state.auditSearchQuery = ev.target.value;
        renderAuditPanel();
      });
    }
    var loadBtns = panelEl.querySelectorAll("button[data-audit-load-id]");
    for (var k = 0; k < loadBtns.length; k++) {
      loadBtns[k].addEventListener("click", function (ev) {
        selectAuditRowById(ev.currentTarget.getAttribute("data-audit-load-id"));
      });
    }
  }

  function setAuditMode(enabled) {
    state.auditMode = Boolean(enabled);
    var toggleBtn = document.getElementById("btn-toggle-audit");
    if (toggleBtn) {
      toggleBtn.classList.toggle("active", state.auditMode);
      toggleBtn.textContent = state.auditMode
        ? "✕ Fejlesztői / Hibakereső (Audit) felület bezárása"
        : "🔍 Fejlesztői / Hibakereső (Audit) felület megnyitása (" + db.fines_rows.length + " tétel)";
    }
    renderAuditStepper();
    renderAuditPanel();
  }

  function renderAll() {
    renderQuickButtons();
    renderSignPicker();
    renderOffenseList();
    renderContextualQuestions(false);
    renderResultCard();
  }

  function init(database, bridge) {
    db = database;
    appBridge = bridge;

    var searchInput = document.getElementById("birsag-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", function (ev) {
        state.query = ev.target.value;
        state.activeQuickId = null;
        state.onlyNonKresz = false;
        state.filterGroup = null;

        var qTrim = state.query.trim();
        var kt = root.BirsagEngine.parseKreszKey(qTrim);
        var matches = root.BirsagEngine.searchOffenses(qTrim, { limit: 5 }, db);
        if (kt !== null && matches.length > 0) {
          state.selectedOffenseKey = qTrim;
        } else if (matches.length > 0) {
          state.selectedOffenseKey = matches[0].id;
        } else if (qTrim) {
          state.selectedOffenseKey = qTrim;
        }
        var ld = document.getElementById("offense-list-details");
        if (ld && qTrim.length > 0) ld.open = true;
        renderAll();
      });
    }

    var clearBtn = document.getElementById("birsag-clear-search-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        state.query = "";
        state.onlyNonKresz = false;
        state.filterGroup = null;
        state.activeQuickId = null;
        if (searchInput) {
          searchInput.value = "";
          searchInput.focus();
        }
        renderQuickButtons();
        renderOffenseList();
      });
    }

    var auditBtn = document.getElementById("btn-toggle-audit");
    if (auditBtn) {
      auditBtn.textContent = "🔍 Fejlesztői / Hibakereső (Audit) felület (" + db.fines_rows.length + " tétel)";
      auditBtn.addEventListener("click", function () {
        setAuditMode(!state.auditMode);
      });
    }

    // KRESZ jelzőtábla vízszintes szalag <-> teljes rács váltó
    var signToggleBtn = document.getElementById("btn-toggle-sign-grid");
    var signGridEl = document.getElementById("sign-picker-grid");
    if (signToggleBtn && signGridEl) {
      signToggleBtn.addEventListener("click", function () {
        var expanded = signGridEl.classList.toggle("expanded-grid");
        signToggleBtn.textContent = expanded ? "Szalag nézet ▴" : "Összes tábla ▾";
      });
    }

    // Mobilon alapból csukjuk be a találati listát, hogy a Hős-eredménykártya azonnal látsszon
    var listDetails = document.getElementById("offense-list-details");
    if (listDetails && window.innerWidth < 960) {
      listDetails.open = false;
    }

    renderAll();
  }

  /**
   * Külső modulból (Intézkedés / Döntés / Kedvencek) egy adott tétel megnyitása.
   */
  function megnyitTetelt(kulcs) {
    if (!db) return;
    state.activeQuickId = null;
    state.onlyNonKresz = false;
    state.filterGroup = null;
    state.selectedOffenseKey = kulcs;
    var row = db.fines_by_id[kulcs];
    state.query = row ? row.jogforras : kulcs;
    var searchInput = document.getElementById("birsag-search-input");
    if (searchInput) searchInput.value = state.query;
    renderAll();
    var cardEl = document.getElementById("result-card-container");
    if (cardEl && cardEl.scrollIntoView) {
      cardEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function tetelById(id) {
    if (!db) return null;
    if (db.fines_by_id[id]) return db.fines_by_id[id];
    var m = root.BirsagEngine.searchOffenses(id, { limit: 1 }, db);
    return m.length > 0 ? m[0] : null;
  }

  function keres(query, limit) {
    if (!db) return [];
    return root.BirsagEngine.searchOffenses(query, { limit: limit || 5 }, db);
  }

  function aktivKontextus() {
    var row = getSelectedRowInfo();
    if (!row) return state.selectedOffenseKey || "";
    return "#" + row.id + " (" + row.jogforras + ")";
  }

  root.JarorBirsagUI = {
    init: init,
    megnyitTetelt: megnyitTetelt,
    tetelById: tetelById,
    keres: keres,
    renderResultCard: renderResultCard,
    aktivKontextus: aktivKontextus
  };
})(window);
