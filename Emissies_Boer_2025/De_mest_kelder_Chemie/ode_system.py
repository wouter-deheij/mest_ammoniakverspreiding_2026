"""
ODE Systeem Module voor Mestkelder Fed-batch Bioreactor Model

Deze module bevat:
- Fed-batch reactor massa balansen
- ODE systeem definitie
- Runge-Kutta 45 oplossing
- Temperatuur en pH functies
"""

import numpy as np
from scipy.integrate import solve_ivp
from typing import Dict, List, Tuple, Callable, Union
from kinetics import (urease_kinetics, mineralization_kinetics, 
                     ammonia_emission_rate, get_animal_parameters)

class TemperaturePHFunctions:
    """Klasse voor het definiëren van temperatuur en pH functies."""
    
    @staticmethod
    def constant_value(value: float) -> Callable[[float], float]:
        """Constante waarde functie."""
        return lambda t: value
    
    @staticmethod
    def linear_change(start_value: float, end_value: float, 
                     duration: float) -> Callable[[float], float]:
        """Lineaire verandering functie."""
        def linear_func(t):
            if t >= duration:
                return end_value
            return start_value + (end_value - start_value) * t / duration
        return linear_func
    
    @staticmethod
    def seasonal_pattern(mean_value: float, amplitude: float, 
                        phase_shift: float = 0) -> Callable[[float], float]:
        """Seizoenspatroon (sinusoïdaal) functie."""
        def seasonal_func(t):
            return mean_value + amplitude * np.sin(2 * np.pi * t / 365 + phase_shift)
        return seasonal_func
    
    @staticmethod
    def user_defined_interpolation(time_points: List[float], 
                                 values: List[float]) -> Callable[[float], float]:
        """Gebruiker-gedefinieerde interpolatie functie."""
        def interpolation_func(t):
            return np.interp(t, time_points, values)
        return interpolation_func

