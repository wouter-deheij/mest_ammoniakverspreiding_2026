#!/usr/bin/env python3
"""
CSV Generator voor Ammoniakemissie Streamlit App - GECORRIGEERDE VERSIE
Genereert realistische TAN en temperatuur data met correcte seizoensmodellering
"""

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import argparse
import os
from datetime import datetime

def generate_temperature_profile(days, temp_start, temp_middle, temp_std, plot=False):
    """
    Genereert sinusoïdale temperatuurprofiel met ruis
    
    Parameters:
    - days: aantal dagen
    - temp_start: temperatuur bij t=0
    - temp_middle: temperatuur bij t=midden periode
    - temp_std: standaarddeviatie voor ruis
    - plot: of grafiek getoond moet worden
    
    Returns:
    - array met temperaturen per dag
    """
    
    # Tijd array (0 tot days-1)
    t = np.arange(days)
    
    # Bereken amplitude en offset voor sinus
    # Bij t=0: temp_start
    # Bij t=days/2: temp_middle (piek of dal)
    
    middle_point = (days - 1) / 2
    
    # Amplitude is het verschil tussen midden en start
    amplitude = temp_middle - temp_start
    
    # Offset is de gemiddelde temperatuur
    offset = temp_start
    
    # Sinus functie: temp = offset + amplitude * sin(2π * t / periode + fase)
    # We willen dat bij t=middle_point de sinus zijn maximum/minimum heeft
    # sin(π/2) = 1 (maximum), sin(3π/2) = -1 (minimum)
    
    # Periode is 2 * middle_point (volledige cyclus over de hele periode)
    periode = 2 * middle_point
    
    # Fase verschuiving zodat piek/dal bij middle_point ligt
    if amplitude > 0:
        # Piek bij middle_point: sin moet 1 zijn bij t=middle_point
        fase = np.pi/2 - (2 * np.pi * middle_point / periode)
    else:
        # Dal bij middle_point: sin moet -1 zijn bij t=middle_point  
        fase = 3*np.pi/2 - (2 * np.pi * middle_point / periode)
    
    # Genereer basis sinusoïde
    temp_base = offset + amplitude * np.sin(2 * np.pi * t / periode + fase)
    
    # Voeg ruis toe
    np.random.seed(42)  # Voor reproduceerbare resultaten
    ruis = np.random.normal(0, temp_std, days)
    temp_final = temp_base + ruis
    
    # Zorg dat temperaturen realistisch blijven (minimaal 0°C)
    temp_final = np.maximum(0, temp_final)
    
    if plot:
        plt.figure(figsize=(12, 6))
        plt.subplot(1, 2, 1)
        plt.plot(t, temp_base, 'b-', label='Basis sinusoïde', linewidth=2)
        plt.plot(t, temp_final, 'r-', label='Met ruis', alpha=0.7)
        plt.axhline(y=temp_start, color='g', linestyle='--', alpha=0.5, label=f'Start: {temp_start}°C')
        plt.axhline(y=temp_middle, color='orange', linestyle='--', alpha=0.5, label=f'Midden: {temp_middle}°C')
        plt.axvline(x=middle_point, color='gray', linestyle=':', alpha=0.5, label='Midden periode')
        plt.xlabel('Dag')
        plt.ylabel('Temperatuur (°C)')
        plt.title('Temperatuurprofiel')
        plt.legend()
        plt.grid(True, alpha=0.3)
        
        plt.subplot(1, 2, 2)
        plt.hist(temp_final, bins=20, alpha=0.7, color='red', edgecolor='black')
        plt.xlabel('Temperatuur (°C)')
        plt.ylabel('Frequentie')
        plt.title('Temperatuur Distributie')
        plt.grid(True, alpha=0.3)
        
        plt.tight_layout()
        plt.show()
    
    return temp_final

