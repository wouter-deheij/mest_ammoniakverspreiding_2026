#!/usr/bin/env python3
"""
Streamlit App voor Ammoniakemissie Berekeningen
Implementeert drielagen model met verschillende input opties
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
from pdf_rapportage_module import generate_pdf_report_for_streamlit
from tan_eenheid_conversie import (
    convert_tan_g_per_kg_to_mol_per_m3, 
    convert_tan_mol_per_m3_to_g_per_kg,
    get_realistic_tan_ranges,
    validate_tan_value,
    update_csv_example_with_correct_units
)

# Configuratie van de pagina
st.set_page_config(
    page_title="Ammoniakemissie Calculator",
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
</style>
""", unsafe_allow_html=True)

# Hoofdtitel
st.markdown('<h1 class="main-header">🐄 Ammoniakemissie Calculator - v1</h1>', unsafe_allow_html=True)
st.markdown('<p style="text-align: center; font-size: 1.2rem; color: #666;">Drielagen model voor melkveestallen</p>', unsafe_allow_html=True)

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
    Drielagen ammoniakmodel ODE systeem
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
    
    # Fluxen
    J1 = k_L * (alpha * C_TAN - H * C_bl)
    J2 = k_G * (C_bl - C_air)
    
    # ODE's
    dC_bl_dt = (A / V_bl) * (J1 - J2)
    dC_air_dt = (A / V_air) * J2 - (Q_vent / V_air) * C_air
    
    return [dC_bl_dt, dC_air_dt]

def simulate_daily_emission(TAN_mol_m3, pH, T_celsius, model_params, EC=25.0):
    """
    Simuleert dagelijkse ammoniakemissie
    """
    # Bereken alpha
    alpha = calculate_alpha_improved(T_celsius, pH, EC)
    
    # Update parameters
    params = model_params.copy()
    params['C_TAN'] = TAN_mol_m3
    params['alpha'] = alpha
    
    # Simuleer 24 uur
    t_span = (0, 24*3600)
    t_eval = np.linspace(0, 24*3600, 100)
    
    try:
        sol = solve_ivp(ammonia_model_odes, t_span, [0, 0], args=(params,), 
                       method='RK45', t_eval=t_eval, rtol=1e-6)
        
        if sol.success:
            C_bl, C_air = sol.y
            J2 = params['k_G'] * (C_bl - C_air)
            daily_emission = np.trapz(params['A'] * J2, sol.t) * 17  # gram NH3
            return daily_emission, alpha
        else:
            return 0, alpha
    except:
        return 0, alpha

# Sidebar voor input selectie
st.sidebar.markdown("## 📊 Input Configuratie")

input_option = st.sidebar.selectbox(
    "Selecteer input methode:",
    [
        "Optie 1: Vaste waarden",
        "Optie 2: Vaste waarden + variatie",
        "Optie 3: CSV bestand",
        "Optie 4: CSV bestand + ruis"
    ]
)

# Sidebar voor model parameters
st.sidebar.markdown("## ⚙️ Model Parameters")

# Stalparameters
st.sidebar.markdown("### Stal Configuratie")
n_cows = st.sidebar.number_input("Aantal koeien", min_value=1, max_value=1000, value=120)
stal_oppervlak = st.sidebar.number_input("Mestoppervlak (m²)", min_value=10, max_value=500, value=80)
stal_volume = st.sidebar.number_input("Stalvolume (m³)", min_value=100, max_value=5000, value=600)
ventilatie_rate = st.sidebar.slider("Ventilatiegraad (luchtwisselingen/uur)", 0.1, 3.0, 0.5, 0.1)

# Fysische parameters
st.sidebar.markdown("### Fysische Parameters")
k_L = st.sidebar.slider("k_L (vloeistofzijdig, ×10⁻⁵ m/s)", 0.5, 10.0, 2.0, 0.1) * 1e-5
k_G = st.sidebar.slider("k_G (gaszijdig, ×10⁻⁴ m/s)", 1.0, 20.0, 5.0, 0.1) * 1e-4
EC_value = st.sidebar.slider("Elektrische geleidbaarheid (mS/cm)", 10, 40, 25, 1)

