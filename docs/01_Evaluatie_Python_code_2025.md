# Evaluatie Python-code *Emissies_Boer_2025*

*Datum: 6 december 2026 — beoordeelde map: `Emissies_Boer_2025/`*

## 1. Overzicht van wat er staat

| Module | Actuele versie | Regels | Functie |
|---|---|---|---|
| Mestkelder (chemie) | `De_mest_kelder_Chemie/mestkelder_app_v1_5.py` (+ `kinetics.py`, `ode_system.py`, `visualization.py`) | ~1450 + 1260 | Fed-batch reactor: ureum → TAN (urease, Michaelis-Menten), org-N → TAN (mineralisatie), emissie |
| Kelder → stallucht | `Ammoniak_naar_Stal_Lucht/Ammoniak_uit_Mest_v1_4.py` | ~1400 | "Drielagen"-model: mest → grenslaag → stallucht → ventilatie |
| Verspreiding | `Gaussian_Plumes/` (streamlit_app + models + utils) | ~2400 | Gaussische pluim: klassiek / reflectie / depositie, Monte Carlo, scenario-database |
| Mestopslag buiten | `Mest_opslag_buiten/Mestopslag_buiten_v1.py` | 143 | Illustratie Karunarathne et al. 2020 (vereenvoudigd) |
| Mestaanwending | `Mestaanwending_Ammoniak/.../ammoniakemissie_calculator_v2_2.py` | ~790 | EF-gebaseerde N-balans + Monte Carlo |
| Data-viewers | `CBS_DataBase_2025/`, `Emissie_Registratie_Authoriteit/` | ~1500 | Streamlit-viewers voor CBS- en ER-data (xlsx/csv) |
| Hulpmiddelen | `omreken_tool_v3.py`, `STREAMLIT_dashboard.py` | ~480 | Eenheden omrekenen; launcher die losse Streamlit-apps start |

Alles is opgezet als **losse Streamlit-apps** waarin rekenmodel, UI en rapportage door elkaar lopen. De drie kernmodellen (kelder → stal → pluim) zijn **niet aan elkaar gekoppeld**: elke app heeft eigen invoer en eigen standaardwaarden.

## 2. Sterke punten

- Goede fysische opbouw van de keten: **bron (kelder-chemie) → overdracht (mest/lucht) → verspreiding (pluim)**. Dat is precies de structuur die ook in de literatuur gebruikt wordt (Monteny 2000; Sommer et al. 2006; Montes et al. 2009).
- NH₃/NH₄⁺-evenwicht via de pKa-relatie van Emerson et al. (1975) (`0.09018 + 2729.92/T`) is correct, en er is zelfs een ionsterktecorrectie via EC.
- Diersoort-specifieke presets (melkvee, varkens, kalveren) met bereiken en waarschuwingen.
- Flexibele invoer (vast, vast+ruis, CSV, CSV+ruis), export naar CSV/JSON/PDF, scenario-opslag en Monte Carlo-onzekerheid in de pluim-app.
- Briggs-coëfficiënten (open terrein) voor σy en σz zijn correct overgenomen.
- Uitgebreide documentatie en changelogs per versie.

## 3. Inhoudelijke (fysische/numerieke) bevindingen

Gesorteerd op ernst. Waar mogelijk heb ik de code headless gedraaid om het te controleren.

### 3.1 Kelder- en stalluchtmodel: Henry-term verkeerd geformuleerd — **kritiek**

`Ammoniak_uit_Mest_v1_4.py`, `ammonia_model_odes`:

```python
J1 = k_L * (alpha * C_TAN - H * C_bl)     # H = 0.017, constant
```