def generate_tan_profile(days, tan_start, tan_end, tan_std, plot=False):
    """
    Genereert lineair TAN profiel met ruis
    
    Parameters:
    - days: aantal dagen
    - tan_start: TAN bij t=0 (g N/kg mest)
    - tan_end: TAN bij t=einde periode (g N/kg mest)
    - tan_std: standaarddeviatie voor ruis
    - plot: of grafiek getoond moet worden
    
    Returns:
    - array met TAN waarden per dag
    """
    
    # Tijd array (0 tot days-1)
    t = np.arange(days)
    
    # Lineaire interpolatie tussen start en eind
    tan_base = tan_start + (tan_end - tan_start) * t / (days - 1)
    
    # Voeg ruis toe
    np.random.seed(43)  # Andere seed dan temperatuur
    ruis = np.random.normal(0, tan_std, days)
    tan_final = tan_base + ruis
    
    # Zorg dat TAN waarden realistisch blijven (minimaal 0.1 g N/kg)
    tan_final = np.maximum(0.1, tan_final)
    
    if plot:
        plt.figure(figsize=(12, 6))
        plt.subplot(1, 2, 1)
        plt.plot(t, tan_base, 'b-', label='Basis lineair', linewidth=2)
        plt.plot(t, tan_final, 'g-', label='Met ruis', alpha=0.7)
        plt.axhline(y=tan_start, color='red', linestyle='--', alpha=0.5, label=f'Start: {tan_start} g N/kg')
        plt.axhline(y=tan_end, color='orange', linestyle='--', alpha=0.5, label=f'Eind: {tan_end} g N/kg')
        plt.xlabel('Dag')
        plt.ylabel('TAN (g N/kg mest)')
        plt.title('TAN Profiel')
        plt.legend()
        plt.grid(True, alpha=0.3)
        
        plt.subplot(1, 2, 2)
        plt.hist(tan_final, bins=20, alpha=0.7, color='green', edgecolor='black')
        plt.xlabel('TAN (g N/kg mest)')
        plt.ylabel('Frequentie')
        plt.title('TAN Distributie')
        plt.grid(True, alpha=0.3)
        
        plt.tight_layout()
        plt.show()
    
    return tan_final

def generate_ph_profile(days, ph_mean=7.6, ph_std=0.2, ph_trend=0.0):
    """
    Genereert pH profiel met optionele trend
    
    Parameters:
    - days: aantal dagen
    - ph_mean: gemiddelde pH
    - ph_std: standaarddeviatie voor ruis
    - ph_trend: lineaire trend (pH toename per dag)
    
    Returns:
    - array met pH waarden per dag
    """
    
    # Tijd array
    t = np.arange(days)
    
    # Basis pH met optionele trend
    ph_base = ph_mean + ph_trend * t
    
    # Voeg ruis toe
    np.random.seed(44)  # Andere seed
    ruis = np.random.normal(0, ph_std, days)
    ph_final = ph_base + ruis
    
    # Begrens pH tussen realistische waarden (6.0 - 9.0)
    ph_final = np.clip(ph_final, 6.0, 9.0)
    
    return ph_final

def generate_csv_data(days, temp_start, temp_middle, temp_std, 
                     tan_start, tan_end, tan_std, 
                     ph_mean=7.6, ph_std=0.2, ph_trend=0.0,
                     output_file=None, plot=False):
    """
    Genereert complete CSV dataset
    
    Parameters:
    - days: aantal dagen
    - temp_start: temperatuur bij t=0
    - temp_middle: temperatuur bij midden periode
    - temp_std: temperatuur standaarddeviatie
    - tan_start: TAN bij t=0
    - tan_end: TAN bij einde periode
    - tan_std: TAN standaarddeviatie
    - ph_mean: gemiddelde pH
    - ph_std: pH standaarddeviatie
    - ph_trend: pH trend per dag
    - output_file: output bestandsnaam
    - plot: toon grafieken
    
    Returns:
    - pandas DataFrame met gegenereerde data
    """
    
    print(f"🔄 Genereren van {days} dagen data...")
    
    # Genereer profielen
    temperaturen = generate_temperature_profile(days, temp_start, temp_middle, temp_std, plot)
    tan_waarden = generate_tan_profile(days, tan_start, tan_end, tan_std, plot)
    ph_waarden = generate_ph_profile(days, ph_mean, ph_std, ph_trend)
    
    # Maak DataFrame
    df = pd.DataFrame({
        'Dag': np.arange(1, days + 1),  # Start bij dag 1
        'TAN_g_N_per_kg': np.round(tan_waarden, 2),
        'pH': np.round(ph_waarden, 2),
        'Temperatuur_C': np.round(temperaturen, 1)
    })
    
    # Toon statistieken
    print("\n📊 Dataset Statistieken:")
    print(f"Periode: {days} dagen")
    print(f"TAN: {df['TAN_g_N_per_kg'].min():.2f} - {df['TAN_g_N_per_kg'].max():.2f} g N/kg (gem: {df['TAN_g_N_per_kg'].mean():.2f})")
    print(f"pH: {df['pH'].min():.2f} - {df['pH'].max():.2f} (gem: {df['pH'].mean():.2f})")
    print(f"Temp: {df['Temperatuur_C'].min():.1f} - {df['Temperatuur_C'].max():.1f}°C (gem: {df['Temperatuur_C'].mean():.1f})")
    
    # Sla op als CSV
    if output_file:
        df.to_csv(output_file, index=False)
        print(f"\n💾 Data opgeslagen als: {output_file}")
        print(f"📁 Bestand grootte: {os.path.getsize(output_file)} bytes")
    
    return df

