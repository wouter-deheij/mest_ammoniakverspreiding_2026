"""
Streamlit App voor Mestkelder Fed-batch Bioreactor Model - VERSIE 1.5
Implementeert Fed-batch reactor model voor mestkelders met biochemische transformaties
Compatibel met Ammoniak Emissie Model v1.3 (Model 2)

Versie 1.5 verbeteringen:
- NIEUW: Cumulatieve ammoniak emissies toegevoegd aan "⚖️ Totale Hoeveelheden" grafiek
- Emissie factor is per dier (g NH3/dier/dag) zoals in v1.4
- Vier opties voor omgevingsfactoren (pH en temperatuur)
- CSV import functionaliteit
- Random ruis ondersteuning
- Verbeterde input validatie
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

# Configuratie van de pagina
st.set_page_config(
    page_title="Mestkelder Fed-batch Reactor Model v1.5",
    page_icon="🏭",
    layout="wide",
    initial_sidebar_state="expanded"
)

# CSS voor styling (verbeterd voor v1.5)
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
        background-color: #dc3545;
        color: white;
        padding: 0.25rem 0.5rem;
        border-radius: 0.25rem;
        font-size: 0.8rem;
        font-weight: bold;
    }
    .environment-options {
        background-color: #f8f9fa;
        padding: 1rem;
        border-radius: 0.5rem;
        border: 2px solid #007bff;
        margin: 1rem 0;
    }
    .csv-upload {
        background-color: #fff;
        padding: 1rem;
        border-radius: 0.5rem;
        border: 1px dashed #007bff;
        margin: 1rem 0;
    }
    .new-feature {
        background-color: #d4edda;
        padding: 1rem;
        border-radius: 0.5rem;
        border-left: 4px solid #28a745;
        margin: 1rem 0;
    }
</style>
""", unsafe_allow_html=True)

# Diertype configuraties (emissie factor per dier)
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
            'emission_factor': 25.0,       # g NH3/dier/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 50, 'max': 500},
            'dagelijkse_productie': {'min': 30.0, 'max': 90.0},
            'tan_input': {'min': 0.2, 'max': 5.0},
            'ureum_input': {'min': 0.5, 'max': 4.0},
            'organic_n_input': {'min': 0.5, 'max': 4.0},
            'ph_default': {'min': 6.5, 'max': 8.5},
            'temp_default': {'min': 5.0, 'max': 30.0},
            'emission_factor': {'min': 5.0, 'max': 100.0},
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
            'emission_factor': 8.0,        # g NH3/dier/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 500, 'max': 2000},
            'dagelijkse_productie': {'min': 4.0, 'max': 10.0},
            'tan_input': {'min': 1.0, 'max': 7.0},
            'ureum_input': {'min': 1.0, 'max': 5.0},
            'organic_n_input': {'min': 1.0, 'max': 6.0},
            'ph_default': {'min': 6.0, 'max': 8.0},
            'temp_default': {'min': 10.0, 'max': 25.0},
            'emission_factor': {'min': 3.0, 'max': 50.0},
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
            'emission_factor': 15.0,       # g NH3/dier/dag
        },
        'ranges': {
            'aantal_dieren': {'min': 50, 'max': 200},
            'dagelijkse_productie': {'min': 10.0, 'max': 30.0},
            'tan_input': {'min': 0.0, 'max': 4.0},
            'ureum_input': {'min': 0.5, 'max': 6.0},
            'organic_n_input': {'min': 1.5, 'max': 5.0},
            'ph_default': {'min': 6.8, 'max': 7.6},
            'temp_default': {'min': 15.0, 'max': 25.0},
            'emission_factor': {'min': 5.0, 'max': 80.0},
        }
    }
}

# Dierspecifieke kinetische parameters
ANIMAL_PARAMETERS = {
    'melkvee': {
        'urease': {'vmax': 25.0, 'km': 80.0},
        'mineralization': {'k_min': 0.003}
    },
    'varkens': {
        'urease': {'vmax': 30.0, 'km': 60.0},
        'mineralization': {'k_min': 0.005}
    },
    'kalveren': {
        'urease': {'vmax': 20.0, 'km': 100.0},
        'mineralization': {'k_min': 0.002}
    }
}

def get_mestkelder_config(animal_type):
    """Haal configuratie op voor specifiek diertype"""
    return MESTKELDER_CONFIGS.get(animal_type, MESTKELDER_CONFIGS['melkvee'])

def get_animal_parameters(animal_type):
    """Haal dierspecifieke parameters op"""
    return ANIMAL_PARAMETERS.get(animal_type, ANIMAL_PARAMETERS['melkvee'])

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

