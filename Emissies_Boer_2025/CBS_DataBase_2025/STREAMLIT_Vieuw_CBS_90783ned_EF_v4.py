import streamlit as st
import pandas as pd
import os
import plotly.express as px
import csv

# Configureer de Streamlit-app
st.set_page_config(
    page_title="Landbouw CBS & NEMA Dashboard",
    page_icon="🌾",
    layout="wide"
)

# Titel en beschrijving
st.title("Landbouw CBS database & NEMA_deHeij Dashboard \n Versie 4 - Food4Innovations Holding - ir. Wouter de Heij (c)2025")
st.markdown("Data vanuit CBS Landbouwstatistieken x EmissieFactoren Ammoniak (Tabel 80783ned)")

# Vind alle .csv bestanden in de huidige map
base_dir = "."
csv_files = [f for f in os.listdir(base_dir) if f.endswith('.csv')]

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
            try:
                groups_df = pd.read_csv(groups_file, quoting=csv.QUOTE_ALL, encoding='utf-8', sep=',')
                
                if not {'Group', 'Categories'}.issubset(groups_df.columns):
                    st.error("category_groups.csv mist vereiste kolommen: 'Group' en 'Categories'")
                    st.stop()
                
                unique_groups = sorted(groups_df['Group'].dropna().unique())
                
                if not unique_groups:
                    st.error("Geen groepen gevonden in category_groups.csv")
                else:
                    selected_group = st.selectbox("Selecteer groep uit database", unique_groups)
                    
                    group_row = groups_df[groups_df['Group'] == selected_group]
                    if not group_row.empty:
                        selected_categories = group_row['Categories'].values[0].split(',')
                        selected_categories = [cat.strip() for cat in selected_categories if cat.strip()]
                        if len(selected_categories) > 20:
                            st.warning(f"Groep '{selected_group}' bevat {len(selected_categories)} categorieën, beperkt tot 20.")
                            selected_categories = selected_categories[:20]
                        category_source = f"Uit database: {selected_group}"
                        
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

    })
    
    # Laat de gebruiker het grafiektype kiezen
    chart_type = st.radio("Kies grafiektype", ("Trendlijn voor een specifieke regio", "Gestapelde staafgrafiek voor een specifiek jaar voor alle regio's"))
    
    st.subheader(category_source)
    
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
                              })
            st.plotly_chart(fig)

            # --- Nieuw: tabel + download voor trend (waarden) ---
            st.subheader(f"Data – trend voor {selected_region} (geschaald)")
            st.dataframe(df_trend.sort_values(['Year','Category']))
            csv_trend = df_trend.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download trenddata (waarden) als CSV",
                data=csv_trend,
                file_name=f"trend_{selected_region.replace(' ', '_')}.csv",
                mime="text/csv",
            )
            # --- Einde nieuw ---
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
                         })
            fig.update_layout(xaxis_tickangle=-45)
            st.plotly_chart(fig)
            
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
                                 })
                st.plotly_chart(fig_agg)
            
                # --- NIEUW: cirkeldiagram met percentages (tussen staafdiagram en tabel) ---
                try:
                    labels = []
                    values = []
                    # Haal categorie-namen en waarden uit de traces van de stacked bar
                    for tr in fig_agg.data:
                        name = getattr(tr, "name", "")
                        y = getattr(tr, "y", [])
                        try:
                            total = float(sum(y)) if hasattr(y, "__iter__") else float(y)
                        except Exception:
                            total = 0.0
                        if name and total > 0:
                            labels.append(name)
                            values.append(total)

                    import pandas as pd
                    import plotly.express as px

                    pie_df = pd.DataFrame({"Categorie": labels, "Waarde": values})
                    if not pie_df.empty:
                        fig_pie = px.pie(
                            pie_df,
                            names="Categorie",
                            values="Waarde",
                            title="Aandeel per categorie (geaggregeerd)"
                        )
                        fig_pie.update_traces(textposition="inside", textinfo="percent+label")
                        st.plotly_chart(fig_pie, use_container_width=True)
                except Exception as e:
                    st.info(f"Cirkeldiagram kon niet worden getoond: {e}")
                # --- EINDE NIEUW ---

            df_totals = df_year.groupby('RegioS')['Value_scaled'].sum().reset_index()
            df_totals = df_totals.rename(columns={'Value_scaled': 'Totaal (geschaald)'})
            overall_total = df_totals['Totaal (geschaald)'].sum()
            df_totals = pd.concat([df_totals, pd.DataFrame({'RegioS': ['Nederland'], 'Totaal (geschaald)': [overall_total]})], ignore_index=True)
            st.subheader("Totale waarden per regio en voor Nederland (geschaald)")
            st.dataframe(df_totals)
            
            csv = df_totals.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download totalen als CSV",
                data=csv,
                file_name=f'totalen_{selected_year}.csv',
                mime='text/csv',
            )
        else:
            st.error("Geen jaren gevonden in de data.")

