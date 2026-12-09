# omreken_tool_v3_fixed_full.py
import streamlit as st
import numpy as np
import matplotlib.pyplot as plt
import pandas as pd

# Basis instellingen
st.set_page_config(page_title="Omreken- en Monte Carlo Tool v3", layout="centered")
st.title("🔁 Omreken- en Monte Carlo Tool (v3) - www.stikstofinfo.net")

# Helper functies en conversies

def montecarlo(mean, std, n):
    return np.random.normal(mean, std, n)

def histogram_plot(values, title, xlab, key):
    fig, ax = plt.subplots()
    ax.hist(values, bins=40, edgecolor='black', color='skyblue')
    ax.set_title(title)
    ax.set_xlabel(xlab)
    ax.text(0.05, 0.95, f"Gem: {np.mean(values):.3f}\nStd: {np.std(values):.3f}",
            transform=ax.transAxes, verticalalignment='top', bbox=dict(facecolor='white', alpha=0.8))
    st.pyplot(fig, clear_figure=True)

def show_stats(input_arr, output_arr, label_in, label_out):
    df = pd.DataFrame({
        "Grootheid": [label_in, label_out],
        "Gemiddelde": [np.mean(input_arr), np.mean(output_arr)],
        "Standaarddeviatie": [np.std(input_arr), np.std(output_arr)],
        "Minimum": [np.min(input_arr), np.min(output_arr)],
        "Maximum": [np.max(input_arr), np.max(output_arr)]
    })
    st.subheader("📊 Statistische Samenvatting")
    st.dataframe(df)

# Extra conversies

def ppm_to_ugm3(ppm, mol_weight=17.031, T=293.15, P=101325):
    R = 8.314
    return ppm * mol_weight * P / (R * T)

def ugm3_to_ppm(ugm3, mol_weight=17.031, T=293.15, P=101325):
    R = 8.314
    return ugm3 * R * T / (mol_weight * P)

def flux_from_concentration(c_ugm3, Vd_cm_s):
    return c_ugm3 / 1e6 / 1000 * Vd_cm_s / 100 * 3600 * 24 * 365 / 1e6  # kg/ha/jaar

def kg_per_year_to_per_day(kg): return kg / 365

def kg_per_day_to_per_year(kg): return kg * 365

def g_per_day_to_kg_per_year(g): return g * 365 / 1000

def kg_per_year_to_g_per_day(kg): return kg * 1000 / 365

def mol_m2s_to_mol_ha_year(m): return m * 10000 * 365 * 24 * 3600

def mol_ha_year_to_mol_m2s(m): return m / (10000 * 365 * 24 * 3600)

def ugm3_nh3_to_ugm3_n(ug): return ug * 14.007 / 17.031

def ugm3_n_to_ugm3_nh3(ug): return ug * 17.031 / 14.007

def kgN_to_mol(kg): return kg * 1000 / 14.007

def mol_to_kgN(mol): return mol * 14.007 / 1000

def kgNH3_to_mol(kg): return kg * 1000 / 17.031

def mol_to_kgNH3(mol): return mol * 17.031 / 1000

def kgNOx_to_mol(kg): return kg * 1000 / 46.0055

def mol_to_kgNOx(mol): return mol * 46.0055 / 1000

# Tabbladen structuur
tabs = st.tabs([
    "🌬️ Luchtconcentraties",
    "🗖️ Emissies & Tijd",
    "🌱 Depositie & Flux",
    "⚗️ NH₃ ↔ N",
    "⚖️ Eenheden algemeen"
])

# Tab 1: Luchtconcentraties
with tabs[0]:
    st.header("🌬️ Luchtconcentraties")
    conv = st.selectbox("Conversie", ["ppm → µg/m³", "µg/m³ → ppm", "mg/m³ → µg/m³", "µg/m³ → mg/m³", "µg/m³ + Vd → kg/ha/jaar"], key="conv1")
    use_mc = st.checkbox("Gebruik Monte Carlo analyse", value=True, key="mc1")
    input_val = st.number_input("Gemiddelde inputwaarde", value=1.0, key="input1")

    if use_mc:
        std = st.number_input("Standaarddeviatie", value=0.1, key="std1")
        samples = st.slider("Aantal samples", 100, 5000, 1000, key="samples1")
        input_arr = montecarlo(input_val, std, samples)
    else:
        input_arr = np.array([input_val])

    T = st.number_input("Temperatuur (K)", value=293.15, key="temp1")
    P = st.number_input("Druk (Pa)", value=101325, key="press1")

    if conv == "ppm → µg/m³":
        output_arr = ppm_to_ugm3(input_arr, T=T, P=P)
    elif conv == "µg/m³ → ppm":
        output_arr = ugm3_to_ppm(input_arr, T=T, P=P)
    elif conv == "mg/m³ → µg/m³":
        output_arr = input_arr * 1000
    elif conv == "µg/m³ → mg/m³":
        output_arr = input_arr / 1000
    elif conv == "µg/m³ + Vd → kg/ha/jaar":
        Vd = st.number_input("Depositiesnelheid (cm/s)", value=1, key="vd1")
        output_arr = flux_from_concentration(input_arr, Vd)

    label_in, label_out = conv.split(" → ") if "→" in conv else ("µg/m³", "kg/ha/jaar")
    histogram_plot(input_arr, f"Inputverdeling ({label_in})", label_in, key="hist1a")
    histogram_plot(output_arr, f"Outputverdeling ({label_out})", label_out, key="hist1b")
    show_stats(input_arr, output_arr, label_in, label_out)

