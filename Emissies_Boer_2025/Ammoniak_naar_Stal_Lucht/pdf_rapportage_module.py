#!/usr/bin/env python3
"""
PDF Rapportage Module voor Ammoniakemissie Calculator
Genereert uitgebreide PDF rapporten met grafieken en tabellen
"""

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from matplotlib.backends.backend_pdf import PdfPages
import seaborn as sns
from datetime import datetime, timedelta
import json
import io
import base64

# Set matplotlib style
plt.style.use('seaborn-v0_8')
sns.set_palette("husl")

class AmmoniakRapportGenerator:
    """
    Klasse voor het genereren van PDF rapporten
    """
    
    def __init__(self):
        self.report_data = {}
        self.metadata = {}
        
    def set_data(self, input_data, metadata):
        """
        Zet de data voor het rapport
        """
        self.report_data = input_data
        self.metadata = metadata
        
    def create_cover_page(self, fig):
        """
        Maakt de voorpagina van het rapport
        """
        fig.suptitle('Ammoniakemissie Rapport\nDrielagen Model voor Melkveestallen', 
                    fontsize=20, fontweight='bold', y=0.8)
        
        # Rapport informatie
        info_text = f"""
Rapport Datum: {datetime.now().strftime('%d-%m-%Y %H:%M')}
Input Methode: {self.metadata.get('input_optie', 'Onbekend')}
Simulatie Periode: {self.metadata.get('simulatie_dagen', 'Onbekend')} dagen
Aantal Koeien: {self.metadata.get('aantal_koeien', 'Onbekend')}

Totale NH₃ Emissie: {self.metadata.get('totale_emissie_kg', 0):.1f} kg
Gemiddeld per Dag: {self.metadata.get('gemiddeld_per_dag_g', 0):.1f} g
Per Koe per Dag: {self.metadata.get('per_koe_per_dag_g', 0):.2f} g
        """
        
        fig.text(0.1, 0.6, info_text, fontsize=12, verticalalignment='top',
                bbox=dict(boxstyle="round,pad=0.5", facecolor="lightblue", alpha=0.7))
        
        # Model parameters
        model_params = self.metadata.get('model_parameters', {})
        params_text = f"""
MODEL PARAMETERS:
• Mestoppervlak: {model_params.get('A', 0)} m²
• Stalvolume: {model_params.get('V_air', 0)} m³
• Ventilatiedebiet: {model_params.get('Q_vent', 0):.3f} m³/s
• k_L (vloeistofzijdig): {model_params.get('k_L', 0):.2e} m/s
• k_G (gaszijdig): {model_params.get('k_G', 0):.2e} m/s
        """
        
        fig.text(0.1, 0.35, params_text, fontsize=10, verticalalignment='top',
                bbox=dict(boxstyle="round,pad=0.5", facecolor="lightgreen", alpha=0.7))
        
        # Footer
        fig.text(0.5, 0.05, 'Gegenereerd door Ammoniakemissie Calculator\n'
                           'Wetenschappelijk instrument voor emissieberekeningen',
                ha='center', fontsize=10, style='italic')
        
        fig.axis('off')
        
    def create_input_overview(self, fig):
        """
        Maakt overzicht van input parameters
        """
        data = self.report_data
        
        # Maak subplots
        gs = fig.add_gridspec(2, 2, hspace=0.3, wspace=0.3)
        
        # Plot 1: TAN over tijd
        ax1 = fig.add_subplot(gs[0, 0])
        ax1.plot(data['Dag'], data['TAN_mol_m3'], 'b-', linewidth=2)
        ax1.set_title('TAN Concentratie', fontweight='bold')
        ax1.set_xlabel('Dag')
        ax1.set_ylabel('TAN (mol/m³)')
        ax1.grid(True, alpha=0.3)
        
        # Plot 2: pH over tijd
        ax2 = fig.add_subplot(gs[0, 1])
        ax2.plot(data['Dag'], data['pH'], 'r-', linewidth=2)
        ax2.set_title('pH Waarden', fontweight='bold')
        ax2.set_xlabel('Dag')
        ax2.set_ylabel('pH')
        ax2.grid(True, alpha=0.3)
        
        # Plot 3: Temperatuur over tijd
        ax3 = fig.add_subplot(gs[1, 0])
        ax3.plot(data['Dag'], data['Temperatuur_C'], 'g-', linewidth=2)
        ax3.set_title('Mesttemperatuur', fontweight='bold')
        ax3.set_xlabel('Dag')
        ax3.set_ylabel('Temperatuur (°C)')
        ax3.grid(True, alpha=0.3)
        
        # Plot 4: Statistieken tabel
        ax4 = fig.add_subplot(gs[1, 1])
        ax4.axis('off')
        
        # Maak statistieken tabel
        stats_data = [
            ['Parameter', 'Gemiddeld', 'Min', 'Max', 'Std Dev'],
            ['TAN (mol/m³)', f"{data['TAN_mol_m3'].mean():.3f}", 
             f"{data['TAN_mol_m3'].min():.3f}", f"{data['TAN_mol_m3'].max():.3f}",
             f"{data['TAN_mol_m3'].std():.3f}"],
            ['pH', f"{data['pH'].mean():.2f}", 
             f"{data['pH'].min():.2f}", f"{data['pH'].max():.2f}",
             f"{data['pH'].std():.2f}"],
            ['Temp (°C)', f"{data['Temperatuur_C'].mean():.1f}", 
             f"{data['Temperatuur_C'].min():.1f}", f"{data['Temperatuur_C'].max():.1f}",
             f"{data['Temperatuur_C'].std():.1f}"]
        ]
        
        table = ax4.table(cellText=stats_data[1:], colLabels=stats_data[0],
                         cellLoc='center', loc='center')
        table.auto_set_font_size(False)
        table.set_fontsize(9)
        table.scale(1, 1.5)
        
        # Styling van tabel
        for i in range(len(stats_data[0])):
            table[(0, i)].set_facecolor('#4CAF50')
            table[(0, i)].set_text_props(weight='bold', color='white')
        
        ax4.set_title('Input Statistieken', fontweight='bold', pad=20)
        
        fig.suptitle('Input Parameters Overzicht', fontsize=16, fontweight='bold')
        
    def create_emission_analysis(self, fig):
        """
        Maakt analyse van emissie resultaten
        """
        data = self.report_data
        
        gs = fig.add_gridspec(2, 2, hspace=0.3, wspace=0.3)
        
        # Plot 1: Dagelijkse emissies
        ax1 = fig.add_subplot(gs[0, 0])
        ax1.plot(data['Dag'], data['NH3_emissie_g_dag'], 'purple', linewidth=2)
        ax1.set_title('Dagelijkse NH₃ Emissie', fontweight='bold')
        ax1.set_xlabel('Dag')
        ax1.set_ylabel('Emissie (g NH₃/dag)')
        ax1.grid(True, alpha=0.3)
        
        # Plot 2: Cumulatieve emissie
        ax2 = fig.add_subplot(gs[0, 1])
        ax2.plot(data['Dag'], data['Cumulatief_kg'], 'darkgreen', linewidth=3)
        ax2.set_title('Cumulatieve NH₃ Emissie', fontweight='bold')
        ax2.set_xlabel('Dag')
        ax2.set_ylabel('Cumulatieve emissie (kg NH₃)')
        ax2.grid(True, alpha=0.3)
        
        # Plot 3: NH₃ fractie
        ax3 = fig.add_subplot(gs[1, 0])
        ax3.plot(data['Dag'], data['NH3_fractie']*100, 'orange', linewidth=2)
        ax3.set_title('NH₃ Fractie van TAN', fontweight='bold')
        ax3.set_xlabel('Dag')
        ax3.set_ylabel('NH₃ fractie (%)')
        ax3.grid(True, alpha=0.3)
        
        # Plot 4: Emissie per koe
        ax4 = fig.add_subplot(gs[1, 1])
        ax4.plot(data['Dag'], data['NH3_emissie_g_koe_dag'], 'red', linewidth=2)
        ax4.set_title('Emissie per Koe', fontweight='bold')
        ax4.set_xlabel('Dag')
        ax4.set_ylabel('Emissie (g NH₃/koe/dag)')
        ax4.grid(True, alpha=0.3)
        
        fig.suptitle('Ammoniakemissie Analyse', fontsize=16, fontweight='bold')
        
    def create_correlation_analysis(self, fig):
        """
        Maakt correlatie analyse
        """
        data = self.report_data
        
        gs = fig.add_gridspec(2, 3, hspace=0.3, wspace=0.3)
        
        # Plot 1: Temperatuur vs Emissie
        ax1 = fig.add_subplot(gs[0, 0])
        ax1.scatter(data['Temperatuur_C'], data['NH3_emissie_g_dag'], 
                   alpha=0.6, color='red', s=30)
        ax1.set_title('Temperatuur vs Emissie', fontweight='bold')
        ax1.set_xlabel('Temperatuur (°C)')
        ax1.set_ylabel('Emissie (g NH₃/dag)')
        ax1.grid(True, alpha=0.3)
        
        # Correlatie coefficient
        corr_temp = np.corrcoef(data['Temperatuur_C'], data['NH3_emissie_g_dag'])[0,1]
        ax1.text(0.05, 0.95, f'r = {corr_temp:.3f}', transform=ax1.transAxes,
                bbox=dict(boxstyle="round,pad=0.3", facecolor="white", alpha=0.8))
        
        # Plot 2: pH vs Emissie
        ax2 = fig.add_subplot(gs[0, 1])
        ax2.scatter(data['pH'], data['NH3_emissie_g_dag'], 
                   alpha=0.6, color='blue', s=30)
        ax2.set_title('pH vs Emissie', fontweight='bold')
        ax2.set_xlabel('pH')
        ax2.set_ylabel('Emissie (g NH₃/dag)')
        ax2.grid(True, alpha=0.3)
        
        corr_ph = np.corrcoef(data['pH'], data['NH3_emissie_g_dag'])[0,1]
        ax2.text(0.05, 0.95, f'r = {corr_ph:.3f}', transform=ax2.transAxes,
                bbox=dict(boxstyle="round,pad=0.3", facecolor="white", alpha=0.8))
        
        # Plot 3: TAN vs Emissie
        ax3 = fig.add_subplot(gs[0, 2])
        ax3.scatter(data['TAN_mol_m3'], data['NH3_emissie_g_dag'], 
                   alpha=0.6, color='green', s=30)
        ax3.set_title('TAN vs Emissie', fontweight='bold')
        ax3.set_xlabel('TAN (mol/m³)')
        ax3.set_ylabel('Emissie (g NH₃/dag)')
        ax3.grid(True, alpha=0.3)
        
        corr_tan = np.corrcoef(data['TAN_mol_m3'], data['NH3_emissie_g_dag'])[0,1]
        ax3.text(0.05, 0.95, f'r = {corr_tan:.3f}', transform=ax3.transAxes,
                bbox=dict(boxstyle="round,pad=0.3", facecolor="white", alpha=0.8))
        
        # Plot 4: Distributie emissies
        ax4 = fig.add_subplot(gs[1, 0])
        ax4.hist(data['NH3_emissie_g_dag'], bins=20, alpha=0.7, color='lightblue', edgecolor='black')
        ax4.set_title('Distributie Dagelijkse Emissies', fontweight='bold')
        ax4.set_xlabel('Emissie (g NH₃/dag)')
        ax4.set_ylabel('Frequentie')
        ax4.grid(True, alpha=0.3)
        
        # Plot 5: Box plot van emissies per week
        ax5 = fig.add_subplot(gs[1, 1])
        
        # Groepeer data per week
        data_copy = data.copy()
        data_copy['Week'] = (data_copy['Dag'] - 1) // 7 + 1
        weeks = sorted(data_copy['Week'].unique())
        
        if len(weeks) > 1:
            week_data = [data_copy[data_copy['Week'] == week]['NH3_emissie_g_dag'].values 
                        for week in weeks[:10]]  # Max 10 weken voor leesbaarheid
            ax5.boxplot(week_data, labels=[f'W{w}' for w in weeks[:10]])
            ax5.set_title('Emissie Variatie per Week', fontweight='bold')
            ax5.set_xlabel('Week')
            ax5.set_ylabel('Emissie (g NH₃/dag)')
        else:
            ax5.text(0.5, 0.5, 'Onvoldoende data\nvoor week analyse', 
                    ha='center', va='center', transform=ax5.transAxes)
            ax5.set_title('Week Analyse', fontweight='bold')
        
        ax5.grid(True, alpha=0.3)
        
        # Plot 6: Correlatie matrix
        ax6 = fig.add_subplot(gs[1, 2])
        
        corr_data = data[['TAN_mol_m3', 'pH', 'Temperatuur_C', 'NH3_emissie_g_dag']].corr()
        im = ax6.imshow(corr_data, cmap='RdBu_r', vmin=-1, vmax=1)
        
        # Labels
        labels = ['TAN', 'pH', 'Temp', 'Emissie']
        ax6.set_xticks(range(len(labels)))
        ax6.set_yticks(range(len(labels)))
        ax6.set_xticklabels(labels)
        ax6.set_yticklabels(labels)
        
        # Correlatie waarden toevoegen
        for i in range(len(labels)):
            for j in range(len(labels)):
                text = ax6.text(j, i, f'{corr_data.iloc[i, j]:.2f}',
                               ha="center", va="center", color="black", fontweight='bold')
        
        ax6.set_title('Correlatie Matrix', fontweight='bold')
        
        fig.suptitle('Correlatie en Distributie Analyse', fontsize=16, fontweight='bold')
        
    def create_summary_table(self, fig):
        """
        Maakt samenvattende tabel
        """
        data = self.report_data
        
        fig.suptitle('Samenvatting Resultaten', fontsize=16, fontweight='bold')
        
        # Bereken samenvattende statistieken
        total_emission = data['NH3_emissie_g_dag'].sum() / 1000  # kg
        avg_daily = data['NH3_emissie_g_dag'].mean()
        max_daily = data['NH3_emissie_g_dag'].max()
        min_daily = data['NH3_emissie_g_dag'].min()
        avg_per_cow = data['NH3_emissie_g_koe_dag'].mean()
        avg_nh3_fraction = data['NH3_fractie'].mean() * 100
        
        # Periode statistieken
        simulation_days = len(data)
        start_day = data['Dag'].min()
        end_day = data['Dag'].max()
        
        # Maak hoofdtabel
        main_results = [
            ['Resultaat', 'Waarde', 'Eenheid'],
            ['Simulatie periode', f"{start_day} - {end_day}", 'dagen'],
            ['Totaal aantal dagen', f"{simulation_days}", 'dagen'],
            ['Totale NH₃ emissie', f"{total_emission:.2f}", 'kg'],
            ['Gemiddelde dagelijkse emissie', f"{avg_daily:.1f}", 'g/dag'],
            ['Minimum dagelijkse emissie', f"{min_daily:.1f}", 'g/dag'],
            ['Maximum dagelijkse emissie', f"{max_daily:.1f}", 'g/dag'],
            ['Gemiddelde emissie per koe', f"{avg_per_cow:.2f}", 'g/koe/dag'],
            ['Gemiddelde NH₃ fractie', f"{avg_nh3_fraction:.2f}", '%']
        ]
        
        ax1 = fig.add_subplot(2, 1, 1)
        ax1.axis('off')
        
        table1 = ax1.table(cellText=main_results[1:], colLabels=main_results[0],
                          cellLoc='center', loc='center')
        table1.auto_set_font_size(False)
        table1.set_fontsize(11)
        table1.scale(1, 2)
        
        # Styling
        for i in range(len(main_results[0])):
            table1[(0, i)].set_facecolor('#2196F3')
            table1[(0, i)].set_text_props(weight='bold', color='white')
        
        # Model parameters tabel
        model_params = self.metadata.get('model_parameters', {})
        
        params_data = [
            ['Model Parameter', 'Waarde', 'Eenheid'],
            ['Aantal koeien', f"{self.metadata.get('aantal_koeien', 'N/A')}", 'stuks'],
            ['Mestoppervlak', f"{model_params.get('A', 'N/A')}", 'm²'],
            ['Stalvolume', f"{model_params.get('V_air', 'N/A')}", 'm³'],
            ['Grenslaagvolume', f"{model_params.get('V_bl', 'N/A')}", 'm³'],
            ['Ventilatiedebiet', f"{model_params.get('Q_vent', 'N/A'):.4f}", 'm³/s'],
            ['k_L (vloeistofzijdig)', f"{model_params.get('k_L', 'N/A'):.2e}", 'm/s'],
            ['k_G (gaszijdig)', f"{model_params.get('k_G', 'N/A'):.2e}", 'm/s'],
            ['Henry constante', f"{model_params.get('H', 'N/A')}", 'mol/m³/Pa']
        ]
        
        ax2 = fig.add_subplot(2, 1, 2)
        ax2.axis('off')
        
        table2 = ax2.table(cellText=params_data[1:], colLabels=params_data[0],
                          cellLoc='center', loc='center')
        table2.auto_set_font_size(False)
        table2.set_fontsize(10)
        table2.scale(1, 1.8)
        
        # Styling
        for i in range(len(params_data[0])):
            table2[(0, i)].set_facecolor('#4CAF50')
            table2[(0, i)].set_text_props(weight='bold', color='white')
        
    def generate_pdf_report(self, filename):
        """
        Genereert het complete PDF rapport
        """
        with PdfPages(filename) as pdf:
            
            # Pagina 1: Voorpagina
            fig1 = plt.figure(figsize=(8.27, 11.69))  # A4 formaat
            self.create_cover_page(fig1)
            pdf.savefig(fig1, bbox_inches='tight')
            plt.close(fig1)
            
            # Pagina 2: Input overzicht
            fig2 = plt.figure(figsize=(8.27, 11.69))
            self.create_input_overview(fig2)
            pdf.savefig(fig2, bbox_inches='tight')
            plt.close(fig2)
            
            # Pagina 3: Emissie analyse
            fig3 = plt.figure(figsize=(8.27, 11.69))
            self.create_emission_analysis(fig3)
            pdf.savefig(fig3, bbox_inches='tight')
            plt.close(fig3)
            
            # Pagina 4: Correlatie analyse
            fig4 = plt.figure(figsize=(8.27, 11.69))
            self.create_correlation_analysis(fig4)
            pdf.savefig(fig4, bbox_inches='tight')
            plt.close(fig4)
            
            # Pagina 5: Samenvatting
            fig5 = plt.figure(figsize=(8.27, 11.69))
            self.create_summary_table(fig5)
            pdf.savefig(fig5, bbox_inches='tight')
            plt.close(fig5)
            
        print(f"PDF rapport gegenereerd: {filename}")
        return filename

def generate_pdf_report_for_streamlit(input_data, metadata):
    """
    Wrapper functie voor gebruik in Streamlit
    """
    generator = AmmoniakRapportGenerator()
    generator.set_data(input_data, metadata)
    
    # Genereer PDF in memory
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    filename = f"/home/ubuntu/ammoniakemissie_rapport_{timestamp}.pdf"
    
    generator.generate_pdf_report(filename)
    
    # Lees PDF als bytes voor download
    with open(filename, 'rb') as f:
        pdf_bytes = f.read()
    
    return pdf_bytes, filename

if __name__ == "__main__":
    # Test functie
    print("PDF Rapportage Module geladen")
    print("Gebruik generate_pdf_report_for_streamlit() voor integratie")

