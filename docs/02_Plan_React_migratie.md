# Plan: van Python/Streamlit naar React (StalEmissies2026)

*Datum: 6 december 2026. Basis: `01_Evaluatie_Python_code_2025.md` en `literatuur/00 - LITERATUURLIJST.md`.*

## 1. Uitgangspunten

1. **Eén gekoppelde keten** in plaats van losse apps: *excretie → kelder (chemie) → emissie (kelder + vloer) → stallucht/ventilatie → pluim/depositie*. Elke stap kan ook los gebruikt worden.
2. **Rekenkern los van de UI**: pure TypeScript-functies zonder React, met tests. De UI roept de kern aan.
3. **Alles in de browser**: geen Python-server nodig. Dat maakt lokaal draaien (`npm run dev`) en later online hosten (statisch, goedkoop) eenvoudig.
4. **Eerst corrigeren, dan uitbreiden**: de fouten uit de evaluatie worden in de nieuwe kern opgelost. De Python-versie blijft beschikbaar als referentie om verschillen te verklaren.
5. **Eenheden expliciet**: alle variabelen met eenheid in de naam/het type (`tan_gN_per_kg`, `flux_g_per_m2_s`), plus conversietests.

## 2. Technische keuzes

| Onderdeel | Keuze | Waarom |
|---|---|---|
| Build/dev | **Vite + React 18/19 + TypeScript** | Snel lokaal, statische build voor hosting |
| Rekenkern | `src/core/` in TypeScript (later evt. eigen package) | Testbaar, herbruikbaar, ook bruikbaar in Node of een API |
| ODE-solvers | Eigen **Dormand-Prince RK45** (niet-stijf) + **Rosenbrock (ROS3/ROS2)** of quasi-stationaire benadering voor ureum (stijf) | Er bestaat geen scipy in JS; deze solvers zijn klein (~200 regels) en goed te testen tegen scipy |
| Zware berekeningen | **Web Worker** (via Comlink) | Monte Carlo en heatmaps blokkeren de UI niet |
| Grafieken | **Plotly.js** (`react-plotly.js`) | Dezelfde figuren als nu (heatmaps, onzekerheidsbanden, subplots), dus herkenbaar |
| Kaart (pluim) | **Leaflet / react-leaflet** met PDOK-achtergrond | Contouren rond een echte stallocatie |
| State | **Zustand** (+ persist naar localStorage/IndexedDB) | Scenario's bewaren zonder backend |
| Formulieren/validatie | **react-hook-form + zod** | Bereiken en waarschuwingen per diersoort uit één schema |
| UI-componenten | Tailwind CSS + shadcn/ui (of Mantine) | Snel een nette, consistente interface |
| Routing | React Router | Eén pagina per module + keten-pagina |
| CSV/Excel | PapaParse, SheetJS | CSV-upload (pH/T/TAN-reeksen), ER/CBS-xlsx omzetten naar JSON |
| PDF-rapport | `@react-pdf/renderer` of print-CSS | Vervangt matplotlib-PDF |
| Tests | **Vitest** (kern), Playwright (UI) | Gouden referentietests tegen Python/scipy |
| Hosting (later) | Netlify/Vercel/Cloudflare Pages (statisch) + eigen domein | Geen server nodig; optioneel later Supabase voor accounts/opslag |

## 3. Mappenstructuur (voorstel)

