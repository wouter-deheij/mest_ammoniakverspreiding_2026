#!/usr/bin/env python3
"""
TAN Eenheid Conversie Functies
Converteert tussen g N/kg mest en mol/m³ voor gebruik in het ammoniakmodel
"""

import numpy as np

def convert_tan_g_per_kg_to_mol_per_m3(tan_g_per_kg, mest_density=1000):
    """
    Converteert TAN van g N/kg mest naar mol/m³
    
    Parameters:
    - tan_g_per_kg: TAN concentratie in g N/kg mest
    - mest_density: Mestdichtheid in kg/m³ (default: 1000 kg/m³)
    
    Returns:
    - TAN concentratie in mol/m³
    """
    # Conversie stappen:
    # 1. g N/kg mest → g N/m³ mest (vermenigvuldig met dichtheid)
    # 2. g N/m³ → mol N/m³ (deel door molecuulgewicht N = 14.007 g/mol)
    
    tan_g_per_m3 = tan_g_per_kg * mest_density  # g N/m³
    tan_mol_per_m3 = tan_g_per_m3 / 14.007       # mol N/m³
    
    return tan_mol_per_m3

def convert_tan_mol_per_m3_to_g_per_kg(tan_mol_per_m3, mest_density=1000):
    """
    Converteert TAN van mol/m³ naar g N/kg mest
    
    Parameters:
    - tan_mol_per_m3: TAN concentratie in mol/m³
    - mest_density: Mestdichtheid in kg/m³ (default: 1000 kg/m³)
    
    Returns:
    - TAN concentratie in g N/kg mest
    """
    # Omgekeerde conversie:
    # 1. mol N/m³ → g N/m³ (vermenigvuldig met molecuulgewicht N = 14.007 g/mol)
    # 2. g N/m³ → g N/kg mest (deel door dichtheid)
    
    tan_g_per_m3 = tan_mol_per_m3 * 14.007       # g N/m³
    tan_g_per_kg = tan_g_per_m3 / mest_density   # g N/kg mest
    
    return tan_g_per_kg

def get_realistic_tan_ranges():
    """
    Retourneert realistische TAN waarden voor melkveemest
    
    Returns:
    - Dictionary met min, max, default waarden in g N/kg mest
    """
    return {
        'min': 0.5,      # g N/kg mest (zeer lage TAN)
        'max': 8.0,      # g N/kg mest (zeer hoge TAN)
        'default': 2.5,  # g N/kg mest (typisch voor melkveemest)
        'typical_range': (1.5, 4.0),  # Gebruikelijk bereik
        'unit': 'g N/kg mest',
        'description': 'Totaal ammoniakaal stikstof in melkveemest'
    }

def validate_tan_value(tan_g_per_kg):
    """
    Valideert TAN waarde en geeft waarschuwingen
    
    Parameters:
    - tan_g_per_kg: TAN waarde in g N/kg mest
    
    Returns:
    - Dictionary met validatie resultaat en waarschuwingen
    """
    ranges = get_realistic_tan_ranges()
    
    result = {
        'valid': True,
        'warnings': [],
        'category': 'normaal'
    }
    
    if tan_g_per_kg < ranges['min']:
        result['warnings'].append(f"TAN waarde ({tan_g_per_kg:.2f}) is zeer laag voor melkveemest")
        result['category'] = 'zeer_laag'
    elif tan_g_per_kg < ranges['typical_range'][0]:
        result['warnings'].append(f"TAN waarde ({tan_g_per_kg:.2f}) is laag voor melkveemest")
        result['category'] = 'laag'
    elif tan_g_per_kg > ranges['max']:
        result['warnings'].append(f"TAN waarde ({tan_g_per_kg:.2f}) is zeer hoog voor melkveemest")
        result['category'] = 'zeer_hoog'
    elif tan_g_per_kg > ranges['typical_range'][1]:
        result['warnings'].append(f"TAN waarde ({tan_g_per_kg:.2f}) is hoog voor melkveemest")
        result['category'] = 'hoog'
    
    return result

def create_example_tan_data():
    """
    Maakt voorbeeld TAN data in correcte eenheid
    
    Returns:
    - Dictionary met verschillende scenario's
    """
    return {
        'laag_scenario': {
            'tan_g_per_kg': 1.5,
            'beschrijving': 'Lage TAN concentratie (verse mest, goed management)'
        },
        'gemiddeld_scenario': {
            'tan_g_per_kg': 2.5,
            'beschrijving': 'Gemiddelde TAN concentratie (typisch melkveemest)'
        },
        'hoog_scenario': {
            'tan_g_per_kg': 4.0,
            'beschrijving': 'Hoge TAN concentratie (oudere mest, concentratie-effect)'
        },
        'zeer_hoog_scenario': {
            'tan_g_per_kg': 6.0,
            'beschrijving': 'Zeer hoge TAN concentratie (extreme omstandigheden)'
        }
    }

def update_csv_example_with_correct_units():
    """
    Maakt een voorbeeld CSV bestand met correcte TAN eenheden
    
    Returns:
    - String met CSV inhoud
    """
    
    # Genereer realistische TAN waarden (g N/kg mest)
    np.random.seed(42)
    days = range(1, 31)
    
    # Basis TAN waarden met variatie
    base_tan = 2.5  # g N/kg mest
    tan_variation = np.random.normal(0, 0.3, len(days))
    tan_values = np.maximum(1.0, base_tan + tan_variation)
    
    # pH waarden (realistisch bereik)
    ph_values = np.random.normal(7.6, 0.2, len(days))
    ph_values = np.clip(ph_values, 7.0, 8.2)
    
    # Temperatuur waarden (°C)
    temp_values = np.random.normal(10, 2, len(days))
    temp_values = np.maximum(5, temp_values)
    
    # Maak CSV string
    csv_lines = ['Dag,TAN_g_N_per_kg,pH,Temperatuur_C']
    
    for i, day in enumerate(days):
        line = f"{day},{tan_values[i]:.2f},{ph_values[i]:.2f},{temp_values[i]:.1f}"
        csv_lines.append(line)
    
    return '\n'.join(csv_lines)

if __name__ == "__main__":
    # Test conversie functies
    print("=== TAN EENHEID CONVERSIE TEST ===")
    
    # Test waarden
    test_tan_g_per_kg = 2.5  # g N/kg mest
    
    print(f"Input: {test_tan_g_per_kg} g N/kg mest")
    
    # Conversie naar mol/m³
    tan_mol_per_m3 = convert_tan_g_per_kg_to_mol_per_m3(test_tan_g_per_kg)
    print(f"Geconverteerd: {tan_mol_per_m3:.3f} mol/m³")
    
    # Terug conversie
    tan_back = convert_tan_mol_per_m3_to_g_per_kg(tan_mol_per_m3)
    print(f"Terug geconverteerd: {tan_back:.3f} g N/kg mest")
    
    # Validatie
    validation = validate_tan_value(test_tan_g_per_kg)
    print(f"Validatie: {validation}")
    
    # Realistische ranges
    ranges = get_realistic_tan_ranges()
    print(f"Realistische ranges: {ranges}")
    
    print("\n=== VOORBEELD CSV GEGENEREERD ===")
    csv_content = update_csv_example_with_correct_units()
    print(csv_content[:200] + "...")  # Eerste 200 karakters

