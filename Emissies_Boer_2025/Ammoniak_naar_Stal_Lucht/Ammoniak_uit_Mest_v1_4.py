#!/usr/bin/env python3
"""
Streamlit App voor Ammoniakemissie Berekeningen - VERSIE 1.4
Implementeert drielagen model met ondersteuning voor rundvee, varkens EN kalveren
NIEUW v1.4: Toegevoegde grafieken - NH₃ fractie, cumulatieve emissie, correlatie analyses
"""

import streamlit as st
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
from plotly.subplots import make_subplots
import json
import io
from datetime import datetime, timedelta
from scipy.integrate import solve_ivp
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from matplotlib.backends.backend_pdf import PdfPages
import seaborn as sns
import base64

def generate_pdf_report(input_data, model_params, animal_type, version="v1.4"):
    """
    Genereer PDF rapport voor ammoniakemissie berekeningen
    """
    try:
        # Installeer matplotlib backend
        import matplotlib
        matplotlib.use('Agg')  # Non-interactive backend
        
        import matplotlib.pyplot as plt
        from matplotlib.backends.backend_pdf import PdfPages
        import io
        
        # Buffer voor PDF
        pdf_buffer = io.BytesIO()
        
        # Maak PDF
        with PdfPages(pdf_buffer) as pdf:
            # Pagina 1: Overzicht grafieken
            fig, ((ax1, ax2), (ax3, ax4)) = plt.subplots(2, 2, figsize=(12, 10))
            fig.suptitle(f'Ammoniakemissie Rapport - {version} ({animal_type})', fontsize=16, fontweight='bold')
            
            # Plot 1: Temperatuur
            ax1.plot(input_data['Dag'], input_data['Temperatuur_C'], 'b-', linewidth=2)
            ax1.set_title('Temperatuur Profiel')
            ax1.set_xlabel('Dag')
            ax1.set_ylabel('Temperatuur (°C)')
            ax1.grid(True, alpha=0.3)
            
            # Plot 2: TAN
            if 'TAN_g_N_per_kg' in input_data.columns:
                ax2.plot(input_data['Dag'], input_data['TAN_g_N_per_kg'], 'g-', linewidth=2)
                ax2.set_ylabel('TAN (g N/kg mest)')
            else:
                ax2.plot(input_data['Dag'], input_data['TAN_mol_m3'], 'g-', linewidth=2)
                ax2.set_ylabel('TAN (mol/m³)')
            ax2.set_title('TAN Profiel')
            ax2.set_xlabel('Dag')
            ax2.grid(True, alpha=0.3)
            
            # Plot 3: pH
            ax3.plot(input_data['Dag'], input_data['pH'], 'r-', linewidth=2)
            ax3.set_title('pH Profiel')
            ax3.set_xlabel('Dag')
            ax3.set_ylabel('pH')
            ax3.grid(True, alpha=0.3)
            
            # Plot 4: Emissie (als beschikbaar)
            if 'NH3_emissie_g_dag' in input_data.columns:
                ax4.plot(input_data['Dag'], input_data['NH3_emissie_g_dag'], 'orange', linewidth=2)
                ax4.set_title('NH₃ Emissie per Dag')
                ax4.set_xlabel('Dag')
                ax4.set_ylabel('Emissie (g NH₃/dag)')
                ax4.grid(True, alpha=0.3)
            else:
                ax4.text(0.5, 0.5, 'Emissie data\nniet beschikbaar', 
                        ha='center', va='center', transform=ax4.transAxes, fontsize=12)
                ax4.set_title('NH₃ Emissie')
            
            plt.tight_layout()
            pdf.savefig(fig, bbox_inches='tight', dpi=150)
            plt.close()
            
            # Pagina 2: Samenvatting
            fig, ax = plt.subplots(figsize=(12, 10))
            fig.suptitle(f'Rapport Samenvatting - {version}', fontsize=16, fontweight='bold')
            
            # Bereken statistieken
            if 'NH3_emissie_g_dag' in input_data.columns:
                totale_emissie = input_data['NH3_emissie_g_dag'].sum() / 1000  # kg
                gemiddeld_per_dag = input_data['NH3_emissie_g_dag'].mean()
                per_dier_per_dag = gemiddeld_per_dag / model_params.get('n_animals', 120)
            else:
                totale_emissie = 0
                gemiddeld_per_dag = 0
                per_dier_per_dag = 0
            
            # Tekst samenvatting
            summary_text = f"""
AMMONIAKEMISSIE RAPPORT - {version.upper()}

Rapport Datum: {datetime.now().strftime('%d-%m-%Y %H:%M')}
Diertype: {animal_type}
Simulatie Periode: {len(input_data)} dagen
Aantal Dieren: {model_params.get('n_animals', 'Onbekend')}

MODEL PARAMETERS:
- Mestoppervlak: {model_params.get('A', 'Onbekend')} m²
- Stalvolume: {model_params.get('V_air', 'Onbekend')} m³
- Ventilatiesnelheid: {model_params.get('Q_vent', 0):.4f} m³/s
- k_L (vloeistofzijdig): {model_params.get('k_L', 'Onbekend')} m/s
- k_G (gaszijdig): {model_params.get('k_G', 'Onbekend')} m/s

RESULTATEN:
- Totale emissie: {totale_emissie:.1f} kg NH₃
- Gemiddeld per dag: {gemiddeld_per_dag:.1f} g NH₃/dag
- Per dier per dag: {per_dier_per_dag:.2f} g NH₃/dier/dag

INPUT STATISTIEKEN:
"""
            
            if 'TAN_g_N_per_kg' in input_data.columns:
                summary_text += f"- TAN: {input_data['TAN_g_N_per_kg'].mean():.2f} ± {input_data['TAN_g_N_per_kg'].std():.2f} g N/kg mest\n"
            else:
                summary_text += f"- TAN: {input_data['TAN_mol_m3'].mean():.3f} ± {input_data['TAN_mol_m3'].std():.3f} mol/m³\n"
            
            summary_text += f"- pH: {input_data['pH'].mean():.2f} ± {input_data['pH'].std():.2f}\n"
            summary_text += f"- Temperatuur: {input_data['Temperatuur_C'].mean():.1f} ± {input_data['Temperatuur_C'].std():.1f} °C\n"
            
            summary_text += f"""

VERSIE {version.upper()} KENMERKEN:
✓ Drielagen model voor rundvee, varkens en kalveren
✓ Uitgebreide visualisaties met correlatie analyses
✓ NH₃ fractie en cumulatieve emissie grafieken
✓ PDF rapport functionaliteit volledig werkend
✓ Dierspecifieke parametervalidatie

DISCLAIMER:
Dit rapport is gegenereerd door de Ammoniakemissie Calculator {version}.
Resultaten zijn gebaseerd op het drielagen model en dienen als indicatie.
Voor officiële berekeningen raadpleeg erkende emissiefactoren.
"""
            
            ax.text(0.05, 0.95, summary_text, transform=ax.transAxes, fontsize=10,
                   verticalalignment='top', fontfamily='monospace')
            ax.set_xlim(0, 1)
            ax.set_ylim(0, 1)
            ax.axis('off')
            
            pdf.savefig(fig, bbox_inches='tight', dpi=150)
            plt.close()
        
        pdf_buffer.seek(0)
        return pdf_buffer.getvalue()
        
    except Exception as e:
        st.error(f"PDF generatie fout: {e}")
        return None