def create_environmental_data(option, params, simulation_days):
    """
    Maak omgevingsdata gebaseerd op geselecteerde optie
    """
    days = np.arange(1, simulation_days + 1)
    
    if option == "Optie 1: Vaste waarden":
        ph_values = np.full(len(days), params['ph_value'])
        temp_values = np.full(len(days), params['temp_value'])
        
    elif option == "Optie 2: Vaste waarden + standaarddeviatie":
        np.random.seed(42)
        ph_values = np.random.normal(params['ph_value'], params['ph_std'], len(days))
        temp_values = np.random.normal(params['temp_value'], params['temp_std'], len(days))
        ph_values = np.clip(ph_values, 6.0, 9.0)
        temp_values = np.clip(temp_values, 0.0, 40.0)
        
    elif option == "Optie 3: CSV bestand":
        csv_data = params['csv_data']
        if len(csv_data) != len(days):
            ph_values = np.interp(days, csv_data['Dag'], csv_data['pH'])
            temp_values = np.interp(days, csv_data['Dag'], csv_data['Temperatuur_C'])
        else:
            ph_values = csv_data['pH'].values
            temp_values = csv_data['Temperatuur_C'].values
            
    elif option == "Optie 4: CSV bestand + ruis":
        csv_data = params['csv_data']
        if len(csv_data) != len(days):
            base_ph = np.interp(days, csv_data['Dag'], csv_data['pH'])
            base_temp = np.interp(days, csv_data['Dag'], csv_data['Temperatuur_C'])
        else:
            base_ph = csv_data['pH'].values
            base_temp = csv_data['Temperatuur_C'].values
        
        np.random.seed(42)
        ph_values = base_ph + np.random.normal(0, params['ph_std'], len(days))
        temp_values = base_temp + np.random.normal(0, params['temp_std'], len(days))
        ph_values = np.clip(ph_values, 6.0, 9.0)
        temp_values = np.clip(temp_values, 0.0, 40.0)
    
    return pd.DataFrame({
        'Dag': days,
        'pH': ph_values,
        'Temperatuur_C': temp_values
    })

def create_ph_temp_functions_from_data(env_data):
    """Maak pH en temperatuur functies uit omgevingsdata"""
    def ph_function(t):
        return np.interp(t, env_data['Dag'], env_data['pH'])
    
    def temp_function(t):
        return np.interp(t, env_data['Dag'], env_data['Temperatuur_C'])
    
    return ph_function, temp_function

def ph_effect_urease(ph):
    """pH effect op urease activiteit"""
    ph_opt = 7.0
    return np.exp(-0.5 * ((ph - ph_opt) / 0.8)**2)

def ph_effect_mineralization(ph):
    """pH effect op mineralisatie"""
    ph_opt = 6.8
    return np.exp(-0.5 * ((ph - ph_opt) / 0.7)**2)

def temperature_effect(temp, ea=50000):
    """Temperatuur effect (Arrhenius)"""
    R = 8.314
    T_ref = 293.15  # 20°C
    T = temp + 273.15
    return np.exp(-ea/R * (1/T - 1/T_ref))

def fed_batch_ode_system(t, y, params):
    """ODE systeem voor fed-batch reactor"""
    volume, tan, urea, organic_n = y
    
    # Parameters uitpakken
    daily_production = params['daily_production']
    tan_input = params['tan_input']
    urea_input = params['urea_input']
    organic_n_input = params['organic_n_input']
    emission_factor = params['emission_factor']
    ph_func = params['ph_function']
    temp_func = params['temp_function']
    kinetics = params['custom_kinetics']
    
    # Huidige omgevingscondities
    ph = ph_func(t)
    temp = temp_func(t)
    
    # Input flow rate (kg/dag)
    F_in = daily_production
    
    # Volume verandering
    dV_dt = F_in
    
    # Urease kinetiek (Michaelis-Menten met pH/temp effecten)
    vmax_urease = kinetics['urease']['vmax']  # mmol/kg/min
    km_urease = kinetics['urease']['km']      # mmol/L
    
    # Conversie: g N/kg naar mmol/L (MW N = 14 g/mol)
    urea_mmol_L = (urea * 1000) / 14  # g N/kg -> mmol N/L
    
    ph_eff_urease = ph_effect_urease(ph)
    temp_eff_urease = temperature_effect(temp)
    
    urease_rate = (vmax_urease * urea_mmol_L) / (km_urease + urea_mmol_L)
    urease_rate *= ph_eff_urease * temp_eff_urease
    
    # Conversie terug naar g N/kg/dag
    urease_rate_g_kg_day = urease_rate * 14 / 1000 * 1440  # mmol/L/min -> g N/kg/dag
    
    # Mineralisatie kinetiek (eerste orde met pH/temp effecten)
    k_min = kinetics['mineralization']['k_min']  # dag^-1
    
    ph_eff_min = ph_effect_mineralization(ph)
    temp_eff_min = temperature_effect(temp)
    
    mineralization_rate = k_min * organic_n * ph_eff_min * temp_eff_min
    
    # Emissie rate (g N/dag -> g N/kg/dag)
    emission_rate_g_kg_day = emission_factor / volume if volume > 0 else 0
    
    # Concentratie veranderingen
    dtan_dt = (F_in * (tan_input - tan) / volume + 
               urease_rate_g_kg_day + 
               mineralization_rate - 
               emission_rate_g_kg_day) if volume > 0 else 0
    
    durea_dt = (F_in * (urea_input - urea) / volume - 
                urease_rate_g_kg_day) if volume > 0 else 0
    
    dorganic_n_dt = (F_in * (organic_n_input - organic_n) / volume - 
                     mineralization_rate) if volume > 0 else 0
    
    return [dV_dt, dtan_dt, durea_dt, dorganic_n_dt]

