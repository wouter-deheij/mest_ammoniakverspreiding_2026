"""
Monte Carlo analyse module voor Gaussian Plume Model
Versie 2.2 - Onzekerheidsanalyse voor emissie en windsnelheid parameters
"""

import numpy as np
import pandas as pd
from scipy.stats import truncnorm
from typing import Dict, Any, Tuple, List
import streamlit as st
from .gaussian_models import GaussianPlumeModel


class MonteCarloAnalysis:
    """
    Klasse voor Monte Carlo onzekerheidsanalyse van Gaussian Plume modellen
    """
    
    def __init__(self, model: GaussianPlumeModel):
        self.model = model
        
    def sample_parameters(self, mean: float, std: float, n_samples: int, 
                         lower_bound: float = 0.0) -> np.ndarray:
        """
        Genereer parameter samples uit truncated normal distributie
        
        Args:
            mean: Gemiddelde waarde
            std: Standaarddeviatie
            n_samples: Aantal samples
            lower_bound: Ondergrens (default 0 voor positieve waarden)
            
        Returns:
            Array met parameter samples
        """
        if std <= 0:
            # Geen variatie, return constant array
            return np.full(n_samples, mean)
            
        # Truncated normal voor positieve waarden
        a = (lower_bound - mean) / std
        samples = truncnorm.rvs(a, np.inf, loc=mean, scale=std, size=n_samples)
        
        # Zorg ervoor dat alle waarden positief zijn
        samples = np.maximum(samples, lower_bound)
        
        return samples
    
    def generate_parameter_sets(self, base_parameters: Dict[str, Any], 
                               mc_config: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        Genereer sets van parameters voor Monte Carlo simulatie
        
        Args:
            base_parameters: Basis parameters
            mc_config: Monte Carlo configuratie
            
        Returns:
            List van parameter dictionaries
        """
        n_simulations = mc_config['n_simulations']
        
        # Sample emissie per koe
        emission_samples = self.sample_parameters(
            mc_config['emission_per_cow']['mean'],
            mc_config['emission_per_cow']['std'],
            n_simulations,
            lower_bound=1e-8  # Zeer kleine ondergrens
        )
        
        # Sample windsnelheid
        wind_samples = self.sample_parameters(
            mc_config['wind_speed']['mean'],
            mc_config['wind_speed']['std'],
            n_simulations,
            lower_bound=0.1  # Minimale windsnelheid
        )
        
        # Genereer parameter sets
        parameter_sets = []
        for i in range(n_simulations):
            params = base_parameters.copy()
            params['emission_per_cow'] = emission_samples[i]
            params['wind_speed'] = wind_samples[i]
            parameter_sets.append(params)
            
        return parameter_sets
    
    def run_monte_carlo_line_analysis(self, model_type: str, base_parameters: Dict[str, Any],
                                    mc_config: Dict[str, Any],
                                    x_range: Tuple[float, float] = (50, 2000),
                                    z_heights: List[float] = [0, 1, 3]) -> Dict[str, Any]:
        """
        Voer Monte Carlo analyse uit voor lijndata
        
        Args:
            model_type: Type model
            base_parameters: Basis parameters
            mc_config: Monte Carlo configuratie
            x_range: X-bereik voor berekening
            z_heights: Hoogtes voor berekening
            
        Returns:
            Dictionary met MC resultaten en statistieken
        """
        # Genereer parameter sets
        parameter_sets = self.generate_parameter_sets(base_parameters, mc_config)
        n_simulations = len(parameter_sets)
        
        # X-waarden voor berekening
        x_vals = np.logspace(np.log10(x_range[0]), np.log10(x_range[1]), 100)
        n_points = len(x_vals)
        
        # Initialize result arrays
        results = {}
        for z in z_heights:
            results[f'z_{z}'] = np.zeros((n_simulations, n_points))
        
        # Progress tracking
        if 'progress_bar' in st.session_state:
            progress_bar = st.session_state['progress_bar']
        else:
            progress_bar = st.progress(0)
            st.session_state['progress_bar'] = progress_bar
            
        # Run simulations
        for i, params in enumerate(parameter_sets):
            # Update progress
            progress = (i + 1) / n_simulations
            progress_bar.progress(progress)
            
            # Bereken concentraties voor alle hoogtes
            for j, z in enumerate(z_heights):
                y_vals = np.zeros_like(x_vals)
                z_vals = np.full_like(x_vals, z)
                
                concentrations = self.model.calculate_concentration(
                    model_type, x_vals, y_vals, z_vals, params
                )
                
                results[f'z_{z}'][i, :] = concentrations
        
        # Bereken statistieken
        statistics = self.calculate_statistics(results, x_vals, z_heights)
        
        # Clear progress bar
        progress_bar.empty()
        if 'progress_bar' in st.session_state:
            del st.session_state['progress_bar']
            
        return {
            'x_vals': x_vals,
            'z_heights': z_heights,
            'raw_results': results,
            'statistics': statistics,
            'n_simulations': n_simulations,
            'parameter_info': {
                'emission_mean': mc_config['emission_per_cow']['mean'],
                'emission_std': mc_config['emission_per_cow']['std'],
                'wind_mean': mc_config['wind_speed']['mean'],
                'wind_std': mc_config['wind_speed']['std']
            }
        }
    
    def calculate_statistics(self, results: Dict[str, np.ndarray], 
                           x_vals: np.ndarray, z_heights: List[float]) -> Dict[str, Any]:
        """
        Bereken statistieken van Monte Carlo resultaten
        
        Args:
            results: Raw MC resultaten
            x_vals: X-waarden
            z_heights: Hoogtes
            
        Returns:
            Dictionary met statistieken
        """
        statistics = {}
        
        for z in z_heights:
            key = f'z_{z}'
            data = results[key]  # Shape: (n_simulations, n_points)
            
            # Basis statistieken
            mean = np.mean(data, axis=0)
            std = np.std(data, axis=0)
            median = np.median(data, axis=0)
            
            # Percentiles voor robuuste onzekerheidsbanken
            p2_5 = np.percentile(data, 2.5, axis=0)   # -2σ (~95% interval)
            p16 = np.percentile(data, 16, axis=0)     # -1σ (~68% interval)
            p84 = np.percentile(data, 84, axis=0)     # +1σ (~68% interval)
            p97_5 = np.percentile(data, 97.5, axis=0) # +2σ (~95% interval)
            
            # Min/max voor extreme banken
            min_vals = np.min(data, axis=0)
            max_vals = np.max(data, axis=0)
            
            statistics[key] = {
                'mean': mean,
                'std': std,
                'median': median,
                'percentiles': {
                    'p2_5': p2_5,
                    'p16': p16,
                    'p84': p84,
                    'p97_5': p97_5
                },
                'extremes': {
                    'min': min_vals,
                    'max': max_vals
                },
                'bands': {
                    '1sigma': (p16, p84),
                    '2sigma': (p2_5, p97_5),
                    'minmax': (min_vals, max_vals)
                }
            }
            
        return statistics
    
    def get_parameter_summary(self, mc_config: Dict[str, Any]) -> Dict[str, str]:
        """
        Maak samenvatting van Monte Carlo parameters
        
        Args:
            mc_config: Monte Carlo configuratie
            
        Returns:
            Dictionary met parameter samenvattingen
        """
        emission_mean = mc_config['emission_per_cow']['mean']
        emission_std = mc_config['emission_per_cow']['std']
        emission_cv = (emission_std / emission_mean) * 100 if emission_mean > 0 else 0
        
        wind_mean = mc_config['wind_speed']['mean']
        wind_std = mc_config['wind_speed']['std']
        wind_cv = (wind_std / wind_mean) * 100 if wind_mean > 0 else 0
        
        return {
            'emission_summary': f"{emission_mean:.6f} ± {emission_std:.6f} g/s (CV: {emission_cv:.1f}%)",
            'wind_summary': f"{wind_mean:.1f} ± {wind_std:.1f} m/s (CV: {wind_cv:.1f}%)",
            'n_simulations': str(mc_config['n_simulations'])
        }
    
    def validate_mc_config(self, mc_config: Dict[str, Any]) -> Tuple[bool, str]:
        """
        Valideer Monte Carlo configuratie
        
        Args:
            mc_config: Monte Carlo configuratie
            
        Returns:
            Tuple van (is_valid, error_message)
        """
        try:
            # Check required keys
            required_keys = ['n_simulations', 'emission_per_cow', 'wind_speed']
            for key in required_keys:
                if key not in mc_config:
                    return False, f"Ontbrekende configuratie: {key}"
            
            # Check n_simulations
            n_sim = mc_config['n_simulations']
            if not isinstance(n_sim, int) or n_sim < 10 or n_sim > 10000:
                return False, "Aantal simulaties moet tussen 10 en 10000 zijn"
            
            # Check emission parameters
            emission = mc_config['emission_per_cow']
            if 'mean' not in emission or 'std' not in emission:
                return False, "Emissie parameters moeten 'mean' en 'std' bevatten"
            
            if emission['mean'] <= 0:
                return False, "Emissie gemiddelde moet positief zijn"
            
            if emission['std'] < 0:
                return False, "Emissie standaarddeviatie moet niet-negatief zijn"
            
            # Check wind parameters
            wind = mc_config['wind_speed']
            if 'mean' not in wind or 'std' not in wind:
                return False, "Windsnelheid parameters moeten 'mean' en 'std' bevatten"
            
            if wind['mean'] <= 0:
                return False, "Windsnelheid gemiddelde moet positief zijn"
            
            if wind['std'] < 0:
                return False, "Windsnelheid standaarddeviatie moet niet-negatief zijn"
            
            return True, ""
            
        except Exception as e:
            return False, f"Configuratie validatie fout: {str(e)}"