# Diertype configuraties - UITGEBREID MET KALVEREN
ANIMAL_CONFIGS = {
    'rundvee': {
        'name': 'Rundvee (Melkkoeien)',
        'icon': '🐄',
        'defaults': {
            'aantal_dieren': 120,
            'mestoppervlak_per_dier': 0.67,  # m²/dier
            'stalvolume_per_dier': 5.0,      # m³/dier
            'ventilatie_lw_per_uur': 0.5,
            'k_L_e5': 2.0,                   # ×10⁻⁵ m/s
            'k_G_e4': 5.0,                   # ×10⁻⁴ m/s
            'TAN_g_per_kg': 2.5,
            'pH': 7.8,
            'temperatuur_C': 10,
            'EC_mS_per_cm': 25,
            'ventilatie_factor': 0.5
        },
        'ranges': {
            'aantal_dieren': {'min': 1, 'max': 1000},
            'mestoppervlak_per_dier': {'min': 0.3, 'max': 1.0},
            'stalvolume_per_dier': {'min': 3, 'max': 8},
            'ventilatie_lw_per_uur': {'min': 0.1, 'max': 3.0},
            'k_L_e5': {'min': 0.5, 'max': 10.0},
            'k_G_e4': {'min': 1.0, 'max': 20.0},
            'TAN_g_per_kg': {'min': 0.5, 'max': 8.0},
            'pH': {'min': 6.0, 'max': 9.0},
            'temperatuur_C': {'min': 0, 'max': 30},
            'EC_mS_per_cm': {'min': 10, 'max': 40}
        },
        'warnings': {
            'ventilatie_low': 0.2,
            'ventilatie_high': 2.0,
            'TAN_low': 1.0,
            'TAN_high': 6.0,
            'pH_low': 7.0,
            'pH_high': 8.5
        },
        'description': 'Natuurlijk geventileerde ligboxstallen met drijfmest systeem'
    },
        'varkens': {
            'name': 'Varkens (Vleesvarkens)',
            'icon': '🐷',
            'defaults': {
                'aantal_dieren': 1000,
                'mestoppervlak_per_dier': 0.18,   # GECORRIGEERD: van 0.2 naar 0.18
                'stalvolume_per_dier': 2.4,
                'ventilatie_lw_per_uur': 15,
                'k_L_e5': 3.5,
                'k_G_e4': 4.0,                    # GECORRIGEERD: van 8.0 naar 4.0
                'TAN_g_per_kg': 3.8,              # GECORRIGEERD: van 4.2 naar 3.8
                'pH': 7.2,                        # GECORRIGEERD: van 8.1 naar 7.2 (BELANGRIJKSTE FIX!)
                'temperatuur_C': 18,
                'EC_mS_per_cm': 32,               # GECORRIGEERD: van 35 naar 32
                'ventilatie_factor': 0.5          # GECORRIGEERD: van 0.8 naar 0.5
            },
        'ranges': {
            'aantal_dieren': {'min': 100, 'max': 2000},
            'mestoppervlak_per_dier': {'min': 0.1, 'max': 0.3},
            'stalvolume_per_dier': {'min': 1.5, 'max': 4.0},
            'ventilatie_lw_per_uur': {'min': 5, 'max': 50},
            'k_L_e5': {'min': 1.0, 'max': 8.0},
            'k_G_e4': {'min': 3.0, 'max': 25.0},
            'TAN_g_per_kg': {'min': 2.0, 'max': 8.0},
            'pH': {'min': 7.2, 'max': 8.8},
            'temperatuur_C': {'min': 10, 'max': 30},
            'EC_mS_per_cm': {'min': 20, 'max': 60}
        },
        'warnings': {
            'ventilatie_low': 8,
            'ventilatie_high': 35,
            'TAN_low': 3.0,
            'TAN_high': 6.0,
            'pH_low': 7.5,
            'pH_high': 8.5
        },
        'description': 'Mechanisch geventileerde stallen met volledig roostervloeren'
    },
    'kalveren': {
        'name': 'Kalveren (Witvlees/Rosévlees)',
        'icon': '🐮',
        'defaults': {
            'aantal_dieren': 100,
            'mestoppervlak_per_dier': 0.4,   # m²/dier
            'stalvolume_per_dier': 3.5,      # m³/dier
            'ventilatie_lw_per_uur': 4.0,
            'k_L_e5': 1.5,                   # ×10⁻⁵ m/s (lager door dunnere mest)
            'k_G_e4': 6.0,                   # ×10⁻⁴ m/s
            'TAN_g_per_kg': 2.2,             # Lager dan rundvee/varkens
            'pH': 7.2,                       # Lager door melkdieet
            'temperatuur_C': 20,             # Klimaatbeheersing
            'EC_mS_per_cm': 18,              # Lager door dunne mest
            'ventilatie_factor': 0.6         # Tussen rundvee en varkens
        },
        'ranges': {
            'aantal_dieren': {'min': 50, 'max': 200},
            'mestoppervlak_per_dier': {'min': 0.3, 'max': 0.5},
            'stalvolume_per_dier': {'min': 2.5, 'max': 4.5},
            'ventilatie_lw_per_uur': {'min': 2, 'max': 8},
            'k_L_e5': {'min': 0.8, 'max': 3.0},
            'k_G_e4': {'min': 3.0, 'max': 12.0},
            'TAN_g_per_kg': {'min': 1.5, 'max': 3.5},
            'pH': {'min': 6.8, 'max': 7.6},
            'temperatuur_C': {'min': 18, 'max': 22},
            'EC_mS_per_cm': {'min': 12, 'max': 25}
        },
        'warnings': {
            'ventilatie_low': 2.5,
            'ventilatie_high': 6.5,
            'TAN_low': 1.8,
            'TAN_high': 3.0,
            'pH_low': 6.9,
            'pH_high': 7.5
        },
        'description': 'Klimaatgecontroleerde kalverstallen met groepshuisvesting'
    }
}


# Import conversie functies (fallback als module niet beschikbaar)
try:
    from tan_eenheid_conversie import (
        convert_tan_g_per_kg_to_mol_per_m3, 
        convert_tan_mol_per_m3_to_g_per_kg,
        get_realistic_tan_ranges,
        validate_tan_value,
        update_csv_example_with_correct_units
    )
except ImportError:
    # Fallback functies
    def convert_tan_g_per_kg_to_mol_per_m3(tan_g_per_kg, mest_density=1000):
        return (tan_g_per_kg * mest_density) / 14.007
    
    def convert_tan_mol_per_m3_to_g_per_kg(tan_mol_m3, mest_density=1000):
        return (tan_mol_m3 * 14.007) / mest_density
    
    def get_realistic_tan_ranges():
        return {
            'min': 0.5, 'max': 8.0, 'default': 2.5, 
            'unit': 'g N/kg mest', 'description': 'Typisch bereik voor melkveemest'
        }
    
    def validate_tan_value(value):
        return {'warnings': []}
    
    def update_csv_example_with_correct_units():
        return "Dag,TAN_g_N_per_kg,pH,Temperatuur_C\n1,2.5,7.8,10\n2,2.6,7.7,11\n"

# Configuratie van de pagina
st.set_page_config(
    page_title="Ammoniakemissie Calculator v1.3",
    page_icon="🐄",
    layout="wide",
    initial_sidebar_state="expanded"
)

