# Review wiskunde en modellen (december 2026)

Strenge controle van de afleidingen, formules, eenheden en modelkeuzes in `app/src/core`. Er is geen code aangepast.
Stand van de code: commit `698675c` (U4).

## 1. Oordeel in het kort

- **Geen rekenfouten gevonden.** Elke afleiding die ik heb nagerekend klopt, net als de eenheden en de gebruikte literatuurconstanten. Het gaat om tweefilmoverdracht, het plassenmodel, de stalbalans, de kelder-ODE, ALFAM2, de pluim met reflectie en depositie, het sectorgemiddelde, de Ra/Rb-formules, RD↔WGS84 en Morris.
- **Massabehoud is aangetoond.** Voor de pluim heb ik het numeriek gecontroleerd: ingeslagen plus nog in de lucht is 1 ± 10⁻⁷. Voor kelder, opslag en keten controleren de bestaande tests het (sluitfout < 10⁻⁶).
- **De zwakke plekken zitten in de modelkeuzes, niet in de wiskunde.** Hieronder staan ze op volgorde van belang. De drie belangrijkste:
  1. Het compensatiepunt staat bovenop een depositiesnelheid die al netto gemeten is. Dat is mogelijk een dubbeltelling, en de opbouw is fysisch niet consistent (§3.1).
  2. De kalibratie heeft vrijwel geen vrijheidsgraden over. De lage χ² zegt daarom weinig over de kwaliteit van het model (§3.2).
  3. Bij stabiele klassen wordt u* uit een neutraal omgerekende wind gehaald. Daardoor valt v_d in klasse F ongeveer 25 % te hoog uit (§3.3).

## 2. Werkwijze

- **Alle modelbestanden regel voor regel gelezen**: units, chemistry, transfer, vloer, stal, kelder, climate, grazing, chain, opslag, alfam2, plume, meteo, resistances, deposition, area, geo, numeric, rk45, calibration, montecarlo, sensitivity en optimize.
- **Afleidingen met de hand nagerekend.** De constanten heb ik vergeleken met de originele bronnen: Briggs-σ's, Golder, Beljaars–Holtslag, Paulson, RD-coëfficiënten, Pasquill–Turner en Sutton & Fowler.
- **Numerieke controles** gedaan met een los testbestand buiten de repository (§5).

## 3. Bevindingen, op volgorde van belang

### 3.1 Compensatiepunt bovenop een gemeten netto v_d (middel–hoog)

- **De opbouw.** De droge achtergronddepositie is F = v_d·(C − χ_c), met v_d = 1/(Ra + Rb + Rc) en Rc = 60 s/m. Die Rc is zo gekozen dat v_d ≈ 1 cm/s, zoals gemeten (Haarweg, Wichink Kruit 2010; Schrader & Brümmer 2014).
- **Mogelijke dubbeltelling.** Gemeten depositiesnelheden zijn doorgaans F/C, met de netto flux. Het effect van het compensatiepunt zit daar dus al in. Wie daarna nog χ_c = 5 µg/m³ aftrekt, telt dat effect twee keer: de droge achtergronddepositie wordt ruwweg gehalveerd (9 → 4 µg/m³ effectief).
- **Fysisch niet consistent.** In het één-laagsmodel F = (C − χ_c)/(Ra + Rb + Rc) hoort χ_c bij de weerstand waarover hij werkt. In de app is Rc (ook in de DEPAC-optie) alleen het pad via het externe blad en de bodem. Dat pad heeft geen compensatiepunt. Het compensatiepunt van de huidmondjes (χ_s uit Γ_s) wordt toch op die Rc toegepast. Het DEPAC-commentaar zegt zelf dat het stomatale pad is weggelaten omdat χ_s > C. Daarmee is het combineren van χ_s met Rc tegenstrijdig.
- **Presets passen niet bij de standaardwaarde.** Met Γ_s = 190 / 416 / 3000 bij 12 °C geeft de formule χ_s = 0,27 / 0,58 / 4,2 µg/m³. De vaste standaardwaarde is 5 µg/m³. Wie een Γ-preset kiest, krijgt dus een veel hogere achtergronddepositie dan met de standaard. De formule zelf klopt: 2000 bij 20 °C geeft 7,3 µg/m³, zoals in Wichink Kruit 2010.
- **Advies.** Kies één van de twee:
  - (a) gemeten netto v_d zonder compensatiepunt; of
  - (b) een tweelaags-/canopy-compensatiemodel (Nemitz 2001; DEPAC met stomata) met de huidige Rc als niet-stomataal pad.

  Vermeld in Over het model dat de huidige combinatie empirisch is afgesteld op ~10 kg N/ha/jaar droog.
