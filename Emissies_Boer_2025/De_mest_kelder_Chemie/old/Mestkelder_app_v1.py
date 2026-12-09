#!/usr/bin/env python3
"""
Streamlit App voor Mestkelder Fed-batch Bioreactor Model - VERSIE 1.0
Implementeert Fed-batch reactor model voor mestkelders met biochemische transformaties
Compatibel met Ammoniak Emissie Model v1.3 (Model 2)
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
    page_title="Mestkelder Fed-batch Reactor Model v1.0",
    page_icon="🏭",
    layout="wide",
    initial_sidebar_state="expanded"
)

# CSS voor styling (gebaseerd op model 2)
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
    .fedbatch-highlight {
        background: linear-gradient(135deg, #e3f2fd, #f3e5f5);
        border: 2px solid #1976d2;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
</style>
""", unsafe_allow_html=True)

# Diertype configuraties (aangepast voor mestkelder model)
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
            'dagelijkse_productie': 3,   # kg mest/dier/dag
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
            'organic_n_input': {'min': 1, 'max': 6.0},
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

def create_parameter_overview_table(params, animal_type):
    """Maak een overzichtstabel van alle parameters"""
    config = get_mestkelder_config(animal_type)
    
    data = []
    data.append(["Diertype", f"{config['name']} {config['icon']}", "-"])
    data.append(["Aantal dieren", f"{params['aantal_dieren']}", "stuks"])
    data.append(["Dagelijkse mestproductie per dier", f"{params['dagelijkse_productie']:.1f}", "kg/dier/dag"])
    data.append(["Totale dagelijkse mestproductie", f"{params['aantal_dieren'] * params['dagelijkse_productie']:.0f}", "kg/dag"])
    data.append(["TAN input concentratie", f"{params['tan_input']:.2f}", "g N/kg mest"])
    data.append(["Ureum input concentratie", f"{params['ureum_input']:.2f}", "g N/kg mest"])
    data.append(["Organische N input concentratie", f"{params['organic_n_input']:.2f}", "g N/kg mest"])
    data.append(["pH methode", params['ph_method'], "-"])
    data.append(["Temperatuur methode", params['temp_method'], "-"])
    data.append(["Ammoniak emissiefactor", f"{params['emission_factor']:.1f}", "g NH₃/dag"])
    data.append(["Simulatieduur", f"{params['simulation_days']}", "dagen"])
    
    df = pd.DataFrame(data, columns=["Parameter", "Waarde", "Eenheid"])
    return df