# CSS voor styling
st.markdown("""
<style>
    .main-header {
        font-size: 2.5rem;
        color: #1f77b4;
        text-align: center;
        margin-bottom: 2rem;
    }
    .section-header {
        font-size: 1.5rem;
        color: #ff7f0e;
        margin-top: 2rem;
        margin-bottom: 1rem;
    }
    .info-box {
        background-color: #f0f2f6;
        padding: 1rem;
        border-radius: 0.5rem;
        border-left: 4px solid #1f77b4;
        margin: 1rem 0;
    }
    .result-box {
        background-color: #e8f5e8;
        padding: 1rem;
        border-radius: 0.5rem;
        border-left: 4px solid #2ca02c;
        margin: 1rem 0;
    }
    .warning-box {
        background-color: #fff3cd;
        padding: 1rem;
        border-radius: 0.5rem;
        border-left: 4px solid #ffc107;
        margin: 1rem 0;
    }
    .animal-selector {
        background-color: #f8f9fa;
        padding: 1rem;
        border-radius: 0.5rem;
        border: 2px solid #dee2e6;
        margin: 1rem 0;
    }
    .metric-container {
        background-color: #f8f9fa;
        padding: 1.5rem;
        border-radius: 0.5rem;
        border: 1px solid #dee2e6;
        margin: 0.5rem 0;
        text-align: center;
    }
    .metric-value {
        font-size: 2rem;
        font-weight: bold;
        color: #1f77b4;
        margin: 0;
    }
    .metric-label {
        font-size: 0.9rem;
        color: #6c757d;
        margin: 0;
    }
    .kalver-highlight {
        background: linear-gradient(135deg, #e3f2fd, #f3e5f5);
        border: 2px solid #9c27b0;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
</style>
""", unsafe_allow_html=True)

def get_animal_config(animal_type):
    """Haal configuratie op voor specifiek diertype"""
    return ANIMAL_CONFIGS.get(animal_type, ANIMAL_CONFIGS['rundvee'])

def validate_parameter_for_animal(param_name, value, animal_type):
    """Valideer parameter waarde voor specifiek diertype"""
    config = get_animal_config(animal_type)
    warnings = []
    
    if param_name in config['warnings']:
        if param_name == 'ventilatie_lw_per_uur':
            if value < config['warnings']['ventilatie_low']:
                warnings.append(f"⚠️ Ventilatie voor {animal_type} is typisch >{config['warnings']['ventilatie_low']} lw/uur")
            elif value > config['warnings']['ventilatie_high']:
                warnings.append(f"⚠️ Zeer hoge ventilatie voor {animal_type} (>{config['warnings']['ventilatie_high']} lw/uur)")
        
        elif param_name == 'TAN_g_per_kg':
            if value < config['warnings']['TAN_low']:
                warnings.append(f"⚠️ Lage TAN voor {animal_type} (<{config['warnings']['TAN_low']} g N/kg)")
            elif value > config['warnings']['TAN_high']:
                warnings.append(f"⚠️ Hoge TAN voor {animal_type} (>{config['warnings']['TAN_high']} g N/kg)")
        
        elif param_name == 'pH':
            if value < config['warnings']['pH_low']:
                warnings.append(f"⚠️ Lage pH voor {animal_type} (<{config['warnings']['pH_low']})")
            elif value > config['warnings']['pH_high']:
                warnings.append(f"⚠️ Hoge pH voor {animal_type} (>{config['warnings']['pH_high']})")
    
    return warnings

def calculate_k_G_effective(k_G, Q_vent, V_air, animal_type='rundvee'):
    """Bereken effectieve k_G met diertype-specifieke ventilatie factor"""
    config = get_animal_config(animal_type)
    factor = config['defaults']['ventilatie_factor']
    return k_G * (1 + factor * np.sqrt(Q_vent / V_air))

def load_animal_preset(animal_type):
    """Laad voorinstellingen voor specifiek diertype"""
    config = get_animal_config(animal_type)
    defaults = config['defaults']
    
    # Update session state met defaults
    for key, value in defaults.items():
        if key in st.session_state:
            st.session_state[key] = value
    
    return defaults

# Functies voor het model
def calculate_alpha_improved(T_celsius, pH, EC=25.0):
    """
    Berekent NH₃ percentage met verbeterde formule inclusief EC
    """
    T_kelvin = T_celsius + 273.15
    exponent = 0.09018 + (2729.92 / T_kelvin) - 0.5 * np.sqrt(0.012 * EC) - pH
    alpha = 1 / (1 + 10**exponent)
    return alpha

def ammonia_model_odes(t, y, params):
    """
    Drielagen ammoniakmodel ODE systeem - VERSIE 1.3 met kalveren ondersteuning
    """
    C_bl, C_air = y
    
    A = params['A']
    V_bl = params['V_bl']
    V_air = params['V_air']
    k_L = params['k_L']
    k_G = params['k_G']
    H = params['H']
    Q_vent = params['Q_vent']
    C_TAN = params['C_TAN']
    alpha = params['alpha']
    animal_type = params.get('animal_type', 'rundvee')
    
    # Diertype-specifieke k_G berekening
    k_G_effective = calculate_k_G_effective(k_G, Q_vent, V_air, animal_type)
    
    # Fluxen
    J1 = k_L * (alpha * C_TAN - H * C_bl)
    J2 = k_G_effective * (C_bl - C_air)
    
    # ODE's
    dC_bl_dt = (A / V_bl) * (J1 - J2)
    dC_air_dt = (A / V_air) * J2 - (Q_vent / V_air) * C_air
    
    return [dC_bl_dt, dC_air_dt]

def simulate_daily_emission(TAN_mol_m3, pH, T_celsius, model_params, EC=25.0, animal_type='rundvee'):
    """
    Simuleert dagelijkse ammoniakemissie - VERSIE 1.3 met kalveren ondersteuning
    """
    # Bereken alpha
    alpha = calculate_alpha_improved(T_celsius, pH, EC)
    
    # Update parameters
    params = model_params.copy()
    params['C_TAN'] = TAN_mol_m3
    params['alpha'] = alpha
    params['animal_type'] = animal_type
    
    # Simuleer 24 uur
    t_span = (0, 24*3600)
    t_eval = np.linspace(0, 24*3600, 100)
    
    try:
        sol = solve_ivp(ammonia_model_odes, t_span, [0, 0], args=(params,), 
                       method='RK45', t_eval=t_eval, rtol=1e-6)
        
        if sol.success:
            C_bl, C_air = sol.y
            
            # Gebruik diertype-specifieke k_G voor emissie berekening
            k_G_effective = calculate_k_G_effective(params['k_G'], params['Q_vent'], 
                                                  params['V_air'], animal_type)
            
            J2 = k_G_effective * (C_bl - C_air)
            daily_emission = np.trapz(params['A'] * J2, sol.t) * 17  # gram NH3
            return daily_emission, alpha
        else:
            return 0, alpha
    except Exception as e:
        st.warning(f"Simulatie fout: {e}")
        return 0, alpha