- `C_bl` is een **gasfase**-concentratie, `alpha*C_TAN` een **vloeistof**-concentratie. Het evenwicht is `C_gas = H_cc(T) · C_NH3,vloeistof` met een dimensieloze Henry-coëfficiënt H_cc ≈ 3–7·10⁻⁴ (gas/vloeistof, 10–25 °C). De term moet dus `C_bl / H_cc` zijn, niet `H · C_bl`, en H moet temperatuurafhankelijk zijn (Montes et al. 2009 geven de aanbevolen relatie).
- Effect (doorgerekend met de standaardwaarden voor melkvee, 120 koeien, 10 °C, pH 7,8, TAN 2,5 g/kg): de gasconcentratie in de grenslaag wordt ~0,23 mol/m³, terwijl het thermodynamisch maximum ~0,0015 mol/m³ is — **~150× boven evenwicht**. De stalluchtconcentratie komt uit op **~1260 mg/m³ ≈ 1800 ppm NH₃** (in werkelijkheid 2–20 ppm).
- Dat de jaaremissie toch plausibel lijkt (~27 kg NH₃/koe/jaar) is toeval: de te hoge concentratie wordt gecompenseerd door de veel te lage ventilatie (zie 3.2).

**Oplossing:** twee-film-model met een totale overdrachtscoëfficiënt
`J = K_ov · (H_cc(T) · α · C_TAN − C_lucht)`, met `1/K_ov = 1/k_G + H_cc/k_L` (Ni 1999; Montes et al. 2009).

### 3.2 Ventilatie melkveestal onrealistisch laag — **hoog**

Standaard is `0,5 luchtwisselingen/uur` bij 5 m³/koe. Natuurlijk geventileerde ligboxstallen halen gangbaar tientallen luchtwisselingen per uur (orde honderden tot >1000 m³/h per koe). Daarnaast is het stalvolume van 5 m³/koe veel te klein (realistisch ~ 50–100 m³/koe, er moet ook nog een koe in staan). Deze twee fouten samen bepalen de verkeerde concentratie uit 3.1.

### 3.3 Vloeremissie ontbreekt — **hoog (voor melkvee)**

In melkveestallen komt een groot deel van de emissie van de **bevuilde roostervloer/urineplasjes**, niet uit de kelder (Monteny 2000; Snoek 2016). Het huidige model rekent alleen met het mestoppervlak in de kelder (0,67 m²/koe). Het "natte oppervlak door de stal" uit de onderzoeksvraag zit dus nog niet expliciet in de code. Snoek (2016) en Monteny (2000) geven een uitgewerkt urineplasmodel (plasoppervlak, diepte, urease-activiteit, pH, frequentie van urineren, mest schuiven) dat goed als extra compartiment kan dienen.

### 3.4 Kelder-ODE (v1.5): emissie losgekoppeld van de chemie — **hoog**

`mestkelder_app_v1_5.py`, `fed_batch_ode_system`:

```python
emission_rate_g_kg_day = emission_factor / volume   # g NH3/dag, constant
```

- De emissie is een **constante** (g NH₃/dier/dag × aantal dieren), onafhankelijk van TAN, pH, temperatuur en mestoppervlak. De kinetiek (urease, mineralisatie) heeft daardoor geen invloed op de emissie: het model berekent wel TAN-opbouw, maar de emissie is gewoon `EF × t`.
- **Eenhedenfout:** `emission_factor` is in g **NH₃**, maar wordt van de TAN-balans in g **N** afgetrokken. Gecontroleerd: na 180 dagen geldt N-in − N-in-kelder = 540 000 g = exact de cumulatieve "NH₃"-emissie → het N-verlies is **17/14 = 21 % te hoog**.
- Bij start (volume 0,1 kg, emissie 3000 g/dag) wordt de emissie per kg absurd groot; TAN kan negatief worden (er is geen clipping en geen `TAN ≥ 0`-voorwaarde). In de oudere `kinetics.py` zat wél een TAN-afhankelijke emissie, maar die wordt door v1.5 niet gebruikt (dubbele, uiteenlopende code).

**Oplossing:** de emissie in de kelder berekenen met dezelfde overdrachtsfunctie als in 3.1 (oppervlak × K_ov × H_cc·α·TAN), met cumulatieve N-emissie als extra toestandsvariabele en een sluitende N-balans als test.

