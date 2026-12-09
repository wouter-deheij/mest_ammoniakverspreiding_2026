#!/usr/bin/env python3
"""
Ammoniakemissie Calculator voor Varkensmest op Akkerbouwland - VERSIE 2.2
Gebaseerd op wetenschappelijk onderzoek en Nederlandse data
NIEUW: Nitraatrichtlijn compliance - maximale mestgift berekening
Alle bestaande functionaliteit behouden

Auteur: Manus AI
Datum: September 2025
Versie: 2.2
"""

import streamlit as st
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots

# Configuratie van de pagina
st.set_page_config(
    page_title="Ammoniakemissie Calculator v2.2",
    page_icon="🐷",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Constanten
NH3_CONVERSION = 17/14  # NH3-N naar NH3 conversie

# Data definities - UITGEBREID MET TOTAAL-N
MESTTYPEN = {
    'Onbewerkte varkensdrijfmest': {
        'tan_gemiddeld': 5.0,
        'tan_std': 1.0,
        'totaal_n_gemiddeld': 7.0,
        'totaal_n_std': 1.0,
        'organische_n_gemiddeld': 2.0,
        'organische_n_std': 0.5,
        'tan_ratio': 0.71,  # TAN/Totaal-N
        'beschrijving': 'Verse drijfmest direct uit de stal',
        'kleur': '#ff9999'
    },
    'Digestaat (vloeistoffractie)': {
        'tan_gemiddeld': 6.0,
        'tan_std': 1.2,
        'totaal_n_gemiddeld': 8.0,
        'totaal_n_std': 1.0,
        'organische_n_gemiddeld': 2.0,
        'organische_n_std': 0.8,
        'tan_ratio': 0.75,
        'beschrijving': 'Vloeibare fractie na vergisting',
        'kleur': '#99ccff'
    },
    'Dunne fractie (gescheiden)': {
        'tan_gemiddeld': 6.5,
        'tan_std': 1.3,
        'totaal_n_gemiddeld': 9.0,
        'totaal_n_std': 1.0,
        'organische_n_gemiddeld': 2.5,
        'organische_n_std': 0.7,
        'tan_ratio': 0.72,
        'beschrijving': 'Vloeibare fractie na mechanische scheiding',
        'kleur': '#99ffcc'
    },
    'Dikke fractie (gescheiden)': {
        'tan_gemiddeld': 2.0,
        'tan_std': 0.8,
        'totaal_n_gemiddeld': 11.5,
        'totaal_n_std': 3.5,
        'organische_n_gemiddeld': 9.5,
        'organische_n_std': 3.0,
        'tan_ratio': 0.17,
        'beschrijving': 'Vaste fractie na mechanische scheiding',
        'kleur': '#ffcc99'
    }
}

TOEDIENINGSMETHODEN = {
    'Bovengronds (breedwerpig)': {
        'ef_gemiddeld': 65,
        'ef_std': 20,
        'beschrijving': 'Traditionele bovengrondse verspreiding',
        'kleur': '#ff6b6b'
    },
    'Direct inwerken (<2 uur)': {
        'ef_gemiddeld': 20,
        'ef_std': 12,
        'beschrijving': 'Mest wordt binnen 2 uur ondergewerkt',
        'kleur': '#4ecdc4'
    },
    'Zodebemester/sleufkouter': {
        'ef_gemiddeld': 15,
        'ef_std': 8,
        'beschrijving': 'Emissiearme toediening in de zode',
        'kleur': '#45b7d1'
    },
    'Injectie/volledig bedekken': {
        'ef_gemiddeld': 4,
        'ef_std': 3,
        'beschrijving': 'Mest wordt direct in de bodem geïnjecteerd',
        'kleur': '#96ceb4'
    }
}

def monte_carlo_simulatie(n_simulaties, tan_gem, tan_std, totaal_n_gem, totaal_n_std,
                         ef_gem, ef_std, mestgift, hectares_totaal, hectares_varkens):
    """
    Voer Monte Carlo simulatie uit voor ammoniakemissie berekening
    NIEUW: Inclusief totaal-N berekeningen
    """
    # Genereer random samples
    tan_samples = np.random.normal(tan_gem, tan_std, n_simulaties)
    totaal_n_samples = np.random.normal(totaal_n_gem, totaal_n_std, n_simulaties)
    ef_samples = np.random.normal(ef_gem, ef_std, n_simulaties)
    
    # Zorg dat waarden realistisch blijven
    tan_samples = np.clip(tan_samples, 0.5, 15)
    totaal_n_samples = np.clip(totaal_n_samples, 1.0, 20)
    ef_samples = np.clip(ef_samples, 0, 100)
    
    # Zorg dat TAN niet hoger is dan totaal-N
    tan_samples = np.minimum(tan_samples, totaal_n_samples * 0.9)
    
    # Bereken organische N
    organische_n_samples = totaal_n_samples - tan_samples
    
    # Bereken emissies per hectare
    tan_per_ha = tan_samples * mestgift
    totaal_n_per_ha = totaal_n_samples * mestgift
    organische_n_per_ha = organische_n_samples * mestgift
    
    nh3_n_per_ha = tan_per_ha * (ef_samples / 100)
    nh3_per_ha = nh3_n_per_ha * NH3_CONVERSION
    
    # Bereken totale emissies
    emissie_totaal = nh3_per_ha * hectares_totaal
    emissie_varkens = nh3_per_ha * hectares_varkens
    
    return {
        'nh3_per_ha': nh3_per_ha,
        'emissie_totaal': emissie_totaal,
        'emissie_varkens': emissie_varkens,
        'tan_samples': tan_samples,
        'totaal_n_samples': totaal_n_samples,
        'organische_n_samples': organische_n_samples,
        'ef_samples': ef_samples,
        'tan_per_ha': tan_per_ha,
        'totaal_n_per_ha': totaal_n_per_ha,
        'organische_n_per_ha': organische_n_per_ha,
        'nh3_n_per_ha': nh3_n_per_ha  # Toegevoegd voor N-balans
    }

def bereken_statistieken(data):
    """Bereken statistieken voor de resultaten"""
    return {
        'gemiddeld': np.mean(data),
        'mediaan': np.median(data),
        'std': np.std(data),
        'p10': np.percentile(data, 10),
        'p25': np.percentile(data, 25),
        'p75': np.percentile(data, 75),
        'p90': np.percentile(data, 90),
        'min': np.min(data),
        'max': np.max(data)
    }

def bereken_max_mestgift(max_n_toediening, totaal_n_gehalte):
    """NIEUW: Bereken maximale mestgift op basis van Nitraatrichtlijn"""
    return max_n_toediening / totaal_n_gehalte

def maak_nitraatrichtlijn_tabel(mesttypen_data, max_n_toediening):
    """NIEUW: Maak tabel voor Nitraatrichtlijn compliance"""
    tabel_data = []
    
    for mesttype, data in mesttypen_data.items():
        totaal_n = data['totaal_n_gemiddeld']
        tan = data['tan_gemiddeld']
        organische_n = data['organische_n_gemiddeld']
        
        max_mestgift = bereken_max_mestgift(max_n_toediening, totaal_n)
        tan_toediening = tan * max_mestgift
        org_n_toediening = organische_n * max_mestgift
        
        tabel_data.append({
            'Mesttype': mesttype,
            'TKN (kg N/m³)': f"{totaal_n:.1f}",
            'TAN (kg N/m³)': f"{tan:.1f}",
            'Org-N (kg N/m³)': f"{organische_n:.1f}",
            'Max. m³/ha': f"{max_mestgift:.1f}",
            'TAN-toediening (kg N/ha)': f"{tan_toediening:.0f}",
            'Org-N toediening (kg N/ha)': f"{org_n_toediening:.0f}"
        })
    
    return pd.DataFrame(tabel_data)

def maak_histogram(data, titel, x_label, kleur):
    """Maak histogram met statistieken"""
    fig = go.Figure()
    
    fig.add_trace(go.Histogram(
        x=data,
        nbinsx=50,
        name='Frequentie',
        marker_color=kleur,
        opacity=0.7
    ))
    
    # Voeg gemiddelde en mediaan toe
    fig.add_vline(x=np.mean(data), line_dash="dash", line_color="red", 
                  annotation_text=f"Gemiddeld: {np.mean(data):.1f}")
    fig.add_vline(x=np.median(data), line_dash="dash", line_color="blue", 
                  annotation_text=f"Mediaan: {np.median(data):.1f}")
    
    fig.update_layout(
        title=titel,
        xaxis_title=x_label,
        yaxis_title="Frequentie",
        showlegend=False
    )
    
    return fig

def maak_vergelijkingsgrafiek(resultaten_dict):
    """Maak vergelijkingsgrafiek voor verschillende methoden"""
    methoden = list(resultaten_dict.keys())
    gemiddeldes = [np.mean(resultaten_dict[m]['nh3_per_ha']) for m in methoden]
    p10s = [np.percentile(resultaten_dict[m]['nh3_per_ha'], 10) for m in methoden]
    p90s = [np.percentile(resultaten_dict[m]['nh3_per_ha'], 90) for m in methoden]
    
    fig = go.Figure()
    
    for i, methode in enumerate(methoden):
        kleur = TOEDIENINGSMETHODEN[methode]['kleur']
        fig.add_trace(go.Bar(
            name=methode,
            x=[methode],
            y=[gemiddeldes[i]],
            error_y=dict(
                type='data',
                symmetric=False,
                array=[p90s[i] - gemiddeldes[i]],
                arrayminus=[gemiddeldes[i] - p10s[i]]
            ),
            marker_color=kleur,
            opacity=0.8
        ))
    
    fig.update_layout(
        title="Vergelijking NH₃-emissie per Toedieningsmethode",
        xaxis_title="Toedieningsmethode",
        yaxis_title="NH₃-emissie (kg/ha)",
        showlegend=False
    )
    
    return fig

def maak_n_balans_grafiek(resultaten, methode_naam):
    """AANGEPAST: Maak N-balans grafiek per specifieke toedieningsmethode"""
    fig = make_subplots(
        rows=1, cols=2,
        subplot_titles=('N-Toediening per hectare', f'N-Verlies via NH₃-emissie - {methode_naam}'),
        specs=[[{"secondary_y": False}, {"secondary_y": False}]]
    )
    
    # Totaal-N toediening
    fig.add_trace(
        go.Histogram(x=resultaten['totaal_n_per_ha'], name='Totaal-N', 
                    marker_color='lightblue', opacity=0.7),
        row=1, col=1
    )
    
    # TAN toediening
    fig.add_trace(
        go.Histogram(x=resultaten['tan_per_ha'], name='TAN', 
                    marker_color='orange', opacity=0.7),
        row=1, col=1
    )
    
    # NH₃-N verlies (SPECIFIEK VOOR DEZE TOEDIENINGSMETHODE)
    fig.add_trace(
        go.Histogram(x=resultaten['nh3_n_per_ha'], name='NH₃-N verlies', 
                    marker_color='red', opacity=0.7),
        row=1, col=2
    )
    
    fig.update_layout(
        title=f"Stikstofbalans per hectare - {methode_naam}",
        showlegend=True
    )
    
    fig.update_xaxes(title_text="kg N/ha", row=1, col=1)
    fig.update_xaxes(title_text="kg N/ha", row=1, col=2)
    fig.update_yaxes(title_text="Frequentie", row=1, col=1)
    fig.update_yaxes(title_text="Frequentie", row=1, col=2)
    
    return fig

def maak_algemene_n_toediening_grafiek(resultaten_dict):
    """NIEUW: Algemene N-toediening grafiek (onafhankelijk van toedieningsmethode)"""
    # Gebruik de eerste methode voor N-toediening (is hetzelfde voor alle methoden)
    eerste_methode = list(resultaten_dict.values())[0]
    
    fig = make_subplots(
        rows=1, cols=2,
        subplot_titles=('Totaal-N Toediening', 'TAN Toediening'),
        specs=[[{"secondary_y": False}, {"secondary_y": False}]]
    )
    
    # Totaal-N toediening
    fig.add_trace(
        go.Histogram(x=eerste_methode['totaal_n_per_ha'], name='Totaal-N', 
                    marker_color='lightblue', opacity=0.7),
        row=1, col=1
    )
    
    # TAN toediening
    fig.add_trace(
        go.Histogram(x=eerste_methode['tan_per_ha'], name='TAN', 
                    marker_color='orange', opacity=0.7),
        row=1, col=2
    )
    
    fig.update_layout(
        title="N-Toediening per hectare (onafhankelijk van toedieningsmethode)",
        showlegend=False
    )
    
    fig.update_xaxes(title_text="kg N/ha", row=1, col=1)
    fig.update_xaxes(title_text="kg N/ha", row=1, col=2)
    fig.update_yaxes(title_text="Frequentie", row=1, col=1)
    fig.update_yaxes(title_text="Frequentie", row=1, col=2)
    
    return fig

def maak_mestgift_vergelijking_grafiek(nitraatrichtlijn_df):
    """NIEUW: Grafiek voor vergelijking maximale mestgift per mesttype"""
    fig = go.Figure()
    
    colors = ['#ff9999', '#99ccff', '#99ffcc', '#ffcc99']
    
    for i, row in nitraatrichtlijn_df.iterrows():
        fig.add_trace(go.Bar(
            name=row['Mesttype'],
            x=[row['Mesttype']],
            y=[float(row['Max. m³/ha'])],
            marker_color=colors[i % len(colors)],
            opacity=0.8,
            text=f"{row['Max. m³/ha']} m³/ha",
            textposition='outside'
        ))
    
    fig.update_layout(
        title="Maximale Mestgift per Type (Nitraatrichtlijn)",
        xaxis_title="Mesttype",
        yaxis_title="Maximale mestgift (m³/ha)",
        showlegend=False
    )
    
    return fig

# Hoofdapplicatie
def main():
    st.title("🐷 Ammoniakemissie Calculator v2.2 voor Varkensmest")
    st.markdown("### Wetenschappelijk onderbouwde berekening van NH₃-emissies en N-balans op akkerbouwland")
    
    # Nieuwe feature highlight
    st.info("🆕 **NIEUW in v2.2:** Nitraatrichtlijn compliance - berekening maximale mestgift op basis van 170 kg N/ha limiet!")
    
    # Sidebar voor invoer
    st.sidebar.header("📊 Invoerparameters")
    
    # Mesttype selectie
    st.sidebar.subheader("1. Mesttype")
    mesttype = st.sidebar.selectbox(
        "Kies het type mest:",
        options=list(MESTTYPEN.keys()),
        help="Verschillende mestfracties hebben verschillende N-gehalten"
    )
    
    mesttype_data = MESTTYPEN[mesttype]
    
    st.sidebar.info(f"**Beschrijving:** {mesttype_data['beschrijving']}")
    
    # N-gehalte parameters - UITGEBREID
    st.sidebar.subheader("2. Stikstofgehalten (kg N/m³)")
    
    col_tan, col_tot = st.sidebar.columns(2)
    
    with col_tan:
        st.markdown("**TAN-gehalte:**")
        tan_gemiddeld = st.number_input(
            "Gemiddeld:",
            min_value=0.5,
            max_value=15.0,
            value=mesttype_data['tan_gemiddeld'],
            step=0.1,
            key="tan_gem"
        )
        
        tan_std = st.number_input(
            "Std. deviatie:",
            min_value=0.1,
            max_value=5.0,
            value=mesttype_data['tan_std'],
            step=0.1,
            key="tan_std"
        )
    
    with col_tot:
        st.markdown("**Totaal-N gehalte:**")
        totaal_n_gemiddeld = st.number_input(
            "Gemiddeld:",
            min_value=1.0,
            max_value=20.0,
            value=mesttype_data['totaal_n_gemiddeld'],
            step=0.1,
            key="tot_n_gem"
        )
        
        totaal_n_std = st.number_input(
            "Std. deviatie:",
            min_value=0.1,
            max_value=5.0,
            value=mesttype_data['totaal_n_std'],
            step=0.1,
            key="tot_n_std"
        )
    
    # Berekende organische N
    organische_n_gem = totaal_n_gemiddeld - tan_gemiddeld
    st.sidebar.info(f"**Berekende organische N:** {organische_n_gem:.1f} kg N/m³")
    
    # NIEUW: Nitraatrichtlijn parameters
    st.sidebar.subheader("🚨 Nitraatrichtlijn Limiet")
    max_n_toediening = st.sidebar.slider(
        "Max. N uit dierlijke mest (kg N/ha):",
        min_value=50,
        max_value=200,
        value=170,
        step=5,
        help="Nitraatrichtlijn limiet voor dierlijke mest op akkerbouwland"
    )
    
    # Berekende maximale mestgift
    max_mestgift_berekend = bereken_max_mestgift(max_n_toediening, totaal_n_gemiddeld)
    st.sidebar.success(f"**Max. mestgift:** {max_mestgift_berekend:.1f} m³/ha")
    
    # Mestgift
    st.sidebar.subheader("3. Mestgift voor Emissieberekening")
    mestgift = st.sidebar.slider(
        "Mestgift (m³/ha):",
        min_value=5,
        max_value=60,
        value=min(24, int(max_mestgift_berekend)),  # Default naar max toegestaan of 24
        step=5,
        help="Hoeveelheid mest per hectare voor emissieberekening"
    )
    
    # Waarschuwing als mestgift te hoog is
    if mestgift > max_mestgift_berekend:
        st.sidebar.warning(f"⚠️ Mestgift ({mestgift} m³/ha) overschrijdt Nitraatrichtlijn limiet ({max_mestgift_berekend:.1f} m³/ha)!")
    
    # NIEUW: N-toediening berekening
    st.sidebar.markdown("**Berekende N-toediening:**")
    st.sidebar.markdown(f"- Totaal-N: {totaal_n_gemiddeld * mestgift:.0f} kg N/ha")
    st.sidebar.markdown(f"- TAN: {tan_gemiddeld * mestgift:.0f} kg N/ha")
    st.sidebar.markdown(f"- Organische N: {organische_n_gem * mestgift:.0f} kg N/ha")
    
    # Areaal parameters
    st.sidebar.subheader("4. Areaalgegevens")
    hectares_totaal = st.sidebar.slider(
        "Totaal akkerbouw areaal (ha):",
        min_value=100000,
        max_value=1000000,
        value=550000,
        step=10000,
        help="Totaal akkerbouw areaal in Nederland"
    )
    
    hectares_varkens = st.sidebar.slider(
        "Akkerbouw van varkenshouders (ha):",
        min_value=10000,
        max_value=int(hectares_totaal * 0.5),
        value=46980,
        step=1000,
        help="Akkerbouw areaal in eigendom van varkenshouders"
    )
    
    # Simulatie parameters
    st.sidebar.subheader("5. Simulatie-instellingen")
    n_simulaties = st.sidebar.slider(
        "Aantal Monte Carlo simulaties:",
        min_value=1000,
        max_value=10000,
        value=5000,
        step=1000
    )
    
    # Hoofdcontent
    col1, col2 = st.columns([2, 1])
    
    with col2:
        st.subheader("📋 Toedieningsmethoden")
        st.markdown("**Emissiefactoren (% van TAN):**")
        
        for methode, data in TOEDIENINGSMETHODEN.items():
            st.markdown(f"""
            <div style="padding: 10px; margin: 5px 0; background-color: {data['kleur']}20; border-left: 4px solid {data['kleur']}; border-radius: 5px;">
                <strong>{methode}</strong><br>
                EF: {data['ef_gemiddeld']} ± {data['ef_std']}%<br>
                <small>{data['beschrijving']}</small>
            </div>
            """, unsafe_allow_html=True)
        
        # NIEUW: N-gehalte overzicht
        st.subheader("🧪 N-Samenstelling Mest")
        st.markdown(f"""
        <div style="padding: 15px; background-color: {mesttype_data['kleur']}20; border-radius: 10px; margin: 10px 0;">
            <strong>{mesttype}</strong><br><br>
            <strong>Totaal-N:</strong> {totaal_n_gemiddeld:.1f} ± {totaal_n_std:.1f} kg/m³<br>
            <strong>TAN:</strong> {tan_gemiddeld:.1f} ± {tan_std:.1f} kg/m³<br>
            <strong>Organische N:</strong> {organische_n_gem:.1f} kg/m³<br>
            <strong>TAN-ratio:</strong> {(tan_gemiddeld/totaal_n_gemiddeld*100):.0f}%
        </div>
        """, unsafe_allow_html=True)
        
        # NIEUW: Nitraatrichtlijn overzicht
        st.subheader("⚖️ Nitraatrichtlijn")
        st.markdown(f"""
        <div style="padding: 15px; background-color: #e8f4fd; border-radius: 10px; margin: 10px 0; border-left: 4px solid #1f77b4;">
            <strong>Limiet:</strong> {max_n_toediening} kg N/ha<br>
            <strong>Max. mestgift:</strong> {max_mestgift_berekend:.1f} m³/ha<br>
            <strong>Huidige gift:</strong> {mestgift} m³/ha<br>
            <strong>Status:</strong> {'✅ Compliant' if mestgift <= max_mestgift_berekend else '❌ Overschrijding'}
        </div>
        """, unsafe_allow_html=True)
    
    with col1:
        # NIEUW: Nitraatrichtlijn tabel bovenaan
        st.subheader("⚖️ Nitraatrichtlijn Compliance Tabel")
        
        # Maak tabel voor alle mesttypen
        nitraatrichtlijn_df = maak_nitraatrichtlijn_tabel(MESTTYPEN, max_n_toediening)
        st.dataframe(nitraatrichtlijn_df, use_container_width=True)
        
        # Grafiek voor mestgift vergelijking
        fig_mestgift = maak_mestgift_vergelijking_grafiek(nitraatrichtlijn_df)
        st.plotly_chart(fig_mestgift, use_container_width=True)
        
        st.markdown("---")
        
        st.subheader("🔬 Simulatieresultaten")
        
        if st.button("🚀 Start Berekening", type="primary"):
            # Voer simulaties uit voor alle methoden
            resultaten = {}
            
            progress_bar = st.progress(0)
            status_text = st.empty()
            
            for i, (methode, data) in enumerate(TOEDIENINGSMETHODEN.items()):
                status_text.text(f"Berekening {methode}...")
                
                resultaten[methode] = monte_carlo_simulatie(
                    n_simulaties=n_simulaties,
                    tan_gem=tan_gemiddeld,
                    tan_std=tan_std,
                    totaal_n_gem=totaal_n_gemiddeld,
                    totaal_n_std=totaal_n_std,
                    ef_gem=data['ef_gemiddeld'],
                    ef_std=data['ef_std'],
                    mestgift=mestgift,
                    hectares_totaal=hectares_totaal,
                    hectares_varkens=hectares_varkens
                )
                
                progress_bar.progress((i + 1) / len(TOEDIENINGSMETHODEN))
            
            status_text.text("Berekening voltooid!")
            progress_bar.empty()
            status_text.empty()
            
            # NIEUW: Uitgebreide resultaten tabel
            st.subheader("📊 Resultaten Overzicht")
            
            # Maak samenvattingstabel
            resultaten_df = []
            for methode, data in resultaten.items():
                stats_ha = bereken_statistieken(data['nh3_per_ha'])
                stats_totaal = bereken_statistieken(data['emissie_totaal'])
                stats_varkens = bereken_statistieken(data['emissie_varkens'])
                stats_totaal_n = bereken_statistieken(data['totaal_n_per_ha'])
                stats_tan = bereken_statistieken(data['tan_per_ha'])
                
                # Berekening N-verlies percentage
                nh3_n_verlies = np.mean(data['nh3_n_per_ha'])
                n_verlies_percentage = (nh3_n_verlies / np.mean(data['totaal_n_per_ha'])) * 100
                
                resultaten_df.append({
                    'Toedieningsmethode': methode,
                    'Totaal-N (kg/ha)': f"{stats_totaal_n['gemiddeld']:.0f} ({stats_totaal_n['p10']:.0f}-{stats_totaal_n['p90']:.0f})",
                    'TAN (kg/ha)': f"{stats_tan['gemiddeld']:.0f} ({stats_tan['p10']:.0f}-{stats_tan['p90']:.0f})",
                    'NH₃-emissie (kg/ha)': f"{stats_ha['gemiddeld']:.1f} ({stats_ha['p10']:.1f}-{stats_ha['p90']:.1f})",
                    'N-verlies (%)': f"{n_verlies_percentage:.1f}%",
                    'Totaal NL (ton NH₃)': f"{stats_totaal['gemiddeld']/1000:.0f} ({stats_totaal['p10']/1000:.0f}-{stats_totaal['p90']/1000:.0f})",
                    'Varkenshouders (ton NH₃)': f"{stats_varkens['gemiddeld']/1000:.0f} ({stats_varkens['p10']/1000:.0f}-{stats_varkens['p90']/1000:.0f})"
                })
            
            df = pd.DataFrame(resultaten_df)
            st.dataframe(df, use_container_width=True)
            
            # Visualisaties
            st.subheader("📈 Visualisaties")
            
            # Vergelijkingsgrafiek
            fig_vergelijking = maak_vergelijkingsgrafiek(resultaten)
            st.plotly_chart(fig_vergelijking, use_container_width=True)
            
            # AANGEPAST: Algemene N-toediening grafiek (onafhankelijk van toedieningsmethode)
            fig_n_toediening = maak_algemene_n_toediening_grafiek(resultaten)
            st.plotly_chart(fig_n_toediening, use_container_width=True)
            
            # Detailgrafieken per methode
            tabs = st.tabs(list(TOEDIENINGSMETHODEN.keys()))
            
            for i, (methode, data) in enumerate(resultaten.items()):
                with tabs[i]:
                    col_a, col_b = st.columns(2)
                    
                    with col_a:
                        fig_ha = maak_histogram(
                            data['nh3_per_ha'],
                            f"NH₃-emissie per hectare - {methode}",
                            "NH₃-emissie (kg/ha)",
                            TOEDIENINGSMETHODEN[methode]['kleur']
                        )
                        st.plotly_chart(fig_ha, use_container_width=True)
                    
                    with col_b:
                        fig_totaal_n = maak_histogram(
                            data['totaal_n_per_ha'],
                            f"Totaal-N toediening - {methode}",
                            "Totaal-N (kg/ha)",
                            TOEDIENINGSMETHODEN[methode]['kleur']
                        )
                        st.plotly_chart(fig_totaal_n, use_container_width=True)
                    
                    # AANGEPAST: N-balans grafiek nu specifiek per toedieningsmethode
                    fig_n_balans = maak_n_balans_grafiek(data, methode)
                    st.plotly_chart(fig_n_balans, use_container_width=True)
                    
                    # NIEUW: Uitgebreide statistieken tabel
                    stats_ha = bereken_statistieken(data['nh3_per_ha'])
                    stats_totaal_n = bereken_statistieken(data['totaal_n_per_ha'])
                    stats_tan = bereken_statistieken(data['tan_per_ha'])
                    stats_org_n = bereken_statistieken(data['organische_n_per_ha'])
                    stats_nh3_n = bereken_statistieken(data['nh3_n_per_ha'])
                    
                    st.markdown("**Gedetailleerde N-balans statistieken:**")
                    stats_df = pd.DataFrame({
                        'Statistiek': ['Gemiddeld', 'Mediaan', 'P10', 'P90'],
                        'Totaal-N (kg/ha)': [
                            f"{stats_totaal_n['gemiddeld']:.1f}",
                            f"{stats_totaal_n['mediaan']:.1f}",
                            f"{stats_totaal_n['p10']:.1f}",
                            f"{stats_totaal_n['p90']:.1f}"
                        ],
                        'TAN (kg/ha)': [
                            f"{stats_tan['gemiddeld']:.1f}",
                            f"{stats_tan['mediaan']:.1f}",
                            f"{stats_tan['p10']:.1f}",
                            f"{stats_tan['p90']:.1f}"
                        ],
                        'Organische N (kg/ha)': [
                            f"{stats_org_n['gemiddeld']:.1f}",
                            f"{stats_org_n['mediaan']:.1f}",
                            f"{stats_org_n['p10']:.1f}",
                            f"{stats_org_n['p90']:.1f}"
                        ],
                        'NH₃-N verlies (kg/ha)': [
                            f"{stats_nh3_n['gemiddeld']:.1f}",
                            f"{stats_nh3_n['mediaan']:.1f}",
                            f"{stats_nh3_n['p10']:.1f}",
                            f"{stats_nh3_n['p90']:.1f}"
                        ],
                        'NH₃-emissie (kg/ha)': [
                            f"{stats_ha['gemiddeld']:.1f}",
                            f"{stats_ha['mediaan']:.1f}",
                            f"{stats_ha['p10']:.1f}",
                            f"{stats_ha['p90']:.1f}"
                        ]
                    })
                    st.dataframe(stats_df, use_container_width=True)
            
            # Export mogelijkheden
            st.subheader("💾 Export Resultaten")
            
            # CSV export
            col_export1, col_export2 = st.columns(2)
            
            with col_export1:
                if st.button("📄 Download Emissieresultaten als CSV"):
                    csv = df.to_csv(index=False)
                    st.download_button(
                        label="Download Emissie CSV",
                        data=csv,
                        file_name=f"ammoniakemissie_resultaten_v2_2_{mesttype.replace(' ', '_')}.csv",
                        mime="text/csv"
                    )
            
            with col_export2:
                if st.button("📄 Download Nitraatrichtlijn Tabel als CSV"):
                    csv_nitraat = nitraatrichtlijn_df.to_csv(index=False)
                    st.download_button(
                        label="Download Nitraatrichtlijn CSV",
                        data=csv_nitraat,
                        file_name=f"nitraatrichtlijn_compliance_{max_n_toediening}kgN.csv",
                        mime="text/csv"
                    )
    
    # Informatie sectie
    st.markdown("---")
    st.subheader("ℹ️ Methodologie en Bronnen")
    
    with st.expander("📚 Wetenschappelijke basis"):
        st.markdown("""
        **Deze calculator v2.2 is gebaseerd op:**
        
        - **EMEP/EEA air pollutant emission inventory guidebook 2023**
        - **Nederlandse NEMA methodiek (Van Bruggen et al., 2023)**
        - **Meta-analyse van Sommer et al. (2019)** - Frontiers in Sustainable Food Systems
        - **Czekała et al. (2022)** - "Digestate as a Source of Nutrients" - Water journal
        - **Tambone et al. (2017)** - Karakterisering van digestaat fracties
        - **Nitraatrichtlijn (91/676/EEG)** - EU wetgeving voor nitraatgevoelige gebieden
        
        **Nieuwe functionaliteiten v2.2:**
        - Nitraatrichtlijn compliance berekening
        - Maximale mestgift berekening op basis van N-limiet
        - Vergelijking mesttypen voor regelgeving compliance
        """)
    
    with st.expander("⚙️ Technische details v2.2"):
        st.markdown(f"""
        **Huidige instellingen:**
        - Mesttype: {mesttype}
        - TAN-gehalte: {tan_gemiddeld} ± {tan_std} kg N/m³
        - Totaal-N gehalte: {totaal_n_gemiddeld} ± {totaal_n_std} kg N/m³
        - Organische N: {organische_n_gem:.1f} kg N/m³
        - Max. N-toediening: {max_n_toediening} kg N/ha
        - Max. mestgift: {max_mestgift_berekend:.1f} m³/ha
        - Huidige mestgift: {mestgift} m³/ha
        - Totaal areaal: {hectares_totaal:,} ha
        - Varkenshouders areaal: {hectares_varkens:,} ha
        - Simulaties: {n_simulaties:,}
        
        **Nieuwe berekeningen v2.2:**
        - Max. mestgift = Max. N-toediening / Totaal-N gehalte
        - Compliance check = Huidige mestgift ≤ Max. mestgift
        - TAN-toediening = TAN-gehalte × Max. mestgift
        - Org-N toediening = Org-N gehalte × Max. mestgift
        """)
    
    with st.expander("🆕 Wat is nieuw in v2.2?"):
        st.markdown("""
        **Belangrijkste nieuwe features:**
        
        1. **Nitraatrichtlijn Compliance**: Automatische berekening van maximale mestgift
        2. **Regelgeving Tabel**: Overzicht van alle mesttypen met max. toegestane giften
        3. **Compliance Waarschuwingen**: Visuele feedback bij overschrijding limieten
        4. **Vergelijkingsgrafiek**: Maximale mestgift per mesttype visualisatie
        5. **Dubbele CSV Export**: Zowel emissieresultaten als nitraatrichtlijn data
        6. **Dynamische Defaults**: Mestgift default aangepast aan compliance limiet
        
        **Praktische voordelen:**
        - Directe compliance check voor Nitraatrichtlijn
        - Optimalisatie mesttype keuze voor maximale toegestane gift
        - Onderbouwing voor vergunningaanvragen en controles
        - Integratie van emissie- en regelgevingsaspecten
        
        **Formule gebruikt:**
        max. m³/ha = 170 kg N/ha ÷ TKN (kg N/m³)
        """)

if __name__ == "__main__":
    main()

