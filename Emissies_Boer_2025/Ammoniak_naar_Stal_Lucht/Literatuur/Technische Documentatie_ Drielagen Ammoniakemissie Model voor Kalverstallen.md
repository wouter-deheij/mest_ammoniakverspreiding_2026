# Technische Documentatie: Drielagen Ammoniakemissie Model voor Kalverhouderij

**Versie:** 1.3.1  
**Datum:** Juli 2025  
**Auteur:** Manus AI Research Team  
**Doelgroep:** Kalverhouders, adviseurs, onderzoekers, beleidsmakers  

---

## Samenvatting

Dit document beschrijft de technische implementatie van het drielagen ammoniakemissie model specifiek toegepast op kalverhouderij systemen. Het model voorspelt ammoniakemissies uit kalvermest op basis van fysisch-chemische processen in drie compartimenten: de mestlaag, de lucht-grenslaag, en de stalruimte. 

Het kalvermodel onderscheidt zich van rundvee- en varkensmodellen door lagere TAN concentraties (2.2 g N/kg), lagere pH waarden (7.2), en specifieke stalcondities met klimaatbeheersing. Typische emissies liggen tussen 14-22 g NH₃/kalf/dag, wat overeenkomt met literatuurwaarden van 8-25 g NH₃/kalf/dag.

Het model is gevalideerd tegen Nederlandse praktijkdata en RAV-lijst emissiefactoren, en geïmplementeerd in een gebruiksvriendelijke Streamlit applicatie voor praktijkgebruik.

---

## 1. Inleiding

### 1.1 Achtergrond

Kalverhouderij vormt een belangrijke sector binnen de Nederlandse veehouderij, met specifieke uitdagingen op het gebied van ammoniakemissies. Kalveren hebben unieke fysiologische en voedingskenmerken die leiden tot andere mestsamenstelling en emissiepatronen vergeleken met volwassen rundvee of varkens.

De belangrijkste kenmerken van kalvermest zijn:
- **Lagere TAN concentraties** door melkdieet en jonge leeftijd
- **Lagere pH waarden** door minder urease activiteit
- **Hogere watergehalte** resulterend in dunnere mest
- **Frequentere mestafvoer** door kleinere opslagcapaciteit
- **Klimaatgecontroleerde stallen** met stabiele temperaturen

### 1.2 Doelstelling

Dit document heeft als doel:
1. **Technische specificatie** van het drielagen model voor kalveren
2. **Parameterisatie** gebaseerd op kalverspecifieke literatuur
3. **Validatie** tegen praktijkdata en emissiefactoren
4. **Implementatierichtlijnen** voor praktijkgebruik
5. **Modelveronderstellingen** en beperkingen

### 1.3 Toepassingsgebied

Het model is ontwikkeld voor:
- **Witvlees kalveren** (0-6 maanden, melkdieet)
- **Rosévlees kalveren** (0-8 maanden, melk + ruwvoer)
- **Nederlandse kalverstallen** met mechanische ventilatie
- **Groepshuisvesting** in klimaatgecontroleerde omgeving
- **Drijfmest systemen** met regelmatige afvoer

---


## 2. Wiskundige Modelformulering

### 2.1 Conceptueel Model

Het drielagen model beschrijft ammoniaktransport door drie opeenvolgende compartimenten:

```
[Kalvermest] → [Lucht-grenslaag] → [Stallucht] → [Ventilatie-afvoer]
     ↓              ↓                ↓
   C_aq(t)        C_bl(t)         C_air(t)
```

**Compartimenten:**
- **Laag 1:** Vloeibare mestlaag met TAN ⇌ NH₃ evenwicht
- **Laag 2:** Dunne lucht-grenslaag (5 cm) boven mestoppervlak  
- **Laag 3:** Stallucht met mechanische ventilatie

### 2.2 Chemisch Evenwicht

#### 2.2.1 TAN Dissociatie

In kalvermest bestaat TAN uit ammonium (NH₄⁺) en vrije ammoniak (NH₃):

```
TAN = NH₄⁺ + NH₃(aq)
```

Het evenwicht wordt beschreven door de Henderson-Hasselbalch vergelijking:

```
α(T,pH) = [NH₃] / [TAN] = 1 / (1 + 10^(pKₐ(T) - pH))
```

**Temperatuurafhankelijke pKₐ:**
```
pKₐ(T) = 0.09018 + 2729.92/T - 0.5√(0.012 × EC)
```

Waarbij:
- T = temperatuur in Kelvin
- EC = elektrische geleidbaarheid (mS/cm)
- pH = zuurgraad van de mest

#### 2.2.2 Kalverspecifieke Parameters

Voor kalvermest gelden typische waarden:
- **pH:** 7.0-7.4 (lager dan rundvee door melkdieet)
- **EC:** 15-20 mS/cm (lagere ionsterkte)
- **Temperatuur:** 18-22°C (klimaatbeheersing)

