# Literatuurstudie: pH-optimum van urease in mest

Opgesteld 9 december 2026 voor StalEmissies2026 (React-app). Aanleiding: de review van de wiskunde en de modellen (docs/05, §3.8 en §8.6) en de invoering van een pH-optimum per diersoort in `kelder.ts` (commit `53dbfa1`).

## Samenvatting

- **Varkens:** het optimum ligt rond **pH 7**. Er zijn twee onafhankelijke metingen (Dai & Karring 2014; Hao et al. 2019). Boven pH 7 valt de activiteit snel weg, onder pH 7 langzaam.
- **Rundvee:** het optimum ligt **tussen pH 7 en 8**. Dai & Karring (2014) schrijven in de samenvatting "dichter bij 8", in de figuurtekst "tussen 7 en 8". Muck (1982) vond volgens een review een vlak optimum tussen **pH 6,8 en 7,6**. Moraes et al. (2017) vonden in melkveemest alleen een pH-effect tussen pH 6 en 8, en dan alleen bij één ureumconcentratie.
- **Vorm van de curve:**
  - De pH-curve voor rundvee is breed en vlak.
  - De curve voor varkens is asymmetrisch: steil aan de basische kant.
  - De Gauss-curve in de code (symmetrisch, σ = 0,8) volgt geen van beide goed.
- **Gevolg voor het model: verwaarloosbaar.**
  - In de kelder is ureum vrijwel direct omgezet. De hydrolysesnelheid beperkt dus niets, en een ander pH-optimum verandert de emissie met minder dan 0,01 % (docs/05 §8.6).
  - Ook Moraes et al. (2017) vinden dat ureum binnen enkele uren na menging met feces is gehydrolyseerd.
- **Advies.**
  - Houd het optimum per diersoort, maar zet rundvee op **7,5** in plaats van 8,0. Dat is het midden van "tussen 7 en 8" (Dai & Karring) en 6,8–7,6 (Muck).
  - Verbreed de curve voor rundvee.
  - De Vmax van rundvee is gemeten bij 25 °C, terwijl de code die als 20 °C-waarde gebruikt. Corrigeer dat in de documentatie (zie §4).
  - Geen van deze punten vraagt een herkalibratie.

---

## 1. Wat de code doet

In `app/src/core/models/kelder.ts`, functie `transformRates`, gebruikt door de kelder en de opslag buiten:

```
v = Vmax · [U] / (Km + [U]) · f_pH(pH) · f_T(T)
f_pH(pH) = exp(−½ · ((pH − pH_opt) / 0,8)²)
```

| Diersoort | Vmax [mmol ureum/kg/min] | Km [mmol/L] | pH_opt (sinds 53dbfa1) | Herkomst |
|---|---|---|---|---|
| Rundvee (standaard) | 0,8 | 15 | 8,0 | Dai & Karring 2014 |
| Varkens | 25 | 80 | 7,0 | Hao et al. 2019 (Vmax en Km); Dai & Karring 2014 en Hao 2019 (pH) |
| Kleinvee, paarden | als rundvee | als rundvee | 8,0 | aanname (herbivoren) |
| Pluimvee | als rundvee | als rundvee | 7,0 | geen bron |

De urease op de vloer (`vloer.ts`) heeft **geen** pH-term. Daar bepalen de laagdikte en E_a de hydrolyse; beide zijn gekalibreerd.

## 2. Bronnen

### 2.1 Dai & Karring (2014): varkens- en rundveefeces

*PLOS ONE* 9(11):e110402, open access.

- **Methode.**
  - Verse feces, 0,2 M ureum, 25 °C, 300 rpm, 5 minuten reactietijd.
  - pH 5, 6, 7, 8 en 9 in buffers van 40 mM: citraat/fosfaat (pH 5), fosfaat (pH 6–8), HEPES (pH 9).
- **Optimum.**
  - Varkensfeces: ongeveer pH 7.
  - Rundveefeces: tussen pH 7 en 8 volgens de figuurtekst; "closer to pH 8" volgens de samenvatting.
  - De auteurs verklaren het verschil met andere ureolytische bacteriesoorten in de feces van de twee diersoorten.