def run_fed_batch_simulation(params, t_span, t_eval, initial_conditions):
    """Voer fed-batch simulatie uit"""
    
    # Initiële condities
    y0 = [
        initial_conditions['volume'],
        initial_conditions['tan'],
        initial_conditions['urea'],
        initial_conditions['organic_n']
    ]
    
    # Los ODE op
    sol = solve_ivp(
        fed_batch_ode_system,
        t_span,
        y0,
        t_eval=t_eval,
        args=(params,),
        method='RK45',
        rtol=1e-6,
        atol=1e-8
    )
    
    if not sol.success:
        return {'success': False, 'message': sol.message}
    
    # Resultaten uitpakken
    time = sol.t
    volume = sol.y[0]
    tan_concentration = sol.y[1]
    urea_concentration = sol.y[2]
    organic_n_concentration = sol.y[3]
    
    # Bereken totale hoeveelheden
    total_tan = tan_concentration * volume
    total_urea = urea_concentration * volume
    total_organic_n = organic_n_concentration * volume
    
    # Bereken omgevingsparameters
    ph_values = [params['ph_function'](t) for t in time]
    temp_values = [params['temp_function'](t) for t in time]
    
    # NIEUW v1.5: Bereken cumulatieve ammoniak emissies
    emission_factor = params['emission_factor']  # g NH3/dag
    cumulative_emissions = []
    cumulative_sum = 0
    
    for i, t in enumerate(time):
        if i == 0:
            cumulative_sum = 0
        else:
            dt = time[i] - time[i-1]  # dagen
            daily_emission = emission_factor  # g NH3/dag
            cumulative_sum += daily_emission * dt
        cumulative_emissions.append(cumulative_sum)
    
    return {
        'success': True,
        'time': time,
        'volume': volume,
        'tan_concentration': tan_concentration,
        'urea_concentration': urea_concentration,
        'organic_n_concentration': organic_n_concentration,
        'total_tan': total_tan,
        'total_urea': total_urea,
        'total_organic_n': total_organic_n,
        'ph': ph_values,
        'temperature': temp_values,
        'cumulative_emissions': cumulative_emissions  # NIEUW v1.5
    }

def create_volume_plot(results):
    """Maak volume plot"""
    fig = go.Figure()
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['volume'],
        mode='lines',
        name='Volume',
        line=dict(color='blue', width=3)
    ))
    
    fig.update_layout(
        title='Volume Ontwikkeling in Fed-batch Reactor',
        xaxis_title='Tijd (dagen)',
        yaxis_title='Volume (L)',
        height=400
    )
    
    return fig

def create_concentration_plots(results):
    """Maak concentratie plots"""
    fig = make_subplots(
        rows=1, cols=3,
        subplot_titles=('TAN Concentratie', 'Ureum Concentratie', 'Organische N Concentratie'),
        x_title='Tijd (dagen)',
        y_title='Concentratie (g N/kg mest)'
    )
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['tan_concentration'],
        mode='lines',
        name='TAN',
        line=dict(color='red', width=2)
    ), row=1, col=1)
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['urea_concentration'],
        mode='lines',
        name='Ureum',
        line=dict(color='green', width=2)
    ), row=1, col=2)
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['organic_n_concentration'],
        mode='lines',
        name='Organische N',
        line=dict(color='purple', width=2)
    ), row=1, col=3)
    
    fig.update_layout(height=400, showlegend=False)
    
    return fig

