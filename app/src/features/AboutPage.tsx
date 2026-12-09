import type { ReactNode } from 'react'
import { TabLink, type NavTab } from '../state/nav'
import { FARM_DEFAULTS } from '../state/farm'
import { RD_DEFAULT } from '../hooks/useWindRose'
import { animalById, ravFactor } from '../core/models/animals'
import { PLUME_DEFAULTS_2026, Z0_RURAL_M } from '../core/models/plume'
import { STAL_DEFAULTS_2026 } from '../core/models/stal'
import { KELDER_DEFAULTS_2026 } from '../core/models/kelder'
import { CALIBRATED } from '../core/models/calibrated'
import { PUDDLE_DEFAULTS } from '../core/models/vloer'
import { PASTURE_EF_TAN } from '../core/models/grazing'
import { RC_DEFAULTS } from '../core/models/resistances'
import { COMPENSATION_DEFAULTS, WET_DEFAULTS, WET_INTERCEPT_MOLN, WET_SLOPE_MOLN_PER_UG, wetDeposition_molN_ha_yr } from '../core/models/deposition'

const Eq = ({ children }: { children: ReactNode }) => <pre className="eq">{children}</pre>

const TAB_LABEL: Record<NavTab, string> = {
  keten: 'Keten', kelder: 'Mestkelder', stal: 'Stal', pluim: 'Verspreiding', jaar: 'Jaargemiddelde',
  kalibratie: 'Kalibratie', rav: 'Rav-systemen', over: 'Over het model',
}

/** Inhoudsopgave: anker, titel en het tabblad waar het onderdeel zit */
const TOC: [string, string, NavTab | null][] = [
  ['niet', 'Wat dit model niet doet', null],
  ['opbouw', 'Opbouw', null],
  ['chemie', '1. Chemie van NH₃', 'kelder'],
  ['overdracht', '2. Overdracht naar de lucht', 'stal'],
  ['vloer', '3. Urineplassen op de vloer', 'stal'],
  ['stallucht', '4. Stallucht en kelder', 'stal'],
  ['pluim', '5. Gaussische pluim', 'pluim'],
  ['jaar', '6. Jaargemiddelde', 'jaar'],
  ['uitrijden', '6b. Uitrijden en jaarbalans', 'keten'],
  ['achtergrond', '7. Achtergrond en natte depositie', 'jaar'],
  ['gevoeligheid', '8. Gevoeligheid en onzekerheid', 'stal'],
  ['standaard', 'Standaardwaarden', null],
  ['aannames', 'Aannames en beperkingen', null],
  ['legacy', 'Model 2025 (legacy)', null],
  ['bronnen', 'Bronnen', null],
]

const nl = (v: number, d = 2) => v.toLocaleString('nl-NL', { maximumFractionDigits: d })
const melkkoe = animalById('melkkoe')!
const P = PLUME_DEFAULTS_2026
const F = FARM_DEFAULTS