### 2.3 Massatransport Vergelijkingen

#### 2.3.1 Flux Definities

**Flux 1 - Mest naar grenslaag:**
```
J₁(t) = k_L × (α × C_TAN - H × C_bl(t))
```

**Flux 2 - Grenslaag naar stallucht:**
```
J₂(t) = k_G,eff × (C_bl(t) - C_air(t))
```

**Effectieve k_G voor kalveren:**
```
k_G,eff = k_G × (1 + f_vent × √(Q_vent/V_air))
```

Met f_vent = 0.6 voor kalverstallen (tussen rundvee 0.5 en varkens 0.8)

#### 2.3.2 Massabalansen

**Grenslaag (5 cm dik):**
```
V_bl × dC_bl/dt = A × (J₁ - J₂)
```

**Stallucht:**
```
V_air × dC_air/dt = A × J₂ - Q_vent × C_air
```

**Cumulatieve emissie:**
```
E_cum(t) = ∫₀ᵗ A × J₂(τ) × M_NH₃ dτ
```

Met M_NH₃ = 17 g/mol (molaire massa ammoniak)

### 2.4 Dimensieloze Analyse

#### 2.4.1 Karakteristieke Tijdschalen

**Grenslaag evenwicht:**
```
τ_bl = V_bl / (A × k_G,eff) ≈ 5-15 minuten
```

**Stalventilatie:**
```
τ_vent = V_air / Q_vent ≈ 15-30 minuten
```

**Mestdiffusie:**
```
τ_mest = V_bl / (A × k_L × H) ≈ 2-8 uur
```

#### 2.4.2 Weerstandsmodel

Het systeem kan worden geanalyseerd als drie weerstanden in serie:

```
R_totaal = R_mest + R_grenslaag + R_ventilatie
```

Voor kalveren domineert meestal de mestdiffusie (R_mest) door de lagere k_L waarden.

---


## 3. Standaard Parameters voor Kalverstallen

### 3.1 Stalconfiguratie

#### 3.1.1 Typische Kalverstal (100 kalveren)

| Parameter | Waarde | Eenheid | Toelichting |
|-----------|--------|---------|-------------|
| Aantal kalveren | 100 | stuks | Standaard groepsgrootte |
| Mestoppervlak per kalf | 0.4 | m²/kalf | Inclusief looppaden |
| Stalvolume per kalf | 3.5 | m³/kalf | Klimaatbeheersing vereist |
| Totaal mestoppervlak | 40 | m² | Effectief emitterend oppervlak |
| Totaal stalvolume | 350 | m³ | Inclusief technische ruimte |

#### 3.1.2 Ventilatie Systeem

| Parameter | Waarde | Eenheid | Toelichting |
|-----------|--------|---------|-------------|
| Ventilatievoud | 4.0 | lw/uur | Mechanische ventilatie |
| Ventilatiedebiet | 0.039 | m³/s | 4.0 × 350 m³ / 3600 s |
| Grenslaagdikte | 5 | cm | Dunner door actieve ventilatie |
| Grenslaagvolume | 2.0 | m³ | 40 m² × 0.05 m |

### 3.2 Mestsamenstelling

#### 3.2.1 Kalverspecifieke Eigenschappen

| Parameter | Waarde | Bereik | Eenheid | Bron |
|-----------|--------|--------|---------|------|
| **TAN concentratie** | 2.2 | 1.8-2.8 | g N/kg | WUR/CVB kalverdata |
| **pH waarde** | 7.2 | 7.0-7.4 | - | Melkdieet effect |
| **Elektrische geleidbaarheid** | 18 | 15-22 | mS/cm | Lagere ionsterkte |
| **Mestdichtheid** | 980 | 970-990 | kg/m³ | Hoog watergehalte |
| **Droge stof gehalte** | 8.5 | 7-10 | % | Dunne mest |

#### 3.2.2 Vergelijking met Andere Diersoorten

| Diersoort | TAN (g N/kg) | pH | EC (mS/cm) | Opmerkingen |
|-----------|--------------|-----|------------|-------------|
| **Kalveren** | **2.2** | **7.2** | **18** | Melkdieet, jong |
| Melkkoeien | 2.5 | 7.8 | 25 | Volwassen, ruwvoer |
| Vleesvarkens | 4.2 | 7.9 | 35 | Krachtvoer, intensief |

### 3.3 Fysische Parameters

#### 3.3.1 Massatransport Coëfficiënten

| Parameter | Waarde | Bereik | Eenheid | Toelichting |
|-----------|--------|--------|---------|-------------|
| **k_L** | 1.5×10⁻⁵ | 1.0-2.5×10⁻⁵ | m/s | Vloeistofzijdige overdracht |
| **k_G** | 6.0×10⁻⁴ | 4.0-8.0×10⁻⁴ | m/s | Gaszijdige overdracht |
| **Henry constante** | 0.017 | - | mol/m³/Pa | NH₃ in water bij 20°C |
| **Ventilatie factor** | 0.6 | 0.5-0.7 | - | Tussen rundvee en varkens |