### 3.5 Urease-kinetiek: eenheden en stijfheid — **middel**

- Ureum wordt omgerekend van g N/kg naar **mmol N/L** (`/14`), terwijl Km in **mmol ureum/L** staat. Ureum bevat 2 N → de concentratie die in Michaelis-Menten gaat is **2× te hoog**.
- `Vmax` (mmol/kg/min) × 1440 geeft een omzetting van honderden g N/kg/dag: ureum hydrolyseert in minuten. Dat klopt kwalitatief (Muck 1982; Elzing & Monteny 1997), maar maakt het stelsel **stijf**. RK45 lost het nu op omdat ureum direct naar ~0 gaat; bij andere parameters wordt dit traag of instabiel. Ofwel een stijve solver (BDF/Radau/Rosenbrock), ofwel ureum quasi-stationair behandelen in de kelder (de echte dynamiek zit op de vloer, niet in de kelder).
- De Vmax/Km-waarden verschillen tussen `kinetics.py` en v1.5 zonder bronvermelding. Het is niet duidelijk "per kg wat" (feces, mest, urine-feces-mengsel). Dit moet herleid worden naar Muck (1982) / Elzing & Monteny (1997) / Snoek (2016).

### 3.6 Stalluchtmodel: numerieke opzet per dag — **middel**

- Elke dag start de ODE opnieuw vanaf `C_bl = C_air = 0`. De opstartfase wordt dus elke dag meegeteld als emissie; er is geen continuïteit tussen dagen.
- De "emissie" is de flux van grenslaag naar stallucht (`A·J2`), niet wat er de stal uit gaat (`Q·C_air`). In de stationaire toestand is dat gelijk, maar niet in de opstartfase.
- De grenslaag van 10 cm × oppervlak en de ventilatiefactor `k_G·(1 + f·√(Q/V))` zijn empirische constructies zonder bron. In de literatuur wordt k_G uit luchtsnelheid en temperatuur boven het oppervlak berekend (Montes et al. 2009).
- `TAN` komt uit de invoer, niet uit het keldermodel → de modules zijn niet gekoppeld.

Omdat de tijdschaal van de stallucht (minuten) veel korter is dan die van de kelder (dagen) kan de stallucht **quasi-stationair** worden opgelost: `C_air = A·K·Cₑ / (Q + A·K)`. Dat is analytisch, sneller en robuuster.

### 3.7 Gaussische pluim: depositie dimensioneel fout — **hoog**

`gaussian_models.py`, `concentration_deposition`:

```python
term4 = np.exp(-lambda_dep * x / u)    # lambda_dep = 1/(Ra+Rb+Rc) = v_d [m/s]
```

`v_d · x / u` heeft de eenheid **meter**, niet dimensieloos. De uitkomst hangt dus af van de gekozen eenheden en is fysisch niet te interpreteren. Gangbaar is **source depletion** (Chamberlain/Horst; Overcamp 1976; Hanna et al. 1982):

`Q(x) = Q₀ · exp[ −√(2/π) · (v_d/u) · ∫₀ˣ exp(−H²/2σz²)/σz dx' ]`,

of een "partial reflection"-model (Overcamp 1976). OPS gebruikt een vergelijkbare aanpak (Van Jaarsveld 2004; Sauter et al. 2025).

### 3.8 Gaussische pluim: overige punten — **middel**

