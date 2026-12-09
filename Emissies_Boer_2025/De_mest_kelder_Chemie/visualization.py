"""
Visualisatie Module voor Mestkelder Fed-batch Reactor Model

Deze module bevat alle visualisatie functies voor:
- Concentratie grafieken (TAN, Ureum, Organische N)
- Volume ontwikkeling
- Totale hoeveelheden
- Omgevingsparameters (pH, temperatuur)
- Reactiesnelheden
"""

import plotly.graph_objects as go
import plotly.express as px
from plotly.subplots import make_subplots
import pandas as pd
import numpy as np
import streamlit as st

def create_volume_plot(results):
    """
    Maak een grafiek van het mestvolume over tijd.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
        
    Returns:
    --------
    plotly.graph_objects.Figure
        Volume grafiek
    """
    fig = go.Figure()
    
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['volume'],
        mode='lines',
        name='Mestvolume',
        line=dict(color='#1f77b4', width=3),
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Volume: %{y:.0f} L<extra></extra>'
    ))
    
    fig.update_layout(
        title={
            'text': '📊 Mestkelder Volume Ontwikkeling',
            'x': 0.5,
            'xanchor': 'center',
            'font': {'size': 18, 'color': '#1f77b4'}
        },
        xaxis_title='Tijd (dagen)',
        yaxis_title='Volume (L)',
        template='plotly_white',
        hovermode='x unified',
        showlegend=False,
        height=400
    )
    
    # Voeg grid toe
    fig.update_xaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    fig.update_yaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    return fig

def create_concentration_plots(results):
    """
    Maak subplots voor concentraties van TAN, Ureum en Organische N.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
        
    Returns:
    --------
    plotly.graph_objects.Figure
        Concentratie subplots
    """
    fig = make_subplots(
        rows=3, cols=1,
        subplot_titles=('TAN Concentratie', 'Ureum Concentratie', 'Organische N Concentratie'),
        vertical_spacing=0.08,
        specs=[[{"secondary_y": False}],
               [{"secondary_y": False}],
               [{"secondary_y": False}]]
    )
    
    # TAN concentratie
    fig.add_trace(
        go.Scatter(
            x=results['time'],
            y=results['tan_concentration'],
            mode='lines',
            name='TAN',
            line=dict(color='#2ca02c', width=3),
            hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                         'TAN: %{y:.2f} g N/kg<extra></extra>'
        ),
        row=1, col=1
    )
    
    # Ureum concentratie
    fig.add_trace(
        go.Scatter(
            x=results['time'],
            y=results['urea_concentration'],
            mode='lines',
            name='Ureum',
            line=dict(color='#ff7f0e', width=3),
            hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                         'Ureum: %{y:.2f} g N/kg<extra></extra>'
        ),
        row=2, col=1
    )
    
    # Organische N concentratie
    fig.add_trace(
        go.Scatter(
            x=results['time'],
            y=results['organic_n_concentration'],
            mode='lines',
            name='Organische N',
            line=dict(color='#d62728', width=3),
            hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                         'Organische N: %{y:.2f} g N/kg<extra></extra>'
        ),
        row=3, col=1
    )
    
    # Update layout
    fig.update_layout(
        title={
            'text': '🧪 Stikstof Concentraties in Mestkelder',
            'x': 0.5,
            'xanchor': 'center',
            'font': {'size': 18, 'color': '#1f77b4'}
        },
        template='plotly_white',
        hovermode='x unified',
        showlegend=False,
        height=800
    )
    
    # Update x-axes
    fig.update_xaxes(title_text="Tijd (dagen)", row=3, col=1)
    fig.update_xaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    # Update y-axes
    fig.update_yaxes(title_text="TAN (g N/kg)", row=1, col=1)
    fig.update_yaxes(title_text="Ureum (g N/kg)", row=2, col=1)
    fig.update_yaxes(title_text="Organische N (g N/kg)", row=3, col=1)
    fig.update_yaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    return fig

