# Mestkelder Fed-batch Reactor Model v1.0 - Gebruiksaanwijzing

## 📋 Overzicht

Deze Streamlit-applicatie simuleert een mestkelder als een Fed-batch bioreactor waarin biochemische transformaties van stikstofverbindingen plaatsvinden. Het model berekent de omzetting van ureum en organische stikstof naar TAN (Totaal Ammoniakale Stikstof) over tijd, rekening houdend met pH, temperatuur en diersoort-specifieke parameters.

### 🎯 Doelstellingen
- Voorspellen van TAN concentraties in mestkelders over tijd
- Begrijpen van biochemische processen (ureum hydrolyse en mineralisatie)
- Optimaliseren van mestmanagement strategieën
- Compatibiliteit met Ammoniak Emissie Model v1.3 (Model 2)

## 🚀 Installatie en Opstarten

### Vereisten
```bash
pip install streamlit plotly pandas numpy scipy
```

### Opstarten
```bash
streamlit run mestkelder_app.py
```

De applicatie opent automatisch in uw webbrowser op `http://localhost:8501`.

## 🎮 Gebruikersinterface

### 1. Diersoort Selectie
Kies uit drie diersoorten:
- **🐄 Melkvee**: Melkveebedrijf met ligboxstal
- **🐷 Varkens**: Varkensbedrijf met volledig roostervloer  
- **🐮 Kalveren**: Kalverhouderij

Elke diersoort heeft specifieke standaardwaarden voor:
- Aantal dieren
- Dagelijkse mestproductie per dier
- Stikstofsamenstelling van de mest
- Biochemische parameters

### 2. Bedrijfsparameters
**Aantal dieren**: Totaal aantal dieren op het bedrijf
- Melkvee: 120 (standaard)
- Varkens: 1600 (standaard)
- Kalveren: 200 (standaard)

**Dagelijkse mestproductie per dier**: kg verse mest per dier per dag
- Melkvee: 45 kg/dag
- Varkens: 6.5 kg/dag
- Kalveren: 15 kg/dag

### 3. Mestsamenstelling
**TAN input concentratie**: Totaal Ammoniakale Stikstof in verse mest (g N/kg)
**Ureum input concentratie**: Ureum stikstof in verse mest (g N/kg)
**Organische N input concentratie**: Organische stikstof in verse mest (g N/kg)

### 4. Omgevingsparameters

#### pH Methoden
1. **Constante waarde**: Vaste pH gedurende hele simulatie
2. **Lineaire verandering**: pH verandert lineair van start- naar eindwaarde
3. **Exponentiële verandering**: pH volgt exponentiële curve
4. **Sinusoïdale variatie**: pH oscilleert rond gemiddelde waarde

#### Temperatuur Methoden
Dezelfde vier opties als voor pH, met temperatuur in °C.

### 5. Emissie Parameters
**Ammoniak emissiefactor**: Geschatte dagelijkse NH₃ verlies (g N/dag)

### 6. Simulatie Parameters
**Simulatieduur**: Aantal dagen voor de simulatie (standaard: 30 dagen)
**Tijdstap**: Numerieke integratie tijdstap (standaard: 1 dag)
**Maximum tijd**: Maximale simulatietijd voor numerieke stabiliteit

## 🧪 Biochemische Processen

### Ureum Hydrolyse (Urease Activiteit)
```
CO(NH₂)₂ + H₂O → 2NH₃ + CO₂
```

**Kinetiek**: Michaelis-Menten met pH en temperatuur afhankelijkheid
- **Vmax**: Maximale reactiesnelheid (mmol/kg/min)
- **Km**: Michaelis constante (g N/kg)
- **pH optimum**: 7.0-8.0
- **Temperatuur effect**: Q₁₀ = 2.0

### Mineralisatie (Organische N → TAN)
```
Organische N → NH₄⁺ + organische residuen
```

**Kinetiek**: Eerste-orde reactie met omgevingsafhankelijkheid
- **k**: Reactiesnelheidsconstante (dag⁻¹)
- **pH effect**: Optimum rond 6.5-7.5
- **Temperatuur effect**: Arrhenius vergelijking

### Fed-batch Reactor Model
**Massa balansen**:
```
dC_TAN/dt = (Q_in * C_TAN_in - Q_out * C_TAN + r_urease + r_mineralization - r_emission) / V
dC_ureum/dt = (Q_in * C_ureum_in - Q_out * C_ureum - r_urease) / V
dC_org_N/dt = (Q_in * C_org_N_in - Q_out * C_org_N - r_mineralization) / V
dV/dt = Q_in - Q_out
```

Waarbij:
- Q_in: Dagelijkse mest input (L/dag)
- Q_out: 0 (geen uitstroom in Fed-batch)
- V: Volume mestkelder (L)
- r: Reactiesnelheden (g N/L/dag)

