# Literatuurstudie: ureasekinetiek, weide-emissie, depositieweerstanden en Rav-technieken

Opgesteld 6 december 2026, voor StalEmissies2026 (React-app). Deze studie behandelt de vier punten die bij de code-review van 6 december 2026 als "herkomst onzeker" zijn gemarkeerd:

1. Ureasekinetiek en mineralisatie in de kelder (`kelder.ts`)
2. Emissie in de wei: 4 % van de TAN (`grazing.ts`)
3. Depositieweerstanden Ra, Rb en Rc (`plume.ts`)
4. Rav-technieken en kalibratiedoelen (`ravTechniques.ts`, `calibration.ts`)

Aanvulling 7 december 2026: §5 Mestopslag buiten (M12).

Per punt staan hieronder de codewaarde, wat de literatuur zegt, wat dat doet met de uitkomst en een advies. Parameters zijn **niet** aangepast. Dat vraagt een besluit en daarna een herkalibratie.

---

## 1. Ureasekinetiek en mineralisatie in de kelder

### Codewaarden
`kinetics: { urease_vmax: 25, urease_km: 80, k_min: 0.003, Ea_J_per_mol: 50_000 }`

- Vmax in mmol ureum/kg/min en Km in mmol/L (Michaelis–Menten).
- k_min in d⁻¹ bij 20 °C (eerste orde op organisch N).
- Arrhenius met Ea = 50 kJ/mol.
- pH-optimum 7,0 voor urease en 6,8 voor mineralisatie.

### Literatuur: urease

| Bron | Mest | Vmax [mmol ureum/kg/min] | Km [mmol/L] |
|---|---|---|---|
| Dai & Karring 2014 | rundveefeces | 0,80 ± 0,04 | 15,4 ± 2,9 |
| Dai & Karring 2014 | varkensfeces | 2,06 ± 0,08 | 32,6 ± 5,7 |
| Hao et al. 2019 | varkensmest | 26,9 ± 1,2 | 99,7 ± 3,5 |
| **Code (2025 → 2026)** | — | **25** | **80** |

- De codewaarden liggen dicht bij Hao et al. (2019), dat over **varkens**mest gaat. Dat is vrijwel zeker de herkomst.
- Voor rundvee geeft Dai & Karring (2014) een Vmax die ruim dertig keer lager is en een Km die vijf keer lager is.
- Muck (1982), de klassieke bron voor urease in rundveefeces, is niet open toegankelijk en daarom niet gecontroleerd.
- Fidaleo & Lavecchia (2003) laten zien dat pH zowel Km als Vmax beïnvloedt. De Gauss-vorm rond pH 7 in de code is een vereenvoudiging daarvan.

### Literatuur: mineralisatie
- **Virginia Tech (vtechworks 10919/101749):** eerste-orde mineralisatie van organisch N in vloeibare melkveemest.
  - k = 0,096 per week bij 30 °C en 0,013 per week bij 10 °C, oftewel ≈ 0,014 en 0,0019 d⁻¹.
  - Daaruit volgt ≈ **0,005 d⁻¹ bij 20 °C** en een activeringsenergie van ≈ **71 kJ/mol**.
- **Sørensen (1998):** in opgeslagen rundveedrijfmest bij 15 °C is na circa 4 weken meer NH₄⁺ aanwezig dan er als urine-N inging; daarna stijgt het langzaam door.
- **National Research Council (2003):** de mineralisatiesnelheid in opslag is onzeker en vraagt meer onderzoek.

### Gevoeligheid (kelder, 365 dagen, standaardinstelling)

| Variant | Cumulatieve kelderemissie | Verschil |
|---|---|---|
| Code (25 / 80, k_min 0,003) | 165,7 kg NH₃ | — |
| Urease rundvee (0,8 / 15) | 165,7 kg NH₃ | 0,0 % |
| Urease rundvee + k_min 0,005 | 173,7 kg NH₃ | +4,9 % |
| k_min 0,001 | 156,4 kg NH₃ | −5,6 % |
| k_min 0,01 | 189,7 kg NH₃ | +14,5 % |

**Urease** maakt voor de kelder niet uit. Ook met de rundveewaarden is ureum binnen minuten tot uren omgezet; de halfwaardetijd bij lage concentratie is Km/Vmax ≈ 19 min. De ureumconcentratie in de kelder blijft verwaarloosbaar. Dat klopt met Monteny (2000): ureum is op de vloer meestal binnen 2 uur gehydrolyseerd.

**Mineralisatie** doet er wel toe, al blijft het effect klein. De literatuurwaarde (≈ 0,005 d⁻¹ bij 20 °C) ligt iets boven de code. Ea ligt in de literatuur hoger (≈ 70 kJ/mol tegen 50 kJ/mol), dus mineralisatie is temperatuurgevoeliger dan de code aanneemt.

### Advies
- Voor melkvee Vmax 0,8 en Km 15 gebruiken (Dai & Karring 2014). Dat verandert de uitkomst niet, maar maakt de herkomst correct. Vermeld 25/80 als varkenswaarde (Hao et al. 2019).
- k_min naar 0,005 d⁻¹ en Ea voor mineralisatie apart naar ≈ 70 kJ/mol. Daarna herkalibreren: de gekalibreerde oppervlakte-pH van de kelder vangt nu een deel van dit verschil op.
- Vervang de waarschuwing in `kelder.ts` door deze bronnen.

### Doorgevoerd (7 december 2026)
Het advies is doorgevoerd.

- **Urease:** standaard rundveemest, met Vmax 0,8 en Km 15 (Dai & Karring 2014). Bij varkens is dat 25 en 80 (`PIG_UREASE`, naar Hao et al. 2019), ingesteld via `applyAnimalToKelder`.
- **Mineralisatie:** k_min is nu 0,005 d⁻¹ bij 20 °C. Mineralisatie heeft een eigen activeringsenergie van 71 kJ/mol (`Ea_min_J_per_mol`); urease houdt 50 kJ/mol.
- **Herkalibratie:**
  - De melkveeparameters veranderen niet, omdat ze op het stalmodel met de kelder-TAN uit de invoerreeks zijn gekalibreerd.
  - Alleen de diersoortfactoren, die via de keten zijn nagestuurd, verschuiven 0–3,5 %, bijvoorbeeld vleesvarken 0,765 → 0,750 en big 0,289 → 0,279.
  - χ² gaat van 0,816 naar 0,815.
- **Code:** de waarschuwing in `kelder.ts` is vervangen door deze bronnen.

---

## 2. Emissie in de wei (4 % van de TAN)

### Codewaarde
`PASTURE_EF_TAN = 0.04`. In de code toegeschreven aan de quickscan ammoniak van de provincie Drenthe (2024), "op basis van NEMA".

### Primaire bron
De 4 % staat in de **NEMA-methodiek zelf**. De waarde is dus juist, maar de bronvermelding moet naar NEMA verwijzen.

**Van der Zee et al. 2023 (RIVM 2023-0041), §10.6:**
- De emissiefactor komt uit metingen van **Bussink (1992, 1994)**: drie meetjaren op één grondsoort (lichte klei), eind jaren tachtig en begin jaren negentig, bij onbeperkt weiden.
- De waarde is gecorrigeerd voor drie dingen:
  - **kunstmest** die tijdens de metingen werd gegeven;
  - **beperkt weiden**: overdag is de flux een factor 1,20 hoger dan het etmaalgemiddelde (46 tegen 38 g NH₃-N/h);
  - **grondsoort**, via de CEC-correctie (7,71 − 0,02793·(CEC − 280))/7,71. Dat geeft 1,8 voor zand, 1,4 voor klei en löss en 0,9 voor veen. Gewogen naar het grasland: 47 % zand, 39 % klei/löss en 15 % veen.
- Resultaat:
  - **EF = 4,0 % van de TAN** bij een N-gehalte van het rantsoen onder 28 g N/kg ds;
  - EF = 1,98·10⁻⁵·N_rantsoen^3,664 bij 28 g N/kg ds of meer;
  - voor andere graasdieren wordt dezelfde factor gebruikt.
- De **onzekerheid van de EF is 100 %**.

**Van Bruggen et al. 2024 (WOt 264, NEMA 1990–2022), tabel 2.7**, EF in % van de TAN-excretie in de wei:
- 9,4–11,0 % in 1990–1997;
- 4,0 % in 2003–2019;
- 4,1 % in 2020;
- 4,0 % in 2021–2022.

Het rapport noemt de 4,0 % een **ondergrens**:
- recent buitenlands onderzoek gaat uit van hogere factoren;
- in 2022 is nieuw Nederlands onderzoek gestart om de factor te actualiseren.

Een secundaire bron noemt 4,6 % voor 2021 (NEMA 1990–2021). WOt 264 geeft 4,0 % voor 2021–2022; die nieuwste versie is hier gevolgd.

**Ondersteunende bronnen:**
- **TAN-aandeel in weidemest** (WOt 264, tabel B3.4): bij melkkoeien circa 57–68 % van de N-excretie in de wei (1990–2004, dalend).
- **WUR/CBS-advies over correctiefactoren:** beweiding heeft de grootste relatieve onzekerheid van alle posten (56 %).
- **Andere toepassingen van dezelfde 4 %:** WUR (CDM-advies over bronmaatregelen) en de quickscan van Drenthe (2024). Daar staat 17 % van de TAN voor zodebemesting naast.
- **RVO-handreiking BEX 2024:** geeft emissiefactoren per aantal weide-uren per dag (Van Bruggen et al. 2017).

