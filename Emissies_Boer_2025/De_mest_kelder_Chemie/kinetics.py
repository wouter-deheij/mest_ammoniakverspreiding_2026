"""
Biochemische Kinetiek Module voor Mestkelder Fed-batch Bioreactor Model

Deze module bevat alle kinetische functies voor:
- Urease-gekatalyseerde ureum hydrolyse
- Mineralisatie van organische stikstof
- pH en temperatuur afhankelijkheid
- Diersoort-specifieke parameters
"""

import numpy as np
from typing import Dict, Tuple, Union

# Diersoort-specifieke parameters
ANIMAL_PARAMETERS = {
    'melkvee': {
        'urease': {
            'vmax': 20.0,  # mmol urea/kg/min (aangepast voor melkvee)
            'km': 80.0,    # mmol urea/L
            'optimal_ph': 7.5,
            'optimal_temp': 25.0,  # °C
            'ph_range': 1.5,       # pH range voor activiteit
            'temp_activation_energy': 50000,  # J/mol
        },
        'mineralization': {
            'k_min': 0.003,  # dag^-1 (eerste-orde snelheidsconstante)
            'optimal_ph': 7.0,
            'optimal_temp': 25.0,
            'ph_range': 1.0,
            'temp_activation_energy': 45000,
        },
        'composition': {
            'daily_production': 45.0,  # kg/dag
            'tan_input': 3.0,          # g N/kg
            'urea_input': 2.0,         # g N/kg
            'organic_n_input': 4.0,    # g N/kg
        }
    },
    'varkens': {
        'urease': {
            'vmax': 26.9,  # mmol urea/kg/min (uit literatuur)
            'km': 99.7,    # mmol urea/L
            'optimal_ph': 6.71,
            'optimal_temp': 35.0,
            'ph_range': 1.2,
            'temp_activation_energy': 52000,
        },
        'mineralization': {
            'k_min': 0.004,  # dag^-1
            'optimal_ph': 6.5,
            'optimal_temp': 30.0,
            'ph_range': 1.0,
            'temp_activation_energy': 48000,
        },
        'composition': {
            'daily_production': 6.5,   # kg/dag
            'tan_input': 4.5,          # g N/kg
            'urea_input': 3.0,         # g N/kg
            'organic_n_input': 3.0,    # g N/kg
        }
    },
    'kalveren': {
        'urease': {
            'vmax': 15.0,  # mmol urea/kg/min (lager dan volwassen runderen)
            'km': 70.0,    # mmol urea/L
            'optimal_ph': 7.2,
            'optimal_temp': 25.0,
            'ph_range': 1.3,
            'temp_activation_energy': 48000,
        },
        'mineralization': {
            'k_min': 0.0025,  # dag^-1
            'optimal_ph': 7.0,
            'optimal_temp': 25.0,
            'ph_range': 1.0,
            'temp_activation_energy': 43000,
        },
        'composition': {
            'daily_production': 20.0,  # kg/dag
            'tan_input': 2.25,         # g N/kg
            'urea_input': 1.5,         # g N/kg
            'organic_n_input': 3.0,    # g N/kg
        }
    }
}

def ph_effect(ph: float, optimal_ph: float, ph_range: float) -> float:
    """
    Berekent het pH-effect op enzymatische activiteit.
    
    Gebruikt een Gaussische functie gecentreerd rond de optimale pH.
    
    Parameters:
    -----------
    ph : float
        Huidige pH waarde
    optimal_ph : float
        Optimale pH voor maximale activiteit
    ph_range : float
        pH range waarin significante activiteit optreedt
        
    Returns:
    --------
    float
        pH effect factor (0-1)
    """
    return np.exp(-0.5 * ((ph - optimal_ph) / ph_range) ** 2)

def temperature_effect(temp_celsius: float, optimal_temp: float, 
                      activation_energy: float) -> float:
    """
    Berekent het temperatuureffect op biochemische reacties.
    
    Gebruikt een aangepaste Arrhenius-vergelijking met optimale temperatuur.
    
    Parameters:
    -----------
    temp_celsius : float
        Temperatuur in Celsius
    optimal_temp : float
        Optimale temperatuur in Celsius
    activation_energy : float
        Activeringsenergie in J/mol
        
    Returns:
    --------
    float
        Temperatuur effect factor
    """
    R = 8.314  # J/(mol·K)
    T = temp_celsius + 273.15  # Kelvin
    T_opt = optimal_temp + 273.15  # Kelvin
    
    # Arrhenius effect
    arrhenius_factor = np.exp(-activation_energy / R * (1/T - 1/T_opt))
    
    # Enzyme deactivation at high temperatures
    if temp_celsius > optimal_temp + 15:
        deactivation = np.exp(-0.1 * (temp_celsius - optimal_temp - 15))
        arrhenius_factor *= deactivation
    
    return arrhenius_factor