# Model parameters samenstellen
model_params = {
    'A': stal_oppervlak,
    'V_bl': stal_oppervlak * 0.1,  # 10 cm grenslaag
    'V_air': stal_volume,
    'Q_vent': ventilatie_rate * stal_volume / 3600,  # m³/s
    'H': 0.017,  # Henry constante
    'k_L': k_L,
    'k_G': k_G
}

# Periode selectie
st.sidebar.markdown("### Simulatie Periode")
start_day = st.sidebar.number_input("Start dag", min_value=1, max_value=365, value=1)
end_day = st.sidebar.number_input("Eind dag", min_value=start_day, max_value=365, value=180)
simulation_days = end_day - start_day + 1

# Hoofdcontent area
col1, col2 = st.columns([2, 1])

with col1:
    st.markdown('<h2 class="section-header">📝 Input Configuratie</h2>', unsafe_allow_html=True)
    
    # Input data generatie gebaseerd op geselecteerde optie
    input_data = None
    
    if input_option == "Optie 1: Vaste waarden":
        st.markdown("### Vaste waarden voor TAN, pH en temperatuur")
        
        # Haal realistische TAN ranges op
        tan_ranges = get_realistic_tan_ranges()
        
        col_a, col_b, col_c = st.columns(3)
        with col_a:
            fixed_TAN_g_per_kg = st.number_input(
                f"TAN ({tan_ranges['unit']})", 
                min_value=tan_ranges['min'], 
                max_value=tan_ranges['max'], 
                value=tan_ranges['default'], 
                step=0.1,
                help=tan_ranges['description']
            )
            
            # Validatie en waarschuwing
            validation = validate_tan_value(fixed_TAN_g_per_kg)
            if validation['warnings']:
                st.warning(validation['warnings'][0])
        
        with col_b:
            fixed_pH = st.number_input("pH", min_value=6.0, max_value=9.0, value=7.8, step=0.1)
        with col_c:
            fixed_temp = st.number_input("Temperatuur (°C)", min_value=0, max_value=30, value=10, step=1)
        
        # Converteer TAN naar mol/m³ voor model berekeningen
        fixed_TAN_mol_m3 = convert_tan_g_per_kg_to_mol_per_m3(fixed_TAN_g_per_kg)
        
        # Genereer constante data
        days = np.arange(start_day, end_day + 1)
        input_data = pd.DataFrame({
            'Dag': days,
            'TAN_g_N_per_kg': [fixed_TAN_g_per_kg] * len(days),
            'TAN_mol_m3': [fixed_TAN_mol_m3] * len(days),  # Voor model berekeningen
            'pH': [fixed_pH] * len(days),
            'Temperatuur_C': [fixed_temp] * len(days)
        })
    
    elif input_option == "Optie 2: Vaste waarden + variatie":
        st.markdown("### Vaste waarden met standaarddeviatie")
        
        tan_ranges = get_realistic_tan_ranges()
        
        col_a, col_b = st.columns(2)
        with col_a:
            st.markdown("**Gemiddelde waarden:**")
            mean_TAN_g_per_kg = st.number_input(
                f"TAN gemiddeld ({tan_ranges['unit']})", 
                min_value=tan_ranges['min'], 
                max_value=tan_ranges['max'], 
                value=tan_ranges['default'], 
                step=0.1
            )
            mean_pH = st.number_input("pH gemiddeld", min_value=6.0, max_value=9.0, value=7.8, step=0.1)
            mean_temp = st.number_input("Temperatuur gemiddeld (°C)", min_value=0, max_value=30, value=10, step=1)
        
        with col_b:
            st.markdown("**Standaarddeviaties:**")
            std_TAN_g_per_kg = st.number_input("TAN std", min_value=0.0, max_value=1.0, value=0.2, step=0.01)
            std_pH = st.number_input("pH std", min_value=0.0, max_value=1.0, value=0.2, step=0.01)
            std_temp = st.number_input("Temperatuur std (°C)", min_value=0.0, max_value=5.0, value=1.0, step=0.1)
        
        # Genereer variabele data
        np.random.seed(42)  # Voor reproduceerbare resultaten
        days = np.arange(start_day, end_day + 1)
        
        # TAN waarden genereren en valideren
        tan_g_per_kg_values = np.maximum(
            tan_ranges['min'], 
            np.random.normal(mean_TAN_g_per_kg, std_TAN_g_per_kg, len(days))
        )
        
        # Converteer naar mol/m³ voor model
        tan_mol_m3_values = [convert_tan_g_per_kg_to_mol_per_m3(val) for val in tan_g_per_kg_values]
        
        input_data = pd.DataFrame({
            'Dag': days,
            'TAN_g_N_per_kg': tan_g_per_kg_values,
            'TAN_mol_m3': tan_mol_m3_values,
            'pH': np.clip(np.random.normal(mean_pH, std_pH, len(days)), 6.0, 9.0),
            'Temperatuur_C': np.maximum(0, np.random.normal(mean_temp, std_temp, len(days)))
        })
    
    elif input_option == "Optie 3: CSV bestand":
        st.markdown("### Upload CSV bestand")
        st.info("📋 CSV bestand moet kolommen hebben: Dag, TAN_g_N_per_kg, pH, Temperatuur_C")
        
        # Voorbeeld CSV download
        if st.button("📥 Download voorbeeld CSV"):
            example_csv = update_csv_example_with_correct_units()
            st.download_button(
                label="💾 Voorbeeld CSV downloaden",
                data=example_csv,
                file_name="voorbeeld_tan_data.csv",
                mime="text/csv"
            )
        
        uploaded_file = st.file_uploader("Kies CSV bestand", type=['csv'])
        
        if uploaded_file is not None:
            try:
                df = pd.read_csv(uploaded_file)
                
                # Valideer kolommen
                required_cols = ['Dag', 'TAN_g_N_per_kg', 'pH', 'Temperatuur_C']
                if not all(col in df.columns for col in required_cols):
                    st.error(f"❌ CSV moet de volgende kolommen hebben: {', '.join(required_cols)}")
                    input_data = None
                else:
                    # Filter op geselecteerde periode
                    df_filtered = df[(df['Dag'] >= start_day) & (df['Dag'] <= end_day)].copy()
                    
                    if len(df_filtered) == 0:
                        st.error(f"❌ Geen data gevonden voor dagen {start_day}-{end_day}")
                        input_data = None
                    else:
                        # Converteer TAN naar mol/m³ voor model
                        df_filtered['TAN_mol_m3'] = df_filtered['TAN_g_N_per_kg'].apply(
                            convert_tan_g_per_kg_to_mol_per_m3
                        )
                        
                        input_data = df_filtered
                        st.success(f"✅ CSV geladen: {len(input_data)} dagen data")
                
            except Exception as e:
                st.error(f"❌ Fout bij laden CSV: {str(e)}")
                input_data = None
        else:
            st.info("Upload een CSV bestand om door te gaan.")
            input_data = None
    
    elif input_option == "Optie 4: CSV bestand + ruis":
        st.markdown("### Upload CSV bestand met ruis")
        
        col_a, col_b = st.columns(2)
        with col_a:
            uploaded_file = st.file_uploader("Kies CSV bestand", type=['csv'], key="csv_noise")
        
        with col_b:
            st.markdown("**Ruis parameters:**")
            noise_TAN = st.number_input("TAN ruis std", min_value=0.0, max_value=0.5, value=0.1, step=0.01)
            noise_pH = st.number_input("pH ruis std", min_value=0.0, max_value=0.5, value=0.1, step=0.01)
            noise_temp = st.number_input("Temp ruis std (°C)", min_value=0.0, max_value=2.0, value=0.5, step=0.1)
        
        if uploaded_file is not None:
            try:
                df = pd.read_csv(uploaded_file)
                
                # Valideer kolommen
                required_cols = ['Dag', 'TAN_g_N_per_kg', 'pH', 'Temperatuur_C']
                if not all(col in df.columns for col in required_cols):
                    st.error(f"❌ CSV moet de volgende kolommen hebben: {', '.join(required_cols)}")
                    input_data = None
                else:
                    # Filter op geselecteerde periode
                    df_filtered = df[(df['Dag'] >= start_day) & (df['Dag'] <= end_day)].copy()
                    
                    if len(df_filtered) == 0:
                        st.error(f"❌ Geen data gevonden voor dagen {start_day}-{end_day}")
                        input_data = None
                    else:
                        # Voeg ruis toe
                        np.random.seed(42)
                        tan_ranges = get_realistic_tan_ranges()
                        
                        df_filtered['TAN_g_N_per_kg'] = np.maximum(
                            tan_ranges['min'],
                            df_filtered['TAN_g_N_per_kg'] + np.random.normal(0, noise_TAN, len(df_filtered))
                        )
                        df_filtered['pH'] = np.clip(
                            df_filtered['pH'] + np.random.normal(0, noise_pH, len(df_filtered)),
                            6.0, 9.0
                        )
                        df_filtered['Temperatuur_C'] = np.maximum(
                            0,
                            df_filtered['Temperatuur_C'] + np.random.normal(0, noise_temp, len(df_filtered))
                        )
                        
                        # Converteer TAN naar mol/m³ voor model
                        df_filtered['TAN_mol_m3'] = df_filtered['TAN_g_N_per_kg'].apply(
                            convert_tan_g_per_kg_to_mol_per_m3
                        )
                        
                        input_data = df_filtered
                        st.success(f"✅ CSV geladen met ruis: {len(input_data)} dagen data")
                
            except Exception as e:
                st.error(f"❌ Fout bij laden CSV: {str(e)}")
                input_data = None
        else:
            st.info("Upload een CSV bestand om door te gaan.")
            input_data = None