class FedBatchReactor:
    """Fed-batch reactor model voor mestkelder simulatie."""
    
    def __init__(self, animal_type: str, simulation_params: Dict):
        """
        Initialiseer de Fed-batch reactor.
        
        Parameters:
        -----------
        animal_type : str
            Type dier ('melkvee', 'varkens', 'kalveren')
        simulation_params : Dict
            Simulatie parameters
        """
        self.animal_type = animal_type
        self.animal_params = get_animal_parameters(animal_type)
        self.simulation_params = simulation_params
        
        # Extracteer parameters
        self.daily_production = simulation_params.get('daily_production', 
                                                    self.animal_params['composition']['daily_production'])
        self.tan_input = simulation_params.get('tan_input', 
                                             self.animal_params['composition']['tan_input'])
        self.urea_input = simulation_params.get('urea_input', 
                                              self.animal_params['composition']['urea_input'])
        self.organic_n_input = simulation_params.get('organic_n_input', 
                                                   self.animal_params['composition']['organic_n_input'])
        self.emission_factor = simulation_params.get('emission_factor', 10.0)
        
        # pH en temperatuur functies
        self.ph_function = simulation_params['ph_function']
        self.temp_function = simulation_params['temp_function']
        
        # Conversie factoren
        self.urea_mw = 60.06  # g/mol
        self.n_mw = 14.007    # g/mol
        self.urea_n_factor = 2 * self.n_mw / self.urea_mw  # 2 N atomen per ureum
    
    def ode_system(self, t: float, y: np.ndarray) -> np.ndarray:
        """
        Definieer het ODE systeem voor de Fed-batch reactor.
        
        Parameters:
        -----------
        t : float
            Tijd in dagen
        y : np.ndarray
            Toestandsvector [Volume, TAN, Ureum, Organische_N]
            
        Returns:
        --------
        np.ndarray
            Afgeleide vector [dV/dt, dTAN/dt, dUreum/dt, dOrg_N/dt]
        """
        volume, tan_conc, urea_conc, organic_n_conc = y
        
        # Voorkom negatieve waarden
        volume = max(volume, 0.1)  # Minimum volume
        tan_conc = max(tan_conc, 0.0)
        urea_conc = max(urea_conc, 0.0)
        organic_n_conc = max(organic_n_conc, 0.0)
        
        # Huidige pH en temperatuur
        current_ph = self.ph_function(t)
        current_temp = self.temp_function(t)
        
        # Dagelijkse toevoer (kg/dag)
        Q_in = self.daily_production
        
        # Input concentraties (g N/kg)
        tan_in = self.tan_input
        urea_in = self.urea_input
        organic_n_in = self.organic_n_input
        
        # Converteer ureum concentratie naar mmol/L voor kinetiek
        # Aanname: mestdichtheid ≈ 1 kg/L
        urea_mmol_per_l = (urea_conc * 1000) / self.urea_mw  # g/kg -> mmol/L
        
        # Reactiesnelheden
        # Urease kinetiek: mmol urea/kg/min -> g N/kg/dag
        urease_rate_mmol = urease_kinetics(urea_mmol_per_l, current_ph, 
                                         current_temp, self.animal_type)
        urease_rate = urease_rate_mmol * (self.urea_n_factor * self.urea_mw / 1000) * 1440  # min->dag
        
        # Mineralisatie kinetiek: g N/kg/dag
        mineralization_rate = mineralization_kinetics(organic_n_conc, current_ph, 
                                                     current_temp, self.animal_type)
        
        # Ammoniak emissie: g N/dag (totaal, niet per kg)
        emission_rate_total = ammonia_emission_rate(tan_conc, self.emission_factor, 
                                                  current_ph, current_temp)
        emission_rate_conc = emission_rate_total / volume if volume > 0 else 0  # g N/kg/dag
        
        # Massa balansen
        # Volume balans (L/dag)
        dV_dt = Q_in  # Aanname: 1 kg mest ≈ 1 L
        
        # TAN balans (g N/kg/dag)
        tan_input_rate = (Q_in * tan_in) / volume if volume > 0 else 0
        tan_dilution = -tan_conc * dV_dt / volume if volume > 0 else 0
        dTAN_dt = tan_input_rate + tan_dilution + urease_rate + mineralization_rate - emission_rate_conc
        
        # Ureum balans (g N/kg/dag)
        urea_input_rate = (Q_in * urea_in) / volume if volume > 0 else 0
        urea_dilution = -urea_conc * dV_dt / volume if volume > 0 else 0
        dUrea_dt = urea_input_rate + urea_dilution - urease_rate
        
        # Organische N balans (g N/kg/dag)
        organic_input_rate = (Q_in * organic_n_in) / volume if volume > 0 else 0
        organic_dilution = -organic_n_conc * dV_dt / volume if volume > 0 else 0
        dOrganic_N_dt = organic_input_rate + organic_dilution - mineralization_rate
        
        return np.array([dV_dt, dTAN_dt, dUrea_dt, dOrganic_N_dt])
    
    def solve(self, t_span: Tuple[float, float], t_eval: np.ndarray, 
              initial_conditions: Dict[str, float]) -> Dict:
        """
        Los het ODE systeem op met Runge-Kutta 45.
        
        Parameters:
        -----------
        t_span : Tuple[float, float]
            Tijd interval (start, eind) in dagen
        t_eval : np.ndarray
            Tijdpunten voor evaluatie
        initial_conditions : Dict[str, float]
            Beginvoorwaarden
            
        Returns:
        --------
        Dict
            Oplossing met tijdreeksen
        """
        # Beginvoorwaarden
        y0 = np.array([
            initial_conditions.get('volume', 0.1),  # L
            initial_conditions.get('tan', 0.0),     # g N/kg
            initial_conditions.get('urea', 0.0),    # g N/kg
            initial_conditions.get('organic_n', 0.0)  # g N/kg
        ])
        
        # Los ODE op met RK45
        try:
            solution = solve_ivp(
                self.ode_system,
                t_span,
                y0,
                t_eval=t_eval,
                method='RK45',
                rtol=1e-6,
                atol=1e-8,
                max_step=0.1  # Maximum stapgrootte van 0.1 dag
            )
            
            if not solution.success:
                raise RuntimeError(f"ODE oplossing gefaald: {solution.message}")
            
            # Organiseer resultaten
            results = {
                'time': solution.t,
                'volume': solution.y[0],
                'tan_concentration': solution.y[1],
                'urea_concentration': solution.y[2],
                'organic_n_concentration': solution.y[3],
                'success': True,
                'message': 'Oplossing succesvol'
            }
            
            # Bereken totale hoeveelheden
            results['total_tan'] = results['tan_concentration'] * results['volume'] / 1000  # kg N
            results['total_urea'] = results['urea_concentration'] * results['volume'] / 1000  # kg N
            results['total_organic_n'] = results['organic_n_concentration'] * results['volume'] / 1000  # kg N
            
            # Bereken pH en temperatuur tijdreeksen
            results['ph'] = np.array([self.ph_function(t) for t in solution.t])
            results['temperature'] = np.array([self.temp_function(t) for t in solution.t])
            
            # Bereken reactiesnelheden
            results['urease_rates'] = []
            results['mineralization_rates'] = []
            results['emission_rates'] = []
            
            for i, t in enumerate(solution.t):
                ph = results['ph'][i]
                temp = results['temperature'][i]
                tan = results['tan_concentration'][i]
                urea = results['urea_concentration'][i]
                org_n = results['organic_n_concentration'][i]
                
                # Urease rate
                urea_mmol = (urea * 1000) / self.urea_mw
                urease_rate = urease_kinetics(urea_mmol, ph, temp, self.animal_type)
                results['urease_rates'].append(urease_rate)
                
                # Mineralization rate
                min_rate = mineralization_kinetics(org_n, ph, temp, self.animal_type)
                results['mineralization_rates'].append(min_rate)
                
                # Emission rate
                em_rate = ammonia_emission_rate(tan, self.emission_factor, ph, temp)
                results['emission_rates'].append(em_rate)
            
            results['urease_rates'] = np.array(results['urease_rates'])
            results['mineralization_rates'] = np.array(results['mineralization_rates'])
            results['emission_rates'] = np.array(results['emission_rates'])
            
            return results
            
        except Exception as e:
            return {
                'success': False,
                'message': f'Fout bij ODE oplossing: {str(e)}',
                'time': np.array([]),
                'volume': np.array([]),
                'tan_concentration': np.array([]),
                'urea_concentration': np.array([]),
                'organic_n_concentration': np.array([])
            }