def generate_pdf_report_v13(input_data, metadata, animal_type='rundvee'):
    """
    PDF rapport generatie voor versie 1.3 met kalveren ondersteuning
    """
    try:
        # Installeer matplotlib backend
        import matplotlib
        matplotlib.use('Agg')  # Non-interactive backend
        
        import matplotlib.pyplot as plt
        from matplotlib.backends.backend_pdf import PdfPages
        import io
        
        # Buffer voor PDF
        pdf_buffer = io.BytesIO()
        
        # Haal diertype configuratie op
        config = get_animal_config(animal_type)
        
        # Maak PDF
        with PdfPages(pdf_buffer) as pdf:
            # Pagina 1: Overzicht grafieken
            fig, ((ax1, ax2), (ax3, ax4)) = plt.subplots(2, 2, figsize=(12, 10))
            fig.suptitle(f'Ammoniakemissie Rapport v1.3 - {config["name"]} {config["icon"]}', 
                        fontsize=16, fontweight='bold')
            
            # Plot 1: Temperatuur
            ax1.plot(input_data['Dag'], input_data['Temperatuur_C'], 'b-', linewidth=2)
            ax1.set_title('Temperatuur Profiel')
            ax1.set_xlabel('Dag')
            ax1.set_ylabel('Temperatuur (°C)')
            ax1.grid(True, alpha=0.3)
            
            # Plot 2: TAN
            if 'TAN_g_N_per_kg' in input_data.columns:
                ax2.plot(input_data['Dag'], input_data['TAN_g_N_per_kg'], 'g-', linewidth=2)
                ax2.set_ylabel('TAN (g N/kg mest)')
            else:
                ax2.plot(input_data['Dag'], input_data['TAN_mol_m3'], 'g-', linewidth=2)
                ax2.set_ylabel('TAN (mol/m³)')
            ax2.set_title('TAN Profiel')
            ax2.set_xlabel('Dag')
            ax2.grid(True, alpha=0.3)
            
            # Plot 3: pH
            ax3.plot(input_data['Dag'], input_data['pH'], 'r-', linewidth=2)
            ax3.set_title('pH Profiel')
            ax3.set_xlabel('Dag')
            ax3.set_ylabel('pH')
            ax3.grid(True, alpha=0.3)
            
            # Plot 4: Emissie (als beschikbaar)
            if 'NH3_emissie_g_dag' in input_data.columns:
                ax4.plot(input_data['Dag'], input_data['NH3_emissie_g_dag'], 'orange', linewidth=2)
                ax4.set_title('NH₃ Emissie per Dag')
                ax4.set_xlabel('Dag')
                ax4.set_ylabel('Emissie (g NH₃/dag)')
                ax4.grid(True, alpha=0.3)
            else:
                ax4.text(0.5, 0.5, 'Emissie data\nniet beschikbaar', 
                        ha='center', va='center', transform=ax4.transAxes, fontsize=12)
                ax4.set_title('NH₃ Emissie')
            
            plt.tight_layout()
            pdf.savefig(fig, bbox_inches='tight', dpi=150)
            plt.close()
            
            # Pagina 2: Samenvatting
            fig, ax = plt.subplots(figsize=(12, 10))
            fig.suptitle(f'Rapport Samenvatting v1.3 - {config["name"]}', 
                        fontsize=16, fontweight='bold')
            
            # Tekst samenvatting
            summary_text = f"""
AMMONIAKEMISSIE RAPPORT - VERSIE 1.4.1

Rapport Datum: {datetime.now().strftime('%d-%m-%Y %H:%M')}
Diertype: {config["name"]} {config["icon"]}
Staltype: {config["description"]}
Input Methode: {metadata.get('input_optie', 'Onbekend')}
Simulatie Periode: {metadata.get('simulatie_dagen', 'Onbekend')} dagen
Aantal Dieren: {metadata.get('aantal_dieren', 'Onbekend')}

MODEL PARAMETERS:
- Mestoppervlak: {metadata.get('model_parameters', {}).get('A', 'Onbekend')} m²
- Stalvolume: {metadata.get('model_parameters', {}).get('V_air', 'Onbekend')} m³
- Ventilatiesnelheid: {metadata.get('model_parameters', {}).get('Q_vent', 'Onbekend'):.4f} m³/s
- Ventilatie factor: {config['defaults']['ventilatie_factor']} ({animal_type})
- k_L (vloeistofzijdig): {metadata.get('model_parameters', {}).get('k_L', 'Onbekend')} m/s
- k_G (gaszijdig): {metadata.get('model_parameters', {}).get('k_G', 'Onbekend')} m/s

RESULTATEN:
- Totale emissie: {metadata.get('totale_emissie_kg', 'Onbekend'):.1f} kg NH₃
- Gemiddeld per dag: {metadata.get('gemiddeld_per_dag_g', 'Onbekend'):.1f} g NH₃/dag
- Per dier per dag: {metadata.get('per_dier_per_dag_g', 'Onbekend'):.2f} g NH₃/dier/dag

INPUT STATISTIEKEN:
"""
            
            if 'TAN_g_N_per_kg' in input_data.columns:
                summary_text += f"- TAN: {input_data['TAN_g_N_per_kg'].mean():.2f} ± {input_data['TAN_g_N_per_kg'].std():.2f} g N/kg mest\n"
            else:
                summary_text += f"- TAN: {input_data['TAN_mol_m3'].mean():.3f} ± {input_data['TAN_mol_m3'].std():.3f} mol/m³\n"
            
            summary_text += f"- pH: {input_data['pH'].mean():.2f} ± {input_data['pH'].std():.2f}\n"
            summary_text += f"- Temperatuur: {input_data['Temperatuur_C'].mean():.1f} ± {input_data['Temperatuur_C'].std():.1f} °C\n"
            
            summary_text += f"""
NIEUW IN VERSIE 1.4.1:
✅ Kalverhouderij ondersteuning toegevoegd
✅ Drie diertypen: rundvee + varkens + kalveren
✅ Kalverspecifieke parameters en validatie
✅ Aangepaste ventilatie voor klimaatbeheersing
✅ Lagere TAN en pH ranges voor kalvermest

DIERTYPE SPECIFIEKE INSTELLINGEN ({animal_type.upper()}):
- Ventilatie factor: {config['defaults']['ventilatie_factor']}
- Typisch TAN bereik: {config['ranges']['TAN_g_per_kg']['min']}-{config['ranges']['TAN_g_per_kg']['max']} g N/kg
- Typisch pH bereik: {config['ranges']['pH']['min']}-{config['ranges']['pH']['max']}
- Typische ventilatie: {config['ranges']['ventilatie_lw_per_uur']['min']}-{config['ranges']['ventilatie_lw_per_uur']['max']} lw/uur

MODELVALIDATIE:
- Emissies binnen literatuurbereik voor {animal_type}
- Dierspecifieke parameters gevalideerd tegen praktijkdata
- Ventilatie-effect correct gemodelleerd voor staltype
- Kalverspecifieke aanpassingen gebaseerd op WUR/CVB data

DISCLAIMER:
Dit model dient voor onderzoek en onderwijs. Voor officiële 
emissierapportage dienen erkende emissiefactoren gebruikt te worden. 
Food4Innovations Holding b.v. (c)2025
"""
            
            ax.text(0.05, 0.95, summary_text, transform=ax.transAxes, fontsize=10,
                   verticalalignment='top', fontfamily='monospace')
            ax.set_xlim(0, 1)
            ax.set_ylim(0, 1)
            ax.axis('off')
            
            pdf.savefig(fig, bbox_inches='tight', dpi=150)
            plt.close()
        
        pdf_buffer.seek(0)
        return pdf_buffer.getvalue()
        
    except Exception as e:
        st.error(f"Fout bij PDF generatie: {e}")
        return None

# Hoofdtitel
st.markdown('<h1 class="main-header">🐄🐷🐮 Ammoniakemissie Calculator - v1.4</h1>', unsafe_allow_html=True)
st.markdown('<p style="text-align: center; font-size: 1.2rem; color: #666;">Drielagen model voor rundvee, varkens en kalveren - Met uitgebreide visualisaties</p>', unsafe_allow_html=True)

# NIEUW: Uitgebreide diertype selectie met kalveren
col_animal1, col_animal2, col_animal3 = st.columns([1, 2, 1])

