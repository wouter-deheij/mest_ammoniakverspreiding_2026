"""
Streamlit application to model a manure pit as a fed‑batch bioreactor

This app allows the user to simulate how total ammoniacal nitrogen (TAN),
urea and organic nitrogen (org‑N) evolve in a livestock manure storage pit.
The pit is treated as a fed‑batch reactor with daily additions of fresh
excreta and continuous biochemical transformations.  Two key processes
drive these transformations: enzymatic hydrolysis of urea to TAN (urease
activity) and mineralisation of organic nitrogen to TAN.  Both reaction
rates depend on the pit’s pH and temperature.  The user can define pH
and temperature profiles over time either as fixed values, by adding
random noise or by uploading a CSV file.  A constant daily loss of
ammonia can also be specified.  The system of ordinary differential
equations is integrated with SciPy’s `solve_ivp` using the RK45 solver.

Background assumptions
----------------------

* Daily excreta volumes differ between species.  Mature dairy cows
  typically produce about 60 litres of manure per day in free‑stall
  housing【237683531283618†L90-L131】, while pigs produce roughly
  7.5 litres per day【944241306965213†L95-L101】.  Calves produce less
  slurry; a default of 30 L d⁻¹ is used here but can be adjusted.
* Typical nitrogen concentrations in slurry depend on species and dry‑
  solids content.  A recent UK review reports that cattle slurry with
  6 % dry matter contains about 2.41 kg total N m⁻³ (≈2.41 g N L⁻¹)
  whereas pig slurry contains 4.23 kg N m⁻³ at the same solids level【759642479395247†L630-L671】.  Ammoniacal nitrogen (NH₄‑N) makes up
  roughly 1.17 kg NH₄‑N m⁻³ in cattle slurry and 2.95 kg NH₄‑N m⁻³ in
  pig slurry【759642479395247†L1033-L1056】, corresponding to about 49 % and 70 %
  of the total nitrogen, respectively.  For calves the total nitrogen
  concentration is assumed to be around 1.5 g N L⁻¹ with ~35 % as TAN.
* Urease activity differs markedly between species.  Urease in pig
  faeces has a maximum reaction velocity (Vₘₐₓ) of about
  2.06 mmol urea kg⁻¹ min⁻¹ compared with 0.80 mmol urea kg⁻¹ min⁻¹
  in cattle【956297235932230†L160-L169】.  Consequently the model uses
  higher base hydrolysis rates for pigs.  The optimum pH for urease is
  near pH 7 for pigs and slightly more alkaline for cattle【956297235932230†L166-L171】.

Users can override all defaults via sliders.  The app reports input
parameters in a table and plots the pit volume, concentrations (g N/kg
slurry) and total masses of TAN, urea and organic N over the
simulation horizon.
"""

import numpy as np
import pandas as pd
import streamlit as st
from scipy.integrate import solve_ivp

st.set_page_config(page_title="Mestkelder als bioreactor", layout="wide")

st.title("🧪 Mestkelder simulatie als fed‑batch bioreactor")

st.markdown(
    """
Deze applicatie modelleert een mestkelder als een **fed‑batch bioreactor**.  De kelder
is bij start leeg.  Iedere dag komt er verse excretie bij met
bepaalde volumes en samenstelling (TAN, ureum en organische stikstof).
Urease zet ureum om in TAN en micro‑organismen mineraliseren organische
stikstof naar TAN.  De reactiesnelheden zijn afhankelijk van de pH en
temperatuur van de mest.  Bovendien verlaat een deel van het ammoniak
de kelder door volatilisatie.  Met behulp van Runge–Kutta (RK45) wordt
de dynamiek van de kelder berekend.

In de standaardwaarden hieronder zijn recente literatuurwaarden
verwerkt.  Zo bevat runderslurry (bij 6 % drogestof) gemiddeld
**2.41 kg N m⁻³** waarvan **1.17 kg NH₄‑N m⁻³** (≈49 %)【759642479395247†L630-L671】【759642479395247†L1033-L1056】.
Varkensslurry bevat bij dezelfde drogestof **4.23 kg N m⁻³** waarvan
**2.95 kg NH₄‑N m⁻³** (≈70 %)【759642479395247†L630-L671】【759642479395247†L1033-L1056】.  De volumes per dier
zijn gebaseerd op 60 l per melkkoe【237683531283618†L90-L131】, 7,5 l per varken【944241306965213†L95-L101】 en
een aanname van 30 l per kalf.
"""
)

