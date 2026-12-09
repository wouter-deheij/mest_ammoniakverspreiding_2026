import streamlit as st
import subprocess
import psutil
import os
import time
import json
from pathlib import Path

# Configuratie van de apps
APPS_CONFIG = {
    "NOG OPEN": {
        "title": "Emissie Registratie Autoriteit",
        "description": "Officiele emissiecijfers ammoniak per sector en provincie",
        "file": "/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/Emissie_Registratie_Authoriteit/STREAMLIT_EmissieRegistratie_xls_v3.py",
        "port": 8502,
        "color": "#FF6B6B"  # Rood
    },
     "De mestkelder": {
        "title": "De mestkelder & chemie v1.5",
        "description": "Ureum naar TAN, \nMineralisatie van Organische N naar TAN",
        "file": "/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/De_mest_kelder_Chemie/Mestkelder_app_v1_5.py",
        "port": 8503,
        "color": "#4ECDC4"  # Turquoise
    },
    "Grenslaag": {
        "title": "Ammoniak emissies kelder naar stal v1.4",
        "description": "Grenslaag effecten en emissie\nvanuit mest naar stal lucht",
        "file": "/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/Ammoniak_naar_Stal_Lucht/Ammoniak_uit_Mest_v1_4.py", 
        "port": 8504,
        "color": "#45B7D1"  # Blauw
    },
    "Gaussian": {
        "title": "Gaussian Plume verspreiding v2.2",
        "description": "Verspreiding rondom de stal\n zonder en met reflectier en/of depositie",
        "file": "/Users/deheij/Library/CloudStorage/Dropbox/DeHeijCode/Code/Emissies_Boer_2025/Gaussian_Plumes/streamlit_app.py",
        "port": 8505,
        "color": "#96CEB4"  # Groen
    }
}

# Bestand om proces-informatie op te slaan
PROCESS_FILE = "running_processes.json"

def load_processes():
    """Laad opgeslagen proces-informatie"""
    if os.path.exists(PROCESS_FILE):
        try:
            with open(PROCESS_FILE, 'r') as f:
                return json.load(f)
        except:
            return {}
    return {}

def save_processes(processes):
    """Sla proces-informatie op"""
    with open(PROCESS_FILE, 'w') as f:
        json.dump(processes, f)

def is_process_running(pid):
    """Controleer of een proces nog actief is"""
    if pid is None:
        return False
    try:
        return psutil.pid_exists(pid)
    except:
        return False

def start_streamlit_app(app_key, app_config):
    """Start een Streamlit-app"""
    try:
        # Controleer of het bestand bestaat
        if not os.path.exists(app_config["file"]):
            st.error(f"Bestand {app_config['file']} niet gevonden!")
            return None
            
        # Start het proces
        process = subprocess.Popen([
            "streamlit", "run", app_config["file"], 
            "--server.port", str(app_config["port"]),
            "--server.headless", "true"
        ])
        
        # Sla proces-informatie op
        processes = load_processes()
        processes[app_key] = {
            "pid": process.pid,
            "port": app_config["port"],
            "file": app_config["file"]
        }
        save_processes(processes)
        
        return process.pid
    except Exception as e:
        st.error(f"Fout bij starten van {app_config['title']}: {str(e)}")
        return None

def kill_streamlit_app(app_key):
    """Stop een Streamlit-app"""
    try:
        processes = load_processes()
        if app_key in processes:
            pid = processes[app_key]["pid"]
            if is_process_running(pid):
                # Probeer het proces netjes te stoppen
                try:
                    process = psutil.Process(pid)
                    process.terminate()
                    # Wacht even en forceer als nodig
                    time.sleep(2)
                    if process.is_running():
                        process.kill()
                except:
                    pass
            
            # Verwijder uit opgeslagen processen
            del processes[app_key]
            save_processes(processes)
            return True
    except Exception as e:
        st.error(f"Fout bij stoppen van app: {str(e)}")
        return False

def get_app_status(app_key):
    """Krijg de status van een app"""
    processes = load_processes()
    if app_key in processes:
        pid = processes[app_key]["pid"]
        if is_process_running(pid):
            return "running"
    return "stopped"

