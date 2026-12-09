# Tweede review wiskunde en modellen (december 2026)

Strenge controle van de afleidingen, formules, eenheden en modelkeuzes in `app/src/core`, na de opvolging van de eerste review (docs/05, §8). Er is geen code aangepast.
Stand van de code: commit `c2fc41f`.

## 1. Oordeel in het kort

- **Geen rekenfouten gevonden.** Ook de nieuwe onderdelen kloppen wiskundig:
  - het canopymodel (afleiding van χ_eff);
  - het stabiliteitsafhankelijke windprofiel;
  - de Laplace-posterior;
  - de Turner-dag/nachtgrens;
  - de fractie binnen R;
  - de pH-curve van urease.
- **Twee modelkeuzes in de verspreiding wegen zwaarder dan alles wat in de eerste review is gevonden.** Beide maken de bijdrage van de stal hoger dan in OPS. Dat heb ik in de OPS-documentatie zelf nagelezen (Sauter et al. 2025, docs/literatuur).
  1. **De depositie van de stal is bruto.** De app rekent de stalbijdrage met de bruto v_d. OPS gebruikt voor alle bijdragen een netto (effectieve) depositiesnelheid v_d' = v_d·(C − χ_tot)/C. Met de huidige instellingen is v_d' ≈ 0,56·v_d. De droge depositie van de stal ligt daardoor **~45 % hoger** dan bij de OPS-werkwijze (§3.1).
  2. **De transportwind is de wind op 2 m, op elke afstand.** OPS neemt voor bronnen aan de grond de wind op 0,67·σz, die met de afstand meegroeit. Met de vaste 2 m-wind ligt de concentratie van de stal op 100 m **~35 %** en vanaf 250 m **~55–85 %** hoger dan bij de OPS-werkwijze (§3.2).
- **Kalibratie.**
  - De posterior wordt berekend in een punt dat sinds de laatste modelwijzigingen net geen minimum meer is.
  - Door de volledige Hessiaan kan het informatieaandeel negatief worden.
  - De diersoortfactoren (0,28–2,2) laten zien dat het model voor andere diersoorten dan melkvee een factor 2–4 afwijkt vóór correctie (§3.3).
- **Kleinere punten** staan in §3.4–3.6. Het dagritme (uur tegen dag) is nagerekend en verwaarloosbaar (< 0,5 %).

## 2. Werkwijze

- **Opnieuw regel voor regel gelezen:**
  - deposition, resistances, plume en meteo (inclusief de nieuwe zonsstand en windprofielen);
  - calibration (inclusief de posterior);
  - kelder (inclusief de pH-curve van urease), vloer, stal, climate, chain, diurnal, grazing, nema en measures;
  - animals, voor zover het de koppeling met de modellen betreft.
- **Formules en constanten vergeleken met de bronnen:**

  | Onderdeel | Bron |
  |---|---|
  | Canopymodel | Nemitz et al. 2001 |
  | Γ_s | Wichink Kruit et al. 2010 |
  | Golder-coëfficiënten | Seinfeld & Pandis |
  | ψm en ψh | Paulson 1970; Beljaars & Holtslag 1991 |
  | Pasquill–Turner-tabel | Turner 1964 |
  | Effectieve depositiesnelheid en transporthoogte | OPS 5.3.1.0 (vgl. 5.34–5.37, §3 en §5) |

- **Numerieke controles** met een los testbestand buiten de repository: windroos Deelen (KNMI 2021–2025), standaardbedrijf (§5).

## 3. Bevindingen, op volgorde van belang

### 3.1 Bruto v_d voor de stal; OPS gebruikt een netto v_d (hoog)

- **Wat de app doet.** Het canopymodel is lineair in C, met Γ_s vast uit de achtergrondconcentratie:

  F = v_d·(C_achtergrond + C_stal − χ_eff)

  De stal draagt daardoor v_d·C_stal bij, met de **bruto** v_d. Het compensatiepunt werkt alleen op de achtergrond. Binnen deze aanname is dat consistent; docs/05 §3.1 schreef daarom "gevolg voor de stal: geen".