### Advies
- De 4 % is correct; behouden.
- Verwijs in `grazing.ts` naar NEMA (Van der Zee et al. 2023, §10.6; Van Bruggen et al. 2024, tabel 2.7) in plaats van naar de quickscan.
- Meld in de app dat het een **ondergrens** is met 100 % onzekerheid. Een gevoeligheidsoptie van 4–10 % past daarbij.
- Een grondsoortkeuze is mogelijk via de CEC-correctie, maar NEMA geeft de factoren alleen relatief en gewogen. Bouw die pas in als NEMA per grondsoort publiceert.

---

## 3. Depositieweerstanden Ra, Rb en Rc

### Codewaarden
`Ra 116, Rb 10, Rc 40 s/m`, dus v_d = 1/166 = **0,60 cm/s**. De waarden zijn vast en hangen niet af van wind, stabiliteit of ondergrond.

### OPS 5.3.1.0 (Sauter et al. 2025, hoofdstuk 5)
- **Depositiesnelheid:** v_d(z) = [Ra(z) + Rb + Rc]⁻¹ (vgl. 5.2), met de flux F = v_d·(χ_a − χ_tot) inclusief compensatiepunt (vgl. 5.34).
- **Ra(z):**
  - formule: Ra(z) = 1/(κu*)·[ln(z/z0) − ψh(z/L) + ψh(z0/L)] (vgl. 5.3; Wesely & Hicks 1977);
  - stabiliteitsfunctie ψh volgens Beljaars & Holtslag (1990);
  - de receptorhoogte is **4 m**.
- **Rb (vgl. 5.7, Wesely & Hicks 1977; Hicks et al. 1987):**
  - formule: Rb = 2/(κu*)·(Sc/Pr)^(2/3), met Pr ≈ 0,72;
  - voor NH₃ is Sc ≈ 0,66 (D ≈ 2,3·10⁻⁵ m²/s, ν ≈ 1,5·10⁻⁵ m²/s), dus **Rb ≈ 4,7/u\* s/m**;
  - dat is 25 s/m bij u\* = 0,19 m/s en 7 s/m bij u\* = 0,68 m/s.
- **Rc:**
  - komt uit DEPAC (Van Zanten et al. 2010) per landgebruik (9 klassen; grasland 37 %), uit stomataire, externe (natte bladeren) en bodemweerstand (vgl. 5.30);
  - voor NH₃ met compensatiepunten (Wichink Kruit et al. 2010);
  - het oppervlak telt als nat als RH ≳ 87 %, zo'n 50 % van de tijd; nat oppervlak geeft een veel hogere v_d.
- **Tabel 2.5 (KNMI 1990–1999, z0 = 0,03 m):**

| Klasse | U1 | U2 | N1 | N2 | S1 | S2 | Gem. |
|---|---|---|---|---|---|---|---|
| u10 [m/s] | 2,5 | 3,9 | 3,9 | 6,9 | 1,3 | 2,6 | 2,9 |
| u\* [m/s] | 0,28 | 0,43 | 0,36 | 0,68 | 0,53 | 0,18 | 0,19 |
| L [m] | −47 | −64 | 196 | 701 | 6 | 32 | 44 |
| **Ra(4 m) [s/m]** | 22 | 15 | 21 | 11 | 240 | 46 | **24** |
| Ra(50 m) [s/m] | 34 | 24 | 45 | 21 | 862 | 133 | 47 |
| Rb NH₃ ≈ 4,7/u\* [s/m] | 17 | 11 | 13 | 7 | 9 | 26 | 25 |

### Beoordeling
- **Ra = 116 s/m hoort alleen bij stabiele nachten.** Voor neutrale en labiele omstandigheden is Ra(4 m) 11–22 s/m en het jaargemiddelde 24 s/m. De pluimpagina rekent standaard met Pasquill D (neutraal); de code-Ra is daar ongeveer **vijf keer te hoog**.
- **Rb = 10 s/m** is redelijk voor neutraal weer met matige wind, maar te laag bij zwakke wind (25 s/m).
- **Rc = 40 s/m** past bij een nat of half nat grasoppervlak zonder hoge achtergrond. Droog grasland heeft in DEPAC eerder 50–150 s/m, nat grasland 10–30 s/m. Het compensatiepunt (Massad et al. 2010; in de app sinds M2) verlaagt de netto flux verder.
- **Totaaleffect:**
  - met OPS-gemiddelden (24 + 25 + 40) is v_d ≈ **1,1 cm/s**;
  - neutraal bij u10 = 4 m/s en z0 = 0,1 m geeft u\* = 0,35, Ra(4) = 27, Rb = 14, Rc = 40, dus v_d ≈ **1,25 cm/s**;
  - de app (0,60 cm/s) onderschat de droge depositie dicht bij de stal daarmee ongeveer met een **factor 2**. Bij stabiel weer klopt de waarde wel.
- Omdat de app met source depletion rekent, gaat het ook om de verdeling over afstand: met een hogere v_d valt meer neer binnen enkele honderden meters.

### Advies
- Ra en Rb laten afhangen van wind en stabiliteit, zoals in OPS:
  - u\* uit u10 en z0 (de app heeft `windAtHeight` en Z0_RURAL_M al);
  - L per Pasquill-klasse (bijvoorbeeld Golder 1972);
  - Ra(4 m) met vgl. 5.3 en Rb = 4,7/u\*.
- Rc per landgebruik en nat/droog kiezen (indicatief grasland droog 80 / nat 20 s/m), of laten instellen. DEPAC volledig nabouwen is meer werk dan het oplevert.
- Voor de jaargemiddelde pagina kan Ra per stabiliteitsklasse direct uit de windroos komen, die al Pasquill–Turner-klassen bevat.

### Doorgevoerd (7 december 2026): Ra en Rb uit wind en stabiliteit
Het eerste punt van het advies bij §3 is doorgevoerd (`models/resistances.ts`). Het is de standaardinstelling op de tabbladen Verspreiding, Jaargemiddelde en Keten. De oude vaste waarden blijven kiesbaar.

**Berekening.**

| Grootheid | Uitwerking |
|---|---|
| L | 1/L = a + b·log10(z0), Golder (1972), met z0 = 0,1 m. Klasse A −8 m, C −50 m, D ∞, E 45 m, F 14 m. |
| u\* | Uit de wind op bronhoogte, met stabiliteitscorrectie ψm. |
| ψm, ψh | Labiel: Businger–Dyer/Paulson. Stabiel: Beljaars & Holtslag (1991), zoals in OPS. |
| Ra(4 m) | [ln(4/z0) − ψh(4/L) + ψh(z0/L)]/(κu\*), OPS vgl. 5.3. |
| Rb | 2/(κu\*)·(Sc/Pr)^(2/3) ≈ 4,7/u\*, OPS vgl. 5.7. |
| Rc | Blijft in te stellen; standaard 40 s/m. |

- Op het tabblad Jaargemiddelde krijgt elke sector × klasse een eigen v_d. De depositie is Σ f·v_d·C. Source depletion wordt per klasse berekend.

**Waarden (z0 = 0,1 m, Rc 40 s/m).**

| Klasse, u10 | u\* (m/s) | Ra (s/m) | Rb (s/m) | v_d (cm/s) |
|---|---|---|---|---|
| A, 2,5 m/s | 0,29 | 20 | 16 | 1,31 |
| D, 3,9 m/s | 0,34 | 27 | 14 | 1,23 |
| D, 6,9 m/s | 0,60 | 15 | 8 | 1,58 |
| E, 2,6 m/s | 0,18 | 56 | 25 | 0,82 |
| F, 1,3 m/s | 0,07 | 187 | 70 | 0,34 |

**Effect (indicatieve NL-windroos).**
- Jaargemiddelde v_d: van 0,60 naar **1,25 cm/s**; OPS geeft ongeveer 1,1 cm/s.
- Gedeponeerde fractie van de emissie:

| Straal | Oud | Nieuw |
|---|---|---|
| < 1 km | 11,6 % | 19,8 % |
| < 3 km | 18,1 % | 30,0 % |

**Beperkingen.**
- **Verschil met OPS-tabel 2.5.** OPS haalt u\* uit een meteo-preprocessor met de ruwheid per gebied. Bij dezelfde u10 en z0 = 0,03 m geeft OPS een hogere u\* (N1: 0,36 tegen 0,27 hier) en dus een lagere Ra (21 tegen 46 s/m).
- **Rc is nog vast.** Een keuze per landgebruik en voor nat/droog (punt 2 van het advies) is nog niet gedaan.
- **Opgeslagen scenario's** zonder deze instelling rekenen met de vaste Ra en Rb, zoals voorheen.

