import streamlit as st
import pandas as pd
import os
import plotly.express as px
import csv

# Configureer de Streamlit-app
st.set_page_config(
    page_title="Landbouw CBS Dashboard",
    page_icon="🌾",
    layout="wide"
)

# Titel en beschrijving
st.title("Landbouw CBS Dashboard - Food4Innovations (c)2025")
st.markdown("Data vanuit CBS Landbouwstatistieken (Tabel 80783ned)")

# Vind alle .csv bestanden in de huidige map
csv_files = [f for f in os.listdir('.') if f.endswith('.csv')]

if not csv_files:
    st.error("Geen CSV-bestanden gevonden in de huidige map.")
else:
    # Stel standaard CSV-bestand in
    default_csv = 'cbs_80783ned_structured.csv'
    if default_csv in csv_files:
        default_index = csv_files.index(default_csv)
    else:
        default_index = 0
    
    # Laat de gebruiker een CSV-bestand kiezen
    selected_file = st.selectbox(
        "Selecteer een CSV-bestand",
        csv_files,
        index=default_index
    )
    
    # Laad het geselecteerde CSV-bestand
    try:
        df = pd.read_csv(selected_file, quoting=csv.QUOTE_ALL, encoding='utf-8')
    except Exception as e:
        st.error(f"Fout bij het inlezen van {selected_file}: {e}")
        st.stop()
    
    # Controleer of 'Value'-kolom bestaat
    if 'Value' not in df.columns:
        st.error("Kolom 'Value' niet gevonden in het CSV-bestand.")
        st.stop()
    
    # Laat de gebruiker een delingsfactor kiezen voor eenheidconversie
    division_options = {
        "Geen deling": 1,
        "Deel door 10": 10,
        "Deel door 100 (are naar hectares)": 100,
        "Deel door 1000": 1000,
        "Deel door 1.000.000": 1000000
    }
    selected_division = st.selectbox(
        "Kies een delingsfactor voor de waarden",
        list(division_options.keys()),
        index=0  # Default op "Geen deling"
    )
    
    # Converteer waarden op basis van de gekozen delingsfactor
    df['Value_scaled'] = df['Value'] / division_options[selected_division]
    
    # Filter op totaal bedrijfstypen
    df = df[df['Bedrijfstypen'] == 'Totaal alle bedrijfstypen']
    
    # Definieer regio-types
    region_types = {
        'LandbouwGebieden (LB)': 'LB',
        'Groep van LandbouwGebieden (LG)': 'LG',
        'Provincie (PV)': 'PV',
        'COROP Gebieden (CR)': 'CR',
        'Landsdelen (LD)': 'LD'
    }
    
    # Laat de gebruiker een regio-type kiezen
    selected_region_type = st.selectbox(
        "Selecteer regio-type",
        list(region_types.keys()),
        index=2  # Default op 'Provincie (PV)'
    )
    
    # Filter regio's op basis van het geselecteerde regio-type
    region_code = region_types[selected_region_type]
    df = df[df['RegioS'].str.contains(region_code, na=False)]
    
    # Haal unieke regio's en jaren op na filtering
    regions = sorted(df['RegioS'].unique()) if 'RegioS' in df.columns else []
    years = sorted(df['Year'].unique()) if 'Year' in df.columns else []
    
    # Laat de gebruiker kiezen tussen handmatig selecteren of via database
    selection_method = st.radio("Kies selectiemethode", ("Handmatig selecteren", "Selecteren via database"))
    
    selected_categories = []
    if selection_method == "Handmatig selecteren":
        # Haal unieke categorieën op
        unique_categories = sorted(df['Category'].unique())
        
        # Laat de gebruiker categorieën kiezen via multiselect
        selected_categories = st.multiselect(
            "Selecteer categorieën om te tonen",
            unique_categories,
            default=['GraslandTotaal_73', 'AkkerbouwTotaal_8']
        )
        category_source = "Handmatig geselecteerd"
    else:
        # Laad de categorieën database (CSV)
        groups_file = 'category_groups.csv'
        if os.path.exists(groups_file):
            # Debug: Print raw CSV content
            #with open(groups_file, 'r', encoding='utf-8') as f:
            #    raw_content = f.readlines()
            #st.write("**Raw content of category_groups.csv:**")
            #for i, line in enumerate(raw_content, 1):
            #    st.write(f"Line {i}: {line.strip()}")
            
            try:
                # Lees CSV met pd.read_csv, expliciete quoting en encoding
                groups_df = pd.read_csv(groups_file, quoting=csv.QUOTE_ALL, encoding='utf-8', sep=',')
                
                # Controleer of vereiste kolommen aanwezig zijn
                if not {'Group', 'Categories'}.issubset(groups_df.columns):
                    st.error("category_groups.csv mist vereiste kolommen: 'Group' en 'Categories'")
                    st.stop()
                
                # Haal unieke groepen op uit de 'Group'-kolom
                unique_groups = sorted(groups_df['Group'].dropna().unique())
                
                if not unique_groups:
                    st.error("Geen groepen gevonden in category_groups.csv")
                else:
                    # Laat de gebruiker een groep kiezen
                    selected_group = st.selectbox("Selecteer groep uit database", unique_groups)
                    
                    # Haal de categorieën voor de geselecteerde groep op
                    group_row = groups_df[groups_df['Group'] == selected_group]
                    if not group_row.empty:
                        # Splits de Categories-kolom, verwijder spaties
                        selected_categories = group_row['Categories'].values[0].split(',')
                        selected_categories = [cat.strip() for cat in selected_categories if cat.strip()]
                        if len(selected_categories) > 20:
                            st.warning(f"Groep '{selected_group}' bevat {len(selected_categories)} categorieën, beperkt tot 20.")
                            selected_categories = selected_categories[:20]
                        category_source = f"Uit database: {selected_group}"
                        
                        # Debug: Toon geselecteerde categorieën
                        st.write("**Geselecteerde categorieën uit database:**")
                        for cat in selected_categories:
                            st.write(f"- {cat}")
                        
                        # Valideer of categorieën in de hoofd-CSV bestaan
                        missing_categories = [cat for cat in selected_categories if cat not in df['Category'].values]
                        if missing_categories:
                            st.warning(f"De volgende categorieën uit '{selected_group}' komen niet voor in de data: {missing_categories}")
                    else:
                        st.error(f"Geen categorieën gevonden voor groep '{selected_group}'")
                        category_source = "Geen categorieën beschikbaar"
            except Exception as e:
                st.error(f"Fout bij het inlezen van category_groups.csv: {e}")
                st.stop()
        else:
            st.error("Categorieën database (category_groups.csv) niet gevonden.")
            category_source = "Geen categorieën beschikbaar"
    
    # Filter de data op geselecteerde categorieën
    if selected_categories:
        df = df[df['Category'].isin(selected_categories)]
        if df.empty:
            st.error("Geen data beschikbaar voor de geselecteerde categorieën. Controleer of de categorieën overeenkomen met de hoofd-CSV.")
            st.stop()
    else:
        st.warning("Geen categorieën geselecteerd. Kies ten minste één categorie.")
        st.stop()
    
    # Hernoem categorieën voor leesbaarheid
    df['Category'] = df['Category'].replace({
        'GraslandTotaal_73': 'GraslandTotaal_73',
        'AkkerbouwTotaal_8': 'AkkerbouwTotaal_8',
    })
    
    # Laat de gebruiker het grafiektype kiezen
    chart_type = st.radio("Kies grafiektype", ("Trendlijn voor een specifieke regio", "Gestapelde staafgrafiek voor een specifiek jaar voor alle regio's"))
    
    st.subheader(category_source)  # Toon de bron van de categorieën als titel
    
    if chart_type == "Trendlijn voor een specifieke regio":
        if regions:
            selected_region = st.selectbox("Selecteer regio", regions)
            trend_chart_type = st.radio("Kies trendgrafiektype", ("Lijngrafiek", "Gestapeld vlakdiagram"))
            df_region = df[df['RegioS'] == selected_region]
            df_trend = df_region.groupby(['Year', 'Category'])['Value_scaled'].sum().reset_index()
            if df_trend.empty:
                st.error(f"Geen data beschikbaar voor regio {selected_region} met de geselecteerde categorieën.")
                st.stop()
            if trend_chart_type == "Lijngrafiek":
                fig = px.line(df_trend, x='Year', y='Value_scaled', color='Category',
                              title=f'Trend in geselecteerde categorieën in {selected_region} (geschaald)',
                              labels={'Value_scaled': 'Waarde (geschaald)', 'Category': 'Landgebruik'},
                              color_discrete_map={
                                  'Grasland': 'green',
                              })
            else:
                fig = px.area(df_trend, x='Year', y='Value_scaled', color='Category',
                              title=f'Gestapeld vlakdiagram geselecteerde categorieën in {selected_region} (geschaald)',
                              labels={'Value_scaled': 'Waarde (geschaald)', 'Category': 'Landgebruik'},
                              color_discrete_map={
                                  'Grasland': 'green',
                                  'Akkerbouw': 'brown',
                              })
            st.plotly_chart(fig)
        else:
            st.error("Geen regio's gevonden voor het geselecteerde regio-type.")
    
    else:  # Gestapelde staafgrafiek
        if years:
            selected_year = st.selectbox("Selecteer jaar", years)
            df_year = df[df['Year'] == selected_year]
            df_stacked = df_year.groupby(['RegioS', 'Category'])['Value_scaled'].sum().reset_index()
            if df_stacked.empty:
                st.error(f"Geen data beschikbaar voor jaar {selected_year} met de geselecteerde categorieën.")
                st.stop()
            fig = px.bar(df_stacked, x='RegioS', y='Value_scaled', color='Category',
                         title=f'Gestapelde geselecteerde categorieën in {selected_year} per regio (geschaald)',
                         labels={'Value_scaled': 'Waarde (geschaald)', 'RegioS': 'Regio', 'Category': 'Landgebruik'},
                         color_discrete_map={
                             'Grasland': 'green',
                             'Akkerbouw': 'brown',
                         })
            fig.update_layout(xaxis_tickangle=-45)
            st.plotly_chart(fig)
            
            # Tweede gestapelde staafgrafiek voor geselecteerde regio's
            selected_regions = st.multiselect("Selecteer regio's voor geaggregeerde grafiek (standaard: alle)", regions, default=regions)
            if selected_regions:
                df_selected = df_year[df_year['RegioS'].isin(selected_regions)]
                df_agg = df_selected.groupby('Category')['Value_scaled'].sum().reset_index()
                df_agg['Region'] = 'Geselecteerde Nederland'
                fig_agg = px.bar(df_agg, x='Region', y='Value_scaled', color='Category',
                                 title=f'Gestapelde geselecteerde categorieën in {selected_year} voor geselecteerde regio’s (geschaald)',
                                 labels={'Value_scaled': 'Waarde (geschaald)', 'Category': 'Landgebruik'},
                                 color_discrete_map={
                                     'Grasland': 'green',
                                     'Akkerbouw': 'brown',
                                 })
                st.plotly_chart(fig_agg)
            
            # Tabel met totalen per regio en Nederland
            df_totals = df_year.groupby('RegioS')['Value_scaled'].sum().reset_index()
            df_totals = df_totals.rename(columns={'Value_scaled': 'Totaal (geschaald)'})
            overall_total = df_totals['Totaal (geschaald)'].sum()
            df_totals = pd.concat([df_totals, pd.DataFrame({'RegioS': ['Nederland'], 'Totaal (geschaald)': [overall_total]})], ignore_index=True)
            st.subheader("Totale waarden per regio en voor Nederland (geschaald)")
            st.dataframe(df_totals)
            
            # Exportknop
            csv = df_totals.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download totalen als CSV",
                data=csv,
                file_name=f'totalen_{selected_year}.csv',
                mime='text/csv',
            )
        else:
            st.error("Geen jaren gevonden in de data.")