"""
Plotting utilities voor Gaussian Plume visualisaties
Versie 2.2 - Met Monte Carlo onzekerheidsanalyse
"""

import numpy as np
import plotly.graph_objects as go
import plotly.express as px
from plotly.subplots import make_subplots
import pandas as pd
from typing import Dict, Any, List, Tuple


class PlotManager:
    """
    Klasse voor het beheren van alle visualisaties in de Streamlit app
    """
    
    def __init__(self):
        self.color_scales = {
            'viridis': 'Viridis',
            'plasma': 'Plasma', 
            'jet': 'Jet',
            'turbo': 'Turbo'
        }
    
    def create_heatmap_2d(self, heatmap_data: Dict[str, np.ndarray], 
                         plane: str, parameters: Dict[str, Any],
                         model_type: str, log_scale: bool = True) -> go.Figure:
        """
        Maakt 2D heatmap voor concentratieverdelingen
        
        Args:
            heatmap_data: Data van calculate_heatmap_data
            plane: "xz" of "xy"
            parameters: Modelparameters
            model_type: Type model
            log_scale: Of logaritmische schaal gebruikt moet worden
            
        Returns:
            Plotly Figure object
        """
        concentrations = heatmap_data['concentrations']
        
        # Behandel zeer lage waarden
        concentrations = np.maximum(concentrations, 0.001)
        
        if log_scale:
            z_data = np.log10(concentrations)
            z_data = np.clip(z_data, -1, 4)  # Beperk bereik
            colorbar_title = 'Log₁₀(Concentratie) [µg/m³]'
        else:
            z_data = concentrations
            colorbar_title = 'Concentratie [µg/m³]'
        
        if plane == "xz":
            x_data = heatmap_data['X']
            y_data = heatmap_data['Z']
            x_title = 'Afstand X (m)'
            y_title = 'Hoogte Z (m)'
            title = f'Concentratie in X-Z vlak (Y={parameters["y_position"]}m)'
        else:  # xy
            x_data = heatmap_data['X']
            y_data = heatmap_data['Y']
            x_title = 'Afstand X (m)'
            y_title = 'Afstand Y (m)'
            title = f'Concentratie in X-Y vlak (Z={parameters["z_position"]}m)'
        
        fig = go.Figure(data=go.Heatmap(
            x=heatmap_data['x_vals'] if plane == "xz" else heatmap_data['x_vals'],
            y=heatmap_data['z_vals'] if plane == "xz" else heatmap_data['y_vals'],
            z=z_data,
            colorscale='jet',
            colorbar=dict(title=colorbar_title)
        ))
        
        fig.update_layout(
            title=f'{title}<br>{model_type}',
            xaxis_title=x_title,
            yaxis_title=y_title,
            width=800,
            height=600
        )
        
        return fig
    
    def create_line_plots(self, line_data: Dict[str, np.ndarray], 
                         parameters: Dict[str, Any], model_type: str) -> go.Figure:
        """
        Maakt lijnplots voor concentratie vs afstand
        
        Args:
            line_data: Data van calculate_line_data
            parameters: Modelparameters
            model_type: Type model
            
        Returns:
            Plotly Figure object met linear en log plots
        """
        try:
            x = line_data['x']
            
            # Maak subplots
            fig = make_subplots(
                rows=1, cols=2,
                subplot_titles=['Lineaire Schaal', 'Logaritmische Schaal'],
                specs=[[{"type": "scatter"}, {"type": "scatter"}]]
            )
            
            # Kleuren voor verschillende hoogtes
            colors = ['blue', 'red', 'green', 'orange', 'purple']
            
            # Plot voor elke hoogte
            for i, key in enumerate([k for k in line_data.keys() if k.startswith('z_')]):
                z_height = key.split('_')[1]
                y_data = line_data[key]
                color = colors[i % len(colors)]
                
                # Lineaire plot
                fig.add_trace(
                    go.Scatter(
                        x=x, y=y_data,
                        mode='lines',
                        name=f'Z = {z_height}m',
                        line=dict(color=color, width=2)
                    ),
                    row=1, col=1
                )
                
                # Log plot
                fig.add_trace(
                    go.Scatter(
                        x=x, y=y_data,
                        mode='lines',
                        name=f'Z = {z_height}m',
                        line=dict(color=color, width=2),
                        showlegend=False
                    ),
                    row=1, col=2
                )
            
            # Update axes
            fig.update_xaxes(title_text="Afstand X (m)", row=1, col=1)
            fig.update_yaxes(title_text="Concentratie (µg/m³)", row=1, col=1)
            fig.update_xaxes(title_text="Afstand X (m)", type="log", row=1, col=2)
            fig.update_yaxes(title_text="Concentratie (µg/m³)", type="log", row=1, col=2)
            
            fig.update_layout(
                title=f'Concentratie vs Afstand - {model_type}<br>Y = {parameters["y_position"]}m',
                height=500,
                showlegend=True
            )
            
            return fig
            
        except Exception as e:
            # Fallback plot
            fig = go.Figure()
            fig.add_annotation(
                text=f"Fout bij maken lijnplots: {str(e)}",
                xref="paper", yref="paper",
                x=0.5, y=0.5, showarrow=False
            )
            return fig
    
    def create_comparison_plot(self, comparison_data: Dict[str, Dict[str, np.ndarray]],
                             parameters: Dict[str, Any]) -> go.Figure:
        """
        Maakt vergelijkingsplot tussen verschillende modellen
        
        Args:
            comparison_data: Dictionary met data voor elk model
            parameters: Modelparameters
            
        Returns:
            Plotly Figure object
        """
        fig = make_subplots(
            rows=1, cols=2,
            subplot_titles=['Lineaire Schaal', 'Logaritmische Schaal']
        )
        
        colors = {'classic': 'blue', 'reflected': 'red', 'deposition': 'green'}
        names = {
            'classic': 'Klassiek',
            'reflected': 'Reflectie', 
            'deposition': 'Depositie'
        }
        
        for model_key, data in comparison_data.items():
            if 'x' in data and 'z_1' in data:  # Z=1m data
                x = data['x']
                y = data['z_1']
                color = colors.get(model_key, 'black')
                name = names.get(model_key, model_key)
                
                # Lineaire plot
                fig.add_trace(
                    go.Scatter(
                        x=x, y=y,
                        mode='lines',
                        name=name,
                        line=dict(color=color, width=2)
                    ),
                    row=1, col=1
                )
                
                # Log plot
                fig.add_trace(
                    go.Scatter(
                        x=x, y=y,
                        mode='lines',
                        name=name,
                        line=dict(color=color, width=2),
                        showlegend=False
                    ),
                    row=1, col=2
                )
        
        # Update axes
        fig.update_xaxes(title_text="Afstand X (m)", row=1, col=1)
        fig.update_yaxes(title_text="Concentratie (µg/m³)", row=1, col=1)
        fig.update_xaxes(title_text="Afstand X (m)", type="log", row=1, col=2)
        fig.update_yaxes(title_text="Concentratie (µg/m³)", type="log", row=1, col=2)
        
        fig.update_layout(
            title=f'Model Vergelijking (Z=1m, Y={parameters["y_position"]}m)',
            height=500
        )
        
        return fig
    
    def create_deposition_plots(self, model, parameters):
        """
        Maakt depositieflux en cumulatieve depositie plots
        
        Args:
            model: GaussianPlumeModel instance
            parameters: Model parameters
            
        Returns:
            Plotly figure
        """
        try:
            # Bereken depositieflux data
            flux_data = model.calculate_deposition_flux(parameters)
            cumulative_data = model.calculate_cumulative_deposition(parameters)
            
            # Maak subplots
            fig = make_subplots(
                rows=2, cols=2,
                subplot_titles=[
                    'Depositieflux (kg/ha/jaar)',
                    'Depositieflux vs Afstand',
                    'Cumulatieve Depositie vs Afstand',
                    'Depositiesnelheid'
                ],
                specs=[[{"type": "heatmap"}, {"type": "scatter"}],
                       [{"type": "scatter"}, {"type": "scatter"}]]
            )
            
            # 1. Heatmap van depositieflux
            fig.add_trace(
                go.Heatmap(
                    x=flux_data['x_vals'],
                    y=flux_data['y_vals'],
                    z=flux_data['flux_kg_ha_yr'],
                    colorscale='Viridis',
                    colorbar=dict(title="kg/ha/jaar", x=0.48)
                ),
                row=1, col=1
            )
            
            # 2. Depositieflux vs afstand (centerline)
            centerline_idx = len(flux_data['y_vals']) // 2
            centerline_flux = flux_data['flux_kg_ha_yr'][centerline_idx, :]
            
            fig.add_trace(
                go.Scatter(
                    x=flux_data['x_vals'],
                    y=centerline_flux,
                    mode='lines',
                    name='Centerline Flux',
                    line=dict(color='blue', width=2)
                ),
                row=1, col=2
            )
            
            # 3. Cumulatieve depositie
            fig.add_trace(
                go.Scatter(
                    x=cumulative_data['x'],
                    y=cumulative_data['cumulative_deposition_kg_yr'],
                    mode='lines',
                    name='Cumulatieve Depositie',
                    line=dict(color='red', width=2)
                ),
                row=2, col=1
            )
            
            # 4. Depositiesnelheid (constant)
            vd_cm_s = cumulative_data['deposition_velocity_cm_s']
            fig.add_trace(
                go.Scatter(
                    x=[0, 2000],
                    y=[vd_cm_s, vd_cm_s],
                    mode='lines',
                    name=f'vd = {vd_cm_s:.2f} cm/s',
                    line=dict(color='green', width=3)
                ),
                row=2, col=2
            )
            
            # Update layout
            fig.update_xaxes(title_text="Afstand X (m)", row=1, col=1)
            fig.update_yaxes(title_text="Afstand Y (m)", row=1, col=1)
            fig.update_xaxes(title_text="Afstand X (m)", row=1, col=2)
            fig.update_yaxes(title_text="Flux (kg/ha/jaar)", row=1, col=2)
            fig.update_xaxes(title_text="Afstand X (m)", row=2, col=1)
            fig.update_yaxes(title_text="Cumulatieve Depositie (kg/jaar)", row=2, col=1)
            fig.update_xaxes(title_text="Afstand X (m)", row=2, col=2)
            fig.update_yaxes(title_text="Depositiesnelheid (cm/s)", row=2, col=2)
            
            fig.update_layout(
                height=800,
                title_text="Depositie Analyse",
                showlegend=False
            )
            
            return fig
            
        except Exception as e:
            # Fallback plot bij fout
            fig = go.Figure()
            fig.add_annotation(
                text=f"Fout bij maken depositie plots: {str(e)}",
                xref="paper", yref="paper",
                x=0.5, y=0.5, showarrow=False
            )
            return fig
    
    def create_data_export(self, model, model_type: str, parameters: Dict[str, Any]) -> pd.DataFrame:
        """
        Maakt DataFrame voor data export
        
        Args:
            model: GaussianPlumeModel instance
            model_type: Type model
            parameters: Modelparameters
            
        Returns:
            Pandas DataFrame met resultaten
        """
        try:
            # Bereken lijndata
            line_data = model.calculate_line_data(model_type, parameters)
            
            # Maak DataFrame
            df_data = {'x_distance_m': line_data['x']}
            
            # Voeg concentraties toe voor verschillende hoogtes
            for key in line_data.keys():
                if key.startswith('z_'):
                    height = key.split('_')[1]
                    df_data[f'concentration_z{height}m_ug_m3'] = line_data[key]
            
            df = pd.DataFrame(df_data)
            
            # Voeg metadata toe
            metadata = {
                'model_type': model_type,
                'n_cows': parameters['n_cows'],
                'emission_per_cow_g_s': parameters['emission_per_cow'],
                'wind_speed_m_s': parameters['wind_speed'],
                'source_height_m': parameters['source_height'],
                'stability_class': parameters['stability_class'],
                'y_position_m': parameters['y_position']
            }
            
            if model_type == "deposition":
                metadata.update({
                    'r_a_s_m': parameters.get('r_a', 116),
                    'r_b_s_m': parameters.get('r_b', 0),
                    'r_c_s_m': parameters.get('r_c', 0),
                    'deposition_velocity_m_s': model.calculate_deposition_velocity(
                        parameters.get('r_a', 116), parameters.get('r_b', 0), parameters.get('r_c', 0)
                    )
                })
            
            # Voeg metadata als eerste rijen toe
            for key, value in metadata.items():
                df.loc[-1, key] = value
                df.index = df.index + 1
                df = df.sort_index()
            
            return df
            
        except Exception as e:
            # Fallback DataFrame
            return pd.DataFrame({'error': [f'Fout bij data export: {str(e)}']})


    
    def create_monte_carlo_line_plots(self, mc_results: Dict[str, Any], 
                                    parameters: Dict[str, Any], model_type: str) -> go.Figure:
        """
        Maakt Monte Carlo lijnplots met onzekerheidsbanken
        
        Args:
            mc_results: Monte Carlo resultaten van MonteCarloAnalysis
            parameters: Modelparameters
            model_type: Type model
            
        Returns:
            Plotly Figure object met onzekerheidsbanken
        """
        x = mc_results['x_vals']
        z_heights = mc_results['z_heights']
        statistics = mc_results['statistics']
        
        # Maak subplots (linear en log)
        fig = make_subplots(
            rows=1, cols=2,
            subplot_titles=('Lineaire schaal', 'Logaritmische schaal'),
            x_title='Afstand van bron (m)',
            shared_yaxes=False
        )
        
        # Kleurenschema voor verschillende hoogtes
        colors = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd']
        
        for i, z in enumerate(z_heights):
            key = f'z_{z}'
            stats = statistics[key]
            color = colors[i % len(colors)]
            
            # Haal statistieken op
            mean = stats['mean']
            band_1sigma = stats['bands']['1sigma']
            band_2sigma = stats['bands']['2sigma']
            
            # Naam voor legenda
            name = f'Z = {z}m'
            
            # === LINEAIRE PLOT (kolom 1) ===
            
            # 2σ band (95% interval) - lichtste kleur
            fig.add_trace(go.Scatter(
                x=np.concatenate([x, x[::-1]]),
                y=np.concatenate([band_2sigma[1], band_2sigma[0][::-1]]),
                fill='toself',
                fillcolor=f'rgba{self._hex_to_rgba(color, 0.2)}',
                line=dict(color='rgba(255,255,255,0)'),
                name=f'{name} ±2σ (95%)',
                legendgroup=f'group_{i}',
                showlegend=True,
                hoverinfo='skip'
            ), row=1, col=1)
            
            # 1σ band (68% interval) - donkerdere kleur
            fig.add_trace(go.Scatter(
                x=np.concatenate([x, x[::-1]]),
                y=np.concatenate([band_1sigma[1], band_1sigma[0][::-1]]),
                fill='toself',
                fillcolor=f'rgba{self._hex_to_rgba(color, 0.4)}',
                line=dict(color='rgba(255,255,255,0)'),
                name=f'{name} ±1σ (68%)',
                legendgroup=f'group_{i}',
                showlegend=True,
                hoverinfo='skip'
            ), row=1, col=1)
            
            # Gemiddelde lijn - dikke lijn
            fig.add_trace(go.Scatter(
                x=x,
                y=mean,
                mode='lines',
                line=dict(color=color, width=3),
                name=f'{name} gemiddelde',
                legendgroup=f'group_{i}',
                showlegend=True,
                hovertemplate=f'<b>{name}</b><br>' +
                             'Afstand: %{x:.0f} m<br>' +
                             'Concentratie: %{y:.2f} µg/m³<extra></extra>'
            ), row=1, col=1)
            
            # === LOGARITMISCHE PLOT (kolom 2) ===
            
            # 2σ band
            fig.add_trace(go.Scatter(
                x=np.concatenate([x, x[::-1]]),
                y=np.concatenate([band_2sigma[1], band_2sigma[0][::-1]]),
                fill='toself',
                fillcolor=f'rgba{self._hex_to_rgba(color, 0.2)}',
                line=dict(color='rgba(255,255,255,0)'),
                name=f'{name} ±2σ',
                legendgroup=f'group_{i}',
                showlegend=False,
                hoverinfo='skip'
            ), row=1, col=2)
            
            # 1σ band
            fig.add_trace(go.Scatter(
                x=np.concatenate([x, x[::-1]]),
                y=np.concatenate([band_1sigma[1], band_1sigma[0][::-1]]),
                fill='toself',
                fillcolor=f'rgba{self._hex_to_rgba(color, 0.4)}',
                line=dict(color='rgba(255,255,255,0)'),
                name=f'{name} ±1σ',
                legendgroup=f'group_{i}',
                showlegend=False,
                hoverinfo='skip'
            ), row=1, col=2)
            
            # Gemiddelde lijn
            fig.add_trace(go.Scatter(
                x=x,
                y=mean,
                mode='lines',
                line=dict(color=color, width=3),
                name=f'{name} gemiddelde',
                legendgroup=f'group_{i}',
                showlegend=False,
                hovertemplate=f'<b>{name}</b><br>' +
                             'Afstand: %{x:.0f} m<br>' +
                             'Concentratie: %{y:.2f} µg/m³<extra></extra>'
            ), row=1, col=2)
        
        # Update layout
        fig.update_layout(
            title=f'Monte Carlo Onzekerheidsanalyse - {model_type}<br>' +
                  f'<sub>Simulaties: {mc_results["n_simulations"]}, ' +
                  f'Emissie: {mc_results["parameter_info"]["emission_mean"]:.6f}±{mc_results["parameter_info"]["emission_std"]:.6f} g/s, ' +
                  f'Wind: {mc_results["parameter_info"]["wind_mean"]:.1f}±{mc_results["parameter_info"]["wind_std"]:.1f} m/s</sub>',
            height=600,
            width=1200,
            legend=dict(
                orientation="v",
                yanchor="top",
                y=1,
                xanchor="left",
                x=1.02
            )
        )
        
        # Update axes
        fig.update_xaxes(title_text="Afstand van bron (m)", type="linear", row=1, col=1)
        fig.update_xaxes(title_text="Afstand van bron (m)", type="log", row=1, col=2)
        fig.update_yaxes(title_text="Concentratie (µg/m³)", type="linear", row=1, col=1)
        fig.update_yaxes(title_text="Concentratie (µg/m³)", type="log", row=1, col=2)
        
        return fig
    
    def _hex_to_rgba(self, hex_color: str, alpha: float) -> str:
        """
        Converteer hex kleur naar rgba string
        
        Args:
            hex_color: Hex kleur (bijv. '#1f77b4')
            alpha: Alpha waarde (0-1)
            
        Returns:
            RGBA string voor Plotly
        """
        # Verwijder # als aanwezig
        hex_color = hex_color.lstrip('#')
        
        # Converteer naar RGB
        r = int(hex_color[0:2], 16)
        g = int(hex_color[2:4], 16)
        b = int(hex_color[4:6], 16)
        
        return f'({r},{g},{b},{alpha})'
    
    def create_monte_carlo_comparison(self, mc_results_dict: Dict[str, Dict[str, Any]], 
                                    parameters: Dict[str, Any]) -> go.Figure:
        """
        Vergelijkt verschillende modellen met Monte Carlo onzekerheid
        
        Args:
            mc_results_dict: Dictionary met MC resultaten per model
            parameters: Modelparameters
            
        Returns:
            Plotly Figure object met model vergelijking
        """
        fig = go.Figure()
        
        # Kleurenschema voor modellen
        model_colors = {
            'classic': '#1f77b4',
            'reflected': '#ff7f0e', 
            'deposition': '#2ca02c'
        }
        
        model_names = {
            'classic': 'Klassiek',
            'reflected': 'Reflectie',
            'deposition': 'Depositie'
        }
        
        # Plot voor elke model op z=1m
        for model_type, mc_results in mc_results_dict.items():
            if mc_results is None:
                continue
                
            x = mc_results['x_vals']
            stats = mc_results['statistics']['z_1']  # Focus op z=1m
            color = model_colors.get(model_type, '#666666')
            name = model_names.get(model_type, model_type)
            
            mean = stats['mean']
            band_1sigma = stats['bands']['1sigma']
            
            # 1σ band
            fig.add_trace(go.Scatter(
                x=np.concatenate([x, x[::-1]]),
                y=np.concatenate([band_1sigma[1], band_1sigma[0][::-1]]),
                fill='toself',
                fillcolor=f'rgba{self._hex_to_rgba(color, 0.3)}',
                line=dict(color='rgba(255,255,255,0)'),
                name=f'{name} ±1σ',
                legendgroup=model_type,
                showlegend=True,
                hoverinfo='skip'
            ))
            
            # Gemiddelde lijn
            fig.add_trace(go.Scatter(
                x=x,
                y=mean,
                mode='lines',
                line=dict(color=color, width=3),
                name=f'{name} gemiddelde',
                legendgroup=model_type,
                showlegend=True,
                hovertemplate=f'<b>{name}</b><br>' +
                             'Afstand: %{x:.0f} m<br>' +
                             'Concentratie: %{y:.2f} µg/m³<extra></extra>'
            ))
        
        fig.update_layout(
            title='Monte Carlo Model Vergelijking (Z = 1m)<br>' +
                  '<sub>Onzekerheidsbanken tonen ±1σ interval</sub>',
            xaxis_title='Afstand van bron (m)',
            yaxis_title='Concentratie (µg/m³)',
            xaxis_type='log',
            yaxis_type='log',
            height=600,
            width=1000
        )
        
        return fig