def create_app_card(app_key, app_config, col):
    """Maak een app-kaart in de gegeven kolom"""
    with col:
        # Status ophalen
        status = get_app_status(app_key)
        is_running = status == "running"
        
        # Status indicator
        status_color = "🟢" if is_running else "🔴"
        status_text = "Actief" if is_running else "Gestopt"
        
        # Container met aangepaste styling
        with st.container():
            st.markdown(f"""
            <div style="
                background-color: {app_config['color']}20;
                border: 2px solid {app_config['color']};
                border-radius: 10px;
                padding: 20px;
                margin: 10px 0;
                min-height: 200px;
            ">
                <h3 style="color: {app_config['color']}; margin-top: 0;">
                    {app_config['title']}
                </h3>
                <p style="color: #666; font-size: 14px; line-height: 1.4;">
                    {app_config['description'].replace(chr(10), '<br>')}
                </p>
                <div style="margin: 15px 0;">
                    <span style="font-size: 16px;">{status_color}</span>
                    <span style="margin-left: 8px; font-weight: bold;">
                        Status: {status_text}
                    </span>
                </div>
            </div>
            """, unsafe_allow_html=True)
            
            # Knoppen
            col1, col2 = st.columns(2)
            
            with col1:
                if st.button(f"▶️ Start", key=f"start_{app_key}", disabled=is_running):
                    with st.spinner(f"Starten van {app_config['title']}..."):
                        pid = start_streamlit_app(app_key, app_config)
                        if pid:
                            st.success(f"{app_config['title']} gestart op poort {app_config['port']}")
                            st.rerun()
                        
            with col2:
                if st.button(f"⏹️ Stop", key=f"kill_{app_key}", disabled=not is_running):
                    with st.spinner(f"Stoppen van {app_config['title']}..."):
                        if kill_streamlit_app(app_key):
                            st.success(f"{app_config['title']} gestopt")
                            st.rerun()
            
            # Link naar de app (als deze actief is)
            if is_running:
                processes = load_processes()
                port = processes[app_key]["port"]
                st.markdown(f"""
                <div style="margin-top: 10px;">
                    <a href="http://localhost:{port}" target="_blank" 
                       style="color: {app_config['color']}; text-decoration: none; font-weight: bold;">
                        🔗 Open {app_config['title']}
                    </a>
                </div>
                """, unsafe_allow_html=True)

def main():
    """Hoofdfunctie van de dashboard-app"""
    st.set_page_config(
        page_title="Streamlit App Dashboard",
        page_icon="🎛️",
        layout="wide"
    )
    
    # Titel en beschrijving
    st.title("Ammoniak in en rondom de stal - Food4Innovations (c)2025")
    st.markdown("Voorspelling van ammoniak emissies vanuit mest naar stal lucht en de mestkelder")
    
    # Refresh knop
    col1, col2, col3 = st.columns([1, 1, 8])
    with col1:
        if st.button("🔄 Ververs"):
            st.rerun()
    
    with col2:
        if st.button("🛑 Stop Alles"):
            with st.spinner("Stoppen van alle apps..."):
                for app_key in APPS_CONFIG.keys():
                    kill_streamlit_app(app_key)
                st.success("Alle apps gestopt")
                st.rerun()
    
    st.markdown("---")
    
    # App-kaarten in 2x2 grid
    row1_col1, row1_col2 = st.columns(2)
    row2_col1, row2_col2 = st.columns(2)
    
    columns = [row1_col1, row1_col2, row2_col1, row2_col2]
    app_keys = list(APPS_CONFIG.keys())
    
    for i, (app_key, app_config) in enumerate(APPS_CONFIG.items()):
        create_app_card(app_key, app_config, columns[i])
    
    # Footer met instructies
    st.markdown("---")
    st.markdown("""
    ### 📋 Instructies:
    - **Start**: Klik op de Start knop om een app te starten
    - **Stop**: Klik op de Stop knop om een actieve app te stoppen  
    - **Status**: 🟢 = App actief, 🔴 = App gestopt
    - **Link**: Klik op de link om naar een actieve app te gaan
    - **Ververs**: Update de status van alle apps
    - **Stop Alles**: Stop alle actieve apps tegelijk
    
    **Let op**: Zorg ervoor dat de Ammoniak emmissies app-bestanden in dezelfde map staan als dit dashboard:
    """)

if __name__ == "__main__":
    main()