### Doorgevoerd (7 december 2026): Rc per landgebruik en luchtvochtigheid
Het tweede punt van het advies bij §3 is doorgevoerd. Er is een keuze "R_c: per landgebruik en luchtvochtigheid (DEPAC)"; standaard blijft Rc vast op 40 s/m. De parameters zijn gelezen uit de openbare DEPAC-broncode van RIVM (github.com/rivm-syso/DepAC, standaardconfiguratie `default_depac_rivm.f90`).

**Paden en parameters.**

| Pad | Uitwerking (bestand in de broncode) |
|---|---|
| Extern bladoppervlak | Rw = SAI_haarweg·2·exp((100 − RH)/12)/SAI, met SAI_haarweg = 3,5 (Sutton & Fowler 1993; `m_gw_nh3_sutton.f90`). Bevroren: Rw = 200/SAI. |
| Bodem | Rinc + Rsoil, met Rinc = b·h·SAI/u\*, b = 14; h = 1 m voor akker en boomgaard, 20 m voor bos (`m_rinc_default.f90`). |
| Rsoil | Droog 100 s/m (water 10), nat 10, bevroren 1000. |
| Uitzonderingen | Grasland en heide: geen bodempad. Water, bebouwd en kaal: Rinc = 0. |
| Huidmondjes | **Weggelaten** (zie hieronder). |
| Nat of droog | Nat vanaf RH 87 % (OPS vgl. 5.33 zonder neerslag). |
| SAI per landgebruik | Aanname voor het groeiseizoen: gras 3,5, akker 2, boomgaard 3, bos 6, heide 2,5, water, bebouwd en kaal 0. DEPAC krijgt SAI van het aanroepende model. |

**Waarom de huidmondjes ontbreken.** Het compensatiepunt van de huidmondjes in DEPAC is γ = 362·C_gem·4,7·e^(−0,071·T). Bij een achtergrond van 7 µg/m³ en 15 °C is dat χ ≈ 8 µg/m³. Dat is hoger dan de achtergrond, dus de huidmondjes nemen netto niets op; bij hogere temperaturen geven ze zelfs ammoniak af. Bij lage temperaturen (5 °C: χ ≈ 5 µg/m³) is er wel enige opname; die onderschat het model nu.

**Waarden van Rc.** In de app bij u\* 0,67 m/s (Verspreiding, klasse D, 5 m/s):

| Landgebruik en vocht | Rc (s/m) |
|---|---|
| Grasland, RH 83 % (NL-gemiddelde) | 8 |
| Grasland, RH 65 % | 37 |
| Grasland, RH 95 % | 3 |
| Loofbos, RH 65 % | 21 |
| Water | 10 |
| Bebouwd, droog | 100 |
| Bebouwd, nat | 10 |

De vaste 40 s/m past dus bij droog grasland (RH ≈ 64 %). Met DEPAC voor grasland bij gemiddelde vochtigheid stijgt de depositiesnelheid sterk; op Verspreiding van 1,64 naar 3,44 cm/s.

**Beperkingen.**
- Het externe compensatiepunt ontbreekt in de pluim. In DEPAC is dat γ_w = −850 + 1840·C·e^(−0,11·T); bij 7 µg/m³ en 15 °C is χ_w ≈ 3 µg/m³. Het compensatiepunt in de app (M2) geldt alleen voor het achtergronddeel. Dicht bij de stal, waar de concentratie veel hoger is, maakt dat weinig uit; verder weg overschat de DEPAC-keuze de depositie.
- Er is één RH voor alle stabiliteitsklassen. OPS gebruikt per klasse een eigen RH; in tabel 2.5 is dat 67–92 %.

### Doorgevoerd (7 december 2026): v_d boven grasland getoetst, standaard-Rc 60 s/m
**Gemeten depositiesnelheden voor grasland.** De bronnen hieronder zijn tweedehands: overgenomen uit het F4I-rapport (Food4Innovations, rapport 2024-10-02, v7; in deze map) en uit het F4I-hoofdstuk over depositie op grasland. De originelen zijn niet nagelezen.

| Bron (zoals aangehaald) | v_d (cm/s) | Opmerking |
|---|---|---|
| Wichink Kruit et al. 2010, Haarweg (2004–2006, 6–8 µg/m³) | ≈ 1 (spreiding 0–4) | Rc 50–175 s/m, uitschieters tot 800 |
| Gallagher et al. 2002 | 0,9–1,1 | Kort en langer gras |
| Schrader & Brümmer 2014, landbouwgrond | 0,95–1,0 (mediaan 0,4) | Review van 42 studies; F4I-tabel 4a: agrarisch 0,95 |
| Schrader & Brümmer 2014, semi-natuurlijk | 0,9 (mediaan 0,7) | |
| DEPAC (via DEPAC_Python, F4I) | 1,0–1,1 | Grasland, lu = 1 |
| F4I-hoofdstuk grasland, synthese | 0,7–0,9 semi-natuurlijk; 1,0–1,2 intensief | |

De bandbreedte voor Nederlands grasland is dus ongeveer **0,85–1,2 cm/s**, met ≈ 1 cm/s als centrale waarde.

**Wat de app gaf (indicatieve NL-windroos, jaargemiddelde v_d).**

| Instelling | v_d (cm/s) |
|---|---|
| Ra 116, Rb 10, Rc 40 vast | 0,60 |
| Ra/Rb uit wind en stabiliteit, Rc 40 vast (standaard tot nu) | 1,25 |
| Ra/Rb uit stabiliteit, Rc DEPAC grasland, RH 65 % | 1,30 |
| Ra/Rb uit stabiliteit, Rc DEPAC grasland, RH 83 % | 2,14 |
| Ra/Rb uit stabiliteit, Rc DEPAC grasland, RH 95 % | 2,44 |

De standaard lag net boven de bandbreedte. De DEPAC-keuze ligt er ruim boven, omdat het externe compensatiepunt ontbreekt (zie de beperkingen hierboven). In DEPAC zelf houdt dat de netto v_d rond 1 cm/s.

**Aanpassing.**
- De vaste Rc is van 40 naar **60 s/m** gezet. Met Ra/Rb uit wind en stabiliteit geeft dat jaargemiddeld v_d = 0,99 cm/s, vrijwel onafhankelijk van de bronhoogte (2–10 m).
- Rc tussen ongeveer 45 en 72 s/m blijft binnen 0,85–1,2 cm/s.
- 60 s/m ligt aan de onderkant van de Haarweg-waarden (50–175 s/m).
- Per stabiliteitsklasse varieert v_d van 0,6 (F, stabiel) tot 1,2 cm/s (C/D).
- De DEPAC-keuze blijft beschikbaar. De toelichting in het scherm waarschuwt dat die voor grasland ongeveer 2 cm/s geeft.

**Effect op de gedeponeerde fractie van de emissie** (indicatieve windroos, bron 2 m):

| Straal | Rc 40 | Rc 60 |
|---|---|---|
| < 250 m | 10,4 % | 8,5 % |
| < 1 km | 20,3 % | 16,9 % |
| < 5 km | 35,6 % | 30,2 % |

**Beperkingen.**
- **Gemiddelde, geen proces.** Eén vaste Rc geeft geen seizoen. Gemeten v_d is 's zomers hoger (0,5–2,0 cm/s) dan 's winters (0,1–0,5 cm/s; F4I-hoofdstuk).
- **Tweerichtingsverkeer.** Boven bemest grasland kan de netto flux omkeren (emissie). Dat volgt alleen uit een compensatiepunt.
- **DEPAC-keuze.** Pas met het externe compensatiepunt (γ_w) wordt die consistent met de metingen. Dat valt onder "DEPAC afronden", wat bewust nog niet is gedaan.

### Doorgevoerd (7 december 2026): natte depositie uit de achtergrond
Tot nu toe rekende de app alleen droge depositie. De achtergronddepositie bestond uit v_d·(C − χ_c), en natte depositie (NH₄⁺ in neerslag) ontbrak.

**Bron: F4I Stikstof Rapport deel 2 (v15, 2025), hoofdstuk 5.**

*OPS-2022, GDN-kaart van het RIVM (1 × 1 km, natte NHₓ-depositie in mol N/ha/jaar):*

| | Waarde |
|---|---|
| Gemiddelde (mediaan) | 297 (296) ≈ 4,2 kg N |
| Standaarddeviatie | 87 |
| Minimum – maximum | 123 – 559 |
| Bandbreedte volgens het rapport | 200–300 |

*Meting tegen model (2022).* De meetstations geven 226–389 mol, het model wijkt daar −19 tot +28 % van af. Hoog is het in de Gelderse Vallei en de Peel, laag aan de kust.

*Hypothese.* Het rapport stelt dat 25–45 % van de neerslag weer verdampt, en daarmee mogelijk een deel van het opgeloste ammonium. Het RIVM wijst erop dat de wet-only-metingen verdamping tijdens de meting voorkomen; over verdamping ná depositie zegt dat niets. Het effect is niet aangetoond.

**Aanpassing.**
- Natte depositie is een vaste jaarwaarde per locatie. Standaard is 297 mol N/ha/jaar; er zijn keuzes voor 200 (kust), 297 en 400 (veehouderijgebied).
- Een optionele verdampingsfractie verlaagt de natte depositie evenredig. Standaard is die 0 %.
- Achtergronddepositie = droog v_d·(C_achtergrond − χ_c) + nat (`deposition.ts`, `Plume2026`, `AnnualPlume`).
- De bijdrage van de stal blijft alleen droog.
- Opgeslagen scenario's zonder deze instelling rekenen zonder natte depositie, zoals voorheen.

