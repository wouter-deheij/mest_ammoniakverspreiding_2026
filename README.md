# StalEmissies 2026

Ammoniakemissie uit een melkveestal: **mestkelder → stallucht → verspreiding**. Dit is de React/TypeScript-opvolger van de Python/Streamlit-code uit 2025 (`Emissies_Boer_2025/`).

## Mappen

| Map | Inhoud |
|---|---|
| `app/` | React-app (Vite + TypeScript). Rekenkern in `app/src/core/`, los van de UI |
| `app/src/core/legacy/` | Exacte port van de Python-modellen (inclusief bekende fouten) voor vergelijking |
| `app/src/core/__golden__/` | Referentie-uitkomsten uit de originele Python-code |
| `reference/` | Script dat de referentie-uitkomsten genereert |
| `docs/` | Evaluatie, migratieplan, literatuur |
| `Emissies_Boer_2025/` | Originele Python-code (alleen-lezen) |

## Gebruik

```bash
cd app
npm install        # eenmalig
npm run dev        # lokaal op http://localhost:5173
npm test           # alle rekentests (o.a. TypeScript vs. Python)
npm run build      # statische productie-build in app/dist
```

Referenties opnieuw genereren (vereist Python met numpy, scipy en pandas):

```bash
python3 reference/generate_reference.py
```

## Status

- [x] Fase 0: skelet, tests en referenties
- [x] Fase 1: rekenkern (eenheden, chemie, RK45 gelijk aan scipy) en legacy-ports van kelder, stal en pluim, getest tegen Python
- [x] Fase 2 (deel 1): modellen 2026 in `app/src/core/models/` met twee-filmoverdracht en Henry(T) (`transfer.ts`), een stal met vloer, kelderlucht en ventilatie (quasi-stationair), een kelder met gekoppelde emissie, sluitende N-balans en leegpompen, en een pluim met virtuele bron, source depletion en depositie in mol N/ha/jaar. In de app te wisselen met de legacy-versie.
- [x] Fase 2 (deel 2a): invoerreeksen (constant, seizoen, CSV, met ruis), Monte Carlo met onzekerheidsbanden, en de keten kelder ↔ stal → pluim (`models/chain.ts`, vaste-puntiteratie, N-stromen als Sankey in het tabblad Keten)
- [x] Fase 2 (deel 2b): meteorologische statistiek (`models/meteo.ts`): windroos × Pasquill-klasse, sectorgemiddelde pluim, KNMI-uurgegevens met Pasquill–Turner-stabiliteit, jaargemiddelde concentratie- en depositiekaarten (tabblad Jaargemiddelde)
- [x] Fase 2 (deel 2c): dynamisch urineplasmodel (`models/vloer.ts`, Monteny 2000/Snoek 2016): Michaelis-Menten-ureumomzetting met Arrhenius, Poisson-bedekking van plassen (verwachting exact, plus stochastische simulatie), mestschuif, standaard vloermodel in Stal en Keten
- [x] Extra's: depositie in mol N en kg N, asschalen (lin/log/log-log), achtergrond aan/uit, depositie-integraal over een gebied. Zie `docs/03_Features_en_verbeteringen.md` voor de volledige lijst.
- [x] Top-5 model- en app-features: compensatiepunt (M2), weiden (M6), maatregelen (M7), dagritme (M4), Morris-gevoeligheid (M8), pagina 'Over het model' (A6), scenario's opslaan/vergelijken (A1), CSV-export en printrapport (A2), kaart met PDOK/OSM en Natura 2000 (A3), Web Worker (A5). Plus: gebied tekenen op de kaart en cumulatieve emissie.
- [x] Vormgeving als BRP_EmissieGewassen v6 (donker thema), scenario's opslaan, export naar CSV/Excel/PNG
- [x] Andere diersoorten en staltypen: 14 diercategorieën, excretie WUM 2023 en Rav Bijlage 1 (2023), gekopieerd uit BRP v6 naar `app/src/data/`
- [x] Fase 4 (deel 1): kalibratie (M1) tegen WLR 1286/744/1304 en Rav, tabblad Kalibratie; standaardinvoer = gekalibreerd melkkoeprofiel
- [x] Fase 4: stalklimaat (M13) en Rav-systemen mechanistisch (G9), tabblad Rav-systemen
- [ ] Fase 4 (deel 2): vergelijking met OPS/AERIUS; kalibratie varkens/pluimvee op WLR-meetrapporten

`app/node_modules` is uitgesloten van Dropbox-synchronisatie (`com.dropbox.ignored`).