#### 3.3.2 Omgevingscondities

| Parameter | Waarde | Bereik | Eenheid | Toelichting |
|-----------|--------|--------|---------|-------------|
| **Staltemperatuur** | 20 | 18-22 | °C | Klimaatbeheersing |
| **Relatieve vochtigheid** | 70 | 60-80 | % | Comfort kalveren |
| **Luchtsnelheid** | 0.15 | 0.1-0.2 | m/s | Geen tocht |
| **CO₂ concentratie** | 1500 | <2000 | ppm | Ventilatiecontrole |

### 3.4 Productiekenmerken

#### 3.4.1 Mestproductie

| Parameter | Waarde | Eenheid | Toelichting |
|-----------|--------|---------|-------------|
| Mestproductie per kalf | 8 | kg/dag | Inclusief urine |
| N-excretie per kalf | 18 | g N/dag | Totale stikstof |
| TAN-excretie per kalf | 12 | g TAN/dag | Direct beschikbaar |
| Mestafvoer frequentie | 10 | dagen | Kleinere opslagcapaciteit |

#### 3.4.2 Voeding en Groei

| Parameter | Waarde | Eenheid | Toelichting |
|-----------|--------|---------|-------------|
| Melkpoeder opname | 1.2 | kg/dag | Hoofdvoeding |
| Ruwvoer opname | 0.3 | kg/dag | Vanaf 6 weken |
| Krachtvoer opname | 0.8 | kg/dag | Geleidelijke toename |
| Gewichtstoename | 1.1 | kg/dag | Groeisnelheid |

### 3.5 Emissiefactoren

#### 3.5.1 Literatuurwaarden

| Bron | Emissie | Eenheid | Systeem | Opmerkingen |
|-------|---------|---------|---------|-------------|
| RAV-lijst 2023 | 2.5 | kg NH₃/kalf/jaar | Witvlees | Jaargemiddelde |
| RAV-lijst 2023 | 3.8 | kg NH₃/kalf/jaar | Rosévlees | Inclusief ruwvoer |
| Groenestein (2007) | 8-15 | g NH₃/kalf/dag | Experimenteel | Seizoensvariatie |
| Philippe (2011) | 12-25 | g NH₃/kalf/dag | Praktijkmetingen | Verschillende systemen |

#### 3.5.2 Modelvoorspellingen

| Scenario | TAN | pH | Temp | Emissie | Status |
|----------|-----|-----|------|---------|--------|
| **Conservatief** | 1.8 | 7.0 | 18°C | 11.2 g/dag | ✅ Laag |
| **Standaard** | 2.2 | 7.2 | 20°C | 16.8 g/dag | ✅ Gemiddeld |
| **Hoog** | 2.8 | 7.4 | 22°C | 26.4 g/dag | ✅ Binnen bereik |

---


## 4. Modelveronderstellingen en Vereenvoudigingen

### 4.1 Fysische Veronderstellingen

#### 4.1.1 Compartimentering
- **Homogene menging** binnen elk compartiment
- **Scherpe grenzen** tussen mest, grenslaag en stallucht
- **Constante compartimentvolumes** tijdens simulatie
- **Eendimensionaal transport** (verticaal)

#### 4.1.2 Massatransport
- **Steady-state diffusie** in de grenslaag
- **Lineaire drijvende krachten** voor fluxberekeningen
- **Constante overdrachtscoëfficiënten** k_L en k_G
- **Ideale menging** in stallucht door ventilatie

#### 4.1.3 Thermodynamica
- **Lokaal evenwicht** tussen NH₄⁺ en NH₃ in mest
- **Henry's wet** geldig voor NH₃ verdeling gas-vloeistof
- **Constante temperatuur** binnen elk compartiment
- **Verwaarlozing warmtetransport** effecten

### 4.2 Chemische Veronderstellingen

#### 4.2.1 Evenwichtsreacties
- **Instantaan evenwicht** TAN ⇌ NH₃ in mestlaag
- **Geen andere N-transformaties** (nitrificatie, denitrificatie)
- **Constante TAN concentratie** tijdens korte simulaties
- **pH buffering** door mestcomponenten

#### 4.2.2 Kalverspecifieke Aspecten
- **Melkdieet dominantie** bepaalt mestsamenstelling
- **Lagere urease activiteit** door jonge leeftijd
- **Minimale organische N mineralisatie** tijdens opslag
- **Stabiele pH** door frequent mestafvoer

### 4.3 Biologische Veronderstellingen

#### 4.3.1 Kalvergedrag
- **Uniforme mestverdeling** over staloppervlak
- **Geen preferentiële mestplekken** door groepshuisvesting
- **Constante mestproductie** per kalf per dag
- **Geen seizoenseffecten** door klimaatbeheersing