**Voorbeeld** (Jaargemiddelde, 7 µg/m³, v_d 0,99 cm/s): droog 1285 mol (18,0 kg N) + nat 297 mol (4,2 kg N) = 1582 mol (22,2 kg N) per ha per jaar. Dat ligt binnen de 18–22 kg N/ha uit de KringloopWijzers in hetzelfde rapport (hfst. 4).

**Beperkingen.**
- **Uitregenen van de eigen pluim ontbreekt.** Neerslag die door de pluim valt neemt ook NH₃ mee (washout). Dichtbij de stal is dat klein naast de droge depositie, maar het is niet gerekend (M10).
- **Geen seizoen en geen koppeling aan de neerslagreeks.** De jaarwaarde volgt niet uit de KNMI-neerslag of de lokale concentratie. Volgens het rapport hangt natte depositie wel samen met de lokale NH₃-concentratie, maar zwak, op basis van drie stations.
- **NH₄⁺-vorming** over grotere afstand is niet gemodelleerd.

### Doorgevoerd (7 december 2026): vast compensatiepunt 5 µg/m³ als standaard
Het compensatiepunt staat nu standaard aan, met een vaste χ_c van **5 µg/m³**. Daarmee is de droge achtergronddepositie v_d·(C_achtergrond − χ_c). Voorheen was het compensatiepunt standaard uit, wat een bovengrens gaf.

**Onderbouwing.**
- Voor grasland worden al tientallen jaren compensatiepunten van 6–10 µg/m³ genoemd.
- DEPAC_Python geeft bij een achtergrond van 6–6,5 µg/m³ een compensatiepunt in die orde.
- Beide staan in het F4I-rapport (2024).
- 5 µg/m³ is iets lager gekozen, als jaargemiddelde.
- De keuze 'uit Γ_s en bladtemperatuur' (Massad et al. 2010) blijft beschikbaar. Oudere scenario's zonder `mode` rekenen daar nog mee.

**Doelwaarden (opdrachtgever).** Typisch is de droge NH₃-depositie 10–12 kg N/ha/jaar en de natte 4–6 kg N/ha/jaar. NOₓ-depositie (droog en nat) blijft buiten het model. De KringloopWijzer komt hoger uit (18–22 kg N/ha) omdat daar ook NOₓ in zit.

**Resultaat.** Jaargemiddeld, indicatieve windroos, v_d 0,99 cm/s, in kg N/ha/jaar:

| Achtergrond (µg/m³) | Droog zonder χ_c | Droog met χ_c 5 | Nat |
|---|---|---|---|
| 7 | 18,0 | 5,1 | 4,2 |
| 8 | 20,6 | 7,7 | 4,2 |
| 9 (standaard in de app sinds 7 december 2026) | 23,1 | **10,3** | 4,2 |
| 10 | 25,7 | 12,9 | 4,2 |

Met het compensatiepunt komt de droge depositie in de doelband bij een achtergrond van ongeveer **9–9,7 µg/m³**. Dat past bij agrarisch gebied (F4I-rapport: agrarisch 8, bandbreedte 6–11; melkveegebied Friesland 9–12 µg/m³). Bij 7 µg/m³ blijft het 5 kg N.

**Besluit.** De standaardachtergrond is van 7 naar **9 µg/m³** gezet. Jaargemiddeld geeft dat droog 10,3 + nat 4,2 = 14,5 kg N/ha/jaar uit NH₃.

**Beperking.** Het compensatiepunt geldt alleen voor de achtergrond. Op de concentratie van de eigen stal werkt het niet, omdat F = v_d·(C_bg + C_stal − χ_c) lineair is. Dicht bij de stal, waar C_stal groot is, maakt dat weinig uit.

### Doorgevoerd (7 december 2026): natte depositie uit de NH₃-concentratie
Het F4I-rapport deel 2 (fig. 5.7 en 5.8) zet voor de stations 131, 444 en 929 de gemeten natte NH₄⁺-depositie uit tot 2022 tegen de gemeten NH₃-concentratie op het station. Per periode is de relatie ongeveer lineair. De OPS-2022-kaartwaarden (per km²) volgen dezelfde trend, maar met veel spreiding.

**Relatie (rode lijn in fig. 5.8, afgelezen):**

  natte depositie ≈ 245 + 11,1 · C_NH₃   [mol N/ha/jaar; C in µg/m³]

De bandbreedte van de waarnemingen (stippellijnen) ligt ongeveer −45/+30 mol om de lijn. Afgelezen uit een figuur, dus de laatste cijfers zijn onzeker.

| C (µg/m³) | Nat (mol N) | Nat (kg N) |
|---|---|---|
| 3 | 278 | 3,9 |
| 7 | 323 | 4,5 |
| **9 (standaard)** | **345** | **4,8** |
| 20 | 467 | 6,5 |

**Aanpassing.**
- Standaard volgt de natte depositie uit de achtergrondconcentratie via deze relatie. Intercept en helling zijn in te stellen; de vaste waarde (OPS-2022, 297 mol) blijft als keuze.
- **Bijdrage van de stal (optie, standaard uit).** De helling werkt dan als een 'natte depositiesnelheid' op C_stal: 11,1 mol N/ha/jaar per µg/m³ is 0,060 cm/s, ongeveer 6 % van de droge v_d.
  - Dit is een extrapolatie: de relatie komt van jaargemiddelden op regionale stations (3–29 µg/m³), niet van de pluim vlak bij een stal.
  - Uitregenen gebeurt over de hele pluimhoogte, niet alleen aan de grond.

**Resultaat bij de standaard** (9 µg/m³, χ_c 5, v_d 0,99 cm/s): droog 10,3 + nat 4,8 = **15,1 kg N/ha/jaar** uit NH₃. Dat ligt binnen de doelwaarden (droog 10–12, nat 4–6).

**Beperkingen.**
- **Weinig data.** De relatie rust op drie stations en ligt per periode lager naarmate de tijd voortschrijdt (fig. 5.7).
- **Neerslag niet apart.** Fig. 5.7 (rechts) deelt de depositie ook door de neerslag. Een koppeling aan de KNMI-neerslag zit niet in de app.

---

## 4. Rav-technieken en kalibratie

### Methode
Alle 234 Rav-systemen (14 diercategorieën) zijn met `compareAllRav()` doorgerekend. Per systeem is de modelreductie ten opzichte van traditioneel vergeleken met de Rav-reductie. Daarnaast zijn de aannames per techniek naast de literatuur gelegd.

- 210 van de 234 systemen bevatten een herkende techniek.
- Gemiddeld absoluut verschil: **11 procentpunt**.
- Correlatie tussen Rav- en modelreductie: **r = 0,76**.

### Per techniek

Een bias groter dan 0 betekent dat het model meer reductie geeft dan Rav.

| Techniek | Aanname | n | Bias | MAE | Literatuur | Oordeel |
|---|---|---|---|---|---|---|
| Luchtwasser | rendement uit Rav-tekst | 77 | +0,8 | 1,5 | — | goed, op één fout na (zie onder) |
| Mestband (vaste mest) | TAN-laag ×0,3 | 17 | −0,1 | 7,1 | — | goed |
| Aanzuren | pH −1,5 | 5 | −3,0 | 8,7 | opslag: −71 % (rund) en −77 % (varken) (Kupper et al. 2020); kelder pH 4–4,5: −37 %, met spoelen −60 % (Monteny 2000, review) | goed |
| Mestopvang in water | TAN ×0,4 | 5 | −2,9 | 16 | verdunning rundveemest −48 % (Kupper et al. 2020) | redelijk |
| Gescheiden afvoer | keldervlak ×0,4 | 5 | −3,3 | 11 | — | redelijk |
| Afdichting (kleppen, flappen) | uitwisseling ×0,2 | 14 | −0,8 | 18 | Rav-paren: A 1.10 → A 1.9 (7,0 → 6,0) en A 1.11/1.12 → A 1.15 (11,8–12,2 → 10,3) = **13–15 %** extra; model: 8,6 → 7,5 = **13 %** | **bijdrage klopt**; zie A 1.13/1.28 |
| Snelle urineafvoer | laagdikte ×0,5 | 52 | +2,2 | 15 | Rav 6–52 % voor verschillende vloeren; vlakke V-vloer −48 tot −52 % (Swierstra et al. 1995, in Monteny 2000) | gemiddeld goed, maar één factor voor alle vloeren |
| Mestschuif | gekalibreerd (η ≈ 0) | 33 | +2,0 | 16 | WLR 1304: schuiven alleen geen effect | goed |
| Spoelen | gekalibreerd op WLR 1304 (sproeien) | 8 | −5,0 | 25 | roostervloer spoelen: max. −17 % (De Boer et al. 1994; Ogink & Kroodsma 1996) | melkvee te veel reductie (zie onder) |
| Droging | TAN-laag ×0,3 | 39 | +9,2 | 13 | — | model iets te gunstig |
| Dichte vloer | uitwisseling ×0,3 | 4 | +14 | 14 | dichte V-vloer −48 tot −52 % (Monteny 2000) | te gunstig in combinatie |
| Oppervlak (max. m²) | keldervlak naar Rav-grens | 23 | −19 | 22 | — | model te weinig reductie |
| Mestkoeling | kelder −6 °C | 3 | −27 | 27 | melkvee WLR 1486: kelder 3,8 °C kouder, NH₃ −9 % (niet significant); modelstudie −40 % (Wu et al. 2019, in WLR 1486) | Rav-koeldek bij varkens ≫ model (zie onder) |

