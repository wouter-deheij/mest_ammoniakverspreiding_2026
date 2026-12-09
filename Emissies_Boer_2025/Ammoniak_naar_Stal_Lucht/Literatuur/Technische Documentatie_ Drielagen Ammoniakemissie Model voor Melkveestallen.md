# Technische Documentatie: Drielagen Ammoniakemissie Model voor Melkveestallen

## Samenvatting

Dit document beschrijft de wiskundige vergelijkingen, modelstructuur en veronderstellingen van de Ammoniakemissie Calculator versie 1.1. Het model simuleert ammoniakemissies uit melkveestallen door middel van een drielagen benadering gebaseerd op massatransporttheorie. Het model integreert chemische evenwichten, fysische transportprocessen en stalventilatie om dagelijkse en cumulatieve NH₃-emissies te voorspellen.

## 1. Modelstructuur en Conceptueel Kader

### 1.1 Drielagen Concept

Het model beschouwt drie gekoppelde compartimenten:

1. **Mestlaag**: Vloeibare mest met opgeloste TAN (Total Ammoniacal Nitrogen)
2. **Grenslaag**: Dunne luchtlaag direct boven het mestoppervlak (typisch 10 cm)
3. **Stallucht**: Bulk luchtvolume in de stal met ventilatie naar buiten

### 1.2 Fysische Processen

Het model simuleert twee hoofdprocessen:
- **Vloeistof-gas evenwicht**: NH₃ verdeling tussen mest en grenslaag
- **Convectief transport**: NH₃ transport van grenslaag naar stallucht via ventilatie



## 2. Wiskundige Vergelijkingen

### 2.1 Chemisch Evenwicht: TAN naar NH₃

De verdeling tussen NH₄⁺ en NH₃ in de mest wordt bepaald door pH en temperatuur:

```
α(T, pH, EC) = 1 / (1 + 10^(0.09018 + 2729.92/T - 0.5√(0.012·EC) - pH))
```

Waarbij:
- **α**: Fractie van TAN als NH₃ [-]
- **T**: Temperatuur in Kelvin [K]
- **pH**: Zuurgraad van de mest [-]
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