- **Wat OPS doet** (OPS 5.3.1.0, vgl. 5.36–5.37).
  - OPS-LT rekent niet met F = v_d·(C − χ_tot), maar met F = v_d'·C, met v_d' = v_d·(C_a − χ_tot)/C_a.
  - C_a en het langjarige gemiddelde zijn daarin de achtergrondconcentratie.
  - Die effectieve v_d' geldt voor de hele concentratie, dus ook voor de bijdrage van een bron.
  - Impliciet schaalt het compensatiepunt zo mee met de concentratie. Dat past bij Wichink Kruit et al. 2010, waar Γ_s evenredig is met de langjarige concentratie ter plaatse.
- **Hoe groot het verschil is.** Gemiddeld over de windroos van Deelen is χ_eff = 3,96 µg/m³ bij 9 µg/m³ (v_d-gewogen). Dan is v_d' ≈ 0,56·v_d. Nagerekend per cel, als Γ_s de langjarige concentratie ter plaatse volgt (inclusief de stal):

  | Afstand (noordoost) | 100 m | 250 m | 500 m | 1 km |
  |---|---|---|---|---|
  | Netto / bruto depositie stal | 0,55 | 0,54 | 0,53 | 0,53 |

  De droge depositie van de stal is in de app dus **~1,8× zo hoog** als bij de werkwijze van OPS.
- **Welke is juist?**
  - Fysisch zit de waarheid er waarschijnlijk tussen. Vegetatie bij een stal raakt op den duur N-verrijkt (hogere Γ_s); dat spreekt voor de OPS-werkwijze.
  - Het directe effect van een concentratiepiek op de huidmondjes is wel lineair; dat spreekt voor de app.
  - Voor vergelijkbaarheid met AERIUS/OPS is de netto v_d' de referentie.
- **Advies.**
  - Bied de OPS-werkwijze aan als keuze, of maak hem standaard: v_d' = v_d·(1 − χ_eff/C_achtergrond) per klasse, toegepast op de pluim. Dat geldt dan ook voor de bronuitputting, want de pluim verliest minder.
  - Laat de huidige bruto-uitkomst zien als bovengrens.
  - Herzie de zin in Over het model dat het compensatiepunt de stal niet raakt.

### 3.2 Transportwind op 2 m op elke afstand; OPS gebruikt 0,67·σz (hoog)

- **Wat de app doet.**
  - De wind op 10 m gaat per klasse met het Monin–Obukhov-profiel naar de bronhoogte (2 m). Factor: A 0,73, D 0,65, F 0,47.
  - Die wind geldt voor de hele pluim: C ∝ 1/u, en ook in de bronuitputting (v_d/u).
  - Sinds de correctie van docs/05 §3.3 is de factor in stabiele klassen nog lager dan neutraal.
- **Wat OPS doet** (OPS 5.3.1.0, §3 bij vgl. 3.24, en §5 bij vgl. 5.19).
  - Voor bronnen aan of bij de grond nemen u en K_z de waarde op een representatieve hoogte van 0,67·σz.
  - Die hoogte groeit met de afstand, omdat het massamiddelpunt van de pluim stijgt.
  - u volgt uit de wind op 10 m met het logaritmische profiel.
- **Hoe groot het verschil is.** Klasse D, met virtuele bron (σz0 = 3,7 m):

  | Afstand | 50 m | 100 m | 250 m | 500 m | 1 km |
  |---|---|---|---|---|---|
  | 0,67·σz | 4,3 m | 5,9 m | 10,4 m | 16,7 m | 26,6 m |
  | u(0,67·σz) / u(2 m) | 1,25 | 1,36 | 1,55 | 1,71 | 1,86 |

  Ter controle de windroos Deelen met de wind op 10 m in plaats van 2 m: de concentratie van de stal is dan op 100–1000 m een factor 1,57–1,61 lager, en de depositie een factor ~1,25 lager. De depositie daalt minder dan de concentratie, omdat er minder bronuitputting is.
- **Gevolg.** Dichter bij de bron dan ~50 m is 2 m een redelijke transporthoogte. Daarbuiten overschat de app de concentratie en de depositie van de stal ten opzichte van de OPS-werkwijze, oplopend met de afstand.
- **Combinatie met §3.1.** Op 250 m ligt de droge depositie van de stal grofweg een factor 2–2,5 boven de OPS-werkwijze. Precies is dat niet te zeggen, omdat ook de σ's van OPS anders zijn dan die van Briggs.
- **Advies.** Laat de transportwind meegroeien met 0,67·σz(x) (zelfde profiel, ondergrens bronhoogte). Of maak "wind op 10 m" een keuze, en vermeld de gevoeligheid. Doe dit vóór een OPS/AERIUS-vergelijking (J2/M3), anders domineert dit verschil die vergelijking.

