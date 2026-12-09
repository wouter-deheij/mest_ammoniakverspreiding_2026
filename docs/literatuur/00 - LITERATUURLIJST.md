# Literatuurlijst StalEmissies2026

Opgesteld 6 december 2026. **✅ PDF** = staat in deze map (legale open-access-versie). **🔒** = geen legale open-access-versie gevonden; op te vragen via bibliotheek of bij de auteur (DOI vermeld).

Per bron staat erbij voor welk model hij nuttig is: **K** = kelder/chemie, **V** = vloer/stal, **S** = stallucht/ventilatie, **P** = pluim/verspreiding/depositie, **N** = nationale methodiek/validatie, **A** = opslag/aanwending.

## A. Emissie uit mest: chemie en massaoverdracht (kelder + vloer)

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| 🔒 | 1975 - Emerson et al. - Aqueous ammonia equilibrium calculations: effect of pH and temperature. *J. Fish. Res. Board Can.* 32:2379. doi:10.1139/f75-274 | Bron van de pKa-formule `0.09018 + 2729.92/T` die al in de code staat | K, V |
| 🔒 | 1982 - Muck - Urease activity in bovine feces. *J. Dairy Sci.* 65:2157. doi:10.3168/jds.s0022-0302(82)82475-2 | Vmax/Km en temperatuur-/pH-afhankelijkheid van urease → parameters kelder- en vloerkinetiek | K, V |
| 🔒 | 1997 - Elzing & Monteny - Ammonia emission in a scale model of a dairy-cow house. *Trans. ASAE* 40(3). doi:10.13031/2013.21301 | Gemeten urease-activiteit op vloer, schaalmodel | V |
| 🔒 | 1997 - Elzing & Monteny - Modeling and experimental determination of ammonia emission rates from a scale model dairy-cow house. *Trans. ASAE* 40(3). doi:10.13031/2013.21302 | Modelvergelijkingen urineplas → emissie | V |
| 🔒 | 1998 - Monteny et al. - A conceptual mechanistic model for the ammonia emissions from free stall cubicle dairy cow houses. *Trans. ASAE* 41(1). doi:10.13031/2013.17151 | Hét mechanistische melkveestalmodel (vloer + kelder) | V, K, S |
| 🔒 | 1999 - Ni - Mechanistic models of ammonia release from liquid manure: a review. *J. Agric. Eng. Res.* 72:1–17. doi:10.1006/jaer.1998.0342 | Twee-filmtheorie, Henry, overdrachtscoëfficiënten → correctie van de Henry-term | K, S |
| ✅ PDF | 2000 - Monteny - PhD thesis - Modelling of ammonia emissions from dairy cow houses (WUR). doi:10.18174/194569 | Volledig uitgewerkt model met parameters voor vloer, kelder en stal; Nederlandse context. Hfst. 5: uitwisseling door de roosters 1656 + 447·ΔT m³/h → gebruikt in de app (G11) | V, K, S |
| 🔒 | 2003 - Arogo et al. - A review of ammonia emissions from confined swine feeding operations. *Trans. ASAE*. doi:10.13031/2013.13597 | Overdrachtscoëfficiënten en Henry-relaties (varkens) | K, S |
| 🔒 | 2006 - Sommer et al. - Algorithms determining ammonia emission from buildings housing cattle and pigs and from manure stores. *Adv. Agron.* 89:261–335. doi:10.1016/S0065-2113(05)89006-6 | Overzicht van algoritmen per bron (vloer, kelder, opslag) | V, K, S, A |
| 🔒 | 2009 - Montes, Rotz & Chaoui - Process modeling of ammonia volatilization from ammonium solution and manure surfaces: a review with recommended models. *Trans. ASABE* 52(5):1707. doi:10.13031/2013.29133 | **Belangrijkste referentie** voor de rekenkern: aanbevolen vergelijkingen voor Henry(T), pKa(T), k_G(u,T), k_L | K, V, S |
| ✅ PDF | 2010 - Snoek et al. - Effect of floor design in a dairy cow house on ammonia emission (run-off set-up) | Experimenteel vloeronderzoek | V |
| 🔒 | 2010 - Vaddella et al. - A process-based model for ammonia emissions from storages of flushed dairy manure. doi:10.13031/2013.29815 | Opslagmodel met kinetiek | K, A |
| ✅ PDF | 2012 - Snoek et al. - Sensitivity analysis of a mechanistic model for the ammonia emission of dairy cow houses (ASABE ILES12-1216) | Welke parameters de vloeremissie het meest bepalen | V |
| 🔒 | 2014 - Snoek et al. - Sensitivity analysis of mechanistic models for estimating ammonia emission from dairy cow urine puddles. *Biosyst. Eng.* 121:12–24. doi:10.1016/j.biosystemseng.2014.02.003 | Urineplasmodellen vergeleken | V |
| ✅ PDF | 2016 - Snoek - PhD thesis - Model-based assessment of ammonia emission from floors in dairy cow houses (WUR). doi:10.18174/387486 | **Kernbron voor de vloeremissie** ("nat oppervlak"): plasmodel, urease, pH, Monte Carlo | V |
| 🔒 | 2020 - Karunarathne et al. - Compartmental process-based model for estimating ammonia emissions from stored liquid dairy manure. *SN Applied Sciences*. doi:10.1007/s42452-020-2503-z | Open access bij Springer (automatische download lukte niet; handmatig via doi.org te downloaden). Basis van `Mestopslag_buiten_v1.py` | K, A |
| ✅ PDF | 2020 - Kupper et al. - Ammonia and GHG emissions from slurry storage – a review. *Agric. Ecosyst. Environ.* 300:106963 | Emissieniveaus en sturende factoren voor opslag; tabel 8 (basisemissie per m²) en 11 (afdekking) gebruikt voor de opslag buiten (M12) | K, A |
| 🔒 | 2018 - Rotz - Modeling greenhouse gas emissions from dairy farms. *J. Dairy Sci.* 101:6675. doi:10.3168/jds.2017-13272 | Open access bij JDS (download geblokkeerd; handmatig te halen). Bedrijfsmodel (IFSM/DairyGEM) met NH₃-module | K, V, A |
| ✅ PDF | 2025 - Zhang et al. - Inhibiting urease activity on dairy house floors with disinfectants. *Biosyst. Eng.* 257:104217 | Recente urease-metingen op vloertypen | V |