### Opvallende systemen bij melkvee (A 1)

| Code | Rav | Model | Rav-reductie | Model-reductie | Oorzaak |
|---|---|---|---|---|---|
| A 1.39 | 3,0 | 0,4 | 77 % | 97 % | **vertaalfout**: de wasser behandelt alleen de afgezogen kelderlucht in een natuurlijk geventileerde stal; het model past 95 % toe op alle stallucht |
| A 1.13, A 1.28 | 7,0 / 6,0 | 11,7 | 46–54 % | 8 % | cassettes of kleppen op een gewoon rooster zonder herkende vloeraanpassing; de vloer, die ≈ 70 % van de emissie geeft, blijft onveranderd |
| A 1.2, A 1.4 | 10,2 / 9,2 | 6,4 | 22–29 % | 50 % | spoelen gekalibreerd op frequent sproeien (WLR 1304); spoelen elke 3 uur is in de literatuur veel minder effectief (≤ 17 %) |
| A 1.5, 1.8, 1.11, 1.12 | 11,8–12,2 | 8,6 | 6–9 % | 33 % | "sleufvloer" valt onder snelle urineafvoer; Rav kent oudere sleufvloeren nauwelijks reductie toe |

### Kalibratiedoelen

| Doel | Waarde | Bron | Oordeel |
|---|---|---|---|
| Stalemissie melkvee | 13,9 ± 0,93 kg/dp/j | WLR 1286 (11 stallen, 2018–2020) | goed; meetdagen inclusief weidegang |
| Aandeel vloer | 70 ± 10 % | Monteny 2000: kelder gemiddeld **25–40 %**, kortstondig tot 80 % bij groot T-verschil | consistent (vloer 60–75 %); de huidige 79 % zit aan de bovenkant |
| Temperatuureffect | 1,5 ± 0,6 %/°C | Ogink et al. 2014 (WLR 744) | goed |
| Water sproeien | −38 ± 5 % | WLR 1304 | goed voor sproeien; niet zonder meer over te zetten op spoelsystemen |
| Mestschuif | 0 ± 10 % | WLR 1304 | goed |
| Rav per diercategorie | ± 15 % | Rav Bijlage 1 (2023) | Rav-factoren zijn normwaarden, geen metingen; ±15 % is een redelijke tolerantie |

### Advies (Rav)
1. **A 1.39 en vergelijkbare systemen (kelderluchtafzuiging met wasser).** Pas het wasserrendement alleen toe op de kelderemissie als de omschrijving "kelderluchtafzuiging" bevat. Dit is een echte fout.
2. **Afvoer differentiëren.** Gebruik een factor per vloerfamilie (sleufvloer, hellende V-vloer, rubber met profiel, perforaties/drainage), of kalibreer per familie tegen de Rav-set. Met één factor van 0,5 haalt het model de Rav-spreiding (6–52 %) niet.
3. **Spoelen.** Een aparte, lagere efficiëntie voor spoelsystemen (literatuur ≤ 17 % op rooster), los van het sproeien uit WLR 1304.
4. **Cassettes en kleppen op rooster (A 1.13, A 1.28).** De Rav-reductie van circa 50 % is met alleen een lagere kelderuitwisseling niet te verklaren. Mogelijk sluiten de cassettes de spleet zo dat er een plas op de vloer blijft staan. Uitzoeken in de meetrapporten (de Rav-onderbouwing van deze systemen).
5. **Mestkoeling.** Voor melkvee is 6 °C kouder te veel; WLR 1486 meet 3,8 °C. Het Rav-koeldek bij varkens koelt vooral het **oppervlak**. Overweeg een aparte oppervlaktetemperatuur in plaats van een kelderbrede verlaging.
6. **Aanzuren, water, mestband, gescheiden afvoer en luchtwasser** zijn in lijn met de literatuur en de Rav-factoren.

### Doorgevoerd (6 december 2026)
- **Advies 1:** de luchtwasser bij kelderluchtafzuiging vangt alleen de kelderemissie af (`pitScrubberEfficiency`). A 1.39 gaat van 0,4 naar 5,3 kg (Rav 3,0). Het restverschil komt van het bevochtigen en schoonzuigen door de mestrobot, wat het model niet herkent.
- **Advies 3:** spoelen heeft een eigen efficiëntie (`flushEfficiency` 0,316). Die is gekalibreerd op −15 ± 5 % voor spoelen van roostervloeren (De Boer et al. 1994; Ogink & Kroodsma 1996). A 1.2 en A 1.4 gaan van 50 naar 39 % reductie (Rav 22–29 %); de rest komt van de snelle urineafvoer (advies 2).
- **Spoelgoten bij varkens** zijn een aparte techniek gebleven, met de efficiëntie van water sproeien (ongewijzigd). Het mechanisme, mest onder het rooster wegspoelen, past niet in het vloerplasmodel. Het model geeft hier te weinig reductie (bias −30 procentpunt, n = 4).
- **Overige kalibratie:** ongewijzigd, χ² 0,816. Over alle Rav-systemen: MAE van 11,1 naar 10,9 procentpunt, r van 0,76 naar 0,77.

### Doorgevoerd (7 december 2026): snelle urineafvoer per vloerfamilie
**Advies 2** is doorgevoerd. De ene factor 0,5 op de achterblijvende urinelaag is vervangen door een factor per vloerfamilie. Elk systeem valt in de eerste familie waarvan de omschrijving overeenkomt. Per familie is de factor gefit op de Rav-reducties van de systemen in die familie, met hun overige technieken erbij (`fitDrainFactors` in ravCompare.ts, kleinste kwadraten).

| Familie | Herkenning | n | Factor | RMSE (procentpunt) |
|---|---|---|---|---|
| Varkens (driekantrooster, mestgoot) | alle varkenssystemen met afvoertechniek | 14 | 0,23 | 16 |
| Sterk hellende langssleuven | "sterk hellend" | 2 | 0,39 | 4 |
| V-vloer, afschot naar giergoot | v-vorm, giergoot, gierafvoerbuis, afschot | 10 | 0,51 | 13 |
| Perforaties, drainerende vloer | perforaties, drainerend, urineafvoergaatjes | 3 | 0,39 | 14 |
| Sleufvloer, vlakke vloer met sleuven | sleuf, sleuven | 9 | 0,72 | 13 |
| Rooster met bolle rubber toplaag | bolle | 4 | 0,36 | 3 |
| Hellende of geprofileerde vloer (overig) | rest | 10 | 0,71 | 9 |

**Resultaat.**
- Afvoertechniek: MAE van 14,0 naar 10,4 procentpunt.
- Alle Rav-systemen: MAE van 10,9 naar 10,0 procentpunt, r van 0,77 naar 0,80.
- Sleufvloeren (A 1.5, 1.8, 1.11, 1.12) gaan van 33 naar 18 % reductie (Rav 6–9 %).
- A 1.4 gaat van 39 naar 28 % (Rav 29 %).
- Bolle rubber toplaag (A 1.10, A 1.30) gaat naar 44 % (Rav 38–46 %).

**Beperkingen.**
- **Geen onafhankelijke toets meer.** De factoren zijn op de Rav zelf gefit. Voor deze systemen is de Rav-vergelijking daardoor een fit, geen toets. Een onafhankelijke toets vraagt meetrapporten per vloertype.
- **V-vloer lager dan de meting.** De V-vloer geeft in het model circa 32 % reductie. De Rav geeft gemiddeld 33 %, de meting van Swierstra et al. (1995) −48 tot −52 %.
- **Sleufvloer met afdichting is binnen de Rav tegenstrijdig.** A 1.14 en A 1.21 (flappen) geven 46 %, A 1.15 (kleppen) 21 %. Eén sleuffactor kan beide niet volgen.
- **Varkens: één factor voor verschillende situaties.** De varkensfactor compenseert vooral het kleinere mestoppervlak van mestgoten en smalle kanalen. Dat herkent het model niet.
  - Zeugen met alleen een driekantrooster: 31 % (Rav 40–57 %).
  - Combinaties met water of aanzuren: 86 % (Rav 64–74 %).

### Doorgevoerd (7 december 2026): cassettes en kleppen in de roosterspleten (A 1.13, A 1.28)
Hiermee is **advies 4** doorgevoerd.

**Mechanisme.** De Raad van State beschrijft het mechanisme van A 1.13 volgens de leaflet van het systeem (ABRvS 7 september 2022, ECLI:NL:RVS:2022:2557, r.o. 5). Er zijn twee effecten:
- Hellende groeven in de cassettes voeren de urine versneld af naar de kelder, zodat er weinig tot geen urine op de vloer achterblijft.
- Afsluitkleppen beperken de uitwisseling tussen kelderlucht en stallucht.