/** O2: standaardwaarden met bron; [onderdeel, grootheid, waarde, bron] */
const DEFAULTS: [string, string, string, string][] = [
  ['Bedrijf', 'Diersoort en stal', `${melkkoe.label}, ${F.ravCode} (${nl(ravFactor(F.ravCode) ?? NaN, 1)} kg NH₃/dp/jaar)`, 'Rav Bijlage 1 (2023), traditioneel systeem'],
  ['Bedrijf', 'Aantal dierplaatsen', String(F.nAnimals), 'Gangbaar melkveebedrijf'],
  ['Bedrijf', 'Bedrijfsoppervlak en depositiegebied', `${F.area_ha} ha, cirkel r = ${F.area.radius_m} m om de stal`, 'Gangbaar melkveebedrijf (≈ 2 koeien/ha)'],
  ['Bedrijf', 'Ligging stal', `RD ${nl(RD_DEFAULT.x, 0)}, ${nl(RD_DEFAULT.y, 0)} (Gelderse Vallei)`, 'Keuze; bepaalt het dichtstbijzijnde KNMI-station'],
  ['Stal', 'Vloer per dier · kelder per dier', `${nl(STAL_DEFAULTS_2026.floor.area_m2_per_animal)} · ${nl(STAL_DEFAULTS_2026.pit.area_m2_per_animal)} m²`, 'Eerste schatting, orde van grootte uit Monteny (2000) en Snoek (2016)'],
  ['Stal', 'pH vloer · pH kelder (bulk)', `${nl(STAL_DEFAULTS_2026.floor.pH, 1)} · ${nl(STAL_DEFAULTS_2026.pit.pH, 1)}`, 'Eerste schatting (Monteny 2000; Snoek 2016)'],
  ['Stal', 'pH keldermestoppervlak boven bulk', `+${nl(CALIBRATED.pitSurfacePH_offset)}`, 'Gekalibreerd; Sommer & Sherlock (1996)'],
  ['Stal', 'Urineplas: oppervlak · laagdikte · urineringen', `${nl(PUDDLE_DEFAULTS.puddleArea_m2)} m² · ${nl(CALIBRATED.puddleDepth_mm)} mm · ${PUDDLE_DEFAULTS.urinations_per_animal_day}/dier/dag`, 'Monteny (2000); laagdikte gekalibreerd op WLR 1286'],
  ['Stal', 'Activeringsenergie urease', `${nl(CALIBRATED.ureaseEa_J_per_mol / 1000, 1)} kJ/mol`, 'Gekalibreerd; Braam & Van den Hoorn (1996): 58,9'],
  ['Stal', 'Uitwisseling kelder ↔ stal via het rooster', `${nl(CALIBRATED.slatExchange_m3_per_h_per_m2)} m³/h per m², +${nl(100 * CALIBRATED.slatExchangeSlope_per_K, 1)} %/°C`, 'Gekalibreerd; Monteny (2000)'],
  ['Stal', 'Ventilatie', `${STAL_DEFAULTS_2026.ventilation_m3_per_h_per_animal} m³/h per dier (klimaatmodel: 550–1300)`, 'Gefit op WLR 1286 (83 meetdagen)'],
  ['Kelder', 'Mestproductie · TAN in · ureum-N in · org-N in', `${KELDER_DEFAULTS_2026.production_kg_per_animal_day} kg/dier/dag · ${nl(KELDER_DEFAULTS_2026.tan_in)} · ${nl(KELDER_DEFAULTS_2026.urea_in)} · ${nl(KELDER_DEFAULTS_2026.orgN_in)} g N/kg`, 'Invoer; orde van grootte melkvee'],
  ['Kelder', 'Tijdconstante keldermesttemperatuur', `${nl(CALIBRATED.pitTau_d, 1)} dagen`, 'Gekalibreerd; prior 55 d (WLR 1419/1486)'],
  ['Wei', 'Vervluchtiging in de wei', `${nl(100 * PASTURE_EF_TAN, 0)} % van de TAN`, 'NEMA (Van Bruggen et al. 2024, WOt 264, tabel 2.7; ondergrens)'],
  ['Pluim', 'Bronhoogte · stalbreedte · stalhoogte', `${P.H_m} m · ${P.buildingWidth_m} m · ${P.buildingHeight_m} m`, 'Stal als volumebron (σy₀ = W/4,3, σz₀ = H/2,15)'],
  ['Pluim', 'Wind · stabiliteit (één situatie)', `${P.u_m_s} m/s · klasse ${P.stability}`, 'Neutrale situatie; Briggs-σ open terrein'],
  ['Pluim', 'Ruwheidslengte', `${nl(Z0_RURAL_M)} m`, 'Landelijk gebied met erven en bomenrijen'],
  ['Pluim', 'Windstilte', 'telt als 0,5 m/s', 'Ondergrens van het Gaussische model'],
  ['Jaargemiddelde', 'Windroos', 'KNMI 2021–2025, dichtstbijzijnd station (standaard Deelen, 13 km)', 'KNMI-uurgegevens; Pasquill–Turner'],
  ['Depositie', 'Weerstanden', `R_a en R_b uit wind en stabiliteit (één windprofiel voor u* en bronhoogte); R_c niet-stomataal ${P.Rc_s_m} s/m ‖ huidmondjes ${COMPENSATION_DEFAULTS.Rs_s_m} s/m (A–C), half in D, dicht in E–F`, 'Bruto v_d ≈ 0,9 cm/s; gemeten boven grasland 0,85–1,2 (Wichink Kruit 2010; Schrader & Brümmer 2014)'],
  ['Depositie', 'DEPAC-keuze voor R_c', `landgebruik ${RC_DEFAULTS.landUse}, RV ${RC_DEFAULTS.RH_pct} %, ${RC_DEFAULTS.T_C} °C`, 'Vereenvoudigde DEPAC (Van Zanten et al. 2010)'],
  ['Depositie', 'Achtergrondconcentratie NH₃', `${P.background_ug_m3} µg/m³`, 'F4I-rapport (2024): agrarisch 8 (6–11); melkveegebied 9–12'],
  ['Depositie', 'Compensatiepunt (canopymodel)', `χ_s uit Γ_s = 362·C·4,7·e^(−0,071·T), T blad ${COMPENSATION_DEFAULTS.T_C} °C; alleen via de huidmondjes`, 'Nemitz et al. (2001); Wichink Kruit et al. (2010); afgestemd op droog 10–12 kg N/ha/jaar'],
  ['Depositie', 'Natte depositie', `${WET_INTERCEPT_MOLN} + ${nl(WET_SLOPE_MOLN_PER_UG, 1)}·C mol N/ha/jaar (≈ ${nl(wetDeposition_molN_ha_yr(WET_DEFAULTS, P.background_ug_m3), 0)} bij ${P.background_ug_m3} µg/m³)`, 'F4I-rapport deel 2, fig. 5.8'],
  ['Depositie', 'Natte depositie van de eigen pluim', WET_DEFAULTS.includePlume ? 'aan' : 'uit', 'Regionale relatie; niet bedoeld voor bronnabije concentraties'],
  ['Depositie', 'Depositie onttrekken aan de pluim', P.depletion ? 'aan' : 'uit', 'Overcamp (1976); Hanna, Briggs & Hosker (1982)'],
]