## B. Verspreiding en depositie (Gaussische pluim)

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| ✅ PDF | 1976 - Overcamp - A general Gaussian diffusion-deposition model for elevated point sources. *J. Appl. Meteorol.* 15:1167 | Correcte depositie / partial reflection → herstel van de depositieterm | P |
| ✅ PDF | 1982 - Hanna, Briggs & Hosker - Handbook on Atmospheric Diffusion (DOE/TIC-11223) | Standaardwerk: σ-parametrisaties, source depletion, gebouwinvloed | P |
| 🔒 | 1989 - Wesely - Parameterization of surface resistances to gaseous dry deposition. *Atmos. Environ.* 23:1293. doi:10.1016/0004-6981(89)90153-4 | Ra/Rb/Rc-weerstandsmodel | P |
| ✅ PDF | 2004 - Van Jaarsveld - RIVM 500045001 - The Operational Priority Substances model (OPS-Pro 4.1) | Nederlands referentiemodel; meteorologie, depositie, validatie | P, N |
| ✅ PDF | 2010 - Massad et al. - Review and parameterisation of bi-directional ammonia exchange. *ACP* 10:10359 | Compensatiepunt en Rc voor NH₃ | P |
| ✅ PDF | 2012 - Theobald et al. - Intercomparison of models for short-range dispersion of agricultural ammonia. *Environ. Model. Softw.* 37:90 | Vergelijking van modellen in het nabije veld (<1 km) rond stallen — precies de toepassing | P |
| 🔒 | 2013 - Sutton et al. - Towards a climate-dependent paradigm of ammonia emission and deposition. *Phil. Trans. R. Soc. B* 368. doi:10.1098/rstb.2013.0166 | Open access via PMC3682750 (download geblokkeerd). Temperatuurafhankelijkheid van emissie | P, K |
| ✅ PDF | 2025 - Sauter et al. - RIVM - The OPS-model, description of OPS 5.3.1.0 | Actuele OPS-beschrijving (basis van AERIUS) | P, N |