- **Gevolg voor de stal.** Geen. De bijdrage van de stal is lineair in C en hangt niet af van χ_c. Dit geldt in de app al.

### 3.2 Kalibratie: weinig vrijheidsgraden (middel)

- **Melkvee.** Zes globale parameters worden gefit op drie melkveedoelen: stalemissie, vloeraandeel en temperatuureffect. Het probleem is onderbepaald; de prior bepaalt de oplossing. De gefitte waarden liggen dicht bij hun priors:

  | Parameter | Gefit | Prior |
  |---|---|---|
  | Laagdikte | 0,42 | 0,5 |
  | E_a | 56,7 | 58,9 |
  | Uitwisseling | 7,1 | 10 |
  | Helling | 0,275 | 0,27 |
  | τ | 57,5 | 55 |

  Alleen de pH-verschuiving (0,85) is echt door de data verschoven. Dat is op zich verdedigbaar (MAP), maar het is geen kalibratie die deze parameters vastlegt.
- **Maatregelen.** Er zijn drie parameters voor drie doelen, en ook de diersoorten hebben één factor per doel. Die doelen worden per constructie (vrijwel) exact gehaald. De totale χ² van 0,815 over 19 doelen is daarom geen toets van het model. Een Rav-vergelijking per diersoort is na kalibratie geen validatie meer.
- **Mestschuif.** De gefitte schuifefficiëntie is 0: het model kan het gemeten "geen effect" alleen halen door het mechanisme uit te zetten. Het model voorspelt bij schuiven een reductie die er in de metingen niet is. Waarschijnlijk komt dat door de urinefilm die na het schuiven achterblijft. Dit hoort als modelbeperking in de app te staan.
- **Advies.**
  - Rapporteer de vrijheidsgraden en de posterior-spreiding (bijvoorbeeld een Laplace-benadering uit de Hessiaan van χ²).
  - Laat in de tegels Kalibratie/Validatie zien welke doelen per constructie exact gehaald worden.

### 3.3 u* bij stabiele klassen uit neutraal omgerekende wind (middel–laag)

- **Wat er gebeurt.** De wind op 10 m gaat met een neutraal log-profiel naar bronhoogte (2 m). Pas daarna wordt u* met de stabiliteitscorrectie ψm bepaald. Bij stabiele lagen is het werkelijke profiel steiler, dus de wind op 2 m is lager dan neutraal. De twee stappen spreken elkaar tegen.
- **Gevolg** (u10 = 2 m/s, z0 = 0,1 m):

  | Klasse | u* via 2 m | u* direct uit 10 m | Ra + Rb via 2 m | Ra + Rb direct |
  |---|---|---|---|---|
  | F | 0,142 | 0,103 m/s | 121 | 167 s/m |
  | D | gelijk | gelijk | gelijk | gelijk |
  | A | iets te laag | | | |

  Met Rc = 60 is v_d in F 0,55 in plaats van 0,44 cm/s (+25 %).
- **Advies.** Bereken u* direct uit de wind op 10 m met ψm. Leid de wind op bronhoogte daarna met hetzelfde profiel af (ook voor de pluimsnelheid). Omdat Rc = 60 is afgesteld op het jaargemiddelde, moet die dan opnieuw worden bekeken.

### 3.4 DEPAC-optie geeft een zeer lage Rc (middel–laag)

- **Rw volgt Sutton & Fowler (1993) correct**: SAI_haarweg·2·e^{(100−RH)/12}/SAI. Bij RH 83 % en grasland is Rw = Rc ≈ 8 s/m. Dat is veel lager dan de standaard Rc van 60 s/m, en v_d wordt met deze optie 2–3 cm/s.
- **Mogelijke oorzaak.** Recentere DEPAC-versies verhogen Rw volgens mij met de verzuringsratio (SO₂/NH₃; Wichink Kruit et al.) en een temperatuurterm. Dat heb ik hier niet nagerekend.
- **Jaargemiddelde RH in een exponent.** e^{(100−RH)/12} is convex. Het gemiddelde van Rw over de uren is dus groter dan Rw bij de gemiddelde RH, en de geleiding 1/Rw wordt daardoor overschat.
- **Advies.** Markeer de DEPAC-optie als "indicatief" of breid hem uit met de verzuringsratio. Middel bij voorkeur over de uren.