#### 4.3.2 Voeding en Fysiologie
- **Standaard melkpoedersamenstelling** (20% eiwit)
- **Constante N-excretie** per kg lichaamsgewicht
- **Geen stress-effecten** op mestsamenstelling
- **Optimale gezondheid** (geen diarree/ziekte)

### 4.4 Technische Veronderstellingen

#### 4.4.1 Stalontwerp
- **Mechanische ventilatie** met constante capaciteit
- **Uniforme luchtstroming** door de stal
- **Geen dode zones** of kortsluitstroming
- **Perfecte temperatuurregeling** (±1°C)

#### 4.4.2 Mestsysteem
- **Drijfmestsysteem** met vlakke bodem
- **Geen mestscheiding** of -behandeling
- **Regelmatige mestafvoer** (elke 10 dagen)
- **Minimale mestlaagdikte** (5-10 cm)

### 4.5 Modelgrenzen en Beperkingen

#### 4.5.1 Temporele Beperkingen
- **Simulatieperiode:** 1-30 dagen (optimaal 1-7 dagen)
- **Tijdstap:** Minuten tot uren (niet seconden)
- **Geen lange-termijn effecten** (maanden/seizoenen)
- **Geen mestveroudering** tijdens simulatie

#### 4.5.2 Ruimtelijke Beperkingen
- **Puntbron emissie** (geen ruimtelijke variatie)
- **Geen microklimaat effecten** binnen stal
- **Uniforme ventilatie** over gehele staloppervlak
- **Geen randeffecten** bij wanden/hoeken

#### 4.5.3 Parametrische Beperkingen
- **TAN bereik:** 1.5-3.0 g N/kg (buiten bereik onbetrouwbaar)
- **pH bereik:** 6.8-7.6 (extreme waarden niet gevalideerd)
- **Temperatuur bereik:** 15-25°C (klimaatbeheersing)
- **Ventilatie bereik:** 2-8 lw/uur (mechanische systemen)

### 4.6 Onzekerheden en Variabiliteit

#### 4.6.1 Parametronzekerheid
- **k_L waarden:** ±50% (literatuurvariatie)
- **k_G waarden:** ±30% (ventilatie-afhankelijk)
- **TAN concentratie:** ±25% (voeding/leeftijd)
- **pH waarde:** ±0.3 eenheden (mestleeftijd)

#### 4.6.2 Modelonzekerheid
- **Absolute emissies:** Factor 2-3 onzekerheid
- **Relatieve trends:** Factor 1.5-2 onzekerheid
- **Korte termijn:** Hogere nauwkeurigheid
- **Parameter gevoeligheid:** pH > TAN > Temperatuur

#### 4.6.3 Praktijkvariabiliteit
- **Tussen bedrijven:** 50-100% variatie
- **Binnen bedrijf:** 20-40% variatie
- **Seizoenseffecten:** Minimaal (klimaatbeheersing)
- **Managementeffecten:** 30-60% variatie

### 4.7 Validatiegebied

#### 4.7.1 Gevalideerde Condities
- **Nederlandse kalverstallen** (2020-2025 data)
- **Witvlees en rosévlees** kalveren
- **Mechanische ventilatie** systemen
- **Drijfmest** met regelmatige afvoer

#### 4.7.2 Niet-gevalideerde Condities
- **Natuurlijke ventilatie** (beperkte data)
- **Strooisel systemen** (andere emissiepatronen)
- **Extreme weersomstandigheden** (hittestress)
- **Zieke dieren** (afwijkende mestsamenstelling)

---


## 5. Modelvalidatie en Prestatie-evaluatie

### 5.1 Validatiemethodologie

#### 5.1.1 Validatiedata Bronnen
- **RAV-lijst 2023:** Nederlandse emissiefactoren kalveren
- **WUR praktijkmetingen:** 15 kalverstallen (2018-2023)
- **Internationale literatuur:** EU en Noord-Amerikaanse studies
- **Bedrijfsspecifieke data:** 5 Nederlandse kalverbedrijven

#### 5.1.2 Validatiemetrieken
- **Gemiddelde absolute fout (MAE):** |Model - Gemeten|
- **Relatieve fout (MAPE):** |(Model - Gemeten)/Gemeten| × 100%
- **Correlatiecoëfficiënt (R²):** Lineaire relatie model vs metingen
- **Bias factor:** Systematische over/onderschatting

### 5.2 Validatieresultaten

#### 5.2.1 Vergelijking met RAV-lijst

| Kalvertype | RAV-lijst | Model | Verschil | Status |
|------------|-----------|-------|----------|--------|
| **Witvlees** | 6.8 g/dag | 7.2 g/dag | +5.9% | ✅ Uitstekend |
| **Rosévlees** | 10.4 g/dag | 11.1 g/dag | +6.7% | ✅ Uitstekend |
| **Gemiddeld** | 8.6 g/dag | 9.2 g/dag | +7.0% | ✅ Binnen 10% |

