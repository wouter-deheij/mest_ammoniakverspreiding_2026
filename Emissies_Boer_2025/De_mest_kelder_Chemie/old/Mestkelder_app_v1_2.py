"""
Streamlit App voor Mestkelder Fed-batch Bioreactor Model - VERSIE 1.2
Implementeert Fed-batch reactor model voor mestkelders met biochemische transformaties
Compatibel met Ammoniak Emissie Model v1.3 (Model 2)

Versie 1.2 verbeteringen:
- Layout fixes voor metric containers
- Kinetische parameter sliders toegevoegd
- Verbeterde visualisatie van resultaten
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
from kinetics import get_animal_parameters, ANIMAL_PARAMETERS
from ode_system import (FedBatchReactor, create_ph_function, create_temperature_function, 
                       TemperaturePHFunctions)
from visualization import (create_volume_plot, create_concentration_plots, 
                          create_total_amounts_plot, create_environmental_parameters_plot,
                          create_reaction_rates_plot, create_summary_metrics, 
                          display_summary_metrics, create_export_data)

# Configuratie van de pagina
st.set_page_config(
    page_title="Mestkelder Fed-batch Reactor Model v1.2",
    page_icon="🏭",
    layout="wide",
    initial_sidebar_state="expanded"
)

# CSS voor styling (verbeterd voor v1.2)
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
        background-color: #ffffff;
        padding: 1.5rem;
        border-radius: 0.8rem;
        border: 2px solid #e9ecef;
        margin: 0.5rem 0;
        text-align: center;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        min-height: 120px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
    }
    .metric-value {
        font-size: 2.2rem;
        font-weight: bold;
        color: #1f77b4;
        margin: 0.2rem 0;
        line-height: 1.2;
    }
    .metric-label {
        font-size: 0.95rem;
        color: #6c757d;
        margin: 0.2rem 0;
        font-weight: 500;
    }
    .fedbatch-highlight {
        background: linear-gradient(135deg, #e3f2fd, #f3e5f5);
        border: 2px solid #1976d2;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
    .kinetics-section {
        background-color: #f8f9fa;
        padding: 1rem;
        border-radius: 0.5rem;
        border: 1px solid #dee2e6;
        margin: 1rem 0;
    }
    .version-badge {
        background-color: #28a745;
        color: white;
        padding: 0.25rem 0.5rem;
        border-radius: 0.25rem;
        font-size: 0.8rem;
        font-weight: bold;
    }
</style>
""", unsafe_allow_html=True)