### 3.3 Kalibratie (middel)

- **De posterior wordt niet in het minimum berekend.**
  - De kalibratie in `calibrated.ts` dateert van 7 december. Daarna is het model gewijzigd: D_NH3 volgens Massman, urease, en het canopymodel (dat heeft geen invloed op de stal).
  - In CURRENT is de gradiënt van J, uitgedrukt per σ_prior:

    | Parameter | Gradiënt |
    |---|---|
    | Laagdikte | −0,52 |
    | pH-verschuiving | −0,52 |
    | Overige | < 0,06 |

  - De doelen worden nog gehaald (z = −0,17 / +0,09 / +0,91). De Laplace-benadering hoort echter in het minimum te worden berekend; eventueel opnieuw kalibreren.
- **Volledige Hessiaan geeft een negatief informatieaandeel.**
  - De posterior gebruikt de volledige Hessiaan van χ². Met een residu dat niet nul is (z_T = 0,91) kan de term met de tweede afgeleiden negatief zijn.
  - Daardoor geeft de uitwisseling kelder ↔ stal −4 % "informatie". Een posterior die breder is dan de prior kan bij een Gaussische prior niet.
  - Met de Gauss–Newton-benadering (2·JᵀJ + prior), die per constructie positief definiet is:

    | | Volledige Hessiaan | Gauss–Newton |
    |---|---|---|
    | Uitwisseling | −4 % | **+15 %** |
    | Laagdikte | 94 % | 94 % |
    | pH-verschuiving | 89 % | 90 % |
    | E_a | 2 % | 1 % |
    | Effectief aantal parameters | 1,89 | **2,07** |

  - Advies: Gauss–Newton voor het informatieaandeel, of beide naast elkaar.
- **Diersoortfactoren als signaal.**
  - De factoren lopen uiteen:

    | Diersoort | Factor |
    |---|---|
    | Zoogkoe | 0,30 |
    | Big | 0,28 |
    | Schaap | 0,35 |
    | Leghen | 2,21 |
    | Kalkoen | 2,04 |
    | Paard | 1,31 |

    Zonder factor wijkt het model per diersoort dus een factor 2–4 af van de Rav.
  - De factor werkt tegelijk op de laagdikte van de plassen en op het emitterende kelderoppervlak. Bij zoogkoeien is de laagdikte daardoor 0,42 × 0,30 = 0,12 mm, ver onder de gemeten ~0,5 mm.
  - Gevolg: voor andere diersoorten dan melkvee zijn de verdeling vloer/kelder en het effect van maatregelen niet onderbouwd. Alleen het totaal is door constructie gelijk aan de Rav.
  - Advies: vermeld dit bij de diersoorten. Overweeg de factor alleen op de bron te zetten waar de grootste onzekerheid zit, bijvoorbeeld de excretieverdeling of het vloeroppervlak.
- **Temperatuurdoel en validatie spreken elkaar tegen.**
  - Doel: +1,5 %/°C (WLR 744, σ 0,6). Model: 2,05 %/°C (z = +0,91). Validatie (docs/05 §4): 2,8 %/°C gemeten in WLR 1286, met de conclusie "het model reageert te zwak".
  - Ten opzichte van het doel reageert het model dus te sterk, ten opzichte van de validatie te zwak.
  - Kies één referentie voor de kalibratie, of neem beide als doel met hun eigen onzekerheid. Pas de tekst van de validatie daarop aan.
- **Keten en kalibratie voor melkvee.** De kalibratie (stalmodel, vaste kelder-TAN 2,9, 3,9 m² vloer) geeft 13,74 kg NH₃/dp/jaar, de keten voor het standaardbedrijf 13,44 (−2,2 %). Het commentaar bij DAIRY_CONDITIONS zegt dat Stal en Keten zo overeenkomen; dat klopt binnen ~2 %, niet exact.
- **Prior bij de diersoorten heeft geen effect.** In stap 3 zit een prior op de diersoortfactor (σ = ln 2). Het nasturen op de keten daarna haalt het doel exact en heft die prior op. Klein, maar de prior suggereert iets wat niet gebeurt.

### 3.4 Canopymodel: aannames die de uitkomst sturen (middel–laag)

