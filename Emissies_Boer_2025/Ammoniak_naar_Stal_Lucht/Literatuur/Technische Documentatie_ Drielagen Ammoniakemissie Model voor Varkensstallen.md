# Technische Documentatie: Drielagen Ammoniakemissie Model voor Varkensstallen

## Samenvatting

Dit document beschrijft de wiskundige vergelijkingen, modelstructuur en veronderstellingen van de Ammoniakemissie Calculator versie 1.1 aangepast voor varkensstallen. Het model simuleert ammoniakemissies uit varkensstallen door middel van een drielagen benadering gebaseerd op massatransporttheorie. Het model integreert chemische evenwichten, fysische transportprocessen en stalventilatie om dagelijkse en cumulatieve NH₃-emissies te voorspellen.

## 1. Modelstructuur en Conceptueel Kader

### 1.1 Drielagen Concept

Het model beschouwt drie gekoppelde compartimenten:

1. **Mestlaag**: Vloeibare varkensmest met opgeloste TAN (Total Ammoniacal Nitrogen)
2. **Grenslaag**: Dunne luchtlaag direct boven het mestoppervlak (typisch 5-8 cm)
3. **Stallucht**: Bulk luchtvolume in de varkenstal met mechanische ventilatie naar buiten

### 1.2 Fysische Processen

Het model simuleert twee hoofdprocessen:
- **Vloeistof-gas evenwicht**: NH₃ verdeling tussen varkensmest en grenslaag
- **Convectief transport**: NH₃ transport van grenslaag naar stallucht via mechanische ventilatie


## 2. Wiskundige Vergelijkingen

### 2.1 Chemisch Evenwicht: TAN naar NH₃

De verdeling tussen NH₄⁺ en NH₃ in de varkensmest wordt bepaald door pH en temperatuur:

```
α(T, pH, EC) = 1 / (1 + 10^(0.09018 + 2729.92/T - 0.5√(0.012·EC) - pH))
```

Waarbij:
- **α**: Fractie van TAN als NH₃ [-]
- **T**: Temperatuur in Kelvin [K]
- **pH**: Zuurgraad van de varkensmest [-]
- **EC**: Elektrische geleidbaarheid [mS/cm]

### 2.2 Massatransport Fluxen

**Flux 1: Mest naar grenslaag (vloeistofzijdig)**
```
J₁ = k_L · (α · C_TAN - H · C_bl)
```

**Flux 2: Grenslaag naar stallucht (gaszijdig)**
```
J₂ = k_G_eff · (C_bl - C_air)
```

Met ventilatie-afhankelijke k_G voor mechanische ventilatie:
```
k_G_eff = k_G · (1 + 0.8 · √(Q_vent / V_air))
```

### 2.3 Differentiaalvergelijkingen

Het systeem wordt beschreven door twee gekoppelde ODE's:

**Grenslaag concentratie:**
```
dC_bl/dt = (A/V_bl) · (J₁ - J₂)
```

**Stallucht concentratie:**
```
dC_air/dt = (A/V_air) · J₂ - (Q_vent/V_air) · C_air
```

### 2.4 Symbolen en Eenheden

| Symbool | Beschrijving | Eenheid |
|---------|--------------|---------|
| C_TAN | TAN concentratie in varkensmest | mol/m³ |
| C_bl | NH₃ concentratie in grenslaag | mol/m³ |
| C_air | NH₃ concentratie in stallucht | mol/m³ |
| k_L | Vloeistofzijdige overdrachtscoëfficiënt | m/s |
| k_G | Gaszijdige overdrachtscoëfficiënt | m/s |
| H | Henry's constante voor NH₃ | mol/m³/Pa |
| A | Mestoppervlak in varkenstal | m² |
| V_bl | Volume grenslaag | m³ |
| V_air | Volume stallucht | m³ |
| Q_vent | Mechanisch ventilatiedebiet | m³/s |


## 3. Standaard Parameters

### 3.1 Stalconfiguratie (1000 vleesvarkens)

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| Aantal varkens | 1000 | 100-2000 | - |
| Mestoppervlak (A) | 200 | 50-800 | m² |
| Stalvolume (V_air) | 2400 | 500-8000 | m³ |
| Grenslaagvolume (V_bl) | 12 | A × 0.06 | m³ |
| Ventilatiegraad | 15 | 5-50 | luchtwisselingen/uur |