def generate_realistic_winter_scenario(days=180, output_file=None):
    """
    Genereert realistisch winter scenario (september-maart)
    
    Temperatuurprofiel:
    - September: 16°C (start)
    - December/Januari: 7°C (koudste, midden periode)
    - Maart: 8.5°C (eind, lichte opwarming)
    """
    
    print("🌨️  Genereren van REALISTISCH WINTER SCENARIO")
    print("📅 Periode: September - Maart (180 dagen)")
    print("🌡️  Temperatuurprofiel: 16°C → 7°C (midden) → 8.5°C")
    
    # Realistische winter parameters
    temp_start = 16.0    # September (15-17°C)
    temp_middle = 7.0    # December/Januari (6-8°C) - KOUDSTE punt
    temp_std = 1.5       # Realistische variatie
    
    # TAN stijgt door concentratie in winter
    tan_start = 2.2      # Begin september
    tan_end = 3.8        # Eind maart (concentratie effect)
    tan_std = 0.4        # Realistische variatie
    
    # pH stijgt licht door urease activiteit
    ph_mean = 7.5
    ph_std = 0.25
    ph_trend = 0.002     # Lichte stijging over winter
    
    if not output_file:
        output_file = f"winter_realistisch_{days}dagen.csv"
    
    return generate_csv_data(
        days=days,
        temp_start=temp_start,
        temp_middle=temp_middle,
        temp_std=temp_std,
        tan_start=tan_start,
        tan_end=tan_end,
        tan_std=tan_std,
        ph_mean=ph_mean,
        ph_std=ph_std,
        ph_trend=ph_trend,
        output_file=output_file,
        plot=False
    )

def generate_realistic_summer_scenario(days=120, output_file=None):
    """
    Genereert realistisch zomer scenario (april-juli)
    
    Temperatuurprofiel:
    - April: 10°C (start)
    - Juni: 20°C (warmste, midden periode)
    - Juli: 18°C (eind)
    """
    
    print("☀️ Genereren van REALISTISCH ZOMER SCENARIO")
    print("📅 Periode: April - Juli (120 dagen)")
    print("🌡️  Temperatuurprofiel: 10°C → 20°C (midden) → 18°C")
    
    # Realistische zomer parameters
    temp_start = 10.0    # April (lente start)
    temp_middle = 20.0   # Juni (warmste punt)
    temp_std = 2.0       # Meer variatie in zomer
    
    # TAN stijgt matig in zomer
    tan_start = 1.8      # Begin april
    tan_end = 2.8        # Eind juli
    tan_std = 0.3        # Matige variatie
    
    # pH relatief stabiel in zomer
    ph_mean = 7.7
    ph_std = 0.2
    ph_trend = 0.001     # Minimale stijging
    
    if not output_file:
        output_file = f"zomer_realistisch_{days}dagen.csv"
    
    return generate_csv_data(
        days=days,
        temp_start=temp_start,
        temp_middle=temp_middle,
        temp_std=temp_std,
        tan_start=tan_start,
        tan_end=tan_end,
        tan_std=tan_std,
        ph_mean=ph_mean,
        ph_std=ph_std,
        ph_trend=ph_trend,
        output_file=output_file,
        plot=False
    )

