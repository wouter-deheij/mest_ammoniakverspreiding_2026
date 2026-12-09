import streamlit as st
import pandas as pd
import os
import plotly.express as px

# 🔒 Vaste pad naar map met Excel-bestanden
EXCEL_DIR = "/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/Emissie_Registratie_Authoriteit/"

# Zet de appconfiguratie
st.set_page_config(page_title="Streamlit App Dashboard", page_icon="🎛️", layout="wide")

st.title("Formele Ammoniak Emissies - Food4Innovations (c)2025")
st.markdown(f"📂 Data uit: `{EXCEL_DIR}`")

# Check of de map bestaat
if not os.path.exists(EXCEL_DIR):
    st.error(f"Pad bestaat niet: {EXCEL_DIR}")
else:
    # Lijst van .xlsx-bestanden in de map
    excel_files = [f for f in os.listdir(EXCEL_DIR) if f.endswith('.xlsx')]

    if not excel_files:
        st.error("Geen Excel-bestanden gevonden in de opgegeven map.")
    else:
        selected_file = st.selectbox("Selecteer een Excel-bestand", excel_files)
        full_path = os.path.join(EXCEL_DIR, selected_file)

        try:
            df = pd.read_excel(full_path, sheet_name='Emissies')

            # Voorbewerking
            if 'Emissie' in df.columns:
                df['Emissie'] = df['Emissie'].astype(str).str.replace(',', '.').astype(float)
            if 'Jaar' in df.columns:
                df['Jaar'] = df['Jaar'].astype(int)
            if 'Bron' in df.columns:
                df = df[~df['Bron'].str.contains(r'\+') & ~df['Bron'].str.contains('CH4') & ~df['Bron'].str.contains('fijnstof')]

            provinces = sorted(df['Gebied'].unique()) if 'Gebied' in df.columns else []
            years = sorted(df['Jaar'].unique()) if 'Jaar' in df.columns else []

            chart_type = st.radio("Kies grafiektype", ("Trend per provincie", "Stacked bar voor alle provincies in één jaar"))

            if chart_type == "Trend per provincie":
                if provinces:
                    selected_province = st.selectbox("Selecteer provincie", provinces)
                    trend_chart_type = st.radio("Kies type trendgrafiek", ("Lijngrafiek", "Opgestapelde gebiedsgrafiek"))
                    df_prov = df[df['Gebied'] == selected_province]
                    df_trend = df_prov.groupby(['Jaar', 'Bron'])['Emissie'].sum().reset_index()
                    if trend_chart_type == "Lijngrafiek":
                        fig = px.line(df_trend, x='Jaar', y='Emissie', color='Bron',
                                      title=f'Ammoniakemissie-trend in {selected_province} (kg)')
                    else:
                        fig = px.area(df_trend, x='Jaar', y='Emissie', color='Bron',
                                      title=f'Opgestapelde ammoniakemissie in {selected_province} (kg)')
                    st.plotly_chart(fig)

                    # --- NIEUW: totaal NL onderaan bij 'Trend per provincie' ---
                    st.divider()
                    st.markdown("### 🇳🇱 Alle provincies bij elkaar (totaal Nederland)")

                    # Zorg dat types kloppen (veiligheid)
                    if 'Jaar' in df.columns:
                        df['Jaar'] = pd.to_numeric(df['Jaar'], errors='coerce').astype('Int64')
                    if 'Emissie' in df.columns:
                        df['Emissie'] = pd.to_numeric(df['Emissie'], errors='coerce')

                    # 1) Lijngrafiek: totaal emissie per jaar (alle bronnen en provincies opgeteld)
                    df_nl_total = (
                        df.groupby('Jaar', dropna=True)['Emissie']
                        .sum()
                        .reset_index(name='Totaal emissie (kg)')
                        .sort_values('Jaar')
                    )
                    fig_nl_line = px.line(
                        df_nl_total, x='Jaar', y='Totaal emissie (kg)',
                        markers=True,
                        title='Totale ammoniakemissie – alle provincies samen (kg)'
                    )
                    st.plotly_chart(fig_nl_line, use_container_width=True)

                    # 2) Opgestapelde gebiedsgrafiek: totaal per bron per jaar (alle provincies)
                    if 'Bron' in df.columns:
                        df_nl_bron = (
                            df.groupby(['Jaar', 'Bron'], dropna=True)['Emissie']
                            .sum()
                            .reset_index()
                            .sort_values('Jaar')
                        )
                        fig_nl_area = px.area(
                            df_nl_bron, x='Jaar', y='Emissie', color='Bron',
                            title='Opgestapelde ammoniakemissie per bron – alle provincies samen (kg)'
                        )
                        st.plotly_chart(fig_nl_area, use_container_width=True)
                    else:
                        st.info("Kolom 'Bron' niet gevonden; opgestapelde gebiedsgrafiek wordt overgeslagen.")
                    # --- EINDE NIEUW ---

                else:
                    st.error("Geen provincies gevonden in de data.")
            else:
                if years:
                    selected_year = st.selectbox("Selecteer jaar", years)
                    df_year = df[df['Jaar'] == selected_year]
                    df_stacked = df_year.groupby(['Gebied', 'Bron'])['Emissie'].sum().reset_index()

                    # ✅ STACKED BAR GRAFIEK
                    fig = px.bar(df_stacked, x='Gebied', y='Emissie', color='Bron',
                                 title=f'Opgestapelde ammoniakemissie in {selected_year} per provincie en bron (kg)')
                    fig.update_layout(barmode='stack', xaxis_tickangle=-45)
                    st.plotly_chart(fig)

                    selected_provinces = st.multiselect("Selecteer provincies voor aparte optelsom", provinces, default=provinces)
                    if selected_provinces:
                        df_selected = df_year[df_year['Gebied'].isin(selected_provinces)]
                        df_agg = df_selected.groupby('Bron')['Emissie'].sum().reset_index()
                        df_agg['Region'] = 'Geselecteerd'

                        fig_agg = px.bar(df_agg, x='Region', y='Emissie', color='Bron',
                                         title=f'Opgestapelde ammoniakemissie {selected_year} voor geselecteerde provincies (kg)')
                        fig_agg.update_layout(barmode='stack')
                        st.plotly_chart(fig_agg)

                    df_totals = df_year.groupby('Gebied')['Emissie'].sum().reset_index()
                    df_totals = df_totals.rename(columns={'Emissie': 'Totaal Emissie (kg)'})
                    overall_total = df_totals['Totaal Emissie (kg)'].sum()
                    df_totals = pd.concat([df_totals, pd.DataFrame({'Gebied': ['Nederland'], 'Totaal Emissie (kg)': [overall_total]})], ignore_index=True)

                    st.subheader("Totaal per provincie + totaal Nederland")
                    st.dataframe(df_totals)

                    csv = df_totals.to_csv(index=False).encode('utf-8')
                    st.download_button("Download als CSV", csv, file_name=f'totals_{selected_year}.csv', mime='text/csv')
                else:
                    st.error("Geen jaren gevonden in de data.")
        except Exception as e:
            st.error(f"Fout bij het inlezen van het bestand: {e}")