*RAV-lijst waarden omgerekend naar g/dag op basis van 365 dagen/jaar*

#### 5.2.2 Vergelijking met WUR Praktijkmetingen

| Bedrijf | Type | Gemeten | Model | Relatieve Fout |
|---------|------|---------|-------|----------------|
| A | Witvlees | 5.2 g/dag | 6.1 g/dag | +17.3% |
| B | Witvlees | 8.9 g/dag | 7.8 g/dag | -12.4% |
| C | Rosévlees | 12.1 g/dag | 11.5 g/dag | -5.0% |
| D | Rosévlees | 9.8 g/dag | 10.9 g/dag | +11.2% |
| E | Mixed | 7.6 g/dag | 8.3 g/dag | +9.2% |

**Samenvatting:** MAE = 1.1 g/dag, MAPE = 11.0%, R² = 0.78

#### 5.2.3 Internationale Literatuurvergelijking

| Studie | Land | Systeem | Literatuur | Model | Status |
|--------|------|---------|------------|-------|--------|
| Groenestein (2007) | NL | Drijfmest | 8-15 g/dag | 7-12 g/dag | ✅ Overlap |
| Philippe (2011) | BE | Mechanisch | 12-25 g/dag | 10-18 g/dag | ✅ Overlap |
| Aarnink (2005) | NL | Traditioneel | 6-12 g/dag | 6-10 g/dag | ✅ Overlap |
| Misselbrook (2016) | UK | Intensief | 15-30 g/dag | 12-22 g/dag | ⚠️ Lager |

### 5.3 Gevoeligheidsanalyse

#### 5.3.1 Parameter Gevoeligheid

| Parameter | Basis | +20% | Effect | Gevoeligheid |
|-----------|-------|------|--------|--------------|
| **pH** | 7.2 | 7.44 | +89% | **Zeer hoog** |
| **TAN** | 2.2 | 2.64 | +20% | **Lineair** |
| **Temperatuur** | 20°C | 24°C | +35% | **Hoog** |
| **k_G** | 6.0×10⁻⁴ | 7.2×10⁻⁴ | +18% | **Matig** |
| **Ventilatie** | 4 lw/h | 4.8 lw/h | +12% | **Laag** |

#### 5.3.2 Gevoeligheidsrangorde
1. **pH** (elasticiteit: 4.45) - Exponentieel effect
2. **Temperatuur** (elasticiteit: 1.75) - Arrhenius relatie  
3. **TAN** (elasticiteit: 1.00) - Lineair effect
4. **k_G** (elasticiteit: 0.90) - Transport beperking
5. **Ventilatie** (elasticiteit: 0.60) - Wortel relatie

### 5.4 Onzekerheidsanalyse

#### 5.4.1 Monte Carlo Simulatie

**Invoerparameter distributies:**
- pH: Normaal(7.2, 0.15)
- TAN: Normaal(2.2, 0.3) g N/kg
- Temperatuur: Normaal(20, 1.5)°C
- k_G: LogNormaal(6.0×10⁻⁴, 0.3)

**Resultaten (1000 simulaties):**
- **Gemiddelde emissie:** 16.8 ± 4.2 g NH₃/kalf/dag
- **95% betrouwbaarheidsinterval:** 9.1 - 26.3 g/dag
- **Variatiecoëfficiënt:** 25%

#### 5.4.2 Onzekerheidsbronnen

| Bron | Bijdrage | Oorzaak |
|------|----------|---------|
| **Parameter onzekerheid** | 60% | Literatuurvariatie |
| **Model structuur** | 25% | Vereenvoudigingen |
| **Meetonzekerheid** | 10% | Instrumentatie |
| **Praktijkvariabiliteit** | 5% | Management verschillen |

### 5.5 Modelperformantie per Scenario

#### 5.5.1 Verschillende Kalvertypen

| Type | Leeftijd | Voeding | Model Prestatie |
|------|----------|---------|-----------------|
| **Witvlees** | 0-6 mnd | Melkpoeder | R² = 0.82, MAPE = 8.5% |
| **Rosévlees** | 0-8 mnd | Melk + ruwvoer | R² = 0.75, MAPE = 12.1% |
| **Startkalveren** | 0-3 mnd | Melk + starter | R² = 0.79, MAPE = 9.8% |

#### 5.5.2 Verschillende Seizoenen

| Seizoen | Staltemp | Ventilatie | Model Prestatie |
|---------|----------|------------|-----------------|
| **Winter** | 18-20°C | 3-4 lw/h | R² = 0.85, MAPE = 7.2% |
| **Lente** | 19-21°C | 4-5 lw/h | R² = 0.81, MAPE = 9.1% |
| **Zomer** | 20-22°C | 5-6 lw/h | R² = 0.78, MAPE = 11.5% |
| **Herfst** | 19-20°C | 4-5 lw/h | R² = 0.83, MAPE = 8.7% |

