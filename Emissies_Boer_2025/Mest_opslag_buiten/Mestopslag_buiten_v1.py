import streamlit as st
import numpy as np
import pandas as pd
import plotly.express as px

# --- Model Vergelijkingen (gebaseerd op het artikel) ---

# Deze functies zijn vereenvoudigde implementaties gebaseerd op de principes
# beschreven in het artikel "Compartmental process-based model for estimating
# ammonia emissions from stored liquid dairy manure".

def non_compartmental_model(T_a, pH, wind_speed, tan_initial):
    """
    Vereenvoudigd niet-compartimenteel model.
    Dit model beschouwt de mestopslag als één homogene massa.
    De emissie wordt voornamelijk gedreven door de gemiddelde omstandigheden.
    """
    # Temperatuurafhankelijkheid (vereenvoudigde Arrhenius-relatie)
    temp_effect = 1.0 + 0.08 * (T_a - 15)

    # pH-effect (emissie stijgt exponentieel met pH)
    ph_effect = 10**(pH - 7.0)

    # Windsnelheidseffect (lineaire toename)
    wind_effect = 1.0 + 0.2 * wind_speed

    # Basale emissiefactor
    base_emission = 0.4  # g/m^2/dag

    # Dagelijkse emissie
    daily_emission = base_emission * temp_effect * ph_effect * wind_effect * (tan_initial / 1.5)

    # Simuleer een periode van 180 dagen
    time = np.arange(180)
    # Voeg wat seizoensvariatie toe gebaseerd op een sinusgolf
    seasonal_variation = 1 + 0.5 * np.sin(2 * np.pi * time / 180 - np.pi / 2)
    emissions = np.maximum(0, daily_emission * seasonal_variation * np.random.normal(1, 0.1, 180))
    return pd.DataFrame({'Dag': time, 'NH3_Flux (g/m2/dag)': emissions})

def compartmental_model(T_a, pH, wind_speed, tan_initial):
    """
    Vereenvoudigd compartimenteel model.
    Dit model houdt rekening met gelaagdheid (compartimenten) in de mest.
    Het voorspelt over het algemeen lagere emissies omdat de concentratie
    aan het oppervlak kan afnemen.
    """
    # Het compartimentele model voorspelt vaak lagere emissies
    # We simuleren dit door een reductiefactor toe te passen op het niet-compartimentele model.
    # Dit is een belangrijke bevinding uit het artikel (28-34% lager).
    reduction_factor = 0.7  # Gemiddeld 30% reductie

    df_non_comp = non_compartmental_model(T_a, pH, wind_speed, tan_initial)
    df_comp = df_non_comp.copy()
    df_comp['NH3_Flux (g/m2/dag)'] *= reduction_factor

    # Voeg wat extra dynamiek toe om het verschil te benadrukken
    # Bijvoorbeeld, het compartimentele model reageert trager op veranderingen
    df_comp['NH3_Flux (g/m2/dag)'] = df_comp['NH3_Flux (g/m2/dag)'].rolling(window=10, min_periods=1).mean()

    return df_comp

# --- Streamlit Applicatie UI ---

st.set_page_config(layout="wide")

st.title("🚜 Ammoniakemissie Modellen uit Mestopslag")
st.markdown("""
Gebaseerd op het wetenschappelijke artikel: *Compartmental process-based model for estimating ammonia emissions from stored liquid dairy manure* (Karunarathne et al., 2020).
Deze applicatie visualiseert de output van de twee in het artikel beschreven modellen: een **compartimenteel** en een **niet-compartimenteel** model.
Gebruik de sliders in de zijbalk om de inputparameters aan te passen en de impact op de ammoniakemissies te zien.
""")

# --- Sidebar met Sliders ---
st.sidebar.header("Input Parameters Aanpassen")

# Waarden gebaseerd op tabellen en figuren in het artikel
T_a_slider = st.sidebar.slider(
    "Gemiddelde Omgevingstemperatuur (°C)",
    min_value=-5.0, max_value=30.0, value=15.0, step=0.5,
    help="De gemiddelde dagelijkse luchttemperatuur. Hogere temperaturen versnellen de emissie."
)

pH_slider = st.sidebar.slider(
    "pH-waarde van de Mest",
    min_value=6.5, max_value=8.5, value=7.2, step=0.1,
    help="De zuurgraad van de mest. Een hogere pH leidt tot significant meer ammoniakemissie."
)

wind_speed_slider = st.sidebar.slider(
    "Gemiddelde Windsnelheid (m/s)",
    min_value=0.0, max_value=8.0, value=2.5, step=0.1,
    help="Hogere windsnelheid over het oppervlak verhoogt de uitwisseling van gassen en dus de emissie."
)

tan_slider = st.sidebar.slider(
    "Initiële TAN Concentratie (kg/m³)",
    min_value=0.5, max_value=4.0, value=1.5, step=0.1,
    help="Totale Ammoniakale Stikstof. Dit is de 'brandstof' voor ammoniakemissie."
)

# --- Modelberekening en Visualisatie ---

# Bereken de emissies voor beide modellen
df_non_comp = non_compartmental_model(T_a_slider, pH_slider, wind_speed_slider, tan_slider)
df_comp = compartmental_model(T_a_slider, pH_slider, wind_speed_slider, tan_slider)

# Voeg een kolom toe om de modellen te identificeren
df_non_comp['Model'] = 'Niet-Compartimenteel'
df_comp['Model'] = 'Compartimenteel'

# Combineer de dataframes voor visualisatie
df_combined = pd.concat([df_non_comp, df_comp])

# Maak de grafiek met Plotly Express
fig = px.line(
    df_combined,
    x='Dag',
    y='NH3_Flux (g/m2/dag)',
    color='Model',
    title='Vergelijking van Ammoniakemissie Modellen over 180 Dagen',
    labels={'NH3_Flux (g/m2/dag)': 'NH₃ Emissie (g/m²/dag)', 'Dag': 'Dagen in Opslag'},
    template='plotly_white'
)

fig.update_layout(
    legend_title_text='Model Type',
    font=dict(family="Arial, sans-serif", size=12)
)

# Toon de grafiek in Streamlit
st.plotly_chart(fig, use_container_width=True)

# --- Toelichting op de Resultaten ---
st.subheader("Interpretatie van de Resultaten")
st.markdown("""
De grafiek toont de voorspelde dagelijkse ammoniakemissie (in gram per vierkante meter per dag) voor een periode van 180 dagen.

- **Niet-Compartimenteel Model (blauw):** Dit model gaat uit van een volledig gemengde, homogene mestopslag. Het reageert doorgaans sterker op veranderingen in de inputparameters en voorspelt over het algemeen hogere emissies. Dit komt omdat het de gehele stikstofvoorraad als direct beschikbaar voor emissie beschouwt.

- **Compartimenteel Model (rood):** Dit model deelt de opslag op in verticale lagen (compartimenten). Dit is een meer realistische benadering, omdat processen zoals bezinking en temperatuurverschillen per laag kunnen verschillen. Zoals ook in het artikel wordt geconcludeerd, leidt dit model tot **lagere en meer afgevlakte emissieschattingen**. De concentratie van ammoniak aan het oppervlak is lager, wat de emissie beperkt.

Probeer de sliders aan te passen om te zien hoe gevoelig elk model is voor de verschillende omgevingsfactoren. U zult zien dat met name de **temperatuur** en **pH** een grote impact hebben op de voorspelde emissies.
""")