### 3.5 Pluim en windroos (laag)

- **Formules juist.**
  - Gaussische pluim met grondreflectie.
  - Briggs-landelijke σy/σz (alle zes klassen gecontroleerd) en virtuele bron σy0 = W/4,3, σz0 = H/2,15 (Turner).
  - Bronuitputting met k = √(2/π)·v/u·∫e^{−H²/2σz²}/σz. Dit is precies de dwarsintegraal van v·C(x,y,0), dus massabehoudend.
  - Sectorgemiddelde met erf: correct afgeleid, en de limiet 1/(rΔ) en de piek 1/(√(2π)σy) kloppen.
- **Bronuitputting is uniform over de hoogte** (source depletion). Bij een bron aan de grond geeft dat meer vertikale menging dan in werkelijkheid: dichtbij wordt de depositie licht onderschat en verder weg overschat (Horst 1977). Er is ook geen reflectie tegen de menglaag. Die is voor depositie binnen enkele km onbelangrijk.
- **Depositie via C(z = 0) met Ra tot 4 m.** Bij reflectie is C(0) de hoogste concentratie in de verticaal. Dat geeft een kleine overschatting dicht bij de bron; dit is gangbaar en conservatief.
- **Jaarpluim dicht bij de bron.** De kleine-hoekbenadering (σy op r in plaats van x = r·cos δ, hoeken buiten ±π vallen weg) kost ~0,2 % van de emissie:

  | Straal | Polaire integratie | 1 − fractie in de lucht | Verschil |
  |---|---|---|---|
  | 100 m | 0,0448 | 0,0465 | −3,6 % relatief |
  | 2 km | | | −0,7 % relatief |

  Klein, maar de app toont "% ingeslagen binnen R". Vermeld dit, of bereken de fractie als 1 − gewogen fractie in de lucht.
- **Pasquill–Turner.** De tabel is correct, met tussenklassen naar de neutralere klasse. Twee afwijkingen van Turner:
  - (a) "dag" is hier Q > 0, terwijl Turner "nacht" laat lopen van 1 uur vóór zonsondergang tot 1 uur na zonsopgang. De schemeruren krijgen zo C/D in plaats van E/F.
  - (b) De stralingsgrenzen 300/600 W/m² zijn een vereenvoudiging. Bij SRDT (EPA) liggen ze op 175/675/925 W/m².

  Beide verschuiven de verdeling iets naar neutraal/labiel, dus naar minder depositie dichtbij.
- **Wind.** Het harmonisch gemiddelde van daggemiddelden is correct voor C ∝ 1/u. Het mist wel de variatie binnen de dag (uurwaarden geven een lagere harmonische wind), dus de concentratie wordt licht onderschat. De omrekening naar bronhoogte is per klasse neutraal (zie §3.3).

### 3.6 ALFAM2 (laag)

- **Wiskunde.** De analytische oplossing van het tweepoolsysteem is correct, ook de ontaarde tak b = a (∫S = r₂F₀(1 − e^{−at}(1 + at))/a²). De centrering (DM 6, pH 7,5, T 13, √2,7) en de wind 10 → 2 m (z0 = 0,03) kloppen.
- **Neerslag** gaat als daggemiddelde intensiteit (mm/24 h) in 10^(β·regen). Door die convexe vorm verdwijnt het effect van korte, intense buien: de onderwerking door regen wordt onderschat.
- **pH als voorspeller.** In ALFAM2 komt het pH-effect vooral uit proeven met aangezuurde mest. Een kleine afwijking van 7,5 bij onbehandelde mest is extrapolatie. Een effect van +0,1 pH is klein, maar vermeld het.
- **Wel goed.** Ureum-N wordt als TAN meegeteld, met een opmerking in de code. Dat is verdedigbaar.

### 3.7 Mestopslag buiten (laag)