def generate_realistic_year_scenario(days=365, output_file=None):
    """
    Genereert realistisch heel jaar scenario
    
    Temperatuurprofiel:
    - Januari: 7°C (start, winter)
    - Juli: 22°C (warmste, midden jaar)
    - December: 6°C (eind, winter)
    """
    
    print("🗓️  Genereren van REALISTISCH JAAR SCENARIO")
    print("📅 Periode: Heel jaar (365 dagen)")
    print("🌡️  Temperatuurprofiel: 7°C → 22°C (zomer) → 6°C")
    
    # Realistische jaar parameters
    temp_start = 7.0     # Januari (winter)
    temp_middle = 22.0   # Juli (zomer piek)
    temp_std = 3.0       # Grote seizoensvariatie
    
    # TAN stijgt geleidelijk over het jaar
    tan_start = 1.8      # Begin jaar
    tan_end = 4.5        # Eind jaar (concentratie)
    tan_std = 0.6        # Grote variatie
    
    # pH stijgt geleidelijk
    ph_mean = 7.6
    ph_std = 0.3
    ph_trend = 0.0015    # Geleidelijke stijging
    
    if not output_file:
        output_file = f"jaar_realistisch_{days}dagen.csv"
    
    return generate_csv_data(
        days=days,
        temp_start=temp_start,
        temp_middle=temp_middle,
        temp_std=temp_std,
        tan_start=tan_start,
        tan_end=tan_end,
        tan_std=tan_std,
        ph_mean=ph_mean,
        ph_std=ph_std,
        ph_trend=ph_trend,
        output_file=output_file,
        plot=False
    )

def interactive_mode():
    """
    Interactieve modus voor gebruikersinput
    """
    print("🐄 CSV Generator voor Ammoniakemissie Streamlit App - GECORRIGEERDE VERSIE")
    print("=" * 70)
    print("⚠️  LET OP: Voor seizoenen geldt:")
    print("   🌨️  Winter (sep-mrt): KOUDSTE temperatuur in MIDDEN periode")
    print("   ☀️ Zomer (apr-jul): WARMSTE temperatuur in MIDDEN periode")
    print()
    
    # Keuze menu
    print("Kies een optie:")
    print("1. Realistisch winter scenario (180 dagen)")
    print("2. Realistisch zomer scenario (120 dagen)")
    print("3. Realistisch jaar scenario (365 dagen)")
    print("4. Aangepaste parameters")
    
    try:
        keuze = input("\nKeuze (1-4): ").strip()
        
        if keuze == "1":
            return generate_realistic_winter_scenario()
        elif keuze == "2":
            return generate_realistic_summer_scenario()
        elif keuze == "3":
            return generate_realistic_year_scenario()
        elif keuze == "4":
            # Aangepaste parameters (originele interactieve modus)
            days = int(input("📅 Aantal dagen: "))
            
            print("\n🌡️  Temperatuur Parameters:")
            temp_start = float(input("   Temperatuur bij t=0 (°C): "))
            temp_middle = float(input("   Temperatuur bij midden periode (°C): "))
            temp_std = float(input("   Temperatuur standaarddeviatie (°C): "))
            
            print("\n🧪 TAN Parameters:")
            tan_start = float(input("   TAN bij t=0 (g N/kg mest): "))
            tan_end = float(input("   TAN bij einde periode (g N/kg mest): "))
            tan_std = float(input("   TAN standaarddeviatie (g N/kg): "))
            
            print("\n⚗️  pH Parameters (optioneel, druk Enter voor default):")
            ph_mean_input = input("   Gemiddelde pH [7.6]: ")
            ph_mean = float(ph_mean_input) if ph_mean_input else 7.6
            
            ph_std_input = input("   pH standaarddeviatie [0.2]: ")
            ph_std = float(ph_std_input) if ph_std_input else 0.2
            
            ph_trend_input = input("   pH trend per dag [0.0]: ")
            ph_trend = float(ph_trend_input) if ph_trend_input else 0.0
            
            # Output bestand
            default_filename = f"aangepast_{days}dagen_{datetime.now().strftime('%Y%m%d_%H%M')}.csv"
            output_file = input(f"\n💾 Output bestandsnaam [{default_filename}]: ")
            if not output_file:
                output_file = default_filename
            
            # Grafieken tonen?
            show_plots = input("\n📈 Grafieken tonen? (y/n) [n]: ").lower().startswith('y')
            
            # Genereer data
            return generate_csv_data(
                days=days,
                temp_start=temp_start,
                temp_middle=temp_middle,
                temp_std=temp_std,
                tan_start=tan_start,
                tan_end=tan_end,
                tan_std=tan_std,
                ph_mean=ph_mean,
                ph_std=ph_std,
                ph_trend=ph_trend,
                output_file=output_file,
                plot=show_plots
            )
        else:
            print("❌ Ongeldige keuze")
            return None
            
    except KeyboardInterrupt:
        print("\n\n❌ Geannuleerd door gebruiker")
        return None
    except Exception as e:
        print(f"\n❌ Fout: {e}")
        return None