Het model herkende alleen het tweede effect. Daardoor kwam het op 8 % reductie in plaats van circa 50 %. A 1.28 (Proflex: rubber toplaag, composietnokken met hellend profiel, kunststof kleppen) werkt op dezelfde manier.

**Aanpassing.** Er is een nieuwe vloerfamilie *cassette* (herkenning: "cassettes" of "kunststof kleppen"), bovenop de bestaande techniek afdichting. De factor op de urinelaag is 0,39, gefit op de Rav (n = 2). De factoren van de andere families veranderen daardoor niet.

| Code | Rav | Model voor | Model na |
|---|---|---|---|
| A 1.13 | 7,0 kg (−46 %) | 11,7 kg (−8 %) | 6,4 kg (−50 %) |
| A 1.28 | 6,0 kg (−54 %) | 11,7 kg (−8 %) | 6,4 kg (−50 %) |

Over alle Rav-systemen gaat de MAE van 10,0 naar 9,7 procentpunt en r van 0,80 naar 0,81.

**Kanttekening: praktijk versus Rav.** De factor is gefit op de Rav-waarde, dus het model beschrijft hier het ontwerp van het systeem zoals het bedoeld is. Praktijkgegevens wijzen op veel minder effect:

- **Praktijkmetingen (WLR 1286, Mosquera et al. 2021).** In zes emissiearme melkveestallen was de gemeten emissie gemiddeld 12,5 ± 1,3 kg/dp/j, tegen een gemiddelde Rav-factor van 9,5. Dat is niet significant lager dan de 13 kg van een traditionele roostervloer.
- **Stikstofbalansen (CBS-rapport 2019, 189 stallen met A 1.13).** De onverklaarde stikstofverliezen zijn 5–12 % van de excretie, tegen 1–6 % bij traditionele stallen. Dat wijst op een hogere NH₃-emissie dan de Rav-factor.
- **Oorzaken (CDM-advies).** De CDM noemt vuile vloeren en urineplassen op emissiearme vloeren, ook in stallen die aan de technische eisen voldoen.
- **Uitspraak.** De Raad van State oordeelde dat de Rav-factor van A 1.13 bij een passende beoordeling niet de vereiste zekerheid biedt.

Zie de praktijkvariant hieronder.

### Doorgevoerd (7 december 2026): praktijkvariant voor emissiearme vloeren
Naast het Rav-ontwerp is er nu een keuze **praktijk**. Die staat op de tabbladen Stal, Keten en Rav-systemen, onder "Effect emissiearme vloer".

**Gegevens (WLR 1286, Mosquera et al. 2021, §4.3 en tabel 6).**

| | Gemeten (kg/dp/j) | Rav (kg/dp/j) |
|---|---|---|
| 12 stallen met traditionele roostervloer | 13,9 ± 0,93 | 13 |
| 6 stallen met emissiearme (dichte) vloer | 12,5 ± 1,32 | gemiddeld 9,5 |

- **Gemeten reductie:** 1 − 12,5/13,9 = **10 %** (±11 %, uit de standaardfouten).
- **Rav-reductie:** 1 − 9,5/13 = **27 %**.
- **Verhouding:** in de praktijk wordt **0,37** van het ontwerpeffect gehaald.
- **Spreiding tussen de zes stallen:** de referentiemetingen (9 dagen per stal) gaven 9,5 (dichte sleuvenvloer), 11,5 (HCI W5), 9,9 (HCI W2), 16,1 (Cow-rubber), 11,3 (A 1.14) en 16,5 kg (A 1.22 met bolle rubber en flappen).

**Uitwerking.**
- **Welke technieken:** snelle urineafvoer (alle vloerfamilies), afdichting, dichte vloer en beperkt besmeurd oppervlak, alleen bij rundvee. Ze hebben het kenmerk `floor`.
- **Hoe:** ze realiseren een deel r van hun parameterverandering, met f_praktijk = 1 − r·(1 − f).
- **Waarde van r:** r = **0,39** (`fitPracticeRealization`, bisectie). Bij die waarde is over de 37 melkveesystemen met een vloertechniek (zonder luchtwasser) de gemiddelde modelreductie 0,37 × die van de Rav-variant: 12 % tegen 32 %.
- **Wat niet verandert:** luchtwasser, aanzuren, mestopvang in water, spoelen en schuiven. Die zijn op metingen gekalibreerd of komen uit de Rav-omschrijving. Varkens en pluimvee blijven ook ongewijzigd, omdat de metingen alleen melkvee betreffen.

**Resultaat (melkvee, praktijk).**

| Code | Rav | Praktijk |
|---|---|---|
| A 1.5 | 11,8 | 12,0 kg |
| A 1.9 | 6,0 | 10,7 kg |
| A 1.10 | 7,0 | 10,9 kg |
| A 1.13 | 7,0 | 10,8 kg |
| A 1.14 | 7,0 | 11,8 kg (gemeten 11,3) |
| A 1.22 | 11,0 | 11,8 kg (gemeten 16,5) |
| A 1.28 | 6,0 | 10,8 kg |
| A 1.39 | 3,0 | 7,8 kg (de wasser blijft volledig werken) |

**Beperkingen.**
- De verhouding van 0,37 rust op zes stallen, met een grote onzekerheid: de gemeten reductie is 10 ± 11 %.
- Het is één factor voor alle vloertypen. De metingen zijn te weinig om per familie te onderscheiden.

### Doorgevoerd (7 december 2026): mestkoeling als oppervlaktekoeling
Hiermee is **advies 5** doorgevoerd.

**Gegevens (WLR 1486, Puente-Rodríguez et al. 2024, tabel 3 en 4).** In een melkveekelder met koelleidingen is de mest vergeleken met een niet-gekoelde referentiekelder:

| | Gekoeld | Referentie | Verschil |
|---|---|---|---|
| Mesttemperatuur, gemiddeld | 9,3 °C | 13,1 °C | −3,8 °C |
| Temperatuur mestoppervlak | 12,3 °C | 13,6 °C | **−1,3 °C** |
| Bodem van de kelder | 7,0 °C | 13,9 °C | −6,9 °C |

- In de gekoelde kelder liep het verschil tussen oppervlak en bodem incidenteel op tot 10 °C.
- De NH₃-emissie van het mestoppervlak was gemiddeld 9 % lager. Dat verschil is niet significant.
- 9 % past bij de −1,3 °C aan het oppervlak (Aarnink & Elzing 1998: ongeveer 7 % per °C), niet bij de −3,8 °C gemiddeld.
- Het rapport zelf schrijft dat koelleidingen geen invloed hebben op de vloer, en dat het mestoppervlak snel gekoeld moet worden om effect te hebben.

**Aanpassing.**

*Model.* De kelder heeft nu een aparte bulk- en oppervlaktetemperatuur (`pitTemperatures` in stal.ts, `T_surface_C` in de kelder):
- de omzetting (hydrolyse, mineralisatie) volgt de bulktemperatuur;
- de emissie en de uitwisseling met de stal volgen de oppervlaktetemperatuur.

*Koelleidingen in de kelder* (Rav-omschrijving zonder koeloppervlak, bijvoorbeeld "mestkoeling"):
- de bulk wordt 3,8 °C kouder;
- het oppervlak koelt 1,3/3,8 = 34 % daarvan mee.

Melkvee komt zo op −4 % emissie (WLR 1486: −9 %, niet significant). Dit vervangt de oude −6 °C op de hele kelder.

*Koeldek* (Rav "xx % koeloppervlak"; drijvende koelelementen):
- het mestoppervlak wordt 8 °C kouder per 100 % koeloppervlak, gefit op de Rav;
- het wordt niet kouder dan het koelmiddel (10 °C, grondwater of warmtepomp);
- de bulk verandert niet.

**Resultaat.**

| Code | Rav-reductie | Model na |
|---|---|---|
| D 1.3.8.1 / D 1.3.8.2, zeugen (115 / 135 % koeloppervlak) | 48 % | 35 % |
| D 1.1.11, biggen (150 % koeloppervlak) | 75 % | 45 % |

De drie systemen geven nu gemiddeld 38 % reductie. Met de oude −6 °C op de hele kelder was dat 30 %; de Rav geeft gemiddeld 57 %.

- Mestkoeling: bias van −27 naar −19 procentpunt (n = 3).
- Alle Rav-systemen: MAE van 9,7 naar 9,6 procentpunt, r 0,81.

**Beperkingen.**
- **Begrenzing door het koelmiddel.** Bij koeling naar 10 °C haalt het model voor varkens hooguit 35–45 %. Het oppervlak van de keldermest is in het model 17,5 °C bij zeugen en 21,5 °C bij biggen. De Rav-reducties van 48–75 % vragen een groter temperatuureffect, of een ander mechanisme.
- **Mogelijke extra mechanismen.** Een koude toplaag vormt een stabiele laag, met minder menging en dus minder aanvoer van TAN naar het oppervlak. Ook stijgt er minder warme lucht op uit de kelder. Het model rekent geen van beide.
- **Niet herkend.** Kraamzeugen (D 1.2.12) zitten niet in het model. Het "koelsysteem" in de combinatiesystemen D 1.3.16 en D 3.2.19 wordt niet herkend; die systemen geven al te veel reductie.