- **Correct.**
  - De omrekening van de flux naar een fractie van de TAN per dag: A·K·c_eq(1 mol/m³)·[g/kg → mol/m³]·M_N·86 400/M.
  - De impliciete TAN-stap.
  - De sluitende N-balans (test < 10⁻⁹).
- **Aannames.** Afdekking en korst werken multiplicatief, en de korst alleen bij open opslag van rundvee. De korstparameters zijn aannames (staat in de code). De referentie-emissie zonder afdekking is niet gefit, maar komt overeen met Kupper 2020 (0,16 tegen 0,08 g/m²/h bij rundvee: een factor 2 te hoog vóór de korst).

### 3.8 Stal, vloer, kelder, klimaat en keten (laag)

- **Correct.**
  - Henry (Renard/Montes) en pKa (Emerson); tweefilm 1/K = 1/k_G + H·α/k_L.
  - Sherwood vlakke plaat. De omslag laminair/turbulent bij Re = 5·10⁵ is discontinu, maar wordt niet bereikt.
  - Het plassenmodel:
    - ψ = K·e^{−ka};
    - de verwachting bij vernieuwing (Poisson), geldig voor elke overlevingsfunctie;
    - levensduur 24·A/(uf·A_p);
    - de overlevingsfunctie bij schuiven met willekeurige fase.
  - De stationaire stalbalans met de kelder-kopruimte in serie, b_p = a_p·Q_x/(a_p + Q_x).
  - De kelder-ODE d(M·TAN)/dt = in + (h + m)·M − E.
  - ΔT = q/(ρc_p·Q) en de exacte eerste-ordeupdate van de keldertemperatuur.
- **Kleine punten.**
  - D_NH3 = 2,28·10⁻⁵ m²/s bij 20 °C ligt 1,3 % boven Massman (1998).
  - De pH-optima van urease (7,0; sd 0,8) en mineralisatie (6,8; sd 0,7) hebben geen bron.
  - De kelderluchtwasser laat de stallucht ongemoeid; dit is een benadering.
  - GRAZING_FLOOR_EFFECT = 0: weidegang verlaagt de vloeremissie op weidedagen niet. Dat is gefit, maar het is een sterke aanname.
  - Het vaste punt in de keten: maximaal 8 iteraties, tolerantie 10⁻⁴. Laat het residu zien als dat niet wordt gehaald.

### 3.9 Overige onderdelen (geen bevindingen of zeer klein)

- **RD ↔ WGS84.** De coëfficiënten van Schreutelkamp & Strang van Hees zijn juist. Amersfoort valt exact op zichzelf terug; een rondje via Groningen heeft 0,6 mm fout.
- **erf.** Abramowitz & Stegun 7.1.26 (< 1,5·10⁻⁷).
- **Morris.** Δ = p/(2(p−1)), de startniveaus, de richting ±Δ en EE = richting·Δy/Δ zijn juist; μ* volgens Campolongo.
- **Monte Carlo.**
  - De parameters worden onafhankelijk getrokken, terwijl de gekalibreerde parameters gecorreleerd zijn. De bandbreedte kan daardoor te breed of te smal zijn.
  - De std deelt door n in plaats van n − 1 (verwaarloosbaar).
- **Natte depositie.** 245 + 11,1·C wordt correct omgerekend naar een "natte depositiesnelheid" van 0,060 cm/s. Het blijft een regionale correlatie en geen proces, maar de optie voor de stal staat standaard uit.
- **Gebiedsintegraal.** De middelpuntregel (rechthoek, en polair voor de cirkel) en de omrekening g NH₃/s → mol N/jaar zijn juist.
- **RK45.** Getrouw aan scipy (Dormand–Prince-tableau, foutnorm en dichte uitvoer).

## 4. Validatie: wat de uitkomsten wel en niet zeggen

| Toets | Model | Meting | Opmerking |
|---|---|---|---|
| Temperatuureffect (WLR 1286, dagen) | 2,0 %/°C | 2,8 %/°C | Het model reageert te zwak op temperatuur |
| Dagemissie zonder weidegang | RMSE 4,6, r = 0,43 | | Matige verklaring van de variatie van dag tot dag |
| Keldertemperatuur | RMSE 1,07 °C | | Goed; τ is op dezelfde metingen gebaseerd (deels kalibratie) |
| Staltemperatuur | RMSE 1,01 °C | | Goed |
| NEMA per post | stal +5 %, uitrijden −8 % | | Orde van grootte goed; NEMA is zelf een rekenmodel |

