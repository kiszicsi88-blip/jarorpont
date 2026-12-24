/**
 * JárőrPont – Ékezet- és szinonimabarát gyorskereső modul (js/search.js).
 * Egyszerre képes keresni az eljárási/taktikai kártyákban és a bírságoló adatbázisában.
 */
(function (root) {
  "use strict";

  // Gyakori terepi szinonimák és rövidítések ékezet nélkül
  var SZINONIMAK = {
    jogsi: ["vezetoi engedely", "engedely nelkuli", "eltiltas", "326/2011"],
    jogositvany: ["vezetoi engedely", "engedely nelkuli", "eltiltas"],
    pia: ["ittas", "alkohol", "szonda", "0,25"],
    reszeg: ["ittas", "alkohol", "szonda", "btk. 236"],
    szonda: ["alkohol", "ittas", "legalkohol", "vervetel"],
    drog: ["kabitoszer", "bodult", "btk. 176", "btk. 237"],
    fegyver: ["lofegyver", "kkve", "rtv. 52", "rtv. 54"],
    kes: ["kkve", "8 cm", "175/2003", "rugoskes"],
    lakas: ["maganlakas", "rtv. 39", "bebocsatas", "maganlaksertes"],
    bilincs: ["rtv. 48", "kenyszerito", "atvizsgalas"],
    gyerek: ["gyermekkoru", "14 ev", "iskolakerulo", "fiatalkoru"],
    csalad: ["hozzatartozo", "tavoltartas", "72 ora", "hketv"],
    kordon: ["helyszinbiztositas", "szabs. tv. 216", "lezaras"],
    pénz: ["vesztegetes", "korrupcio", "birsag"],
    penz: ["vesztegetes", "korrupcio", "birsag"],
    forgalmi: ["forgalmi engedely", "muszaki", "kgfb", "326/2011"],
    rendszam: ["rendszamtabla", "326/2011", "talalt targy"],
    roller: ["motoros roller", "54/a", "54/b", "54/c", "682/2026", "kgfb"],
    eroller: ["motoros roller", "54/a", "54/b", "54/c", "682/2026"],
    berroller: ["motoros roller", "20 km/h", "54/a", "682/2026"],
    sisak: ["bukosisak", "motoros roller", "54/a", "54/b"]
  };

  function ekezetNelkul(szoveg) {
    return String(szoveg || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function kartyaKeresoSzoveg(kartya) {
    var reszek = [
      kartya.fejezet || "",
      kartya.cim || "",
      kartya.rovid_leiras || "",
      (kartya.jogalapok || []).join(" "),
      (kartya.kulcsszavak || []).join(" "),
      (kartya.figyelmeztetesek || []).join(" "),
      (kartya.ellenorzolista || []).join(" "),
      (kartya.pontok || []).join(" ")
    ];
    if (kartya.tablazat && Array.isArray(kartya.tablazat.sorok)) {
      reszek.push(kartya.tablazat.cim || "");
      for (var i = 0; i < kartya.tablazat.sorok.length; i++) {
        reszek.push(kartya.tablazat.sorok[i].join(" "));
      }
    }
    return ekezetNelkul(reszek.join(" "));
  }

  /**
   * Eljárási kártyák keresése és pontozása relevancia szerint.
   */
  function keresKartyakat(kartyak, kereses, kategoriaId) {
    var lista = Array.isArray(kartyak) ? kartyak : [];
    var q = ekezetNelkul(kereses).trim();

    var szurt = lista.filter(function (k) {
      if (kategoriaId && kategoriaId !== "osszes" && k.kategoria !== kategoriaId) {
        return false;
      }
      return true;
    });

    if (!q) {
      return szurt;
    }

    var szavak = q.split(/\s+/).filter(Boolean);
    var eredmeny = [];

    for (var i = 0; i < szurt.length; i++) {
      var k = szurt[i];
      var teljes = kartyaKeresoSzoveg(k);
      var cimNorm = ekezetNelkul(k.cim);
      var jogNorm = ekezetNelkul((k.jogalapok || []).join(" "));
      var kulcsNorm = ekezetNelkul((k.kulcsszavak || []).join(" "));

      var pont = 0;
      var mindenEgyezik = true;

      for (var s = 0; s < szavak.length; s++) {
        var szo = szavak[s];
        var szoTalalat = false;

        if (cimNorm.indexOf(szo) !== -1) {
          pont += 12;
          szoTalalat = true;
        }
        if (jogNorm.indexOf(szo) !== -1) {
          pont += 10;
          szoTalalat = true;
        }
        if (kulcsNorm.indexOf(szo) !== -1) {
          pont += 8;
          szoTalalat = true;
        }
        if (teljes.indexOf(szo) !== -1) {
          pont += 3;
          szoTalalat = true;
        }

        // Szinonimák vizsgálata, ha a szó közvetlenül nem egyezett
        if (!szoTalalat && SZINONIMAK[szo]) {
          var szinLista = SZINONIMAK[szo];
          for (var z = 0; z < szinLista.length; z++) {
            if (teljes.indexOf(ekezetNelkul(szinLista[z])) !== -1) {
              pont += 5;
              szoTalalat = true;
              break;
            }
          }
        }

        if (!szoTalalat) {
          mindenEgyezik = false;
          break;
        }
      }

      if (mindenEgyezik && pont > 0) {
        eredmeny.push({ kartya: k, pont: pont });
      }
    }

    eredmeny.sort(function (a, b) {
      return b.pont - a.pont;
    });

    return eredmeny.map(function (item) {
      return item.kartya;
    });
  }

  root.JarorSearch = {
    ekezetNelkul: ekezetNelkul,
    keresKartyakat: keresKartyakat
  };
})(window);