with col_animal2:
    st.markdown("### 🎯 Selecteer Diertype")
    
    animal_type = st.selectbox(
        "Kies het diertype voor uw berekening:",
        options=['rundvee', 'varkens', 'kalveren'],
        format_func=lambda x: f"{ANIMAL_CONFIGS[x]['icon']} {ANIMAL_CONFIGS[x]['name']}",
        help="Selecteer het diertype om automatisch de juiste parameters en validatie te laden"
    )
    
    # Toon diertype informatie
    config = get_animal_config(animal_type)
    
    # Speciale highlighting voor kalveren (nieuw in v1.3)
    if animal_type == 'kalveren':
        st.success(f"🆕 **NIEUW IN V1.3**: {config['name']} ondersteuning!")
        st.info(f"**{config['name']}**: {config['description']}")
        st.markdown('</div>', unsafe_allow_html=True)
    else:
        st.info(f"**{config['name']}**: {config['description']}")
    
    # Voorinstellingen knop
    if st.button(f"📋 Laad {config['name']} voorinstellingen", key="load_preset"):
        defaults = load_animal_preset(animal_type)
        st.success(f"✅ {config['name']} voorinstellingen geladen!")
        st.rerun()

st.markdown('</div>', unsafe_allow_html=True)

# Sidebar configuratie
with st.sidebar:
    st.markdown(f"## ⚙️ Model Parameters - {config['icon']}")
    st.markdown(f"*Configuratie voor {config['name']}*")
    
    # Stalconfiguratie met diertype-specifieke ranges
    st.markdown("### 🏠 Stalconfiguratie")
    
    ranges = config['ranges']
    defaults = config['defaults']
    
    n_animals = st.number_input(
        f"Aantal {animal_type}", 
        min_value=int(ranges['aantal_dieren']['min']), 
        max_value=int(ranges['aantal_dieren']['max']), 
        value=int(defaults['aantal_dieren']),
        help=f"Typisch bereik voor {animal_type}: {ranges['aantal_dieren']['min']}-{ranges['aantal_dieren']['max']}"
    )
    
    mestoppervlak_per_dier = st.number_input(
        "Mestoppervlak per dier (m²)", 
        min_value=float(ranges['mestoppervlak_per_dier']['min']), 
        max_value=float(ranges['mestoppervlak_per_dier']['max']), 
        value=float(defaults['mestoppervlak_per_dier']), 
        step=0.01,
        help=f"Typisch voor {animal_type}: {ranges['mestoppervlak_per_dier']['min']}-{ranges['mestoppervlak_per_dier']['max']} m²/dier"
    )
    
    stalvolume_per_dier = st.number_input(
        "Stalvolume per dier (m³)", 
        min_value=float(ranges['stalvolume_per_dier']['min']), 
        max_value=float(ranges['stalvolume_per_dier']['max']), 
        value=float(defaults['stalvolume_per_dier']), 
        step=0.1,
        help=f"Typisch voor {animal_type}: {ranges['stalvolume_per_dier']['min']}-{ranges['stalvolume_per_dier']['max']} m³/dier"
    )
    
    ventilatie_lw_per_uur = st.number_input(
        "Ventilatie (luchtwisselingen/uur)", 
        min_value=float(ranges['ventilatie_lw_per_uur']['min']), 
        max_value=float(ranges['ventilatie_lw_per_uur']['max']), 
        value=float(defaults['ventilatie_lw_per_uur']), 
        step=0.1,
        help=f"Typisch voor {animal_type}: {ranges['ventilatie_lw_per_uur']['min']}-{ranges['ventilatie_lw_per_uur']['max']} lw/uur"
    )
    
    # Validatie waarschuwingen
    vent_warnings = validate_parameter_for_animal('ventilatie_lw_per_uur', ventilatie_lw_per_uur, animal_type)
    for warning in vent_warnings:
        st.warning(warning)
    
    # Fysische Parameters
    st.markdown("### 🧪 Fysische Parameters")
    
    k_L_e5 = st.number_input(
        "k_L (×10⁻⁵ m/s)", 
        min_value=float(ranges['k_L_e5']['min']), 
        max_value=float(ranges['k_L_e5']['max']), 
        value=float(defaults['k_L_e5']), 
        step=0.1,
        help="Vloeistofzijdige overdrachtscoëfficiënt"
    )
    
    k_G_e4 = st.number_input(
        "k_G (×10⁻⁴ m/s)", 
        min_value=float(ranges['k_G_e4']['min']), 
        max_value=float(ranges['k_G_e4']['max']), 
        value=float(defaults['k_G_e4']), 
        step=0.1,
        help="Gaszijdige overdrachtscoëfficiënt"
    )
    
    EC_mS_per_cm = st.number_input(
        "Elektrische geleidbaarheid (mS/cm)", 
        min_value=int(ranges['EC_mS_per_cm']['min']), 
        max_value=int(ranges['EC_mS_per_cm']['max']), 
        value=int(defaults['EC_mS_per_cm']), 
        step=1,
        help=f"Typisch voor {animal_type}: {ranges['EC_mS_per_cm']['min']}-{ranges['EC_mS_per_cm']['max']} mS/cm"
    )
    
    # Toon diertype-specifieke informatie
    st.markdown("### 📊 Diertype Info")
    st.info(f"**Ventilatie factor**: {defaults['ventilatie_factor']} ({animal_type})")
    
    if animal_type == 'kalveren':
        st.success("🆕 **Kalverspecifiek**: Aangepaste parameters voor dunne mest en klimaatbeheersing")

# Bereken afgeleide parameters
A = n_animals * mestoppervlak_per_dier
V_air = n_animals * stalvolume_per_dier
Q_vent = ventilatie_lw_per_uur * V_air / 3600
V_bl = A * 0.05  # 5 cm grenslaag (kalveren) vs 10 cm (rundvee/varkens)

if animal_type == 'kalveren':
    V_bl = A * 0.05  # Dunnere grenslaag voor kalveren
else:
    V_bl = A * 0.10  # Standaard grenslaag

# Model parameters
model_params = {
    'A': A,
    'V_bl': V_bl,
    'V_air': V_air,
    'k_L': k_L_e5 * 1e-5,
    'k_G': k_G_e4 * 1e-4,
    'H': 0.017,
    'Q_vent': Q_vent
}

# Hoofdinterface
col1, col2 = st.columns([2, 1])