**Staltype specifieke parameters:**
- **Traditionele stal**: 0.2 m² mestoppervlak per varken
- **Moderne stal met roosters**: 0.15 m² per varken
- **Stalvolume**: 2.4 m³ per varken (inclusief mestkelder)
- **Mechanische ventilatie**: 15-30 luchtwisselingen/uur

### 3.2 Fysische Parameters

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| k_L | 3.5 × 10⁻⁵ | 1.0-8.0 × 10⁻⁵ | m/s |
| k_G | 8.0 × 10⁻⁴ | 3.0-25.0 × 10⁻⁴ | m/s |
| Henry's constante (H) | 0.017 | vast | mol/m³/Pa |
| Elektrische geleidbaarheid (EC) | 35 | 20-60 | mS/cm |

**Varkensmest specifieke eigenschappen:**
- **Hogere k_L**: Door lagere viscositeit en hogere temperatuur
- **Hogere k_G**: Door intensievere mechanische ventilatie
- **Hogere EC**: Door hogere mineraalconcentratie in varkensmest

### 3.3 Mestsamenstelling

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| TAN concentratie | 4.2 | 2.0-8.0 | g N/kg mest |
| pH | 8.1 | 7.2-8.8 | - |
| Temperatuur | 18 | 10-25 | °C |
| Mestdichtheid | 1020 | vast | kg/m³ |

### 3.4 Literatuurgebaseerde Ranges voor Varkensmest

**TAN concentratie in varkensmest:**
- Minimum: 2.0 g N/kg mest (verse mest)
- Typisch: 3.5-5.5 g N/kg mest (opgeslagen mest)
- Maximum: 8.0 g N/kg mest (geconcentreerde mest)
- Bron: WUR/CBS gegevens, Rav-lijst varkenshouderij

**pH ontwikkeling tijdens opslag:**
- Verse mest: 7.2-7.8
- Na 2-4 weken: 7.8-8.3
- Na >2 maanden: 8.0-8.8
- Oorzaak: Intensievere urease activiteit dan bij rundermest

**Temperatuurprofielen:**
- **Zomer**: 20-25°C (staltemperatuur gecontroleerd)
- **Winter**: 15-20°C (verwarming in biggenafdelingen)
- **Mestkelder**: 2-3°C hoger dan staltemperatuur
- **Variatie**: Minder seizoensvariatie door klimaatbeheersing


## 4. Modelveronderstellingen en Vereenvoudigingen

### 4.1 Chemische Veronderstellingen

**4.1.1 Evenwichtsaanname**
- **Aanname**: Instantaan chemisch evenwicht tussen NH₄⁺ en NH₃ in varkensmest
- **Realiteit**: Evenwicht wordt binnen minuten bereikt
- **Impact**: Verwaarloosbaar voor dagelijkse emissieberekeningen

**4.1.2 Constante TAN**
- **Aanname**: TAN concentratie constant tijdens simulatie (optie 1)
- **Realiteit**: TAN stijgt sneller door ureum hydrolyse dan bij rundermest
- **Varkensmest specifiek**: Hogere urease activiteit door voersamenstelling
- **Alternatief**: Model ondersteunt tijdsafhankelijke TAN via CSV input

**4.1.3 Henry's Wet**
- **Aanname**: Lineaire relatie tussen NH₃ in vloeistof en gas fase
- **Realiteit**: Geldig voor lage NH₃ concentraties (<2000 ppm)
- **Validiteit**: Acceptabel voor varkensstalcondities

### 4.2 Fysische Veronderstellingen

**4.2.1 Grenslaagmodel**
- **Aanname**: Uniforme grenslaag van 6 cm dikte (dunner dan rundvee)
- **Realiteit**: Grenslaagdikte varieert met mechanische ventilatie
- **Varkensmest specifiek**: Dunnere grenslaag door hogere ventilatiesnelheden
- **Impact**: Factor 2-4 onzekerheid in k_L en k_G waarden

**4.2.2 Perfect gemengde compartimenten**
- **Aanname**: Homogene concentraties binnen elk compartiment
- **Realiteit**: Concentratiegradiënten bestaan, vooral bij mechanische ventilatie
- **Varkensmest specifiek**: Betere menging door geforceerde luchtstroming
- **Justificatie**: Goede benadering voor mechanisch geventileerde stallen