def main():
    """Hoofdfunctie van de Streamlit app"""
    
    # Header
    st.markdown('<h1 class="main-header">🏭 Mestkelder Fed-batch Reactor Model v1.0</h1>', 
                unsafe_allow_html=True)
    
    st.markdown("""
    <div class="info-box">
        <h3>📊 Model 1: Mestkelder Biochemische Processen</h3>
        <p>Dit model simuleert een mestkelder als een Fed-batch bioreactor waarin biochemische transformaties 
        van stikstofverbindingen plaatsvinden. Het model berekent de omzetting van ureum en organische stikstof 
        naar TAN (Totaal Ammoniakale Stikstof) over tijd, rekening houdend met pH, temperatuur en diersoort-specifieke parameters.</p>
        <p><strong>Compatibel met Model 2:</strong> De output van dit model kan worden gebruikt als input voor 
        het Ammoniak Emissie Model v1.3 voor verdere emissieberekeningen.</p>
    </div>
    """, unsafe_allow_html=True)
    
    # Sidebar voor parameters
    with st.sidebar:
        st.markdown('<h2 class="section-header">⚙️ Model Parameters</h2>', unsafe_allow_html=True)
        
        # Diersoort selectie
        st.markdown('<div class="animal-selector">', unsafe_allow_html=True)
        st.markdown("### 🐄 Diersoort Selectie")
        
        animal_type = st.radio(
            "Selecteer diersoort:",
            options=['melkvee', 'varkens', 'kalveren'],
            format_func=lambda x: f"{MESTKELDER_CONFIGS[x]['icon']} {MESTKELDER_CONFIGS[x]['name']}",
            key='animal_type'
        )
        
        config = get_mestkelder_config(animal_type)
        st.markdown(f"*{config['description']}*")
        st.markdown('</div>', unsafe_allow_html=True)
        
        # Bedrijfsparameters
        st.markdown("### 🏢 Bedrijfsparameters")
        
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
        st.markdown("### 🧪 Mestsamenstelling")
        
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
        
        # pH en temperatuur methoden
        st.markdown("### 🌡️ Omgevingsparameters")
        
        ph_method = st.selectbox(
            "pH methode",
            options=['constant', 'linear', 'seasonal', 'interpolation'],
            format_func=lambda x: {
                'constant': 'Constante waarde',
                'linear': 'Lineaire verandering',
                'seasonal': 'Seizoenspatroon',
                'interpolation': 'Gebruiker-gedefinieerd'
            }[x],
            key='ph_method'
        )
        
        # pH parameters op basis van methode
        ph_params = {}
        if ph_method == 'constant':
            ph_params['value'] = st.number_input(
                "pH waarde",
                min_value=5.0,
                max_value=9.0,
                value=config['defaults']['ph_default'],
                step=0.1,
                key='ph_constant'
            )
        elif ph_method == 'linear':
            col1, col2 = st.columns(2)
            with col1:
                ph_params['start_value'] = st.number_input(
                    "Start pH",
                    min_value=5.0,
                    max_value=9.0,
                    value=config['defaults']['ph_default'],
                    step=0.1,
                    key='ph_start'
                )
            with col2:
                ph_params['end_value'] = st.number_input(
                    "Eind pH",
                    min_value=5.0,
                    max_value=9.0,
                    value=config['defaults']['ph_default'] + 0.5,
                    step=0.1,
                    key='ph_end'
                )
            ph_params['duration'] = st.number_input(
                "Duur verandering (dagen)",
                min_value=1,
                max_value=200,
                value=30,
                step=1,
                key='ph_duration'
            )
        elif ph_method == 'seasonal':
            ph_params['mean_value'] = st.number_input(
                "Gemiddelde pH",
                min_value=5.0,
                max_value=9.0,
                value=config['defaults']['ph_default'],
                step=0.1,
                key='ph_mean'
            )
            ph_params['amplitude'] = st.number_input(
                "Amplitude",
                min_value=0.0,
                max_value=2.0,
                value=0.3,
                step=0.1,
                key='ph_amplitude'
            )
            ph_params['phase_shift'] = st.slider(
                "Fase verschuiving (dagen)",
                min_value=0,
                max_value=365,
                value=0,
                step=1,
                key='ph_phase'
            )
        
        # Temperatuur methode
        temp_method = st.selectbox(
            "Temperatuur methode",
            options=['constant', 'linear', 'seasonal', 'interpolation'],
            format_func=lambda x: {
                'constant': 'Constante waarde',
                'linear': 'Lineaire verandering',
                'seasonal': 'Seizoenspatroon',
                'interpolation': 'Gebruiker-gedefinieerd'
            }[x],
            key='temp_method'
        )
        
        # Temperatuur parameters op basis van methode
        temp_params = {}
        if temp_method == 'constant':
            temp_params['value'] = st.number_input(
                "Temperatuur (°C)",
                min_value=-10.0,
                max_value=40.0,
                value=config['defaults']['temp_default'],
                step=1.0,
                key='temp_constant'
            )
        elif temp_method == 'linear':
            col1, col2 = st.columns(2)
            with col1:
                temp_params['start_value'] = st.number_input(
                    "Start temperatuur (°C)",
                    min_value=-10.0,
                    max_value=40.0,
                    value=config['defaults']['temp_default'],
                    step=1.0,
                    key='temp_start'
                )
            with col2:
                temp_params['end_value'] = st.number_input(
                    "Eind temperatuur (°C)",
                    min_value=-10.0,
                    max_value=40.0,
                    value=config['defaults']['temp_default'] + 10.0,
                    step=1.0,
                    key='temp_end'
                )
            temp_params['duration'] = st.number_input(
                "Duur verandering (dagen)",
                min_value=1,
                max_value=200,
                value=30,
                step=1,
                key='temp_duration'
            )
        elif temp_method == 'seasonal':
            temp_params['mean_value'] = st.number_input(
                "Gemiddelde temperatuur (°C)",
                min_value=-10.0,
                max_value=40.0,
                value=config['defaults']['temp_default'],
                step=1.0,
                key='temp_mean'
            )
            temp_params['amplitude'] = st.number_input(
                "Amplitude (°C)",
                min_value=0.0,
                max_value=20.0,
                value=10.0,
                step=1.0,
                key='temp_amplitude'
            )
            temp_params['phase_shift'] = st.slider(
                "Fase verschuiving (dagen)",
                min_value=0,
                max_value=365,
                value=0,
                step=1,
                key='temp_phase'
            )
        
        # Emissie parameters
        st.markdown("### 💨 Emissie Parameters")
        
        emission_factor = st.slider(
            "Ammoniak emissiefactor (g NH₃/dag)",
            min_value=config['ranges']['emission_factor']['min'],
            max_value=config['ranges']['emission_factor']['max'],
            value=config['defaults']['emission_factor'],
            step=1.0,
            key='emission_factor'
        )
        
        # Simulatie parameters
        st.markdown("### ⏱️ Simulatie Parameters")
        
        simulation_days = st.slider(
            "Simulatieduur (dagen)",
            min_value=1,
            max_value=200,
            value=30,
            step=1,
            key='simulation_days'
        )
        
        output_interval = st.slider(
            "Output interval (dagen)",
            min_value=0.1,
            max_value=5.0,
            value=1.0,
            step=0.1,
            key='output_interval'
        )
    
    # Hoofdpaneel
    col1, col2 = st.columns([2, 1])
    
    with col2:
        st.markdown('<h3 class="section-header">📋 Parameter Overzicht</h3>', unsafe_allow_html=True)
        
        # Verzamel alle parameters
        all_params = {
            'animal_type': animal_type,
            'aantal_dieren': aantal_dieren,
            'dagelijkse_productie': dagelijkse_productie,
            'tan_input': tan_input,
            'ureum_input': ureum_input,
            'organic_n_input': organic_n_input,
            'ph_method': ph_method,
            'temp_method': temp_method,
            'emission_factor': emission_factor,
            'simulation_days': simulation_days
        }
        
        # Toon parameter tabel
        param_table = create_parameter_overview_table(all_params, animal_type)
        st.dataframe(param_table, use_container_width=True, hide_index=True)
        
        # Validatie waarschuwingen
        warnings = []
        for param in ['dagelijkse_productie', 'tan_input', 'ureum_input', 'organic_n_input', 'emission_factor']:
            warnings.extend(validate_parameter_ranges(param, all_params[param], animal_type))
        
        if warnings:
            st.markdown('<div class="warning-box">', unsafe_allow_html=True)
            st.markdown("**⚠️ Waarschuwingen:**")
            for warning in warnings:
                st.markdown(f"- {warning}")
            st.markdown('</div>', unsafe_allow_html=True)
    
    with col1:
        st.markdown('<h3 class="section-header">🚀 Simulatie Uitvoeren</h3>', unsafe_allow_html=True)
        
        if st.button("▶️ Start Fed-batch Simulatie", type="primary", use_container_width=True):
            with st.spinner("Simulatie wordt uitgevoerd..."):
                try:
                    # Maak pH en temperatuur functies
                    ph_function = create_ph_function(ph_method, ph_params)
                    temp_function = create_temperature_function(temp_method, temp_params)
                    
                    # Simulatie parameters
                    simulation_params = {
                        'daily_production': aantal_dieren * dagelijkse_productie,
                        'tan_input': tan_input,
                        'urea_input': ureum_input,
                        'organic_n_input': organic_n_input,
                        'emission_factor': emission_factor,
                        'ph_function': ph_function,
                        'temp_function': temp_function
                    }
                    
                    # Maak reactor
                    reactor = FedBatchReactor(animal_type, simulation_params)
                    
                    # Simulatie instellingen
                    t_span = (0, simulation_days)
                    t_eval = np.arange(0, simulation_days + output_interval, output_interval)
                    initial_conditions = {
                        'volume': 0.1,  # Start met minimaal volume
                        'tan': 0.0,
                        'urea': 0.0,
                        'organic_n': 0.0
                    }
                    
                    # Los op
                    results = reactor.solve(t_span, t_eval, initial_conditions)
                    
                    if results['success']:
                        st.success("✅ Simulatie succesvol voltooid!")
                        
                        # Sla resultaten op in session state voor verdere verwerking
                        st.session_state['simulation_results'] = results
                        st.session_state['simulation_params'] = all_params
                        
                        # Bereken samenvatting metrics
                        metrics = create_summary_metrics(results, all_params)
                        st.session_state['simulation_metrics'] = metrics
                        
                        # Toon basis resultaten
                        st.markdown('<div class="result-box">', unsafe_allow_html=True)
                        st.markdown("**📊 Simulatie Resultaten:**")
                        
                        col1_res, col2_res, col3_res = st.columns(3)
                        
                        with col1_res:
                            st.markdown('<div class="metric-container">', unsafe_allow_html=True)
                            st.markdown(f'<p class="metric-value">{results["volume"][-1]:.0f}</p>', unsafe_allow_html=True)
                            st.markdown('<p class="metric-label">Eindvolume (L)</p>', unsafe_allow_html=True)
                            st.markdown('</div>', unsafe_allow_html=True)
                        
                        with col2_res:
                            st.markdown('<div class="metric-container">', unsafe_allow_html=True)
                            st.markdown(f'<p class="metric-value">{results["tan_concentration"][-1]:.2f}</p>', unsafe_allow_html=True)
                            st.markdown('<p class="metric-label">Eind TAN (g N/kg)</p>', unsafe_allow_html=True)
                            st.markdown('</div>', unsafe_allow_html=True)
                        
                        with col3_res:
                            st.markdown('<div class="metric-container">', unsafe_allow_html=True)
                            st.markdown(f'<p class="metric-value">{results["total_tan"][-1]:.1f}</p>', unsafe_allow_html=True)
                            st.markdown('<p class="metric-label">Totale TAN (kg N)</p>', unsafe_allow_html=True)
                            st.markdown('</div>', unsafe_allow_html=True)
                        
                        st.markdown('</div>', unsafe_allow_html=True)
                        
                    else:
                        st.error(f"❌ Simulatie gefaald: {results['message']}")
                        
                except Exception as e:
                    st.error(f"❌ Fout tijdens simulatie: {str(e)}")
    
    # Resultaten sectie (alleen tonen als simulatie is uitgevoerd)
    if 'simulation_results' in st.session_state and st.session_state['simulation_results']['success']:
        st.markdown('<h2 class="section-header">📊 Simulatie Resultaten</h2>', unsafe_allow_html=True)
        
        results = st.session_state['simulation_results']
        params = st.session_state['simulation_params']
        metrics = st.session_state.get('simulation_metrics', {})
        
        # Samenvatting metrics
        display_summary_metrics(metrics, params['animal_type'])
        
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
                <strong>Ureum:</strong> Neemt af door enzymatische hydrolyse naar TAN.<br>
                <strong>Organische N:</strong> Neemt langzaam af door microbiële mineralisatie naar TAN.</p>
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
                mineralisatie-processen bepaalt.</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab5:
            st.plotly_chart(create_reaction_rates_plot(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>⚡ Reactiesnelheden Interpretatie</h4>
                <p><strong>Urease:</strong> Enzymatische activiteit voor ureum hydrolyse (mmol/kg/min).<br>
                <strong>Mineralisatie:</strong> Microbiële omzetting van organische N (mg N/kg/dag).<br>
                <strong>Emissie:</strong> Ammoniak verlies naar de atmosfeer (g N/dag).</p>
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
                file_name=f"mestkelder_simulatie_{params['animal_type']}_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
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
                ["Diertype", f"{params['animal_type']}", "-"]
            ], columns=["Parameter", "Waarde", "Eenheid"])
            
            st.dataframe(model2_summary, use_container_width=True, hide_index=True)

if __name__ == "__main__":
    main()

