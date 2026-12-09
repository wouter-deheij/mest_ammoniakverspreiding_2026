# Literatuur Bevindingen - Mestkelders als Fedbatch Reactoren

## Paper 1: Kinetic Determination of Urease Activity in Fresh Pig Feces and Slurry (2019)

**Auteurs:** Chaozhi Hao, Yuepeng Pan, Zhongyi Zhang, Yang Zeng  
**Journal:** Sustainability, 11(22), 6396  
**DOI:** https://doi.org/10.3390/su11226396  
**Jaar:** 2019

### Belangrijke Bevindingen:

#### Michaelis-Menten Kinetiek voor Urease:
- **Vergelijking gebruikt:** V = Vmax[S]/(K'm + [S])
- **Parameters voor varkensmest:**
  - Vmax = 26.9 ± 1.2 mmol·[urea]·kg⁻¹·min⁻¹
  - K'm = 99.7 ± 3.5 mmol·[urea]·l⁻¹

#### Experimentele Bevindingen:
- Urease activiteit bepaald via Lineweaver-Burk plot: 1/V = K'm/Vmax[S] + 1/Vmax
- Optimale urease activiteit bij 35°C, pH 6.71, en 821.83 rpm roeren
- Hydrolyse van ureum en NH₄⁺ productie gemeten gedurende 96 uur

#### Relevantie voor Fedbatch Modellering:
- Studie biedt kinetische parameters voor ureum hydrolyse in varkensmest
- Michaelis-Menten kinetiek kan geïntegreerd worden in ODE-modellen
- Temperatuur, pH en menging beïnvloeden urease activiteit significant

#### Modelleringspotentieel:
- Regressieanalyse uitgevoerd op ureum hydrolyse en NH₃ productie
- Theoretische basis voor voorspellingsmodellen van NH₃ emissie
- Kinetische parameters kunnen gebruikt worden in fedbatch reactor modellen

### Keywords:
ammonia, pig feces, urease activity, temperature, pH, mixing rate

---


## Paper 2: Model for calculating ammonia emission from stored animal liquid manure (2022)

**Auteurs:** Sven G. Sommer, Gosho D. Hofmann, Johannes Laubach, Tony J. van der Weerden, April B. Leytem, Andreas Pacholski  
**Journal:** Biosystems Engineering, Volume 223, Pages 41-55  
**DOI:** https://doi.org/10.1016/j.biosystemseng.2022.08.016  
**Jaar:** 2022

### Belangrijke Bevindingen:

#### Model Concept:
- **Semi-dynamisch model** dat verschillende bekende algoritmen combineert
- Eerste keer dat meerdere algoritmen gecombineerd werden in gebruiksvriendelijk model