def main():
    """
    Hoofdfunctie met command line interface
    """
    parser = argparse.ArgumentParser(
        description="CSV Generator voor Ammoniakemissie Streamlit App - GECORRIGEERDE VERSIE",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Realistische Scenario's:
  --winter-scenario     Genereer realistisch winter scenario (180 dagen)
  --summer-scenario     Genereer realistisch zomer scenario (120 dagen)  
  --year-scenario       Genereer realistisch jaar scenario (365 dagen)

Aangepaste Parameters:
  python csv_generator_corrected.py --days 180 --temp-start 16 --temp-middle 7 --temp-std 1.5 --tan-start 2.2 --tan-end 3.8 --tan-std 0.4

LET OP: Voor seizoenen geldt:
  Winter (sep-mrt): KOUDSTE temperatuur in MIDDEN periode
  Zomer (apr-jul): WARMSTE temperatuur in MIDDEN periode
        """
    )
    
    parser.add_argument('--interactive', '-i', action='store_true',
                       help='Interactieve modus')
    
    parser.add_argument('--winter-scenario', action='store_true',
                       help='Genereer realistisch winter scenario (180 dagen)')
    
    parser.add_argument('--summer-scenario', action='store_true',
                       help='Genereer realistisch zomer scenario (120 dagen)')
    
    parser.add_argument('--year-scenario', action='store_true',
                       help='Genereer realistisch jaar scenario (365 dagen)')
    
    parser.add_argument('--days', type=int, default=180,
                       help='Aantal dagen (default: 180)')
    
    parser.add_argument('--temp-start', type=float, default=16.0,
                       help='Temperatuur bij t=0 in °C (default: 16.0)')
    
    parser.add_argument('--temp-middle', type=float, default=7.0,
                       help='Temperatuur bij midden periode in °C (default: 7.0)')
    
    parser.add_argument('--temp-std', type=float, default=1.5,
                       help='Temperatuur standaarddeviatie in °C (default: 1.5)')
    
    parser.add_argument('--tan-start', type=float, default=2.2,
                       help='TAN bij t=0 in g N/kg mest (default: 2.2)')
    
    parser.add_argument('--tan-end', type=float, default=3.8,
                       help='TAN bij einde periode in g N/kg mest (default: 3.8)')
    
    parser.add_argument('--tan-std', type=float, default=0.4,
                       help='TAN standaarddeviatie in g N/kg (default: 0.4)')
    
    parser.add_argument('--ph-mean', type=float, default=7.5,
                       help='Gemiddelde pH (default: 7.5)')
    
    parser.add_argument('--ph-std', type=float, default=0.25,
                       help='pH standaarddeviatie (default: 0.25)')
    
    parser.add_argument('--ph-trend', type=float, default=0.002,
                       help='pH trend per dag (default: 0.002)')
    
    parser.add_argument('--output', '-o', type=str,
                       help='Output bestandsnaam (default: auto-generated)')
    
    parser.add_argument('--plot', action='store_true',
                       help='Toon grafieken')
    
    args = parser.parse_args()
    
    if args.interactive:
        return interactive_mode()
    
    if args.winter_scenario:
        return generate_realistic_winter_scenario(output_file=args.output)
    
    if args.summer_scenario:
        return generate_realistic_summer_scenario(output_file=args.output)
    
    if args.year_scenario:
        return generate_realistic_year_scenario(output_file=args.output)
    
    # Command line modus met aangepaste parameters
    if not args.output:
        args.output = f"aangepast_{args.days}dagen_{datetime.now().strftime('%Y%m%d_%H%M')}.csv"
    
    df = generate_csv_data(
        days=args.days,
        temp_start=args.temp_start,
        temp_middle=args.temp_middle,
        temp_std=args.temp_std,
        tan_start=args.tan_start,
        tan_end=args.tan_end,
        tan_std=args.tan_std,
        ph_mean=args.ph_mean,
        ph_std=args.ph_std,
        ph_trend=args.ph_trend,
        output_file=args.output,
        plot=args.plot
    )
    
    return df

if __name__ == "__main__":
    main()