# -----------------------------------------------------------------------------
# Helper functions
# -----------------------------------------------------------------------------

def q10_temperature_factor(temp_c: float, ref_temp: float = 20.0, q10: float = 2.0) -> float:
    """Return temperature correction factor using a Q10 relationship.

    Rate approximately doubles per 10 °C increase when q10=2.
    """
    return q10 ** ((temp_c - ref_temp) / 10.0)


def ph_factor(ph: float, ph_opt: float, ph_std: float = 1.0) -> float:
    """Return pH correction factor using a Gaussian around the optimum pH."""
    return float(np.exp(-((ph - ph_opt) ** 2) / (2.0 * ph_std**2)))


def build_ph_temp_profile(option: int, days: int, const_ph: float, const_temp: float,
                          ph_sd: float, temp_sd: float,
                          uploaded_df: pd.DataFrame | None) -> tuple[np.ndarray, np.ndarray]:
    """
    Construct daily pH and temperature arrays based on the selected option.

    Parameters
    ----------
    option : int
        1 for constant values, 2 for constant values with noise,
        3 for CSV upload, 4 for CSV with noise.
    days : int
        Number of simulation days.
    const_ph : float
        Mean pH value (for options 1 & 2).
    const_temp : float
        Mean temperature in °C (for options 1 & 2).
    ph_sd : float
        Standard deviation of pH noise (for options 2 & 4).
    temp_sd : float
        Standard deviation of temperature noise (for options 2 & 4).
    uploaded_df : pd.DataFrame | None
        DataFrame with columns ['day', 'pH', 'temp'] for options 3 & 4.

    Returns
    -------
    pH_vals, temp_vals : np.ndarray
        Arrays of length `days + 1` containing daily pH and temperature values.  The
        final element is repeated from the last day so that time grids of length
        `days + 1` (e.g. t = 0..days) align with these profiles.
    """
    if option in (1, 2):
        # Constant values with optional noise
        pH_vals = np.full(days, const_ph, dtype=float)
        temp_vals = np.full(days, const_temp, dtype=float)
        if option == 2 and ph_sd > 0:
            pH_vals += np.random.normal(0.0, ph_sd, size=days)
        if option == 2 and temp_sd > 0:
            temp_vals += np.random.normal(0.0, temp_sd, size=days)
    elif option in (3, 4):
        if uploaded_df is None or uploaded_df.empty:
            raise ValueError("Er is geen geldige CSV geüpload.")
        # Ensure the CSV covers the entire simulation horizon
        uploaded_df = uploaded_df.sort_values('day')
        # Interpolate to daily values between 0 and days-1
        days_array = np.arange(days)
        pH_interp = np.interp(days_array, uploaded_df['day'], uploaded_df['pH'])
        temp_interp = np.interp(days_array, uploaded_df['day'], uploaded_df['temp'])
        if option == 4:
            pH_interp += np.random.normal(0.0, ph_sd, size=days)
            temp_interp += np.random.normal(0.0, temp_sd, size=days)
        pH_vals = pH_interp
        temp_vals = temp_interp
    else:
        raise ValueError("Ongeldige optie voor pH/temperatuur profiel.")
    # Extend to length days + 1 by repeating the last value.  This ensures
    # compatibility with time grids that include both the start (t=0) and
    # the end (t=days) points.
    pH_vals_full = np.concatenate([pH_vals, [pH_vals[-1]]])
    temp_vals_full = np.concatenate([temp_vals, [temp_vals[-1]]])
    return pH_vals_full, temp_vals_full