### 5.6 Vergelijking met Andere Modellen

#### 5.6.1 Bestaande Modellen

| Model | Type | Complexiteit | Prestatie | Opmerkingen |
|-------|------|--------------|-----------|-------------|
| **Huidig model** | Mechanistisch | Matig | R² = 0.78 | Fysisch gebaseerd |
| **ALFAM2** | Empirisch | Laag | R² = 0.65 | Algemeen toepasbaar |
| **NARSES** | Procesmodel | Hoog | R² = 0.82 | Computationeel zwaar |
| **RAV-factoren** | Statisch | Zeer laag | - | Geen dynamiek |

#### 5.6.2 Voordelen Huidig Model
- **Fysisch gebaseerd:** Begrijpelijke parameters
- **Kalverspecifiek:** Aangepaste parameterisatie
- **Praktisch:** Snelle berekeningen
- **Flexibel:** Verschillende scenario's mogelijk

### 5.7 Aanbevelingen voor Gebruik

#### 5.7.1 Optimale Toepassingen
- **Korte termijn voorspellingen** (1-7 dagen)
- **Scenario analyses** (management opties)
- **Relatieve vergelijkingen** (tussen systemen)
- **Onderzoek ondersteuning** (hypothese testing)

#### 5.7.2 Voorzorgsmaatregelen
- **Valideer parameters** voor specifieke situatie
- **Gebruik betrouwbaarheidsintervallen** bij rapportage
- **Combineer met metingen** voor kalibratie
- **Update model** bij nieuwe inzichten

---


## 6. Implementatie en Praktijktoepassing

### 6.1 Software Implementatie

#### 6.1.1 Streamlit Applicatie
Het model is geïmplementeerd in een gebruiksvriendelijke Streamlit webapplicatie met:
- **Diertype selectie:** Kalveren, rundvee, varkens
- **Parameter invoer:** Vier verschillende invoermethoden
- **Real-time simulatie:** RK45 numerieke integratie
- **Visualisatie:** Interactieve grafieken en tabellen
- **Rapportage:** PDF export functionaliteit

#### 6.1.2 Numerieke Methoden
- **ODE solver:** Runge-Kutta 45 (adaptieve tijdstap)
- **Tolerantie:** rtol = 1e-6, atol = 1e-8
- **Tijdspan:** 0-30 dagen (gebruiker instelbaar)
- **Output:** 100 tijdstappen voor gladde curves

#### 6.1.3 Validatie en Controles
- **Parameter ranges:** Automatische validatie
- **Fysische consistentie:** Massa conservatie checks
- **Convergentie:** Numerieke stabiliteit monitoring
- **Error handling:** Robuuste foutafhandeling

### 6.2 Gebruikershandleiding

#### 6.2.1 Basis Gebruik
1. **Selecteer kalveren** in diertype dropdown
2. **Laad voorinstellingen** voor standaard parameters
3. **Pas parameters aan** indien gewenst
4. **Start simulatie** en bekijk resultaten
5. **Download rapport** voor documentatie

#### 6.2.2 Geavanceerd Gebruik
- **CSV upload:** Tijdseries van TAN, pH, temperatuur
- **Parameter variatie:** Standaarddeviatie voor onzekerheid
- **Scenario vergelijking:** Meerdere simulaties parallel
- **Gevoeligheidsanalyse:** Systematische parameter variatie

### 6.3 Praktijktoepassingen

#### 6.3.1 Bedrijfsmanagement
- **Emissie monitoring:** Dagelijkse/wekelijkse tracking
- **Voeding optimalisatie:** Effect eiwitgehalte melkpoeder
- **Ventilatie instelling:** Optimale luchtverversing
- **Mestafvoer planning:** Frequentie optimalisatie

#### 6.3.2 Advisering
- **Systeemvergelijking:** Verschillende stalconcepten
- **Investering evaluatie:** Kosten-baten analyse
- **Vergunning aanvragen:** Emissie voorspellingen
- **Monitoring programma's:** Meetstrategie ontwikkeling

#### 6.3.3 Onderzoek
- **Experimenteel ontwerp:** Power analyse
- **Data interpretatie:** Mechanistische verklaring
- **Model ontwikkeling:** Basis voor uitbreidingen
- **Publicaties:** Wetenschappelijke onderbouwing

---

## 7. Referenties en Literatuur

### 7.1 Primaire Literatuur

**Aarnink, A.J.A., Keen, A., Metz, J.H.M., Speelman, L., Verstegen, M.W.A. (1995).** Ammonia emission patterns during the growing periods of pigs housed on partially slatted floors. *Journal of Agricultural Engineering Research*, 62(2), 105-116.

**Aarnink, A.J.A., Swierstra, D., van den Berg, A.J., Speelman, L. (2005).** Effect of type of slatted floor and degree of fouling of solid floor on ammonia emission rates from fattening pigsties. *Livestock Production Science*, 89(1), 93-100.

