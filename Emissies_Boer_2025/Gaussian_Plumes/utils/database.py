"""
Database utilities voor parameter opslag en laden
"""

import pandas as pd
import os
from datetime import datetime
from typing import Dict, Any, List, Optional
import streamlit as st


class ParameterDatabase:
    """
    Klasse voor het beheren van parameter opslag in CSV formaat
    """
    
    def __init__(self, db_path: str = "data/parameters.csv"):
        self.db_path = db_path
        self.ensure_database_exists()
    
    def ensure_database_exists(self):
        """
        Zorgt ervoor dat de database bestaat, maakt deze aan als dat niet het geval is
        """
        if not os.path.exists(self.db_path):
            # Maak directory als deze niet bestaat
            os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
            
            # Maak lege database met headers
            default_data = {
                'name': [],
                'timestamp': [],
                'model_type': [],
                'n_cows': [],
                'emission_per_cow': [],
                'wind_speed': [],
                'source_height': [],
                'stability_class': [],
                'y_position': [],
                'z_position': [],
                'r_a': [],
                'r_b': [],
                'r_c': [],
                'description': []
            }
            
            df = pd.DataFrame(default_data)
            df.to_csv(self.db_path, index=False)
    
    def load_parameters(self) -> pd.DataFrame:
        """
        Laadt alle parameters uit de database
        
        Returns:
            DataFrame met alle opgeslagen parameters
        """
        try:
            return pd.read_csv(self.db_path)
        except Exception as e:
            st.error(f"Fout bij laden database: {e}")
            return pd.DataFrame()
    
    def save_parameters(self, name: str, parameters: Dict[str, Any], 
                       model_type: str, description: str = "") -> bool:
        """
        Sla parameters op in CSV database
        
        Args:
            name: Naam van de configuratie
            parameters: Dictionary met alle parameters (inclusief Monte Carlo)
        """
        try:
            # Lees bestaande data
            if os.path.exists(self.db_path):
                df = pd.read_csv(self.db_path)
            else:
                df = pd.DataFrame()
            
            # Maak nieuwe rij
            new_row = {
                'name': name,
                'n_cows': parameters.get('n_cows', 550),
                'emission_per_cow': parameters.get('emission_per_cow', 0.000284),
                'wind_speed': parameters.get('wind_speed', 5.0),
                'source_height': parameters.get('source_height', 5.0),
                'stability_class': parameters.get('stability_class', 'D'),
                'y_position': parameters.get('y_position', 0),
                'z_position': parameters.get('z_position', 1),
                'r_a': parameters.get('r_a', 116),
                'r_b': parameters.get('r_b', 0),
                'r_c': parameters.get('r_c', 0),
                'use_background': parameters.get('use_background', False),
                'background_concentration': parameters.get('background_concentration', 5.0),
                # Monte Carlo parameters (nieuw in v2.2)
                'use_monte_carlo': parameters.get('use_monte_carlo', False),
                'mc_n_simulations': parameters.get('mc_n_simulations', 500),
                'mc_emission_mean': parameters.get('mc_emission_mean', parameters.get('emission_per_cow', 0.000284)),
                'mc_emission_std': parameters.get('mc_emission_std', 0.000050),
                'mc_wind_mean': parameters.get('mc_wind_mean', parameters.get('wind_speed', 5.0)),
                'mc_wind_std': parameters.get('mc_wind_std', 1.5),
                'model_type': model_type,
                'description': description
            }
            
            # Voeg toe aan DataFrame
            df = pd.concat([df, pd.DataFrame([new_row])], ignore_index=True)
            
            # Sla op
            df.to_csv(self.db_path, index=False)
            
            return True
            
        except Exception as e:
            st.error(f"Fout bij opslaan parameters: {e}")
            return False
    
    def load_configuration(self, name: str) -> Dict[str, Any]:
        """
        Laadt een configuratie uit de database
        
        Args:
            name: Naam van de configuratie
            
        Returns:
            Dictionary met parameters of None als niet gevonden
        """
        try:
            df = self.load_parameters()
            
            if name in df['name'].values:
                row = df[df['name'] == name].iloc[0]
                
                config = {
                    'model_type': row['model_type'],
                    'n_cows': int(row['n_cows']),
                    'emission_per_cow': float(row['emission_per_cow']),
                    'wind_speed': float(row['wind_speed']),
                    'source_height': float(row['source_height']),
                    'stability_class': row['stability_class'],
                    'y_position': int(row['y_position']),
                    'z_position': int(row['z_position']),
                    # Gebruik default waarden als parameters ontbreken
                    'r_a': float(row.get('r_a', 116)) if pd.notna(row.get('r_a', 116)) else 116,
                    'r_b': float(row.get('r_b', 0)) if pd.notna(row.get('r_b', 0)) else 0,
                    'r_c': float(row.get('r_c', 0)) if pd.notna(row.get('r_c', 0)) else 0,
                    'use_background': bool(row.get('use_background', False)) if pd.notna(row.get('use_background', False)) else False,
                    'background_concentration': float(row.get('background_concentration', 5.0)) if pd.notna(row.get('background_concentration', 5.0)) else 5.0,
                    # Monte Carlo parameters (v2.2)
                    'use_monte_carlo': bool(row.get('use_monte_carlo', False)) if pd.notna(row.get('use_monte_carlo', False)) else False,
                    'mc_n_simulations': int(row.get('mc_n_simulations', 500)) if pd.notna(row.get('mc_n_simulations', 500)) else 500,
                    'mc_emission_mean': float(row.get('mc_emission_mean', row['emission_per_cow'])) if pd.notna(row.get('mc_emission_mean', row['emission_per_cow'])) else float(row['emission_per_cow']),
                    'mc_emission_std': float(row.get('mc_emission_std', 0.000050)) if pd.notna(row.get('mc_emission_std', 0.000050)) else 0.000050,
                    'mc_wind_mean': float(row.get('mc_wind_mean', row['wind_speed'])) if pd.notna(row.get('mc_wind_mean', row['wind_speed'])) else float(row['wind_speed']),
                    'mc_wind_std': float(row.get('mc_wind_std', 1.5)) if pd.notna(row.get('mc_wind_std', 1.5)) else 1.5,
                    'description': row.get('description', '')
                }
                
                return config
            else:
                return None
                
        except Exception as e:
            st.error(f"Fout bij laden configuratie: {e}")
            return None
    
    def delete_configuration(self, name: str) -> bool:
        """
        Verwijdert een configuratie uit de database
        
        Args:
            name: Naam van de configuratie
            
        Returns:
            True als succesvol verwijderd
        """
        try:
            df = self.load_parameters()
            
            if name in df['name'].values:
                df = df[df['name'] != name]
                df.to_csv(self.db_path, index=False)
                return True
            else:
                return False
                
        except Exception as e:
            st.error(f"Fout bij verwijderen configuratie: {e}")
            return False
    
    def get_configuration_names(self) -> List[str]:
        """
        Haalt alle configuratienamen op
        
        Returns:
            Lijst met configuratienamen
        """
        try:
            df = self.load_parameters()
            return df['name'].tolist()
        except:
            return []
    
    def get_configurations_by_model(self, model_type: str) -> List[str]:
        """
        Haalt configuraties op voor een specifiek modeltype
        
        Args:
            model_type: Type model
            
        Returns:
            Lijst met configuratienamen voor dat modeltype
        """
        try:
            df = self.load_parameters()
            filtered_df = df[df['model_type'] == model_type]
            return filtered_df['name'].tolist()
        except:
            return []
    
    def export_to_excel(self, filename: str) -> bool:
        """
        Exporteert database naar Excel bestand
        
        Args:
            filename: Naam van het Excel bestand
            
        Returns:
            True als succesvol geëxporteerd
        """
        try:
            df = self.load_parameters()
            df.to_excel(filename, index=False)
            return True
        except Exception as e:
            st.error(f"Fout bij exporteren naar Excel: {e}")
            return False
    
    def import_from_excel(self, filename: str) -> bool:
        """
        Importeert configuraties uit Excel bestand
        
        Args:
            filename: Naam van het Excel bestand
            
        Returns:
            True als succesvol geïmporteerd
        """
        try:
            new_df = pd.read_excel(filename)
            existing_df = self.load_parameters()
            
            # Combineer DataFrames
            combined_df = pd.concat([existing_df, new_df], ignore_index=True)
            
            # Verwijder duplicaten gebaseerd op naam
            combined_df = combined_df.drop_duplicates(subset=['name'], keep='last')
            
            # Sla op
            combined_df.to_csv(self.db_path, index=False)
            
            return True
        except Exception as e:
            st.error(f"Fout bij importeren uit Excel: {e}")
            return False
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Haalt statistieken op over de database
        
        Returns:
            Dictionary met statistieken
        """
        try:
            df = self.load_parameters()
            
            stats = {
                'total_configurations': len(df),
                'model_type_counts': df['model_type'].value_counts().to_dict(),
                'stability_class_counts': df['stability_class'].value_counts().to_dict(),
                'avg_cows': df['n_cows'].mean(),
                'avg_wind_speed': df['wind_speed'].mean(),
                'latest_entry': df['timestamp'].max() if len(df) > 0 else None
            }
            
            return stats
            
        except Exception as e:
            st.error(f"Fout bij ophalen statistieken: {e}")
            return {}
    
    def create_preset_configurations(self):
        """
        Maakt standaard preset configuraties aan
        """
        presets = [
            {
                'name': 'Standaard_Melkvee',
                'model_type': 'Klassiek Gaussian Plume',
                'parameters': {
                    'n_cows': 550,
                    'emission_per_cow': 0.000284,
                    'wind_speed': 5.0,
                    'source_height': 2.0,
                    'stability_class': 'D',
                    'y_position': 0,
                    'z_position': 1,
                    'r_a': 116,
                    'r_b': 0,
                    'r_c': 0
                },
                'description': 'Standaard configuratie voor melkveestal'
            },
            {
                'name': 'Grote_Moderne_Stal',
                'model_type': 'Gaussian Plume met Reflectie',
                'parameters': {
                    'n_cows': 1200,
                    'emission_per_cow': 0.000284,
                    'wind_speed': 4.0,
                    'source_height': 8.0,
                    'stability_class': 'D',
                    'y_position': 0,
                    'z_position': 1,
                    'r_a': 116,
                    'r_b': 0,
                    'r_c': 0
                },
                'description': 'Grote moderne stal met hoge nok'
            },
            {
                'name': 'Depositie_Grasland',
                'model_type': 'Gaussian Plume met Depositie',
                'parameters': {
                    'n_cows': 800,
                    'emission_per_cow': 0.000284,
                    'wind_speed': 3.0,
                    'source_height': 3.0,
                    'stability_class': 'E',
                    'y_position': 0,
                    'z_position': 1,
                    'r_a': 116,
                    'r_b': 10,
                    'r_c': 50
                },
                'description': 'Scenario met depositie op grasland'
            }
        ]
        
        for preset in presets:
            # Controleer of preset al bestaat
            if preset['name'] not in self.get_configuration_names():
                self.save_parameters(
                    preset['name'],
                    preset['parameters'],
                    preset['model_type'],
                    preset['description']
                )

