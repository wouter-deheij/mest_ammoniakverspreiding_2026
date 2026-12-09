# Literatuur Analyse - Mestkelders als Fedbatch Reactoren

## Relevantie Beoordeling

### Hoog Relevante Papers (Direct gerelateerd aan ODE/Fedbatch modellering):

#### 1. Hao et al. (2019) - Urease Kinetiek
**Relevantie Score: 9/10**
- **Directe ODE toepassing:** Michaelis-Menten kinetiek voor urease activiteit
- **Fedbatch potentieel:** Kinetische parameters kunnen geïntegreerd worden in fedbatch modellen
- **Experimentele basis:** Concrete parameters voor varkensmest (Vmax, K'm)
- **Modelleringsbijdrage:** Regressieanalyse voor NH₃ productie voorspelling

#### 2. Karunarathne et al. (2020) - Compartimenteel Model
**Relevantie Score: 8/10**
- **Proces-gebaseerde benadering:** Compartimenteel model met ruimtelijke variatie
- **ODE elementen:** Warmte- en massaoverdracht vergelijkingen
- **Fedbatch aspecten:** Mestvolume/diepte verandering, materiaalbalans
- **Innovatief:** Verbetering over non-compartimentele modellen

#### 3. Zhu et al. (2016) - FLUAZ Numeriek Model
**Relevantie Score: 7/10**
- **Directe ODE gebruik:** Numerieke methode voor differentiaalvergelijkingen
- **N-transformaties:** N en ¹⁵N massavergelijkingen
- **Methodologisch:** Toont gebruik van ODE's voor N-cyclus modellering
- **Technisch:** Non-lineaire fitting met differentiaal systemen

### Matig Relevante Papers (Gerelateerd aan procesmodellering):

#### 4. Sommer et al. (2022) - Semi-dynamisch Model
**Relevantie Score: 6/10**
- **Semi-dynamisch:** Combineert verschillende algoritmen
- **Massaoverdracht:** Mechanistische elementen aanwezig
- **Beperkte ODE:** Meer empirisch dan ODE-gebaseerd
- **Praktisch:** Gebruiksvriendelijk model voor praktijktoepassing

#### 5. De Visscher et al. (2002) - Mechanistisch Model
**Relevantie Score: 7/10**
- **Historisch belangrijk:** Baanbrekende mechanistische benadering
- **Procesmodel:** Focus op ammoniakchemie en transport
- **Basis voor anderen:** Veel geciteerd in latere studies
- **Beperkte ODE:** Meer focus op massaoverdracht dan ODE's

## Thematische Categorisering

### Categorie A: Kinetische Modellering
- **Hao et al. (2019):** Michaelis-Menten kinetiek voor urease
- **Focus:** Enzymatische reacties, substraat-product relaties
- **ODE toepassing:** Directe implementatie van kinetische vergelijkingen

### Categorie B: Compartimentele/Ruimtelijke Modellering
- **Karunarathne et al. (2020):** Compartimenteel proces-gebaseerd model
- **Focus:** Ruimtelijke variatie, warmte- en massaoverdracht
- **ODE toepassing:** Gekoppelde differentiaalvergelijkingen voor verschillende compartimenten

### Categorie C: Numerieke/Wiskundige Methoden
- **Zhu et al. (2016):** FLUAZ numeriek model
- **Focus:** Oplossingsmethoden voor complexe ODE systemen
- **ODE toepassing:** Numerieke integratie van N-transformatie vergelijkingen

### Categorie D: Empirische/Semi-mechanistische Modellen
- **Sommer et al. (2022):** Semi-dynamisch model
- **De Visscher et al. (2002):** Mechanistisch procesmodel
- **Focus:** Praktische toepasbaarheid, empirische relaties
- **ODE toepassing:** Beperkt, meer focus op massaoverdracht

## Identificatie van Kennislacunes

### Ontbrekende Elementen:
1. **Echte Fedbatch Reactor Studies:** Geen papers gevonden die mestkelders expliciet als fedbatch reactoren modelleren
2. **Gekoppelde ODE Systemen:** Beperkte voorbeelden van volledige ODE systemen voor mestkelders
3. **Intermitterende Toevoer:** Weinig aandacht voor fed-batch karakteristieken (intermitterende mesttoevoer)
4. **Validatie Studies:** Beperkte experimentele validatie van ODE modellen

### Mogelijke Onderzoeksrichtingen:
1. **Integratie van Kinetiek:** Combineren van Michaelis-Menten kinetiek met fedbatch reactor principes
2. **Compartimentele ODE Systemen:** Uitbreiden van compartimentele modellen met volledige ODE formulering
3. **Fed-batch Optimalisatie:** Ontwikkelen van modellen die rekening houden met intermitterende mesttoevoer

## Conclusies Analyse Fase

### Sterke Punten Gevonden Literatuur:
- Solide basis in kinetische modellering (Michaelis-Menten)
- Innovatieve compartimentele benaderingen
- Bewezen numerieke methoden voor ODE oplossing
- Historische ontwikkeling van mechanistische modellen

### Beperkingen:
- Geen expliciete fedbatch reactor modellering van mestkelders
- Beperkte integratie van verschillende modelleringsbenaaderingen
- Weinig aandacht voor fed-batch specifieke karakteristieken

### Aanbevelingen voor Verder Onderzoek:
- Ontwikkeling van geïntegreerde ODE modellen die kinetiek, transport en fedbatch principes combineren
- Experimentele validatie van ODE-gebaseerde mestkelder modellen
- Onderzoek naar optimale fed-batch strategieën voor mestbeheer