const SOURCES: [string, string][] = [
  ['Monteny (2000)', 'PhD-thesis WUR: Modelling of ammonia emissions from dairy cow houses. Urineplas, Michaelis-Menten-ureum, luchtsnelheid uit temperatuur.'],
  ['Snoek et al. (2010, 2012); Snoek (2016)', 'Vloerontwerp, gevoeligheidsanalyse en PhD-thesis over emissie van vloeren; Poisson-bedekking van de vloer en levensduur van een plas.'],
  ['Eerste schatting, orde van grootte uit Monteny (2000) en Snoek (2016)', 'Emissiefactoren rundvee; luchtuitwisseling tussen kelder en stal via de roostervloer; temperatuureffect +1,5 %/°C (kalibratie).'],
  ['Mosquera et al. (2021), WLR 1286', 'Metingen methaan, ammoniak en lachgas in melkveestallen; kalibratiereferentie.'],
  ['Van Dooren et al. (2022), WLR 1304', 'Reductie van ammoniakemissie door water in melkveestallen (−37 tot −40 %); kalibratie maatregelen.'],
  ['Sommer & Sherlock (1996)', 'pH- en bufferdynamiek in de oppervlaktelaag van mest (CO₂-ontgassing verhoogt de pH); via Snoek (2016).'],
  ['Zhang et al. (2025)', 'Remmen van urease-activiteit op stalvloeren met desinfectiemiddelen.'],
  ['Kupper et al. (2020)', 'Review emissies uit mestopslag.'],
  ['Overcamp (1976)', 'Gaussisch diffusie-depositiemodel waarin de depositie NH₃ aan de pluim onttrekt.'],
  ['Hanna, Briggs & Hosker (1982)', 'Handbook on Atmospheric Diffusion: dispersieparameters σy, σz (Pasquill–Gifford).'],
  ['Van Jaarsveld (2004); Sauter et al. (2025)', 'OPS-Pro 4.1 en OPS 5.3: jaargemiddelde verspreiding en depositie in Nederland.'],
  ['Massad et al. (2010); Wichink Kruit et al. (2010)', 'Bi-directionele NH₃-uitwisseling en het compensatiepunt (DEPAC).'],
  ['Theobald et al. (2012)', 'Vergelijking van modellen voor verspreiding van landbouw-NH₃ op korte afstand.'],
  ['Van der Zee et al. (2023); Van Bruggen et al. (2024)', 'NEMA-methodiek en emissies uit de landbouw 1990–2022.'],
  ['Hafner et al. (2019, 2025)', 'ALFAM2 (parameterset 3) voor de emissie na het uitrijden van drijfmest.'],
  ['Mosquera et al. (2021), WLR 1286 — stalklimaat', 'Staltemperatuur en ventilatie op 83 meetdagen (klimaatmodel melkvee) en het effect van weiden op de stalemissie.'],
  ['Provincie Drenthe (2024), quickscan ammoniak', 'Emissie in de wei: 4 % van de TAN (op basis van NEMA); te controleren tegen het NEMA-rapport.'],
  ['Morris (1991); Campolongo et al. (2007)', 'Elementaire-effectenmethode voor gevoeligheidsanalyse, μ*.'],
]