De jaartotalen sluiten aan, deels door kalibratie. De dynamiek (temperatuur, dag tot dag) is zwakker: dat is het eerlijke beeld.

## 5. Numerieke controles

Uitgevoerd met een los testbestand buiten de repository. De standaardinstellingen zijn gebruikt, met u = 3 m/s.

| Controle | Uitkomst |
|---|---|
| Pluim B/D/F: ∫∫ v·C dy dx tot 5 km + fractie in de lucht | 1,0000000 (afwijking ≤ 1,3·10⁻⁷) |
| Ingeslagen binnen 5 km (B / D / F) | 12 % / 27 % / 48 % |
| v_d (B / D / F) | 1,17 / 1,06 / 0,89 cm/s |
| Jaarpluim: polair tegen 1 − fractie in de lucht (100 / 500 / 2000 m) | 0,0448 / 0,1195 / 0,2167 tegen 0,0465 / 0,1211 / 0,2184 |
| u* klasse F: via 2 m tegen direct uit 10 m | 0,142 tegen 0,103 m/s |
| χ_s (Γ, T): (190, 12), (416, 12), (3000, 12), (2000, 20) | 0,27 / 0,58 / 4,2 / 7,3 µg/m³ |
| DEPAC Rc grasland, RH 83 % | 8,2 s/m |
| Natte "depositiesnelheid" | 0,060 cm/s |
| RD (155000, 463000) → WGS84 → RD | exact; Groningen: 0,6 mm |
| ALFAM2 sleepslang, 7 dagen, pH 7,6, DM 7 % | 35 % van de TAN, f0 = 0,72 |

## 6. Aanbevolen vervolg (geen onderdeel van deze review)

1. Kies voor de droge achtergronddepositie één consistente aanpak voor het compensatiepunt (§3.1).
2. Bereken u* en de wind op bronhoogte uit één stabiliteitsafhankelijk profiel en stel Rc daarna opnieuw af (§3.3).
3. Rapporteer bij de kalibratie de vrijheidsgraden en de posterior-onzekerheid, en markeer de doelen die per constructie exact gehaald worden (§3.2).
4. Kleinere punten: de schemergrens in Pasquill–Turner, de fractie binnen R uit de fractie in de lucht, een melding bij een niet-geconvergeerde keten, en bronnen voor de pH-optima.

## 7. Niet gecontroleerd

- De UI-laag (features/), behalve waar die formules bevat.
- De Rav-tabellen en de dierprofielen (animals.ts, ravTechniques.ts) zijn invoergegevens: ik heb steekproeven gedaan, maar niet elke waarde nagelopen.
- De OPS/AERIUS-vergelijking (J2/M3) is bewust niet gestart.

## 8. Opvolging (9 december 2026)

### 8.1 Compensatiepunt: canopymodel (commit `dd23c67`, afstemming `fddaac6`)

- **Nuance op §3.1.** De doelen van de opdrachtgever (droog 10–12 kg N/ha/jaar bij 9 µg/m³) passen alleen bij een *bruto* v_d van ~1 cm/s met een compensatiepunt erbovenop. De gemeten ~1 cm/s is hier dus gelezen als bruto v_d = 1/(Ra + Rb + Rc), zoals in DEPAC. Dat er dubbel geteld werd, is daarmee niet bewezen. De fysische inconsistentie was wel echt.
- **Nieuw: het canopymodel.** Twee paden staan parallel onder Ra + Rb:
  - de huidmondjes, met R_s en χ_s;
  - extern blad en bodem, met R_ns en zonder compensatiepunt.

  Exact uitgeschreven geldt F = v_d·(C − χ_eff), met R_c = R_s‖R_ns en χ_eff = (R_c/R_s)·χ_s. Een test laat zien dat dit gelijk is aan F = (C − χ_c)/(Ra + Rb).
  - De huidmondjes staan open in de klassen A–C, half in D en dicht in E–F.
  - Γ_s volgt DEPAC (Wichink Kruit 2010).
  - De bijdrage van de stal blijft v_d·C_stal.