## C. Nederlandse emissiefactoren, metingen en methodiek (validatie)

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| ✅ PDF | 2014 - Ogink et al. - WLR Rapport 744 - Actualisering ammoniakemissiefactoren rundvee | Onderbouwing van Rav-factoren melkvee (ijkpunt modeluitkomst) | N |
| ✅ PDF | 2021 - Mosquera et al. - WLR Rapport 1286 - Monitoring methaan, ammoniak en lachgas uit melkveestallen | Recente praktijkmetingen NH₃ melkveestallen → kalibratiedoel en toetsing per seizoen (83 meetdagen, 11 roostervloerstallen; G12) | N, S |
| ✅ PDF | 2022 - Van Dooren et al. - WLR Rapport 1304 - Reductie ammoniakemissie door water in melkveestallen | Effect van maatregelen op het natte vloeroppervlak | V, N |
| ✅ PDF | 2023 - Van der Zee et al. - RIVM 2023-0041 - NEMA methodology | Nationale methodiek: TAN-stromen, emissiefracties stal/opslag/aanwending | N, K |
| ✅ PDF | 2024 - Van Bruggen et al. - WOt technical report 264 - Emissies naar lucht uit de landbouw (NEMA 1990-2022) | Actuele emissiecijfers en uitgangspunten | N |

## D. Mestaanwending

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| 🔒 | 2019 - Hafner et al. - A flexible semi-empirical model for estimating ammonia volatilization from field-applied slurry (ALFAM2). *Atmos. Environ.* 199:474. doi:10.1016/j.atmosenv.2018.11.034 | Het open ALFAM2-model; vervanging van de EF-calculator | A |
| ✅ PDF | 2025 - Hafner et al. - Refinement of the ALFAM2 model and database. *Atmos. Environ.* 340:120910 | Parameterset 3, gebruikt in de app (G13); waarden uit het R-pakket ALFAM2 (alfam2pars03, github.com/sashahafner/ALFAM2), want de tekst van tabel 1 heeft verschoven regels bij f4/r5 | A |

## E. Mesttemperatuur (kelder en opslag)