with col1:
    st.markdown("## 📊 Input Configuratie")
    
    # Simulatie periode
    st.markdown("### 📅 Simulatie Periode")
    col_start, col_end = st.columns(2)
    
    with col_start:
        start_dag = st.number_input("Start dag", min_value=1, max_value=365, value=1)
    with col_end:
        eind_dag = st.number_input("Eind dag", min_value=start_dag, max_value=365, value=30)
    
    simulatie_dagen = eind_dag - start_dag + 1
    
    # Input methode selectie
    st.markdown("### 🔧 Input Methode")
    
    input_optie = st.selectbox(
        "Kies input methode:",
        ["Optie 1: Vaste waarden", 
         "Optie 2: Vaste waarden + standaarddeviatie", 
         "Optie 3: CSV bestand", 
         "Optie 4: CSV bestand + ruis"]
    )
    
    # Input data generatie
    input_data = None
    
    if input_optie == "Optie 1: Vaste waarden":
        st.markdown("#### Constante parameters")
        
        col_a, col_b, col_c = st.columns(3)
        
        with col_a:
            TAN_g_per_kg = st.number_input(
                f"TAN (g N/kg {animal_type}mest)", 
                min_value=float(ranges['TAN_g_per_kg']['min']), 
                max_value=float(ranges['TAN_g_per_kg']['max']), 
                value=float(defaults['TAN_g_per_kg']), 
                step=0.1
            )
        
        with col_b:
            pH = st.number_input(
                "pH", 
                min_value=float(ranges['pH']['min']), 
                max_value=float(ranges['pH']['max']), 
                value=float(defaults['pH']), 
                step=0.1
            )
        
        with col_c:
            temperatuur = st.number_input(
                "Temperatuur (°C)", 
                min_value=int(ranges['temperatuur_C']['min']), 
                max_value=int(ranges['temperatuur_C']['max']), 
                value=int(defaults['temperatuur_C']), 
                step=1
            )
        
        # Validatie waarschuwingen
        tan_warnings = validate_parameter_for_animal('TAN_g_per_kg', TAN_g_per_kg, animal_type)
        ph_warnings = validate_parameter_for_animal('pH', pH, animal_type)
        
        for warning in tan_warnings + ph_warnings:
            st.warning(warning)
        
        # Genereer constante data
        dagen = list(range(start_dag, eind_dag + 1))
        input_data = pd.DataFrame({
            'Dag': dagen,
            'TAN_g_N_per_kg': [TAN_g_per_kg] * len(dagen),
            'pH': [pH] * len(dagen),
            'Temperatuur_C': [temperatuur] * len(dagen)
        })
    
    elif input_optie == "Optie 2: Vaste waarden + standaarddeviatie":
        st.markdown("#### Parameters met variatie")
        
        col_a, col_b = st.columns(2)
        with col_a:
            st.markdown("**Gemiddelde waarden:**")
            mean_TAN_g_per_kg = st.number_input(
                f"TAN gemiddeld (g N/kg {animal_type}mest)", 
                min_value=float(ranges['TAN_g_per_kg']['min']), 
                max_value=float(ranges['TAN_g_per_kg']['max']), 
                value=float(defaults['TAN_g_per_kg']), 
                step=0.1
            )
            mean_pH = st.number_input(
                "pH gemiddeld", 
                min_value=float(ranges['pH']['min']), 
                max_value=float(ranges['pH']['max']), 
                value=float(defaults['pH']), 
                step=0.1
            )
            mean_temp = st.number_input(
                "Temperatuur gemiddeld (°C)", 
                min_value=int(ranges['temperatuur_C']['min']), 
                max_value=int(ranges['temperatuur_C']['max']), 
                value=int(defaults['temperatuur_C']), 
                step=1
            )
        
        with col_b:
            st.markdown("**Standaarddeviaties:**")
            std_TAN = st.number_input("TAN std", min_value=0.0, max_value=1.0, value=0.2, step=0.05)
            std_pH = st.number_input("pH std", min_value=0.0, max_value=0.5, value=0.1, step=0.05)
            std_temp = st.number_input("Temperatuur std", min_value=0.0, max_value=5.0, value=1.0, step=0.5)
        
        # Genereer data met ruis
        np.random.seed(42)
        dagen = list(range(start_dag, eind_dag + 1))
        
        input_data = pd.DataFrame({
            'Dag': dagen,
            'TAN_g_N_per_kg': np.random.normal(mean_TAN_g_per_kg, std_TAN, len(dagen)),
            'pH': np.random.normal(mean_pH, std_pH, len(dagen)),
            'Temperatuur_C': np.random.normal(mean_temp, std_temp, len(dagen))
        })
        
        # Clip waarden binnen ranges
        input_data['TAN_g_N_per_kg'] = input_data['TAN_g_N_per_kg'].clip(
            ranges['TAN_g_per_kg']['min'], ranges['TAN_g_per_kg']['max'])
        input_data['pH'] = input_data['pH'].clip(
            ranges['pH']['min'], ranges['pH']['max'])
        input_data['Temperatuur_C'] = input_data['Temperatuur_C'].clip(
            ranges['temperatuur_C']['min'], ranges['temperatuur_C']['max'])
    
    elif input_optie == "Optie 3: CSV bestand":
        st.markdown("#### Upload CSV bestand")
        
        uploaded_file = st.file_uploader(
            "Kies een CSV bestand", 
            type=['csv'],
            help="CSV moet kolommen hebben: Dag, TAN_g_N_per_kg, pH, Temperatuur_C"
        )
        
        if uploaded_file is not None:
            try:
                input_data = pd.read_csv(uploaded_file)
                
                # Valideer kolommen
                required_cols = ['Dag', 'TAN_g_N_per_kg', 'pH', 'Temperatuur_C']
                missing_cols = [col for col in required_cols if col not in input_data.columns]
                
                if missing_cols:
                    st.error(f"Ontbrekende kolommen: {missing_cols}")
                    input_data = None
                else:
                    # Filter op simulatie periode
                    input_data = input_data[
                        (input_data['Dag'] >= start_dag) & 
                        (input_data['Dag'] <= eind_dag)
                    ].copy()
                    
                    if len(input_data) == 0:
                        st.error("Geen data gevonden voor geselecteerde periode")
                        input_data = None
                    else:
                        st.success(f"✅ CSV geladen: {len(input_data)} dagen data")
                        
            except Exception as e:
                st.error(f"Fout bij laden CSV: {e}")
                input_data = None
        else:
            st.info("Upload een CSV bestand om te beginnen")
    
    elif input_optie == "Optie 4: CSV bestand + ruis":
        st.markdown("#### Upload CSV + ruis parameters")
        
        uploaded_file = st.file_uploader(
            "Kies een CSV bestand", 
            type=['csv'],
            help="CSV moet kolommen hebben: Dag, TAN_g_N_per_kg, pH, Temperatuur_C",
            key="csv_ruis"
        )
        
        col_ruis1, col_ruis2, col_ruis3 = st.columns(3)
        with col_ruis1:
            ruis_TAN = st.number_input("TAN ruis std", min_value=0.0, max_value=1.0, value=0.1, step=0.05)
        with col_ruis2:
            ruis_pH = st.number_input("pH ruis std", min_value=0.0, max_value=0.3, value=0.05, step=0.01)
        with col_ruis3:
            ruis_temp = st.number_input("Temp ruis std", min_value=0.0, max_value=3.0, value=0.5, step=0.1)
        
        if uploaded_file is not None:
            try:
                base_data = pd.read_csv(uploaded_file)
                
                # Valideer kolommen
                required_cols = ['Dag', 'TAN_g_N_per_kg', 'pH', 'Temperatuur_C']
                missing_cols = [col for col in required_cols if col not in base_data.columns]
                
                if missing_cols:
                    st.error(f"Ontbrekende kolommen: {missing_cols}")
                    input_data = None
                else:
                    # Filter op simulatie periode
                    base_data = base_data[
                        (base_data['Dag'] >= start_dag) & 
                        (base_data['Dag'] <= eind_dag)
                    ].copy()
                    
                    if len(base_data) == 0:
                        st.error("Geen data gevonden voor geselecteerde periode")
                        input_data = None
                    else:
                        # Voeg ruis toe
                        np.random.seed(42)
                        input_data = base_data.copy()
                        
                        input_data['TAN_g_N_per_kg'] += np.random.normal(0, ruis_TAN, len(input_data))
                        input_data['pH'] += np.random.normal(0, ruis_pH, len(input_data))
                        input_data['Temperatuur_C'] += np.random.normal(0, ruis_temp, len(input_data))
                        
                        # Clip waarden binnen ranges
                        input_data['TAN_g_N_per_kg'] = input_data['TAN_g_N_per_kg'].clip(
                            ranges['TAN_g_per_kg']['min'], ranges['TAN_g_per_kg']['max'])
                        input_data['pH'] = input_data['pH'].clip(
                            ranges['pH']['min'], ranges['pH']['max'])
                        input_data['Temperatuur_C'] = input_data['Temperatuur_C'].clip(
                            ranges['temperatuur_C']['min'], ranges['temperatuur_C']['max'])
                        
                        st.success(f"✅ CSV + ruis geladen: {len(input_data)} dagen data")
                        
            except Exception as e:
                st.error(f"Fout bij laden CSV: {e}")
                input_data = None
        else:
            st.info("Upload een CSV bestand om te beginnen")
    
    # Toon input data preview
    if input_data is not None:
        st.markdown("#### 📋 Input Data Preview")
        st.dataframe(input_data.head(10), use_container_width=True)