- **Vorm van de curve.** Volgens een (niet letterlijk gecontroleerde) weergave van hun figuur 4 is de activiteit van rundveefeces over pH 5–9 vrijwel vlak: ongeveer 59–70 % van het varkensmaximum. Die van varkensfeces is ongeveer 73–100 %. Controleer dit in figuur 4B voordat het getal ergens anders wordt gebruikt.
- **Kinetiek bij 25 °C:**

  | | Vmax [mmol ureum/kg/min] | Km [mmol/L] |
  |---|---|---|
  | Varkensfeces | 2,06 ± 0,08 | 32,6 ± 5,7 |
  | Rundveefeces | 0,80 ± 0,04 | 15,4 ± 2,9 |

- **Natuurlijke pH:**

  | | Feces | Urine | Verse mest |
  |---|---|---|---|
  | Varken | 6,89 | 7,69 | 7,05 |
  | Rund | 7,02 | 8,55 | 7,87 |

  Na menging stijgt de pH snel en daalt daarna weer.

### 2.2 Hao et al. (2019): varkensfeces en -drijfmest

*Sustainability* 11(22):6396, open access.

- **Methode.** Verse varkensfeces bij pH 5, 6, 7, 8 en 9. De pH-reeks is gemeten bij 25 °C. Daarnaast een response-surface-analyse (Design-Expert) op temperatuur, pH en roersnelheid.
- **Snelheid van TAN-vorming in de eerste 5 minuten** [mM/min]:

  | pH | 5 | 6 | 7 | 8 | 9 |
  |---|---|---|---|---|---|
  | Snelheid | 7,7 | 27,0 | **35,0** | 6,0 | 2,2 |
  | Relatief | 0,22 | 0,77 | 1 | 0,17 | 0,06 |

- **Twee optima.** De auteurs noemen pH 7,0 als optimum in de eerste fase, in lijn met Dewes en Dai & Karring. De response-surface-analyse geeft **pH 6,71** (bij 35 °C en 822 rpm). Over 8 uur gerekend was de cumulatieve TAN-productie het hoogst bij pH 6, omdat de pH tijdens de proef naar ~8,6–8,9 oploopt.
- **Vorm.** Asymmetrisch. Een Gauss-curve door de punten bij pH 6 en 8 geeft σ ≈ 1,4 aan de zure kant en σ ≈ 0,5 aan de basische kant. De σ = 0,8 in de code ligt daartussen.
- **Kinetiek.** Vmax 26,9 mmol/kg/min en Km 99,7 mmol/L. Dit is vrijwel zeker de herkomst van 25/80 in de code.

### 2.3 Muck (1982): rundveefeces

*J. Dairy Sci.* 65:2157–2163, niet open access; hier via een review van ureolytische bacteriën bij herkauwers en eenmagigen (PMC6077136, tabel 2).

- Optimum tussen **pH 6,8 en 7,6**. Aan weerszijden neemt de activiteit lineair af met de pH.
- Het origineel is niet ingezien. De review kon ook niet volledig worden gelezen (de pagina gaf een browsercontrole), dus de getallen komen uit de zoekresultaten van de tabel.

### 2.4 Moraes et al. (2017): melkveemest

*J. Dairy Sci.* 100(3):2388–2394, "Short communication: Urea hydrolysis in dairy cattle manure under different temperature, urea, and pH conditions".

- **Opzet.** Verse feces met kunstmatige urine bij 15 en 35 °C, drie ureumconcentraties (500, 1000 en 1500 mg ureum-N/dL) en drie pH-niveaus.
- **Resultaat.**
  - Temperatuur had een duidelijk effect.
  - pH had alleen een effect (pH 6 tegen pH 8) bij de middelste ureumconcentratie, met een interactie pH × ureum.
  - Ureum was binnen enkele uren na menging vrijwel volledig gehydrolyseerd.
- **Betekenis.** In echte rundveemest is de pH-gevoeligheid van de hydrolyse klein in het bereik pH 6–8. Dat past bij de vlakke curve van Dai & Karring.

### 2.5 Pensurease en zuiver urease (achtergrond)