# Nieuwe sectie voor emissieberekeningen
st.subheader("Ammoniak-emissie berekeningen")

# Laad de emissiefactoren CSV
ef_file = '/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/CBS_DataBase_2025/cbs_80783ned_EmissionFactores.csv'
if os.path.exists(ef_file):
    try:
        ef_df = pd.read_csv(ef_file, encoding='utf-8')
    except Exception as e:
        st.error(f"Fout bij het inlezen van {ef_file}: {e}")
        st.stop()
else:
    st.error(f"Emissiefactoren bestand {ef_file} niet gevonden.")
    st.stop()

# Haal de kolomnamen voor emissiefactoren (exclusief 'Category')
ef_columns = [col for col in ef_df.columns if col != 'Category']

# Laat de gebruiker een emissiefactor-kolom kiezen via pulldown
if ef_columns:
    selected_ef_col = st.selectbox(
        "Selecteer emissiefactor-kolom",
        ef_columns,
        index=0
    )
else:
    st.error("Geen emissiefactor-kolommen gevonden in het emissiefactoren CSV.")
    st.stop()

# Hernoem categorieën terug naar originele namen voor matching
df['Category_original'] = df['Category'].replace({
    'GraslandTotaal_73': 'GraslandTotaal_73',

}, inplace=False)

# Merge de emissiefactoren met de gefilterde data
df_emission = df.merge(ef_df[['Category', selected_ef_col]], left_on='Category_original', right_on='Category', how='left')

# Verwijder de extra 'Category' kolom en hernoem
df_emission.drop(columns=['Category_y'], inplace=True)
df_emission.rename(columns={'Category_x': 'Category'}, inplace=True)

# Vervang 'unknown' met NaN en converteer naar numeriek
df_emission[selected_ef_col] = pd.to_numeric(df_emission[selected_ef_col].replace('unknown', pd.NA), errors='coerce')

# Bereken de emissie
df_emission['Emission'] = df_emission['Value_scaled'] * df_emission[selected_ef_col]

# Waarschuwingen voor ontbrekende EF
missing_ef = df_emission[df_emission[selected_ef_col].isna()]['Category'].unique()
if len(missing_ef) > 0:
    st.warning(f"Ontbrekende emissiefactoren voor categorieën: {', '.join(missing_ef)}. Emissies zullen NaN zijn.")

# Emissiegrafieken
st.subheader(f"Ammoniak-emissiegrafieken ({selected_ef_col})")

if chart_type == "Trendlijn voor een specifieke regio":
    if regions:
        df_region_em = df_emission[df_emission['RegioS'] == selected_region]
        df_trend_em = df_region_em.groupby(['Year', 'Category'])['Emission'].sum().reset_index()
        if df_trend_em.empty:
            st.error(f"Geen emissiedata beschikbaar voor regio {selected_region} met de geselecteerde categorieën.")
        else:
            if trend_chart_type == "Lijngrafiek":
                fig_em = px.line(df_trend_em, x='Year', y='Emission', color='Category',
                                 title=f'Trend in ammoniak-emissies in {selected_region} ({selected_ef_col})',
                                 labels={'Emission': 'Ammoniak-emissie (kg)', 'Category': 'Landgebruik'},
                                 color_discrete_map={
                                     'Grasland': 'green',
                                 })
            else:
                fig_em = px.area(df_trend_em, x='Year', y='Emission', color='Category',
                                 title=f'Gestapeld vlakdiagram ammoniak-emissies in {selected_region} ({selected_ef_col})',
                                 labels={'Emission': 'Ammoniak-emissie (kg)', 'Category': 'Landgebruik'},
                                 color_discrete_map={
                                     'Grasland': 'green',
                                 })
            st.plotly_chart(fig_em)

            # --- Nieuw: tabel + download voor trend (emissies) ---
            df_em_trend = (df_emission[df_emission['RegioS'] == selected_region]
                            .groupby(['Year','Category'])['Emission'].sum().reset_index())
            st.subheader(f"Data – trend emissies voor {selected_region} ({selected_ef_col})")
            st.dataframe(df_em_trend.sort_values(['Year','Category']))
            csv_em_trend = df_em_trend.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download trenddata (emissies) als CSV",
                data=csv_em_trend,
                file_name=f"trend_emissies_{selected_region.replace(' ', '_')}_{selected_ef_col}.csv",
                mime="text/csv",
            )
            # --- Einde nieuw ---

