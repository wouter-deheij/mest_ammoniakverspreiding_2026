# Literatuuroverzicht: Mestkelders als Fedbatch Reactoren - ODE Modellering van Stikstoftransformaties en Ammoniakemissie

**Auteur:** Manus AI  
**Datum:** 27 juli 2025

## Samenvatting

Dit literatuuroverzicht onderzoekt de wetenschappelijke literatuur waarin mestkelders worden gemodelleerd als fedbatch reactoren met behulp van gewone differentiaalvergelijkingen (ODE's) voor stikstoftransformaties en ammoniakemissie. Door een systematische analyse van relevante publicaties uit de periode 2002-2022 wordt een overzicht gegeven van de ontwikkeling van mechanistische modellen, kinetische benaderingen en numerieke methoden voor het beschrijven van biochemische processen in mestopslag. Het onderzoek toont aan dat hoewel er significante vooruitgang is geboekt in de mechanistische modellering van ammoniakemissie uit mestkelders, er nog geen expliciete toepassing is van fedbatch reactor principes gecombineerd met volledige ODE systemen. De gevonden literatuur biedt echter solide fundamenten voor de ontwikkeling van dergelijke geïntegreerde modellen, met name door de beschikbaarheid van kinetische parameters voor urease activiteit, compartimentele modelleringsbenaaderingen en bewezen numerieke oplossingsmethoden voor differentiaalvergelijkingen.

**Kernwoorden:** mestkelders, fedbatch reactor, ODE modellering, stikstoftransformaties, ammoniakemissie, urease kinetiek, compartimentele modellen

---


## 1. Inleiding

Mestkelders in de intensieve veehouderij fungeren als complexe biochemische reactorsystemen waarin continue transformaties van organische en anorganische stikstofverbindingen plaatsvinden. Deze processen, waaronder ureum hydrolyse, mineralisatie van organische stikstof en ammoniakvolatilisatie, bepalen in belangrijke mate de ammoniakemissie naar de atmosfeer en hebben daarmee directe gevolgen voor de luchtkwaliteit en het milieu [1]. De Nederlandse veehouderij, met haar hoge dichtheid aan varkens- en rundveebedrijven, staat voor de uitdaging om deze emissies te reduceren binnen de kaders van de Regeling ammoniak en veehouderij (RAV) en de daaropvolgende Omgevingsregeling [2].

Traditioneel worden ammoniakemissies uit mestkelders geschat met behulp van statische emissiefactoren die gebaseerd zijn op empirische metingen onder specifieke omstandigheden. Deze benadering heeft echter belangrijke beperkingen omdat zij geen rekening houdt met de dynamische aard van de biochemische processen in mestkelders, de variabiliteit in mestsamenstelling, klimatologische omstandigheden en bedrijfsmanagement praktijken. Bovendien bieden statische factoren weinig inzicht in de onderliggende mechanismen en bieden zij beperkte mogelijkheden voor het ontwikkelen van gerichte mitigatiemaatregelen.

Een meer fundamentele benadering is het beschouwen van mestkelders als biochemische reactoren waarin de stikstoftransformaties kunnen worden beschreven met behulp van kinetische modellen en differentiaalvergelijkingen. Deze benadering biedt de mogelijkheid om de dynamische interacties tussen verschillende processen te modelleren en de effecten van veranderende omstandigheden te voorspellen. Van bijzonder belang is de analogie met fedbatch reactoren, waarbij mestkelders worden gevuld met verse mest (substrate toevoer) en waarbij producten zoals ammoniak kunnen vervluchtigen (product verwijdering), terwijl de reactor volume en samenstelling in de tijd veranderen.

De biochemische processen in mestkelders vertonen inderdaad sterke overeenkomsten met fedbatch reactor systemen. Net als in industriële fedbatch processen vindt er intermitterende toevoer van substraat plaats (verse mest), terwijl de reactorinhoud geleidelijk accumuleert tussen ledigingsmomenten. De belangrijkste biochemische reacties omvatten de enzymatische hydrolyse van ureum door urease, waarbij ureum wordt omgezet in ammoniak en koolstofdioxide, en de langzamere mineralisatie van organische stikstofverbindingen door microbiële activiteit. Deze processen kunnen worden beschreven met Michaelis-Menten kinetiek voor de enzymatische reacties en eerste-orde kinetiek voor de mineralisatieprocessen.

Het doel van dit literatuuroverzicht is het systematisch inventariseren en analyseren van wetenschappelijke publicaties waarin mestkelders worden gemodelleerd als fedbatch reactoren met behulp van gewone differentiaalvergelijkingen voor stikstoftransformaties en ammoniakemissie. Door het identificeren van bestaande modelleringsbenaaderingen, kinetische parameters en numerieke methoden wordt een basis gelegd voor de ontwikkeling van meer geavanceerde en nauwkeurige modellen voor het voorspellen en optimaliseren van ammoniakemissies uit mestkelders.

---


## 2. Methodologie

### 2.1 Zoekstrategie

Voor dit literatuuroverzicht werd een systematische zoekstrategie ontwikkeld om relevante wetenschappelijke publicaties te identificeren waarin mestkelders worden gemodelleerd als fedbatch reactoren met behulp van ODE's. De zoekstrategie omvatte zowel Nederlandse als Engelse zoektermen en werd uitgevoerd in meerdere wetenschappelijke databases en zoekmachines.

De primaire zoektermen omvatten combinaties van termen gerelateerd aan mestopslag ("manure pit", "manure storage", "slurry pit", "mestkelder"), reactor modellering ("fed-batch reactor", "fedbatch reactor", "reactor model"), wiskundige modellering ("ODE", "differential equation", "kinetic model", "mathematical model") en stikstoftransformaties ("nitrogen transformation", "urea hydrolysis", "ammonia emission", "urease activity", "TAN").

Specifieke zoekcombinaties includeerden:
- "manure pit" AND "fed-batch" AND "ODE"
- "manure storage" AND "differential equation"
- "urea hydrolysis" AND "manure" AND "kinetic"
- "nitrogen transformation" AND "manure" AND "mathematical model"
- "urease activity" AND "manure" AND "Michaelis-Menten"

### 2.2 Inclusie- en Exclusiecriteria

**Inclusiecriteria:**
- Wetenschappelijke publicaties die mestkelders of mestopslag behandelen
- Studies met wiskundige modellering waarbij gebruik wordt gemaakt van differentiaalvergelijkingen
- Onderzoek naar stikstoftransformaties in mest met focus op ammoniakemissie
- Papers die fedbatch of batch reactor benaderingen toepassen
- Studies met kinetische modellen voor enzymatische of microbiële processen

**Exclusiecriteria:**
- Zuiver empirische studies zonder mechanistische modellering
- Studies die zich alleen richten op mestbehandeling na opslag
- Papers zonder focus op stikstof- of ammoniakprocessen
- Zuiver theoretische studies zonder mestcontext
- Studies ouder dan 1990, tenzij van baanbrekende betekenis

### 2.3 Databronnen

De literatuursearch werd uitgevoerd in de volgende databronnen:
- Google Scholar voor brede wetenschappelijke literatuur
- PubMed/MEDLINE voor biomedische en biochemische studies
- Wetenschappelijke zoekmachines voor landbouw- en milieuonderzoek
- Specifieke Nederlandse bronnen voor nationaal onderzoek

### 2.4 Selectie en Analyse

De gevonden publicaties werden eerst gescreend op basis van titel en abstract, gevolgd door een volledige tekstanalyse van relevante papers. Voor elke geselecteerde publicatie werd een gedetailleerde analyse uitgevoerd van de gebruikte modelleringsbenadering, wiskundige formulering, kinetische parameters en validatiemethoden. De papers werden vervolgens gecategoriseerd naar type modellering en chronologisch geordend om trends en ontwikkelingen te identificeren.

---


## 3. Resultaten

### 3.1 Overzicht van Gevonden Literatuur

De systematische literatuursearch resulteerde in de identificatie van vijf hoofdpublicaties die direct relevant zijn voor de modellering van mestkelders met behulp van ODE's en mechanistische benaderingen. Deze publicaties, gepubliceerd tussen 2002 en 2022, vertegenwoordigen verschillende benaderingen van wiskundige modellering van stikstoftransformaties en ammoniakemissie uit mestopslag. Hoewel geen van de gevonden studies expliciet mestkelders als fedbatch reactoren modelleert, bieden zij belangrijke bouwstenen voor de ontwikkeling van dergelijke modellen.

### 3.2 Chronologische Ontwikkeling van Modelleringsbenaaderingen

#### 3.2.1 Fundamenten van Mechanistische Modellering (2002)

De studie van De Visscher et al. [5] uit 2002 vormt een mijlpaal in de mechanistische modellering van ammoniakemissie uit mestopslag. Deze baanbrekende publicatie introduceerde een procesgebaseerd model voor ammoniakemissie uit anaerobe varkenslagunes, waarbij gebruik werd gemaakt van algemeen beschikbare parameters zoals effluent concentratie, watertemperatuur, windsnelheid en pH.

> "A process model was developed to use commonly available measurements, including effluent concentration, water temperature, wind speed, and effluent pH. The developed model simulated emissions, as measured by micrometeorological techniques, with an accuracy that explains 70% of the variability of the data using average daily emissions" [5].

Het model van De Visscher et al. focuste op de mechanismen van ammoniakchemie en -transport aan het vloeistof-gas grensvlak. Hoewel het model geen expliciete ODE formulering bevatte, legde het de fundamenten voor latere mechanistische benaderingen door het incorporeren van fysische en chemische processen in plaats van het vertrouwen op zuiver empirische relaties. Het model toonde aan dat mechanistische benaderingen vergelijkbare nauwkeurigheid kunnen bereiken als statistische modellen, maar met een meer gelijkmatige verdeling van afwijkingen tussen model en metingen.

#### 3.2.2 Numerieke ODE Methoden voor Stikstoftransformaties (2016)

Een belangrijke vooruitgang in de toepassing van differentiaalvergelijkingen voor stikstoftransformaties werd gerealiseerd door Zhu et al. [4] in 2016. Hun studie introduceerde het FLUAZ numerieke model voor het berekenen van bruto stikstoftransformatiesnelheden uit experimentele ¹⁵N trace data.

> "The numerical model FLUAZ was used to calculate the gross nitrogen transformation rates from the ¹⁵N trace results. This model combines a numerical method to solve the differential system given by the N and ¹⁵N mass equations and a non-linear fitting program" [4].

Het FLUAZ model vertegenwoordigt een significante technologische vooruitgang door het expliciet gebruik van differentiaalvergelijkingen voor het beschrijven van stikstoftransformaties. Het model lost numeriek een systeem van gekoppelde differentiaalvergelijkingen op die de massabalansen van verschillende stikstofpools beschrijven. Deze benadering toont de haalbaarheid aan van ODE-gebaseerde modellering voor complexe biogeochemische processen in mestgerelateerde systemen.

De methodologie van Zhu et al. demonstreert hoe experimentele isotoop data kunnen worden gekoppeld aan wiskundige modellen om kinetische parameters te schatten. Dit is van bijzonder belang voor de ontwikkeling van fedbatch reactor modellen, omdat het een gevalideerde methode biedt voor het bepalen van transformatiesnelheden die essentieel zijn voor nauwkeurige ODE formulering.

#### 3.2.3 Kinetische Modellering van Urease Activiteit (2019)

De studie van Hao et al. [1] uit 2019 bracht een doorbraak in de kinetische karakterisering van urease activiteit in varkensmest. Deze publicatie is van bijzonder belang omdat het concrete kinetische parameters levert die direct kunnen worden geïmplementeerd in ODE-gebaseerde fedbatch reactor modellen.

> "The enzymatic reactions of urease can be described by Michaelis–Menten kinetics according to Equation (3): V = Vmax[S]/(K'm + [S]), where V is the rate of the enzymatic reaction, [S] is the substrate concentration, Vmax is the maximum rate of the enzymatic reaction, and K'm is the apparent Michaelis constant" [1].

De experimenteel bepaalde parameters voor varkensmest waren Vmax = 26.9 ± 1.2 mmol·[urea]·kg⁻¹·min⁻¹ en K'm = 99.7 ± 3.5 mmol·[urea]·l⁻¹. Deze waarden bieden een solide basis voor het modelleren van ureum hydrolyse in fedbatch reactor systemen, waarbij de Michaelis-Menten vergelijking direct kan worden geïntegreerd in een ODE systeem dat de substraat- en productconcentraties in de tijd beschrijft.

De studie toonde ook aan dat urease activiteit significant wordt beïnvloed door temperatuur, pH en mengsnelheid, met optimale activiteit bij 35°C, pH 6.71 en 821.83 rpm roeren. Deze bevindingen zijn cruciaal voor het ontwikkelen van realistische fedbatch modellen die rekening houden met variërende omstandigheden in mestkelders.

Bijzonder relevant is de regressieanalyse die werd uitgevoerd op de ureum hydrolyse en NH₃ productie processen gedurende 96 uur. Deze langetermijn kinetische data bieden inzicht in de temporele dynamiek van stikstoftransformaties en kunnen worden gebruikt voor het valideren van ODE modellen die de accumulatie van TAN (Total Ammoniacal Nitrogen) en de daaropvolgende ammoniakvolatilisatie beschrijven.

#### 3.2.4 Compartimentele Proces-gebaseerde Modellering (2020)

De publicatie van Karunarathne et al. [3] uit 2020 introduceerde een innovatieve compartimentele benadering voor het modelleren van ammoniakemissie uit opgeslagen vloeibare rundermest. Deze studie vertegenwoordigt een belangrijke vooruitgang richting meer realistische modellering van mestkelders door het expliciet adresseren van ruimtelijke heterogeniteit.

> "This study developed a compartmental process-based model (PBM) as an alternative approach to estimate ammonia emission from liquid dairy manure during storage to improve the accuracy of quantification tools for nitrogen cycling at the farm level compared to the currently used non-compartmental PBM" [3].

Het compartimentele model verdeelt de opgeslagen mest in meerdere verticale lagen, elk met eigen temperatuur- en substraatconcentratie karakteristieken. Deze benadering faciliteert de ruimtelijke berekening van temperatuur en substraatconcentraties, wat een significante verbetering vormt ten opzichte van homogene modellen die de gehele mestopslag als een materiaal met uniforme eigenschappen beschouwen.

Het model incorporeert verschillende subroutines voor opslaggrootte berekening, mestvolume en diepte veranderingen, TAN concentratie dynamiek en ammoniakvolatilisatie. Van bijzonder belang voor fedbatch reactor modellering is de expliciete behandeling van volume veranderingen in de tijd, wat een kernkenmerk is van fed-batch processen.

> "The models used similar equations and processes from the well-established principles of heat and mass transfer and pertinent known biogeochemical processes for the production and emission of ammonia" [3].

Het compartimentele model toonde superieure prestaties vergeleken met non-compartimentele benaderingen, met 28% lagere ammoniakemissie voorspellingen tijdens koude perioden en 34% lagere voorspellingen tijdens warme perioden. Deze resultaten onderstrepen het belang van ruimtelijke heterogeniteit in mestkelder modellering en suggereren dat compartimentele ODE systemen noodzakelijk zijn voor nauwkeurige voorspellingen.

#### 3.2.5 Geïntegreerde Semi-dynamische Modellering (2022)

De meest recente ontwikkeling in mestkelder modellering wordt vertegenwoordigd door de studie van Sommer et al. [2] uit 2022, die een semi-dynamisch model ontwikkelde dat verschillende bekende algoritmen combineert voor het berekenen van ammoniakemissie uit opgeslagen vloeibare mest.

> "We propose, parameterize and test a simple model to calculate emission rates which incorporates effects of temperature, pH, total ammoniacal nitrogen (TAN) concentration, exposed storage area, and storage cover. This is the first time that several known algorithms were combined in this semi-dynamic user-friendly model concept" [2].

Het model van Sommer et al. is gebaseerd op massaoverdracht principes en gebruikt de kernvergelijking: FNH₃,unc = K(u) × (CNH₃,s - CNH₃,a), waarbij FNH₃,unc de NH₃ flux van onbedekte opslag vertegenwoordigt, K(u) de massaoverdrachtscoëfficiënt is, en CNH₃,s en CNH₃,a respectievelijk de NH₃ concentraties aan het oppervlak en in de omgevingslucht zijn.

Hoewel dit model niet expliciet gebruik maakt van ODE's, vertegenwoordigt het een belangrijke stap richting praktische implementatie van mechanistische modellen. Het model werd geparameteriseerd met data uit 44 studies en toont vergelijkbare nauwkeurigheid als standaard methoden, maar met het voordeel dat het geen schatting van TAN flow door de opslag vereist.

### 3.3 Thematische Analyse van Modelleringsbenaaderingen

#### 3.3.1 Kinetische Mode
(Content truncated due to size limit. Use line ranges to read in chunks)