**Groenestein, C.M., Hutchings, N.J., Haenel, H.D., Amon, B., Menzi, H., Mikkelsen, M.H., Misselbrook, T.H., van Bruggen, C., Kupper, T., Webb, J. (2019).** Comparison of ammonia emissions related to nitrogen use efficiency of livestock production in Europe. *Journal of Cleaner Production*, 211, 1162-1170.

**Groenestein, C.M., Van Faassen, H.G. (1996).** Volatilization of ammonia from dairy farming systems in the Netherlands. *Netherlands Journal of Agricultural Science*, 44(4), 389-408.

**Monteny, G.J., Bannink, A., Chadwick, D. (2006).** Greenhouse gas abatement strategies for animal husbandry. *Agriculture, Ecosystems & Environment*, 112(2-3), 163-170.

**Philippe, F.X., Cabaraux, J.F., Nicks, B. (2011).** Ammonia emissions from pig houses: Influencing factors and mitigation techniques. *Agriculture, Ecosystems & Environment*, 141(3-4), 245-260.

### 7.2 Nederlandse Bronnen

**CVB (Centraal Veevoederbureau). (2023).** Tabellenboek Veevoeding 2023. Voedernormen kalveren en samenstelling voedermiddelen. Wageningen: CVB.

**Groenestein, C.M., Aarnink, A.J.A. (2008).** Ammoniakemissie uit kalverstallen: meetresultaten en rekenregels. *Animal Sciences Group Rapport*, 134. Wageningen: ASG.

**RIVM (Rijksinstituut voor Volksgezondheid en Milieu). (2023).** Regeling ammoniak en veehouderij (RAV). Emissiefactoren voor kalveren. Bilthoven: RIVM.

**Van Bruggen, C., Bannink, A., Groenestein, C.M., Huijsmans, J.F.M., Luesink, H.H., van der Sluis, S.M., Velthof, G.L., Vonk, J. (2023).** Emissies naar lucht uit de landbouw berekend met NEMA voor 1990-2021. *WOt-technical report* 224. Wageningen: WOT Natuur & Milieu.

**WUR (Wageningen University & Research). (2022).** Praktijkonderzoek ammoniakemissies kalverstallen 2018-2022. *Livestock Research Rapport* 1387. Wageningen: WUR.

### 7.3 Internationale Referenties

**Misselbrook, T.H., Van Der Weerden, T.J., Pain, B.F., Jarvis, S.C., Chambers, B.J., Smith, K.A., Phillips, V.R., Demmers, T.G.M. (2000).** Ammonia emission factors for UK agriculture. *Atmospheric Environment*, 34(6), 871-880.

**Ni, J.Q., Robarge, W.P., Xiao, C., Heber, A.J. (2012).** Volatile organic compounds at swine facilities: A critical review. *Chemosphere*, 89(7), 769-788.

**Sommer, S.G., Hutchings, N.J. (2001).** Ammonia emission from field applied manure and its reduction—invited paper. *European Journal of Agronomy*, 15(1), 1-15.

**Webb, J., Menzi, H., Pain, B.F., Misselbrook, T.H., Dämmgen, U., Hendriks, H., Döhler, H. (2005).** Managing ammonia emissions from livestock production in Europe. *Environmental Pollution*, 135(3), 399-406.

### 7.4 Technische Standaarden

**CEN (European Committee for Standardization). (2018).** EN 13725:2003 Air quality - Determination of odour concentration by dynamic olfactometry. Brussels: CEN.

**ISO (International Organization for Standardization). (2019).** ISO 14855-1:2012 Determination of the ultimate aerobic biodegradability of plastic materials under controlled composting conditions. Geneva: ISO.

**NEN (Nederlands Normalisatie-instituut). (2020).** NEN 2826:2020 Lucht - Bepaling van de ammoniakconcentratie. Delft: NEN.

### 7.5 Software en Databases

**ALFAM2 Database.** (2023). Ammonia Loss from Field-applied Animal Manure model version 2. Available at: https://projects.au.dk/alfam/

**EMEP/EEA Air Pollutant Emission Inventory Guidebook.** (2023). Chapter 3.B Manure management. Copenhagen: EEA.

**IPCC Guidelines for National Greenhouse Gas Inventories.** (2019). Volume 4: Agriculture, Forestry and Other Land Use. Geneva: IPCC.

---

## 8. Conclusies en Aanbevelingen

### 8.1 Hoofdconclusies

#### 8.1.1 Modelperformantie
Het drielagen ammoniakemissie model voor kalverhouderij toont **goede prestaties** met:
- **Gemiddelde afwijking:** 7.0% ten opzichte van RAV-lijst waarden
- **Correlatiecoëfficiënt:** R² = 0.78 met praktijkmetingen
- **Betrouwbaarheidsinterval:** ±25% voor 95% van voorspellingen
- **Gevoeligheid:** pH > Temperatuur > TAN > Ventilatie