with col2:
    st.markdown('<h2 class="section-header">📋 Samenvatting</h2>', unsafe_allow_html=True)
    
    if input_data is not None:
        st.markdown('<div class="info-box">', unsafe_allow_html=True)
        st.markdown(f"**Simulatie periode:** {simulation_days} dagen")
        st.markdown(f"**Aantal koeien:** {n_cows}")
        st.markdown(f"**Mestoppervlak:** {stal_oppervlak} m²")
        st.markdown(f"**Ventilatie:** {ventilatie_rate} luchtwisselingen/uur")
        st.markdown('</div>', unsafe_allow_html=True)
        
        # Toon input statistieken
        st.markdown("**Input statistieken:**")
        
        # Controleer welke kolommen beschikbaar zijn
        if 'TAN_g_N_per_kg' in input_data.columns:
            stats_df = pd.DataFrame({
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
            })
        else:
            # Fallback voor oude data
            stats_df = pd.DataFrame({
                'Parameter': ['TAN (mol/m³)', 'pH', 'Temperatuur (°C)'],
                'Gemiddeld': [
                    input_data['TAN_mol_m3'].mean(),
                    input_data['pH'].mean(),
                    input_data['Temperatuur_C'].mean()
                ],
                'Min': [
                    input_data['TAN_mol_m3'].min(),
                    input_data['pH'].min(),
                    input_data['Temperatuur_C'].min()
                ],
                'Max': [
                    input_data['TAN_mol_m3'].max(),
                    input_data['pH'].max(),
                    input_data['Temperatuur_C'].max()
                ]
            })
        
        st.dataframe(stats_df, use_container_width=True)