else:
    if years:
        df_year_em = df_emission[df_emission['Year'] == selected_year]
        df_stacked_em = df_year_em.groupby(['RegioS', 'Category'])['Emission'].sum().reset_index()
        if df_stacked_em.empty:
            st.error(f"Geen emissiedata beschikbaar voor jaar {selected_year} met de geselecteerde categorieën.")
        else:
            fig_em = px.bar(df_stacked_em, x='RegioS', y='Emission', color='Category',
                            title=f'Gestapelde ammoniak-emissies in {selected_year} per regio ({selected_ef_col})',
                            labels={'Emission': 'Ammoniak-emissie (kg)', 'RegioS': 'Regio', 'Category': 'Landgebruik'},
                            color_discrete_map={
                                'Grasland': 'green',
                            })
            fig_em.update_layout(xaxis_tickangle=-45)
            st.plotly_chart(fig_em)
            
            if selected_regions:
                df_selected_em = df_year_em[df_year_em['RegioS'].isin(selected_regions)]
                df_agg_em = df_selected_em.groupby('Category')['Emission'].sum().reset_index()
                df_agg_em['Region'] = 'Geselecteerde Nederland'
                fig_agg_em = px.bar(df_agg_em, x='Region', y='Emission', color='Category',
                                    title=f'Gestapelde ammoniak-emissies in {selected_year} voor geselecteerde regio’s ({selected_ef_col})',
                                    labels={'Emission': 'Ammoniak-emissie (kg)', 'Category': 'Landgebruik'},
                                    color_discrete_map={
                                        'Grasland': 'green',

                                    })
                st.plotly_chart(fig_agg_em)
            
                # --- NIEUW: cirkeldiagram emissies met percentages (tussen geaggregeerde emissie-bar en tabel) ---
                try:
                    labels = []
                    values = []
                    # Lees categorieën en waarden uit de traces van de geaggregeerde emissie-stacked bar
                    for tr in fig_agg_em.data:
                        name = getattr(tr, "name", "")
                        y = getattr(tr, "y", [])
                        try:
                            total = float(sum(y)) if hasattr(y, "__iter__") else float(y)
                        except Exception:
                            total = 0.0
                        if name and total > 0:
                            labels.append(name)
                            values.append(total)
                
                    import pandas as pd
                    import plotly.express as px
                
                    pie_df_em = pd.DataFrame({"Categorie": labels, "Waarde": values})
                    if not pie_df_em.empty:
                        # Sorteer desgewenst op aandeel aflopend (optioneel)
                        pie_df_em = pie_df_em.sort_values("Waarde", ascending=False)
                        fig_pie_em = px.pie(
                            pie_df_em,
                            names="Categorie",
                            values="Waarde",
                            title="Aandeel per categorie – geaggregeerde ammoniak-emissies",
                        )
                        fig_pie_em.update_traces(textposition="inside", textinfo="percent+label")
                        st.plotly_chart(fig_pie_em, use_container_width=True)
                except Exception as e:
                    st.info(f"Cirkeldiagram (emissies) kon niet worden getoond: {e}")
                # --- EINDE NIEUW ---

            df_totals_em = df_year_em.groupby('RegioS')['Emission'].sum().reset_index()
            df_totals_em = df_totals_em.rename(columns={'Emission': 'Totale ammoniak-emissie (kg)'})
            overall_total_em = df_totals_em['Totale ammoniak-emissie (kg)'].sum()
            df_totals_em = pd.concat([df_totals_em, pd.DataFrame({'RegioS': ['Nederland'], 'Totale ammoniak-emissie (kg)': [overall_total_em]})], ignore_index=True)
            st.subheader(f"Totale ammoniak-emissies per regio en voor Nederland ({selected_ef_col})")
            st.dataframe(df_totals_em)
            
            csv_em = df_totals_em.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download emissietotalen als CSV",
                data=csv_em,
                file_name=f'emissietotalen_{selected_year}_{selected_ef_col}.csv',
                mime='text/csv',
            )
            
            st.subheader(f"Volledige emissietabel ({selected_ef_col})")
            st.dataframe(df_emission[['Year', 'RegioS', 'Category', 'Value_scaled', selected_ef_col, 'Emission']])
            
            csv_full_em = df_emission.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download volledige emissietabel als CSV",
                data=csv_full_em,
                file_name=f'emissies_volledig_{selected_year}_{selected_ef_col}.csv',
                mime='text/csv',
            )