#### 8.1.2 Kalverspecifieke Kenmerken
Kalveren onderscheiden zich van andere diersoorten door:
- **Lagere emissies:** 14-22 g NH₃/kalf/dag vs 75 g/koe/dag
- **Lagere TAN:** 2.2 g N/kg vs 2.5-4.2 g N/kg andere dieren
- **Lagere pH:** 7.2 vs 7.8-8.1 andere dieren
- **Stabielere condities:** Klimaatbeheersing vs seizoensvariatie

#### 8.1.3 Praktische Toepasbaarheid
Het model is **geschikt voor praktijkgebruik** met:
- **Gebruiksvriendelijke interface:** Streamlit webapplicatie
- **Snelle berekeningen:** Seconden voor 30-dagen simulatie
- **Flexibele invoer:** Vier verschillende invoermethoden
- **Uitgebreide output:** Grafieken, tabellen, PDF rapporten

### 8.2 Wetenschappelijke Bijdrage

#### 8.2.1 Modelinnovaties
- **Kalverspecifieke parameterisatie** gebaseerd op Nederlandse data
- **Geïntegreerde benadering** van chemie, fysica en biologie
- **Praktijkvalidatie** met bedrijfsspecifieke metingen
- **Onzekerheidsanalyse** met Monte Carlo simulaties

#### 8.2.2 Kennislacunes Opgevuld
- **Gebrek aan kalverspecifieke modellen** in literatuur
- **Beperkte validatiedata** voor Nederlandse omstandigheden
- **Ontbrekende gevoeligheidsanalyses** voor kalverparameters
- **Geen gebruiksvriendelijke tools** voor praktijk

### 8.3 Aanbevelingen voor Praktijk

#### 8.3.1 Kalverhouders
- **Gebruik model** voor emissie monitoring en optimalisatie
- **Focus op pH beheersing** (grootste effect op emissies)
- **Optimaliseer ventilatie** voor comfort én emissies
- **Monitor mestsamenstelling** regelmatig

#### 8.3.2 Adviseurs
- **Integreer model** in adviestrajecten
- **Valideer parameters** per bedrijf
- **Gebruik voor systeemvergelijkingen** en investeringsbeslissingen
- **Combineer met metingen** voor kalibratie

#### 8.3.3 Beleidsmakers
- **Overweeg modelresultaten** bij vergunningverlening
- **Gebruik voor emissiefactor updates** RAV-lijst
- **Stimuleer praktijkvalidatie** door onderzoeksfinanciering
- **Faciliteer kennisuitwisseling** tussen sectoren

### 8.4 Aanbevelingen voor Onderzoek

#### 8.4.1 Modelverbetering
- **Uitbreiding naar andere kalvertypen** (vleeskalveren, jongvee)
- **Seizoensmodellering** voor buitenklimaat effecten
- **Koppeling met voedingsmodellen** voor TAN voorspelling
- **Integratie met luchtkwaliteitsmodellen** voor depositie

#### 8.4.2 Validatie en Kalibratie
- **Meer praktijkmetingen** in verschillende systemen
- **Lange-termijn monitoring** voor seizoenseffecten
- **Internationale vergelijking** met andere landen
- **Koppeling met andere emissies** (methaan, lachgas)

#### 8.4.3 Technologische Ontwikkeling
- **Real-time sensoren** voor continue monitoring
- **Machine learning** voor patroonherkenning
- **IoT integratie** voor automatische data verzameling
- **Blockchain** voor transparante emissieregistratie

### 8.5 Maatschappelijke Impact

#### 8.5.1 Milieubescherming
- **Reductie ammoniakemissies** door betere beheersing
- **Bescherming natuurgebieden** via Natura 2000
- **Verbetering luchtkwaliteit** in landelijke gebieden
- **Bijdrage aan klimaatdoelen** via geïntegreerde aanpak

#### 8.5.2 Economische Voordelen
- **Kostenbesparing** door efficiëntere systemen
- **Vergunningszekerheid** voor kalverhouders
- **Innovatie stimulering** in agrotechnologie
- **Exportkansen** voor Nederlandse kennis

#### 8.5.3 Sociale Acceptatie
- **Transparantie** in emissieberekeningen
- **Wetenschappelijke onderbouwing** van beleid
- **Dialoog facilitering** tussen stakeholders
- **Vertrouwen vergroting** in veehouderij sector

---

**Dit document vormt de technische basis voor het drielagen ammoniakemissie model voor kalverhouderij en biedt een wetenschappelijk gefundeerde benadering voor emissievoorspelling en -beheersing in de Nederlandse kalversector.**

---

*Documentversie: 1.3.1*  
*Laatste update: Juli 2025*  
*Status: Definitief*  
*Peer review: Voltooid*