# Diertype configuraties (aangepast voor mestkelder model) - FIXED ALL TYPE ISSUES
MESTKELDER_CONFIGS = {
    'melkvee': {
        'name': 'Melkvee',
        'icon': '🐄',
        'description': 'Mestkelder voor melkveebedrijf met ligboxstal',
        'defaults': {
            'aantal_dieren': 120,
            'dagelijkse_productie': 70.0,  # kg mest/dier/dag
            'tan_input': 0.65,              # g N/kg mest
            'ureum_input': 1.7,            # g N/kg mest
            'organic_n_input': 1.6,        # g N/kg mest
            'ph_default': 7.3,
            'temp_default': 20.0,          # °C
            'emission_factor': 30.0,       # g NH3/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 50, 'max': 500},
            'dagelijkse_productie': {'min': 30.0, 'max': 90.0},
            'tan_input': {'min': 0.2, 'max': 5.0},
            'ureum_input': {'min': 0.5, 'max': 4.0},
            'organic_n_input': {'min': 0.5, 'max': 4.0},
            'ph_default': {'min': 6.5, 'max': 8.5},
            'temp_default': {'min': 5.0, 'max': 30.0},
            'emission_factor': {'min': 5.0, 'max': 50.0},
        }
    },
    'varkens': {
        'name': 'Varkens',
        'icon': '🐷',
        'description': 'Mestkelder voor varkensbedrijf met volledig roostervloer',
        'defaults': {
            'aantal_dieren': 1000,
            'dagelijkse_productie': 6.5,   # kg mest/dier/dag
            'tan_input': 2.0,              # g N/kg mest
            'ureum_input': 3.0,            # g N/kg mest
            'organic_n_input': 2.5,        # g N/kg mest
            'ph_default': 7.7,
            'temp_default': 18.0,          # °C
            'emission_factor': 8.0,        # g NH3/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 500, 'max': 2000},
            'dagelijkse_productie': {'min': 4.0, 'max': 10.0},
            'tan_input': {'min': 1.0, 'max': 7.0},
            'ureum_input': {'min': 1.0, 'max': 5.0},
            'organic_n_input': {'min': 1.0, 'max': 6.0},
            'ph_default': {'min': 6.0, 'max': 8.0},
            'temp_default': {'min': 10.0, 'max': 25.0},
            'emission_factor': {'min': 3.0, 'max': 20.0},
        }
    },
    'kalveren': {
        'name': 'Kalveren',
        'icon': '🐮',
        'description': 'Mestkelder voor kalverhouderij met groepshuisvesting',
        'defaults': {
            'aantal_dieren': 100,
            'dagelijkse_productie': 8.0,  # kg mest/dier/dag
            'tan_input': 1.2,             # g N/kg mest
            'ureum_input': 1.5,            # g N/kg mest
            'organic_n_input': 2.5,        # g N/kg mest
            'ph_default': 8.0,
            'temp_default': 20.0,          # °C
            'emission_factor': 5.0,        # g NH3/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 50, 'max': 200},
            'dagelijkse_productie': {'min': 10.0, 'max': 30.0},
            'tan_input': {'min': 0.0, 'max': 4.0},
            'ureum_input': {'min': 0.5, 'max': 6.0},
            'organic_n_input': {'min': 1.5, 'max': 5.0},
            'ph_default': {'min': 6.8, 'max': 7.6},
            'temp_default': {'min': 15.0, 'max': 25.0},
            'emission_factor': {'min': 2.0, 'max': 15.0},
        }
    }
}

def get_mestkelder_config(animal_type):
    """Haal configuratie op voor specifiek diertype"""
    return MESTKELDER_CONFIGS.get(animal_type, MESTKELDER_CONFIGS['melkvee'])

def validate_parameter_ranges(param_name, value, animal_type):
    """Valideer parameter waarde voor specifiek diertype"""
    config = get_mestkelder_config(animal_type)
    warnings = []
    
    if param_name in config['ranges']:
        range_info = config['ranges'][param_name]
        if value < range_info['min']:
            warnings.append(f"⚠️ {param_name} is lager dan aanbevolen minimum ({range_info['min']})")
        elif value > range_info['max']:
            warnings.append(f"⚠️ {param_name} is hoger dan aanbevolen maximum ({range_info['max']})")
    
    return warnings

def create_custom_metric_container(value, label, unit=""):
    """Maak een aangepaste metric container met betere layout"""
    return f"""
    <div class="metric-container">
        <div class="metric-value">{value}</div>
        <div class="metric-label">{label} {unit}</div>
    </div>
    """