### Doorgevoerd (7 december 2026): verkleind emitterend mestoppervlak (varkens) en droging per familie
Dit waren de twee technieken met de grootste resterende afwijking:
- verkleind emitterend mestoppervlak: n = 23, gemiddeld 18 procentpunt te weinig reductie;
- mest- en strooiseldroging: n = 39, gemiddeld 9 procentpunt te veel reductie.

**Verkleind emitterend mestoppervlak.**

*Oorzaak.* Het model verkleinde alleen het kelderoppervlak. In de varkensprofielen geeft de vloer (urine op het rooster) ongeveer de helft van de emissie. Bij biggen gaf 0,07 m² in plaats van 0,35 m² daardoor maar 45 % reductie (Rav 75 %).

*Aanpassing.* In varkenshokken ligt het rooster boven het mestkanaal. Een kleiner emitterend mestoppervlak betekent dan evenredig minder bevuild rooster. Bij varkens schalen daarom kelder én vloerbron met dezelfde factor (`emittingArea` in ravTechniques.ts). Dat geldt ook voor 'verkleind mestoppervlak' (× 0,6) en 'volledig rooster' (× 1,5). Bij rundvee staat de loopvloer los van de keldermaat; daar verandert alleen de kelder. Hier is niets gefit.

*Wat het oplevert.*
- **Biggen** (zes systemen met alleen deze techniek): gemiddelde afwijking van −29 naar −1 procentpunt, MAE 6.
- **Vleesvarkens.** De Rav is hier niet eenduidig in het oppervlak:
  - bij 0,8 m² per dier geeft D 3.2.6.1.1 50 % en D 3.2.6.2.2 20 %;
  - bij 0,18 m² geeft D 3.2.7.1.1 67 % en D 3.2.7.2.1 50 %.
  
  Het model volgt het oppervlak, dus een deel van die spreiding blijft. De Rav-reductie hangt kennelijk ook af van de uitvoering (schuine putwanden, mestgoot, water- en mestkanaal), wat de omschrijving niet altijd noemt.

**Droging.**

*Oorzaak.* Eén factor (TAN in de mestlaag × 0,3, 'aanname') kan de spreiding niet volgen. De Rav-reducties lopen van −47 % (E 2.4, geforceerde droging in een deeppitstal: de mest blijft de hele ronde in de stal) tot 94 % (E 5.1, zwevende vloer).

*Aanpassing.* Zoals bij de snelle urineafvoer is er nu één factor per drogingsfamilie, gefit op de Rav-reducties (`fitDryingFactors` in ravCompare.ts). Bij pluimvee is de modelreductie vrijwel 1 − factor.

| Familie (eerste treffer telt) | n | Factor | Rav-reducties |
|---|---|---|---|
| Deeppit/highrise/kanalenstal | 1 | 1,47 | −47 % |
| Mestbandbeluchting, droogtunnel (met mestband 0,3) | 11 | 0,41 | 75–96 % |
| Beluchtingscapaciteit ≥ 0,2 m³/dier/uur | 2 | 0,15 | 83–87 % |
| Zwevende of geperforeerde vloer | 2 | 0,12 | 82–94 % |
| Beluchting onder verhoogde vloer, buizen, kokers | 4 | 0,44 | 47–65 % |
| Warmtewisselaar, buizenverwarming | 7 | 0,30 | 69–72 % |
| Warmteheaters, vloerverwarming, mixlucht (overig) | 12 | 0,48 | 44–59 % |

**Let op.** De Rav-vergelijking is voor deze systemen geen onafhankelijke toets meer. Deeppit rust op één systeem. Bij de refit is de factor voor varkens met snelle urineafvoer (driekantrooster, mestgoot) van 0,23 naar 0,16 gegaan.

**Resultaat (alle Rav-systemen).**

| | Voor | Na |
|---|---|---|
| Verkleind emitterend oppervlak (n = 23): bias / MAE | −18,4 / 22,7 | +0,7 / 17,6 |
| Droging (n = 39): bias / MAE | +9,2 / 13,4 | 0,0 / 4,1 |
| Verkleind mestoppervlak D 1.1.5 | −21 | −5 |
| Volledig rooster (n = 3): bias | +10 | −6 |
| **Alle systemen: MAE / r** | **9,6 / 0,81** | **7,1 / 0,90** |

**Beperkingen.**
- **Combinatiesystemen schieten verder door.** Bij D 3.2.19, D 1.3.16 en D 1.1.18 (klein oppervlak met afvoer, spoelen en water) gaf het model al te veel reductie (86 %, Rav 64–74 %). Dat wordt nu iets meer (bias spoelen +17, water +8). De technieken worden daar gestapeld alsof ze onafhankelijk zijn.
- **Droging vraagt metingen.** De drogingsfactoren zijn een vertaling van de Rav, geen mechanisme. Een droge-stofgehalte of watergehalte in het model van de mestlaag (minder hydrolyse bij < 40 % water) zou de familie-indeling kunnen vervangen.

---

## 5. Mestopslag buiten (M12)

### Doorgevoerd (7 december 2026)
Tussen de kelder en het uitrijden kan nu een opslag buiten staan, een mestsilo of mestbassin (`models/opslag.ts`; keuze "Opslag buiten" op het tabblad Keten).

**Keten.**
- De kelder wordt elke 30 dagen overgepompt tot een bodemlaag van 7 dagen mest.
- De giften van de rekenregel komen met dezelfde volumes uit de opslag. Bij handmatige invoer geldt dag:fractie voor de opslag.
- De opslag begint met de voorraad die de kelder zonder opslag zou hebben, min de bodemlaag.
- Het uitrijden (ALFAM2) rekent met de samenstelling van de mest uit de opslag.
- De standaardmaat is zes maanden mest bij 4 m mesthoogte; voor 120 melkkoeien is dat 383 m².

**Model.**
- Ureumhydrolyse en mineralisatie zoals in de kelder (`transformRates`), bij de mesttemperatuur van de opslag.
- De mesttemperatuur volgt de buitenlucht met een tijdconstante van 15 dagen (aanname).
- Emissie met het tweefilmmodel:
  - wind op het mestoppervlak = 0,5 × wind op 10 m (luwte van de wand, aanname);
  - karakteristieke lengte = diameter;
  - buitenlucht zonder NH₃.
- De emissie is lineair in de TAN en wordt impliciet geïntegreerd, zodat het ook bij een bijna lege opslag stabiel blijft.

**pH aan het oppervlak.** Eerst is dezelfde pH-verschuiving gebruikt als in de kelder (+0,85, gekalibreerd op de stal). Dat gaf voor open rundveemest 0,84 g NH₃/m²/h, ongeveer tien keer de gemeten waarde. Met oppervlakte-pH = bulk-pH:

| Open opslag, 1 jaar | Model | Kupper et al. (2020), tabel 8 (basisemissie tank) |
|---|---|---|
| Rundveedrijfmest | 0,16 g NH₃/m²/h | 0,08 (95 %-interval 0,07–0,09; n = 45) |
| Vleesvarkens / zeugen | 0,21 / 0,24 g NH₃/m²/h | 0,24 (0,17–0,34; n = 23) |

Hier is niets gefit. Varkens kloppen. Voor rundvee geeft het model twee keer de gemeten waarde. Rundveedrijfmest vormt makkelijk een drijflaag, en die zit in een deel van de 'open' metingen. Het model rekent die niet.

**Afdekking.** De reductie per type komt uit Kupper et al. (2020), tabel 11: gemiddelden van de metingen, apart voor rundvee en varkens.

| Afdekking | Rundvee | Varkens |
|---|---|---|
| Drijflaag van stro | 71 % (n = 8) | 73 % (n = 8) |
| Drijvende folie | 66 % (n = 4) | 88 % (n = 6) |
| Tentoverkapping (standaard) | 77 % (n = 2) | 89 % (n = 2) |
| Vaste afdekking (beton, hout) | 73 % (n = 6) | 64 % (n = 7) |

**Vergelijking met NEMA.** NEMA rekent met een vast percentage van de opgeslagen N (Van Bruggen et al. 2024, tabel B14.3):
- runderdrijfmest: 1,0 % afgedekt (2005–2022) en 4,8 % onafgedekt (1990–2004);
- vleesvarkensdrijfmest: 2,0 % afgedekt en 8,3 % onafgedekt.

Volgens Velthof et al. (2009, p. 53) rust de factor voor afgedekte opslagen op onderzoek van De Bode (1990), en is de emissie laag: 1–2 % van de totale N.

Het model, voor 120 melkkoeien over een heel jaar vanaf 1 september:

| Afdekking | Emissie opslag | % van de N in de opslag |
|---|---|---|
| Open | 454 kg N | 2,4 % |
| Drijflaag van stro | 140 kg N | 0,7 % |
| Drijvende folie | 164 kg N | 0,9 % |
| Tent | 112 kg N | 0,6 % |
| Vaste afdekking | 131 kg N | 0,7 % |