- **Afstemming** op beide doelen tegelijk, gemiddeld over de 14 KNMI-windrozen (2021–2025):

  | Instelling | Waarde |
  |---|---|
  | R_ns | 80 s/m |
  | R_s overdag | 100 s/m |
  | Bladtemperatuur in de zonnige uren | 20 °C |

  | Resultaat | KNMI-gemiddelde | Binnenland | Kust |
  |---|---|---|---|
  | Bruto v_d | 0,91 cm/s | 0,83–0,91 | tot 1,1 |
  | Droog bij 9 µg/m³ | 11,6 kg N/ha/jaar | 10,5–11,7 | tot 14 |

  R_s en de bladtemperatuur zijn aannames binnen de literatuurbandbreedte, geen metingen.
- **Ter vergelijking:** de oude rekenwijze (Rc 60, χ_c 5) gaf op dezelfde windrozen 0,80–0,97 cm/s en 8,2–10,1 kg N. De eerdere afstemming gebruikte de indicatieve windroos. Die wijkt af van de KNMI-windrozen: daarop geeft het nieuwe model 1,02 cm/s en 13,6 kg N.
- **Oude rekenwijze en opgeslagen gegevens.**
  - De oude rekenwijze (effectief χ_c) blijft als keuze bestaan.
  - Opgeslagen bedrijven met het oude compensatiepunt krijgen de nieuwe standaard.
  - Opgeslagen paginascenario's met een vaste Rc lezen die Rc nu als het niet-stomatale pad.

### 8.2 u* en wind op bronhoogte uit één profiel (`dd23c67`)

- De wind op 10 m gaat nu per klasse met het Monin–Obukhov-profiel naar bronhoogte (`windProfileRatio`). Daardoor hangt u* niet meer af van de hoogte waarop de wind is opgegeven: klasse F bij u10 = 2 m/s geeft u* = 0,103 m/s.
- De pluimwind op bronhoogte is in stabiele klassen lager. Daardoor stijgen de concentraties in E–F.

### 8.3 Kalibratie: vrijheidsgraden en posterior (`52ef540`)

- **Tabel vrijheidsgraden:**

  | Groep | Doelen | Parameters | Doelen − parameters |
  |---|---|---|---|
  | Melkvee | 3 | 6 | −3 |
  | Maatregelen | 3 | 3 | 0 |
  | Diersoorten | 13 | 13 | 0 |
  | Totaal | 19 | 22 | −3 |

  De χ²-tegel zegt nu dat χ² geen toets is.
- **Laplace-posterior** (Hessiaan van χ² + prior, covariantie 2·H⁻¹). De doelen leggen effectief **1,9 van de 6** globale parameters vast:

  | Parameter | Informatie uit de doelen |
  |---|---|
  | Laagdikte | 94 % |
  | pH-verschuiving kelder | 89 % |
  | τ | 6 % |
  | Helling | 3 % |
  | E_a | 2 % |
  | Uitwisseling | 0 % |

  Laagdikte en pH-verschuiving zijn gecorreleerd (r = −0,70). Opvallend: het temperatuurdoel legt E_a niet vast.
- **Markeringen.** Doelen die per constructie gehaald worden, staan als zodanig in de tabel. De mestschuif is benoemd als modelbeperking, ook in "Wat dit model niet doet".

### 8.4 Kleinere punten (`fddaac6`)

| Punt | Stand |
|---|---|
| Pasquill–Turner, schemergrens | Gedaan: dag/nacht uit de zonsstand, voor ingelezen KNMI-uurdata en voor de meegeleverde windrozen (zie §8.5). |
| Fractie binnen R | Gedaan: 1 − gewogen fractie in de lucht (exact). |
| Niet-geconvergeerde keten | Gedaan: residu in het resultaat en een waarschuwing op de Keten-pagina. |
| D_NH3 | Gedaan: Massman (1998). Kalibratiedoelen blijven gehaald. |
| pH-optima | Gedaan (§8.6): urease-optimum per diersoort, rundvee 8,0 en varkens 7,0. De breedtes en het mineralisatie-optimum blijven aannames. |
| DEPAC-optie | Gemarkeerd als indicatief (geen verzuringsratio, jaargemiddelde RH). |
| Niet aangepast (gedocumenteerd) | Bronuitputting over de hele hoogte; depositie via C(z = 0); ALFAM2-neerslag als daggemiddelde; harmonische daggemiddelde wind; Monte Carlo zonder parametercorrelaties. |