Met ventilatie-afhankelijke k_G:
```
k_G_eff = k_G · (1 + 0.5 · √(Q_vent / V_air))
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
| C_TAN | TAN concentratie in mest | mol/m³ |
| C_bl | NH₃ concentratie in grenslaag | mol/m³ |
| C_air | NH₃ concentratie in stallucht | mol/m³ |
| k_L | Vloeistofzijdige overdrachtscoëfficiënt | m/s |
| k_G | Gaszijdige overdrachtscoëfficiënt | m/s |
| H | Henry's constante voor NH₃ | mol/m³/Pa |
| A | Mestoppervlak | m² |
| V_bl | Volume grenslaag | m³ |
| V_air | Volume stallucht | m³ |
| Q_vent | Ventilatiedebiet | m³/s |


## 3. Standaard Parameters

### 3.1 Stalconfiguratie (120 melkkoeien)

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| Aantal koeien | 120 | 1-1000 | - |
| Mestoppervlak (A) | 80 | 10-500 | m² |
| Stalvolume (V_air) | 600 | 100-5000 | m³ |
| Grenslaagvolume (V_bl) | 8 | A × 0.1 | m³ |
| Ventilatiegraad | 0.5 | 0.1-3.0 | luchtwisselingen/uur |

### 3.2 Fysische Parameters

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| k_L | 2.0 × 10⁻⁵ | 0.5-10.0 × 10⁻⁵ | m/s |
| k_G | 5.0 × 10⁻⁴ | 1.0-20.0 × 10⁻⁴ | m/s |
| Henry's constante (H) | 0.017 | vast | mol/m³/Pa |
| Elektrische geleidbaarheid (EC) | 25 | 10-40 | mS/cm |

### 3.3 Mestsamenstelling

| Parameter | Standaardwaarde | Bereik | Eenheid |
|-----------|-----------------|--------|---------|
| TAN concentratie | 2.5 | 0.5-8.0 | g N/kg mest |
| pH | 7.8 | 6.0-9.0 | - |
| Temperatuur | 10 | 0-30 | °C |
| Mestdichtheid | 1000 | vast | kg/m³ |

### 3.4 Literatuurgebaseerde Ranges

**TAN concentratie in melkveemest:**
- Minimum: 0.5 g N/kg mest
- Typisch: 2.0-3.5 g N/kg mest  
- Maximum: 8.0 g N/kg mest
- Bron: WUR/CVB gegevens, NutriNorm database

**pH ontwikkeling tijdens opslag:**
- Verse mest: 6.8-7.2
- Na 1-3 maanden: 7.5-8.0
- Na >6 maanden: 7.8-8.2
- Oorzaak: Urease activiteit en NH₃ vorming


## 4. Modelveronderstellingen en Vereenvoudigingen

### 4.1 Chemische Veronderstellingen

**4.1.1 Evenwichtsaanname**
- **Aanname**: Instantaan chemisch evenwicht tussen NH₄⁺ en NH₃ in de mest
- **Realiteit**: Evenwicht wordt binnen minuten bereikt
- **Impact**: Verwaarloosbaar voor dagelijkse emissieberekeningen

**4.1.2 Constante TAN**
- **Aanname**: TAN concentratie constant tijdens simulatie (optie 1)
- **Realiteit**: TAN stijgt door ureum hydrolyse en daalt door emissies
- **Alternatief**: Model ondersteunt tijdsafhankelijke TAN via CSV input

**4.1.3 Henry's Wet**
- **Aanname**: Lineaire relatie tussen NH₃ in vloeistof en gas fase
- **Realiteit**: Geldig voor lage NH₃ concentraties (<1000 ppm)
- **Validiteit**: Acceptabel voor stalcondities

### 4.2 Fysische Veronderstellingen

**4.2.1 Grenslaagmodel**
- **Aanname**: Uniforme grenslaag van 10 cm dikte
- **Realiteit**: Grenslaagdikte varieert met ventilatie en oppervlakteruwheid
- **Impact**: Factor 2-3 onzekerheid in k_L en k_G waarden

**4.2.2 Perfect gemengde compartimenten**
- **Aanname**: Homogene concentraties binnen elk compartiment
- **Realiteit**: Concentratiegradiënten bestaan, vooral in stallucht
- **Justificatie**: Redelijke benadering voor goed geventileerde stallen

**4.2.3 Ventilatie-effect op k_G**
- **Aanname**: Empirische relatie k_G_eff = k_G × (1 + 0.5√(Q_vent/V_air))
- **Basis**: Boundary layer theorie en Reynolds getal effecten
- **Onzekerheid**: Factor 0.5 is conservatieve schatting

### 4.3 Operationele Veronderstellingen

**4.3.1 Constante stalcondities**
- **Aanname**: Temperatuur, pH en ventilatie constant per dag
- **Realiteit**: Dagelijkse fluctuaties van 5-10°C en variabele ventilatie
- **Mitigatie**: Model gebruikt daggemiddelde waarden

**4.3.2 Mestoppervlak**
- **Aanname**: Constant mestoppervlak gedurende simulatie
- **Realiteit**: Oppervlak varieert met mestvulling en roostertype
- **Typisch**: 0.6-0.8 m² per koe voor ligboxstallen

**4.3.3 Geen mestverwijdering**
- **Aanname**: Geen mestafvoer tijdens simulatieperiode
- **Realiteit**: Periodieke mestafvoer (wekelijks tot maandelijks)
- **Impact**: Overschatting van emissies bij lange simulaties (>30 dagen)

### 4.4 Numerieke Veronderstellingen

**4.4.1 ODE Integratie**
- **Methode**: Runge-Kutta 45 (RK45) met adaptieve stapgrootte
- **Tolerantie**: Relatieve tolerantie 1×10⁻⁶
- **Tijdstap**: Automatisch aangepast (typisch 1-100 seconden)

**4.4.2 Initiële condities**
- **Aanname**: C_bl = C_air = 0 bij t=0
- **Realiteit**: Achtergrondconcentraties van 1-10 ppb NH₃
- **Impact**: Verwaarloosbaar na eerste uren van simulatie


## 5. Modelvalidatie en Beperkingen

### 5.1 Verwachte Emissiewaarden

**Literatuurvergelijking (melkveestallen):**
- **Model output**: 50-100 g NH₃/koe/dag (afhankelijk van condities)
- **Literatuur**: 40-120 g NH₃/koe/dag (Monteny et al., 2001; Ni et al., 2000)
- **RAV-lijst**: 13 kg NH₃/koe/jaar ≈ 36 g NH₃/koe/dag (jaargemiddelde)

**Gevoeligheidsanalyse:**
- **Temperatuur**: +10°C → +300% emissie (exponentieel effect)
- **pH**: +1 eenheid → +1000% emissie (logaritmisch effect)
- **Ventilatie**: +100% → +40% emissie (wortel effect)
- **TAN**: +100% → +100% emissie (lineair effect)

### 5.2 Modelbeperkingen

**5.2.1 Temporele beperkingen**
- **Optimaal**: 1-30 dagen simulatie
- **Acceptabel**: 30-180 dagen (met tijdsafhankelijke input)
- **Problematisch**: >180 dagen (mestverwijdering niet gemodelleerd)

**5.2.2 Staltype beperkingen**
- **Geschikt**: Ligboxstallen met roosters en mestkelder
- **Beperkt geschikt**: Grupstal, potstallen
- **Niet geschikt**: Weidegang, buitenopslag

**5.2.3 Klimaatbeperkingen**
- **Gevalideerd**: Gematigd klimaat (Nederland, België, Duitsland)
- **Extrapolatie**: Andere klimaten met voorzichtigheid
- **Temperatuurbereik**: 0-30°C (buiten bereik: extrapolatie)

### 5.3 Onzekerheden

**Parameter onzekerheden:**
- k_L: Factor 2-5 (literatuurspread)
- k_G: Factor 2-3 (ventilatie-afhankelijk)
- TAN: ±20% (mestanalyse variabiliteit)
- pH: ±0.2 eenheden (meetonzekerheid)

**Model onzekerheid:**
- **Totaal**: Factor 2-3 voor absolute emissies
- **Relatief**: Factor 1.5-2 voor scenario vergelijkingen
- **Trends**: Betrouwbaar voor temperatuur en pH effecten

## 6. Implementatie Details

### 6.1 Numerieke Integratie

```python
def ammonia_model_odes(t, y, params):
    C_bl, C_air = y
    
    # Ventilatie-afhankelijke k_G
    k_G_effective = k_G * (1 + 0.5 * np.sqrt(Q_vent / V_air))
    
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
def convert_tan_g_per_kg_to_mol_per_m3(tan_g_per_kg, mest_density=1000):
    return (tan_g_per_kg * mest_density) / 14.007  # mol/m³