def create_total_amounts_plot_v15(results):
    """
    NIEUW v1.5: Maak totale hoeveelheden plot met cumulatieve ammoniak emissies
    """
    fig = make_subplots(
        rows=2, cols=2,
        subplot_titles=(
            'Totale TAN Hoeveelheid', 
            'Totale Ureum Hoeveelheid', 
            'Totale Organische N Hoeveelheid',
            'Cumulatieve Ammoniak Emissies'  # NIEUW v1.5
        ),
        x_title='Tijd (dagen)',
        specs=[[{"secondary_y": False}, {"secondary_y": False}],
               [{"secondary_y": False}, {"secondary_y": False}]]
    )
    
    # TAN
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_tan'],
        mode='lines',
        name='Totale TAN',
        line=dict(color='red', width=2)
    ), row=1, col=1)
    
    # Ureum
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_urea'],
        mode='lines',
        name='Totale Ureum',
        line=dict(color='green', width=2)
    ), row=1, col=2)
    
    # Organische N
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_organic_n'],
        mode='lines',
        name='Totale Organische N',
        line=dict(color='purple', width=2)
    ), row=2, col=1)
    
    # NIEUW v1.5: Cumulatieve ammoniak emissies
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['cumulative_emissions'],
        mode='lines',
        name='Cumulatieve NH3 Emissies',
        line=dict(color='orange', width=3)
    ), row=2, col=2)
    
    # Update y-axis labels
    fig.update_yaxes(title_text="Hoeveelheid (kg N)", row=1, col=1)
    fig.update_yaxes(title_text="Hoeveelheid (kg N)", row=1, col=2)
    fig.update_yaxes(title_text="Hoeveelheid (kg N)", row=2, col=1)
    fig.update_yaxes(title_text="Cumulatieve Emissies (g NH3)", row=2, col=2)  # NIEUW v1.5
    
    fig.update_layout(height=600, showlegend=False)
    
    return fig

def create_environmental_parameters_plot(results):
    """Maak omgevingsparameters plot"""
    fig = make_subplots(
        rows=1, cols=2,
        subplot_titles=('pH Verloop', 'Temperatuur Verloop'),
        x_title='Tijd (dagen)'
    )
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['ph'],
        mode='lines',
        name='pH',
        line=dict(color='red', width=2)
    ), row=1, col=1)
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['temperature'],
        mode='lines',
        name='Temperatuur',
        line=dict(color='blue', width=2)
    ), row=1, col=2)
    
    fig.update_yaxes(title_text="pH", row=1, col=1)
    fig.update_yaxes(title_text="Temperatuur (°C)", row=1, col=2)
    
    fig.update_layout(height=400, showlegend=False)
    
    return fig

def create_export_data(results, params):
    """Maak export data voor Model 2 compatibiliteit"""
    export_df = pd.DataFrame({
        'Dag': results['time'],
        'TAN_concentratie_g_N_per_kg': results['tan_concentration'],
        'Ureum_concentratie_g_N_per_kg': results['urea_concentration'],
        'Organische_N_concentratie_g_N_per_kg': results['organic_n_concentration'],
        'Volume_L': results['volume'],
        'pH': results['ph'],
        'Temperatuur_C': results['temperature'],
        'Totale_TAN_kg_N': results['total_tan'],
        'Totale_Ureum_kg_N': results['total_urea'],
        'Totale_Organische_N_kg_N': results['total_organic_n'],
        'Cumulatieve_NH3_Emissies_g': results['cumulative_emissions']  # NIEUW v1.5
    })
    
    return export_df