Het model ligt tussen Kupper (per m²) en NEMA (als deel van de N): onder NEMA, boven Kupper. Met opslag daalt ook de stalemissie licht, van 13,5 naar 13,2 kg NH₃ per dierplaats per jaar. De kelder blijft dan laag. De uitrijdemissie daalt van 1465 naar 1395 kg N, omdat er minder TAN in de opgeslagen mest zit.

### Doorgevoerd (7 december 2026): natuurlijke korst op rundveedrijfmest
Open rundveeopslag gaf zonder korst twee keer de gemeten emissie per m². Daarom is een natuurlijke korst toegevoegd (`CrustSpec` in opslag.ts; keuze "Natuurlijke korst" bij open opslag).

**Literatuur.** Kupper et al. (2020, §4.2.2 en §4.2.4):
- **Wanneer.** Een korst vormt zich alleen bij vezelrijke mest: vooral rundvee, minder varkens. Dat gebeurt boven ongeveer 20 g/L droge stof (Sommer et al. 2006; Wood et al. 2012).
- **Werking.** De korst is een extra weerstand voor de overdracht (Olesen & Sommer 1993); daarnaast kan NH₃ in de korst oxideren (Nielsen et al. 2010). Alle aangehaalde studies vinden een lagere NH₃-emissie.
- **Variatie.** Dikte, bedekking en duur van de korst wisselen. Kupper telt hem daarom niet als afdekking, maar als factor die de basisemissie mede bepaalt.
- **Verstoring.** Roeren, vullen en leegmaken verstoren het oppervlak. Aanvoer onder het oppervlak spaart de korst.

**Model.**
- **Bedekking.** De korstbedekking c (0–1) groeit na een verstoring naar c_max met een tijdconstante van 14 dagen (aanname).
- **Maximale bedekking.** c_max loopt lineair van 0 bij 2 % droge stof naar 1 bij 4 %. De drempel komt uit de literatuur, de helling is een aanname. Het drogestofgehalte is dat van het uitrijden (rundvee 8,5 %).
- **Effect.** De emissie wordt vermenigvuldigd met (1 − 0,71·c). De 0,71 is de reductie door een drijflaag van stro bij rundvee (Kupper, tabel 11), als analogie: een eigen waarde voor de natuurlijke korst is niet gelezen.
- **Breken.** Mixen vóór elke gift breekt de korst (c = 0). Overpompen onder het oppervlak (standaard) laat hem heel; overpompen bovenop breekt hem ook.
- **Toepassing.** Alleen bij open opslag: de afdekreducties van tabel 11 zijn gemeten ten opzichte van open opslag. Bij varkensmest geldt geen korst.

**Resultaat** (120 melkkoeien, open opslag, een jaar vanaf 1 september). Er is niets gefit.

| Variant | Emissie per m² | % van de N | Korst gemiddeld |
|---|---|---|---|
| Zonder korst | 0,164 g NH₃/m²/h | 2,4 % | 0 % |
| **Met korst (standaard)** | **0,064** | **0,9 %** | **88 %** |
| Opbouw 7 dagen / 30 dagen | 0,057 / 0,078 | 0,8 / 1,1 % | 94 / 78 % |
| Overpompen bovenop | 0,100 | 1,5 % | 56 % |
| 3 % droge stof | 0,115 | 1,7 % | 44 % |

Kupper et al. (2020, tabel 8) meten voor rundveedrijfmest 0,08 g NH₃/m²/h, met een 95 %-interval van 0,07–0,09. Die metingen bevatten zowel opslagen met als zonder korst. Het model met korst ligt net onder dat interval. Binnen de redelijke aannames loopt het van 0,057 tot 0,10.

**Beperkingen.**
- **Korst.** De sterkte (0,71) en de opbouwtijd (14 d) van de korst zijn aannames. Ook de vorm van c_max boven de drempel is een aanname. Regen, vorst en uitdroging van de korst zijn niet gemodelleerd.
- **Kleine aantallen.** Tent en folie rusten op 2–6 metingen per mestsoort.
- **Ongetoetste aannames.** De windfactor (0,5) en de tijdconstante van de mesttemperatuur (15 d) zijn niet aan metingen getoetst.
- **Verschil met NEMA.** NEMA geeft een vast percentage van de N; het model rekent per oppervlak, dus de uitkomst hangt af van de maat van de opslag.

---

## Bronnen

**Lokaal in deze map (✅ PDF):**
- 2000 - Monteny - PhD thesis - Modelling of ammonia emissions from dairy cow houses (WUR). Hoofdstuk 2 (review van maatregelen) en het hoofdstuk over de bijdrage van kelder en vloer.
- 2014 - Ogink et al. - WLR 744 - Actualisering ammoniakemissiefactoren rundvee.
- 2020 - Kupper et al. - Ammonia and GHG emissions from slurry storage – a review. *Agric. Ecosyst. Environ.* 300:106963. Tabel 8, 10 en 11.
- 2021 - Mosquera et al. - WLR 1286.
- 2022 - Van Dooren et al. - WLR 1304.
- 2023 - Van der Zee et al. - RIVM 2023-0041 - NEMA methodology. §10.6.
- 2024 - Puente-Rodríguez et al. - WLR 1486 - Mest koelen.
- 2024 - Van Bruggen et al. - WOt technical report 264 - NEMA 1990–2022. Tabel 2.7, B3.4 en B14.3.
- 2010 - Massad et al. - Bi-directional ammonia exchange.
- 2025 - Sauter et al. - The OPS-model, description of OPS 5.3.1.0. Hoofdstuk 5 en tabel 2.5.

**Online:**
- Dai & Karring (2014). A determination and comparison of urease activity in feces and fresh manure from pig and cattle in relation to ammonia production and pH changes. *PLOS ONE* 9(11):e110402. https://pmc.ncbi.nlm.nih.gov/articles/PMC4232307/
- Hao et al. (2019). *Sustainability* 11(22):6396. https://www.mdpi.com/2071-1050/11/22/6396
- Sørensen (1998). Mineralization and immobilization of nitrogen in stored animal manure. *Biol. Fertil. Soils*. https://link.springer.com/article/10.1007/s003740050404
- Virginia Tech, mineralisatie van N in vloeibare melkveemest: https://vtechworks.lib.vt.edu/handle/10919/101749
- National Research Council (2003). *Air Emissions from Animal Feeding Operations*. https://www.nationalacademies.org/read/10586/chapter/17
- OPS 5.3.1.0-documentatie (RIVM): https://www.rivm.nl/sites/default/files/2025-05/ops_documentation_5.3.1.0.pdf
- Van Bruggen et al. (2023). NEMA 1990–2021: https://legacy.emissieregistratie.nl/erpubliek/documenten/02%20Landbouwemissies/2023%20(Van%20Bruggen,%20et%20al.)%20Emissies%20naar%20lucht%20uit%20de%20landbouw%20berekend%20met%20NEMA%201990-2021.pdf
- WUR, CDM-advies over de doorrekening van bronmaatregelen: https://www.wur.nl/nl/show/cdm-advies-doorrekening-bronmaatregelen-stikstof-in-de-melkveehouderij.htm
- WUR/CBS-advies over correctiefactoren: https://open.overheid.nl/documenten/7c7d5d6e-a2bf-4ede-81d6-803417edf955/file
- Provincie Drenthe (2024). Quickscan ammoniak: https://www.provincie.drenthe.nl/publish/pages/139326/2024-03-26_maatregelpakketten_2024_2026_dplg_bijlage_1c_maatregelpakket_generiek_quickscan_ammon.pdf
- RVO, Handreiking BEX 2024: https://www.rvo.nl/sites/default/files/2024-04/240418%20Handreiking%20BEX%202024%20versie%201.0.pdf

- Velthof et al. (2009). Methodiek voor berekening van ammoniakemissie uit de landbouw in Nederland. WOt-rapport 70. https://edepot.wur.nl/5140 (§3.2.4 en p. 53).
- RIVM DepAC-broncode (DEPAC, standaardconfiguratie RIVM): https://github.com/rivm-syso/DepAC — src/calc/params/gw/m_gw_nh3_sutton.f90, src/calc/params/gsoil/, src/defaults/default_depac_rivm.f90, src/calc/params/comp_points/m_comp_point_ammonia.f90.
- ABRvS 7 september 2022, ECLI:NL:RVS:2022:2557 (stalsysteem A 1.13, r.o. 5 en 9–10). Besproken in TvAR 2022/8110: https://www.hekkelman.nl/app/uploads/2022/11/TvAR-2022_8110.pdf

**Niet open toegankelijk (via de bovenstaande bronnen geciteerd):**
- Muck (1982), *J. Dairy Sci.* 65:2157.
- Fidaleo & Lavecchia (2003).
- Bussink (1992, 1994), *Fertilizer Research*.
- Wesely & Hicks (1977), *J. Air Pollut. Control Assoc.*
- Hicks et al. (1987), *Water Air Soil Pollut.*
- Beljaars & Holtslag (1990).
- Van Zanten et al. (2010), DEPAC (RIVM 680180001).
- Wichink Kruit et al. (2010), *Atmos. Environ.*
- Swierstra et al. (1995).
- De Boer et al. (1994).
- Ogink & Kroodsma (1996).
- Wu et al. (2019).
