"""
Streamlit GUI voor Gaussian Plume Model voor Stal Emissies
Versie: 2.1 - Met achtergrondconcentratie functionaliteit (gebaseerd op stabiele v2.0)
"""

import streamlit as st
import numpy as np
import pandas as pd
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import os
import sys

# Import custom modules
from models.gaussian_models import GaussianPlumeModel
from utils.database import ParameterDatabase
from utils.plotting import PlotManager

# Configureer Streamlit pagina
st.set_page_config(
    page_title="Gaussian Plume Model",
    page_icon="🐄",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Cache de componenten
@st.cache_resource
def initialize_components():
    """Initialiseer model, database en plotter"""
    model = GaussianPlumeModel()
    db = ParameterDatabase()
    plotter = PlotManager()
    return model, db, plotter

# Initialiseer componenten
model, db, plotter = initialize_components()

# Hoofdtitel
st.title("🐄 Gaussian Plume Model voor Stal Emissies")
st.markdown("**Versie 2.2** - Met Monte Carlo onzekerheidsanalyse")
st.markdown("---")

# Sidebar voor navigatie en parameters
st.sidebar.title("Model Configuratie")

# Database sectie bovenaan
st.sidebar.subheader("💾 Parameter Database")

# Laad configuratie dropdown
config_names = ["Nieuwe configuratie"] + db.get_configuration_names()
selected_config = st.sidebar.selectbox(
    "Laad configuratie",
    config_names,
    help="Selecteer een opgeslagen configuratie om te laden"
)

# Laad configuratie als geselecteerd
if selected_config != "Nieuwe configuratie":
    loaded_config = db.load_configuration(selected_config)
    if loaded_config:
        st.sidebar.success(f"Configuratie '{selected_config}' geladen!")
        # Update session state met geladen waarden
        for key, value in loaded_config.items():
            st.session_state[f"loaded_{key}"] = value

# Model selectie
model_type = st.sidebar.selectbox(
    "Selecteer Model Type",
    ["Klassiek Gaussian Plume", "Gaussian Plume met Reflectie", "Gaussian Plume met Depositie"],
    index=0 if selected_config == "Nieuwe configuratie" else 
          ["Klassiek Gaussian Plume", "Gaussian Plume met Reflectie", "Gaussian Plume met Depositie"].index(
              st.session_state.get("loaded_model_type", "Klassiek Gaussian Plume")),
    help="Kies het type model dat u wilt gebruiken voor de berekeningen"
)

st.sidebar.markdown("---")

# Emissieparameters sectie
st.sidebar.subheader("📊 Emissieparameters")

# Aantal koeien
n_cows = st.sidebar.slider(
    "Aantal koeien",
    min_value=50,
    max_value=2000,
    value=int(st.session_state.get("loaded_n_cows", 550)),
    step=10,
    help="Totaal aantal koeien in de stal"
)

# Emissie per koe
emission_per_cow = st.sidebar.slider(
    "Emissie per koe (g/s)",
    min_value=0.0001,
    max_value=0.001,
    value=float(st.session_state.get("loaded_emission_per_cow", 0.0003678 * 1.034577226 * 0.75)),
    step=0.00001,
    format="%.6f",
    help="Ammoniakemissie per koe in gram per seconde"
)

# Atmosferische parameters sectie
st.sidebar.markdown("---")
st.sidebar.subheader("🌬️ Atmosferische Parameters")

# Windsnelheid
wind_speed = st.sidebar.slider(
    "Windsnelheid (m/s)",
    min_value=1.0,
    max_value=15.0,
    value=float(st.session_state.get("loaded_wind_speed", 5.0)),
    step=0.1,
    help="Gemiddelde windsnelheid op bronhoogte"
)

# Bronhoogte
source_height = st.sidebar.slider(
    "Bronhoogte (m)",
    min_value=1.0,
    max_value=20.0,
    value=float(st.session_state.get("loaded_source_height", 2.0)),
    step=0.1,
    help="Effectieve hoogte van de emissiebron"
)

# Stabiliteitsklasse
stability_class = st.sidebar.selectbox(
    "Pasquill-Gifford Stabiliteitsklasse",
    ["A", "B", "C", "D", "E", "F"],
    index=["A", "B", "C", "D", "E", "F"].index(st.session_state.get("loaded_stability_class", "D")),
    help="Atmosferische stabiliteitsklasse (A=zeer instabiel, F=zeer stabiel)"
)

# Positieparameters sectie
st.sidebar.markdown("---")
st.sidebar.subheader("📍 Positieparameters")

# Y positie
y_position = st.sidebar.slider(
    "Y positie voor X-Z plots (m)",
    min_value=-100,
    max_value=100,
    value=int(st.session_state.get("loaded_y_position", 0)),
    step=1,
    help="Laterale positie voor X-Z doorsnede plots"
)

# Z positie
z_position = st.sidebar.slider(
    "Z positie voor X-Y plots (m)",
    min_value=0,
    max_value=50,
    value=int(st.session_state.get("loaded_z_position", 1)),
    step=1,
    help="Hoogte voor X-Y doorsnede plots"
)

# Depositieparameters (alleen voor depositie model)
if model_type == "Gaussian Plume met Depositie":
    st.sidebar.markdown("---")
    st.sidebar.subheader("🌱 Depositieparameters")
    
    r_a = st.sidebar.slider(
        "Aerodynamische weerstand Ra (s/m)",
        min_value=50,
        max_value=300,
        value=int(st.session_state.get("loaded_r_a", 116)),
        step=1,
        help="Aerodynamische weerstand voor depositie"
    )
    
    r_b = st.sidebar.slider(
        "Grenslaagweerstand Rb (s/m)",
        min_value=0,
        max_value=50,
        value=int(st.session_state.get("loaded_r_b", 0)),
        step=1,
        help="Grenslaagweerstand voor depositie"
    )
    
    r_c = st.sidebar.slider(
        "Oppervlakteweerstand Rc (s/m)",
        min_value=0,
        max_value=200,
        value=int(st.session_state.get("loaded_r_c", 0)),
        step=1,
        help="Oppervlakteweerstand voor depositie"
    )
else:
    r_a, r_b, r_c = 116, 0, 0

# Achtergrondconcentratie sectie (NIEUW in v2.1)
st.sidebar.markdown("---")
st.sidebar.subheader("🌫️ Achtergrondconcentratie")

use_background = st.sidebar.checkbox(
    "Gebruik achtergrondconcentratie",
    value=st.session_state.get("loaded_use_background", False),
    help="Voeg een constante achtergrondconcentratie toe aan alle berekeningen"
)

if use_background:
    background_concentration = st.sidebar.slider(
        "Achtergrondconcentratie (µg/m³)",
        min_value=0.0,
        max_value=20.0,
        value=float(st.session_state.get("loaded_background_concentration", 5.0)),
        step=0.1,
        help="Constante achtergrondconcentratie ammoniak (typisch 2-10 µg/m³)"
    )
    
    st.sidebar.info(f"""
    **Effect van achtergrondconcentratie:**
    - Verhoogt alle concentraties met {background_concentration:.1f} µg/m³
    - Verhoogt depositieflux (flux = vd × (C_pluim + C_achtergrond))
    - Verhoogt totale cumulatieve depositie
    """)
else:
    background_concentration = 0.0

# Monte Carlo Analyse sectie (NIEUW in v2.2)
st.sidebar.markdown("---")
st.sidebar.subheader("🎲 Monte Carlo Analyse")

use_monte_carlo = st.sidebar.checkbox(
    "Gebruik Monte Carlo analyse",
    value=st.session_state.get("loaded_use_monte_carlo", False),
    help="Voegt onzekerheidsanalyse toe aan lijnplots met variabele emissie en windsnelheid"
)

if use_monte_carlo:
    # Import Monte Carlo module
    from models.monte_carlo import MonteCarloAnalysis
    
    mc_n_simulations = st.sidebar.slider(
        "Aantal simulaties",
        min_value=100,
        max_value=2000,
        value=int(st.session_state.get("loaded_mc_n_simulations", 500)),
        step=50,
        help="Meer simulaties = nauwkeuriger maar langzamer"
    )
    
    st.sidebar.markdown("**📈 Emissie per koe variatie:**")
    col1, col2 = st.sidebar.columns(2)
    with col1:
        mc_emission_mean = st.sidebar.number_input(
            "Gemiddelde (g/s)",
            min_value=0.000001,
            max_value=0.001,
            value=float(st.session_state.get("loaded_mc_emission_mean", emission_per_cow)),
            format="%.6f",
            help="Gemiddelde emissie per koe"
        )
    with col2:
        mc_emission_std = st.sidebar.number_input(
            "Std dev (g/s)",
            min_value=0.0,
            max_value=0.0005,
            value=float(st.session_state.get("loaded_mc_emission_std", 0.000050)),
            format="%.6f",
            help="Standaarddeviatie emissie"
        )
    
    st.sidebar.markdown("**💨 Windsnelheid variatie:**")
    col3, col4 = st.sidebar.columns(2)
    with col3:
        mc_wind_mean = st.sidebar.number_input(
            "Gemiddelde (m/s)",
            min_value=0.1,
            max_value=20.0,
            value=float(st.session_state.get("loaded_mc_wind_mean", wind_speed)),
            format="%.1f",
            help="Gemiddelde windsnelheid"
        )
    with col4:
        mc_wind_std = st.sidebar.number_input(
            "Std dev (m/s)",
            min_value=0.0,
            max_value=10.0,
            value=float(st.session_state.get("loaded_mc_wind_std", 1.5)),
            format="%.1f",
            help="Standaarddeviatie windsnelheid"
        )
    
    # Toon variatie info
    emission_cv = (mc_emission_std / mc_emission_mean * 100) if mc_emission_mean > 0 else 0
    wind_cv = (mc_wind_std / mc_wind_mean * 100) if mc_wind_mean > 0 else 0
    
    st.sidebar.info(f"""
    **Monte Carlo Parameters:**
    - Simulaties: {mc_n_simulations}
    - Emissie CV: {emission_cv:.1f}%
    - Wind CV: {wind_cv:.1f}%
    
    **Effect:**
    - Heatmaps: Gemiddelde waarden
    - Lijnplots: Onzekerheidsbanken
    """)
else:
    # Default waarden als MC uit staat
    mc_n_simulations = 500
    mc_emission_mean = emission_per_cow
    mc_emission_std = 0.000050
    mc_wind_mean = wind_speed
    mc_wind_std = 1.5

# Opslaan configuratie sectie
st.sidebar.markdown("---")
st.sidebar.subheader("💾 Configuratie Opslaan")

new_config_name = st.sidebar.text_input(
    "Naam voor nieuwe configuratie",
    placeholder="bijv. Mijn_Stal_Config"
)

config_description = st.sidebar.text_area(
    "Beschrijving (optioneel)",
    placeholder="Korte beschrijving van deze configuratie"
)

if st.sidebar.button("💾 Opslaan", type="primary"):
    if new_config_name:
        parameters_to_save = {
            'n_cows': n_cows,
            'emission_per_cow': emission_per_cow,
            'wind_speed': wind_speed,
            'source_height': source_height,
            'stability_class': stability_class,
            'y_position': y_position,
            'z_position': z_position,
            'r_a': r_a,
            'r_b': r_b,
            'r_c': r_c,
            'use_background': use_background,
            'background_concentration': background_concentration,
            # Monte Carlo parameters (v2.2)
            'use_monte_carlo': use_monte_carlo,
            'mc_n_simulations': mc_n_simulations,
            'mc_emission_mean': mc_emission_mean,
            'mc_emission_std': mc_emission_std,
            'mc_wind_mean': mc_wind_mean,
            'mc_wind_std': mc_wind_std
        }
        
        if db.save_parameters(new_config_name, parameters_to_save, model_type, config_description):
            st.sidebar.success(f"Configuratie '{new_config_name}' opgeslagen!")
            st.rerun()
        else:
            st.sidebar.error("Fout bij opslaan configuratie")
    else:
        st.sidebar.error("Voer een naam in voor de configuratie")

# Hoofdinhoud
st.markdown("## Model Resultaten")

# Verzamel parameters
parameters = {
    'n_cows': n_cows,
    'emission_per_cow': emission_per_cow,
    'wind_speed': wind_speed,
    'source_height': source_height,
    'stability_class': stability_class,
    'y_position': y_position,
    'z_position': z_position,
    'r_a': r_a,
    'r_b': r_b,
    'r_c': r_c,
    'use_background': use_background,
    'background_concentration': background_concentration,
    # Monte Carlo parameters (v2.2)
    'use_monte_carlo': use_monte_carlo,
    'mc_n_simulations': mc_n_simulations,
    'mc_emission_mean': mc_emission_mean,
    'mc_emission_std': mc_emission_std,
    'mc_wind_mean': mc_wind_mean,
    'mc_wind_std': mc_wind_std
}

# Model type mapping
model_type_mapping = {
    "Klassiek Gaussian Plume": "classic",
    "Gaussian Plume met Reflectie": "reflected",
    "Gaussian Plume met Depositie": "deposition"
}

current_model = model_type_mapping[model_type]

# Bereken emissieinformatie
emission_info = model.get_emission_info(parameters)

# Toon basis informatie
col_metric1, col_metric2, col_metric3 = st.columns(3)
with col_metric1:
    st.metric("Totale Emissie", f"{emission_info['total_emission_gs']:.6f} g/s")
with col_metric2:
    st.metric("Jaarlijkse Emissie", f"{emission_info['yearly_emission_kg']:.0f} kg/jaar")
with col_metric3:
    if use_background:
        st.metric("Achtergrondconcentratie", f"{background_concentration:.1f} µg/m³", 
                 delta="Toegevoegd aan alle berekeningen")
    else:
        st.metric("Achtergrondconcentratie", "Niet gebruikt", delta="Alleen pluim concentratie")

# Tabs voor verschillende visualisaties
if model_type == "Gaussian Plume met Depositie":
    tab1, tab2, tab3, tab4, tab5, tab6 = st.tabs([
        "📊 Heatmaps", "📈 Lijnplots", "🔄 Vergelijking", 
        "🌱 Depositieflux", "📋 Data", "ℹ️ Info"
    ])
else:
    tab1, tab2, tab3, tab4, tab5 = st.tabs([
        "📊 Heatmaps", "📈 Lijnplots", "🔄 Vergelijking", 
        "📋 Data", "ℹ️ Info"
    ])

with tab1:
    st.subheader("2D Concentratie Heatmaps")
    
    # Heatmap opties
    col1, col2 = st.columns(2)
    with col1:
        plane = st.selectbox("Selecteer vlak", ["X-Z vlak", "X-Y vlak"])
        plane_code = "xz" if plane == "X-Z vlak" else "xy"
    with col2:
        log_scale = st.checkbox("Logaritmische schaal", value=True)
    
    # Bereken heatmap data
    with st.spinner("Berekenen van heatmap..."):
        heatmap_data = model.calculate_heatmap_data(current_model, parameters, plane_code)
        fig_heatmap = plotter.create_heatmap_2d(heatmap_data, plane_code, parameters, model_type, log_scale)
        st.plotly_chart(fig_heatmap, use_container_width=True)

with tab2:
    st.subheader("Concentratie vs Afstand")
    
    if use_monte_carlo:
        # Monte Carlo lijnplots met onzekerheidsbanken
        st.info("🎲 Monte Carlo analyse actief - Onzekerheidsbanken worden getoond")
        
        # Maak Monte Carlo configuratie
        mc_config = {
            'n_simulations': mc_n_simulations,
            'emission_per_cow': {
                'mean': mc_emission_mean,
                'std': mc_emission_std
            },
            'wind_speed': {
                'mean': mc_wind_mean,
                'std': mc_wind_std
            }
        }
        
        # Valideer configuratie
        from models.monte_carlo import MonteCarloAnalysis
        mc_analyzer = MonteCarloAnalysis(model)
        is_valid, error_msg = mc_analyzer.validate_mc_config(mc_config)
        
        if not is_valid:
            st.error(f"Monte Carlo configuratie fout: {error_msg}")
        else:
            # Run Monte Carlo analyse
            with st.spinner(f"Monte Carlo analyse ({mc_n_simulations} simulaties)..."):
                try:
                    mc_results = mc_analyzer.run_monte_carlo_line_analysis(
                        current_model, parameters, mc_config
                    )
                    
                    # Maak Monte Carlo plots
                    fig_mc_lines = plotter.create_monte_carlo_line_plots(
                        mc_results, parameters, model_type
                    )
                    st.plotly_chart(fig_mc_lines, use_container_width=True)
                    
                    # Toon parameter samenvatting
                    param_summary = mc_analyzer.get_parameter_summary(mc_config)
                    
                    col1, col2, col3 = st.columns(3)
                    with col1:
                        st.metric("Simulaties", param_summary['n_simulations'])
                    with col2:
                        st.metric("Emissie variatie", param_summary['emission_summary'])
                    with col3:
                        st.metric("Wind variatie", param_summary['wind_summary'])
                        
                except Exception as e:
                    st.error(f"Fout bij Monte Carlo analyse: {str(e)}")
                    # Fallback naar normale plots
                    st.warning("Terugvallen naar normale lijnplots...")
                    line_data = model.calculate_line_data(current_model, parameters)
                    fig_lines = plotter.create_line_plots(line_data, parameters, model_type)
                    st.plotly_chart(fig_lines, use_container_width=True)
    else:
        # Normale lijnplots (bestaande functionaliteit)
        with st.spinner("Berekenen van lijnplots..."):
            line_data = model.calculate_line_data(current_model, parameters)
            fig_lines = plotter.create_line_plots(line_data, parameters, model_type)
            st.plotly_chart(fig_lines, use_container_width=True)

with tab3:
    st.subheader("Model Vergelijking")
    
    # Bereken data voor alle modellen
    with st.spinner("Vergelijken van modellen..."):
        comparison_data = {}
        for model_name, model_code in model_type_mapping.items():
            try:
                comparison_data[model_code] = model.calculate_line_data(model_code, parameters)
            except:
                pass  # Skip als model niet werkt
        
        if len(comparison_data) > 1:
            fig_comparison = plotter.create_comparison_plot(comparison_data, parameters)
            st.plotly_chart(fig_comparison, use_container_width=True)
        else:
            st.warning("Niet genoeg modellen beschikbaar voor vergelijking")

# Depositieflux tab (alleen voor depositie model)
if model_type == "Gaussian Plume met Depositie":
    with tab4:
        st.subheader("Depositieflux Analyse")
        
        # Toon depositiesnelheid info
        vd = model.calculate_deposition_velocity(r_a, r_b, r_c)
        st.info(f"**Depositiesnelheid**: {vd*100:.2f} cm/s = {vd:.6f} m/s")
        
        # Bereken en toon depositieflux plots
        with st.spinner("Berekenen van depositieflux..."):
            try:
                fig_deposition = plotter.create_deposition_plots(model, parameters)
                st.plotly_chart(fig_deposition, use_container_width=True)
                
                # Aanvullende informatie
                st.markdown("### 📊 Depositieflux Interpretatie")
                st.markdown("""
                - **Depositieflux**: Hoeveelheid ammoniak die per tijdseenheid en oppervlakte-eenheid neerslaat
                - **Cumulatieve Depositie**: Totale hoeveelheid depositie tot een bepaalde afstand
                - **Depositiesnelheid**: Constante die de depositie-efficiëntie bepaalt
                """)
                
            except Exception as e:
                st.error(f"Fout bij berekenen depositieflux: {str(e)}")
                st.info("Controleer of alle depositieparameters correct zijn ingesteld.")

# Data tab
data_tab = tab5 if model_type != "Gaussian Plume met Depositie" else tab5
with data_tab:
    st.subheader("Data Export")
    
    # Maak export data
    with st.spinner("Voorbereiden van data export..."):
        export_df = plotter.create_data_export(model, current_model, parameters)
        
        st.markdown("### 📋 Berekende Concentraties")
        st.dataframe(export_df, use_container_width=True)
        
        # Download knop
        csv = export_df.to_csv(index=False)
        st.download_button(
            label="📥 Download als CSV",
            data=csv,
            file_name=f"gaussian_plume_{current_model}_{parameters['stability_class']}.csv",
            mime="text/csv"
        )

# Info tab
info_tab = tab6 if model_type == "Gaussian Plume met Depositie" else tab5
with info_tab:
    st.subheader("Model Informatie")
    
    # Model beschrijving
    if model_type == "Klassiek Gaussian Plume":
        st.markdown("""
        ### 🔬 Klassiek Gaussian Plume Model
        
        **Formule:**
        ```
        C(x,y,z) = (Q / (2π * u * σy * σz)) * exp(-y²/(2σy²)) * exp(-(z-H)²/(2σz²))
        ```
        
        **Kenmerken:**
        - Geen grondreflectie
        - Geen depositie
        - Standaard atmosferische dispersie
        """)
    
    elif model_type == "Gaussian Plume met Reflectie":
        st.markdown("""
        ### 🪞 Gaussian Plume Model met Grondreflectie
        
        **Formule:**
        ```
        C(x,y,z) = (Q / (2π * u * σy * σz)) * exp(-y²/(2σy²)) * 
                   [exp(-(z-H)²/(2σz²)) + exp(-(z+H)²/(2σz²))]
        ```
        
        **Kenmerken:**
        - Grondreflectie (perfecte reflectie aan z=0)
        - Geen depositie
        - Hogere concentraties nabij de grond
        """)
    
    else:  # Depositie model
        st.markdown("""
        ### 🌱 Gaussian Plume Model met Depositie
        
        **Formule:**
        ```
        C(x,y,z) = (Q / (2π * u * σy * σz)) * exp(-y²/(2σy²)) * 
                   [exp(-(z-H)²/(2σz²)) + exp(-(z+H)²/(2σz²))] * 
                   exp(-λ*x/u)
        ```
        
        **Waar:** λ = 1/(Ra + Rb + Rc)
        
        **Kenmerken:**
        - Grondreflectie EN depositie
        - Exponentiële afname door depositie
        - Depositieflux naar de bodem
        - Fysisch meest complete model
        """)
        
        st.markdown(f"""
        ### 🧮 Huidige Parameters
        - **Ra (Aerodynamisch)**: {r_a} s/m
        - **Rb (Grenslaag)**: {r_b} s/m  
        - **Rc (Oppervlakte)**: {r_c} s/m
        - **Depositiesnelheid**: {model.calculate_deposition_velocity(r_a, r_b, r_c)*100:.2f} cm/s
        """)
    
    # Algemene informatie
    st.markdown("""
    ### 📚 Algemene Informatie
    
    **Dispersie Coëfficiënten:**
    - Gebaseerd op Pasquill-Gifford stabiliteitsklassen
    - σy en σz zijn functies van afstand en stabiliteit
    
    **Stabiliteitsklassen:**
    - **A**: Zeer instabiel (sterke convectie)
    - **B**: Matig instabiel
    - **C**: Licht instabiel
    - **D**: Neutraal (bewolkt, matige wind)
    - **E**: Licht stabiel
    - **F**: Zeer stabiel (heldere nacht, weinig wind)
    
    **🌫️ Achtergrondconcentratie (Nieuw in v2.1):**
    - Realistische achtergrondconcentratie: 2-10 µg/m³
    - Wordt opgeteld bij alle Gaussian plume concentraties
    - Beïnvloedt ook depositieflux: flux = vd × (C_pluim + C_achtergrond)
    - Verhoogt totale cumulatieve depositie significant
    
    **Versie 2.1 Verbeteringen:**
    - ✅ Achtergrondconcentratie functionaliteit
    - ✅ Gebaseerd op stabiele v2.0 codebase
    - ✅ Realistische concentratie niveaus op grote afstand
    - ✅ Verbeterde depositieflux berekeningen
    
    **Eerdere Verbeteringen (v2.0):**
    - ✅ Fysisch correcte 2π factor in alle modellen
    - ✅ Depositieflux analyse en visualisatie
    - ✅ Cumulatieve depositie berekeningen
    - ✅ Verbeterde error handling
    - ✅ Uitgebreide data export functionaliteit
    """)

# Footer
st.markdown("---")
st.markdown("**Gaussian Plume Model v2.1** - Met achtergrondconcentratie functionaliteit (gebaseerd op stabiele v2.0)")

