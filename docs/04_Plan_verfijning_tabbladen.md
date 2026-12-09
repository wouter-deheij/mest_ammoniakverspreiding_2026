# Plan: verfijning en verbetering van alle tabbladen — StalEmissies 2026

Opgesteld 7-12-2026, na een rondgang langs de acht tabbladen van de app (model 2026).
Aanvulling op `03_Features_en_verbeteringen.md`: daar staan de modelonderdelen (M-nummers) en
app-features (A-nummers); dit plan gaat over samenhang, uitleg en verfijning per tabblad.
Status: ⬜ gepland · 🔨 bezig · ✅ klaar. Prioriteit: **H** hoog, **M** middel, **L** laag.

## Stand van zaken (rondgang)

| Tabblad | Invoer | Tegels | Grafieken | Opvallend |
|---|---|---|---|---|
| Keten | 87 | 33 | 8 | Meest compleet; pluim alleen één windrichting en één klasse |
| Mestkelder (chemie) | 29 | 4 | 4 | Weinig tegels; pH, NH₃-fractie en mesthoogte niet als getal |
| Stal: vloer + kelder | 62 | 10 | 8 | Goed; geen ventilatie, staltemperatuur of Rav-vergelijking bovenaan |
| Verspreiding | 36 | 15 + gebied | 3 | Net uitgebreid; geen kaart met ondergrond |
| Jaargemiddelde | 55 | 14 + gebied | 6 | Net uitgebreid; standaard indicatieve klimatologie i.p.v. KNMI |
| Kalibratie | 26 | 5 | 3 | Geen overzicht van fit per doel (gemeten vs. model) als tegels |
| Rav-systemen | 5 | 3 | 1 | Geen filter per diersoort/techniek in de grafiek; geen export |
| Over het model | – | – | – | Lang (3200 px), geen inhoudsopgave of links naar tabbladen |

**Twee rode draden:**

1. **Invoer gaat verloren bij het wisselen van tabblad.** `<main key={tab}>` herstart elke pagina;
   alleen scenario's (A1) bewaren invoer, en dan alleen handmatig.
