"""
Gaussian Plume Model implementaties voor stal emissies
Gebaseerd op de originele code van de gebruiker
"""

import numpy as np
from typing import Tuple, Dict, Any
import pandas as pd


class GaussianPlumeModel:
    """
    Hoofdklasse voor Gaussian Plume modellen met drie varianten:
    1. Klassiek Gaussian Plume (zonder reflectie, zonder depositie)
    2. Gaussian Plume met Reflectie (met grondreflectie)
    3. Gaussian Plume met Depositie (met depositie en reflectie)
    """
    
    def __init__(self):
        self.model_types = {
            "Klassiek Gaussian Plume": "classic",
            "Gaussian Plume met Reflectie": "reflected", 
            "Gaussian Plume met Depositie": "deposition"
        }
    
    @staticmethod
    def sigma_y(x: np.ndarray, stability_class: str) -> np.ndarray:
        """
        Berekent horizontale dispersie coëfficiënt sigma_y
        
        Args:
            x: Afstand van bron (m)
            stability_class: Pasquill-Gifford stabiliteitsklasse (A-F)
            
        Returns:
            sigma_y waarden
        """
        coefficients = {
            'A': (0.22, 0.0001, -0.5),
            'B': (0.16, 0.0001, -0.5),
            'C': (0.11, 0.0001, -0.5),
            'D': (0.08, 0.0001, -0.5),
            'E': (0.06, 0.0001, -0.5),
            'F': (0.04, 0.0001, -0.5)
        }
        
        a, b, c = coefficients[stability_class]
        return a * x * (1 + b * x) ** c
    
    @staticmethod
    def sigma_z(x: np.ndarray, stability_class: str) -> np.ndarray:
        """
        Berekent verticale dispersie coëfficiënt sigma_z
        
        Args:
            x: Afstand van bron (m)
            stability_class: Pasquill-Gifford stabiliteitsklasse (A-F)
            
        Returns:
            sigma_z waarden
        """
        if stability_class == 'A':
            return 0.20 * x
        elif stability_class == 'B':
            return 0.12 * x
        elif stability_class == 'C':
            return 0.08 * x * (1 + 0.0002 * x) ** (-0.5)
        elif stability_class == 'D':
            return 0.06 * x * (1 + 0.0015 * x) ** (-0.5)
        elif stability_class == 'E':
            return 0.03 * x * (1 + 0.0003 * x) ** (-1)
        elif stability_class == 'F':
            return 0.016 * x * (1 + 0.0003 * x) ** (-1)
    
    def concentration_classic(self, x: np.ndarray, y: np.ndarray, z: np.ndarray,
                            Q: float, u: float, H: float, stability_class: str) -> np.ndarray:
        """
        Klassiek Gaussian Plume model zonder reflectie
        
        Args:
            x, y, z: Coördinaten (m)
            Q: Emissiesnelheid (g/s)
            u: Windsnelheid (m/s)
            H: Bronhoogte (m)
            stability_class: Stabiliteitsklasse
            
        Returns:
            Concentratie (µg/m³) - CONSISTENT met praktische waarden
        """
        sig_y = self.sigma_y(x, stability_class)
        sig_z = self.sigma_z(x, stability_class)
        
        # Vermijd deling door nul
        sig_y = np.maximum(sig_y, 1e-10)
        sig_z = np.maximum(sig_z, 1e-10)
        
        # Berekening in g/m³ en directe conversie naar µg/m³
        C_g = (Q / (2 * np.pi * u * sig_y * sig_z)) * \
              np.exp(-(y**2) / (2 * sig_y**2)) * \
              np.exp(-((z - H)**2) / (2 * sig_z**2))
        
        return C_g * 1e6  # Conversie naar µg/m³
    
    def concentration_reflected(self, x: np.ndarray, y: np.ndarray, z: np.ndarray,
                              Q: float, u: float, H: float, stability_class: str) -> np.ndarray:
        """
        Gaussian Plume model met grondreflectie
        
        Args:
            x, y, z: Coördinaten (m)
            Q: Emissiesnelheid (g/s)
            u: Windsnelheid (m/s)
            H: Bronhoogte (m)
            stability_class: Stabiliteitsklasse
            
        Returns:
            Concentratie (µg/m³) - CONSISTENT met praktische waarden
        """
        sig_y = self.sigma_y(x, stability_class)
        sig_z = self.sigma_z(x, stability_class)
        
        # Vermijd deling door nul
        sig_y = np.maximum(sig_y, 1e-10)
        sig_z = np.maximum(sig_z, 1e-10)
        
        # Berekening in g/m³ en directe conversie naar µg/m³
        C_g = (Q / (2 * np.pi * u * sig_y * sig_z)) * \
              np.exp(-(y**2) / (2 * sig_y**2)) * \
              (np.exp(-((z - H)**2) / (2 * sig_z**2)) + 
               np.exp(-((z + H)**2) / (2 * sig_z**2)))
        
        return C_g * 1e6  # Conversie naar µg/m³
    
    def concentration_deposition(self, x: np.ndarray, y: np.ndarray, z: np.ndarray,
                               Q: float, u: float, H: float, stability_class: str,
                               R_a: float = 116, R_b: float = 0, R_c: float = 0) -> np.ndarray:
        """
        Gaussian Plume model met depositie en reflectie
        FYSISCH CORRECT: Met 2π factor voor juiste normalisatie
        
        Args:
            x, y, z: Coördinaten (m)
            Q: Emissiesnelheid (g/s)
            u: Windsnelheid (m/s)
            H: Bronhoogte (m)
            stability_class: Stabiliteitsklasse
            R_a, R_b, R_c: Weerstandsparameters voor depositie (s/m)
            
        Returns:
            Concentratie (µg/m³) - CONSISTENT met praktische waarden
        """
        sig_y = self.sigma_y(x, stability_class)
        sig_z = self.sigma_z(x, stability_class)
        
        # Vermijd deling door nul
        sig_y = np.maximum(sig_y, 1e-10)
        sig_z = np.maximum(sig_z, 1e-10)
        
        # Depositiesnelheid
        lambda_dep = 1 / (R_a + R_b + R_c)
        
        # CORRECTE formule MET 2π factor (fysisch correct)
        term1 = Q / (2 * np.pi * u * sig_y * sig_z)  # MET 2π voor fysische correctheid!
        term2 = np.exp(-(y**2) / (2 * sig_y**2))
        term3 = (np.exp(-((z - H)**2) / (2 * sig_z**2)) + 
                 np.exp(-((z + H)**2) / (2 * sig_z**2)))  # Reflectie term
        term4 = np.exp(-lambda_dep * x / u)
        
        # Berekening in g/m³ en directe conversie naar µg/m³
        C_g = term1 * term2 * term3 * term4
        
        return C_g * 1e6  # Conversie naar µg/m³
    
    def calculate_concentration(self, model_type: str, x: np.ndarray, y: np.ndarray, z: np.ndarray,
                              parameters: Dict[str, Any]) -> np.ndarray:
        """
        Hoofdfunctie voor concentratieberekening
        CONSISTENT: Alle modellen geven µg/m³ terug, eenvoudige achtergrondconcentratie toevoeging
        
        Args:
            model_type: Type model ("classic", "reflected", "deposition")
            x, y, z: Coördinaten arrays
            parameters: Dictionary met modelparameters
            
        Returns:
            Concentratie array (µg/m³) inclusief eventuele achtergrondconcentratie
        """
        # Bereken totale emissie
        Q = parameters['n_cows'] * parameters['emission_per_cow']
        
        # Selecteer juiste model - ALLE modellen geven nu µg/m³ terug
        if model_type == "classic":
            C_plume = self.concentration_classic(
                x, y, z, Q, parameters['wind_speed'], 
                parameters['source_height'], parameters['stability_class']
            )
            
        elif model_type == "reflected":
            C_plume = self.concentration_reflected(
                x, y, z, Q, parameters['wind_speed'],
                parameters['source_height'], parameters['stability_class']
            )
            
        elif model_type == "deposition":
            # Nu ook µg/m³ (CONSISTENT!)
            C_plume = self.concentration_deposition(
                x, y, z, Q, parameters['wind_speed'],
                parameters['source_height'], parameters['stability_class'],
                parameters.get('r_a', 116), parameters.get('r_b', 0), parameters.get('r_c', 0)
            )
            
        else:
            raise ValueError(f"Onbekend model type: {model_type}")
        
        # Voeg achtergrondconcentratie toe indien gewenst (beide al in µg/m³)
        if parameters.get('use_background', False):
            background_conc = parameters.get('background_concentration', 5.0)
            C_total = C_plume + background_conc
        else:
            C_total = C_plume
            
        return C_total
    
    def calculate_line_data(self, model_type: str, parameters: Dict[str, Any],
                          x_range: Tuple[float, float] = (50, 2000),
                          z_heights: list = [0, 1, 3]) -> Dict[str, np.ndarray]:
        """
        Berekent lijndata voor concentratie vs afstand plots
        
        Args:
            model_type: Type model
            parameters: Modelparameters
            x_range: Bereik voor x-waarden (min, max)
            z_heights: Lijst van hoogtes om te berekenen
            
        Returns:
            Dictionary met x en concentratie arrays voor elke hoogte
        """
        x = np.linspace(x_range[0], x_range[1], 500)
        y = np.full_like(x, parameters['y_position'])
        
        results = {'x': x}
        
        for z_height in z_heights:
            z = np.full_like(x, z_height)
            concentrations = self.calculate_concentration(model_type, x, y, z, parameters)
            results[f'z_{z_height}'] = concentrations
            
        return results
    
    def calculate_heatmap_data(self, model_type: str, parameters: Dict[str, Any],
                             plane: str = "xz", 
                             x_range: Tuple[float, float] = (0, 1000),
                             z_range: Tuple[float, float] = (0, 200),
                             y_range: Tuple[float, float] = (-200, 200),
                             resolution: int = 500) -> Dict[str, np.ndarray]:
        """
        Berekent heatmap data voor 2D visualisaties
        
        Args:
            model_type: Type model
            parameters: Modelparameters
            plane: Vlak voor heatmap ("xz" of "xy")
            x_range, z_range, y_range: Bereiken voor coördinaten
            resolution: Resolutie van de grid
            
        Returns:
            Dictionary met grid coördinaten en concentraties
        """
        if plane == "xz":
            x_vals = np.linspace(x_range[0], x_range[1], resolution)
            z_vals = np.linspace(z_range[0], z_range[1], resolution)
            X, Z = np.meshgrid(x_vals, z_vals)
            Y = np.full_like(X, parameters['y_position'])
            
            concentrations = self.calculate_concentration(model_type, X, Y, Z, parameters)
            
            return {
                'X': X,
                'Z': Z,
                'concentrations': concentrations,
                'x_vals': x_vals,
                'z_vals': z_vals
            }
            
        elif plane == "xy":
            x_vals = np.linspace(x_range[0], x_range[1], resolution)
            y_vals = np.linspace(y_range[0], y_range[1], resolution)
            X, Y = np.meshgrid(x_vals, y_vals)
            Z = np.full_like(X, parameters['z_position'])
            
            concentrations = self.calculate_concentration(model_type, X, Y, Z, parameters)
            
            return {
                'X': X,
                'Y': Y,
                'concentrations': concentrations,
                'x_vals': x_vals,
                'y_vals': y_vals
            }
        else:
            raise ValueError("Plane moet 'xz' of 'xy' zijn")
    
    def calculate_deposition_velocity(self, R_a: float = 116, R_b: float = 0, R_c: float = 0) -> float:
        """
        Berekent depositiesnelheid
        
        Args:
            R_a, R_b, R_c: Weerstandsparameters (s/m)
            
        Returns:
            Depositiesnelheid (m/s)
        """
        return 1 / (R_a + R_b + R_c)
    
    def calculate_deposition_flux(self, parameters: Dict[str, Any],
                                 x_range: Tuple[float, float] = (50, 1000),
                                 y_range: Tuple[float, float] = (-200, 200),
                                 resolution: int = 100) -> Dict[str, np.ndarray]:
        """
        Berekent depositieflux naar de bodem (z=0)
        
        Args:
            parameters: Modelparameters
            x_range, y_range: Bereiken voor berekening
            resolution: Resolutie van de grid
            
        Returns:
            Dictionary met flux data
        """
        if parameters.get('r_a', 116) == 0:
            raise ValueError("Depositie parameters moeten > 0 zijn voor flux berekening")
            
        x_vals = np.linspace(x_range[0], x_range[1], resolution)
        y_vals = np.linspace(y_range[0], y_range[1], resolution)
        X, Y = np.meshgrid(x_vals, y_vals)
        Z = np.zeros_like(X)  # Grondniveau
        
        # Bereken concentratie op grondniveau
        # Bereken concentraties op grondniveau (z=0) - krijgt µg/m³ terug
        concentrations = self.calculate_concentration("deposition", X, Y, Z, parameters)
        
        # Converteer naar g/m³ voor flux berekening (zoals originele code)
        concentrations_g = concentrations / 1e6
        
        # Depositiesnelheid
        vd = self.calculate_deposition_velocity(
            parameters.get('r_a', 116), 
            parameters.get('r_b', 0), 
            parameters.get('r_c', 0)
        )
        
        # Depositieflux = depositiesnelheid * concentratie [g/m²/s]
        flux = vd * concentrations_g
        
        return {
            'X': X,
            'Y': Y,
            'flux': flux,  # g/m²/s
            'flux_kg_ha_yr': flux * 3600 * 24 * 365 * 10,  # kg/ha/jaar
            'x_vals': x_vals,
            'y_vals': y_vals,
            'deposition_velocity': vd
        }
    
    def calculate_cumulative_deposition(self, parameters: Dict[str, Any],
                                      x_max: float = 1000,
                                      y_max: float = 200,
                                      n_points: int = 200) -> Dict[str, np.ndarray]: 
        """
        Berekent cumulatieve depositie als functie van afstand
        
        Args:
            parameters: Modelparameters
            x_max: Maximum afstand voor berekening
            y_max: Maximum laterale afstand voor integratie
            n_points: Aantal punten voor berekening
            
        Returns:
            Dictionary met cumulatieve depositie data
        """
        from scipy.integrate import dblquad
        
        x_range = np.linspace(50, x_max, n_points)
        cumulative_deposition = np.zeros_like(x_range)
        
        # Bereken totale emissie
        Q = parameters['n_cows'] * parameters['emission_per_cow']
        
        # Depositiesnelheid
        vd = self.calculate_deposition_velocity(
            parameters.get('r_a', 116), 
            parameters.get('r_b', 0), 
            parameters.get('r_c', 0)
        )
        
        for i, x_val in enumerate(x_range):
            def integrand(y, x):
                # Bereken concentratie op grondniveau (z=0)
                x_arr = np.array([x])
                y_arr = np.array([y])
                z_arr = np.array([0])
                
                # Gebruik hoofdfunctie die µg/m³ teruggeeft (CONSISTENT)
                C_ug = self.calculate_concentration("deposition", x_arr, y_arr, z_arr, parameters)
                
                # Converteer naar g/m³ voor flux berekening (zoals originele code)
                C_g = C_ug[0] / 1e6
                return vd * C_g  # g/m²/s
            
            # Integreer over y van -y_max tot +y_max en x van 0 tot x_val
            try:
                total_dep, _ = dblquad(integrand, 0, x_val, 
                                     lambda x: -y_max, lambda x: y_max)
                cumulative_deposition[i] = total_dep * 3600 * 24 * 365 / 1000  # kg/jaar
            except:
                cumulative_deposition[i] = 0
        
        return {
            'x': x_range,
            'cumulative_deposition_kg_yr': cumulative_deposition,
            'deposition_velocity_cm_s': vd * 100
        }
    
    def get_emission_info(self, parameters: Dict[str, Any]) -> Dict[str, float]:
        """
        Berekent emissieinformatie
        
        Args:
            parameters: Modelparameters
            
        Returns:
            Dictionary met emissiemetrics
        """
        emission_per_cow = parameters['emission_per_cow']
        n_cows = parameters['n_cows']
        
        total_emission = n_cows * emission_per_cow  # g/s
        yearly_emission = total_emission * 3600 * 24 * 365 / 1000  # kg/jaar
        emission_per_cow_yearly = emission_per_cow * 3600 * 24 * 365 / 1000  # kg/jaar per koe
        
        return {
            'total_emission_gs': total_emission,
            'yearly_emission_kg': yearly_emission,
            'emission_per_cow_yearly_kg': emission_per_cow_yearly
        }