def create_total_amounts_plot(results):
    """
    Maak een grafiek van totale hoeveelheden stikstof in de mestkelder.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
        
    Returns:
    --------
    plotly.graph_objects.Figure
        Totale hoeveelheden grafiek
    """
    fig = go.Figure()
    
    # TAN totaal
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_tan'],
        mode='lines',
        name='Totale TAN',
        line=dict(color='#2ca02c', width=3),
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Totale TAN: %{y:.1f} kg N<extra></extra>'
    ))
    
    # Ureum totaal
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_urea'],
        mode='lines',
        name='Totale Ureum',
        line=dict(color='#ff7f0e', width=3),
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Totale Ureum: %{y:.1f} kg N<extra></extra>'
    ))
    
    # Organische N totaal
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['total_organic_n'],
        mode='lines',
        name='Totale Organische N',
        line=dict(color='#d62728', width=3),
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Totale Organische N: %{y:.1f} kg N<extra></extra>'
    ))
    
    fig.update_layout(
        title={
            'text': '⚖️ Totale Stikstof Hoeveelheden in Mestkelder',
            'x': 0.5,
            'xanchor': 'center',
            'font': {'size': 18, 'color': '#1f77b4'}
        },
        xaxis_title='Tijd (dagen)',
        yaxis_title='Totale hoeveelheid (kg N)',
        template='plotly_white',
        hovermode='x unified',
        height=500,
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="right",
            x=1
        )
    )
    
    # Voeg grid toe
    fig.update_xaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    fig.update_yaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    return fig

def create_environmental_parameters_plot(results):
    """
    Maak een grafiek van pH en temperatuur over tijd.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
        
    Returns:
    --------
    plotly.graph_objects.Figure
        Omgevingsparameters grafiek
    """
    fig = make_subplots(
        rows=2, cols=1,
        subplot_titles=('pH Profiel', 'Temperatuur Profiel'),
        vertical_spacing=0.15,
        specs=[[{"secondary_y": False}],
               [{"secondary_y": False}]]
    )
    
    # pH
    fig.add_trace(
        go.Scatter(
            x=results['time'],
            y=results['ph'],
            mode='lines',
            name='pH',
            line=dict(color='#9467bd', width=3),
            hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                         'pH: %{y:.2f}<extra></extra>'
        ),
        row=1, col=1
    )
    
    # Temperatuur
    fig.add_trace(
        go.Scatter(
            x=results['time'],
            y=results['temperature'],
            mode='lines',
            name='Temperatuur',
            line=dict(color='#e377c2', width=3),
            hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                         'Temperatuur: %{y:.1f}°C<extra></extra>'
        ),
        row=2, col=1
    )
    
    # Update layout
    fig.update_layout(
        title={
            'text': '🌡️ Omgevingsparameters',
            'x': 0.5,
            'xanchor': 'center',
            'font': {'size': 18, 'color': '#1f77b4'}
        },
        template='plotly_white',
        hovermode='x unified',
        showlegend=False,
        height=600
    )
    
    # Update x-axes
    fig.update_xaxes(title_text="Tijd (dagen)", row=2, col=1)
    fig.update_xaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    # Update y-axes
    fig.update_yaxes(title_text="pH", row=1, col=1)
    fig.update_yaxes(title_text="Temperatuur (°C)", row=2, col=1)
    fig.update_yaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    return fig

