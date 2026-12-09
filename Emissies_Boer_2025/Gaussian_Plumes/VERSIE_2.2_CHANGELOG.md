# Gaussian Plume Streamlit App - Versie 2.2 Changelog

## 🎯 **Nieuwe Features - Monte Carlo Onzekerheidsanalyse**

### **🎲 Monte Carlo Analyse Module**
- **Nieuwe module**: `models/monte_carlo.py`
- **Onzekerheidsanalyse** voor emissie per koe en windsnelheid
- **Truncated normal sampling** voor positieve parameter waarden
- **Statistische analyse** met percentiles en betrouwbaarheidsintervallen

### **📊 Uitgebreide Visualisaties**
- **Onzekerheidsbanken** in lijnplots:
  - ±1σ band (68% betrouwbaarheidsinterval)
  - ±2σ band (95% betrouwbaarheidsinterval)
  - Gemiddelde lijn met dikke styling
- **Kleurgecodeerde banken** per hoogte (z=0, z=1, z=3m)
- **Linear en logaritmische** schaal plots

### **🎛️ Interface Uitbreidingen**
- **Nieuwe sidebar sectie**: "🎲 Monte Carlo Analyse"
- **Toggle functionaliteit**: Eenvoudig aan/uit schakelen
- **Parameter controls**:
  - Aantal simulaties (100-2000)
  - Emissie per koe: gemiddelde ± standaarddeviatie
  - Windsnelheid: gemiddelde ± standaarddeviatie
- **Real-time feedback**: Variatie coëfficiënten (CV%)

### **💾 Database Uitbreidingen**
- **Monte Carlo parameters** opslaan/laden
- **Backward compatibility** met bestaande configuraties
- **Automatische defaults** voor nieuwe MC parameters

## 🔧 **Technische Verbeteringen**

### **Performance Optimalisatie**
- **Progress tracking** tijdens MC simulaties
- **Error handling** met fallback naar normale plots
- **Efficient sampling** met scipy.stats.truncnorm
- **Caching support** voor herhaalde berekeningen

### **Code Architectuur**
- **Modulaire opzet** met aparte MC module
- **Conditionele plotting** (MC vs normale plots)
- **Robuuste validatie** van MC configuraties
- **Clean separation** van concerns

## 📈 **Wetenschappelijke Waarde**

### **Onzekerheidsanalyse**
- **Parameter gevoeligheid** inzichtelijk maken
- **Betrouwbaarheidsintervallen** voor robuuste resultaten
- **Risico-gebaseerde** beslissingsondersteuning
- **Realistische variatie** in emissie en meteorologie

### **Statistische Methoden**
- **Truncated normal** distributie voor fysisch realistische waarden
- **Percentile-based** onzekerheidsbanken (robuust tegen outliers)
- **Monte Carlo convergentie** met instelbaar aantal simulaties
- **Independent sampling** van parameters (geen correlatie)

## 🎯 **Gebruikerservaring**

### **Behoud van Functionaliteit**
- ✅ **Alle v2.1 features** blijven intact
- ✅ **Heatmaps** gebruiken gemiddelde waarden (snelle visualisatie)
- ✅ **Backward compatibility** met bestaande configuraties
- ✅ **Normale plots** beschikbaar als MC uit staat

### **Nieuwe Workflow**
1. **Activeer MC**: Checkbox "Gebruik Monte Carlo analyse"
2. **Stel parameters in**: Gemiddelde ± standaarddeviatie
3. **Kies simulaties**: 100-2000 (balans snelheid/nauwkeurigheid)
4. **Bekijk resultaten**: Onzekerheidsbanken in lijnplots
5. **Interpreteer**: 68% en 95% betrouwbaarheidsintervallen

### **Visual Feedback**
- **Progress bars** tijdens berekeningen
- **Parameter samenvattingen** met CV%
- **Error messages** met duidelijke uitleg
- **Info panels** met MC status

## 🔄 **Migratie van v2.1**

### **Automatische Upgrades**
- **Bestaande configuraties** werken zonder wijzigingen
- **Default MC waarden** worden automatisch toegevoegd
- **Database schema** uitgebreid met MC kolommen
- **Geen data verlies** bij upgrade

### **Nieuwe Configuratie Opties**
```python
# Nieuwe parameters in database:
'use_monte_carlo': False,
'mc_n_simulations': 500,
'mc_emission_mean': emission_per_cow,
'mc_emission_std': 0.000050,
'mc_wind_mean': wind_speed,
'mc_wind_std': 1.5
```

## 📋 **Implementatie Details**

### **Monte Carlo Workflow**
1. **Parameter Sampling**: Truncated normal voor positieve waarden
2. **Batch Berekeningen**: Efficiënte vectorisatie
3. **Statistische Analyse**: Percentiles en banken
4. **Visualisatie**: Plotly filled areas voor onzekerheid

### **Error Handling**
- **Configuratie validatie** voor MC parameters
- **Graceful fallback** naar normale plots bij fouten
- **Progress tracking** met cleanup bij interrupts
- **User-friendly** error messages

### **Dependencies**
- **scipy>=1.11.0** toegevoegd voor truncnorm
- **Alle bestaande** dependencies behouden
- **Geen breaking changes** in API

## 🎉 **Resultaat**

### **Voor Onderzoekers**
- **Onzekerheidsanalyse** voor robuuste conclusies
- **Gevoeligheidsanalyse** van modelparameters
- **Betrouwbaarheidsintervallen** voor publicaties
- **Realistische variatie** in input parameters

### **Voor Besluitvormers**
- **Risico-gebaseerde** analyse van emissie scenario's
- **Bandbreedte** van mogelijke uitkomsten
- **Robuustheid** van modelvoorspellingen
- **Transparantie** in onzekerheid

### **Voor Gebruikers**
- **Eenvoudige toggle** voor MC aan/uit
- **Intuïtieve interface** voor parameter variatie
- **Duidelijke visualisatie** van onzekerheid
- **Behoud** van alle bestaande functionaliteit

---

**Versie 2.2 biedt een complete Monte Carlo onzekerheidsanalyse terwijl alle bestaande functionaliteit behouden blijft en de gebruikerservaring wordt verbeterd.**