export function AboutPage() {
  return (
    <article className="about">
      <p className="note">
        Dit is een onderzoeks- en verkenningsmodel. Het is globaal gekalibreerd (zie tabblad Kalibratie), maar vervangt geen wettelijke berekening (Rav-factoren,
        AERIUS). Gebruik de uitkomsten om mechanismen en maatregelen te verkennen, niet als vergunningsgetal.
      </p>

      <section id="over-niet" className="about-limits">
        <b>Wat dit model niet doet</b>
        <ul>
          <li><b>Geen vergunningsberekening.</b> Het vervangt de Rav-factoren en AERIUS niet.</li>
          <li><b>Alleen NH₃.</b> Geen NOₓ-depositie, lachgas of methaan; geen emissie uit kunstmest.</li>
          <li><b>De eigen pluim regent niet uit</b> met KNMI-neerslag. Natte depositie van de stal kan alleen als vaste snelheid uit een regionale relatie (standaard uit). Geen vorming van NH₄⁺ in de lucht.</li>
          <li><b>Geen gebouwinvloed</b> (downwash) op de pluim. Windstilte telt als 0,5 m/s en windstille nachten (klasse G) als klasse F.</li>
          <li><b>Geen menglaag.</b> De pluim kaatst alleen tegen de grond, niet tegen de bovenkant van de menglaag. Depositie haalt NH₃ gelijkmatig over de hele pluimhoogte weg, niet alleen uit de onderste laag.</li>
          <li><b>Vlak, uniform terrein</b>: één ruwheidslengte (0,1 m), geen reliëf, bebouwing of bosranden.</li>
          <li><b>Eén referentiestal per diersoort.</b> Verschillen tussen individuele stallen kent het model niet; andere diersoorten dan melkvee zijn alleen met één factor op de Rav gekalibreerd.</li>
          <li><b>De pH van een urineplas is vast</b>: het oplopen van de pH door CO₂-ontgassing is niet gemodelleerd.</li>
          <li><b>Emissie in de wei</b> is een vaste fractie van de TAN (4 %, door NEMA zelf een ondergrens genoemd).</li>
          <li><b>De kalibratie is geen toets.</b> Drie melkveedoelen leggen effectief maar ~2 van de 6 globale parameters vast (laagdikte, pH aan het keldermestoppervlak); de rest is de prior. Maatregelen en diersoorten hebben één parameter per doel en halen die doelen per constructie.</li>
          <li><b>Mestschuif zonder effect.</b> Het model kan het gemeten "geen effect" van schuiven alleen halen met efficiëntie 0; de achterblijvende urinefilm zit niet in het model.</li>
        </ul>
        <p className="small muted" style={{ margin: 0 }}>Meer aannames: <button type="button" className="link" onClick={() => document.getElementById('over-aannames')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Aannames en beperkingen ↓</button></p>
      </section>

      <nav className="about-toc" aria-label="Inhoud">
        <b>Inhoud</b>
        <ol>
          {TOC.map(([id, label, tab]) => (
            <li key={id}>
              <button type="button" className="link" onClick={() => document.getElementById(`over-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{label}</button>
              {tab && <> · <TabLink to={tab}>{TAB_LABEL[tab]} →</TabLink></>}
            </li>
          ))}
        </ol>
      </nav>

      <h2 id="over-opbouw">Opbouw</h2>
      <p>
        De keten bestaat uit vier gekoppelde modellen: de <b>mestkelder</b> levert TAN en pH, de <b>stal</b> (vloer en kelderlucht)
        geeft de emissie en de concentratie in de stallucht, de <b>pluim</b> verspreidt de emissie, en het <b>jaargemiddelde</b>{' '}
        weegt de pluim met een windroos. Kelder en stal zijn via de stallucht en de N-stromen aan elkaar gekoppeld en worden met een
        vaste-puntiteratie opgelost; de N-balans sluit tot op afrondingsfouten.
      </p>

      <h2 id="over-chemie">1. Chemie van NH₃ in mest en urine</h2>
      <Eq>{`fractie vrij NH₃   f = 1 / (1 + 10^(pKa − pH))
pKa(T)            = 0,09018 + 2729,92 / T            (Emerson et al. 1975, T in K)
evenwicht lucht   C_eq = H_cc(T) · f · TAN            (dimensieloze Henry-coëfficiënt gas/vloeistof)`}</Eq>
      <p>TAN = totaal ammoniakaal stikstof (NH₃ + NH₄⁺).</p>

      <h2 id="over-overdracht">2. Overdracht naar de lucht (twee-filmmodel)</h2>
      <Eq>{`flux  J = K · (C_eq − C_lucht)          1/K = 1/k_G + H_cc·f/k_L   (in de vloeistoffilm diffundeert de hele TAN)
k_G uit de grenslaag boven het oppervlak: Sh = 0,664·Re^½·Sc^⅓ (laminair) of 0,037·Re^0,8·Sc^⅓ (turbulent), lengte L, luchtsnelheid v`}</Eq>

      <h2 id="over-vloer">3. Urineplassen op de vloer</h2>
      <Eq>{`ureum:   dU/dt = −S_m(T)·U / (K_m + U)                (Michaelis-Menten; Monteny 2000)
          S_m(T) = S_m,ref · exp(−E_a/R · (1/T − 1/T_ref))     E_a = 58,9 kJ/mol, T_ref = 15 °C
TAN:     dTAN/dt = S_m·U/(K_m+U) − J/d                  d = laagdikte (0,5 mm)
levensduur plas    τ = 24·A_vloer / (n_u · A_plas)  = 10,5 h bij 3,5 m², 10 urineringen, 0,8 m²
verwachting        E(C) = n · n_u · A_plas · ∫ w(a)·φ(a, C) da = E₀ − S·C
                   w(a) = e^(−a/τ) · (1 − a/T_schuif)   (bedekking door nieuwe plassen; mestschuif)`}</Eq>
      <p>
        Omdat E affien is in de stalluchtconcentratie C, blijft de massabalans van de stallucht algebraïsch oplosbaar. Een
        stochastische simulatie (Poisson-urineringen op vaste plekken) controleert de verwachtingswaarde.
      </p>

      <h2 id="over-stallucht">4. Stallucht en kelder</h2>
      <Eq>{`stallucht:   Q·(C − C_bg) = (E₀ − S·C) + E_kelder(C)
kelderlucht: uitwisseling via het rooster  q_rooster · A · (C_kelder − C)
kelder:      fed-batch met excretie, ureumhydrolyse, emissie gekoppeld aan TAN, leegpompen`}</Eq>
      <p>
        Elke dag (of elk uur, bij het dagritme) is quasi-stationair. Bij het dagritme reageert de vloer op het exponentieel
        gewogen urineringstempo van de voorgaande uren (tijdconstante τ).
      </p>
      <p>
        <b>Weiden.</b> De excretie (N, mest naar de kelder) wordt verdeeld naar de tijd binnen en buiten. De vloeremissie in de stal
        daalt nauwelijks (effect k ≈ 0, gefit op 22 weidedagen van WLR 1286): het natte vloeroppervlak blijft vrijwel gelijk en de
        koeien staan 's nachts en rond het melken binnen. In de wei vervluchtigt een vaste fractie van de TAN (standaard 4 %).
      </p>

      <h2 id="over-pluim">5. Verspreiding: Gaussische pluim</h2>
      <Eq>{`C(x,y,z) = Q / (2π·u·σy·σz) · exp(−y²/2σy²) · [exp(−(z−h)²/2σz²) + exp(−(z+h)²/2σz²)]
virtuele bron:       σ(x) = σ(x + x_v), met x_v zodat σ bij de stal de stalafmetingen heeft
depositie uit pluim: Q(x) = Q₀ · exp(−√(2/π) · ∫ v_d / (u·σz) · exp(−h²/2σz²) dx')     (Overcamp 1976)
wind:                u(h) = u₁₀ · [ln(h/z₀) − ψm(h/L) + ψm(z₀/L)] / [ln(10/z₀) − ψm(10/L) + ψm(z₀/L)],  z₀ = 0,1 m
                     (KNMI-wind op 10 m → bronhoogte; L per klasse, Golder 1972; hetzelfde profiel als voor u*)
droge depositie:     F = v_d · C(x, y, 0)`}</Eq>

      <h2 id="over-jaar">6. Jaargemiddelde (windroos)</h2>
      <Eq>{`C̄(r, θ) = Σ_sectoren Σ_klassen  f(s,k) · C_sector(r, θ; u_s,k, klasse)
sectorgemiddelde dwarsverdeling:
A = 1/(rΔ) · ½·[erf((δ+Δ/2)·r/(√2·σy)) − erf((δ−Δ/2)·r/(√2·σy))]`}</Eq>
      <p>
        Stabiliteit volgt uit KNMI-uurgegevens (wind, globale straling, bewolking) met Pasquill–Turner, of uit een indicatieve
        Nederlandse klimatologie. De zonsstand bepaalt dag en nacht zoals bij Turner (nacht van 1 uur vóór zonsondergang tot 1 uur
        na zonsopgang), ook in de meegeleverde KNMI-windrozen (2021–2025, per station). De wind op 10 m gaat per klasse met het stabiliteitsafhankelijke profiel naar
        bronhoogte. De fractie die binnen een straal neerslaat is 1 − de (frequentiegewogen) fractie die nog in de lucht is.
      </p>

      <h2 id="over-uitrijden">6b. Uitrijden (ALFAM2) en jaarbalans</h2>
      <Eq>{`mestafgiftes:  2–4 giften (16 feb – 31 aug), aandelen van de jaarproductie; bodemlaag na de laatste gift
ALFAM2:        twee TAN-pools op het veld, dF/dt = −(r1+r2)·F,  dS/dt = r2·F − (r3+r5)·S,  emissie = r1·F + r3·S
               r, f0 uit techniek, drogestof, pH, temperatuur, wind (2 m) en regen (parameterset 3)
jaarbalans:    keten over 365 dagen vanaf de startdag: stal + wei + uitrijden, N-excretie en mest-N naar het land`}</Eq>

      <h2 id="over-achtergrond">7. Achtergrond, compensatiepunt en natte depositie</h2>
      <Eq>{`canopymodel:  huidmondjes (R_s, χ_s)  ‖  extern blad en bodem (R_ns, geen compensatiepunt)
F = v_d · (C − χ_eff),   v_d = 1/(R_a + R_b + R_c),   R_c = 1/(1/R_s + 1/R_ns),   χ_eff = (R_c/R_s) · χ_s
χ_s = 2,75·10¹⁵ / T · exp(−1,04·10⁴ / T) · Γ_s,   Γ_s = 362 · C_bg · 4,7 · e^(−0,071·T)   (Wichink Kruit 2010)
depositie achtergrond = Σ f · v_d · (C_bg − χ_eff) + nat      bijdrage van de stal = v_d · C_stal
nat = 245 + 11,1 · C_bg   [mol N/ha/jaar; C in µg/m³]   (gemeten relatie, F4I deel 2, fig. 5.8)`}</Eq>
      <p>
        De huidmondjes zijn overdag (klasse A–C) open met R_s = 100 s/m, in klasse D half en 's nachts (E–F) dicht. Omdat F lineair
        is in C, werkt het compensatiepunt alleen op het achtergronddeel. Standaard: achtergrond 9 µg/m³ (agrarisch gebied),
        bladtemperatuur in de zonnige uren 20 °C, natte depositie uit de concentratie (345 mol N/ha/jaar). Jaargemiddeld over de KNMI-windrozen geeft dat
        een bruto v_d ≈ 0,9 cm/s, droog ≈ 11,7 (binnenland 10,6–11,8) en nat ≈ 4,8 kg N/ha/jaar. R_s en de bladtemperatuur zijn aannames binnen de
        literatuurbandbreedte, gekozen om beide gemeten grootheden (v_d ≈ 1 cm/s en droog 10–12 kg N/ha/jaar) te halen.
        De oude rekenwijze (één effectief χ_c op de totale R_c) blijft als keuze bestaan. NOₓ-depositie valt buiten het model.
      </p>
      <p>
        Gebiedsintegraal: de depositie wordt over een rechthoek (middelpuntregel) of cirkel (polair raster, exact oppervlak πR²)
        geïntegreerd tot kg N per jaar en een gemiddelde per hectare.
      </p>

      <h2 id="over-gevoeligheid">8. Gevoeligheid en onzekerheid</h2>
      <p>
        Monte Carlo met afgeknotte normale verdelingen geeft banden (2,5–97,5 % en 16–84 %). De Morris-methode rangschikt
        parameters op μ* (gemiddelde absolute elementaire effect) en σ (niet-lineariteit of interactie).
      </p>

      <h2 id="over-standaard">Standaardwaarden</h2>
      <p className="small muted">
        Waarden waarmee elk tabblad start (knop 'Bedrijf: standaard' in de kop zet het gedeelde bedrijf terug). Getallen komen
        rechtstreeks uit de code, dus deze tabel loopt niet achter op het model.
      </p>
      <table className="table">
        <thead><tr><th>Onderdeel</th><th>Grootheid</th><th>Standaard</th><th>Bron of onderbouwing</th></tr></thead>
        <tbody>
          {DEFAULTS.map(([g, k, v, b]) => <tr key={g + k}><td className="small muted">{g}</td><td>{k}</td><td style={{ whiteSpace: 'nowrap' }}>{v}</td><td className="small">{b}</td></tr>)}
        </tbody>
      </table>

      <h2 id="over-aannames">Belangrijkste aannames en beperkingen</h2>
      <ul>
        <li>Kalibratie (M1): laagdikte urine, E_a urease, pH aan het keldermestoppervlak en roosteruitwisseling op melkvee (WLR 1286: 13,9 kg; vloer ~70 %; WLR 744: +1,5 %/°C), de efficiëntie van water sproeien en mestschuiven op WLR 1304, en per diersoort één factor op de Rav-factor. Absolute emissies blijven indicatief.</li>
        <li>Rav-systemen: de omschrijving van een emissiearm systeem wordt vertaald naar technieken die modelparameters aanpassen (kelderoppervlak, luchtuitwisseling door het rooster, laagdikte urine, pH, TAN, mesttemperatuur, luchtwasser). Per techniek staat erbij of het getal uit de Rav-omschrijving komt, gekalibreerd is of een aanname is (tabblad Rav-systemen).</li>
        <li>Stalklimaat: met klimaatmodel is de temperatuur in de invoerreeks de buitentemperatuur. Staltemperatuur = buiten + q/(ρ·c_p·Q), met natuurlijke ventilatie (Q loopt op met de buitentemperatuur) of mechanische ventilatie met streeftemperatuur; de keldermest volgt vertraagd naar een mix van stal- en bodemtemperatuur (τ gekalibreerd, ~2 maanden, korter bij een lage mesthoogte). Melkvee: voelbare warmte 1300 W en debiet 550–1300 m³/h per koe, gefit op 83 meetdagen (WLR 1286); andere diersoorten zijn ordes van grootte (CIGR 2002). De uitwisseling kelder ↔ stal neemt toe als de kelder warmer is dan buiten (Monteny 2000).</li>
        <li>De vloer-pH is een invoer; pH-verloop in een plas (CO₂-ontgassing) is niet gemodelleerd. In de kelder telt een vaste verhoging van de oppervlakte-pH t.o.v. de bulk (gekalibreerd).</li>
        <li>Schuiven/spoelen verwijdert een plas met kans η per beurt; de rest blijft als urinefilm. Gekalibreerd: water η ≈ 0,9, mestschuif η ≈ 0 (metingen ≈ 0 % effect op roostervloer).</li>
        <li>Pluim zonder gebouwinvloed (downwash); windstilte telt als 0,5 m/s; klasse G is afgerond naar F.</li>
        <li>Natte depositie van de eigen pluim alleen als vaste natte depositiesnelheid uit een regionale relatie (standaard uit); geen uitregenen met KNMI-neerslag en geen NH₄⁺-vorming (relevant op meer dan 2–5 km). NOₓ valt buiten het model.</li>
        <li>Mestopslag buiten is een keuze in de Keten: de kelder wordt overgepompt naar een silo of bassin met of zonder afdekking; open rundveedrijfmest krijgt een natuurlijke korst (Kupper et al. 2020). De emissie in de wei is een vaste fractie van de TAN; de emissie na het uitrijden (ALFAM2) telt de eerste 7 dagen na elke gift.</li>
      </ul>

      <h2 id="over-legacy">Model 2025 (legacy)</h2>
      <p>
        De legacy-modus is een exacte vertaling van de Python-apps uit 2025, inclusief bekende fouten (zie
        docs/01_Evaluatie_Python_code_2025.md). Gebruik die alleen om oude resultaten te reproduceren.
      </p>

      <h2 id="over-bronnen">Bronnen</h2>
      <table className="table">
        <tbody>
          {SOURCES.map(([a, b]) => (
            <tr key={a}><td style={{ whiteSpace: 'nowrap' }}><b>{a}</b></td><td>{b}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">De pdf's staan in docs/literatuur; de volledige literatuurlijst in docs/literatuur/00 - LITERATUURLIJST.md.</p>
    </article>
  )
}