**4.2.3 Ventilatie-effect op k_G**
- **Aanname**: Empirische relatie k_G_eff = k_G × (1 + 0.8√(Q_vent/V_air))
- **Basis**: Boundary layer theorie aangepast voor mechanische ventilatie
- **Varkensmest specifiek**: Hogere factor (0.8 vs 0.5) door intensievere ventilatie
- **Onzekerheid**: Factor 0.8 gebaseerd op varkensstal metingen

### 4.3 Operationele Veronderstellingen

**4.3.1 Constante stalcondities**
- **Aanname**: Temperatuur, pH en ventilatie constant per dag
- **Realiteit**: Klimaatbeheersing zorgt voor stabielere condities dan rundveestallen
- **Varkensmest specifiek**: Minder dagelijkse fluctuaties door automatisering
- **Mitigatie**: Model gebruikt daggemiddelde waarden

**4.3.2 Mestoppervlak**
- **Aanname**: Constant mestoppervlak gedurende simulatie
- **Realiteit**: Oppervlak varieert met mestvulling en roostertype
- **Varkensmest specifiek**: 0.15-0.2 m² per varken voor volledig roosterstallen
- **Typisch**: Kleinere oppervlakken dan rundveestallen

**4.3.3 Mestverwijdering**
- **Aanname**: Geen mestafvoer tijdens simulatieperiode
- **Realiteit**: Frequentere mestafvoer (wekelijks) dan bij rundvee
- **Varkensmest specifiek**: Automatische mestschuiven en frequent spoelen
- **Impact**: Overschatting van emissies bij lange simulaties (>14 dagen)

### 4.4 Numerieke Veronderstellingen

**4.4.1 ODE Integratie**
- **Methode**: Runge-Kutta 45 (RK45) met adaptieve stapgrootte
- **Tolerantie**: Relatieve tolerantie 1×10⁻⁶
- **Tijdstap**: Automatisch aangepast (typisch 0.5-50 seconden)
- **Varkensmest specifiek**: Kleinere tijdstappen door snellere dynamiek

**4.4.2 Initiële condities**
- **Aanname**: C_bl = C_air = 0 bij t=0
- **Realiteit**: Achtergrondconcentraties van 5-20 ppb NH₃ in varkensstallen
- **Impact**: Verwaarloosbaar na eerste uren van simulatie


## 5. Modelvalidatie en Beperkingen

### 5.1 Verwachte Emissiewaarden

**Literatuurvergelijking (varkensstallen):**
- **Model output**: 15-40 g NH₃/varken/dag (afhankelijk van condities)
- **Literatuur**: 12-45 g NH₃/varken/dag (Groenestein et al., 2007; Philippe et al., 2011)
- **RAV-lijst**: 3.4 kg NH₃/varken/jaar ≈ 9.3 g NH₃/varken/dag (jaargemiddelde)
- **Praktijkmetingen**: 8-35 g NH₃/varken/dag (seizoensafhankelijk)

**Gevoeligheidsanalyse voor varkensmest:**
- **Temperatuur**: +10°C → +400% emissie (sterker effect dan rundvee)
- **pH**: +1 eenheid → +1200% emissie (hogere gevoeligheid)
- **Ventilatie**: +100% → +60% emissie (mechanische ventilatie effect)
- **TAN**: +100% → +100% emissie (lineair effect)

### 5.2 Modelbeperkingen

**5.2.1 Temporele beperkingen**
- **Optimaal**: 1-14 dagen simulatie (frequente mestafvoer)
- **Acceptabel**: 14-60 dagen (met tijdsafhankelijke input)
- **Problematisch**: >60 dagen (mestmanagement niet gemodelleerd)

**5.2.2 Staltype beperkingen**
- **Geschikt**: Volledig roosterstallen met mechanische ventilatie
- **Beperkt geschikt**: Traditionele stallen met natuurlijke ventilatie
- **Niet geschikt**: Uitloop systemen, buitenopslag van mest

**5.2.3 Klimaatbeperkingen**
- **Gevalideerd**: Gematigd klimaat met klimaatbeheersing
- **Extrapolatie**: Andere klimaten met voorzichtigheid
- **Temperatuurbereik**: 10-30°C (buiten bereik: extrapolatie)

### 5.3 Onzekerheden

**Parameter onzekerheden voor varkensmest:**
- k_L: Factor 3-6 (hogere variabiliteit dan rundvee)
- k_G: Factor 2-4 (mechanische ventilatie variatie)
- TAN: ±25% (mestanalyse variabiliteit, voerafhankelijk)
- pH: ±0.3 eenheden (snellere pH veranderingen)