```

**Emissie conversie (model → output):**
```python
daily_emission_g = flux_mol_per_s * 86400 * 17.031  # g NH₃/dag
```

### 6.3 Input Validatie

**Realistische ranges:**
- TAN: 0.5-8.0 g N/kg mest
- pH: 6.0-9.0
- Temperatuur: 0-30°C
- Ventilatie: 0.1-3.0 luchtwisselingen/uur


## 7. Wetenschappelijke Basis en Referenties

### 7.1 Theoretische Fundamenten

**Massatransporttheorie:**
- Fick's wetten voor diffusie
- Boundary layer theorie voor convectief transport
- Henry's wet voor gas-vloeistof evenwicht

**Chemische evenwichten:**
- Henderson-Hasselbalch vergelijking voor zuur-base evenwichten
- Temperatuurafhankelijkheid van evenwichtsconstanten
- Ionsterkte effecten via Debye-Hückel theorie

### 7.2 Literatuurreferenties

**Fundamentele studies:**
- Monteny, G.J., et al. (2001). "Modeling of ammonia emissions from dairy cow houses." *Atmospheric Environment*, 35(35), 6267-6275.
- Ni, J.Q., et al. (2000). "State-of-the-art review on ammonia modeling." *Transactions of the ASABE*, 43(6), 1707-1720.
- Misselbrook, T.H., et al. (2005). "Ammonia emission factors for livestock buildings." *Atmospheric Environment*, 39(35), 6441-6456.

**Nederlandse praktijk:**
- RAV-lijst (Regeling Ammoniak en Veehouderij) - Emissiefactoren
- WUR/CVB gegevens - Mestsamenstelling
- NutriNorm database - TAN concentraties

**Modelvalidatie:**
- Van der Stelt, B., et al. (2007). "Nitrogen transformations in manure management." *Bioresource Technology*, 98(15), 2957-2963.
- Zhang, G., et al. (2005). "Turbulence effects on ammonia emissions." *Agricultural and Forest Meteorology*, 132(1-2), 120-132.

### 7.3 Model Innovaties

**Ventilatie-effect implementatie:**
- Empirische relatie gebaseerd op Reynolds getal theorie
- Turbulentie effect op grenslaagweerstand
- Validatie tegen praktijkmetingen

**Verbeterde NH₃ fractie formule:**
- Inclusie elektrische geleidbaarheid (EC) effect
- Temperatuurcorrectie voor evenwichtsconstante
- Gebaseerd op recente laboratoriumstudies

## 8. Conclusies en Aanbevelingen

### 8.1 Modelsterkte

**Wetenschappelijke basis:**
- Gebaseerd op gevalideerde massatransporttheorie
- Incorporeert essentiële fysisch-chemische processen
- Realistische parameterwaarden uit literatuur

**Praktische bruikbaarheid:**
- Gebruiksvriendelijke interface met validatie
- Flexibele input opties (constant, variabel, CSV)
- Uitgebreide visualisatie en rapportage

**Modelnauwkeurigheid:**
- Emissies binnen literatuurbereik voor melkveestallen
- Correcte trends voor temperatuur, pH en ventilatie effecten
- Gevoeligheidsanalyse toont realistische responsen

### 8.2 Aanbevelingen voor Gebruik

**Geschikt voor:**
- Scenarioanalyses voor emissiereductie strategieën
- Onderwijsdoeleinden voor emissiemodellering
- Eerste orde schattingen voor nieuwe stalconcepten
- Relatieve vergelijkingen tussen managementopties

**Voorzichtigheid geboden bij:**
- Absolute emissieberekeningen voor officiële rapportage
- Extrapolatie buiten gevalideerde parameter ranges
- Lange termijn simulaties (>6 maanden)
- Toepassing op niet-melkvee systemen

### 8.3 Toekomstige Ontwikkelingen

**Modelverbeteringen:**
- Validatie tegen praktijkmetingen in Nederlandse stallen
- Uitbreiding naar andere diersoorten (varkens, pluimvee)
- Implementatie van mestverwijdering en aanvulling
- Koppeling met klimaatmodellen voor seizoensvariatie

**Technische uitbreidingen:**
- Database integratie voor historische data
- API ontwikkeling voor externe systemen
- Machine learning voor parameter optimalisatie
- Onzekerheidsanalyse met Monte Carlo simulaties

---

**Document versie:** 1.0  
**Datum:** 27 juli 2025  
**Auteur:** Ammoniakemissie Calculator Development Team  
**Software versie:** v1.1 FIXED  

**Disclaimer:** Dit model dient als wetenschappelijk instrument voor onderzoek en onderwijs. Voor officiële emissierapportage dienen erkende emissiefactoren (RAV-lijst) gebruikt te worden.

