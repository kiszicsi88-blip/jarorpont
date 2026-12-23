/**
 * Döntési motor és keresőmodul (JavaScript referencia-port a core/engine.py és core/search.py alapján).
 * Minden összeg egész forintban (integer) szerepel, lebegőpontos számítás nincs.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.BirsagEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var KRESZ_PARSE_RE = /^(?:KRESZ\s+)?(\d+(?:\/[A-Z])?)\.\s*§(?:\s*\((\d+[a-z]?)\))?(?:\s*(?:bek(?:ezdés)?\.?)?\s*([a-z](?:\/\d)?)\b\)?)?/i;

  var DEFAULT_MERLEGELES_MEGJEGYZES =
    "A program döntéstámogató javaslatot tesz. A mérlegelés és a bírság kiszabása a hatósági személy döntése.";

  function createDatabase(finesData, pointsData, rulesData, legalSources) {
    var finesRows = finesData.sorok || [];
    var finesById = {};
    for (var i = 0; i < finesRows.length; i++) {
      finesById[finesRows[i].id] = finesRows[i];
    }
    var pointsList = pointsData.tetelek || [];
    var pointsByCode = {};
    for (var j = 0; j < pointsList.length; j++) {
      pointsByCode[pointsList[j].kodszam] = pointsList[j];
    }
    return {
      fines_meta: finesData.meta || {},
      fines_rows: finesRows,
      fines_by_id: finesById,
      points_data: pointsData,
      points_by_code: pointsByCode,
      rules_data: rulesData,
      legal_sources: legalSources,
    };
  }

  function normalizeKorulmenyek(kor) {
    var src = kor || {};
    var elkovetesIdeje =
      src.elkovetes_ideje !== undefined && src.elkovetes_ideje !== null
        ? src.elkovetes_ideje
        : src.elkovetes_datuma !== undefined && src.elkovetes_datuma !== null
        ? src.elkovetes_datuma
        : null;
    var megengedettSebesseg =
      src.megengedett_sebesseg_kmh !== undefined && src.megengedett_sebesseg_kmh !== null
        ? Number(src.megengedett_sebesseg_kmh)
        : src.sebesseg_korlat !== undefined && src.sebesseg_korlat !== null
        ? Number(src.sebesseg_korlat)
        : null;
    var tullepes =
      src.tullepes_kmh !== undefined && src.tullepes_kmh !== null
        ? Number(src.tullepes_kmh)
        : src.sebesseg_tullepes !== undefined && src.sebesseg_tullepes !== null
        ? Number(src.sebesseg_tullepes)
        : null;

    return {
      elkovetes_ideje: elkovetesIdeje !== null ? String(elkovetesIdeje) : null,
      megengedett_sebesseg_kmh: megengedettSebesseg !== null ? Math.trunc(megengedettSebesseg) : null,
      tullepes_kmh: tullepes !== null ? Math.trunc(tullepes) : null,
      lejart_honap:
        src.lejart_honap !== undefined && src.lejart_honap !== null
          ? Number(src.lejart_honap)
          : null,
      helyszin_tipus:
        src.helyszin_tipus !== undefined && src.helyszin_tipus !== null
          ? String(src.helyszin_tipus)
          : null,
      jarmuvezeto_ismert:
        src.jarmuvezeto_ismert === true
          ? true
          : src.jarmuvezeto_ismert === false
          ? false
          : null,
      rend_megzavarasa:
        src.rend_megzavarasa === true
          ? true
          : src.rend_megzavarasa === false
          ? false
          : null,
      konnyu_testi_sertes: Boolean(src.konnyu_testi_sertes),
      buncselekmeny_gyanu: Boolean(src.buncselekmeny_gyanu),
      ismetelt_6_honapon_belul:
        src.ismetelt_6_honapon_belul !== undefined && src.ismetelt_6_honapon_belul !== null
          ? Math.trunc(Number(src.ismetelt_6_honapon_belul))
          : 0,
      halmazatban: Boolean(src.halmazatban),
      jarmu_kategoria:
        src.jarmu_kategoria !== undefined && src.jarmu_kategoria !== null
          ? String(src.jarmu_kategoria)
          : null,
      alkohol_szint:
        src.alkohol_szint !== undefined && src.alkohol_szint !== null
          ? String(src.alkohol_szint)
          : null,
      alkohol_mgl:
        src.alkohol_mgl !== undefined && src.alkohol_mgl !== null && src.alkohol_mgl !== ""
          ? Number(src.alkohol_mgl)
          : null,
    };
  }

  function parseKreszKey(key) {
    if (Array.isArray(key)) {
      var sz = key.length > 0 && key[0] !== null && key[0] !== undefined ? String(key[0]) : null;
      var bek = key.length > 1 && key[1] !== null && key[1] !== undefined ? String(key[1]) : null;
      var pt = key.length > 2 && key[2] !== null && key[2] !== undefined ? String(key[2]) : null;
      return sz ? [sz, bek, pt] : null;
    }
    if (key && typeof key === "object" && "szakasz" in key) {
      return [
        String(key.szakasz),
        key.bekezdes !== null && key.bekezdes !== undefined ? String(key.bekezdes) : null,
        key.pont !== null && key.pont !== undefined ? String(key.pont) : null,
      ];
    }
    if (typeof key === "string") {
      var m = KRESZ_PARSE_RE.exec(key.trim());
      if (m) {
        return [
          m[1],
          m[2] || null,
          m[3] ? m[3].toLowerCase() : null,
        ];
      }
    }
    return null;
  }

  function tupleKey(kt) {
    if (!kt) return "";
    return (kt[0] || "") + "|" + (kt[1] || "") + "|" + (kt[2] || "");
  }

  function isSpeedingTuple(kt) {
    var k = tupleKey(kt);
    return (
      k === "14|1|d" ||
      k === "14|1|z/1" ||
      k === "26|1|" ||
      k === "26|2|" ||
      k === "39/A|2|"
    );
  }

  function kreszEquals(rk, kt) {
    if (!rk || !kt) return false;
    return (
      (rk.szakasz || null) === (kt[0] || null) &&
      (rk.bekezdes || null) === (kt[1] || null) &&
      (rk.pont || null) === (kt[2] || null)
    );
  }

  function selectSpeedingRow(kt, kor, db) {
    var extraWarnings = [];
    var limit = kor.megengedett_sebesseg_kmh;
    var tk = tupleKey(kt);
    if (limit === null && tk === "39/A|2|") {
      limit = 20;
    }
    var exceed = kor.tullepes_kmh;
    if (limit === null || exceed === null) {
      return {
        row: null,
        warnings: [
          "Sebességtúllépés elbírálásához kötelező megadni a megengedett sebességet (`megengedett_sebesseg_kmh`) és a túllépés mértékét (`tullepes_kmh`).",
        ],
      };
    }

    var thresholds = db.rules_data.kozig_kuszobok_sebesseg_km_h;
    var kuszob, csoportPrefix, bands;
    if (limit <= 50) {
      kuszob = Math.trunc(Number(thresholds["50_ig"]));
      csoportPrefix = "50 km/h sebességig";
      bands = [
        [15, 25, "a)"],
        [25, 35, "b)"],
        [35, 45, "c)"],
        [45, 55, "d)"],
        [55, 65, "e)"],
        [65, 75, "f)"],
        [75, 1000000, "g)"],
      ];
    } else if (limit <= 100) {
      kuszob = Math.trunc(Number(thresholds["50_felett_100_ig"]));
      csoportPrefix = "50 km/h felett 100 km/h sebességig";
      bands = [
        [15, 30, "a)"],
        [30, 45, "b)"],
        [45, 60, "c)"],
        [60, 75, "d)"],
        [75, 90, "e)"],
        [90, 105, "f)"],
        [105, 1000000, "g)"],
      ];
    } else {
      kuszob = Math.trunc(Number(thresholds["100_felett"]));
      csoportPrefix = "100 km/h sebesség felett";
      bands = [
        [20, 35, "a)"],
        [35, 50, "b)"],
        [50, 65, "c)"],
        [65, 80, "d)"],
        [80, 95, "e)"],
        [95, 110, "f)"],
        [110, 1000000, "g)"],
      ];
    }

    if (exceed <= kuszob) {
      if (tk === "14|1|z/1") {
        extraWarnings.push(
          "JOGSZABÁLYI ELTÉRÉS: a SPEC 3/3. pontja szerint a közigazgatási küszöb alatt Szabs. tv. 224. § generális bírság jár pont nélkül, ugyanakkor a 63/2012. Korm. r. 6. melléklet 2. sora és a 236/2000. Korm. r. 1515 kódszáma a KRESZ 14. § (1) z/1) pontot FIX (26 000 / 52 000 Ft, 3 pont) tételként nevesíti (b094)."
        );
        return { row: db.fines_by_id["b094"], warnings: extraWarnings };
      }
      if (tk === "26|1|") {
        return { row: db.fines_by_id["b123"], warnings: extraWarnings };
      }
      if (tk === "26|2|") {
        return { row: db.fines_by_id["b124"], warnings: extraWarnings };
      }
      if (tk === "39/A|2|") {
        return { row: db.fines_by_id["b178"], warnings: extraWarnings };
      }
      return { row: db.fines_by_id["b072"], warnings: extraWarnings };
    }

    var letterPrefix = null;
    for (var i = 0; i < bands.length; i++) {
      if (exceed > bands[i][0] && exceed <= bands[i][1]) {
        letterPrefix = bands[i][2];
        break;
      }
    }
    if (!letterPrefix) {
      return {
        row: null,
        warnings: ["A megadott sebességtúllépés nem sorolható be sávba – ellenőrizendő."],
      };
    }

    for (var j = 0; j < db.fines_rows.length; j++) {
      var r = db.fines_rows[j];
      if (
        kreszEquals(r.kresz, ["14", "1", "d"]) &&
        r.csoport === csoportPrefix &&
        (r.tenyallas || "").indexOf(letterPrefix) === 0
      ) {
        if (tk !== "14|1|d") {
          extraWarnings.push(
            "A KRESZ " +
              kt[0] +
              ". § (" +
              kt[1] +
              ")" +
              (kt[2] ? " " + kt[2] + ")" : "") +
              " sebességtúllépés a 410/2007. Korm. r. 1. melléklete alapján a 14. § (1) d) sávjait követi."
          );
        }
        return { row: r, warnings: extraWarnings };
      }
    }

    return {
      row: null,
      warnings: ["Nem található megfelelő sebességtúllépési sáv a data/fines.json-ban."],
    };
  }

  function selectDrunkDrivingRow(kor, db) {
    var extraWarnings = [];
    var jkat = String(kor.jarmu_kategoria || "gepi")
      .trim()
      .toLowerCase();
    var band = "low";

    if (kor.alkohol_mgl !== null && kor.alkohol_mgl !== undefined && !isNaN(kor.alkohol_mgl)) {
      var mgl = Number(kor.alkohol_mgl);
      if (mgl <= 0.15) {
        band = "low";
      } else if (mgl <= 0.25) {
        band = "mid";
      } else {
        band = "high";
      }
    } else if (kor.alkohol_szint) {
      var asz = String(kor.alkohol_szint).trim().toLowerCase();
      if (asz === "015_alatt" || asz === "030_g_l_alatt" || asz === "low") {
        band = "low";
      } else if (asz === "015_025_kozott" || asz === "050_g_l_alatt" || asz === "mid") {
        band = "mid";
      } else {
        band = "high";
      }
    }

    if (jkat === "kerekpar") {
      extraWarnings.push(
        "KERÉKPÁROS ITTAS VEZETÉS (KRESZ 4. § (1) b) és c)): Kerékpárosra a KRESZ 4. § (1) c) zéró tolerancia nem terjed ki, ha biztonságos vezetésre képes állapotban van. Ha az ittasság miatt biztonságos vezetésre képtelen állapotban vezet -> KRESZ 4. § (1) b) szabálysértés (Szabs. tv. 224. §, 0 pont)."
      );
      return { row: db.fines_by_id["b007"], warnings: extraWarnings };
    }

    if (jkat === "nem_gepi_mellekut") {
      if (band === "high") {
        return { row: db.fines_by_id["b010"], warnings: extraWarnings };
      }
      return { row: db.fines_by_id["b012"], warnings: extraWarnings };
    }

    if (jkat === "nem_gepi_fout") {
      if (band === "high") {
        return { row: db.fines_by_id["b011"], warnings: extraWarnings };
      }
      return { row: db.fines_by_id["b012"], warnings: extraWarnings };
    }

    if (band === "low") {
      return { row: db.fines_by_id["b008"], warnings: extraWarnings };
    }
    if (band === "mid") {
      return { row: db.fines_by_id["b009"], warnings: extraWarnings };
    }
    return { row: db.fines_by_id["b266"], warnings: extraWarnings };
  }

  function resolveRow(tenyallasKulcs, kor, db) {
    if (typeof tenyallasKulcs === "string" && tenyallasKulcs.trim() in db.fines_by_id) {
      var row = db.fines_by_id[tenyallasKulcs.trim()];
      var k = row.kresz;
      if (k) {
        var rowKt = [k.szakasz, k.bekezdes, k.pont];
        if (isSpeedingTuple(rowKt)) {
          if (kor.tullepes_kmh !== null || kor.megengedett_sebesseg_kmh !== null) {
            return selectSpeedingRow(rowKt, kor, db);
          }
        }
      }
      return { row: row, warnings: [] };
    }

    var kt = parseKreszKey(tenyallasKulcs);
    if (kt !== null) {
      var tk = tupleKey(kt);
      if (isSpeedingTuple(kt)) {
        if (
          kor.tullepes_kmh !== null ||
          kor.megengedett_sebesseg_kmh !== null ||
          tk === "14|1|d"
        ) {
          return selectSpeedingRow(kt, kor, db);
        }
      }

      if (tk === "5|1|c") {
        if (kor.lejart_honap !== null) {
          var m = kor.lejart_honap;
          if (m <= 3) return { row: db.fines_by_id["b022"], warnings: [] };
          if (m <= 6) return { row: db.fines_by_id["b023"], warnings: [] };
          if (m <= 12) return { row: db.fines_by_id["b024"], warnings: [] };
          return { row: db.fines_by_id["b025"], warnings: [] };
        }
        return {
          row: null,
          warnings: [
            "A KRESZ 5. § (1) c) (lejárt műszaki érvényesség) elbírálásához kötelező megadni a lejárat idejét hónapokban (`lejart_honap`: <=3, 3-6, 6-12, >12 hónap) vagy a konkrét tényállás-azonosítót (`b022`–`b026`).",
          ],
        };
      }

      if (tk === "48|4|") {
        var ht = (kor.helyszin_tipus || "").toLowerCase();
        if (ht === "lakott_terulet" || ht === "lakott_teruleten_belul" || ht === "belterulet") {
          return { row: db.fines_by_id["b209"], warnings: [] };
        }
        if (ht === "lakott_teruleten_kivul" || ht === "kulterulet") {
          return { row: db.fines_by_id["b210"], warnings: [] };
        }
        if (ht === "autout" || ht === "autopalya" || ht === "autout_autopalya") {
          return { row: db.fines_by_id["b211"], warnings: [] };
        }
        return {
          row: null,
          warnings: [
            "A KRESZ 48. § (4) (biztonsági öv) elbírálásához kötelező megadni a helyszín típusát (`helyszin_tipus`: 'lakott_terulet', 'lakott_teruleten_kivul' vagy 'autout_autopalya'), vagy a sor-azonosítót (`b209`–`b211`).",
          ],
        };
      }

      if (tk === "33|2|") {
        var ht33 = (kor.helyszin_tipus || "").toLowerCase();
        if (
          ht33 === "autopalya" ||
          ht33 === "autout" ||
          ht33 === "autout_autopalya" ||
          ht33 === "autopalya_autout"
        ) {
          return { row: db.fines_by_id["b146"], warnings: [] };
        }
        if (ht33 === "egyiranyu" || ht33 === "korforgalom" || ht33 === "egyiranyu_korforgalom") {
          return { row: db.fines_by_id["b145"], warnings: [] };
        }
        return {
          row: null,
          warnings: [
            "A KRESZ 33. § (2) elbírálásához meg kell adni a helyszín típusát (`helyszin_tipus`: 'egyiranyu_korforgalom' [`b145`] vagy 'autopalya_autout' [`b146`]).",
          ],
        };
      }

      if (
        tk === "4|1|c" &&
        (kor.alkohol_mgl !== null || kor.alkohol_szint !== null || kor.jarmu_kategoria !== null)
      ) {
        return selectDrunkDrivingRow(kor, db);
      }

      var candidates = [];
      for (var i = 0; i < db.fines_rows.length; i++) {
        if (kreszEquals(db.fines_rows[i].kresz, kt)) {
          candidates.push(db.fines_rows[i]);
        }
      }
      if (candidates.length === 1) {
        return { row: candidates[0], warnings: [] };
      }
      if (candidates.length > 1) {
        var ids = candidates
          .map(function (c) {
            return c.id + " (" + c.tenyallas.slice(0, 45) + "...)";
          })
          .join(", ");
        return {
          row: null,
          warnings: [
            "A megadott KRESZ-helyhez (" +
              String(tenyallasKulcs) +
              ") több eltérő tényállás tartozik: " +
              ids +
              ". Kérjük, pontosítsa a tényállás-azonosítót!",
          ],
        };
      }
    }

    if (typeof tenyallasKulcs === "string") {
      var q = tenyallasKulcs.trim().toLowerCase();
      var exactJf = [];
      for (var j = 0; j < db.fines_rows.length; j++) {
        var r = db.fines_rows[j];
        if ((r.jogforras || "").toLowerCase() === q) {
          exactJf.push(r);
        }
      }
      if (exactJf.length === 1) {
        return { row: exactJf[0], warnings: [] };
      }
      if (exactJf.length > 1) {
        var jfIds = exactJf
          .map(function (c) {
            return c.id;
          })
          .join(", ");
        return {
          row: null,
          warnings: [
            "A megadott jogforráshoz (" +
              tenyallasKulcs +
              ") több sor tartozik (" +
              jfIds +
              "). Kérjük, adja meg a sor-ID-t!",
          ],
        };
      }
    }

    return { row: null, warnings: ["nincs adat – ellenőrizendő"] };
  }

  function makePontInfo(kodszam, pont, megjegyzes, utkozoForrasPont) {
    var d = {
      kodszam: kodszam !== undefined ? kodszam : null,
      pont: Math.trunc(Number(pont)),
      megjegyzes: megjegyzes !== undefined ? megjegyzes : null,
    };
    if (utkozoForrasPont !== undefined && utkozoForrasPont !== null) {
      d.utkozo_forras_pont = Math.trunc(Number(utkozoForrasPont));
    }
    return d;
  }

  function makeOsszeg(opts) {
    var d = {};
    if (opts.fix !== undefined && opts.fix !== null) {
      d.fix = Math.trunc(Number(opts.fix));
    }
    if (opts.min !== undefined && opts.min !== null) {
      d.min = Math.trunc(Number(opts.min));
    }
    if (opts.max !== undefined && opts.max !== null) {
      d.max = Math.trunc(Number(opts.max));
    }
    if (opts.utkozo_forras_fix !== undefined && opts.utkozo_forras_fix !== null) {
      d.utkozo_forras_fix = Math.trunc(Number(opts.utkozo_forras_fix));
    }
    if (opts.megjegyzes) {
      d.megjegyzes = opts.megjegyzes;
    }
    return d;
  }

  var KRESZ_TO_CODE = {
    "29|2|": "1502",
    "31|1|a": "1503",
    "31|1|b": "1503",
    "31|2|": "1503",
    "31|3|": "1503",
    "31|4|": "1503",
    "33|2|": "1504",
    "37|3|b": "1504",
    "37|4|": "1504",
    "40|5|d": "1505",
    "40|5|e": "1506",
    "40|5|a": "1507",
    "40|5|c": "1507",
    "40|5|l": "1507",
    "6|1|a": "1509",
    "6|1|e": "1509",
    "40|5|g": "1510",
    "48|7|": "1512",
    "48|9|": "1512",
    "3|2|": "1513",
    "14|1|e": "1515",
    "14|1|h": "1515",
    "14|1|i": "1515",
    "14|1|j": "1515",
    "14|1|k": "1515",
    "14|1|l": "1515",
    "14|1|m": "1515",
    "14|1|o": "1515",
    "14|1|p": "1515",
    "14|1|q": "1515",
    "14|1|r": "1515",
    "14|1|s": "1515",
    "14|1|t": "1515",
    "14|1|u": "1515",
    "14|1|y": "1515",
    "14|1|z/1": "1515",
    "25|2|": "1517",
    "18|1|c": "1518",
    "18|1|k": "1518",
    "39|3|b": "17",
    "39|3|c": "17",
    "39|3|e": "17",
    "39|3|h": "17",
    "39|5|a": "17",
    "39|5|b": "17",
    "37|5|": "19",
    "13|1|g": "21",
    "13|1|g/1": "21",
    "13|1|i": "21",
    "13|1|i/1": "21",
    "14|1|n": "21",
    "14|1|z": "21",
    "13|1|a": "22",
    "13|1|a/1": "22",
    "13|1|b": "22",
    "13|1|c": "22",
    "14|1|a": "22",
    "14|1|b": "22",
    "14|1|c": "22",
    "9|4|d": "24",
  };

  function resolvePointInfo(row, kor, db, warningsOut) {
    if (row.csatorna === "kozigazgatasi" && kor.jarmuvezeto_ismert === false) {
      warningsOut.push(
        "Közigazgatási objektív felelősség (C2 – üzemben tartóval szembeni eljárás, Kkt. 21. § (1)) esetén közúti közlekedési előéleti pont nem állapítható meg."
      );
      return null;
    }

    var rowId = row.id;
    var rawPont = row.pont;
    var k = row.kresz;
    var kt = k ? [k.szakasz, k.bekezdes, k.pont] : null;
    var tk = tupleKey(kt);

    if (rowId === "b121" || tk === "25|1|") {
      if (kor.halmazatban) {
        return makePontInfo(
          "1514",
          1,
          "236/2000. Korm. r. 1. melléklet 1514 kódszám (csak halmazatként alkalmazható)"
        );
      }
      warningsOut.push(
        "A 236/2000. Korm. r. 1. melléklet 1514 kódszáma (KRESZ 25. § (1) – relatív sebességtúllépés, 1 pont) csak halmazatként alkalmazható; önállóan előéleti pont nem jár."
      );
      return null;
    }

    if (rowId === "b095" && kor.elkovetes_ideje && kor.elkovetes_ideje.trim() < "2026-04-12") {
      return makePontInfo(
        "21",
        4,
        "236/2000. Korm. r. 1/A. melléklet 21 kódszám (2026. április 12. előtti elkövetéskor a 14. § (1) z/2. korlátozott forgalmú övezet megsértése még 4 előéleti ponttal járt)."
      );
    }

    if (rawPont === null || rawPont === undefined) {
      return null;
    }

    if (tk === "43|3|") {
      return makePontInfo(
        "1516",
        5,
        "ÜTKÖZŐ FORRÁSOK: 236/2000. Korm. r. 1. melléklet 1516 kódszám szerint 5 pont (a jogszabály elsőbbséget élvez); a bírságtáblázatban (Szabs. tv. 218. § általános) 6 pont szerepel.",
        6
      );
    }

    if (tk === "29|1|") {
      warningsOut.push(
        "KÓDSZÁM-HATÓKÖR ELTÉRÉS: a KRESZ 29. § (1) (irányváltoztatás) a Szabs. tv. 218. § (1002 kódszám, 6 pont) alá tartozik, de a 236/2000. Korm. r. 1. melléklet 1502 kódszáma (irányjelzés, 3 pont) a teljes 29. §-ra hivatkozik."
      );
      return makePontInfo(
        "1002",
        6,
        "Szabs. tv. 218. § szerint 1002 kódszám (6 pont); ütköző hivatkozás: 1502 kódszám (3 pont, KRESZ 29. §).",
        3
      );
    }

    if (tk === "14|1|d" && row.csatorna === "kozigazgatasi") {
      var teny = row.tenyallas || "";
      var code;
      if (teny.indexOf("a)") === 0 || teny.indexOf("b)") === 0 || teny.indexOf("c)") === 0) {
        code = "1601";
      } else if (teny.indexOf("d)") === 0 || teny.indexOf("e)") === 0) {
        code = "1602";
      } else {
        code = "1603";
      }
      return makePontInfo(
        code,
        rawPont,
        "236/2000. Korm. r. 1/A. melléklet; csak ismert járművezetővel (C1) szembeni bírságnál jár (410/2007. 8/B. § (1))."
      );
    }

    if (tk === "48|4|") {
      var code48 = rowId === "b211" ? "2502" : "2501";
      return makePontInfo(
        code48,
        rawPont,
        "236/2000. Korm. r. 1/A. melléklet; csak a járművezetővel szembeni (C1) eljárásban jár."
      );
    }

    if (tk in KRESZ_TO_CODE) {
      var mappedCode = KRESZ_TO_CODE[tk];
      var tInfo = db.points_by_code[mappedCode] || {};
      var melleklet = tInfo.melleklet || "1";
      var note = "236/2000. Korm. r. " + melleklet + ". melléklet (" + mappedCode + " kódszám)";
      if (tInfo.megjegyzes) {
        note += " – " + tInfo.megjegyzes;
      }
      return makePontInfo(mappedCode, rawPont, note);
    }

    if (row.minosites === "Szabs. tv. 218. §" && Number(rawPont) === 6) {
      return makePontInfo(
        "1002",
        6,
        "236/2000. Korm. r. 1. melléklet 1002 kódszám (Az elsőbbség és az előzés szabályainak megsértése)"
      );
    }

    if (row.minosites === "Szabs. tv. 176. §" && Number(rawPont) === 5) {
      return makePontInfo(
        "13",
        5,
        "236/2000. Korm. r. 1. melléklet 13 kódszám (Engedély nélküli vezetés / átengedés)"
      );
    }

    if (tk === "4|1|c" && row.csatorna === "kozigazgatasi") {
      if (rowId === "b008" || Number(rawPont) === 6) {
        return makePontInfo(
          "2301",
          6,
          "236/2000. Korm. r. 1/A. melléklet 2301 kódszám (156/2009. Korm. r. 11/D. melléklet B:2 mező – gépi meghajtású jármű <= 0,30 g/l)"
        );
      }
      if (rowId === "b009") {
        return makePontInfo(
          "2302",
          8,
          "236/2000. Korm. r. 1/A. melléklet 2302 kódszám (156/2009. Korm. r. 11/D. melléklet B:3 mező – gépi meghajtású jármű > 0,30 g/l)"
        );
      }
      if (rowId === "b010" || rowId === "b011") {
        return makePontInfo(
          "2303",
          8,
          "236/2000. Korm. r. 1/A. melléklet 2303 kódszám (156/2009. Korm. r. 11/D. melléklet B:4 mező – nem gépi meghajtású jármű > 0,50 g/l)"
        );
      }
    }

    if (rowId === "b278") {
      if (kor.konnyu_testi_sertes) {
        return makePontInfo(
          "1202",
          6,
          "236/2000. Korm. r. 1. melléklet 1202 kódszám (A közúti közlekedés rendjének megzavarása könnyű testi sértés okozása esetén)"
        );
      }
      return makePontInfo(
        "1201",
        5,
        "236/2000. Korm. r. 1. melléklet 1201 kódszám (A közúti közlekedés rendjének megzavarása)"
      );
    }

    var btkPointCodeMap = {
      b264: [
        "02",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 02 kódszám (Btk. 234. § – közúti veszélyeztetés)",
      ],
      b265: [
        "03",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 03 kódszám (Btk. 235. § – közúti baleset okozása)",
      ],
      b266: [
        "04",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 04 kódszám (Btk. 236. § – járművezetés ittas állapotban)",
      ],
      b267: [
        "05",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 05 kódszám (Btk. 237. § – járművezetés bódult állapotban)",
      ],
      b268: [
        "06",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 06 kódszám (Btk. 238. § – járművezetés tiltott átengedése)",
      ],
      b269: [
        "07",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 07 kódszám (Btk. 239. § – cserbenhagyás)",
      ],
      b271: [
        "01",
        "2000. évi CXXVIII. tv. (Kpt.) 1. melléklet 01 kódszám (Btk. 166. § – segítségnyújtás elmulasztása közlekedési balesetnél)",
      ],
    };
    if (rowId in btkPointCodeMap) {
      var bEntry = btkPointCodeMap[rowId];
      return makePontInfo(bEntry[0], rawPont, bEntry[1]);
    }

    return makePontInfo(null, rawPont, "Kódszám ellenőrizendő");
  }

  function checkTemporalValidity(kor, pontInfo, warningsOut, rowId) {
    if (!kor.elkovetes_ideje) return;
    var dt = kor.elkovetes_ideje.trim();
    if (dt < "2012-04-15") {
      if (
        pontInfo &&
        (pontInfo.kodszam === "1001" ||
          pontInfo.kodszam === "1002" ||
          pontInfo.kodszam === "1506" ||
          pontInfo.kodszam === "1507")
      ) {
        warningsOut.push(
          "IDŐBELI HATÁLY (236/2000. Korm. r. 5/B. §): 2012. április 15-e előtt elkövetett szabálysértésnél az 1. melléklet 2012. április 15-ig hatályos 1001, 1506 és 1507 kódszám alatti pontszámait kell alkalmazni!"
        );
      } else {
        warningsOut.push(
          "IDŐBELI HATÁLY: 2012. április 15-e előtti elkövetés – a 63/2012. Korm. r. még nem volt hatályban, és a 236/2000. Korm. r. 5/B. § átmeneti szabálya ellenőrizendő."
        );
      }
    } else if (dt < "2021-05-14") {
      warningsOut.push(
        "IDŐBELI HATÁLY (236/2000. Korm. r. 5/C. §): 2021. május 14-e előtt elkövetett szabálysértés elbírálásakor a 2021. május 13-ig hatályos 07 kódszám szabálya alkalmazandó."
      );
    }
    if (dt < "2024-08-01") {
      warningsOut.push(
        "IDŐBELI HATÁLY (data/legal_sources.json): A 63/2012. Korm. r. és a 410/2007. Korm. r. (220/2024. (VII. 31.) Korm. r.) jelenlegi bírságösszegei 2024. augusztus 1-jétől hatályosak; korábbi elkövetésnél a korábbi összeg alkalmazandó."
      );
    }
    if ((rowId === "b209" || rowId === "b210" || rowId === "b211") && dt < "2025-09-18") {
      warningsOut.push(
        "IDŐBELI HATÁLY (410/2007. Korm. r. 8/C. §, 8. melléklet és 58. lábjegyzet): A biztonsági övvel kapcsolatos üzemeltetői objektív felelősséget (C2) a 272/2025. (VIII. 18.) Korm. rendelet 2025. szeptember 18-i hatállyal iktatta be."
      );
    }
    if (
      (rowId === "b080" || rowId === "b086" || rowId === "b095" || rowId === "b242") &&
      dt < "2026-01-01"
    ) {
      warningsOut.push(
        "IDŐBELI HATÁLY (375/2025. (XI. 30.) Korm. rendelet): A 410/2007. Korm. r. 6. mellékletének és a 156/2009. Korm. r. 11/F. mellékletének 100 000 Ft-os közigazgatási bírságtétele 2026. január 1-jétől hatályos; korábbi elkövetésnél a 2025. december 31-ig hatályos szabályok alkalmazandók."
      );
    }
    if ((rowId === "b095" || rowId === "b243") && dt < "2026-04-12") {
      warningsOut.push(
        "IDŐBELI HATÁLY (76/2026. (III. 26.) Korm. rendelet): A KRESZ 48. § (14a) tranzitút-hálózati szabálya (400 000 Ft), valamint a 236/2000. Korm. r. 1/A. melléklet 21-es kódszámának szűkítése 2026. április 12-től hatályos."
      );
    }
  }

  function dedupList(arr) {
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (out.indexOf(arr[i]) === -1) {
        out.push(arr[i]);
      }
    }
    return out;
  }

  function decide(tenyallasKulcs, korulmenyek, db) {
    var kor = normalizeKorulmenyek(korulmenyek);
    var forrasok = (db.legal_sources && db.legal_sources.forrasok) || [];
    var frissitendo = [];
    for (var i = 0; i < forrasok.length; i++) {
      if (forrasok[i].frissitendo) {
        frissitendo.push(forrasok[i].azonosito);
      }
    }
    var adatAllapot = {
      fines_allapot: db.fines_meta.allapot || null,
      jogszabaly_ellenorzes_datuma: (db.legal_sources && db.legal_sources.megjegyzes) || null,
      frissitendo_forrasok: frissitendo,
    };

    if (kor.buncselekmeny_gyanu) {
      return {
        sor_id: null,
        tenyallas: "Bűncselekmény gyanúja (" + String(tenyallasKulcs) + ")",
        jogalap: [
          "2012. évi C. törvény (Btk.) – pl. 239/B. § (eltiltás hatálya alatti vezetés), ittas vezetés, segítségnyújtás elmulasztása",
        ],
        termeszet: "buncselekmeny_gyanu",
        utak: [],
        pont: null,
        figyelmeztetesek: [
          "BŰNCSELEKMÉNY GYANÚJA: szabálysértési vagy közigazgatási bírság nem szabható ki! Megállás és büntetőeljárási intézkedés szükséges.",
          "2012. évi C. törvény (Btk.) hatályos tényállása (pl. 234–240. § közlekedési bűncselekmények, 339. § garázdaság, 370–371. § lopás/rongálás, 462. § értékhatár: > 50 000 Ft) alapján büntetőeljárási intézkedés (feljelentés / előállítás) szükséges.",
        ],
        adat_allapot: adatAllapot,
        merlegeles_megjegyzes: DEFAULT_MERLEGELES_MEGJEGYZES,
      };
    }

    var resolved = resolveRow(tenyallasKulcs, kor, db);
    var row = resolved.row;
    if (!row) {
      return {
        sor_id: null,
        tenyallas: Array.isArray(tenyallasKulcs)
          ? "(" + tenyallasKulcs.join(", ") + ")"
          : String(tenyallasKulcs),
        jogalap: [],
        termeszet: "nincs_adat",
        utak: [],
        pont: null,
        figyelmeztetesek:
          resolved.warnings && resolved.warnings.length > 0
            ? resolved.warnings
            : ["nincs adat – ellenőrizendő"],
        adat_allapot: adatAllapot,
        merlegeles_megjegyzes: DEFAULT_MERLEGELES_MEGJEGYZES,
      };
    }

    var warningsOut = (resolved.warnings || []).concat(row.figyelmeztetesek || []);
    var rowId = row.id;
    var k = row.kresz;
    var kt = k ? [k.szakasz, k.bekezdes, k.pont] : null;
    var tk = tupleKey(kt);

    var tenyLower = (row.tenyallas || "").toLowerCase();
    if (tenyLower.indexOf("bcs") !== -1 || tenyLower.indexOf("bűncselekmény") !== -1) {
      warningsOut.push(
        "ELLENŐRIZENDŐ (SPEC 3/1): A tényállás bűncselekményi elhatárolást érint (pl. eltiltás hatálya alatti vezetés Btk. 239/B. §, bűncselekményi értékhatárt elérő ittasság, segítségnyújtás elmulasztása). Bűncselekmény gyanúja esetén bírság nem szabható ki!"
      );
    }

    if (tk === "4|3|" || tk === "5|4|") {
      warningsOut.push(
        "FIGYELEM: A birsag_tablazat.txt 2. lapja szerint a 326/2011. (XII. 28.) Korm. rendelet (3. § (3), ill. 113. § (1) bb)) alapján helyszínen nem szankcionálható (vezetői engedélynél csak külföldi). Ellenőrizendő!"
      );
    }

    var isNonTrafficSzabs = row.csoport === "Szabs. tv. (Közrendvédelmi / vagyon elleni)";
    if (
      (row.csatorna === "szabalysertesi_fix" || row.csatorna === "szabalysertesi_generalis") &&
      !isNonTrafficSzabs &&
      kor.rend_megzavarasa === true
    ) {
      var gen = db.rules_data.generalis_savok;
      var kod = kor.konnyu_testi_sertes ? "1202" : "1201";
      var pontVal = kor.konnyu_testi_sertes ? 6 : 5;
      var teny219 = kor.konnyu_testi_sertes
        ? "A közúti közlekedés rendjének megzavarása könnyű testi sértés okozása esetén"
        : "A közúti közlekedés rendjének megzavarása";
      warningsOut.push(
        "A Szabs. tv. 219. §-a szerinti közúti közlekedés rendjének megzavarása megállapítva: a 63/2012. Korm. r. szerinti FIX tétel helyett generális bírságsáv és 219. § szerinti pontszám alkalmazandó."
      );
      var utak219 = [
        {
          nev: "helyszini_birsag",
          csatorna: "A_helyszini_birsag",
          osszeg: makeOsszeg({ min: gen.helyszini_min, max: gen.helyszini_max }),
          ellenorzendo_feltetelek: [
            "A helyszíni bírság Szabs. tv.-beli feltételei teljesülnek-e (Szabs. tv. 99. § (1), (3)): az elkövető a szabálysértés elkövetését elismeri és a helyszíni bírság kiszabását aláírásával tudomásul veszi?",
            "Elkövető távollétében kiszabható helyszíni bírság (Szabs. tv. 100. § (1), gépjármű üzemben tartójának megküldve) – megjegyzés: nem preferált intézkedés.",
          ],
        },
        {
          nev: "szabalysertesi_eljaras",
          csatorna: "B_szabalysertesi_penzbirsag",
          osszeg: makeOsszeg({
            min: gen.szabalysertesi_penzbirsag_min,
            max: gen.szabalysertesi_penzbirsag_max,
          }),
          ellenorzendo_feltetelek: [
            "Szabálysértési eljárás lefolytatása, ha helyszíni bírság nem szabható ki (pl. az elkövető nem ismeri el a szabálysértést vagy megtagadja az aláírást – Szabs. tv. 100. § (2)).",
          ],
        },
      ];
      var pont219 = makePontInfo(
        kod,
        pontVal,
        "236/2000. Korm. r. 1. melléklet " + kod + " kódszám (" + teny219 + ")"
      );
      checkTemporalValidity(kor, pont219, warningsOut, rowId);
      return {
        sor_id: rowId,
        tenyallas: row.tenyallas + " -> " + teny219 + " (Szabs. tv. 219. §)",
        jogalap: [
          row.kresz ? "KRESZ " + row.jogforras : String(row.jogforras),
          "2012. évi II. törvény (Szabs. tv.) 219. §",
          "236/2000. (XII. 23.) Korm. rendelet 1. melléklet (" + kod + " kódszám)",
        ],
        termeszet: "szabalysertes",
        utak: utak219,
        pont: pont219,
        figyelmeztetesek: dedupList(warningsOut),
        adat_allapot: adatAllapot,
        merlegeles_megjegyzes: DEFAULT_MERLEGELES_MEGJEGYZES,
      };
    }

    var pontInfo = resolvePointInfo(row, kor, db, warningsOut);
    checkTemporalValidity(kor, pontInfo, warningsOut, rowId);

    var utak = [];
    var jogalap = [];
    if (row.jogforras) {
      var prefix = row.kresz ? "1/1975. (II. 5.) KPM–BM együttes rendelet (KRESZ) " : "";
      jogalap.push(prefix + row.jogforras);
    }
    if (row.minosites) {
      jogalap.push(String(row.minosites));
    }

    var csatorna = row.csatorna;
    var termeszet = "nincs_adat";

    if (csatorna === "szabalysertesi_fix" || csatorna === "szabalysertesi_generalis") {
      termeszet = "szabalysertes";
      var st = row.szabs_tv;
      var feltetelekA;
      var feltetelekB;
      if (isNonTrafficSzabs) {
        feltetelekA = [
          "A helyszíni bírság Szabs. tv.-beli feltételei teljesülnek-e (Szabs. tv. 99. § (1), (3)): az elkövető a szabálysértés elkövetését elismeri és a helyszíni bírság kiszabását aláírásával tudomásul veszi?",
          "A hatóság megítélése alapján helyszíni bírság kiszabása indokolt-e, vagy a cselekmény csekély súlyára tekintettel szóbeli figyelmeztetés alkalmazható (Szabs. tv. 99. § (2), 100/A. §)?",
        ];
        feltetelekB = [
          "A helyszíni bírság Szabs. tv.-beli feltételei nem teljesülnek (pl. az elkövető nem ismeri el a szabálysértést vagy megtagadja az aláírást – Szabs. tv. 100. § (2)), vagy szabálysértési eljárás (feljelentés / elzárással is büntethető tényállásnál őrizetbe vétel – Szabs. tv. 73. §) indokolt?",
        ];
      } else {
        feltetelekA = [
          "A helyszíni bírság Szabs. tv.-beli feltételei teljesülnek-e (Szabs. tv. 99. § (1), (3)): az elkövető a szabálysértés elkövetését elismeri és a helyszíni bírság kiszabását aláírásával tudomásul veszi?",
          "Elkövető távollétében kiszabható helyszíni bírság (Szabs. tv. 100. § (1), gépjármű üzemben tartójának megküldve) – megjegyzés: nem preferált intézkedés.",
          "A hatóság megítélése alapján helyszíni bírság kiszabása indokolt-e (63/2012. Korm. r. 1–2. §), vagy csekély súly esetén szóbeli figyelmeztetés alkalmazható (Szabs. tv. 100/A. §)?",
        ];
        feltetelekB = [
          "A helyszíni bírság Szabs. tv.-beli feltételei nem teljesülnek (pl. az elkövető nem ismeri el a szabálysértést vagy megtagadja az aláírást – Szabs. tv. 100. § (2)), vagy szabálysértési eljárás indítása indokolt?",
          "A hatóság megítélése alapján pénzbírság kiszabása indokolt-e (63/2012. Korm. r. 1–2. §)?",
        ];
      }

      if (csatorna === "szabalysertesi_fix") {
        jogalap.push(
          "63/2012. (IV. 2.) Korm. rendelet 1–2. § és mellékletei (kötelező mértékű FIX bírság)"
        );
        if (row.minosites === "Szabs. tv. 218. §" || row.minosites === "Szabs. tv. 224. §") {
          var q219 =
            "A Szabs. tv. 219. §-a szerinti 'közúti közlekedés rendjének megzavarása' nem állapítható meg (ha megállapítható: 219. § generális sáv + 5/6 pont alkalmazandó).";
          feltetelekA.push(q219);
          feltetelekB.push(q219);
        }

        var baseHf = Math.trunc(Number(st.helyszini_fix));
        var pf = Math.trunc(Number(st.penzbirsag_fix));
        var maxHf =
          db.rules_data &&
          db.rules_data.generalis_savok &&
          db.rules_data.generalis_savok.helyszini_ismetelt_max
            ? Math.trunc(Number(db.rules_data.generalis_savok.helyszini_ismetelt_max))
            : 90000;

        var hf = baseHf;
        var hfNote = null;
        if (kor.ismetelt_6_honapon_belul === 1) {
          var rawHf1 = 2 * baseHf;
          hf = Math.min(rawHf1, maxHf);
          if (rawHf1 > maxHf) {
            hfNote =
              "6 hónapon belül korábban 1 FIX bírság: 2 × " +
              baseHf +
              " Ft = " +
              rawHf1 +
              " Ft, de a Szabs. tv. 99. § (7) és (2) szerinti helyszíni bírságmaximum miatt " +
              hf +
              " Ft";
          } else {
            hfNote =
              "6 hónapon belül korábban 1 FIX bírság: 2 × " +
              baseHf +
              " Ft = " +
              hf +
              " Ft (Szabs. tv. 99. § (7))";
          }
          warningsOut.push(hfNote);
        } else if (kor.ismetelt_6_honapon_belul >= 2) {
          var rawHf2 = 3 * baseHf;
          hf = Math.min(rawHf2, maxHf);
          if (rawHf2 > maxHf) {
            hfNote =
              "6 hónapon belül korábban 2 vagy több FIX bírság: 3 × " +
              baseHf +
              " Ft = " +
              rawHf2 +
              " Ft, de a Szabs. tv. 99. § (7) és (2) szerinti helyszíni bírságmaximum miatt " +
              hf +
              " Ft";
          } else {
            hfNote =
              "6 hónapon belül korábban 2 vagy több FIX bírság: 3 × " +
              baseHf +
              " Ft = " +
              hf +
              " Ft (Szabs. tv. 99. § (7))";
          }
          warningsOut.push(hfNote);
        }

        utak.push({
          nev: "helyszini_birsag",
          csatorna: "A_helyszini_birsag",
          osszeg: makeOsszeg({ fix: hf, megjegyzes: hfNote }),
          ellenorzendo_feltetelek: feltetelekA,
        });
        utak.push({
          nev: "szabalysertesi_eljaras",
          csatorna: "B_szabalysertesi_penzbirsag",
          osszeg: makeOsszeg({ fix: pf }),
          ellenorzendo_feltetelek: feltetelekB,
        });
      } else {
        if (isNonTrafficSzabs) {
          jogalap.push(
            "2012. évi II. törvény (Szabs. tv.) 11. § (1) és 99. § (2) (helyszíni bírság és szabálysértési pénzbírság mértéke)"
          );
        }
        var hMin = Math.trunc(Number(st.helyszini_min));
        var hMax = Math.trunc(Number(st.helyszini_max));
        var hNote = null;
        if (isNonTrafficSzabs && kor.ismetelt_6_honapon_belul >= 1) {
          hMax =
            db.rules_data &&
            db.rules_data.generalis_savok &&
            db.rules_data.generalis_savok.helyszini_ismetelt_max
              ? Math.trunc(Number(db.rules_data.generalis_savok.helyszini_ismetelt_max))
              : 90000;
          hNote =
            "Ismételt szabálysértés (Szabs. tv. 99. § (2) és (10)): a helyszíni bírság felső határa " +
            hMax +
            " Ft";
          warningsOut.push(hNote);
        }

        utak.push({
          nev: "helyszini_birsag",
          csatorna: "A_helyszini_birsag",
          osszeg: makeOsszeg({ min: hMin, max: hMax, megjegyzes: hNote }),
          ellenorzendo_feltetelek: feltetelekA,
        });
        utak.push({
          nev: "szabalysertesi_eljaras",
          csatorna: "B_szabalysertesi_penzbirsag",
          osszeg: makeOsszeg({ min: st.penzbirsag_min, max: st.penzbirsag_max }),
          ellenorzendo_feltetelek: feltetelekB,
        });
      }
    } else if (csatorna === "kozigazgatasi") {
      termeszet = "kozigazgatasi";
      var kz = row.kozig;
      var kh = kz.jarmuvezeto_helyszini;
      var ko = kz.uzemelteto_objektiv;
      var utkozoKozig = rowId === "b070" ? 315000 : null;
      var seatbeltObjMap = { b209: 20000, b210: 30000, b211: 40000 };

      var hasC1 = kh !== null && kh !== undefined;
      var hasC2 = (ko !== null && ko !== undefined) || rowId in seatbeltObjMap;

      var includeC1 =
        (kor.jarmuvezeto_ismert === true || kor.jarmuvezeto_ismert === null || !hasC2) &&
        hasC1;
      var includeC2 =
        (kor.jarmuvezeto_ismert === false || kor.jarmuvezeto_ismert === null || !hasC1) &&
        hasC2;

      if (includeC1) {
        jogalap.push(
          "1988. évi I. törvény (Kkt.) 20. § (1) k) és 156/2009. (VII. 29.) Korm. rendelet (11/A–11/F. melléklet)"
        );
        var c1Feltetelek = [
          "A járművezető személye a helyszíni ellenőrzés vagy az eljárás során ismert (410/2007. Korm. r. 8/B. § (2)–(3)).",
        ];
        if (pontInfo !== null) {
          c1Feltetelek.push(
            "410/2007. Korm. r. 8/B. § (1): a határozatban tájékoztatni kell az ügyfelet a jogsértéshez rendelt előéleti pontról."
          );
        }
        utak.push({
          nev: "kozigazgatasi_birsag_jarmuvezeto",
          csatorna: "C1_kozig_jarmuvezeto",
          osszeg: makeOsszeg({
            fix: kh,
            utkozo_forras_fix: utkozoKozig,
            megjegyzes: utkozoKozig
              ? "156/2009. Korm. r. 11/B. melléklet 3. f) sor (C1): 312 000 Ft; 410/2007. Korm. r. 1. melléklet 3.6. f) sor (C2): 315 000 Ft"
              : null,
          }),
          ellenorzendo_feltetelek: c1Feltetelek,
        });
      }

      if (includeC2) {
        jogalap.push(
          "1988. évi I. törvény (Kkt.) 21. § (1) és 410/2007. (XII. 29.) Korm. rendelet"
        );
        var c2Feltetelek = [
          "A járművezető személye ismeretlen (automatikus/kamerás felvétel, objektív üzemben tartói felelősség); előéleti pont nem jár.",
          "410/2007. Korm. r. 8/B. § (2)–(3): ha a járművezető ismertté válik (pl. kimentés), az üzemben tartói bírság nem szabható ki.",
          "410/2007. Korm. r. 8/B. § (4): ha a járművezetővel szemben már kiszabtak Kkt. 20. § szerinti bírságot, az eljárás nem folytatható.",
        ];
        if (rowId in seatbeltObjMap && (ko === null || ko === undefined)) {
          var pdfVal = seatbeltObjMap[rowId];
          utak.push({
            nev: "kozigazgatasi_birsag_uzembentarto",
            csatorna: "C2_kozig_uzembentarto",
            osszeg: makeOsszeg({
              fix: pdfVal,
              megjegyzes:
                "410/2007. Korm. r. 8/C. § és 8. melléklet (2025-09-18-tól): " + pdfVal + " Ft.",
            }),
            ellenorzendo_feltetelek: c2Feltetelek,
          });
        } else if (ko !== null && ko !== undefined) {
          var primaryKo = rowId === "b070" ? 315000 : Math.trunc(Number(ko));
          var conflictKo = rowId === "b070" ? 312000 : null;
          var koMegjegyzes = null;
          if (rowId === "b070") {
            koMegjegyzes =
              "ÜTKÖZŐ FORRÁSOK: 410/2007. Korm. r. 1. melléklet 3.6. f) sor (C2) szerint 315 000 Ft; 156/2009. Korm. r. 11/B. melléklet 3. f) sor (C1) és bírságtáblázat szerint 312 000 Ft.";
          } else if (rowId in seatbeltObjMap) {
            koMegjegyzes =
              "410/2007. Korm. r. 8/C. § és 8. melléklet (2025-09-18-tól): " + primaryKo + " Ft.";
          }
          utak.push({
            nev: "kozigazgatasi_birsag_uzembentarto",
            csatorna: "C2_kozig_uzembentarto",
            osszeg: makeOsszeg({
              fix: primaryKo,
              utkozo_forras_fix: conflictKo,
              megjegyzes: koMegjegyzes,
            }),
            ellenorzendo_feltetelek: c2Feltetelek,
          });
        }
      }
    } else if (csatorna === "buncselekmeny") {
      termeszet = "buncselekmeny_gyanu";
      warningsOut.unshift(
        "BŰNCSELEKMÉNY (2012. évi C. törvény – Btk.): szabálysértési vagy közigazgatási bírság NEM szabható ki! Büntetőeljárási intézkedés (feljelentés / tettenérés esetén elfogás és előállítás) szükséges."
      );
    }

    if (pontInfo !== null) {
      jogalap.push(
        pontInfo.kodszam
          ? "236/2000. (XII. 23.) Korm. rendelet (" + pontInfo.kodszam + " kódszám)"
          : "236/2000. (XII. 23.) Korm. rendelet"
      );
    }

    return {
      sor_id: rowId,
      tenyallas: row.tenyallas,
      jogalap: jogalap,
      termeszet: termeszet,
      utak: utak,
      pont: pontInfo,
      figyelmeztetesek: dedupList(warningsOut),
      adat_allapot: adatAllapot,
      merlegeles_megjegyzes: DEFAULT_MERLEGELES_MEGJEGYZES,
    };
  }

  function stripAccents(text) {
    return String(text || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  var TOKEN_SYNONYMS = {
    kgfb: ["kgfb", "kotelezo gepjarmu-felelossegbiztositas"],
    biztositas: ["kgfb", "felelossegbiztositas", "biztositot"],
    jogsi: ["vezetoi engedely", "engedely nelkuli vezetes", "szabs. tv. 176"],
    jogositvany: ["vezetoi engedely", "engedely nelkuli vezetes", "szabs. tv. 176"],
    forgalmi: ["forgalmi engedely"],
    stoptabla: ["allj! elsobbsegadas kotelezo", "allj!elsobbsegadas kotelezo"],
    stop: ["allj! elsobbsegadas kotelezo", "allj!elsobbsegadas kotelezo"],
    macisajt: ["elsobbsegadas kotelezo"],
    buszsav: ["autobusz-forgalmi sav"],
    szemelyi: ["szemelyazonossag igazolasaval"],
    igazoltatas: ["szemelyazonossag igazolasaval"],
    szemeteles: ["koztisztasagi szabalysertes", "szemetel"],
    csikk: ["koztisztasagi szabalysertes"],
    buntetofekezes: ["kozuti veszelyeztetes", "btk. 234"],
    leszoritas: ["kozuti veszelyeztetes", "btk. 234"],
    koccanas: ["szabs. tv. 219", "rendjenek megzavarasa", "helyszinelhagyas"],
    baleset: ["btk. 235", "szabs. tv. 219", "helyszinelhagyas", "cserbenhagyas"],
    kes: ["kkve", "198. §"],
    gazspray: ["kkve", "198. §"],
    vipera: ["kkve", "198. §"],
    boxer: ["kkve", "198. §"],
    kodlampa: ["kodfenyszoro"],
    zebra: ["gyalogos-atkelohely", "kijelolt gyalogos"],
    telefon: ["mobil radiotelefon"],
    mobil: ["mobil radiotelefon"],
    ov: ["biztonsagi ov"],
    muszaki: ["muszaki ervenyessegi"],
    szonda: ["ittas vezetes", "levegoalk"],
  };

  function tokenMatchesHaystack(tok, haystack) {
    if (haystack.indexOf(tok) !== -1) {
      return tok;
    }
    var syns = TOKEN_SYNONYMS[tok] || [];
    for (var s = 0; s < syns.length; s++) {
      if (haystack.indexOf(syns[s]) !== -1) {
        return syns[s];
      }
    }
    return null;
  }

  function searchOffenses(query, options, db) {
    var opts = options || {};
    var rows = db.fines_rows.slice();

    if (opts.only_non_kresz) {
      rows = rows.filter(function (r) {
        return !r.kresz;
      });
    } else if (opts.only_kresz) {
      rows = rows.filter(function (r) {
        return Boolean(r.kresz);
      });
    }

    var q = String(query || "").trim();
    if (!q) {
      return opts.limit ? rows.slice(0, opts.limit) : rows;
    }

    if (q in db.fines_by_id) {
      var direct = db.fines_by_id[q];
      if (rows.indexOf(direct) !== -1) {
        return [direct];
      }
    }

    var kt = parseKreszKey(q);
    if (kt !== null) {
      var sz = kt[0],
        bek = kt[1],
        pt = kt[2];
      var kreszMatches = rows.filter(function (r) {
        var rk = r.kresz;
        if (!rk) return false;
        if (rk.szakasz !== sz) return false;
        if (bek !== null && rk.bekezdes !== bek) return false;
        if (pt !== null && rk.pont !== pt) return false;
        return true;
      });
      if (kreszMatches.length > 0) {
        return opts.limit ? kreszMatches.slice(0, opts.limit) : kreszMatches;
      }
    }

    var qClean = q.replace(/[.§\s]+$/g, "");
    if (/^\d+(?:\/[A-Za-z])?$/.test(qClean)) {
      var secMatches = rows.filter(function (r) {
        return r.kresz && r.kresz.szakasz.toLowerCase() === qClean.toLowerCase();
      });
      if (secMatches.length > 0) {
        return opts.limit ? secMatches.slice(0, opts.limit) : secMatches;
      }
    }

    var tokens = stripAccents(q)
      .split(/\s+/)
      .filter(Boolean);
    var scored = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var haystack = stripAccents(
        [
          r.jogforras || "",
          r.tenyallas || "",
          r.szulo_cim || "",
          r.csoport || "",
          r.minosites || "",
        ].join(" ")
      );
      var matchedTerms = [];
      var allMatch = true;
      for (var tkIdx = 0; tkIdx < tokens.length; tkIdx++) {
        var mTerm = tokenMatchesHaystack(tokens[tkIdx], haystack);
        if (mTerm === null) {
          allMatch = false;
          break;
        }
        matchedTerms.push(mTerm);
      }
      if (allMatch) {
        var score = 0;
        var tenyNorm = stripAccents(r.tenyallas || "");
        var jfNorm = stripAccents(r.jogforras || "");
        for (var t = 0; t < matchedTerms.length; t++) {
          var mTok = matchedTerms[t];
          if (jfNorm.indexOf(mTok) !== -1) score += 3;
          if (tenyNorm.indexOf(mTok) === 0) score += 2;
          else if (tenyNorm.indexOf(mTok) !== -1) score += 1;
        }
        scored.push({ score: score, row: r });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0;
    });

    var results = scored.map(function (item) {
      return item.row;
    });
    return opts.limit ? results.slice(0, opts.limit) : results;
  }

  function listNonKreszOffenses(db) {
    return searchOffenses("", { only_non_kresz: true }, db);
  }

  function calculateCombinedPoints(pontok) {
    var valid = (pontok || [])
      .map(function (p) {
        return Math.trunc(Number(p));
      })
      .filter(function (p) {
        return p > 0;
      });
    if (valid.length === 0) return 0;
    if (valid.length === 1) return valid[0];
    valid.sort(function (a, b) {
      return b - a;
    });
    var highest = valid[0];
    var othersHalf = 0;
    for (var i = 1; i < valid.length; i++) {
      othersHalf += Math.trunc((valid[i] + 1) / 2);
    }
    return highest + othersHalf;
  }

  return {
    createDatabase: createDatabase,
    parseKreszKey: parseKreszKey,
    decide: decide,
    searchOffenses: searchOffenses,
    listNonKreszOffenses: listNonKreszOffenses,
    calculateCombinedPoints: calculateCombinedPoints,
  };
});