def run_simulation(days: int, species: str, vol_per_day: float,
                   tot_n_per_l: float, frac_tan: float, frac_urea: float,
                   urea_k_base: float, org_k_base: float,
                   ph_vals: np.ndarray, temp_vals: np.ndarray,
                   daily_ammonia_loss_g_N: float) -> pd.DataFrame:
    """
    Integrate the ODE system for the manure pit.

    Returns a DataFrame with daily values of volume, TAN, urea and organic N
    concentrations and total masses.
    """
    n = days

    # Convert g NH3/day to g N/day (NH3 molar mass 17; N mass 14)
    # daily_ammonia_loss_g_N is assumed already in g N/day

    # Precompute inputs per day (g N/day)
    input_tan = tot_n_per_l * frac_tan * vol_per_day
    input_urea = tot_n_per_l * frac_urea * vol_per_day
    input_org = tot_n_per_l * (1.0 - frac_tan - frac_urea) * vol_per_day

    # Precompute arrays of rate constants per day
    # Species-specific optimum pH for urease
    if species == 'Melkvee':
        ph_opt_urea = 7.5
        ph_opt_org = 7.5
    elif species == 'Varkens':
        ph_opt_urea = 7.0
        ph_opt_org = 7.0
    else:
        ph_opt_urea = 7.5
        ph_opt_org = 7.5

    # Compute daily k values accounting for pH and temperature
    k_urea_daily = np.empty(n, dtype=float)
    k_org_daily = np.empty(n, dtype=float)
    for i in range(n):
        pH_i = ph_vals[i]
        T_i = temp_vals[i]
        pH_factor_i = ph_factor(pH_i, ph_opt_urea)
        temp_factor_i = q10_temperature_factor(T_i)
        k_urea_daily[i] = urea_k_base * pH_factor_i * temp_factor_i
        # For mineralisation we assume same pH optimum
        pH_factor_org = ph_factor(pH_i, ph_opt_org)
        k_org_daily[i] = org_k_base * pH_factor_org * temp_factor_i

    # Define ODE
    def derivatives(t, y):
        # y = [M_urea, M_org, M_tan, V]
        idx = int(np.floor(t))
        if idx >= n:
            idx = n - 1
        du = input_urea - k_urea_daily[idx] * y[0]
        dorg = input_org - k_org_daily[idx] * y[1]
        # Ammonia loss limited by available TAN
        loss = min(y[2], daily_ammonia_loss_g_N)
        dtan = input_tan + k_urea_daily[idx] * y[0] + k_org_daily[idx] * y[1] - loss
        dV = vol_per_day
        return [du, dorg, dtan, dV]

    # Initial conditions: pit empty
    y0 = [0.0, 0.0, 0.0, 0.0]
    t_span = (0, float(days))
    t_eval = np.arange(0, days + 1)
    sol = solve_ivp(derivatives, t_span, y0, method='RK45', t_eval=t_eval, max_step=1.0)
    # Extract results
    M_urea = sol.y[0]
    M_org = sol.y[1]
    M_tan = sol.y[2]
    volume = sol.y[3]

    # Concentrations (g N/kg slurry, assume density ≈1 kg/L)
    concentration_urea = np.divide(M_urea, volume, out=np.zeros_like(M_urea), where=volume>0)
    concentration_org = np.divide(M_org, volume, out=np.zeros_like(M_org), where=volume>0)
    concentration_tan = np.divide(M_tan, volume, out=np.zeros_like(M_tan), where=volume>0)

    df = pd.DataFrame({
        'dag': t_eval,
        'volume_L': volume,
        'ureum_tot_gN': M_urea,
        'orgN_tot_gN': M_org,
        'tan_tot_gN': M_tan,
        'ureum_conc_gN_per_L': concentration_urea,
        'orgN_conc_gN_per_L': concentration_org,
        'tan_conc_gN_per_L': concentration_tan,
        'pH': ph_vals[:len(t_eval)],
        'temp_C': temp_vals[:len(t_eval)],
    })
    return df