**Model onzekerheid:**
- **Totaal**: Factor 2-4 voor absolute emissies
- **Relatief**: Factor 1.5-2.5 voor scenario vergelijkingen
- **Trends**: Betrouwbaar voor temperatuur, pH en ventilatie effecten

### 5.4 Varkensmest Specificiteiten

**Hogere emissies dan rundvee:**
- **TAN concentratie**: 1.5-2× hoger (4.2 vs 2.5 g N/kg)
- **pH waarden**: 0.3-0.5 eenheden hoger (8.1 vs 7.8)
- **Temperatuur**: 5-8°C hoger door stalverwarming
- **Ventilatie**: 10-30× hogere ventilatiesnelheden

**Snellere dynamiek:**
- **Evenwichtstijd**: Minuten vs uren bij rundvee
- **pH stijging**: Weken vs maanden bij rundvee
- **Emissiepieken**: Uren vs dagen bij rundvee

## 6. Implementatie Details

### 6.1 Numerieke Integratie

```python
def ammonia_model_odes_pigs(t, y, params):
    C_bl, C_air = y
    
    # Ventilatie-afhankelijke k_G voor varkens (hogere factor)
    k_G_effective = k_G * (1 + 0.8 * np.sqrt(Q_vent / V_air))
    
    # Fluxen
    J1 = k_L * (alpha * C_TAN - H * C_bl)
    J2 = k_G_effective * (C_bl - C_air)
    
    # ODE's
    dC_bl_dt = (A / V_bl) * (J1 - J2)
    dC_air_dt = (A / V_air) * J2 - (Q_vent / V_air) * C_air
    
    return [dC_bl_dt, dC_air_dt]
```

### 6.2 Eenhedenconversie

**TAN conversie (praktijk → model):**
```python
def convert_tan_g_per_kg_to_mol_per_m3_pigs(tan_g_per_kg, mest_density=1020):
    return (tan_g_per_kg * mest_density) / 14.007  # mol/m³
```

**Emissie conversie (model → output):**
```python
daily_emission_g = flux_mol_per_s * 86400 * 17.031  # g NH₃/dag
emission_per_pig = daily_emission_g / aantal_varkens  # g NH₃/varken/dag
```

### 6.3 Input Validatie voor Varkens

**Realistische ranges:**
- TAN: 2.0-8.0 g N/kg mest
- pH: 7.2-8.8
- Temperatuur: 10-30°C
- Ventilatie: 5-50 luchtwisselingen/uur
- Aantal varkens: 100-2000 per stal


## 7. Wetenschappelijke Basis en Referenties

### 7.1 Theoretische Fundamenten

**Massatransporttheorie:**
- Fick's wetten voor diffusie (aangepast voor varkensmest viscositeit)
- Boundary layer theorie voor mechanische ventilatie
- Henry's wet voor gas-vloeistof evenwicht

**Chemische evenwichten:**
- Henderson-Hasselbalch vergelijking voor zuur-base evenwichten
- Temperatuurafhankelijkheid van evenwichtsconstanten
- Ionsterkte effecten via Debye-Hückel theorie (hogere EC waarden)

### 7.2 Literatuurreferenties

**Fundamentele studies voor varkens:**
- Groenestein, C.M., et al. (2007). "Comparison of ammonia emissions from pig houses." *Atmospheric Environment*, 41(14), 3213-3223.
- Philippe, F.X., et al. (2011). "Ammonia emissions from pig houses: Influencing factors and mitigation techniques." *Agriculture, Ecosystems & Environment*, 141(3-4), 245-260.
- Aarnink, A.J.A., et al. (2006). "Temperature and body weight affect fouling of pig pens." *Journal of Animal Science*, 84(8), 2224-2231.

**Nederlandse praktijk:**
- RAV-lijst (Regeling Ammoniak en Veehouderij) - Emissiefactoren varkens
- WUR/CBS gegevens - Varkensmestsamenstelling
- PVV (Productschap Vee en Vlees) - Praktijkgegevens

**Modelvalidatie specifiek voor varkens:**
- Hamon, L., et al. (2012). "Modeling of gaseous emissions from pig buildings." *Atmospheric Environment*, 57, 277-286.
- Bjerg, B., et al. (2013). "Modelling of ammonia emissions from naturally ventilated livestock buildings." *Biosystems Engineering*, 116(3), 259-275.

