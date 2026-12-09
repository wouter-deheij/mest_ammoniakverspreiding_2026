import streamlit as st
import pandas as pd
import os
import plotly.express as px

# Find all Excel files in the current directory
excel_files = [f for f in os.listdir('.') if f.endswith('.xlsx')]

# Set up the Streamlit app configuration
st.set_page_config(
    page_title="Streamlit App Dashboard",
    page_icon="🎛️",
    )
    
# Titel en beschrijving
st.title("Formele Ammoniak Emissies - Food4Innovations (c)2025")
st.markdown("Data in xls vanuit Emissie Registratie Autoriteiten Nederland")
    

if not excel_files:
    st.error("No Excel files found in the current directory.")
else:
    # Let user select an Excel file
    selected_file = st.selectbox("Select an Excel file", excel_files)
    
    # Load the 'Emissies' sheet
    df = pd.read_excel(selected_file, sheet_name='Emissies')
    
    # Clean the data
    # Replace commas with dots in Emissie (in case of locale differences) and convert to float
    if 'Emissie' in df.columns:
        df['Emissie'] = df['Emissie'].astype(str).str.replace(',', '.').astype(float)
    if 'Jaar' in df.columns:
        df['Jaar'] = df['Jaar'].astype(int)
    
    # Filter out aggregate sources (containing '+', 'CH4', or 'fijnstof') to avoid double-counting
    if 'Bron' in df.columns:
        df = df[~df['Bron'].str.contains(r'\+') & ~df['Bron'].str.contains('CH4') & ~df['Bron'].str.contains('fijnstof')]
    
    # Get unique provinces and years
    provinces = sorted(df['Gebied'].unique()) if 'Gebied' in df.columns else []
    years = sorted(df['Jaar'].unique()) if 'Jaar' in df.columns else []
    
    # Choose chart type
    chart_type = st.radio("Choose chart type", ("Trend line for a specific province", "Stacked bar chart for a specific year for all provinces"))
    
    if chart_type == "Trend line for a specific province":
        if provinces:
            selected_province = st.selectbox("Select province", provinces)
            trend_chart_type = st.radio("Choose trend chart type", ("Line chart", "Stacked area plot"))
            df_prov = df[df['Gebied'] == selected_province]
            df_trend = df_prov.groupby(['Jaar', 'Bron'])['Emissie'].sum().reset_index()
            if trend_chart_type == "Line chart":
                fig = px.line(df_trend, x='Jaar', y='Emissie', color='Bron', title=f'Ammonia emissions trend in {selected_province} by category (kg)')
            else:
                fig = px.area(df_trend, x='Jaar', y='Emissie', color='Bron', title=f'Stacked area ammonia emissions in {selected_province} by category (kg)')
            st.plotly_chart(fig)
        else:
            st.error("No provinces found in the data.")
    
    else:  # Stacked bar chart
        if years:
            selected_year = st.selectbox("Select year", years)
            df_year = df[df['Jaar'] == selected_year]
            df_stacked = df_year.groupby(['Gebied', 'Bron'])['Emissie'].sum().reset_index()
            fig = px.bar(df_stacked, x='Gebied', y='Emissie', color='Bron',
                         title=f'Stacked ammonia emissions in {selected_year} by province and source (kg)')
            fig.update_layout(barmode='stack', xaxis_tickangle=-45)
            st.plotly_chart(fig)
            
            # Second stacked bar chart for selected provinces (whole or part of Netherlands)
            selected_provinces = st.multiselect("Select provinces for aggregated chart (default: all)", provinces, default=provinces)
            if selected_provinces:
                df_selected = df_year[df_year['Gebied'].isin(selected_provinces)]
                df_agg = df_selected.groupby('Bron')['Emissie'].sum().reset_index()
                df_agg['Region'] = 'Selected Netherlands'
                fig_agg = px.bar(df_agg, x='Region', y='Emissie', color='Bron',
                                 title=f'Stacked ammonia emissions in {selected_year} for selected provinces (kg)')
                st.plotly_chart(fig_agg)
            
            # Table with totals per province and overall
            df_totals = df_year.groupby('Gebied')['Emissie'].sum().reset_index()
            df_totals = df_totals.rename(columns={'Emissie': 'Total Emissie (kg)'})
            overall_total = df_totals['Total Emissie (kg)'].sum()
            df_totals = pd.concat([df_totals, pd.DataFrame({'Gebied': ['Nederland'], 'Total Emissie (kg)': [overall_total]})], ignore_index=True)
            st.subheader("Total emissions per province and for Netherlands")
            st.dataframe(df_totals)
            
            # Export button
            csv = df_totals.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="Download totals as CSV",
                data=csv,
                file_name=f'totals_{selected_year}.csv',
                mime='text/csv',
            )
        else:
            st.error("No years found in the data.")