# -----------------------------------------------------------------------------
# Sidebar: user inputs
# -----------------------------------------------------------------------------

with st.sidebar:
    st.header("Invoerparameters")
    species = st.selectbox("Selecteer diersoort", ['Melkvee', 'Varkens', 'Kalveren'])
    # Default values depending on species
    if species == 'Melkvee':
        default_vol = 60.0  # L/day per dier【237683531283618†L90-L131】
        default_tot_n = 2.41  # g N/L【759642479395247†L630-L671】
        default_frac_tan = 1.17 / 2.41  # ≈0.49 TAN【759642479395247†L1033-L1056】
        default_frac_urea = 0.30  # assumption: ~30% of total N as urea
        default_urea_k = 0.3  # day−1
        default_org_k = 0.03  # day−1 (slower mineralisation)
    elif species == 'Varkens':
        default_vol = 7.5  # L/day per dier【944241306965213†L95-L101】
        default_tot_n = 4.23  # g N/L【759642479395247†L630-L671】
        default_frac_tan = 2.95 / 4.23  # ≈0.70 TAN【759642479395247†L1033-L1056】
        default_frac_urea = 0.16  # assumption: ~16% urea
        default_urea_k = 0.5  # day−1 (higher urease activity)
        default_org_k = 0.04  # day−1
    else:
        default_vol = 30.0  # L/day assumption
        default_tot_n = 1.5
        default_frac_tan = 0.35
        default_frac_urea = 0.30
        default_urea_k = 0.3
        default_org_k = 0.02

    vol_per_day = st.slider(
        "Dagelijkse mestproductie (L/dag)", min_value=1.0, max_value=200.0,
        value=float(default_vol), step=0.5)
    tot_n_per_l = st.slider(
        "Totale N-concentratie (g N/L)", min_value=0.1, max_value=10.0,
        value=float(default_tot_n), step=0.1)
    frac_tan = st.slider(
        "Fractie TAN (NH₄-N) van totale N", min_value=0.0, max_value=1.0,
        value=float(default_frac_tan), step=0.01)
    frac_urea = st.slider(
        "Fractie ureum van totale N", min_value=0.0, max_value=1.0,
        value=float(default_frac_urea), step=0.01)
    # Ensure sum of fractions ≤ 1
    if frac_tan + frac_urea > 1.0:
        st.warning("De som van TAN en ureum fracties mag niet groter zijn dan 1.")
    # Kinetic parameters
    urea_k_base = st.slider(
        "Basisreactiesnelheid ureumhydrolyse k₁ (d⁻¹)", min_value=0.0, max_value=2.0,
        value=float(default_urea_k), step=0.01)
    org_k_base = st.slider(
        "Basisreactiesnelheid mineralisatie k₂ (d⁻¹)", min_value=0.0, max_value=0.5,
        value=float(default_org_k), step=0.005)
    # Ammonia losses
    daily_ammonia_loss_gnh3 = st.number_input(
        "Dagelijkse ammoniakverlies (g NH₃/dag)", min_value=0.0, value=0.0, step=0.1)
    # Convert to g N/day
    daily_loss_g_N = daily_ammonia_loss_gnh3 * (14.0 / 17.0)
    # Simulation length
    days = st.slider("Simulatieduur (dagen)", min_value=1, max_value=365, value=200)
    # pH/temperature input options
    st.markdown("### pH en temperatuur profiel")
    ph_temp_option = st.selectbox(
        "Kies manier van invoer", (
            "1: constante pH & temperatuur",
            "2: constante waarden met standaardafwijking",
            "3: CSV-bestand uploaden",
            "4: CSV-bestand met extra ruis"
        ))
    option_idx = int(ph_temp_option.split(':')[0])
    ph_const = st.number_input("pH (gemiddeld)", min_value=4.0, max_value=10.0, value=7.0, step=0.1)
    temp_const = st.number_input("Temperatuur (°C, gemiddeld)", min_value=0.0, max_value=40.0, value=20.0, step=0.5)
    ph_sd = 0.0
    temp_sd = 0.0
    uploaded_df = None
    if option_idx == 2:
        ph_sd = st.number_input("Standaardafwijking pH", min_value=0.0, max_value=2.0, value=0.1, step=0.05)
        temp_sd = st.number_input("Standaardafwijking temperatuur", min_value=0.0, max_value=10.0, value=0.5, step=0.1)
    elif option_idx in (3, 4):
        uploaded_file = st.file_uploader("Upload CSV met kolommen: dag, pH, temp", type=['csv'])
        if uploaded_file is not None:
            uploaded_df = pd.read_csv(uploaded_file)
        if option_idx == 4:
            ph_sd = st.number_input("Standaardafwijking pH", min_value=0.0, max_value=2.0, value=0.1, step=0.05)
            temp_sd = st.number_input("Standaardafwijking temperatuur", min_value=0.0, max_value=10.0, value=0.5, step=0.1)