- **Pensurease (rund).** Optimum pH 7–9 bij 49 °C (Pearson & Smith 1943, via de review in §2.3). Een studie uit 1976 aan bacteriële pensurease vond het maximum tussen pH 7 en 8,5.
- **Zuiver plantenurease (jack bean).** Optimum rond pH 7–7,5. De pH beïnvloedt zowel Km als Vmax via drie protonatietoestanden van het enzym (Fidaleo & Lavecchia 2003; Krajewska et al. 2012). Het actieve centrum is bij bacteriële en plantenurease vrijwel gelijk (Krajewska 2009).
- **Bacteriële urease.** *Sporosarcina pasteurii*: maximum bij pH 8 (Stocks-Fischer et al. 1999, via Lauchnor et al. 2015).
- **Bodemurease.** De standaardbepaling (Tabatabai & Bremner 1972) gebruikt pH 9, maar dat is een bepalingsconditie en geen algemeen optimum.

## 3. Overzicht

| Bron | Materiaal | pH-bereik getest | Optimum | Vorm |
|---|---|---|---|---|
| Dai & Karring 2014 | varkensfeces | 5–9 | ≈ 7 | matig breed |
| Hao et al. 2019 | varkensfeces | 5–9 | 7,0 (5 min); 6,71 (RSM) | asymmetrisch, steil boven 7 |
| Dai & Karring 2014 | rundveefeces | 5–9 | 7–8 ("dichter bij 8") | vlak |
| Muck 1982 (via review) | rundveefeces | – | 6,8–7,6 | plateau, lineaire afname |
| Moraes et al. 2017 | melkveemest | 3 niveaus, 6–8 | – | pH-effect klein |
| Pensurease (diverse) | pensvocht | – | 7–9 | – |
| Jack bean | zuiver enzym | 4–9 | 7–7,5 | – |

**Conclusie per diersoort:**

| Diersoort | Optimum | Toelichting |
|---|---|---|
| Varkens | 7,0 | goed onderbouwd, twee onafhankelijke metingen |
| Rundvee | 7,5 | midden van de twee bronnen; 8,0 is de bovenkant |
| Kleinvee, paarden | geen eigen bron | rundvee volgen is een redelijke aanname (herbivoren, vergelijkbare darmflora) |
| Pluimvee | geen bron gevonden | 7,0 blijft een aanname |

## 4. Gevolgen voor het model

1. **Effect op de emissie: verwaarloosbaar.**
   - Kelderureum is gemiddeld 0,0007 g N/kg tegen 2,9 g N/kg TAN (melkvee, keten).
   - Een andere pH-factor verandert de emissie met minder dan 0,01 % (docs/05 §8.6). Dat geldt voor elk optimum tussen 6,8 en 8.
   - Moraes et al. (2017) bevestigen dat de hydrolyse na menging binnen uren rond is.
2. **Optimum rundvee.** 8,0 is aan de hoge kant. 7,5 sluit beter aan bij Muck en bij "tussen 7 en 8".
3. **Breedte.** Een symmetrische Gauss met σ = 0,8 is te smal voor rundvee: rond het optimum ±2 pH-eenheden geeft die 4 % van het maximum, waar de metingen een vlak verloop laten zien. Voor varkens is σ = 0,8 een compromis tussen de steile basische kant (σ ≈ 0,5) en de vlakke zure kant (σ ≈ 1,4). Mogelijke vereenvoudiging: σ = 1,5 voor rundvee, of een plateau tussen 6,8 en 7,6 zoals bij Muck.
4. **Referentietemperatuur Vmax.**
   - Dai & Karring maten bij 25 °C. De code noemt Vmax "bij 20 °C en optimale pH".
   - Met E_a = 50 kJ/mol is de activiteit bij 20 °C ongeveer 0,71 × de waarde bij 25 °C.
   - Ook de pH bij de kinetiekmeting is niet het optimum (ongebufferde verse feces, pH ≈ 7).
   - Beide punten hebben om dezelfde reden als in punt 1 geen merkbaar effect, maar de documentatie in `kelder.ts` klopt zo niet.
5. **Vloer.**
   - Daar loopt de pH van een urineplas op van ~7 naar ~9 (Snoek et al. 2016), en daar is de hydrolyse wél bepalend.
   - De vloer heeft geen pH-term op urease. Met een optimum van 7,5 en σ = 0,8 zou de activiteit bij pH 9 tot 17 % zakken; met de vlakke rundveecurve veel minder.
   - Een pH-term toevoegen is een modelwijziging die een herkalibratie van de laagdikte en E_a vraagt. Gezien de vlakke curve voor rundvee is het voordeel waarschijnlijk klein. Niet aanbevolen zonder metingen van de vloer-urease bij verschillende pH.

## 5. Advies