### 8.5 Windrozen opnieuw ingedeeld (Turner)

- **Bron.** De KNMI-uurbestanden `uurgeg_<station>_2021-2030` van de 14 stations, opnieuw gedownload op 9 december 2026. Daaruit zijn 2021–2025 samengevat tot 36 richtingen × klasse A–F.
- **Controle.** Met de oude regel (straling > 0 = dag) bouwt de werkwijze het vorige `knmi_windrozen.json` exact na: 0 verschillen op 596.694 uren.
- **Nieuwe indeling.** Dag of nacht volgt nu uit de zonsstand op de ligging van elk station: nacht loopt van 1 uur vóór zonsondergang tot 1 uur na zonsopgang (Turner 1964).
- **Verschuiving over alle stations en jaren:**

  | Klasse | Oud | Nieuw |
  |---|---|---|
  | A | 0,08 % | 0,08 % |
  | B | 4,47 % | 3,82 % |
  | C | 10,09 % | 7,62 % |
  | D | 74,75 % | 75,28 % |
  | E | 4,73 % | 6,05 % |
  | F | 5,87 % | 7,16 % |

  Stabiel weer (E–F) gaat van 10,6 naar 13,2 % van de uren; bij Deelen van 12,2 naar 15,1 %.
- **Effect op de afstemming van het canopymodel** (R_ns 80, R_s 100, 20 °C):

  | | Bruto v_d | Droog bij 9 µg/m³ |
  |---|---|---|
  | KNMI-gemiddelde | 0,89 cm/s | 11,7 kg N/ha/jaar |
  | Binnenland | 0,81–0,89 cm/s | 10,6–11,8 kg N/ha/jaar |
  | Deelen | 0,82 cm/s | 10,7 kg N/ha/jaar |

  De standaardwaarden blijven daarom ongewijzigd.

### 8.6 pH-optimum urease per diersoort

- **Wijziging.** Het pH-optimum van urease in de mest is nu een kinetiekparameter (`urease_pHopt`):
  - rundvee 8,0 (Dai & Karring 2014);
  - varkens 7,0 (Dai & Karring 2014; Hao et al. 2019: 6,71);
  - kleinvee en paarden als rundvee (herbivoren; aanname);
  - pluimvee 7,0 (geen bron).
- **Effect: verwaarloosbaar.** De kalibratiedoelen veranderen niet; die gebruiken het stalmodel met een vaste kelder-TAN. In de keten verandert de emissie van melkvee met 0,001 %, die van de andere diersoorten met minder dan dat.
- **Waarom.** In de kelder is ureum vrijwel direct omgezet: gemiddeld 0,0007 g N/kg ureum tegen 2,9 g N/kg TAN. De hydrolysesnelheid beperkt dus niets, en een ~17 % hogere ureaseactiviteit bij pH 7,6 telt niet door.
- **Herkalibratie: niet nodig.** De opmerking in §8.4 dat aanpassen een herkalibratie vraagt, was te voorzichtig. `calibrated.ts` blijft ongewijzigd.
- **Vloer.** De vloer heeft geen pH-term op urease. Daar bepalen de laagdikte en E_a de hydrolyse.

### 8.7 Literatuurstudie pH-optimum urease (U1–U3)

Uitgewerkt in `docs/literatuur/2026 - Literatuurstudie - pH-optimum urease in mest.md`.

- **Optimum en breedte rundvee.** Het optimum is 8,0 → **7,5** en de breedte σ 0,8 → **1,5**. De pH-curve is vlak bij Dai & Karring 2014, plateau 6,8–7,6 bij Muck 1982, en Moraes et al. 2017 vinden een klein pH-effect. Kleinvee en paarden volgen rundvee.
- **Varkens.** Optimum 7,0 en σ 0,8.
- **Vmax omgerekend van de meetcondities (25 °C, natuurlijke pH) naar 20 °C en optimale pH.**

  | | Oud | Nieuw |
  |---|---|---|
  | Rundvee | 0,8 | 0,60 |
  | Varkens | 25 | 19 |

- **Effect: minder dan 0,001 % op de keten-emissie per diersoort.** De kalibratiedoelen zijn ongewijzigd; herkalibratie is niet nodig.