Uitgewerkt in **2026 - Literatuurstudie - Buitentemperatuur en drijfmesttemperatuur melkvee.md**.

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| ✅ PDF | 2020 - Timmerman & Groenestein - WLR 1252 - Monitoring van mestparameters en methaanproductie van mest in mestsilo's. [edepot.wur.nl/525105](https://edepot.wur.nl/525105) | Buitensilo's: T_mest = 0,69·T_buiten + 3,5 (R² 0,76) | K, A |
| ✅ PDF | 2023 - Puente-Rodríguez, Bos & Vonk - WLR 1419 - Milieutechnologieën in de melkveehouderij tegen klimaatverandering. [edepot.wur.nl/629797](https://edepot.wur.nl/629797) | Keldertemperaturen in 2 referentiekelders (2020–21) → toetsing klimaatmodel | K |
| ✅ PDF | 2024 - Puente-Rodríguez et al. - WLR 1486 - Mest koelen tegen het opwarmen van de aarde. [edepot.wur.nl/658567](https://edepot.wur.nl/658567) | Referentie- en gekoelde kelder (2021–22) → toetsing klimaatmodel en mestkoeling | K |
| 🔒 | 2016 - Petersen et al. - Dynamics of methane emission from manure in Danish pig and cattle houses. *PLoS ONE* 11(8):e0160968. doi:10.1371/journal.pone.0160968 | Open access (download geblokkeerd door reCAPTCHA). Mesttemperaturen in Deense stallen | K |
| 🔒 | 1998 - Aarnink & Elzing - Dynamic model for ammonia volatilization in housing with partially slatted floors, for fattening pigs. *Livest. Prod. Sci.* 53:153 | +6,8 % NH₃ per °C mesttemperatuur | K |
| 🔒 | 2018 - Rennie et al. - Liquid manure storage temperature is affected by storage design and management practices | Ontwerp en management (vullen/legen) bepalen de mesttemperatuur | K, A |
| 🔒 | 1994 - Zeeman - Methane production/emission in storages for animal manure. *Fert. Res.* 37:207. doi:10.1007/BF00748939 | Temperatuur en methaanvorming in opslag | K, A |
| 🔒 | WLR-rapport edepot 708691 ([edepot.wur.nl/708691](https://edepot.wur.nl/708691)) | > 10 MB, niet automatisch te downloaden; handmatig toevoegen | K |

## F. Meteorologie

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| data | KNMI daggegevens (etmgeg 260, 280) en uurgegevens (uurgeg 2021–2030, 14 stations), [knmi.nl/nederland-nu/klimatologie](https://www.knmi.nl/nederland-nu/klimatologie/daggegevens) | Weerreeksen, toetsing per seizoen, emissie bij uitrijden, windrozen (app/src/data) | S, K, A, P |

## G. Ureasekinetiek, weide-emissie, depositieweerstanden en Rav-technieken

Uitgewerkt in **2026 - Literatuurstudie - Ureasekinetiek, weide-emissie, depositieweerstanden en Rav-technieken.md**. Het pH-optimum van urease staat apart in **2026 - Literatuurstudie - pH-optimum urease in mest.md** (9 december 2026).

| Status | Bron | Waarom nuttig | Model |
|---|---|---|---|
| 🔒 | 2014 - Dai & Karring - Urease activity in feces and fresh manure from pig and cattle. *PLOS ONE* 9(11):e110402. [PMC4232307](https://pmc.ncbi.nlm.nih.gov/articles/PMC4232307/) | Open access. Vmax/Km rundvee 0,80 mmol/kg/min en 15 mmol/L; varken 2,1 en 33 | K |
| 🔒 | 2019 - Hao et al. - *Sustainability* 11(22):6396. [mdpi.com](https://www.mdpi.com/2071-1050/11/22/6396) | Open access. Varkensmest Vmax 26,9 en Km 99,7: vrijwel zeker de herkomst van 25/80 in de code | K |
| 🔒 | 2017 - Moraes et al. - Urea hydrolysis in dairy cattle manure under different temperature, urea, and pH conditions. *J. Dairy Sci.* 100(3):2388 | pH-effect op de hydrolyse klein (alleen pH 6 vs 8 bij één ureumconcentratie); ureum binnen uren omgezet | K |
| 🔒 | 1998 - Sørensen - Mineralization and immobilization of nitrogen in stored animal manure. *Biol. Fertil. Soils*. [springer](https://link.springer.com/article/10.1007/s003740050404) | Mineralisatie organisch N in opgeslagen drijfmest | K |
| 🔒 | Virginia Tech - N-mineralisatie vloeibare melkveemest. [vtechworks 10919/101749](https://vtechworks.lib.vt.edu/handle/10919/101749) | k = 0,013–0,096 per week bij 10–30 °C, dus ≈ 0,005 d⁻¹ bij 20 °C en Ea ≈ 71 kJ/mol | K |
| ✅ PDF | 2023 - Van der Zee et al. - RIVM 2023-0041 (al in C) | §10.6: herkomst van de 4 % TAN in de wei (Bussink 1992/1994), correcties en 100 % onzekerheid | N |
| ✅ PDF | 2024 - Van Bruggen et al. - WOt 264 (al in C) | Tabel 2.7: weide-EF per jaar (4,0 % geldt als ondergrens); tabel B3.4: TAN-aandeel in weidemest | N |
| ✅ PDF | 2025 - Sauter et al. - OPS 5.3.1.0 (al in B) | Hfst. 5: Ra (vgl. 5.3), Rb (vgl. 5.7) en DEPAC-Rc; tabel 2.5: Ra(4 m) per stabiliteitsklasse | P |
| 🔒 | 1977 - Wesely & Hicks - Some factors that affect the deposition rates of SO2 and similar gases on vegetation. *J. Air Pollut. Control Assoc.* 27 | Ra- en Rb-formules zoals in OPS | P |
| 🔒 | 2010 - Wichink Kruit et al. - Modeling the surface–atmosphere exchange of ammonia. *Atmos. Environ.* 44 | Compensatiepunten NH₃ in DEPAC | P |
| ✅ PDF | 2024 - Food4Innovations - F4I Stikstof Rapport v7 (rapport 2024-10-02) | Overzicht van gemeten v_d per landgebruik (o.a. Schrader & Brümmer 2014, Gallagher 2002, Haarweg/Wichink Kruit 2010); toets van de standaard-Rc (v_d grasland ≈ 1 cm/s) | P |
| ✅ PDF | 2025 - Food4Innovations - F4I Stikstof Rapport P2 v15 (rapport 2025-04-26) | Hfst. 5: natte NHₓ-depositie OPS-2022 (NL-gemiddeld 297 mol N/ha/jaar, 123–559 per km²), meetstations 2022 en verschil model–meting (±15–20 %); hypothese verdamping na depositie. Basis van de natte achtergronddepositie (M16) | P |
| online | WUR CDM-advies over bronmaatregelen melkvee ([wur.nl](https://www.wur.nl/nl/show/cdm-advies-doorrekening-bronmaatregelen-stikstof-in-de-melkveehouderij.htm)); WUR/CBS-advies over correctiefactoren ([open.overheid.nl](https://open.overheid.nl/documenten/7c7d5d6e-a2bf-4ede-81d6-803417edf955/file)); Drenthe quickscan 2024 ([provincie.drenthe.nl](https://www.provincie.drenthe.nl/publish/pages/139326/2024-03-26_maatregelpakketten_2024_2026_dplg_bijlage_1c_maatregelpakket_generiek_quickscan_ammon.pdf)); RVO Handreiking BEX 2024 ([rvo.nl](https://www.rvo.nl/sites/default/files/2024-04/240418%20Handreiking%20BEX%202024%20versie%201.0.pdf)) | Toepassing van de NEMA-weidefactor en de onzekerheid ervan | N |
| online | 2022 - ABRvS - ECLI:NL:RVS:2022:2557 (A 1.13), besproken in TvAR 2022/8110 ([hekkelman.nl](https://www.hekkelman.nl/app/uploads/2022/11/TvAR-2022_8110.pdf)) | Mechanisme van de cassettes volgens de leaflet (hellende groeven + afsluitkleppen); de Rav-factor biedt geen zekerheid; WLR 1286: emissiearm gemeten 12,5 kg tegen Rav 9,5 | R |

## Nog aan te vullen (handmatig)

- 1970 - Turner - Workbook of Atmospheric Dispersion Estimates (US EPA AP-26) — publiek domein.
- 1973 - Briggs - Diffusion estimation for small emissions (ATDL-106) — bron van de σ-formules in de code.
- 2010 - Van Zanten et al. - RIVM 680180001 - Description of the DEPAC module (droge depositie in OPS).
- Excretiecijfers: CBS/WUM *Dierlijke mest en mineralen* (jaarlijks) en Bannink et al. (TAN-excretie melkvee).
- Actuele Rav/Omgevingsregeling-emissiefactoren huisvesting (Rijksoverheid/RVO).