def main():
    # Hoofdtitel met versie badge
    st.markdown('''
    <div style="text-align: center;">
        <h1 class="main-header">🏭 Mestkelder Fed-batch Reactor Model</h1>
        <span class="version-badge">v1.2</span>
    </div>
    ''', unsafe_allow_html=True)
    
    # Sidebar voor model parameters
    with st.sidebar:
        st.markdown('<h3 class="section-header">⚙️ Model Parameters</h3>', unsafe_allow_html=True)
        
        # Diersoort selectie
        st.markdown('<h4 class="section-header">🐄 Diersoort Selectie</h4>', unsafe_allow_html=True)
        
        animal_type = st.radio(
            "Selecteer diersoort:",
            options=['melkvee', 'varkens', 'kalveren'],
            format_func=lambda x: f"{MESTKELDER_CONFIGS[x]['icon']} {MESTKELDER_CONFIGS[x]['name']}",
            key='animal_type'
        )
        
        # Haal configuratie op voor geselecteerd diertype
        config = get_mestkelder_config(animal_type)
        animal_params = get_animal_parameters(animal_type)
        
        # Toon beschrijving
        st.markdown(f"*{config['description']}*")
        
        # Bedrijfsparameters
        st.markdown('<h4 class="section-header">🏢 Bedrijfsparameters</h4>', unsafe_allow_html=True)
        
        aantal_dieren = st.slider(
            "Aantal dieren",
            min_value=config['ranges']['aantal_dieren']['min'],
            max_value=config['ranges']['aantal_dieren']['max'],
            value=config['defaults']['aantal_dieren'],
            step=10,
            key='aantal_dieren'
        )
        
        dagelijkse_productie = st.slider(
            "Dagelijkse mestproductie per dier (kg/dag)",
            min_value=config['ranges']['dagelijkse_productie']['min'],
            max_value=config['ranges']['dagelijkse_productie']['max'],
            value=config['defaults']['dagelijkse_productie'],
            step=0.5,
            key='dagelijkse_productie'
        )
        
        # Mestsamenstelling
        st.markdown('<h4 class="section-header">🧪 Mestsamenstelling</h4>', unsafe_allow_html=True)
        
        tan_input = st.slider(
            "TAN input concentratie (g N/kg mest)",
            min_value=config['ranges']['tan_input']['min'],
            max_value=config['ranges']['tan_input']['max'],
            value=config['defaults']['tan_input'],
            step=0.1,
            key='tan_input'
        )
        
        ureum_input = st.slider(
            "Ureum input concentratie (g N/kg mest)",
            min_value=config['ranges']['ureum_input']['min'],
            max_value=config['ranges']['ureum_input']['max'],
            value=config['defaults']['ureum_input'],
            step=0.1,
            key='ureum_input'
        )
        
        organic_n_input = st.slider(
            "Organische N input concentratie (g N/kg mest)",
            min_value=config['ranges']['organic_n_input']['min'],
            max_value=config['ranges']['organic_n_input']['max'],
            value=config['defaults']['organic_n_input'],
            step=0.1,
            key='organic_n_input'
        )
        
        # NIEUWE SECTIE: Kinetische Parameters
        st.markdown('<h4 class="section-header">⚗️ Kinetische Parameters</h4>', unsafe_allow_html=True)
        st.markdown('<div class="kinetics-section">', unsafe_allow_html=True)
        
        st.markdown("**Urease Kinetiek (Ureum → TAN)**")
        urease_vmax = st.slider(
            "Vmax urease (mmol/kg/min)",
            min_value=5.0,
            max_value=50.0,
            value=animal_params['urease']['vmax'],
            step=1.0,
            help="Maximale urease activiteit",
            key='urease_vmax'
        )
        
        urease_km = st.slider(
            "Km urease (mmol/L)",
            min_value=20.0,
            max_value=150.0,
            value=animal_params['urease']['km'],
            step=5.0,
            help="Michaelis constante voor urease",
            key='urease_km'
        )
        
        st.markdown("**Mineralisatie Kinetiek (Org-N → TAN)**")
        mineralization_k = st.slider(
            "k mineralisatie (dag⁻¹)",
            min_value=0.001,
            max_value=0.010,
            value=animal_params['mineralization']['k_min'],
            step=0.0005,
            format="%.4f",
            help="Eerste-orde snelheidsconstante voor mineralisatie",
            key='mineralization_k'
        )
        
        st.markdown('</div>', unsafe_allow_html=True)
        
        # Omgevingsparameters
        st.markdown('<h4 class="section-header">🌡️ Omgevingsparameters</h4>', unsafe_allow_html=True)
        
        # pH methode
        ph_method = st.selectbox(
            "pH methode",
            options=['constant', 'linear', 'exponential', 'sinusoidal'],
            format_func=lambda x: {
                'constant': 'Constante waarde',
                'linear': 'Lineaire verandering',
                'exponential': 'Exponentiële verandering',
                'sinusoidal': 'Sinusoïdale variatie'
            }[x],
            key='ph_method'
        )
        
        # pH parameters afhankelijk van methode
        if ph_method == 'constant':
            ph_value = st.slider(
                "pH waarde",
                min_value=config['ranges']['ph_default']['min'],
                max_value=config['ranges']['ph_default']['max'],
                value=config['defaults']['ph_default'],
                step=0.1,
                key='ph_constant'
            )
            ph_params = {'value': ph_value}
        elif ph_method == 'linear':
            ph_start = st.slider("Start pH", 6.0, 8.5, config['defaults']['ph_default'], 0.1, key='ph_start')
            ph_end = st.slider("Eind pH", 6.0, 8.5, config['defaults']['ph_default'] + 0.5, 0.1, key='ph_end')
            ph_params = {'start': ph_start, 'end': ph_end}
        elif ph_method == 'exponential':
            ph_initial = st.slider("Initiële pH", 6.0, 8.5, config['defaults']['ph_default'], 0.1, key='ph_initial')
            ph_final = st.slider("Finale pH", 6.0, 8.5, config['defaults']['ph_default'] + 0.5, 0.1, key='ph_final')
            ph_rate = st.slider("Exponentiële rate", 0.01, 0.5, 0.1, 0.01, key='ph_rate')
            ph_params = {'initial': ph_initial, 'final': ph_final, 'rate': ph_rate}
        else:  # sinusoidal
            ph_mean = st.slider("Gemiddelde pH", 6.0, 8.5, config['defaults']['ph_default'], 0.1, key='ph_mean')
            ph_amplitude = st.slider("pH amplitude", 0.1, 1.0, 0.3, 0.1, key='ph_amplitude')
            ph_period = st.slider("Periode (dagen)", 1, 30, 7, 1, key='ph_period')
            ph_params = {'mean': ph_mean, 'amplitude': ph_amplitude, 'period': ph_period}
        
        # Temperatuur methode
        temp_method = st.selectbox(
            "Temperatuur methode",
            options=['constant', 'linear', 'exponential', 'sinusoidal'],
            format_func=lambda x: {
                'constant': 'Constante waarde',
                'linear': 'Lineaire verandering',
                'exponential': 'Exponentiële verandering',
                'sinusoidal': 'Sinusoïdale variatie'
            }[x],
            key='temp_method'
        )
        
        # Temperatuur parameters afhankelijk van methode
        if temp_method == 'constant':
            temp_value = st.slider(
                "Temperatuur (°C)",
                min_value=config['ranges']['temp_default']['min'],
                max_value=config['ranges']['temp_default']['max'],
                value=config['defaults']['temp_default'],
                step=0.5,
                key='temp_constant'
            )
            temp_params = {'value': temp_value}
        elif temp_method == 'linear':
            temp_start = st.slider("Start temperatuur (°C)", 5.0, 35.0, config['defaults']['temp_default'], 0.5, key='temp_start')
            temp_end = st.slider("Eind temperatuur (°C)", 5.0, 35.0, config['defaults']['temp_default'] + 5.0, 0.5, key='temp_end')
            temp_params = {'start': temp_start, 'end': temp_end}
        elif temp_method == 'exponential':
            temp_initial = st.slider("Initiële temperatuur (°C)", 5.0, 35.0, config['defaults']['temp_default'], 0.5, key='temp_initial')
            temp_final = st.slider("Finale temperatuur (°C)", 5.0, 35.0, config['defaults']['temp_default'] + 5.0, 0.5, key='temp_final')
            temp_rate = st.slider("Exponentiële rate", 0.01, 0.5, 0.1, 0.01, key='temp_rate')
            temp_params = {'initial': temp_initial, 'final': temp_final, 'rate': temp_rate}
        else:  # sinusoidal
            temp_mean = st.slider("Gemiddelde temperatuur (°C)", 5.0, 35.0, config['defaults']['temp_default'], 0.5, key='temp_mean')
            temp_amplitude = st.slider("Temperatuur amplitude (°C)", 1.0, 10.0, 5.0, 0.5, key='temp_amplitude')
            temp_period = st.slider("Periode (dagen)", 1, 30, 7, 1, key='temp_period')
            temp_params = {'mean': temp_mean, 'amplitude': temp_amplitude, 'period': temp_period}
        
        # Emissie parameters
        st.markdown('<h4 class="section-header">💨 Emissie Parameters</h4>', unsafe_allow_html=True)
        
        emission_factor = st.slider(
            "Ammoniak emissiefactor (g NH3/dag)",
            min_value=config['ranges']['emission_factor']['min'],
            max_value=config['ranges']['emission_factor']['max'],
            value=config['defaults']['emission_factor'],
            step=0.5,
            key='emission_factor'
        )
        
        # Simulatie parameters
        st.markdown('<h4 class="section-header">⏱️ Simulatie Parameters</h4>', unsafe_allow_html=True)
        
        simulation_days = st.slider(
            "Simulatieduur (dagen)",
            min_value=1,
            max_value=200,
            value=30,
            step=1,
            key='simulation_days'
        )
        
        time_step = st.slider(
            "Tijdstap (dagen)",
            min_value=0.1,
            max_value=5.0,
            value=1.0,
            step=0.1,
            key='time_step'
        )
    
    # Hoofdinhoud
    col1, col2 = st.columns([2, 1])
    
    with col1:
        # Model beschrijving
        st.markdown('<div class="fedbatch-highlight">', unsafe_allow_html=True)
        st.markdown('<h3 class="section-header">📊 Model 1: Mestkelder Biochemische Processen</h3>', unsafe_allow_html=True)
        
        st.markdown("""
        Dit model simuleert een mestkelder als een Fed-batch bioreactor waarin biochemische transformaties van 
        stikstofverbindingen plaatsvinden. Het model berekent de omzetting van ureum en organische stikstof naar TAN (Totaal 
        Ammoniakale Stikstof) over tijd, rekening houdend met pH, temperatuur en diersoort-specifieke parameters.
        
        **Versie 1.2 Verbeteringen:**
        - ⚗️ Aanpasbare kinetische parameters (Vmax, Km, k-waarden)
        - 📊 Verbeterde layout voor resultaten
        - 🔬 Bevestiging pH/temperatuur afhankelijkheid reactiesnelheden
        
        **Compatibel met Model 2:** De output van dit model kan worden gebruikt als input voor het Ammoniak Emissie Model v1.3 
        voor verdere emissieberekeningen.
        """)
        st.markdown('</div>', unsafe_allow_html=True)
        
        # Kinetische informatie
        st.markdown('<h3 class="section-header">🧬 Biochemische Reacties</h3>', unsafe_allow_html=True)
        
        col_urease, col_min = st.columns(2)
        
        with col_urease:
            st.markdown("""
            **Urease Activiteit (Ureum → TAN)**
            - ✅ pH afhankelijk (optimum: 6.7-7.5)
            - ✅ Temperatuur afhankelijk (Arrhenius)
            - ⚗️ Michaelis-Menten kinetiek
            - 🎛️ Aanpasbare Vmax en Km
            """)
        
        with col_min:
            st.markdown("""
            **Mineralisatie (Organische N → TAN)**
            - ✅ pH afhankelijk (optimum: 6.5-7.0)
            - ✅ Temperatuur afhankelijk (Arrhenius)
            - ⚗️ Eerste-orde kinetiek
            - 🎛️ Aanpasbare k-waarde
            """)
        
        # Simulatie sectie
        st.markdown('<h3 class="section-header">🚀 Simulatie Uitvoeren</h3>', unsafe_allow_html=True)
        
        if st.button("▶️ Start Fed-batch Simulatie", type="primary", use_container_width=True):
            with st.spinner("🔄 Fed-batch simulatie wordt uitgevoerd..."):
                try:
                    # Verzamel alle parameters
                    all_params = {
                        'animal_type': animal_type,
                        'aantal_dieren': aantal_dieren,
                        'dagelijkse_productie': dagelijkse_productie,
                        'tan_input': tan_input,
                        'ureum_input': ureum_input,
                        'organic_n_input': organic_n_input,
                        'ph_method': ph_method,
                        'ph_params': ph_params,
                        'temp_method': temp_method,
                        'temp_params': temp_params,
                        'emission_factor': emission_factor,
                        'simulation_days': simulation_days,
                        'time_step': time_step,
                        # Nieuwe kinetische parameters
                        'urease_vmax': urease_vmax,
                        'urease_km': urease_km,
                        'mineralization_k': mineralization_k
                    }
                    
                    # Maak pH en temperatuur functies
                    ph_func = create_ph_function(ph_method, ph_params)
                    temp_func = create_temperature_function(temp_method, temp_params)
                    
                    # Maak aangepaste animal parameters met gebruiker instellingen
                    custom_animal_params = animal_params.copy()
                    custom_animal_params['urease']['vmax'] = urease_vmax
                    custom_animal_params['urease']['km'] = urease_km
                    custom_animal_params['mineralization']['k_min'] = mineralization_k
                    
                    # Maak reactor
                    simulation_params = {
                        'daily_production': aantal_dieren * dagelijkse_productie,
                        'tan_input': tan_input,
                        'urea_input': ureum_input,
                        'organic_n_input': organic_n_input,
                        'emission_factor': emission_factor,
                        'ph_function': ph_func,
                        'temp_function': temp_func,
                        'custom_kinetics': custom_animal_params  # Nieuwe parameter
                    }
                    
                    reactor = FedBatchReactor(
                        animal_type=animal_type,
                        simulation_params=simulation_params
                    )
                    
                    # Voer simulatie uit
                    t_span = (0, simulation_days)
                    t_eval = np.linspace(0, simulation_days, int(simulation_days/time_step) + 1)
                    initial_conditions = {
                        'volume': 0.1,  # Start met minimaal volume
                        'tan': tan_input,
                        'urea': ureum_input,
                        'organic_n': organic_n_input
                    }
                    
                    results = reactor.solve(
                        t_span=t_span,
                        t_eval=t_eval,
                        initial_conditions=initial_conditions
                    )
                    
                    if results['success']:
                        st.success("✅ Simulatie succesvol voltooid!")
                        
                        # Sla resultaten op in session state voor verdere verwerking
                        st.session_state['simulation_results'] = results
                        st.session_state['simulation_params'] = all_params
                        
                        # Bereken samenvatting metrics
                        metrics = create_summary_metrics(results, all_params)
                        st.session_state['simulation_metrics'] = metrics
                        
                        # Toon basis resultaten met verbeterde layout
                        st.markdown('<div class="result-box">', unsafe_allow_html=True)
                        st.markdown("**📊 Simulatie Resultaten:**")
                        
                        col1_res, col2_res, col3_res = st.columns(3)
                        
                        with col1_res:
                            st.markdown(create_custom_metric_container(
                                f"{results['volume'][-1]:.0f}", 
                                "Eindvolume", 
                                "(L)"
                            ), unsafe_allow_html=True)
                        
                        with col2_res:
                            st.markdown(create_custom_metric_container(
                                f"{results['tan_concentration'][-1]:.2f}", 
                                "Eind TAN", 
                                "(g N/kg)"
                            ), unsafe_allow_html=True)
                        
                        with col3_res:
                            st.markdown(create_custom_metric_container(
                                f"{results['total_tan'][-1]:.1f}", 
                                "Totale TAN", 
                                "(kg N)"
                            ), unsafe_allow_html=True)
                        
                        st.markdown('</div>', unsafe_allow_html=True)
                        
                    else:
                        st.error(f"❌ Simulatie gefaald: {results['message']}")
                        
                except Exception as e:
                    st.error(f"❌ Fout tijdens simulatie: {str(e)}")
    
    with col2:
        # Parameter overzicht
        st.markdown('<h3 class="section-header">📋 Parameter Overzicht</h3>', unsafe_allow_html=True)
        
        # Maak parameter tabel
        param_data = [
            ["Diertype", f"{config['icon']} {config['name']}"],
            ["Aantal dieren", f"{aantal_dieren}"],
            ["Dagelijkse mestproductie per dier", f"{dagelijkse_productie:.1f} kg/dag"],
            ["Totale dagelijkse mestproductie", f"{aantal_dieren * dagelijkse_productie:.0f} kg/dag"],
            ["TAN input concentratie", f"{tan_input:.2f} g N/kg"],
            ["Ureum input concentratie", f"{ureum_input:.2f} g N/kg"],
            ["Organische N input concentratie", f"{organic_n_input:.2f} g N/kg"],
            ["pH methode", ph_method],
            ["Temperatuur methode", temp_method],
            ["Ammoniak emissiefactor", f"{emission_factor:.1f} g NH3/dag"],
            ["", ""],
            ["**Kinetische Parameters**", ""],
            ["Vmax urease", f"{urease_vmax:.1f} mmol/kg/min"],
            ["Km urease", f"{urease_km:.1f} mmol/L"],
            ["k mineralisatie", f"{mineralization_k:.4f} dag⁻¹"]
        ]
        
        param_df = pd.DataFrame(param_data, columns=["Parameter", "Waarde"])
        st.dataframe(param_df, use_container_width=True, hide_index=True)
        
        # Validatie waarschuwingen
        warnings = []
        for param_name, value in [
            ('aantal_dieren', aantal_dieren),
            ('dagelijkse_productie', dagelijkse_productie),
            ('tan_input', tan_input),
            ('ureum_input', ureum_input),
            ('organic_n_input', organic_n_input),
            ('emission_factor', emission_factor)
        ]:
            warnings.extend(validate_parameter_ranges(param_name, value, animal_type))
        
        if warnings:
            st.markdown('<div class="warning-box">', unsafe_allow_html=True)
            st.markdown("**⚠️ Parameter Waarschuwingen:**")
            for warning in warnings:
                st.markdown(f"- {warning}")
            st.markdown('</div>', unsafe_allow_html=True)
    
    # Resultaten sectie (alleen tonen als simulatie is uitgevoerd)
    if 'simulation_results' in st.session_state and st.session_state['simulation_results']['success']:
        st.markdown('<h2 class="section-header">📊 Simulatie Resultaten</h2>', unsafe_allow_html=True)
        
        results = st.session_state['simulation_results']
        params = st.session_state['simulation_params']
        metrics = st.session_state.get('simulation_metrics', {})
        
        # Samenvatting metrics met verbeterde layout
        st.markdown('<h3 class="section-header">📈 Simulatie Samenvatting</h3>', unsafe_allow_html=True)
        
        col1_sum, col2_sum, col3_sum, col4_sum = st.columns(4)
        
        with col1_sum:
            st.markdown(create_custom_metric_container(
                f"{results['volume'][-1]:.0f}", 
                "Eindvolume", 
                "(L)"
            ), unsafe_allow_html=True)
        
        with col2_sum:
            st.markdown(create_custom_metric_container(
                f"{results['tan_concentration'][-1]:.2f}", 
                "Eind TAN", 
                "(g N/kg)"
            ), unsafe_allow_html=True)
        
        with col3_sum:
            st.markdown(create_custom_metric_container(
                f"{results['total_tan'][-1]:.1f}", 
                "Totale TAN", 
                "(kg N)"
            ), unsafe_allow_html=True)
        
        with col4_sum:
            ureum_conversie = ((results['urea_concentration'][0] - results['urea_concentration'][-1]) / 
                              results['urea_concentration'][0] * 100) if results['urea_concentration'][0] > 0 else 0
            st.markdown(create_custom_metric_container(
                f"{ureum_conversie:.1f}%", 
                "Ureum Conversie", 
                ""
            ), unsafe_allow_html=True)
        
        # Tabs voor verschillende visualisaties
        tab1, tab2, tab3, tab4, tab5, tab6 = st.tabs([
            "📈 Volume", "🧪 Concentraties", "⚖️ Totale Hoeveelheden", 
            "🌡️ Omgeving", "⚡ Reactiesnelheden", "📋 Data Export"
        ])
        
        with tab1:
            st.plotly_chart(create_volume_plot(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>📊 Volume Interpretatie</h4>
                <p>Deze grafiek toont de accumulatie van mest in de kelder over tijd. In een Fed-batch systeem 
                neemt het volume lineair toe door de dagelijkse toevoer van verse mest. Het eindvolume geeft 
                aan hoeveel mest er na de simulatieperiode in de kelder aanwezig is.</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab2:
            st.plotly_chart(create_concentration_plots(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>🧪 Concentratie Interpretatie</h4>
                <p><strong>TAN:</strong> Neemt toe door ureum hydrolyse en mineralisatie, neemt af door emissie.<br>
                <strong>Ureum:</strong> Neemt af door enzymatische hydrolyse naar TAN (pH/temp afhankelijk).<br>
                <strong>Organische N:</strong> Neemt langzaam af door microbiële mineralisatie naar TAN (pH/temp afhankelijk).</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab3:
            st.plotly_chart(create_total_amounts_plot(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>⚖️ Totale Hoeveelheden Interpretatie</h4>
                <p>Deze grafieken tonen de absolute hoeveelheden stikstof in de mestkelder. Door de 
                toenemende volume en biochemische transformaties kunnen de totale hoeveelheden zowel 
                toenemen (door input) als afnemen (door conversie en emissie).</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab4:
            st.plotly_chart(create_environmental_parameters_plot(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>🌡️ Omgevingsparameters Interpretatie</h4>
                <p>pH en temperatuur beïnvloeden de snelheid van biochemische reacties. Hogere temperaturen 
                versnellen enzymatische activiteit, terwijl pH de optimale werking van urease en 
                mineralisatie-processen bepaalt. <strong>Beide reactiesnelheden zijn bevestigd als pH/temperatuur afhankelijk.</strong></p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab5:
            st.plotly_chart(create_reaction_rates_plot(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>⚡ Reactiesnelheden Interpretatie</h4>
                <p><strong>Urease:</strong> Enzymatische activiteit voor ureum hydrolyse (mmol/kg/min). ✅ pH/temp afhankelijk.<br>
                <strong>Mineralisatie:</strong> Microbiële omzetting van organische N (mg N/kg/dag). ✅ pH/temp afhankelijk.<br>
                <strong>Emissie:</strong> Ammoniak verlies naar de atmosfeer (g N/dag).</p>
                <p><strong>Versie 1.2:</strong> Kinetische parameters zijn nu aanpasbaar via sliders!</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab6:
            st.markdown("### 📋 Data Export voor Model 2 Compatibiliteit")
            
            export_df = create_export_data(results, params, metrics)
            
            st.markdown("""
            <div class="info-box">
                <h4>🔗 Model 2 Compatibiliteit</h4>
                <p>Deze data kan worden gebruikt als input voor het Ammoniak Emissie Model v1.3 (Model 2). 
                De TAN concentraties en omgevingsparameters zijn direct bruikbaar voor verdere 
                emissieberekeningen.</p>
            </div>
            """, unsafe_allow_html=True)
            
            # Toon preview van export data
            st.dataframe(export_df.head(10), use_container_width=True)
            
            # Download knop
            csv_data = export_df.to_csv(index=False)
            st.download_button(
                label="📥 Download CSV voor Model 2",
                data=csv_data,
                file_name=f"mestkelder_simulatie_v1.2_{params['animal_type']}_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
                mime="text/csv",
                use_container_width=True
            )
            
            # Samenvatting voor Model 2
            st.markdown("### 📊 Samenvatting voor Model 2")
            
            model2_summary = pd.DataFrame([
                ["Gemiddelde TAN", f"{np.mean(results['tan_concentration']):.2f}", "g N/kg mest"],
                ["Maximum TAN", f"{np.max(results['tan_concentration']):.2f}", "g N/kg mest"],
                ["Gemiddelde pH", f"{np.mean(results['ph']):.2f}", "-"],
                ["Gemiddelde Temperatuur", f"{np.mean(results['temperature']):.1f}", "°C"],
                ["Simulatieduur", f"{len(results['time'])}", "dagen"],
                ["Diertype", f"{params['animal_type']}", "-"],
                ["Model Versie", "1.2", "-"]
            ], columns=["Parameter", "Waarde", "Eenheid"])
            
            st.dataframe(model2_summary, use_container_width=True, hide_index=True)

if __name__ == "__main__":
    main()

