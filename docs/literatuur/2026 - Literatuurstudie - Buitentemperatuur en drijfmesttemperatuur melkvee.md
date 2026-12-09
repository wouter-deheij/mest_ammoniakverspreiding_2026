# Buitentemperatuur en temperatuur van drijfmest bij melkvee

*Literatuurstudie voor StalEmissies2026, 6 december 2026.*

## Vraag

Hoe hangt de temperatuur van drijfmest in de kelder onder een melkveestal af van de buitentemperatuur? Hoe goed beschrijft het klimaatmodel van de app (`app/src/core/models/climate.ts`) dat verband?

Waarom dit ertoe doet:

- De keldertemperatuur stuurt de NH₃-emissie uit de kelder via het Henry-evenwicht, de pKa en de ureumhydrolyse. Aarnink & Elzing (1998) vonden **+6,8 % NH₃ per °C** mesttemperatuur.
- Het model start nu op 1 september en rekent 180 dagen, de stalperiode. De begintemperatuur van de mest telt dan zwaar mee.

## Kernconclusies

1. **De kelder volgt het seizoen gedempt en vertraagd.** In drie niet-gekoelde Nederlandse melkveekelders lag de mesttemperatuur van ~9–12 °C in februari–maart tot ~17–18 °C half september. De best passende jaarcosinus door 23 metingen:
   - gemiddelde 13,6 °C;
   - amplitude 3,2 °C;
   - maximum rond 30 augustus, minimum rond 28 februari;
   - restfout 1,1 °C.

   Buiten is de amplitude ~7,5 °C (KNMI-normaal 3 → 18 °C). De demping is dus ~0,4 en de vertraging ~1,5 maand.
2. **De bodem houdt de winter op peil.** In december–maart is het buiten 4–6 °C, maar de kelder blijft 11–12 °C (WLR 1486). Dat komt door de bodem en het grondwater onder de kelder (WLR 1419), door de verse warme mest (~38 °C bij excretie) en door de stal, die warmer is dan buiten. Het jaargemiddelde ligt 2–3 °C boven de buitentemperatuur.
3. **Op 1 september is de mest op zijn warmst** (~16–18 °C). Een berekening van de stalperiode die met het jaargemiddelde (~13 °C) of de buitentemperatuur begint, onderschat de emissie in de herfst.
4. **Buitensilo's volgen de lucht sterker.** In WLR 1252 is T_mest = 0,69·T_buiten + 3,5 (R² = 0,76). Voor een kelder onder de stal past die regressie niet: daar is de demping sterker en het niveau hoger.
5. **Deense kelders zijn kouder.** Petersen et al. (2016) maten in rundveestallen 5,5–12,3 °C, gemiddeld 9,8 °C. Dat ligt lager dan in Nederland, door de koudere winters en andere stalbouw. Het patroon (gedempt, vertraagd) is hetzelfde.

## Bronnen en meetgegevens

### WLR 1419: Puente-Rodríguez, Bos & Vonk (2023)