def create_reaction_rates_plot(results):
    """
    Maak een grafiek van reactiesnelheden over tijd.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
        
    Returns:
    --------
    plotly.graph_objects.Figure
        Reactiesnelheden grafiek
    """
    fig = go.Figure()
    
    # Urease reactiesnelheid
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['urease_rates'],
        mode='lines',
        name='Urease Activiteit',
        line=dict(color='#17becf', width=3),
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Urease: %{y:.2f} mmol/kg/min<extra></extra>'
    ))
    
    # Mineralisatie snelheid
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['mineralization_rates'] * 1000,  # Conversie naar mg/kg/dag
        mode='lines',
        name='Mineralisatie',
        line=dict(color='#bcbd22', width=3),
        yaxis='y2',
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Mineralisatie: %{y:.2f} mg N/kg/dag<extra></extra>'
    ))
    
    # Emissie snelheid
    fig.add_trace(go.Scatter(
        x=results['time'],
        y=results['emission_rates'],
        mode='lines',
        name='NH₃ Emissie',
        line=dict(color='#ff9999', width=3),
        yaxis='y3',
        hovertemplate='<b>Dag %{x:.1f}</b><br>' +
                     'Emissie: %{y:.2f} g N/dag<extra></extra>'
    ))
    
    # Maak layout met meerdere y-assen
    fig.update_layout(
        title={
            'text': '⚡ Biochemische Reactiesnelheden',
            'x': 0.5,
            'xanchor': 'center',
            'font': {'size': 18, 'color': '#1f77b4'}
        },
        xaxis_title='Tijd (dagen)',
        template='plotly_white',
        hovermode='x unified',
        height=500,
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="right",
            x=1
        ),
        yaxis=dict(
            title="Urease (mmol/kg/min)",
            side="left",
            color='#17becf'
        ),
        yaxis2=dict(
            title="Mineralisatie (mg N/kg/dag)",
            side="right",
            overlaying="y",
            color='#bcbd22'
        ),
        yaxis3=dict(
            title="Emissie (g N/dag)",
            side="right",
            overlaying="y",
            position=0.95,
            color='#ff9999'
        )
    )
    
    # Voeg grid toe
    fig.update_xaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    fig.update_yaxes(showgrid=True, gridwidth=1, gridcolor='lightgray')
    
    return fig

def create_summary_metrics(results, params):
    """
    Maak samenvatting metrics voor de simulatie.
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
    params : dict
        Simulatie parameters
        
    Returns:
    --------
    dict
        Samenvatting metrics
    """
    metrics = {}
    
    # Basis metrics
    metrics['final_volume'] = results['volume'][-1]
    metrics['final_tan_conc'] = results['tan_concentration'][-1]
    metrics['final_urea_conc'] = results['urea_concentration'][-1]
    metrics['final_organic_n_conc'] = results['organic_n_concentration'][-1]
    
    # Totale hoeveelheden
    metrics['final_total_tan'] = results['total_tan'][-1]
    metrics['final_total_urea'] = results['total_urea'][-1]
    metrics['final_total_organic_n'] = results['total_organic_n'][-1]
    
    # Gemiddelde waarden
    metrics['avg_ph'] = np.mean(results['ph'])
    metrics['avg_temperature'] = np.mean(results['temperature'])
    
    # Conversie efficiënties
    initial_urea_total = params['aantal_dieren'] * params['dagelijkse_productie'] * params['ureum_input'] * len(results['time']) / 1000  # kg N
    initial_organic_n_total = params['aantal_dieren'] * params['dagelijkse_productie'] * params['organic_n_input'] * len(results['time']) / 1000  # kg N
    
    if initial_urea_total > 0:
        metrics['urea_conversion_efficiency'] = (1 - metrics['final_total_urea'] / initial_urea_total) * 100
    else:
        metrics['urea_conversion_efficiency'] = 0
    
    if initial_organic_n_total > 0:
        metrics['organic_n_conversion_efficiency'] = (1 - metrics['final_total_organic_n'] / initial_organic_n_total) * 100
    else:
        metrics['organic_n_conversion_efficiency'] = 0
    
    # Totale stikstof balans
    metrics['total_n_input'] = (params['tan_input'] + params['ureum_input'] + params['organic_n_input']) * params['aantal_dieren'] * params['dagelijkse_productie'] * len(results['time']) / 1000  # kg N
    metrics['total_n_final'] = metrics['final_total_tan'] + metrics['final_total_urea'] + metrics['final_total_organic_n']
    
    # Geschatte totale emissie
    if 'emission_rates' in results:
        dt = np.diff(results['time'])
        if len(dt) > 0:
            avg_dt = np.mean(dt)
            metrics['total_emission'] = np.sum(results['emission_rates'][:-1] * dt) * 14.0 / 17.0  # Conversie NH3 naar N
        else:
            metrics['total_emission'] = 0
    else:
        metrics['total_emission'] = 0
    
    return metrics

