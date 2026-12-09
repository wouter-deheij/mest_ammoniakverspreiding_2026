# Gaussian Plume Model - Stal Emissies GUI

Een Streamlit-gebaseerde grafische gebruikersinterface voor het modelleren van ammoniakemissies uit veestallen met behulp van Gaussian plume modellen.

## Functionaliteiten

### Model Varianten
- **Klassiek Gaussian Plume**: Basis dispersiemodel zonder reflectie of depositie
- **Gaussian Plume met Reflectie**: Model met grondreflectie voor nauwkeurigere berekeningen nabij de grond
- **Gaussian Plume met Depositie**: Model inclusief depositie van ammoniak op het grondoppervlak

### Interactieve Parameters
- Emissieparameters (aantal koeien, emissie per koe)
- Atmosferische parameters (windsnelheid, bronhoogte, stabiliteitsklasse)
- Ruimtelijke parameters (positie voor doorsnedes)
- Depositieparameters (weerstanden voor depositieberekening)

### Visualisaties
- 2D heatmaps (X-Z en X-Y vlakken)
- Lijnplots voor concentratie vs afstand
- 3D visualisaties (in ontwikkeling)
- Vergelijking tussen modelvarianten

### Database Functionaliteit
- Opslaan van parameterconfiguraties
- Laden van opgeslagen configuraties
- Preset configuraties voor verschillende scenario's

## Installatie

1. Clone of download de repository
2. Installeer de vereiste packages:
   ```bash
   pip install -r requirements.txt
   ```

## Gebruik

Start de applicatie met:
```bash
streamlit run streamlit_app.py
```

De applicatie opent automatisch in je webbrowser op `http://localhost:8501`.

## Project Structuur

```
gaussian_plume_app/
├── streamlit_app.py          # Hoofdapplicatie
├── requirements.txt          # Python dependencies
├── README.md                # Dit bestand
├── models/                  # Model implementaties
│   ├── __init__.py
│   └── gaussian_models.py   # Gaussian plume berekeningen
├── utils/                   # Hulpfuncties
│   ├── __init__.py
│   ├── database.py          # Database operaties
│   └── plotting.py          # Visualisatie functies
└── data/                    # Data bestanden
    └── parameters.csv       # Opgeslagen parameters
```

## Ontwikkeling Status

- [x] Basis Streamlit interface
- [x] Parameter input controls
- [ ] Model implementaties
- [ ] Visualisatie functies
- [ ] Database functionaliteit
- [ ] 3D visualisaties
- [ ] Export functionaliteiten

## Auteur

Ontwikkeld door Manus AI

## Licentie

Dit project is ontwikkeld voor onderzoeksdoeleinden.