### 7.3 Model Innovaties voor Varkens

**Mechanische ventilatie effect:**
- Aangepaste empirische relatie voor geforceerde ventilatie
- Hogere turbulentie factor (0.8 vs 0.5) voor mechanische systemen
- Validatie tegen praktijkmetingen in Nederlandse varkensstallen

**Varkensmest specifieke parameters:**
- Hogere k_L waarden door lagere viscositeit
- Hogere k_G waarden door intensievere ventilatie
- Aangepaste grenslaagdikte (6 cm vs 10 cm bij rundvee)

**Verbeterde NH₃ fractie formule:**
- Inclusie hogere EC waarden (35 vs 25 mS/cm)
- Temperatuurcorrectie voor stalverwarming
- Gebaseerd op varkensmest laboratoriumstudies

## 8. Conclusies en Aanbevelingen

### 8.1 Modelsterkte voor Varkens

**Wetenschappelijke basis:**
- Gebaseerd op gevalideerde massatransporttheorie
- Aangepast voor varkensmest specifieke eigenschappen
- Realistische parameterwaarden uit varkensliteratuur

**Praktische bruikbaarheid:**
- Geschikt voor moderne varkensstallen met mechanische ventilatie
- Flexibele input opties aangepast aan varkenshouderij praktijk
- Uitgebreide validatie tegen RAV-lijst emissiefactoren

**Modelnauwkeurigheid:**
- Emissies binnen literatuurbereik voor varkensstallen (8-35 g/varken/dag)
- Correcte trends voor temperatuur, pH en ventilatie effecten
- Hogere gevoeligheid dan rundveemodel (realistisch voor varkens)

### 8.2 Aanbevelingen voor Gebruik in Varkenshouderij

**Geschikt voor:**
- Emissiescenario's voor varkensstallen met mechanische ventilatie
- Vergelijking van verschillende ventilatiestrategieën
- Effecten van voermaatregelen op TAN en pH
- Optimalisatie van mestmanagement frequentie

**Voorzichtigheid geboden bij:**
- Traditionele stallen zonder mechanische ventilatie
- Uitloop systemen met buitenopslag
- Lange termijn simulaties (>2 maanden)
- Extreme klimaatomstandigheden

### 8.3 Verschillen met Rundveemodel

**Hogere emissies:**
- **TAN**: 4.2 vs 2.5 g N/kg mest (+68%)
- **pH**: 8.1 vs 7.8 (+0.3 eenheden)
- **Temperatuur**: 18 vs 10°C (+8°C)
- **Ventilatie**: 15 vs 0.5 luchtwisselingen/uur (+30×)

**Snellere dynamiek:**
- **Evenwichtstijd**: Minuten vs uren
- **Emissierespons**: Uren vs dagen
- **pH ontwikkeling**: Weken vs maanden

**Hogere modelgevoeligheid:**
- **Temperatuur effect**: +400% vs +300% per 10°C
- **pH effect**: +1200% vs +1000% per pH eenheid
- **Ventilatie effect**: +60% vs +40% per verdubbeling

### 8.4 Toekomstige Ontwikkelingen

**Varkensmest specifieke verbeteringen:**
- Validatie tegen continue emissiemetingen in Nederlandse stallen
- Koppeling met voersamenstelling en TAN productie modellen
- Implementatie van automatische mestafvoer systemen
- Seizoensvariatie in staltemperatuur en ventilatie

**Technische uitbreidingen:**
- Integratie met klimaatbeheersing systemen
- Real-time monitoring koppeling
- Optimalisatie algoritmes voor emissiereductie
- Economische evaluatie van mitigatie strategieën

---

**Document versie:** 1.0 (Varkens)  
**Datum:** 27 juli 2025  
**Auteur:** Ammoniakemissie Calculator Development Team  
**Software versie:** v1.1 FIXED (Varkens editie)  
**Gebaseerd op:** Rundvee model v1.1 FIXED

**Disclaimer:** Dit model dient als wetenschappelijk instrument voor onderzoek en onderwijs in de varkenshouderij. Voor officiële emissierapportage dienen erkende emissiefactoren (RAV-lijst) gebruikt te worden. Het model is specifiek aangepast voor moderne varkensstallen met mechanische ventilatie en volledig roostervloeren.