- **Nabije veld:** Briggs-σ's gelden voor ~100 m – 10 km en voor een puntbron. Een stal is een oppervlakte/volumebron met gebouwinvloed (downwash). Initiële σy0 ≈ breedte/4,3 en σz0 ≈ hoogte/2,15 (virtuele-bronmethode) ontbreken; dat verandert de concentratie binnen ~200 m sterk (Theobald et al. 2012).
- **Depositiesnelheid:** alleen Ra (116 s/m) wordt gebruikt; Rb = Rc = 0. Voor NH₃ is de oppervlakteweerstand/compensatiepunt dominant en bidirectioneel (Massad et al. 2010; DEPAC in OPS).
- **Meteorologie:** één windsnelheid, één richting, één stabiliteitsklasse. Voor jaargemiddelde concentratie en depositie is een windroos × stabiliteitsverdeling (KNMI) nodig, zoals in OPS/AERIUS.
- **Eenheden:** depositie wordt in kg/ha/jaar getoond; in Nederland is mol N/ha/jaar de standaard (AERIUS/KDW). De conversiefactor `flux·3600·24·365·10` (g/m²/s → kg/ha/jr) klopt.
- `calculate_cumulative_deposition` roept `dblquad` aan per punt (200× een dubbele integraal) → zeer traag; dit kan gevectoriseerd op een grid.
- Monte Carlo varieert emissie en windsnelheid onafhankelijk; stabiliteitsklasse en windsnelheid zijn in werkelijkheid gecorreleerd.

### 3.9 Overige modules

- **Mestopslag buiten:** geen procesmodel. Het "compartimentele model" is het niet-compartimentele model × 0,7 met een voortschrijdend gemiddelde, met random ruis zonder seed. Alleen bruikbaar als illustratie; Karunarathne et al. (2020) of Kupper et al. (2020) geven het echte model.
- **Mestaanwending:** EF-gebaseerd; ALFAM2 (Hafner et al. 2019/2025) is het actuele, open en gevalideerde model hiervoor.
- **Omgevingsdata optie 2 (ruis):** dagelijkse ruis is onafhankelijk per dag (geen autocorrelatie), met vaste seed 42. Temperatuur in een kelder varieert traag; AR(1)-ruis is realistischer.

## 4. Software-technische bevindingen

| Punt | Toelichting |
|---|---|
| UI en model verweven | Rekenfuncties staan tussen Streamlit-widgets; ook `st.warning` midden in de rekenkern. Niet los te testen of te hergebruiken. |
| Dubbele/uiteenlopende code | `kinetics.py`/`ode_system.py` versus de ingebouwde functies in v1.5, met verschillende parameters. Veel oude versies (`old/`, `Old/`, `.zip`). |
| Geen tests | Er zijn geen unit-tests, geen massabalanscontrole en geen referentie-uitkomsten. |
| Hardcoded paden | `STREAMLIT_dashboard.py`, CBS- en ER-apps verwijzen naar `/Users/.../DeHeijCode/Code/...` — die map klopt niet meer na de verhuizing naar `React/StalEmissies2026`. |
| Process-launcher | Het dashboard start subprocessen via `psutil`; niet bruikbaar online. |
| Afhankelijkheden | `np.trapz` is deprecated in NumPy 2.x (gebruik `np.trapezoid`). Matplotlib/seaborn en plotly worden allebei gebruikt. |
| Eenheden | Eenheden zitten alleen in commentaar; meerdere eenheidsfouten (3.4, 3.5, 3.7) zijn daardoor ongemerkt gebleven. |
| Reproduceerbaarheid | Random seeds wisselend (soms vast, soms niet). |

## 5. Conclusie

De **conceptuele opbouw is goed** en past bij de literatuur, en de apps zijn gebruiksvriendelijk. De **rekenkernen bevatten echter enkele fundamentele fouten**: de Henry-formulering, de ontkoppelde/verkeerd geconverteerde kelderemissie en de dimensioneel foute depositieterm. Een 1-op-1-vertaling naar React zou die fouten meenemen.

Advies: gebruik de overstap naar React om eerst een **schone, geteste, eenheidsbewuste rekenkern** te bouwen (TypeScript, los van de UI), gecontroleerd tegen massabalansen, literatuurwaarden (Rav ≈ 13 kg NH₃/dierplaats/jaar voor A1.100; metingen Mosquera et al. 2021) en OPS. Zie `02_Plan_React_migratie.md`.