- **Wiskunde juist.**
  - χ_c = (g_a·C + g_s·χ_s)/(g_a + g_s + g_n) geeft exact F = v_d·(C − (R_c/R_s)·χ_s).
  - De formule van Γ_s (Wichink Kruit 2010) en χ_s (Nemitz 2001) is correct overgenomen; bij 9 µg/m³ en 20 °C: Γ_s 3701, χ_s 13,6 µg/m³.
- **Huidmondjes per klasse.** Klasse D (75 % van de uren) krijgt een halve opening, dag en nacht. D-nachten met dichte huidmondjes en D-dagen met volle opening geven gemiddeld hetzelfde, maar alleen als de dag/nachtverdeling binnen D ongeveer 50/50 is. Met de Turner-indeling is dat na te rekenen uit de uurbestanden.
- **Bladtemperatuur 20 °C.** Deze geldt voor de hele groeiperiode en alle dagklassen. χ_s is T-gevoelig: d ln χ_s/dT = 10 400/T² − 1/T − 0,071 ≈ +4,7 %/°C bij 20 °C, inclusief de afname van Γ_s. 18 in plaats van 20 °C geeft +0,8 kg N/ha/jaar droog (KNMI-gemiddelde: 12,5 tegen 11,7).
- **Gevolg.** De afstemming op 10–12 kg N/ha/jaar is met deze aannames bereikt; R_s en T_blad zijn effectief vrije parameters (docs/05 §8.1). Combineer dit met §3.1: kiest men de netto v_d volgens OPS, dan moet die afstemming opnieuw worden bekeken.

### 3.5 Stal en vloer (laag)

- **Juist.**
  - De plasvergelijkingen en de gevoeligheid ψ(a) = K·e^{−Kβa/d}: met C ≠ 0 geeft de TAN-vergelijking exact flux = φ₀ − K·C·e^{−ka}.
  - De verwachte vloeremissie bij vernieuwing (Poisson) en de levensduur 24·A/(uf·A_p).
  - De stationaire stalbalans met de kopruimte van de kelder in serie.
  - De keldertemperatuur als exacte eerste-ordeupdate.
  - De tweefilmweerstand H·α/k_L.
- **pH van de plas.** Die is constant (kelder-pH + 0,9 = 8,5) over de hele levensduur van de plas. Gemeten stijgt hij in enkele uren van ~7 naar ~9 (Snoek et al. 2016). Gemiddeld kan 8,5 kloppen, maar de timing van emissie en hydrolyse verschuift. De gekalibreerde laagdikte vangt dit op.
- **Voelbare warmte 1300 W/koe.** Dit is effectief gefit (WLR 1286) en ligt boven CIGR (~1000 W voelbaar), omdat transmissie en instraling ontbreken. Verdedigbaar, maar de waarde is geen dierfysiologie; dat staat al in de code.
- **Dagritme.** Nagerekend: uurlijks (T ± 3 °C, ventilatie ± 30 %, urineringen dag/nacht en melken) tegen daggemiddeld verschilt maar −0,4 tot +0,1 % bij 5, 12 en 20 °C. Het daggemiddelde is dus geen bron van fouten.
- **Luchtwasser op de kelderlucht.** De stallucht blijft daarbij ongemoeid (al genoemd in docs/05). Zonder terugkoppeling op de stalconcentratie wordt de vloeremissie licht onderschat.
- **Sc voor R_b** gebruikt nog D = 2,3·10⁻⁵ in plaats van Massman (2,25·10⁻⁵ bij 20 °C). Effect op R_b < 1,5 %.

### 3.6 Meteo (laag)

- **Juist.**
  - De zonsstand (Cooper-declinatie, tijdvereffening, geometrische op- en ondergang); fout enkele minuten, zonder refractie.
  - Uur HH als uurvak dat eindigt op HH UT.
  - De Turner-grenzen (rise + 1 h, set − 1 h).
  - De dag- en nachttabel met tussenklassen naar neutraal.
- **Bewolking 9** (hemel onzichtbaar, vaak mist) wordt klasse D. Mist 's nachts is meestal stabiel. Klein effect, maar het verschuift naar minder depositie dichtbij.
- **Windstille uren** gaan met 0,5 m/s op 10 m in de statistiek. Na de profielfactor worden ze opnieuw begrensd op 0,5 m/s op bronhoogte. Een Gaussische pluim is bij windstilte niet geldig. Het aandeel is klein, maar die uren hebben de hoogste concentraties; vermeld dit.

