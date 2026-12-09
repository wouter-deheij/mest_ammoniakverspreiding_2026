/**
 * Gekalibreerde parameterwaarden van model 2026 (docs/03 M1). Dit bestand bevat alleen getallen
 * (geen imports), zodat de modellen er hun standaardwaarden uit kunnen halen zonder kringverwijzing.
 *
 * Gegenereerd met `calibrate()` uit calibration.ts (startwaarden UNCALIBRATED, alle doelen); de test
 * `calibration.test.ts` controleert dat deze waarden de kalibratiedoelen reproduceren. Opnieuw
 * kalibreren: tabblad Kalibratie → "Kalibreer" → "Waarden voor calibrated.ts" en hier plakken.
 */
export const CALIBRATED = {
  /** Achterblijvende laagdikte urine op de roostervloer [mm] (Monteny 2000: 0,5) */
  puddleDepth_mm: 0.4189,
  /** Activeringsenergie urease op de vloer [J/mol] (Braam & Van den Hoorn 1996: 58,9 kJ/mol) */
  ureaseEa_J_per_mol: 56701,
  /** pH aan het mestoppervlak in de kelder minus de bulk-pH (CO₂-ontgassing; Sommer & Sherlock 1996) */
  pitSurfacePH_offset: 0.845,
  /** Basisuitwisseling kelder ↔ stal via de roosters [m³/h per m² kelder], bij kelder niet warmer dan buiten */
  slatExchange_m3_per_h_per_m2: 7.14,
  /** Toename uitwisseling kelder ↔ stal per °C (T_kelder − T_buiten) > 0, relatief (Monteny 2000: 447/1656 = 0,27) */
  slatExchangeSlope_per_K: 0.275,
  /** Tijdconstante keldermesttemperatuur [dagen] (climate.ts; prior 55 d uit keldermetingen WLR 1419/1486) */
  pitTau_d: 57.5,
  /** Fractie van de plassen die bij water sproeien / mestschuiven echt verdwijnt (rest: urinefilm) */
  waterEfficiency: 0.938,
  scraperEfficiency: 0,
  /** Fractie van de plassen die bij spoelen (Rav-spoelsystemen, elke 3 uur) verdwijnt */
  flushEfficiency: 0.316,
  /** Diersoortfactor op de bronsterkte (vloer: laagdikte of TAN in de laag; kelder: emitterend oppervlak), gefit op Rav */
  animalFactor: { zoogkoe: 0.297, jongvee: 0.529, vleeskalf: 0.552, vleesstier: 0.495, vleesvarken: 0.75, zeug: 0.566, big: 0.279, leghen: 2.21, vleeskuiken: 0.819, kalkoen: 2.04, geit: 0.73, schaap: 0.347, paard: 1.31 } as Record<string, number>,
  /** Metadata */
  date: '2026-12-07',
  chi2: 0.815,
}