def urease_kinetics(urea_conc: float, ph: float, temp: float, 
                   animal_type: str) -> float:
    """
    Berekent de urease reactiesnelheid volgens Michaelis-Menten kinetiek.
    
    Parameters:
    -----------
    urea_conc : float
        Ureum concentratie in mmol/L
    ph : float
        pH van de mest
    temp : float
        Temperatuur in Celsius
    animal_type : str
        Type dier ('melkvee', 'varkens', 'kalveren')
        
    Returns:
    --------
    float
        Reactiesnelheid in mmol urea/kg/min
    """
    params = ANIMAL_PARAMETERS[animal_type]['urease']
    
    # Michaelis-Menten kinetiek
    vmax = params['vmax']
    km = params['km']
    base_rate = (vmax * urea_conc) / (km + urea_conc)
    
    # pH en temperatuur effecten
    ph_factor = ph_effect(ph, params['optimal_ph'], params['ph_range'])
    temp_factor = temperature_effect(temp, params['optimal_temp'], 
                                   params['temp_activation_energy'])
    
    return base_rate * ph_factor * temp_factor

def mineralization_kinetics(organic_n_conc: float, ph: float, temp: float, 
                           animal_type: str) -> float:
    """
    Berekent de mineralisatie reactiesnelheid (eerste-orde kinetiek).
    
    Parameters:
    -----------
    organic_n_conc : float
        Organische N concentratie in g N/kg
    ph : float
        pH van de mest
    temp : float
        Temperatuur in Celsius
    animal_type : str
        Type dier ('melkvee', 'varkens', 'kalveren')
        
    Returns:
    --------
    float
        Reactiesnelheid in g N/kg/dag
    """
    params = ANIMAL_PARAMETERS[animal_type]['mineralization']
    
    # Eerste-orde kinetiek
    k_min = params['k_min']
    base_rate = k_min * organic_n_conc
    
    # pH en temperatuur effecten
    ph_factor = ph_effect(ph, params['optimal_ph'], params['ph_range'])
    temp_factor = temperature_effect(temp, params['optimal_temp'], 
                                   params['temp_activation_energy'])
    
    return base_rate * ph_factor * temp_factor

def ammonia_emission_rate(tan_conc: float, emission_factor: float, 
                         ph: float, temp: float) -> float:
    """
    Berekent de ammoniak emissiesnelheid.
    
    Parameters:
    -----------
    tan_conc : float
        TAN concentratie in g N/kg
    emission_factor : float
        Emissiefactor in g NH3/dag
    ph : float
        pH van de mest
    temp : float
        Temperatuur in Celsius
        
    Returns:
    --------
    float
        Emissiesnelheid in g N/kg/dag
    """
    # Basis emissiesnelheid proportioneel aan TAN concentratie
    base_emission = emission_factor * (tan_conc / 5.0)  # Genormaliseerd op 5 g N/kg
    
    # pH effect (hoger pH = meer NH3, meer emissie)
    ph_factor = 1.0 + 0.5 * (ph - 7.0)  # Lineair effect rond neutrale pH
    ph_factor = max(0.1, ph_factor)  # Minimum emissiefactor
    
    # Temperatuur effect (hoger T = meer emissie)
    temp_factor = 1.0 + 0.03 * (temp - 20.0)  # 3% per graad boven 20°C
    temp_factor = max(0.1, temp_factor)
    
    # Conversie van g NH3 naar g N (NH3 MW = 17, N MW = 14)
    n_emission_rate = base_emission * ph_factor * temp_factor * (14.0 / 17.0)
    
    return n_emission_rate

def get_animal_parameters(animal_type: str) -> Dict:
    """
    Haalt de parameters op voor een specifiek diertype.
    
    Parameters:
    -----------
    animal_type : str
        Type dier ('melkvee', 'varkens', 'kalveren')
        
    Returns:
    --------
    Dict
        Dictionary met alle parameters voor het diertype
    """
    if animal_type not in ANIMAL_PARAMETERS:
        raise ValueError(f"Onbekend diertype: {animal_type}")
    
    return ANIMAL_PARAMETERS[animal_type].copy()

def validate_parameters(ph: float, temp: float, concentrations: Dict[str, float]) -> bool:
    """
    Valideert of de ingevoerde parameters realistisch zijn.
    
    Parameters:
    -----------
    ph : float
        pH waarde
    temp : float
        Temperatuur in Celsius
    concentrations : Dict[str, float]
        Dictionary met concentraties
        
    Returns:
    --------
    bool
        True als parameters geldig zijn
    """
    # pH validatie
    if not (4.0 <= ph <= 10.0):
        return False
    
    # Temperatuur validatie
    if not (-10.0 <= temp <= 50.0):
        return False
    
    # Concentratie validatie
    for conc in concentrations.values():
        if conc < 0:
            return False
    
    return True

# Test functie
if __name__ == "__main__":
    # Test de kinetische functies
    print("Test van kinetische functies:")
    
    # Test urease kinetiek
    urea_conc = 50.0  # mmol/L
    ph = 7.0
    temp = 25.0
    
    for animal in ['melkvee', 'varkens', 'kalveren']:
        rate = urease_kinetics(urea_conc, ph, temp, animal)
        print(f"Urease rate {animal}: {rate:.3f} mmol/kg/min")
    
    # Test mineralisatie
    org_n_conc = 3.0  # g N/kg
    
    for animal in ['melkvee', 'varkens', 'kalveren']:
        rate = mineralization_kinetics(org_n_conc, ph, temp, animal)
        print(f"Mineralisatie rate {animal}: {rate:.6f} g N/kg/dag")
    
    # Test ammoniak emissie
    tan_conc = 4.0  # g N/kg
    emission_factor = 10.0  # g NH3/dag
    
    emission_rate = ammonia_emission_rate(tan_conc, emission_factor, ph, temp)
    print(f"Ammoniak emissie rate: {emission_rate:.3f} g N/dag")