def display_summary_metrics(metrics, animal_type):
    """
    Toon samenvatting metrics in Streamlit.
    
    Parameters:
    -----------
    metrics : dict
        Samenvatting metrics
    animal_type : str
        Type dier
    """
    st.markdown('<h3 class="section-header">📈 Simulatie Samenvatting</h3>', unsafe_allow_html=True)
    
    # Eindwaarden
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.markdown('<div class="metric-container">', unsafe_allow_html=True)
        st.markdown(f'<p class="metric-value">{metrics["final_volume"]:.0f}</p>', unsafe_allow_html=True)
        st.markdown('<p class="metric-label">Eindvolume (L)</p>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col2:
        st.markdown('<div class="metric-container">', unsafe_allow_html=True)
        st.markdown(f'<p class="metric-value">{metrics["final_tan_conc"]:.2f}</p>', unsafe_allow_html=True)
        st.markdown('<p class="metric-label">Eind TAN (g N/kg)</p>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col3:
        st.markdown('<div class="metric-container">', unsafe_allow_html=True)
        st.markdown(f'<p class="metric-value">{metrics["final_total_tan"]:.1f}</p>', unsafe_allow_html=True)
        st.markdown('<p class="metric-label">Totale TAN (kg N)</p>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col4:
        st.markdown('<div class="metric-container">', unsafe_allow_html=True)
        st.markdown(f'<p class="metric-value">{metrics["urea_conversion_efficiency"]:.1f}%</p>', unsafe_allow_html=True)
        st.markdown('<p class="metric-label">Ureum Conversie</p>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    # Stikstof balans tabel
    st.markdown("### 🔬 Stikstof Balans")
    
    balance_data = [
        ["Totale N input", f"{metrics['total_n_input']:.1f}", "kg N"],
        ["Finale TAN", f"{metrics['final_total_tan']:.1f}", "kg N"],
        ["Finale Ureum", f"{metrics['final_total_urea']:.1f}", "kg N"],
        ["Finale Organische N", f"{metrics['final_total_organic_n']:.1f}", "kg N"],
        ["Totaal finaal N", f"{metrics['total_n_final']:.1f}", "kg N"],
        ["Geschatte emissie", f"{metrics['total_emission']:.1f}", "kg N"],
        ["N balans verschil", f"{metrics['total_n_input'] - metrics['total_n_final'] - metrics['total_emission']:.1f}", "kg N"]
    ]
    
    balance_df = pd.DataFrame(balance_data, columns=["Component", "Waarde", "Eenheid"])
    st.dataframe(balance_df, use_container_width=True, hide_index=True)

def create_export_data(results, params, metrics):
    """
    Maak data voor export naar CSV (compatibel met Model 2).
    
    Parameters:
    -----------
    results : dict
        Simulatie resultaten
    params : dict
        Simulatie parameters
    metrics : dict
        Samenvatting metrics
        
    Returns:
    --------
    pd.DataFrame
        Export data
    """
    export_df = pd.DataFrame({
        'Dag': results['time'],
        'TAN_g_N_per_kg': results['tan_concentration'],
        'Ureum_g_N_per_kg': results['urea_concentration'],
        'Organische_N_g_N_per_kg': results['organic_n_concentration'],
        'Volume_L': results['volume'],
        'Totale_TAN_kg_N': results['total_tan'],
        'Totale_Ureum_kg_N': results['total_urea'],
        'Totale_Organische_N_kg_N': results['total_organic_n'],
        'pH': results['ph'],
        'Temperatuur_C': results['temperature']
    })
    
    # Voeg reactiesnelheden toe als beschikbaar
    if 'urease_rates' in results:
        export_df['Urease_Rate_mmol_kg_min'] = results['urease_rates']
    if 'mineralization_rates' in results:
        export_df['Mineralisatie_Rate_g_N_kg_dag'] = results['mineralization_rates']
    if 'emission_rates' in results:
        export_df['Emissie_Rate_g_N_dag'] = results['emission_rates']
    
    return export_df