## 4. Nog geldig uit de eerste review

| Punt | Review 1 |
|---|---|
| Bronuitputting uniform over de hoogte (licht te veel depositie op afstand) | §3.5 |
| Depositie via C(z = 0) met Ra tot 4 m | §3.5 |
| Kleine-hoekbenadering in het sectorgemiddelde (dichtbij; de fractie binnen R is inmiddels exact) | §3.5 |
| Stralingsgrenzen 300/600 W/m² in plaats van SRDT | §3.5 |
| ALFAM2: neerslag als daggemiddelde | §3.6 |
| Opslag: korstparameters zijn aannames | §3.7 |
| Monte Carlo zonder parametercorrelaties | §3.9 |
| Natte depositie: regionale correlatie, geen proces | §3.9 |
| Weidegang: GRAZING_FLOOR_EFFECT = 0 | §3.8 |

## 5. Numerieke controles

Windroos Deelen (KNMI 2021–2025, Turner-indeling), standaardbedrijf (120 melkkoeien, A 1.100), receptoren noordoost van de stal.

| Controle | Uitkomst |
|---|---|
| Profielfactor wind 10 m → 2 m (A / B / C / D / E / F) | 0,73 / 0,72 / 0,69 / 0,65 / 0,57 / 0,47 |
| Concentratie stal 2 m-wind / 10 m-wind (100 / 250 / 500 / 1000 / 3000 m) | 1,61 / 1,61 / 1,60 / 1,57 / 1,51 |
| Depositie stal 2 m-wind / 10 m-wind (100 / 250 / 500 / 1000 m) | 1,27 / 1,26 / 1,25 / 1,23 |
| Gedeponeerd binnen R (100 / 500 / 1000 / 3000 m), 2 m-wind | 6,1 / 15,4 / 20,9 / 31,4 % |
| Idem, 10 m-wind | 4,9 / 12,5 / 17,1 / 26,1 % |
| χ_eff jaar en χ_eff/C_achtergrond | 3,96 µg/m³; 0,44 |
| Netto/bruto depositie stal bij Γ_s ∝ lokale C (100 / 250 / 500 / 1000 m) | 0,55 / 0,54 / 0,53 / 0,53 |
| Dagritme uur/dag (5 / 12 / 20 °C), volledig | 1,001 / 0,999 / 0,999 |
| Melkvee in de kalibratie: E, vloeraandeel, T-effect | 13,74 kg; 70,9 %; 2,05 %/°C |
| Keten melkvee (standaardbedrijf) | 13,44 kg NH₃/dp/jaar |
| Gradiënt J in CURRENT (× σ_prior): laagdikte, pH-verschuiving | −0,52; −0,52 |
| Informatieaandeel volledige Hessiaan tegen Gauss–Newton | 1,89 tegen 2,07 effectieve parameters; uitwisseling −4 % tegen +15 % |
| OPS 5.3.1.0 nagelezen | vgl. 5.36–5.37 (v_d' = v_d·(C_a − χ_tot)/C_a); §3: u en K_z op 0,67·σz |

## 6. Aanbevolen vervolg (geen onderdeel van deze review)

1. **Netto v_d voor de stal** als keuze of standaard, volgens OPS (§3.1). Daarna de afstemming van het canopymodel opnieuw bekijken.
2. **Transportwind** laten meegroeien met 0,67·σz (§3.2), vóór de OPS/AERIUS-vergelijking.
3. **Kalibratie.**
   - Opnieuw kalibreren na de modelwijzigingen.
   - Posterior met Gauss–Newton.
   - Kies één referentie voor het temperatuureffect.
   - Vermeld de grootte van de diersoortfactoren (§3.3).
4. **Toelichten in Over het model:** huidmondjes per klasse en de bladtemperatuur (§3.4), de pH van de plas (§3.5), en bewolking 9 en windstilte (§3.6).

## 7. Niet gecontroleerd

- De UI-laag (features/), behalve waar die formules bevat.
- De invoertabellen (Rav, excretie, dierprofielen): alleen steekproeven.
- ALFAM2 en de opslag buiten zijn sinds de eerste review niet gewijzigd en niet opnieuw doorgerekend.
- De σ's van OPS zelf zijn niet nagebouwd. De vergelijking in §3.2 gaat alleen over de transportwind.
