# Gebruikershandleiding: Gaussian Plume Model GUI

## Inhoudsopgave
1. [Introductie](#introductie)
2. [Installatie](#installatie)
3. [Opstarten van de Applicatie](#opstarten-van-de-applicatie)
4. [Gebruikersinterface Overzicht](#gebruikersinterface-overzicht)
5. [Model Varianten](#model-varianten)
6. [Parameter Configuratie](#parameter-configuratie)
7. [Database Functionaliteiten](#database-functionaliteiten)
8. [Visualisaties](#visualisaties)
9. [Data Export](#data-export)
10. [Troubleshooting](#troubleshooting)
11. [Technische Achtergrond](#technische-achtergrond)

## Introductie

Deze Streamlit applicatie biedt een gebruiksvriendelijke interface voor het modelleren van ammoniakemissies uit veestallen met behulp van Gaussian plume modellen. De applicatie ondersteunt drie verschillende modelvarianten en biedt uitgebreide visualisatie- en analysemogelijkheden.

### Hoofdfunctionaliteiten
- **Drie Model Varianten**: Klassiek, met Reflectie, en met Depositie
- **Interactieve Parameters**: Real-time aanpassing via sliders
- **Database Functionaliteit**: Opslaan en laden van configuraties
- **Geavanceerde Visualisaties**: 2D heatmaps, lijnplots, vergelijkingen
- **Data Export**: CSV export voor verdere analyse

## Installatie

### Vereisten
- Python 3.11 of hoger
- Internetverbinding voor package installatie

### Stap-voor-stap Installatie

1. **Download de applicatie**
   ```bash
   # Download alle bestanden naar een lokale directory
   ```

2. **Installeer dependencies**
   ```bash
   cd gaussian_plume_app
   pip install -r requirements.txt
   ```

3. **Verificeer installatie**
   ```bash
   python -c "import streamlit; print('Streamlit geïnstalleerd:', streamlit.__version__)"
   ```

## Opstarten van de Applicatie

```bash
cd gaussian_plume_app
streamlit run streamlit_app.py
```

De applicatie opent automatisch in uw webbrowser op `http://localhost:8501`.

## Gebruikersinterface Overzicht

### Sidebar (Links)
- **Parameter Database**: Laden en opslaan van configuraties
- **Model Selectie**: Keuze tussen drie modelvarianten
- **Emissieparameters**: Aantal koeien, emissie per koe
- **Atmosferische Parameters**: Windsnelheid, bronhoogte, stabiliteitsklasse
- **Ruimtelijke Parameters**: Posities voor doorsnedes
- **Depositieparameters**: (alleen bij depositie model)

### Hoofdpaneel (Rechts)
- **Emissiemetrics**: Totale en jaarlijkse emissie
- **Visualisatie Tabs**: Heatmaps, Lijnplots, Vergelijking, Data
- **Parameter Overzicht**: Samenvatting van huidige instellingen

## Model Varianten

### 1. Klassiek Gaussian Plume
**Gebruik**: Basis dispersieberekeningen zonder speciale effecten
**Formule**: 
```
C = (Q / (2π * u * σy * σz)) * exp(-y²/(2σy²)) * exp(-(z-H)²/(2σz²))
```
**Toepassingen**: 
- Eerste-orde schattingen
- Situaties zonder significante grondreflectie
- Vergelijkingsstudies

### 2. Gaussian Plume met Reflectie
**Gebruik**: Nauwkeurigere berekeningen nabij het grondoppervlak
**Formule**: Klassieke formule + reflectieterm
**Toepassingen**:
- Concentraties op lage hoogtes
- Situaties met significante grondreflectie
- Moderne stallen met lage emissie

### 3. Gaussian Plume met Depositie
**Gebruik**: Modellering inclusief depositie op het grondoppervlak
**Formule**: Reflectiemodel + exponentiële depositieterm
**Toepassingen**:
- Depositiestudies
- Milieueffectbeoordelingen
- Lange-afstand transport

## Parameter Configuratie

### Emissieparameters

**Aantal Koeien (50-2000)**
- Standaard: 550 koeien
- Typisch bereik Nederlandse melkveestallen: 120-1500

**Emissie per Koe (0.0001-0.001 g/s)**
- Standaard: 0.000284 g/s (≈ 9 kg/jaar)
- Gebaseerd op Nederlandse emissiefactoren
- Varieert met staltype en management

### Atmosferische Parameters

**Windsnelheid (1-15 m/s)**
- Standaard: 5 m/s
- Nederlands gemiddelde: 4-6 m/s
- Hogere waarden → meer dispersie

**Bronhoogte (1-15 m)**
- Standaard: 2 m (traditionele stal)
- Moderne stallen: 5-10 m
- Hogere bronnen → betere dispersie

**Stabiliteitsklasse (A-F)**
- A: Zeer onstabiel (sterke convectie)
- D: Neutraal (standaard)
- F: Zeer stabiel (inversie)

### Ruimtelijke Parameters

**Y-positie (0-500 m)**
- Laterale afstand voor X-Z doorsnede
- 0 = centraal in de pluim

**Z-positie (0-50 m)**
- Hoogte voor X-Y doorsnede
- 1-2 m = ademhoogte

### Depositieparameters (alleen depositie model)

**Aerodynamische Weerstand Ra (50-300 s/m)**
- Standaard: 116 s/m
- Afhankelijk van windsnelheid en ruwheid

**Grenslaagweerstand Rb (0-50 s/m)**
- Standaard: 0 s/m
- Afhankelijk van moleculaire eigenschappen

**Oppervlakteweerstand Rc (0-200 s/m)**
- Standaard: 0 s/m
- Afhankelijk van vegetatie en seizoen

## Database Functionaliteiten

### Preset Configuraties
De applicatie bevat voorgedefinieerde configuraties:

1. **Standaard_Melkvee**: Typische melkveestal (550 koeien)
2. **Grote_Moderne_Stal**: Grote stal met hoge nok (1200 koeien)
3. **Depositie_Grasland**: Depositie scenario op grasland

### Configuraties Opslaan
1. Stel parameters in naar wens
2. Ga naar "Configuratie Opslaan" in sidebar
3. Voer naam en beschrijving in
4. Klik "Opslaan"

### Configuraties Laden
1. Selecteer configuratie uit dropdown
2. Parameters worden automatisch geladen
3. Groene melding bevestigt succesvolle lading

## Visualisaties

### Heatmaps Tab
**2D Concentratie Heatmaps**
- **X-Z vlak**: Verticale doorsnede (hoogte vs afstand)
- **X-Y vlak**: Horizontale doorsnede (lateraal vs afstand)
- **Logaritmische schaal**: Aanbevolen voor grote concentratiebereiken

**Interpretatie**:
- Warme kleuren = hoge concentraties
- Koude kleuren = lage concentraties
- Concentratie-eenheid: µg/m³

### Lijnplots Tab
**Concentratie vs Afstand**
- Meerdere hoogtes (Z = 0, 1, 3 m)
- Linear of log-log schaal
- Instelbare maximum afstand

**Gebruik**:
- Vergelijking tussen hoogtes
- Afstandsafhankelijkheid
- Gevoeligheidsanalyse

### Vergelijking Tab
**Modelvarianten Vergelijking**
- Alle drie modellen met zelfde parameters
- Directe vergelijking van effecten
- Inzicht in model verschillen

### Data Tab
**Numerieke Resultaten**
- Tabelweergave van berekende waarden
- CSV download functionaliteit
- Eerste 20 rijen preview

## Data Export

### CSV Export
1. Ga naar "Data" tab
2. Bekijk preview van data
3. Klik "Download data als CSV"
4. Bestand bevat alle berekende concentraties

### Bestandsformaat
```csv
Afstand_m,Concentratie_Z0m_ug_m3,Concentratie_Z1m_ug_m3,Concentratie_Z3m_ug_m3
50,125.45,98.32,45.67
100,89.23,71.45,32.18
...
```

## Troubleshooting

### Veelvoorkomende Problemen

**App start niet**
- Controleer Python versie (3.11+)
- Installeer dependencies: `pip install -r requirements.txt`
- Controleer of poort 8501 vrij is

**Visualisaties laden niet**
- Ververs de pagina (F5)
- Controleer parameterwaarden
- Probeer andere model variant

**Database fout**
- Controleer schrijfrechten in data/ directory
- Verwijder data/parameters.csv en herstart app

**Trage performance**
- Verlaag resolutie in heatmaps
- Gebruik kleinere afstandsbereiken
- Sluit andere browser tabs

### Error Codes
- **ValueError**: Ongeldige parameterwaarden
- **FileNotFoundError**: Database bestand ontbreekt
- **ImportError**: Ontbrekende dependencies

## Technische Achtergrond

### Gaussian Plume Theorie
Het Gaussian plume model beschrijft de verspreiding van luchtverontreiniging onder de aanname van:
- Constante meteorologische condities
- Gaussische verdeling in laterale en verticale richting
- Conservatieve stoffen (geen chemische reacties)

### Dispersie Coëfficiënten
De dispersie coëfficiënten σy en σz zijn gebaseerd op de Pasquill-Gifford stabiliteitsklassen en empirische formules voor verschillende afstanden.

### Reflectie Model
Het reflectie model gebruikt de methode van spiegelbeelden waarbij een virtuele bron onder het grondoppervlak wordt geplaatst om grondreflectie te simuleren.

### Depositie Model
Het depositie model incorporeert een exponentiële afname term gebaseerd op depositiesnelheid, berekend uit aerodynamische, grenslaag- en oppervlakteweerstand.

### Validatie
De modellen zijn gevalideerd tegen:
- Originele Python scripts van de gebruiker
- Literatuurwaarden voor Nederlandse omstandigheden
- Bekende testcases uit de atmosferische dispersie literatuur

---

**Ontwikkeld door Manus AI**  
**Versie 1.0**  
**Voor vragen of ondersteuning, raadpleeg de documentatie of neem contact op.**