def main():
    # Hoofdtitel met versie badge
    st.markdown('''
    <div style="text-align: center;">
        <h1 class="main-header">🏭 Mestkelder Fed-batch Reactor Model - V1.5</h1>
    </div>
    ''', unsafe_allow_html=True)
    
    # Nieuwe feature highlight
    st.markdown('''
    <div class="new-feature">
        <h4>🆕 Nieuw in Versie 1.5</h4>
        <p><strong>Cumulatieve Ammoniak Emissies:</strong> De grafiek onder "⚖️ Totale Hoeveelheden" toont nu ook de cumulatieve ammoniak emissies gebaseerd op emissie per dier × aantal dieren over tijd.</p>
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
        
        # Kinetische Parameters
        st.markdown('<div class="kinetics-section"><h4 class="section-header">⚗️ Kinetische Parameters</h4>', unsafe_allow_html=True)
        #st.markdown('<div class="kinetics-section">', unsafe_allow_html=True)
        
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
        
        # Emissie parameters
        st.markdown('<h4 class="section-header">💨 Emissie Parameters</h4>', unsafe_allow_html=True)
        
        emission_factor = st.slider(
            "Ammoniak emissiefactor (g NH3/dier/dag)",
            min_value=config['ranges']['emission_factor']['min'],
            max_value=config['ranges']['emission_factor']['max'],
            value=config['defaults']['emission_factor'],
            step=0.5,
            help="Ammoniak emissie per dier per dag",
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
        st.markdown('<div class="fedbatch-highlight"><h3 class="section-header">📊 Model 1: Mestkelder Biochemische Processen</h3>', unsafe_allow_html=True)
        
        st.markdown("""
        Dit model simuleert een mestkelder als een Fed-batch bioreactor waarin biochemische transformaties van 
        stikstofverbindingen plaatsvinden. Het model berekent de omzetting van ureum en organische stikstof naar TAN (Totaal 
        Ammoniakale Stikstof) over tijd, rekening houdend met pH, temperatuur en diersoort-specifieke parameters.
        
        **Versie 1.5 Verbeteringen:**
        - 🆕 **NIEUW: Cumulatieve ammoniak emissies** in "⚖️ Totale Hoeveelheden" grafiek
        - 🔧 **Emissie factor per dier** (g NH3/dier/dag)
        - 🌡️ **Vier opties voor omgevingsfactoren** (pH en temperatuur)
        - 📁 **CSV import functionaliteit**
        - 🎲 **Random ruis ondersteuning**
        - ✅ **Verbeterde input validatie**
        
        **Compatibel met Model 2:** De output van dit model kan worden gebruikt als input voor het Ammoniak Emissie Model v1.3 
        voor verdere emissieberekeningen.
        """)
        st.markdown('</div>', unsafe_allow_html=True)
        
        # Omgevingsfactoren sectie
        st.markdown('<div class="environment-options"><h3 class="section-header">🌡️ Omgevingsfactoren (pH en Temperatuur)</h3>', unsafe_allow_html=True)
        
        # Selectie van input optie
        input_optie = st.selectbox(
            "Selecteer input methode voor pH en temperatuur:",
            options=[
                "Optie 1: Vaste waarden",
                "Optie 2: Vaste waarden + standaarddeviatie", 
                "Optie 3: CSV bestand",
                "Optie 4: CSV bestand + ruis"
            ],
            help="Kies hoe pH en temperatuur over tijd worden bepaald",
            key='input_optie'
        )
        
        # Parameters voor geselecteerde optie
        env_params = {}
        
        if input_optie == "Optie 1: Vaste waarden":
            st.markdown("#### Constante waarden")
            col_ph, col_temp = st.columns(2)
            
            with col_ph:
                ph_value = st.number_input(
                    "pH waarde",
                    min_value=6.0,
                    max_value=9.0,
                    value=config['defaults']['ph_default'],
                    step=0.1,
                    key='ph_constant_v15'
                )
            
            with col_temp:
                temp_value = st.number_input(
                    "Temperatuur (°C)",
                    min_value=0.0,
                    max_value=40.0,
                    value=config['defaults']['temp_default'],
                    step=0.5,
                    key='temp_constant_v15'
                )
            
            env_params = {'ph_value': ph_value, 'temp_value': temp_value}
            
        elif input_optie == "Optie 2: Vaste waarden + standaarddeviatie":
            st.markdown("#### Constante waarden met random variatie")
            
            col_ph, col_temp = st.columns(2)
            
            with col_ph:
                ph_value = st.number_input(
                    "Gemiddelde pH",
                    min_value=6.0,
                    max_value=9.0,
                    value=config['defaults']['ph_default'],
                    step=0.1,
                    key='ph_mean_v15'
                )
                ph_std = st.number_input(
                    "pH standaarddeviatie",
                    min_value=0.0,
                    max_value=0.5,
                    value=0.1,
                    step=0.01,
                    key='ph_std_v15'
                )
            
            with col_temp:
                temp_value = st.number_input(
                    "Gemiddelde temperatuur (°C)",
                    min_value=0.0,
                    max_value=40.0,
                    value=config['defaults']['temp_default'],
                    step=0.5,
                    key='temp_mean_v15'
                )
                temp_std = st.number_input(
                    "Temperatuur standaarddeviatie (°C)",
                    min_value=0.0,
                    max_value=5.0,
                    value=1.0,
                    step=0.1,
                    key='temp_std_v15'
                )
            
            env_params = {
                'ph_value': ph_value, 'ph_std': ph_std,
                'temp_value': temp_value, 'temp_std': temp_std
            }
            
        elif input_optie == "Optie 3: CSV bestand":
            st.markdown("#### Upload CSV bestand")
            st.markdown('<div class="csv-upload">', unsafe_allow_html=True)
            
            # Toon voorbeeld CSV formaat
            st.markdown("**Vereist CSV formaat:**")
            example_csv = """Dag,pH,Temperatuur_C
1,7.3,20.0
2,7.4,20.5
3,7.2,19.8
4,7.5,21.0"""
            st.code(example_csv, language='csv')
            
            uploaded_file = st.file_uploader(
                "Kies een CSV bestand",
                type=['csv'],
                help="CSV moet kolommen hebben: Dag, pH, Temperatuur_C",
                key='csv_upload_v15'
            )
            
            if uploaded_file is not None:
                try:
                    csv_data = pd.read_csv(uploaded_file)
                    
                    # Valideer kolommen
                    required_cols = ['Dag', 'pH', 'Temperatuur_C']
                    missing_cols = [col for col in required_cols if col not in csv_data.columns]
                    
                    if missing_cols:
                        st.error(f"❌ Ontbrekende kolommen: {missing_cols}")
                    else:
                        # Filter op simulatie periode
                        csv_data = csv_data[
                            (csv_data['Dag'] >= 1) & 
                            (csv_data['Dag'] <= simulation_days)
                        ].copy()
                        
                        if len(csv_data) == 0:
                            st.error("❌ Geen data gevonden voor geselecteerde periode")
                        else:
                            st.success(f"✅ CSV geladen: {len(csv_data)} dagen data")
                            env_params = {'csv_data': csv_data}
                            
                            # Toon preview
                            st.markdown("**Data preview:**")
                            st.dataframe(csv_data.head(10), use_container_width=True)
                            
                except Exception as e:
                    st.error(f"❌ Fout bij laden CSV: {e}")
            else:
                st.info("📁 Upload een CSV bestand om te beginnen")
            
            st.markdown('</div>', unsafe_allow_html=True)
            
        elif input_optie == "Optie 4: CSV bestand + ruis":
            st.markdown("#### Upload CSV bestand + ruis parameters")
            st.markdown('<div class="csv-upload">', unsafe_allow_html=True)
            
            # Toon voorbeeld CSV formaat
            st.markdown("**Vereist CSV formaat:**")
            example_csv = """Dag,pH,Temperatuur_C
1,7.3,20.0
2,7.4,20.5
3,7.2,19.8
4,7.5,21.0"""
            st.code(example_csv, language='csv')
            
            uploaded_file = st.file_uploader(
                "Kies een CSV bestand",
                type=['csv'],
                help="CSV moet kolommen hebben: Dag, pH, Temperatuur_C",
                key='csv_upload_ruis_v15'
            )
            
            # Ruis parameters
            col_ruis1, col_ruis2 = st.columns(2)
            with col_ruis1:
                ph_std = st.number_input(
                    "pH ruis std",
                    min_value=0.0,
                    max_value=0.5,
                    value=0.05,
                    step=0.01,
                    key='ph_ruis_std_v15'
                )
            with col_ruis2:
                temp_std = st.number_input(
                    "Temp ruis std (°C)",
                    min_value=0.0,
                    max_value=5.0,
                    value=0.5,
                    step=0.1,
                    key='temp_ruis_std_v15'
                )
            
            if uploaded_file is not None:
                try:
                    csv_data = pd.read_csv(uploaded_file)
                    
                    # Valideer kolommen
                    required_cols = ['Dag', 'pH', 'Temperatuur_C']
                    missing_cols = [col for col in required_cols if col not in csv_data.columns]
                    
                    if missing_cols:
                        st.error(f"❌ Ontbrekende kolommen: {missing_cols}")
                    else:
                        # Filter op simulatie periode
                        csv_data = csv_data[
                            (csv_data['Dag'] >= 1) & 
                            (csv_data['Dag'] <= simulation_days)
                        ].copy()
                        
                        if len(csv_data) == 0:
                            st.error("❌ Geen data gevonden voor geselecteerde periode")
                        else:
                            st.success(f"✅ CSV + ruis geladen: {len(csv_data)} dagen data")
                            env_params = {
                                'csv_data': csv_data,
                                'ph_std': ph_std,
                                'temp_std': temp_std
                            }
                            
                            # Toon preview
                            st.markdown("**Data preview:**")
                            st.dataframe(csv_data.head(10), use_container_width=True)
                            
                except Exception as e:
                    st.error(f"❌ Fout bij laden CSV: {e}")
            else:
                st.info("📁 Upload een CSV bestand om te beginnen")
            
            st.markdown('</div>', unsafe_allow_html=True)
        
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
        
        # Controleer of alle benodigde parameters beschikbaar zijn
        can_simulate = True
        if input_optie in ["Optie 3: CSV bestand", "Optie 4: CSV bestand + ruis"]:
            if 'csv_data' not in env_params:
                can_simulate = False
                st.warning("⚠️ Upload eerst een CSV bestand om de simulatie uit te voeren")
        
        if can_simulate and st.button("▶️ Start Fed-batch Simulatie", type="primary", use_container_width=True):
            with st.spinner("🔄 Fed-batch simulatie wordt uitgevoerd..."):
                try:
                    # Maak omgevingsdata
                    env_data = create_environmental_data(input_optie, env_params, simulation_days)
                    
                    # Maak pH en temperatuur functies
                    ph_func, temp_func = create_ph_temp_functions_from_data(env_data)
                    
                    # Verzamel alle parameters
                    all_params = {
                        'animal_type': animal_type,
                        'aantal_dieren': aantal_dieren,
                        'dagelijkse_productie': dagelijkse_productie,
                        'tan_input': tan_input,
                        'ureum_input': ureum_input,
                        'organic_n_input': organic_n_input,
                        'input_optie': input_optie,
                        'env_params': env_params,
                        'emission_factor': emission_factor,
                        'simulation_days': simulation_days,
                        'time_step': time_step,
                        # Kinetische parameters
                        'urease_vmax': urease_vmax,
                        'urease_km': urease_km,
                        'mineralization_k': mineralization_k
                    }
                    
                    # Maak aangepaste animal parameters met gebruiker instellingen
                    custom_animal_params = animal_params.copy()
                    custom_animal_params['urease']['vmax'] = urease_vmax
                    custom_animal_params['urease']['km'] = urease_km
                    custom_animal_params['mineralization']['k_min'] = mineralization_k
                    
                    # Bereken totale emissie factor
                    total_emission_factor = emission_factor * aantal_dieren
                    
                    simulation_params = {
                        'daily_production': aantal_dieren * dagelijkse_productie,
                        'tan_input': tan_input,
                        'urea_input': ureum_input,
                        'organic_n_input': organic_n_input,
                        'emission_factor': total_emission_factor,
                        'ph_function': ph_func,
                        'temp_function': temp_func,
                        'custom_kinetics': custom_animal_params
                    }
                    
                    # Voer simulatie uit
                    t_span = (0, simulation_days)
                    t_eval = np.linspace(0, simulation_days, int(simulation_days/time_step) + 1)
                    initial_conditions = {
                        'volume': 0.1,  # Start met minimaal volume
                        'tan': tan_input,
                        'urea': ureum_input,
                        'organic_n': organic_n_input
                    }
                    
                    results = run_fed_batch_simulation(
                        simulation_params,
                        t_span,
                        t_eval,
                        initial_conditions
                    )
                    
                    if results['success']:
                        st.success("✅ Simulatie succesvol voltooid!")
                        
                        # Sla resultaten op in session state voor verdere verwerking
                        st.session_state['simulation_results'] = results
                        st.session_state['simulation_params'] = all_params
                        st.session_state['environmental_data'] = env_data
                        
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
            ["", ""],
            ["**Omgevingsfactoren**", ""],
            ["Methode", input_optie],
            ["", ""],
            ["**Kinetische Parameters**", ""],
            ["Vmax urease", f"{urease_vmax:.1f} mmol/kg/min"],
            ["Km urease", f"{urease_km:.1f} mmol/L"],
            ["k mineralisatie", f"{mineralization_k:.4f} dag⁻¹"],
            ["", ""],
            ["**Emissie Parameters**", ""],
            ["Emissiefactor per dier", f"{emission_factor:.1f} g NH3/dier/dag"],
            ["Totale emissie", f"{emission_factor * aantal_dieren:.1f} g NH3/dag"]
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
        env_data = st.session_state['environmental_data']
        
        # Samenvatting metrics met verbeterde layout
        st.markdown('<h3 class="section-header">📈 Simulatie Samenvatting</h3>', unsafe_allow_html=True)
        
        col1_sum, col2_sum, col3_sum, col4_sum, col5_sum = st.columns(5)
        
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
        
        # NIEUW v1.5: Cumulatieve emissies metric
        with col5_sum:
            st.markdown(create_custom_metric_container(
                f"{results['cumulative_emissions'][-1]/1000:.0f}", 
                "NH3 Emissies", 
                "(kg)"
            ), unsafe_allow_html=True)
        
        # Tabs voor verschillende visualisaties
        tab1, tab2, tab3, tab4, tab5, tab6 = st.tabs([
            "📈 Volume", "🧪 Concentraties", "⚖️ Totale Hoeveelheden", 
            "🌡️ Omgeving", "📋 Data Export", "🆕 Omgevingsdata"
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
            # NIEUW v1.5: Gebruik de nieuwe functie met cumulatieve emissies
            st.plotly_chart(create_total_amounts_plot_v15(results), use_container_width=True)
            
            st.markdown("""
            <div class="info-box">
                <h4>⚖️ Totale Hoeveelheden Interpretatie (v1.5)</h4>
                <p>Deze grafieken tonen de absolute hoeveelheden stikstof in de mestkelder en de cumulatieve ammoniak emissies. 
                Door de toenemende volume en biochemische transformaties kunnen de totale hoeveelheden zowel 
                toenemen (door input) als afnemen (door conversie en emissie).</p>
                <p><strong>🆕 NIEUW v1.5:</strong> De vierde grafiek toont de cumulatieve ammoniak emissies gebaseerd op 
                emissie per dier × aantal dieren over tijd.</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab4:
            st.plotly_chart(create_environmental_parameters_plot(results), use_container_width=True)
            
            st.markdown(f"""
            <div class="info-box">
                <h4>🌡️ Omgevingsparameters Interpretatie</h4>
                <p>pH en temperatuur beïnvloeden de snelheid van biochemische reacties. Hogere temperaturen 
                versnellen enzymatische activiteit, terwijl pH de optimale werking van urease en 
                mineralisatie-processen bepaalt.</p>
                <p><strong>Versie 1.5:</strong> Gebruikt {params['input_optie']} voor omgevingsfactoren.</p>
            </div>
            """, unsafe_allow_html=True)
        
        with tab5:
            st.markdown("### 📋 Data Export voor Model 2 Compatibiliteit")
            
            export_df = create_export_data(results, params)
            
            st.markdown("""
            <div class="info-box">
                <h4>🔗 Model 2 Compatibiliteit</h4>
                <p>Deze data kan worden gebruikt als input voor het Ammoniak Emissie Model v1.3 (Model 2). 
                De TAN concentraties en omgevingsparameters zijn direct bruikbaar voor verdere 
                emissieberekeningen.</p>
                <p><strong>v1.5:</strong> Inclusief cumulatieve ammoniak emissies data.</p>
            </div>
            """, unsafe_allow_html=True)
            
            # Toon preview van export data
            st.dataframe(export_df.head(10), use_container_width=True)
            
            # Download knop
            csv_data = export_df.to_csv(index=False)
            st.download_button(
                label="📥 Download CSV voor Model 2",
                data=csv_data,
                file_name=f"mestkelder_simulatie_v1.5_{params['animal_type']}_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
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
                ["Input Methode", f"{params['input_optie']}", "-"],
                ["Emissie per dier", f"{params['emission_factor']:.1f}", "g NH3/dier/dag"],
                ["Totale emissie", f"{params['emission_factor'] * params['aantal_dieren']:.1f}", "g NH3/dag"],
                ["Cumulatieve emissies", f"{results['cumulative_emissions'][-1]:.0f}", "g NH3"],  # NIEUW v1.5
                ["Model Versie", "1.5", "-"]
            ], columns=["Parameter", "Waarde", "Eenheid"])
            
            st.dataframe(model2_summary, use_container_width=True, hide_index=True)
        
        with tab6:
            st.markdown("### 🆕 Omgevingsdata Overzicht")
            
            st.markdown(f"**Input methode:** {params['input_optie']}")
            
            # Toon omgevingsdata grafiek
            fig = go.Figure()
            
            fig.add_trace(go.Scatter(
                x=env_data['Dag'],
                y=env_data['pH'],
                mode='lines+markers',
                name='pH',
                line=dict(color='red', width=2),
                yaxis='y'
            ))
            
            fig.add_trace(go.Scatter(
                x=env_data['Dag'],
                y=env_data['Temperatuur_C'],
                mode='lines+markers',
                name='Temperatuur (°C)',
                line=dict(color='blue', width=2),
                yaxis='y2'
            ))
            
            fig.update_layout(
                title='Omgevingsfactoren over Tijd (v1.5)',
                xaxis_title='Dag',
                yaxis=dict(
                    title='pH',
                    title_font=dict(color='red'),
                    tickfont=dict(color='red'),
                    side='left'
                ),
                yaxis2=dict(
                    title='Temperatuur (°C)',
                    title_font=dict(color='blue'),
                    tickfont=dict(color='blue'),
                    anchor='x',
                    overlaying='y',
                    side='right'
                ),
                legend=dict(x=0.02, y=0.98),
                height=400
            )
            
            st.plotly_chart(fig, use_container_width=True)
            
            # Toon omgevingsdata tabel
            st.markdown("**Omgevingsdata:**")
            st.dataframe(env_data, use_container_width=True)
            
            # Download omgevingsdata
            env_csv = env_data.to_csv(index=False)
            st.download_button(
                label="📥 Download Omgevingsdata CSV",
                data=env_csv,
                file_name=f"omgevingsdata_v1.5_{params['animal_type']}_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
                mime="text/csv",
                use_container_width=True
            )

if __name__ == "__main__":
    main()

