# Gestructureerd Literatuuroverzicht - Mestkelders als Fedbatch Reactoren

## Chronologische Ontwikkeling

### Periode 2000-2010: Fundamenten van Mechanistische Modellering
**2002 - De Visscher et al.**
- Baanbrekende mechanistische benadering voor ammoniakemissie
- Focus op ammoniakchemie en transport processen
- Basis voor latere procesmodellen

### Periode 2010-2020: Kinetische en Compartimentele Modellering
**2016 - Zhu et al.**
- Introductie van numerieke ODE methoden (FLUAZ model)
- Differentiaalvergelijkingen voor N-transformaties
- Koppeling experimentele data met wiskundige modellering

**2019 - Hao et al.**
- Michaelis-Menten kinetiek voor urease activiteit
- Concrete kinetische parameters voor varkensmest
- Regressieanalyse voor NH₃ productie voorspelling

**2020 - Karunarathne et al.**
- Compartimenteel proces-gebaseerd model
- Ruimtelijke variatie in mestkelders
- Verbetering over homogene modellen

### Periode 2020-heden: Geïntegreerde en Praktische Modellen
**2022 - Sommer et al.**
- Semi-dynamisch model met meerdere algoritmen
- Praktische toepasbaarheid
- Database van 44 studies

## Thematische Overzichtstabel

| Categorie | Paper | Jaar | ODE Gebruik | Fedbatch Elementen | Validatie |
|-----------|-------|------|-------------|-------------------|-----------|
| **Kinetische Modellering** |
| Enzymatische Kinetiek | Hao et al. | 2019 | Michaelis-Menten | Batch karakteristieken | Experimenteel |
| **Compartimentele Modellering** |
| Ruimtelijke Variatie | Karunarathne et al. | 2020 | Warmte/massa ODE's | Volume verandering | Literatuur |
| **Numerieke Methoden** |
| N-transformaties | Zhu et al. | 2016 | FLUAZ ODE solver | Beperkt | ¹⁵N experimenten |
| **Mechanistische Modellen** |
| Ammoniakemissie | De Visscher et al. | 2002 | Beperkt | Lagune systeem | Micrometeorologisch |
| **Semi-mechanistische Modellen** |
| Geïntegreerd | Sommer et al. | 2022 | Beperkt | Semi-dynamisch | Multi-studie |

## Modelleringsbenadering Evolutie

### Generatie 1: Empirische Modellen (voor 2000)
- Statische emissiefactoren
- Geen mechanistische basis
- Beperkte voorspellende waarde

### Generatie 2: Mechanistische Modellen (2000-2015)
- **De Visscher et al. (2002):** Procesgebaseerde benadering
- Focus op fysische en chemische processen
- Massaoverdracht principes

### Generatie 3: Kinetische en Numerieke Modellen (2015-2020)
- **Zhu et al. (2016):** ODE-gebaseerde numerieke methoden
- **Hao et al. (2019):** Enzymatische kinetiek integratie
- Wiskundige sophisticatie toename

### Generatie 4: Compartimentele en Geïntegreerde Modellen (2020-heden)
- **Karunarathne et al. (2020):** Ruimtelijke heterogeniteit
- **Sommer et al. (2022):** Multi-algoritme integratie
- Praktische toepasbaarheid focus

## Identificatie van Trends

### Toenemende Complexiteit:
1. **Van empirisch naar mechanistisch**
2. **Van homogeen naar heterogeen (compartimenteel)**
3. **Van statisch naar dynamisch**
4. **Van enkelvoudig naar geïntegreerd**

### Wiskundige Sophisticatie:
1. **Introductie van ODE's voor specifieke processen**
2. **Numerieke oplossingsmethoden ontwikkeling**
3. **Gekoppelde systemen van vergelijkingen**
4. **Multi-schaal modellering**

### Praktische Toepasbaarheid:
1. **Van onderzoekstool naar praktijkinstrument**
2. **Gebruiksvriendelijke implementaties**
3. **Database-gedreven parameterisatie**
4. **Validatie met experimentele data**

## Kennislacunes en Onderzoekskansen

### Geïdentificeerde Lacunes:

#### 1. Expliciete Fedbatch Reactor Modellering
- **Huidige status:** Geen papers gevonden die mestkelders expliciet als fedbatch reactoren behandelen
- **Onderzoekskans:** Ontwikkeling van echte fedbatch reactor modellen voor mestkelders

#### 2. Gekoppelde ODE Systemen
- **Huidige status:** Fragmentarische ODE toepassing
- **Onderzoekskans:** Volledige ODE systemen voor alle relevante processen

#### 3. Intermitterende Toevoer Modellering
- **Huidige status:** Beperkte aandacht voor fed-batch karakteristieken
- **Onderzoekskans:** Modellen die rekening houden met intermitterende mesttoevoer

#### 4. Multi-schaal Integratie
- **Huidige status:** Modellen focussen op één schaalniveau
- **Onderzoekskans:** Integratie van moleculaire, reactor en bedrijfsniveau

### Prioritaire Onderzoeksrichtingen:

#### Hoge Prioriteit:
1. **Fedbatch Reactor Formulering:** Expliciete toepassing van fedbatch reactor principes
2. **Kinetiek-Transport Koppeling:** Integratie van Michaelis-Menten kinetiek met massaoverdracht
3. **Experimentele Validatie:** Validatie van ODE modellen met mestkelder experimenten

#### Middelhoge Prioriteit:
4. **Compartimentele ODE Systemen:** Uitbreiding naar volledige ODE formulering
5. **Optimalisatie Studies:** Fed-batch strategieën voor mestbeheer
6. **Multi-component Modellering:** Integratie van C, N, P cycli

#### Lagere Prioriteit:
7. **Stochastische Elementen:** Onzekerheidsanalyse in ODE modellen
8. **Machine Learning Integratie:** Hybride modellen met AI componenten
9. **Klimaateffecten:** Lange-termijn klimaatimpact modellering

## Conclusies Structurering

### Sterke Fundamenten:
- Solide basis in mechanistische modellering (De Visscher et al.)
- Bewezen kinetische benaderingen (Hao et al.)
- Innovatieve compartimentele methoden (Karunarathne et al.)
- Praktische implementaties (Sommer et al.)

### Ontwikkelingspotentieel:
- Grote kans voor fedbatch reactor integratie
- Mogelijkheid voor ODE systeem uitbreiding
- Potentieel voor experimentele validatie
- Ruimte voor praktische optimalisatie

### Wetenschappelijke Impact:
- Bijdrage aan fundamenteel begrip van mestkelders
- Verbetering van ammoniakemissie voorspellingen
- Ondersteuning van beleidsontwikkeling
- Facilitering van technologische innovaties