with tabs[1]:
    st.header("🗖️ Emissies & Tijd")
    conv = st.selectbox("Conversie", [
        "kg/jaar → kg/dag", "kg/dag → kg/jaar",
        "g/dag → kg/jaar", "kg/jaar → g/dag"
    ], key="conv2")
    use_mc = st.checkbox("Gebruik Monte Carlo analyse", value=True, key="mc2")
    input_val = st.number_input("Gemiddelde inputwaarde", value=1.0, key="input2")
    if use_mc:
        std = st.number_input("Standaarddeviatie", value=0.1, key="std2")
        samples = st.slider("Aantal samples", 100, 5000, 1000, key="samples2")
        input_arr = montecarlo(input_val, std, samples)
    else:
        input_arr = np.array([input_val])

    if conv == "kg/jaar → kg/dag":
        output_arr = kg_per_year_to_per_day(input_arr)
    elif conv == "kg/dag → kg/jaar":
        output_arr = kg_per_day_to_per_year(input_arr)
    elif conv == "g/dag → kg/jaar":
        output_arr = g_per_day_to_kg_per_year(input_arr)
    elif conv == "kg/jaar → g/dag":
        output_arr = kg_per_year_to_g_per_day(input_arr)

    label_in, label_out = conv.split(" → ")
    histogram_plot(input_arr, f"Inputverdeling ({label_in})", label_in, key="hist2a")
    histogram_plot(output_arr, f"Outputverdeling ({label_out})", label_out, key="hist2b")
    show_stats(input_arr, output_arr, label_in, label_out)

with tabs[2]:
    st.header("🌱 Depositie & Flux")
    conv = st.selectbox("Conversie", [
        "mol/m²/s → mol/ha/jaar", "mol/ha/jaar → mol/m²/s"
    ], key="conv3")
    use_mc = st.checkbox("Gebruik Monte Carlo analyse", value=True, key="mc3")
    input_val = st.number_input("Gemiddelde inputwaarde", value=1e-6, format="%.2e", key="input3")
    if use_mc:
        std = st.number_input("Standaarddeviatie", value=1e-7, format="%.1e", key="std3")
        samples = st.slider("Aantal samples", 100, 5000, 1000, key="samples3")
        input_arr = montecarlo(input_val, std, samples)
    else:
        input_arr = np.array([input_val])

    if conv == "mol/m²/s → mol/ha/jaar":
        output_arr = mol_m2s_to_mol_ha_year(input_arr)
    else:
        output_arr = mol_ha_year_to_mol_m2s(input_arr)

    label_in, label_out = conv.split(" → ")
    histogram_plot(input_arr, f"Inputverdeling ({label_in})", label_in, key="hist3a")
    histogram_plot(output_arr, f"Outputverdeling ({label_out})", label_out, key="hist3b")
    show_stats(input_arr, output_arr, label_in, label_out)

with tabs[3]:
    st.header("⚗️ NH₃ ↔ N in lucht")
    conv = st.selectbox("Conversie", [
        "µg NH₃/m³ → µg N/m³", "µg N/m³ → µg NH₃/m³"
    ], key="conv4")
    use_mc = st.checkbox("Gebruik Monte Carlo analyse", value=True, key="mc4")
    input_val = st.number_input("Gemiddelde inputwaarde", value=100.0, key="input4")
    if use_mc:
        std = st.number_input("Standaarddeviatie", value=10.0, key="std4")
        samples = st.slider("Aantal samples", 100, 5000, 1000, key="samples4")
        input_arr = montecarlo(input_val, std, samples)
    else:
        input_arr = np.array([input_val])

    if conv == "µg NH₃/m³ → µg N/m³":
        output_arr = ugm3_nh3_to_ugm3_n(input_arr)
    else:
        output_arr = ugm3_n_to_ugm3_nh3(input_arr)

    label_in, label_out = conv.split(" → ")
    histogram_plot(input_arr, f"Inputverdeling ({label_in})", label_in, key="hist4a")
    histogram_plot(output_arr, f"Outputverdeling ({label_out})", label_out, key="hist4b")
    show_stats(input_arr, output_arr, label_in, label_out)

with tabs[4]:
    st.header("⚖️ Mol ↔ kg (N, NH₃, NOₓ)")
    stof = st.selectbox("Stofsoort", ["N", "NH₃", "NOₓ"], key="stof5")
    richting = st.radio("Conversierichting", ["kg → mol", "mol → kg"], key="richting5")
    use_mc = st.checkbox("Gebruik Monte Carlo analyse", value=True, key="mc5")
    input_val = st.number_input("Gemiddelde inputwaarde", value=1.0, key="input5")
    if use_mc:
        std = st.number_input("Standaarddeviatie", value=0.1, key="std5")
        samples = st.slider("Aantal samples", 100, 5000, 1000, key="samples5")
        input_arr = montecarlo(input_val, std, samples)
    else:
        input_arr = np.array([input_val])

    if stof == "N":
        output_arr = kgN_to_mol(input_arr) if richting == "kg → mol" else mol_to_kgN(input_arr)
    elif stof == "NH₃":
        output_arr = kgNH3_to_mol(input_arr) if richting == "kg → mol" else mol_to_kgNH3(input_arr)
    else:
        output_arr = kgNOx_to_mol(input_arr) if richting == "kg → mol" else mol_to_kgNOx(input_arr)

    label_in, label_out = richting.split(" → ")
    label_in = f"{label_in} {stof}"
    label_out = f"{label_out} {stof}"
    histogram_plot(input_arr, f"Inputverdeling ({label_in})", label_in, key="hist5a")
    histogram_plot(output_arr, f"Outputverdeling ({label_out})", label_out, key="hist5b")
    show_stats(input_arr, output_arr, label_in, label_out)