## 📊 Resultaten Interpretatie

### Volume Grafiek
Toont lineaire toename van mestvolume door dagelijkse toevoer. Eindvolume = aantal dieren × dagelijkse productie × simulatiedagen.

### Concentratie Grafieken
- **TAN**: Neemt toe door ureum hydrolyse en mineralisatie, neemt af door emissie
- **Ureum**: Neemt af door enzymatische hydrolyse naar TAN
- **Organische N**: Neemt langzaam af door microbiële mineralisatie

### Totale Hoeveelheden
Absolute hoeveelheden stikstof (kg N) in de mestkelder. Toont effect van volume toename en biochemische transformaties.

### Omgevingsparameters
pH en temperatuur profielen zoals gedefinieerd door de gebruiker. Beïnvloeden reactiesnelheden.

### Reactiesnelheden
- **Urease**: Enzymatische activiteit (mmol/kg/min)
- **Mineralisatie**: Microbiële omzetting (mg N/kg/dag)  
- **Emissie**: NH₃ verlies (g N/dag)

## 📥 Data Export

### CSV Export voor Model 2
De applicatie genereert een CSV bestand met:
- Dag-voor-dag TAN concentraties
- pH en temperatuur profielen
- Volume ontwikkeling
- Alle stikstof componenten

**Gebruik**: Direct importeerbaar in Ammoniak Emissie Model v1.3 voor verdere emissieberekeningen.

### Samenvatting Metrics
- Eindwaarden van alle parameters
- Conversie efficiënties
- Stikstof balans controle
- Gemiddelde omgevingsparameters

## ⚠️ Belangrijke Opmerkingen

### Modelaannames
1. **Ideaal gemengde tank**: Homogene verdeling van alle componenten
2. **Constante dichtheid**: Mest dichtheid blijft 1000 kg/m³
3. **Geen stratificatie**: Geen laagvorming in de mestkelder
4. **Eerste-orde kinetiek**: Voor mineralisatie processen
5. **Michaelis-Menten**: Voor urease activiteit

### Validatie
- Model is gebaseerd op literatuurwaarden
- Parameters zijn representatief voor Nederlandse omstandigheden
- Resultaten moeten worden gevalideerd met veldmetingen

### Beperkingen
- Geen anaerobe processen (denitrificatie, methaanproductie)
- Geen interactie tussen verschillende N-vormen
- Geen seizoensvariatie in mestsamenstelling
- Geen effect van mest-additieven

## 🔧 Troubleshooting

### Numerieke Problemen
- **Instabiliteit**: Verklein tijdstap of verkort simulatieduur
- **Negatieve concentraties**: Controleer input parameters
- **Convergentie problemen**: Pas toleranties aan in ODE solver

### Performance
- **Langzame simulatie**: Vergroot tijdstap (max 1 dag)
- **Memory problemen**: Verkort simulatieduur

### Visualisatie
- **Lege grafieken**: Controleer of simulatie succesvol was
- **Schaal problemen**: Pas y-as bereik handmatig aan

## 📚 Wetenschappelijke Basis

### Belangrijke Referenties
1. Sommer et al. (2006) - Urease activity in livestock manure
2. Petersen et al. (1998) - Ammonia volatilization from manure
3. Ni et al. (1999) - Mechanistic models for ammonia release
4. Arogo et al. (2003) - Mass transfer coefficients
5. Zhang et al. (2005) - Environmental factors affecting urease

### Parameterwaarden
Alle kinetische parameters zijn gebaseerd op peer-reviewed literatuur en aangepast voor Nederlandse omstandigheden.

## 🆘 Support

Voor vragen of problemen:
1. Controleer deze gebruiksaanwijzing
2. Bekijk de broncode voor technische details
3. Valideer resultaten met bekende datasets
4. Rapporteer bugs met specifieke input parameters

## 📈 Toekomstige Ontwikkelingen

### Geplande Verbeteringen
1. **Laagjes model**: Stratificatie in mestkelder
2. **Anaerobe processen**: CH₄ en N₂O productie
3. **Seizoensvariatie**: Temperatuur en mestsamenstelling
4. **Validatie module**: Vergelijking met velddata
5. **Gevoeligheidsanalyse**: Parameter onzekerheid
6. **Batch export**: Meerdere scenario's tegelijk

### Model Integratie
- Koppeling met Model 2 (Ammoniak Emissie)
- Interface met bedrijfsmanagementsystemen
- API voor externe applicaties

---

**Versie**: 1.0  
**Datum**: Juli 2025  
**Auteur**: Manus AI Agent  
**Licentie**: Voor onderzoek en educatieve doeleinden