```
StalEmissies2026/
├── Emissies_Boer_2025/        # Python-origineel (alleen-lezen referentie)
├── docs/                      # evaluatie, plan, literatuur, modelbeschrijving
├── reference/                 # Python-scripts die referentie-JSON maken voor tests
└── app/                       # React-project
    ├── src/core/
    │   ├── units.ts           # conversies (g N ↔ g NH3, mol/m3 ↔ g/kg, ppm ↔ mg/m3)
    │   ├── chemistry.ts       # pKa(T), α(pH,T,EC), Henry Hcc(T)
    │   ├── transfer.ts        # k_G(u,T), k_L, K_ov (twee-film), flux
    │   ├── kinetics.ts        # urease (MM), mineralisatie, T- en pH-functies
    │   ├── solvers/           # rk45.ts, rosenbrock.ts, quadrature.ts
    │   ├── models/
    │   │   ├── kelder.ts      # fed-batch met emissie + leegpompen
    │   │   ├── vloer.ts       # urineplasmodel (Monteny/Snoek)
    │   │   ├── stal.ts        # stallucht quasi-stationair, ventilatie
    │   │   ├── plume.ts       # Gauss: punt/oppervlakte, reflectie, source depletion
    │   │   ├── deposition.ts  # Ra/Rb/Rc, v_d
    │   │   └── chain.ts       # koppeling kelder→vloer→stal→pluim
    │   ├── montecarlo.ts      # seeded RNG, (afgeknotte) normaal, LHS
    │   └── presets/           # melkvee/varkens/kalveren (JSON + bronvermelding)
    ├── src/workers/           # worker-wrappers rond core
    ├── src/features/          # pagina's: kelder, stal, verspreiding, keten, data, omrekenen
    ├── src/components/        # grafieken, invoerpanelen, kaart
    └── tests/                 # vitest + gouden referenties
```

## 4. Fasering

### Fase 0 — Voorbereiding (½–1 dag)
- Git-repository initialiseren; Python-map als referentie bevriezen; oude versies niet meenemen.
- Vite-project in `app/` met TypeScript, ESLint, Prettier en Vitest.
- `reference/`: Python-scripts die per module standaardscenario's draaien en de uitkomsten als JSON opslaan.

### Fase 1 — Rekenkern 1-op-1 + solvers (2–4 dagen)
- RK45 (Dormand-Prince, adaptief) en een stijve solver; testen tegen scipy (`solve_ivp`) op testproblemen.
- De huidige drie modellen **exact** overzetten (inclusief de fouten), met een vlag `legacy: true`. Gouden tests: TS-uitkomst = Python-uitkomst (relatieve tolerantie 1e-4).
- Doel: aantonen dat de vertaling klopt, zodat latere verschillen alleen door de correcties komen.

### Fase 2 — Modelcorrecties (3–6 dagen) — het belangrijkste deel
| # | Correctie | Bron |
|---|---|---|
| 2.1 | Henry-term: `J = K_ov·(Hcc(T)·α·TAN − C_lucht)`, Hcc(T) en pKa(T) volgens Montes et al. (2009) | Ni 1999; Montes 2009 |
| 2.2 | k_G uit luchtsnelheid en temperatuur boven het oppervlak; k_L-relatie; K_ov twee-film | Montes 2009; Monteny 2000 |
| 2.3 | Stallucht quasi-stationair; realistische ventilatie (m³/h per koe, natuurlijk vs. mechanisch); emissie = Q·C_uit; controle ppm-niveau | Monteny 2000; Mosquera 2021 |
| 2.4 | Kelder: emissie gekoppeld aan TAN, pH, T en oppervlak; cumulatieve N-emissie als toestand; g N vs. g NH₃ correct; TAN ≥ 0; leegpompmomenten | Sommer 2006; Kupper 2020 |
| 2.5 | Urease: ureum in mmol ureum/L (factor 2), Vmax/Km herleid naar Muck (1982) / Elzing & Monteny (1997), stijve solver of QSS | Muck 1982; Snoek 2016 |
| 2.6 | **Nieuw: vloercompartiment** (urineplassen: oppervlak, diepte, urease, pH-verloop, urinatiefrequentie, schuiven/spoelen) | Monteny 1998/2000; Snoek 2014/2016 |
| 2.7 | Pluim: **source depletion** in plaats van `exp(−v_d·x/u)` | Overcamp 1976; Hanna 1982 |
| 2.8 | Pluim: oppervlakte/volumebron met σy0, σz0 (virtuele bron), gebouwinvloed nabije veld | Hanna 1982; Theobald 2012 |
| 2.9 | Depositie: v_d = 1/(Ra+Rb+Rc), Rc/compensatiepunt voor NH₃; uitvoer in mol N/ha/jaar | Wesely 1989; Massad 2010; OPS/DEPAC |
| 2.10 | Meteorologie: windroos × stabiliteitsklassen (KNMI-statistiek) → jaargemiddelde concentratie- en depositiekaart | OPS (Van Jaarsveld 2004; Sauter 2025) |