2. **De tabbladen rekenen niet met hetzelfde bedrijf.** Bij de standaardinvoer is de stalemissie
   12,0 kg (Verspreiding), 12,7 kg (Jaargemiddelde) en 13,6 kg NH₃/dierplaats/jaar (Keten), met elk
   eigen invoer voor aantal dieren, gebied en achtergrond. Dezelfde vraag ("hoeveel slaat er neer
   op mijn land?") geeft dus per tabblad een ander antwoord.

## Fase 1 — Samenhang tussen tabbladen (H)

| # | Wat | Hoe | Prio | Status |
|---|---|---|---|---|
| T1 | Invoer blijft bewaard bij tabwissel | Bezochte tabbladen blijven geladen (verborgen); de Keten rekent altijd mee. Het gedeelde bedrijf staat in `localStorage` (blijft na herladen), met de knop 'Bedrijf: standaard' in de kop. Overige pagina-invoer blijft alleen binnen de sessie; voor later bewaren: scenario's (A1) | H | ✅ |
| T2 | Eén gedeeld bedrijf | `state/farm.tsx`: diersoort, Rav-systeem en -effect, aantal dierplaatsen, bedrijfsoppervlak, gebied voor de depositie en achtergrond (concentratie, aan/uit, compensatiepunt, natte depositie). Verandert de diersoort op een tabblad, dan passen de andere tabbladen het profiel toe (`useAnimalSync`). Verspreiding en Jaargemiddelde nemen de stalemissie per dierplaats over uit de Keten (heel jaar); keuze Rav-factor of zelf invullen | H | ✅ |
| T3 | Herkomst van de emissie zichtbaar | Tegel 'Emissie stal' toont *uit de Keten (heel jaar, diersoort, Rav-code)*, *Rav-factor* (ook als vervanging zolang de Keten rekent) of *zelf ingevuld* | H | ✅ |
| T4 | Doorklikken | Links in de Keten naar Jaargemiddelde, Verspreiding en Stal, en vanuit de bronkeuze naar de Keten (`state/nav.tsx`) | M | ✅ |
| T5 | Eenduidige tegels | `components/CommonTiles.tsx` (emissie, v_d, achtergronddepositie) en `AreaTopMetrics`; vaste volgorde op Verspreiding en Jaargemiddelde: emissie → concentratie → depositie → gedeponeerde fracties → gebied → v_d en achtergrond → weer | M | ✅ |

## Fase 2 — Per tabblad

### Keten
| # | Wat | Prio | Status |
|---|---|---|---|
| K1 | Verspreiding in de Keten standaard als jaargemiddelde met windroos (`AnnualPlume`, jaaremissie uit de keten); één windrichting als keuze. De windroos (indicatief NL of KNMI-station en jaar) is gedeeld met Jaargemiddelde (`hooks/useWindRose.ts`, `farm.wind`), zodat beide tabbladen dezelfde depositie op eigen land geven. Tegels: max. op 250 m met richting, depositie in de hoofdrichting, gedeponeerd < 1/3 km, jaargemiddelde v_d; grafieken in de hoofdrichting | H | ✅ |
| K2 | Kerngetallen bovenaan (totaal bedrijf, stal per dierplaats met Rav, NH₃-verlies/N-excretie, depositie stal op eigen land); overige groepen in te klappen | M | ✅ |
| K3 | Tabel in de Keten (heel jaar, melkvee): per post (stal, opslag buiten, uitrijden, wei) de modelfactor naast de NEMA-factor (WOt 264, waarden 2022: tabel B10.2, B11.1, B14.3, B18.3, 2.7), NEMA toegepast op de N-stromen van het model, verschil in % en de Rav voor de stal (`core/models/nema.ts`, met test) | M | ✅ |
| K4 | Onzekerheidsband (Monte Carlo) ook voor de jaarbalans, niet alleen de stal | L | ⬜ |

### Mestkelder (chemie)
| # | Wat | Prio | Status |
|---|---|---|---|
| C1 | Tegels: emissie / N-aanvoer, emissie per m² kelder, TAN begin → eind, pH, keldermesttemperatuur, NH₃-fractie van de TAN, mesthoogte | H | ✅ |
| C2 | TAN-balans van de kelder per dag (kg N/dag): aanvoer, ureumhydrolyse en mineralisatie gestapeld, emissie eronder, netto verandering als lijn; tegel met de herkomst van de TAN over de periode; kolommen in de export; test dat de stromen optellen tot de verandering van de TAN-voorraad | M | ✅ |
| C3 | Koppeling met het weer (KNMI-dagwaarden) zoals in Stal en Keten | L | ⬜ |

### Stal: vloer + kelder
| # | Wat | Prio | Status |
|---|---|---|---|
| S1 | Tegels: vloer / kelder in kg, per dierplaats per dag, piek stallucht, buiten-, stal- en keldermesttemperatuur, ventilatie (min/max); Rav-vergelijking stond er al (RavCompare) | H | ✅ |
| S2 | Bij melkvee de 83 meetdagen van WLR 1286 als punten in de grafiek Dagemissie (op dezelfde kalenderdag in de gekozen periode, open = weidedag, omgerekend naar het aantal dieren) en een tegel model / gemeten met RMSE; waarschuwing als het gekozen systeem geen A 1.100 is | M | ✅ |
| S3 | Morris uitbreiden met Sobol-indices (M8) en een tornadodiagram als samenvatting | L | ⬜ |

### Verspreiding (Gaussische pluim)
| # | Wat | Prio | Status |
|---|---|---|---|
| V1 | Kaart met ondergrond (PDOK/OSM, Natura 2000) op Verspreiding: depositie of concentratie van de pluim bij een te kiezen windrichting (standaard ZW; klik op de kaart richt de pluim), kaartstraal, stal verslepen (gedeeld bedrijf), vaste receptoren met concentratie en depositie bij deze richting | M | ✅ |
| V2 | Grafiek: deel van de stalemissie dat binnen een afstand benedenwinds is neergeslagen (1 − fractie nog in de lucht), in % en kg N/jaar, met markeringen op 250 m, 500 m, 1 km en 3 km | M | ✅ |
| V3 | Gebouwinvloed (downwash) en lage windsnelheden (M9) | L | ⬜ |
| V4 | Vergelijken van stabiliteitsklassen in één grafiek (A t/m F naast elkaar) | L | ⬜ |

### Jaargemiddelde (windroos)
| # | Wat | Prio | Status |
|---|---|---|---|
| J1 | Standaard de KNMI-windroos (2021–2025) van het station dat het dichtst bij de stal ligt (`nearestRoseStation`, coördinaten uit de KNMI-uurgegevens); stalligging (RD) gedeeld in het bedrijf. Keuze: vast station, jaar, indicatief NL of eigen uurdata. Standaardligging Gelderse Vallei → Deelen (13 km) | H | ✅ |
| J2 | Vergelijking met OPS/AERIUS voor een standaardstal (M3) — alleen op verzoek starten | H | ⬜ |
| J3 | Uitregenen van de eigen pluim met KNMI-neerslag in plaats van de vaste natte snelheid (M10) | M | ⬜ |
| J4 | Klasse G voor windstille nachten (M11) | L | ⬜ |
| J5 | Vaste receptoren (bijv. Natura 2000-punten) in RD, bewaard in het bedrijf: tabel met afstand, richting, concentratie en depositie (stal en incl. achtergrond), CSV-export, markers op de kaart en in de plots | M | ✅ |

### Kalibratie
| # | Wat | Prio | Status |
|---|---|---|---|
| B1 | Tegels doelen binnen 1σ/2σ en grootste bijdrage aan χ², grafiek model ÷ doel met ±σ (naast de bestaande z-grafiek en doelentabel) | H | ✅ |
| B2 | Kalibratie en validatie als twee weergaven op het tabblad; validatie met één tegel per toets (seizoensverloop stalemissie, keldermesttemperatuur, staltemperatuur, niveau, weidedagen) en per toets of de metingen onafhankelijk zijn van de fit, deels, of gefit (geen toets); slotnotitie geactualiseerd | M | ✅ |
| B3 | Uitleg welke parameters vrij zijn, met prior en onzekerheid | L | ⬜ |

### Rav-systemen
| # | Wat | Prio | Status |
|---|---|---|---|
| R1 | Filter op diersoort en techniek, zoekveld op code/omschrijving; tegel met MAE, bias en r van de selectie; grafiek en export volgen de selectie | H | ✅ |
| R2 | Excel-export van de selectie: tabblad Rav-systemen (code, diergroep, diersoort, technieken, basis, Rav en model in kg en %, verschil) met filterknoppen, tabblad Per techniek en de gekozen filters en selectiestatistiek in Invoer | M | ✅ |
| R3 | "doorrekenen →" per systeem: kiest diersoort en Rav-code voor het bedrijf en opent Stal | M | ✅ |
| R4 | Grootste afwijkingen (mestkoeling, spoelgoten, varkens-combinaties) verder kalibreren op WLR-metingen | M | ⬜ |

### Over het model
| # | Wat | Prio | Status |
|---|---|---|---|
| O1 | Inhoudsopgave met ankers (scrollt naar het onderdeel) en per onderdeel een link naar het tabblad | M | ✅ |
| O2 | Tabel met 26 standaardwaarden (bedrijf, stal, kelder, wei, pluim, jaargemiddelde, depositie) en bron; de getallen komen rechtstreeks uit de code. Beperking over natte depositie geactualiseerd | M | ✅ |
| O3 | Kader "Wat dit model niet doet" bovenaan Over het model (9 punten: geen vergunningsberekening, alleen NH₃, eigen pluim niet uitgeregend, geen gebouwinvloed, geen menglaag, uniform terrein, één referentiestal, vaste plas-pH, vaste weidefactor) met link naar de aannames; verouderde regel over mestopslag buiten bijgewerkt | L | ✅ |

## Fase 3 — Algemeen

| # | Wat | Prio | Status |
|---|---|---|---|
| U1 | Uitleg bij tegels: tooltip met formule en bron (de tegels zijn nu soms lange zinnen) | M | ⬜ |
| U2 | Mobiel/smal scherm: invoerpaneel inklapbaar, tegels in twee kolommen | L | ⬜ |
| U3 | Rekentijd: zware pagina's (Keten jaar, Jaargemiddelde, Kalibratie) tonen voortgang; resultaten cachen bij gelijke invoer | M | ⬜ |
| U4 | `features/__tests__/pages.test.ts`: elk tabblad (ook Validatie en de drie legacy-pagina's) gerenderd met react-dom/server in Node, met de achtergrondtaken direct doorgerekend; geen renderfout, geen NaN/undefined/Infinity in tekst en invoervelden, geen grafiekreeks zonder geldig getal; plus een controle dat de toets zelf aanslaat. Geen extra pakketten nodig | M | ✅ |
| U5 | Online zetten (A7) | M | ⬜ |

## Volgorde

1. **T1, T2, T3**: dit lost de grootste verwarring op (verschillende antwoorden per tabblad) en is
   de basis voor de rest. Eén commit per stap.
2. **Tegels en uitleg**: C1, S1, B1, R1, K2, T5.
3. **Inhoud**: K1, J1, V2, J5, R2–R3, O1–O2.
4. **Model** (alleen op verzoek): J2/M3, J3/M10, V3/M9, J4/M11, R4.