# -----------------------------------------------------------------------------
# Run simulation after user input
# -----------------------------------------------------------------------------

if st.button("Start simulatie"):
    try:
        ph_vals, temp_vals = build_ph_temp_profile(option_idx, days, ph_const, temp_const,
                                                   ph_sd, temp_sd, uploaded_df)
        df_results = run_simulation(
            days=days,
            species=species,
            vol_per_day=vol_per_day,
            tot_n_per_l=tot_n_per_l,
            frac_tan=frac_tan,
            frac_urea=frac_urea,
            urea_k_base=urea_k_base,
            org_k_base=org_k_base,
            ph_vals=ph_vals,
            temp_vals=temp_vals,
            daily_ammonia_loss_g_N=daily_loss_g_N,
        )
        # Display input parameters
        st.subheader("Invoer overzicht")
        input_data = {
            'Diersoort': species,
            'Simulatieduur (dagen)': days,
            'Dagelijks volume (L)': vol_per_day,
            'Totale N (g/L)': tot_n_per_l,
            'Fractie TAN': frac_tan,
            'Fractie Ureum': frac_urea,
            'Basis k₁ (urease) (d⁻¹)': urea_k_base,
            'Basis k₂ (mineralisatie) (d⁻¹)': org_k_base,
            'Ammoniakverlies (g NH₃/d)': daily_ammonia_loss_gnh3,
            'pH optie': ph_temp_option,
        }
        st.table(pd.DataFrame([input_data]).T.rename(columns={0: 'Waarde'}))

        # Plots
        st.subheader("Resultaten")
        # Volume plot
        st.line_chart(df_results[['dag', 'volume_L']].set_index('dag'))
        # Concentrations plot
        conc_chart = df_results[['dag', 'ureum_conc_gN_per_L', 'orgN_conc_gN_per_L', 'tan_conc_gN_per_L']].set_index('dag')
        st.line_chart(conc_chart.rename(columns={
            'ureum_conc_gN_per_L': 'Ureum (g N/kg)',
            'orgN_conc_gN_per_L': 'Organisch N (g N/kg)',
            'tan_conc_gN_per_L': 'TAN (g N/kg)',
        }))
        # Total masses plot
        tot_chart = df_results[['dag', 'ureum_tot_gN', 'orgN_tot_gN', 'tan_tot_gN']].set_index('dag')
        st.line_chart(tot_chart.rename(columns={
            'ureum_tot_gN': 'Ureum totaal (g N)',
            'orgN_tot_gN': 'Organisch N totaal (g N)',
            'tan_tot_gN': 'TAN totaal (g N)',
        }))
        # Optionally show pH and temperature profiles
        with st.expander("pH en temperatuur over tijd"):
            pt_df = pd.DataFrame({'dag': np.arange(days), 'pH': ph_vals, 'temp °C': temp_vals})
            st.line_chart(pt_df.set_index('dag'))
    except Exception as e:
        st.error(f"Fout tijdens simulatie: {e}")