def create_ph_function(method: str, parameters: Dict) -> Callable[[float], float]:
    """
    Maak een pH functie op basis van de gekozen methode.
    
    Parameters:
    -----------
    method : str
        Methode ('constant', 'linear', 'seasonal', 'interpolation')
    parameters : Dict
        Parameters voor de gekozen methode
        
    Returns:
    --------
    Callable[[float], float]
        pH functie
    """
    if method == 'constant':
        return TemperaturePHFunctions.constant_value(parameters['value'])
    elif method == 'linear':
        return TemperaturePHFunctions.linear_change(
            parameters['start_value'], parameters['end_value'], parameters['duration'])
    elif method == 'seasonal':
        return TemperaturePHFunctions.seasonal_pattern(
            parameters['mean_value'], parameters['amplitude'], 
            parameters.get('phase_shift', 0))
    elif method == 'interpolation':
        return TemperaturePHFunctions.user_defined_interpolation(
            parameters['time_points'], parameters['values'])
    else:
        raise ValueError(f"Onbekende pH methode: {method}")

def create_temperature_function(method: str, parameters: Dict) -> Callable[[float], float]:
    """
    Maak een temperatuur functie op basis van de gekozen methode.
    
    Parameters:
    -----------
    method : str
        Methode ('constant', 'linear', 'seasonal', 'interpolation')
    parameters : Dict
        Parameters voor de gekozen methode
        
    Returns:
    --------
    Callable[[float], float]
        Temperatuur functie
    """
    if method == 'constant':
        return TemperaturePHFunctions.constant_value(parameters['value'])
    elif method == 'linear':
        return TemperaturePHFunctions.linear_change(
            parameters['start_value'], parameters['end_value'], parameters['duration'])
    elif method == 'seasonal':
        return TemperaturePHFunctions.seasonal_pattern(
            parameters['mean_value'], parameters['amplitude'], 
            parameters.get('phase_shift', 0))
    elif method == 'interpolation':
        return TemperaturePHFunctions.user_defined_interpolation(
            parameters['time_points'], parameters['values'])
    else:
        raise ValueError(f"Onbekende temperatuur methode: {method}")

# Test functie
if __name__ == "__main__":
    print("Test van ODE systeem:")
    
    # Test parameters
    simulation_params = {
        'daily_production': 45.0,
        'tan_input': 3.0,
        'urea_input': 2.0,
        'organic_n_input': 4.0,
        'emission_factor': 10.0,
        'ph_function': TemperaturePHFunctions.constant_value(7.0),
        'temp_function': TemperaturePHFunctions.constant_value(20.0)
    }
    
    # Maak reactor
    reactor = FedBatchReactor('melkvee', simulation_params)
    
    # Simulatie instellingen
    t_span = (0, 30)  # 30 dagen
    t_eval = np.linspace(0, 30, 31)  # Dagelijkse output
    initial_conditions = {
        'volume': 0.1,
        'tan': 0.0,
        'urea': 0.0,
        'organic_n': 0.0
    }
    
    # Los op
    results = reactor.solve(t_span, t_eval, initial_conditions)
    
    if results['success']:
        print(f"Simulatie succesvol voltooid")
        print(f"Eindvolume: {results['volume'][-1]:.1f} L")
        print(f"Eind TAN concentratie: {results['tan_concentration'][-1]:.2f} g N/kg")
        print(f"Eind ureum concentratie: {results['urea_concentration'][-1]:.2f} g N/kg")
        print(f"Eind organische N concentratie: {results['organic_n_concentration'][-1]:.2f} g N/kg")
    else:
        print(f"Simulatie gefaald: {results['message']}")