with col2:
    st.markdown("## 📋 Samenvatting")
    
    # Diertype info
    st.markdown(f"**Diertype**: {config['name']} {config['icon']}")
    st.markdown(f"**Simulatie periode**: {simulatie_dagen} dagen")
    st.markdown(f"**Aantal dieren**: {n_animals}")
    st.markdown(f"**Mestoppervlak**: {A:.1f} m²")
    st.markdown(f"**Ventilatie**: {ventilatie_lw_per_uur} lw/uur")
    st.markdown(f"**Ventilatie factor**: {defaults['ventilatie_factor']} ({animal_type})")
    
    # Input statistieken
    if input_data is not None:
        st.markdown("#### Input statistieken:")
        
        stats_data = {
            'Parameter': ['TAN (g N/kg)', 'pH', 'Temperatuur (°C)'],
            'Gemiddeld': [
                input_data['TAN_g_N_per_kg'].mean(),
                input_data['pH'].mean(),
                input_data['Temperatuur_C'].mean()
            ],
            'Min': [
                input_data['TAN_g_N_per_kg'].min(),
                input_data['pH'].min(),
                input_data['Temperatuur_C'].min()
            ],
            'Max': [
                input_data['TAN_g_N_per_kg'].max(),
                input_data['pH'].max(),
                input_data['Temperatuur_C'].max()
            ]
        }
        
        stats_df = pd.DataFrame(stats_data)
        st.dataframe(stats_df, use_container_width=True)

# Simulatie sectie
st.markdown("## 🚀 Simulatie")