[Milieutechnologieën in de melkveehouderij tegen klimaatverandering](https://edepot.wur.nl/629797). Referentiekelders zonder koeling op twee bedrijven (B1, B2) in Groningen, 2020–2021.

| Bedrijf | Datum | Kelder (°C) |
|---|---|---|
| B1 | 15-1-2020 | 12,4 |
| B1 | 4-3-2020 | 11,5 |
| B1 | 19-5-2020 | 12,2 |
| B1 | 21-7-2020 | 15,0 |
| B1 | 16-9-2020 | 17,6 |
| B1 | 3-11-2020 | 15,5 |
| B2 | 8-1-2020 | 10,7 |
| B2 | 12-2-2020 | 9,4 |
| B2 | 11-3-2020 | 11,0 |
| B2 | 20-5-2020 | 12,3 |
| B2 | 4-8-2020 | 17,2 |
| B2 | 17-9-2020 | 16,5 |
| B2 | 4-11-2020 | 14,1 |
| B2 | 27-1-2021 | 8,6 |
| B2 | 17-3-2021 | 9,2 |
| B2 | 23-6-2021 | 15,2 |

- Het gemiddelde was 13,8 °C bij B1 en 11,7 °C bij B2.
- Het rapport schat het jaargemiddelde van melkveekelders op ~15 °C en noemt bodem en grondwater als factor.

### WLR 1486: Puente-Rodríguez et al. (2024)

[Mest koelen tegen het opwarmen van de aarde](https://edepot.wur.nl/658567). Referentiekelder in Nieuw Beerta, 2021–2022, gemiddeld 13,1 °C. De gekoelde kelder was gemiddeld 9,3 °C.

| Datum | Kelder (°C) | KNMI-maandgemiddelde buiten (°C) |
|---|---|---|
| 4-8-2021 | 15,7 | 16,9 (aug) |
| 15-9-2021 | 17,9 | 15,7 (sep) |
| 6-10-2021 | 15,6 | 11,3 (okt) |
| 8-12-2021 | 12,2 | 4,0 (dec) |
| 9-2-2022 | 12,3 | 5,8 (feb) |
| 2-3-2022 | 11,8 | 5,8 (mrt) |
| 30-3-2022 | 12,0 | 5,8 (mrt) |

Opvallend:

- In september is de kelder 2 °C wármer dan de buitenlucht.
- In december–maart is de kelder 6–8 °C warmer dan buiten.

### WLR 1252: Timmerman & Groenestein (2020)

[Monitoring van mestparameters en methaanproductie van mest in mestsilo's](https://edepot.wur.nl/525105).

- Buitensilo's: T_mest = 0,6889·T_buiten + 3,5235 (R² = 0,762), mesttemperatuur 6–24 °C.
- Het verband geldt voor opslag buiten de stal, met zon en wind op de silowand. Het geeft een bovengrens voor hoe sterk mest de lucht kan volgen.

### Overige bronnen

- **Petersen et al. (2016),** [PLoS ONE 11(8):e0160968](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0160968): Deense stallen; drijfmest bij rundvee 5,5–12,3 °C, gemiddeld 9,8 °C.
- **Kupper et al. (2020),** review over emissies uit mestopslag (lokaal in deze map): temperatuur is een van de sterkste sturende factoren voor NH₃ en CH₄ uit opslag.
- **Monteny (2000),** proefschrift (lokaal):
  - de luchttemperatuur in de kelder volgt de bovenlaag van de mest;
  - de uitwisseling via de roosters is 250 + 160·(T_kelder − T_buiten) m³/h.

  Een warme kelder in de winter vergroot dus de uitwisseling.
- **Aarnink & Elzing (1998):** +6,8 % NH₃ per °C mesttemperatuur.
- **Rennie et al. (2018),** [Liquid manure storage temperature is affected by storage design and management practices](https://profils-profiles.science.gc.ca/en/publication/liquid-manure-storage-temperature-affected-storage-design-and-management-practices): de titel en samenvatting noemen opslagontwerp en management (vullen, leegmaken) als sturende factoren voor de mesttemperatuur. Volledige tekst niet gelezen.
- **Hung et al. (2023),** [open-science.canada.ca](https://open-science.canada.ca/items/21a75012-ec1a-465e-9d41-51a4734b6fad): niet leesbaar (toegang geweigerd).
- **Zeeman (1994),** [Methane production/emission in storages for animal manure](https://link.springer.com/article/10.1007/BF00748939): achtergrond over methaanvorming bij lage opslagtemperatuur.
- **WLR-rapport [edepot 708691](https://edepot.wur.nl/708691):** niet gelezen, groter dan 10 MB. Handmatig downloaden en hier toevoegen.

## Vergelijking met het model

Het klimaatmodel rekent de stallucht uit de buitentemperatuur met een warmtebalans en natuurlijke ventilatie. De keldermest volgt dan een eerste-ordevolger:

dT_mest/dt = ((1 − w)·T_stal + w·T_bodem − T_mest) / τ

De vergelijking is gemaakt met:

- het melkkoeprofiel;
- het KNMI-jaarprofiel (koudste dag 3 °C op 15 januari, warmste dag 18 °C);
- de 23 metingen hierboven, op kalenderdag.

| Variant | τ [d] | w | T_bodem [°C] | RMSE [°C] | Bias [°C] | Max (dag) | Min (dag) | 1 sep [°C] |
|---|---|---|---|---|---|---|---|---|
| Jaarcosinus door de metingen | – | – | – | 1,07 | 0 | ~16,7 (242) | ~10,4 (59) | 16,7 |
| Model tot nu toe (gekalibreerd) | 75,9 | 0,3 | 10,5 | 1,23 | −0,24 | 15,8 (249) | 10,8 (71) | 15,8 |
| **Model nieuw** | **55** | **0,3** | **11,5** | **1,06** | **−0,01** | 16,6 (240) | 10,6 (62) | 16,6 |
| τ 60, w 0,2, T_bodem 10,5 | 60 | 0,2 | 10,5 | 1,06 | +0,07 | 17,0 (242) | 10,4 (64) | 17,0 |

Uitkomst van de vergelijking:

- Het oude model was te traag (τ = 76 d): de piek viel een week te laat en was ~1 °C te laag.
- Met τ ≈ 55 d en een bodemtemperatuur van 11,5 °C past het model even goed als de best passende cosinus. Het beschrijft daarmee alles wat de metingen over het seizoen zeggen.
- Een bodem onder een stal die ~1 °C warmer is dan het KNMI-jaargemiddelde (10,5 °C) is plausibel. De stal en de mest verwarmen de grond eronder.
- De resterende 1 °C spreiding zit tussen bedrijven. B2 was bijvoorbeeld ~2 °C kouder dan B1 en Nieuw Beerta. Met één bodemtemperatuur is dat niet weg te werken.

## Doorgevoerd in de app

1. **Klimaatparameters.**
   - T_bodem = 11 °C en w = 0,3. Dat is een compromis tussen de stal zonder mesthoogte (beste waarde 11,5 °C) en de keten met mesthoogte (beste waarde 10,5 °C); zie punt 4.
   - De prior voor τ in de kalibratie is nu 55 d (σ ≈ 20 %), op basis van de keldermetingen. Dat was een aanname van 30 d met σ = factor 3.
   - Na herkalibratie is τ = 57,4 d.
   - Het temperatuureffect van de stalemissie wordt daarmee 2,1 %/°C, tegen een doelwaarde van 1,5 ± 0,6 %/°C (Ogink et al. 2014; z = 1,0). Een warmere zomerkelder maakt de emissie gevoeliger voor het seizoen.
2. **Opwarming vooraf.**
   - Een reeks met het jaarprofiel geeft nu ook de buitentemperatuur van de 365 dagen vóór de startdag mee (`DailySeries.T_before_C`).
   - De keldermest begint daardoor op 1 september op ~16,6 °C, niet op het jaargemiddelde.
   - Reeksen zonder voorgeschiedenis:
     - korter dan ~300 dagen: beginnen in evenwicht met de eerste dag;
     - jaarreeksen: periodiek evenwicht, zoals eerder.
3. **Test.** `climate.test.ts` controleert:
   - dat het model de 23 metingen reproduceert (RMSE < 1,2 °C, |bias| < 0,5 °C);
   - dat een reeks vanaf 1 september op dezelfde mesttemperatuur begint als de jaarreeks.

4. **Mesthoogte en tijdconstante** (keten met de rekenregel voor mestafgiftes).
   - De warmtecapaciteit per m² groeit met de mesthoogte h. De uitwisseling met de stallucht en de bodem per m² doet dat niet. Een dunne laag na het uitrijden volgt de stal dus sneller.
   - Het beton en de bodem onder de mest hebben zelf ook warmtecapaciteit. Daarom schaalt maar een deel b van τ mee:

     τ(h) = τ̄ · (1 − b + b·h/h̄), met h̄ de gemiddelde hoogte over het jaar

     Begrensd tot 0,1–2,5·τ̄. Over het jaar gemiddeld blijft τ gelijk aan τ̄.
   - Getoetst aan de 23 metingen (3 giften, τ̄ ≈ 57 d, w = 0,3; per b de best passende T_bodem):

     | b | Beste T_bodem [°C] | RMSE [°C] |
     |---|---|---|
     | 0 (constant) | 11,5 | 1,06 |
     | 0,25 | 9 | 1,06 |
     | 0,5 | 10,5 | 1,08 |
     | 0,75 | 10 | 1,11 |
     | 1 (τ ∝ h) | 9,5 | 1,17 |

   - De metingen laten in mei nog ~12 °C zien, kort na het uitrijden. Een volledig evenredige τ warmt de dunne laag dan te snel op.
   - De metingen onderscheiden b = 0–0,5 niet: de verschillen vallen binnen de spreiding tussen bedrijven. De app gebruikt **b = 0,5** (in te stellen op de Keten-pagina).
     - Met T_bodem = 11 °C is de RMSE 1,09 °C bij een bias van +0,16 °C.
     - Zonder hoogte-afhankelijkheid is de RMSE 1,07 °C bij een bias van −0,16 °C.
   - De herkalibratie verandert daardoor nauwelijks: τ = 57,4 d, χ² = 1,03.

## Aanbevelingen

- **Meer meetreeksen.** Alle gebruikte metingen komen uit Groningen, van drie kelders, met momentopnames (6–10 per jaar). Continue loggerreeksen zouden τ scherper bepalen, net als bedrijven in het zuiden en op zandgrond (ander grondwater). Het WLR-rapport 708691 en de Canadese studies (Rennie 2018, Hung 2023) kunnen daar mogelijk aan bijdragen.
- **Mesthoogte.** De hoogte-afhankelijkheid (punt 4) is met b = 0,5 een aanname. Continue temperatuurlogging vóór en na het uitrijden, met de mesthoogte erbij, zou b direct bepalen. Rennie et al. (2018) wijzen op dit effect van het management.
- **Bedrijfsspecifieke bodemtemperatuur.** Maak T_bodem een invoer per locatie, bijvoorbeeld uit de KNMI-grondtemperatuur op 1 m diepte.
- **Mestkoeling.** De gekoelde kelder in WLR 1486 (gemiddeld 9,3 °C, 3,8 °C onder de referentie) is een directe toets voor de maatregel "mestkoeling" in de app.