# Simulatie uitvoeren
if input_data is not None and st.button("🚀 Start Simulatie", type="primary", use_container_width=True):
    
    with st.spinner("Berekenen van ammoniakemissies..."):
        # Bereken dagelijkse emissies
        daily_emissions = []
        daily_alphas = []
        
        progress_bar = st.progress(0)
        
        for i, row in input_data.iterrows():
            emission, alpha = simulate_daily_emission(
                row['TAN_mol_m3'], row['pH'], row['Temperatuur_C'], 
                model_params, EC_value
            )
            daily_emissions.append(emission)
            daily_alphas.append(alpha)
            
            progress_bar.progress((i + 1) / len(input_data))
        
        # Voeg resultaten toe aan dataframe
        input_data['NH3_emissie_g_dag'] = daily_emissions
        input_data['NH3_fractie'] = daily_alphas
        input_data['NH3_emissie_g_koe_dag'] = np.array(daily_emissions) / n_cows
        input_data['Cumulatief_kg'] = np.cumsum(daily_emissions) / 1000
        
        progress_bar.empty()
    
    st.success("✅ Simulatie voltooid!")
    
    # Resultaten sectie
    st.markdown('<h2 class="section-header">📊 Resultaten</h2>', unsafe_allow_html=True)
    
    # Samenvattende statistieken
    total_emission_kg = input_data['NH3_emissie_g_dag'].sum() / 1000
    avg_daily_emission = input_data['NH3_emissie_g_dag'].mean()
    avg_per_cow = input_data['NH3_emissie_g_koe_dag'].mean()
    
    col1, col2, col3, col4 = st.columns(4)
    with col1:
        st.metric("Totale emissie", f"{total_emission_kg:.1f} kg NH₃")
    with col2:
        st.metric("Gemiddeld per dag", f"{avg_daily_emission:.1f} g NH₃")
    with col3:
        st.metric("Per koe per dag", f"{avg_per_cow:.2f} g NH₃")
    with col4:
        st.metric("NH₃ fractie gem.", f"{input_data['NH3_fractie'].mean()*100:.2f}%")
    
    # Visualisaties
    st.markdown("### 📈 Visualisaties")
    
    # Maak subplots
    fig = make_subplots(
        rows=3, cols=2,
        subplot_titles=[
            'Input Parameters over Tijd',
            'NH₃ Fractie en Emissie per Dag',
            'Cumulatieve NH₃ Emissie',
            'Correlatie Temperatuur vs Emissie',
            'Correlatie pH vs Emissie',
            'Distributie Dagelijkse Emissies'
        ],
        specs=[[{"secondary_y": True}, {"secondary_y": True}],
               [{"secondary_y": False}, {"secondary_y": False}],
               [{"secondary_y": False}, {"secondary_y": False}]]
    )
    
    # Plot 1: Input parameters
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['TAN_mol_m3'], 
                            name='TAN', line=dict(color='blue')), row=1, col=1)
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['pH'], 
                            name='pH', line=dict(color='red'), yaxis='y2'), row=1, col=1)
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['Temperatuur_C'], 
                            name='Temp', line=dict(color='green')), row=1, col=1)
    
    # Plot 2: NH3 fractie en emissie
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['NH3_fractie']*100, 
                            name='NH₃ fractie (%)', line=dict(color='orange')), row=1, col=2)
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['NH3_emissie_g_dag'], 
                            name='Emissie (g/dag)', line=dict(color='purple'), yaxis='y4'), row=1, col=2)
    
    # Plot 3: Cumulatieve emissie
    fig.add_trace(go.Scatter(x=input_data['Dag'], y=input_data['Cumulatief_kg'], 
                            name='Cumulatief (kg)', line=dict(color='darkgreen', width=3)), row=2, col=1)
    
    # Plot 4: Temperatuur correlatie
    fig.add_trace(go.Scatter(x=input_data['Temperatuur_C'], y=input_data['NH3_emissie_g_dag'],
                            mode='markers', name='Temp vs Emissie', 
                            marker=dict(color='red', opacity=0.6)), row=2, col=2)
    
    # Plot 5: pH correlatie
    fig.add_trace(go.Scatter(x=input_data['pH'], y=input_data['NH3_emissie_g_dag'],
                            mode='markers', name='pH vs Emissie', 
                            marker=dict(color='blue', opacity=0.6)), row=3, col=1)
    
    # Plot 6: Distributie
    fig.add_trace(go.Histogram(x=input_data['NH3_emissie_g_dag'], nbinsx=20,
                              name='Distributie emissies', marker=dict(color='lightblue')), row=3, col=2)
    
    fig.update_layout(height=1200, showlegend=True, title_text="Ammoniakemissie Analyse Resultaten")
    st.plotly_chart(fig, use_container_width=True)
    
    # Data tabel
    st.markdown("### 📋 Gedetailleerde Resultaten")
    st.dataframe(input_data, use_container_width=True)
    
    # Download opties
    st.markdown("### 💾 Download Resultaten")
    
    col1, col2, col3 = st.columns(3)
    with col1:
        csv = input_data.to_csv(index=False)
        st.download_button(
            label="📄 Download CSV",
            data=csv,
            file_name=f"ammoniakemissie_resultaten_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
            mime="text/csv"
        )
    
    with col2:
        # JSON export
        results_json = {
            'metadata': {
                'datum': datetime.now().isoformat(),
                'input_optie': input_option,
                'aantal_koeien': n_cows,
                'simulatie_dagen': simulation_days,
                'model_parameters': model_params
            },
            'samenvatting': {
                'totale_emissie_kg': float(total_emission_kg),
                'gemiddeld_per_dag_g': float(avg_daily_emission),
                'per_koe_per_dag_g': float(avg_per_cow)
            },
            'data': input_data.to_dict('records')
        }
        
        st.download_button(
            label="📊 Download JSON",
            data=json.dumps(results_json, indent=2),
            file_name=f"ammoniakemissie_resultaten_{datetime.now().strftime('%Y%m%d_%H%M')}.json",
            mime="application/json"
        )
    
    with col3:
        # PDF rapport genereren
        if st.button("📋 Genereer PDF Rapport", type="secondary"):
            with st.spinner("PDF rapport wordt gegenereerd..."):
                try:
                    # Metadata voor PDF
                    pdf_metadata = {
                        'datum': datetime.now().isoformat(),
                        'input_optie': input_option,
                        'aantal_koeien': n_cows,
                        'simulatie_dagen': simulation_days,
                        'model_parameters': model_params,
                        'totale_emissie_kg': float(total_emission_kg),
                        'gemiddeld_per_dag_g': float(avg_daily_emission),
                        'per_koe_per_dag_g': float(avg_per_cow)
                    }
                    
                    # Genereer PDF
                    pdf_bytes, pdf_filename = generate_pdf_report_for_streamlit(input_data, pdf_metadata)
                    
                    # Download knop voor PDF
                    st.download_button(
                        label="📥 Download PDF Rapport",
                        data=pdf_bytes,
                        file_name=f"ammoniakemissie_rapport_{datetime.now().strftime('%Y%m%d_%H%M')}.pdf",
                        mime="application/pdf"
                    )
                    
                    st.success("✅ PDF rapport succesvol gegenereerd!")
                    
                except Exception as e:
                    st.error(f"❌ Fout bij genereren PDF: {str(e)}")
                    st.info("Probeer opnieuw of gebruik CSV/JSON export.")

# Footer
st.markdown("---")
st.markdown("""
<div style="text-align: center; color: #666; font-size: 0.9rem;">
    <p>🐄 Ammoniakemissie Calculator | Drielagen Model voor Melkveestallen</p>
    <p>Ontwikkeld voor wetenschappelijke en praktische toepassingen</p>
</div>
""", unsafe_allow_html=True)

if __name__ == "__main__":
    pass