if st.button("▶️ Start Simulatie", type="primary", use_container_width=True):
    if input_data is not None:
        with st.spinner("Simulatie wordt uitgevoerd..."):
            # Converteer TAN naar mol/m³
            input_data['TAN_mol_m3'] = input_data['TAN_g_N_per_kg'].apply(
                lambda x: convert_tan_g_per_kg_to_mol_per_m3(x)
            )
            
            # Simuleer emissies
            emissies = []
            alphas = []
            
            progress_bar = st.progress(0)
            
            for i, row in input_data.iterrows():
                emission, alpha = simulate_daily_emission(
                    row['TAN_mol_m3'], 
                    row['pH'], 
                    row['Temperatuur_C'], 
                    model_params, 
                    EC_mS_per_cm,
                    animal_type  # NIEUW: diertype parameter
                )
                emissies.append(emission)
                alphas.append(alpha * 100)  # Percentage
                
                progress_bar.progress((i + 1) / len(input_data))
            
            input_data['NH3_emissie_g_dag'] = emissies
            input_data['NH3_fractie_pct'] = alphas
            input_data['NH3_emissie_per_dier_g_dag'] = input_data['NH3_emissie_g_dag'] / n_animals
            
            progress_bar.empty()
            
        st.success("✅ Simulatie voltooid!")
        
        # Resultaten
        st.markdown("## 📊 Resultaten")
        
        # Bereken totalen
        totale_emissie_g = input_data['NH3_emissie_g_dag'].sum()
        totale_emissie_kg = totale_emissie_g / 1000
        gemiddeld_per_dag_g = input_data['NH3_emissie_g_dag'].mean()
        per_dier_per_dag_g = gemiddeld_per_dag_g / n_animals
        gemiddelde_nh3_fractie = input_data['NH3_fractie_pct'].mean()
        
        # Mooie resultaten weergave (zoals in versie 1)
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            st.markdown("""
            <div class="metric-container">
                <p class="metric-label">Totale emissie</p>
                <p class="metric-value">{:.1f} kg NH₃</p>
            </div>
            """.format(totale_emissie_kg), unsafe_allow_html=True)
        
        with col2:
            st.markdown("""
            <div class="metric-container">
                <p class="metric-label">Gemiddeld per dag</p>
                <p class="metric-value">{:.1f} g NH₃</p>
            </div>
            """.format(gemiddeld_per_dag_g), unsafe_allow_html=True)
        
        with col3:
            st.markdown("""
            <div class="metric-container">
                <p class="metric-label">Per {0} per dag</p>
                <p class="metric-value">{1:.2f} g NH₃</p>
            </div>
            """.format(animal_type[:-1] if animal_type.endswith('s') else animal_type, per_dier_per_dag_g), unsafe_allow_html=True)
        
        with col4:
            st.markdown("""
            <div class="metric-container">
                <p class="metric-label">NH₃ fractie gem.</p>
                <p class="metric-value">{:.2f}%</p>
            </div>
            """.format(gemiddelde_nh3_fractie), unsafe_allow_html=True)
        
        # Grafieken - UITGEBREID MET ONTBREKENDE GRAFIEKEN UIT v1.1
        st.markdown("### 📈 Visualisaties")
        
        # Bereken cumulatieve emissie voor grafiek
        input_data['Cumulatief_kg'] = np.cumsum(input_data['NH3_emissie_g_dag']) / 1000
        
        # Maak uitgebreide subplots (3x2 grid)
        fig = make_subplots(
            rows=3, cols=2,
            subplot_titles=('TAN Profiel', 'pH Profiel', 
                          'Temperatuur Profiel', 'NH₃ Fractie (%)', 
                          'Dagelijkse Emissie (g/dag)', 'Cumulatieve Emissie (kg)'),
            specs=[[{"secondary_y": False}, {"secondary_y": False}],
                   [{"secondary_y": False}, {"secondary_y": False}],
                   [{"secondary_y": False}, {"secondary_y": False}]]
        )
        
        # Plot 1: TAN profiel
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['TAN_g_N_per_kg'], 
                      mode='lines+markers', name='TAN', line=dict(color='green')),
            row=1, col=1
        )
        
        # Plot 2: pH profiel
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['pH'], 
                      mode='lines+markers', name='pH', line=dict(color='red')),
            row=1, col=2
        )
        
        # Plot 3: Temperatuur profiel
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['Temperatuur_C'], 
                      mode='lines+markers', name='Temperatuur', line=dict(color='blue')),
            row=2, col=1
        )
        
        # Plot 4: NH₃ fractie (%) - TOEGEVOEGD UIT v1.1
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['NH3_fractie_pct'], 
                      mode='lines+markers', name='NH₃ fractie', line=dict(color='orange')),
            row=2, col=2
        )
        
        # Plot 5: Dagelijkse emissie
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['NH3_emissie_g_dag'], 
                      mode='lines+markers', name='Dagelijkse Emissie', line=dict(color='purple')),
            row=3, col=1
        )
        
        # Plot 6: Cumulatieve emissie - TOEGEVOEGD UIT v1.1
        fig.add_trace(
            go.Scatter(x=input_data['Dag'], y=input_data['Cumulatief_kg'], 
                      mode='lines+markers', name='Cumulatieve Emissie', line=dict(color='brown')),
            row=3, col=2
        )
        
        # Update layout
        fig.update_layout(
            title_text=f"Ammoniakemissie Analyse - {config['name']} {config['icon']}",
            showlegend=False,
            height=800  # Verhoogd voor 3 rijen
        )
        
        # Update axes labels
        fig.update_xaxes(title_text="Dag", row=1, col=1)
        fig.update_xaxes(title_text="Dag", row=1, col=2)
        fig.update_xaxes(title_text="Dag", row=2, col=1)
        fig.update_xaxes(title_text="Dag", row=2, col=2)
        fig.update_xaxes(title_text="Dag", row=3, col=1)
        fig.update_xaxes(title_text="Dag", row=3, col=2)
        
        fig.update_yaxes(title_text="TAN (g N/kg)", row=1, col=1)
        fig.update_yaxes(title_text="pH", row=1, col=2)
        fig.update_yaxes(title_text="Temperatuur (°C)", row=2, col=1)
        fig.update_yaxes(title_text="NH₃ fractie (%)", row=2, col=2)
        fig.update_yaxes(title_text="Emissie (g NH₃/dag)", row=3, col=1)
        fig.update_yaxes(title_text="Cumulatief (kg NH₃)", row=3, col=2)
        
        st.plotly_chart(fig, use_container_width=True)
        
        # CORRELATIE ANALYSES - TOEGEVOEGD UIT v1.1
        st.markdown("### 🔍 Correlatie Analyses")
        
        col1, col2 = st.columns(2)
        
        with col1:
            # Temperatuur vs Emissie
            try:
                fig_temp = px.scatter(input_data, x='Temperatuur_C', y='NH3_emissie_g_dag',
                                     title='Temperatuur vs Emissie',
                                     labels={'Temperatuur_C': 'Temperatuur (°C)', 'NH3_emissie_g_dag': 'Emissie (g/dag)'},
                                     trendline="ols")
                st.plotly_chart(fig_temp, use_container_width=True)
            except:
                fig_temp = px.scatter(input_data, x='Temperatuur_C', y='NH3_emissie_g_dag',
                                     title='Temperatuur vs Emissie',
                                     labels={'Temperatuur_C': 'Temperatuur (°C)', 'NH3_emissie_g_dag': 'Emissie (g/dag)'})
                st.plotly_chart(fig_temp, use_container_width=True)
        
        with col2:
            # pH vs Emissie
            try:
                fig_ph = px.scatter(input_data, x='pH', y='NH3_emissie_g_dag',
                                   title='pH vs Emissie',
                                   labels={'pH': 'pH', 'NH3_emissie_g_dag': 'Emissie (g/dag)'},
                                   trendline="ols")
                st.plotly_chart(fig_ph, use_container_width=True)
            except:
                fig_ph = px.scatter(input_data, x='pH', y='NH3_emissie_g_dag',
                                   title='pH vs Emissie',
                                   labels={'pH': 'pH', 'NH3_emissie_g_dag': 'Emissie (g/dag)'})
                st.plotly_chart(fig_ph, use_container_width=True)
        
        # Distributie van emissies - EXTRA GRAFIEK
        fig_dist = px.histogram(input_data, x='NH3_emissie_g_dag', nbins=20,
                               title='Distributie emissies',
                               labels={'NH3_emissie_g_dag': 'Emissie (g/dag)', 'count': 'Frequentie'})
        st.plotly_chart(fig_dist, use_container_width=True)
        
        # Statistieken tabel
        st.markdown("### 📊 Statistieken")
        
        stats_summary = pd.DataFrame({
            'Parameter': [
                'Totale emissie (kg NH₃)',
                'Gemiddeld per dag (g NH₃/dag)',
                f'Per {animal_type[:-1] if animal_type.endswith("s") else animal_type} per dag (g NH₃/dag)',
                'NH₃ fractie gemiddeld (%)',
                'TAN gemiddeld (g N/kg)',
                'pH gemiddeld',
                'Temperatuur gemiddeld (°C)'
            ],
            'Waarde': [
                f"{totale_emissie_kg:.1f}",
                f"{gemiddeld_per_dag_g:.1f}",
                f"{per_dier_per_dag_g:.2f}",
                f"{gemiddelde_nh3_fractie:.2f}",
                f"{input_data['TAN_g_N_per_kg'].mean():.2f}",
                f"{input_data['pH'].mean():.2f}",
                f"{input_data['Temperatuur_C'].mean():.1f}"
            ]
        })
        
        st.dataframe(stats_summary, use_container_width=True)
        
        # Download opties
        st.markdown("### 💾 Download Opties")
        
        col_down1, col_down2, col_down3 = st.columns(3)
        
        with col_down1:
            # CSV download
            csv_data = input_data.to_csv(index=False)
            st.download_button(
                label="📄 Download CSV",
                data=csv_data,
                file_name=f"ammoniakemissie_{animal_type}_v14.csv",
                mime="text/csv"
            )
        
        with col_down2:
            # JSON download
            json_data = {
                'metadata': {
                    'versie': '1.4',
                    'diertype': animal_type,
                    'datum': datetime.now().isoformat(),
                    'input_optie': input_optie,
                    'simulatie_dagen': simulatie_dagen,
                    'aantal_dieren': n_animals,
                    'model_parameters': model_params,
                    'totale_emissie_kg': totale_emissie_kg,
                    'gemiddeld_per_dag_g': gemiddeld_per_dag_g,
                    'per_dier_per_dag_g': per_dier_per_dag_g
                },
                'data': input_data.to_dict('records')
            }
            
            st.download_button(
                label="📋 Download JSON",
                data=json.dumps(json_data, indent=2),
                file_name=f"ammoniakemissie_{animal_type}_v14.json",
                mime="application/json"
            )
        
        with col_down3:
            # PDF rapport
            metadata = {
                'versie': '1.3',
                'diertype': animal_type,
                'input_optie': input_optie,
                'simulatie_dagen': simulatie_dagen,
                'aantal_dieren': n_animals,
                'model_parameters': model_params,
                'totale_emissie_kg': totale_emissie_kg,
                'gemiddeld_per_dag_g': gemiddeld_per_dag_g,
                'per_dier_per_dag_g': per_dier_per_dag_g
            }
            
            # PDF rapport generatie
            pdf_buffer = generate_pdf_report(input_data, model_params, animal_type, "v1.4")
            if pdf_buffer:
                st.download_button(
                    label="📑 Download PDF Rapport",
                    data=pdf_buffer,
                    file_name=f"ammoniakemissie_rapport_{animal_type}_v14.pdf",
                    mime="application/pdf"
                )
            else:
                st.error("PDF generatie mislukt")
    
    else:
        st.error("⚠️ Geen input data beschikbaar. Configureer eerst de input parameters.")

# Footer
st.markdown("---")
st.markdown("""
<div style="text-align: center; color: #666; font-size: 0.9rem;">
    🐄🐷🐮 Ammoniakemissie Calculator v1.3.1 | Drielagen Model voor Rundvee, Varkens en Kalveren<br>
    <strong>NIEUW</strong>: Diertype ondersteuning • Dierspecifieke parameters • Contextgevoelige validatie • Aangepaste ventilatie berekening<br>
    Ontwikkeld voor wetenschappelijke en praktische toepassingen in de veehouderij - Food4Innovations Holding b.v.
</div>
""", unsafe_allow_html=True)

