# JárőrPont – Eljárási és taktikai gyorskereső

Mobilon és asztali böngészőben is gyorsan használható, **bejelentkezés nélküli online webalkalmazás** *(hálózat-első PWA)* az intézkedő rendőrök munkájának támogatására.

> **Fontos jogi figyelmeztetés:** Az alkalmazás tájékoztató jellegű szakmai segédlet, nem hatósági döntés. Minden intézkedés előtt ellenőrizd a hivatkozott jogszabályok hatályosságát a Nemzeti Jogszabálytárban ([njt.hu](https://njt.hu/)). Személyes adatot és intézkedési naplót az alkalmazás nem gyűjt és nem küld szerverre.

## Főbb funkciók
* **Intézkedés:** Színkódolt helyzet-csemperács, fókuszált részletnézet (asztali gépen kétoszlopos Master–Detail), pipálható ellenőrzőlisták, összehasonlító táblázatok és globális kereső.
* **Döntés:** 4 interaktív helyszíni döntési segéd (*Elfogás vs. Előállítás*, *Belépés magánlakásba*, *Ittas/bódult vezetés protokoll*, *Kényszerítő eszköz választó*).
* **Bírságoló:** 279 tételes közlekedési, közrendvédelmi és Btk. elhatárolási adatbázis, Hős KPI-sáv (összeg + előéleti pont), vízszintes KRESZ-jelzőtábla szalag, halmazati pontszámító és hibakereső (Audit) nézet.
* **3 terepi téma:** Nappali (magas kontraszt), Éjszakai (taktikai sötét) és Vörös/Borostyán éjjeli (Stealth OLED) mód.
* **Hálózat-első PWA:** Online mindig a legfrissebb adatokat tölti le; térerővesztés esetén a háttér-gyorsítótárból működik tovább, és telefonon a kezdőképernyőre telepíthető.

## Frissítés (GitHub Pages)
1. Szerkeszd a `data/*.json` fájlokat (pl. `data/fines.json`, `data/intezkedesek.json`).
2. Emeld meg a `CACHE_VERZIO` értékét a `sw.js` fájl tetején (pl. `jarorpont-v6-...`).
3. Ellenőrizd az adatokat és a teszteket:
   ```bash
   python tools/validate_data.py
   python -m pytest tests/test_jarorpont.py -v
   ```
4. Töltsd fel a változtatásokat:
   ```bash
   git add .
   git commit -m "Jogszabályi / tartalmi frissítés"
   git push
   ```

## Helyi indítás
Windows alatt indítsd el az `inditas.bat` fájlt, vagy futtasd:
```bash
python tools/serve.py --port 8080
```