Elke correctie krijgt een test: N-massabalans sluit (< 0,1 %), gasfase nooit boven Henry-evenwicht, pluim integreert naar Q (zonder depositie), dimensieanalyse.

### Fase 3 — UI per module (4–6 dagen)
- **Kelder**: invoer (dier, aantal, productie, samenstelling), omgevingsdata (vast/ruis/CSV), grafieken volume, concentraties, totalen, cumulatieve emissie, N-balans.
- **Stal**: vloer + kelder, ventilatie, uitvoer kg NH₃/dierplaats/jaar naast Rav-referentie en meetdata.
- **Verspreiding**: lijnplots, xz/xy-heatmaps, kaart met contouren, depositie, Monte Carlo-banden.
- **Keten**: één scenario dat alles doorrekent, met een Sankey-diagram van de N-stromen.
- Scenario's opslaan/laden/exporteren (JSON), CSV-export, PDF-rapport.

### Fase 4 — Validatie en kalibratie (doorlopend, 3–5 dagen)
- Vergelijking met Rav-emissiefactoren (Ogink et al. 2014), WLR-metingen (Mosquera et al. 2021; Van Dooren et al. 2022) en NEMA-emissiefracties.
- Pluim vergelijken met OPS/AERIUS voor een standaardstal (en met Theobald et al. 2012 voor <1 km).
- Gevoeligheidsanalyse (Sobol/Morris) in de worker; documenteren welke parameters ertoe doen (vgl. Snoek 2012/2014).

### Fase 5 — Aanvullende modules (optioneel)
- Data-viewers ER/CBS: xlsx → JSON bij build, filterbare tabellen en grafieken.
- Omrekentool, mestopslag buiten (echte Karunarathne/Kupper-aanpak), mestaanwending via ALFAM2 (Hafner et al. 2019/2025).

### Fase 6 — Online (1–2 dagen)
- Statische build op Netlify/Vercel/Cloudflare Pages, eigen domein, HTTPS.
- Eenvoudige analytics (privacyvriendelijk), versie- en bronvermelding in de app ("Over het model").
- Later optioneel: accounts en gedeelde scenario's (Supabase), of een API voor zware batch-runs.

## 5. Risico's en aandachtspunten

| Risico | Maatregel |
|---|---|
| Numerieke verschillen JS vs. scipy | Gouden tests met tolerantie; eigen solvers testen op standaardproblemen |
| Stijfheid van de urease-kinetiek | Rosenbrock-solver of quasi-stationaire ureumbenadering |
| Modelcorrecties veranderen eerdere uitkomsten (rapporten/FoodLog) | Legacy-modus behouden en verschillen in een notitie verklaren |
| Rekentijd bij heatmaps of Monte Carlo | Web Worker, gevectoriseerde grids, progressieve resolutie |
| Parameteronzekerheid (urease, k_G, plasoppervlak) | Bronvermelding per parameter in presets, en Monte Carlo/gevoeligheidsanalyse |
| Online gebruik als "officieel" rekenmiddel | Duidelijke disclaimer: onderzoeksmodel, geen vervanging van AERIUS/Rav |

## 6. Eerste concrete stappen

1. Git-repository + Vite/TS/Vitest-skelet in `app/`.
2. `core/units.ts` + `core/chemistry.ts` met tests (Emerson-pKa, Henry(T) volgens Montes 2009).
3. RK45 in TS + vergelijking met scipy.
4. Gouden referentie-JSON uit de drie Python-modellen.
5. Daarna fase 2.1–2.4 (Henry, ventilatie, kelder), want die bepalen de orde van grootte van alle uitkomsten.

Totale inschatting tot een werkende lokale versie met gecorrigeerde keten: **ca. 3–4 weken** werk; online zetten daarna 1–2 dagen.