| Nr | Advies | Effect | Herkalibratie |
|---|---|---|---|
| U1 | Optimum rundvee (en kleinvee/paarden) 8,0 → 7,5 | < 0,01 % | nee |
| U2 | σ voor rundvee 0,8 → 1,5 (vlakke curve) | < 0,01 % | nee |
| U3 | Documentatie Vmax: gemeten bij 25 °C en natuurlijke pH; eventueel Vmax_20 = 0,57 en Vmax varkens analoog omrekenen | < 0,01 % | nee |
| U4 | Geen pH-term op de vloer zonder metingen | – | – |

**Doorgevoerd (9 december 2026):**

| Advies | Uitvoering |
|---|---|
| U1 | Rundvee (en kleinvee/paarden) optimum 7,5 |
| U2 | Nieuwe parameter `urease_pHsigma`: rundvee 1,5; varkens en pluimvee 0,8 |
| U3 | Vmax nu bij 20 °C en optimale pH. Rundvee: 0,80 · 0,709 / 0,946 = **0,60**. De pH-factor 0,946 hoort bij pH 7,0 met de nieuwe curve. Varkens: 26,9 · 0,709 = **19** (was 25). Km ongewijzigd. |

Effect in de keten: elke diersoort verandert minder dan 0,001 % (melkvee −0,00007 %). De kalibratiedoelen zijn ongewijzigd.

## Bronnen

- Dai, X. & Karring, H. (2014). A determination and comparison of urease activity in feces and fresh manure from pig and cattle in relation to ammonia production and pH changes. *PLOS ONE* 9(11):e110402. [PMC4232307](https://pmc.ncbi.nlm.nih.gov/articles/PMC4232307/)
- Hao, C., Pan, Y., Zhang, Z. & Zeng, Y. (2019). Kinetic determination of urease activity in fresh pig feces and slurry and the effect on ammonia production at different conditions. *Sustainability* 11(22):6396. [mdpi.com](https://www.mdpi.com/2071-1050/11/22/6396)
- Muck, R.E. (1982). Urease activity in bovine feces. *J. Dairy Sci.* 65:2157–2163. Niet ingezien; via de review [PMC6077136](https://pmc.ncbi.nlm.nih.gov/articles/PMC6077136/) ([tabel](https://pmc.ncbi.nlm.nih.gov/articles/PMC6077136/table/t0010)).
- Moraes, L.E., Burgos, S.A., DePeters, E.J., Zhang, R. & Fadel, J.G. (2017). Short communication: Urea hydrolysis in dairy cattle manure under different temperature, urea, and pH conditions. *J. Dairy Sci.* 100(3):2388–2394. [PubMed-record](https://pesquisa.bvsalud.org/sms/resource/pt/mdl-28088412)
- Fidaleo, M. & Lavecchia, R. (2003). Kinetic study of enzymatic urea hydrolysis in the pH range 4–9. *Chem. Biochem. Eng. Q.* 17(4):311–318. [core.ac.uk](https://core.ac.uk/download/54275256.pdf)
- Krajewska, B. (2009). Ureases I. Functional, catalytic and kinetic properties: a review. *J. Mol. Catal. B: Enzym.* 59:9–21. doi:10.1016/j.molcatb.2009.01.003 ([record](https://ouci.dntb.gov.ua/works/4VEYnLW7))
- Krajewska, B. et al. (2012). *J. Biol. Inorg. Chem.* [springer](https://link.springer.com/article/10.1007/s00775-012-0926-8)
- Lauchnor, E.G. et al. (2015). *J. Appl. Microbiol.* (urease van *S. pasteurii*, maximum bij pH 8, naar Stocks-Fischer et al. 1999). [pdf](https://math.montana.edu/parker/projects/documents/Lauchnor_et_al-2015-Journal_of_Applied_Microbiology.pdf)
- Tabatabai, M.A. & Bremner, J.M. (1972). Assay of urease activity in soils. *Soil Biol. Biochem.* 4:479–487. [scribd](https://www.scribd.com/document/241177704/Assay-of-Urease-Activity-in-Soils)
- Snoek, D.J.W. et al. (2016). Dynamic behavior of pH in fresh urine puddles of dairy cows. [research.wur.nl](https://research.wur.nl/en/publications/dynamic-behavior-of-ph-in-fresh-urine-puddles-of-dairy-cows/)
