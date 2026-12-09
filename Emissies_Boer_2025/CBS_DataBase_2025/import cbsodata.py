import cbsodata
import pandas as pd
from tqdm import tqdm

# Stap 1: Download de volledige dataset
table_id = '80783ned'
print("Starten met downloaden van dataset", table_id, "...")

try:
    data = cbsodata.get_data(table_id)
except Exception as e:
    print(f"Fout bij het downloaden van data: {e}")
    exit(1)

if not data:
    print("Geen data ontvangen van CBS. Controleer de table_id of internetverbinding.")
    exit(1)

print(f"Data succesvol gedownload! Aantal records: {len(data)}")
df = pd.DataFrame(data)

# Stap 2: Haal metadata op voor eenheden en beschrijvingen (optioneel, voor uitbreiding)
meta = cbsodata.get_meta(table_id, 'TypedDataSet')
print("Metadata opgehaald voor eenheden en beschrijvingen.")

# Stap 3: Identificeer ID-kolommen en meetkolommen
id_vars = ['ID', 'Bedrijfstypen', 'RegioS', 'Perioden']
measure_vars = [col for col in df.columns if col not in id_vars]
print(f"Aantal meetkolommen gevonden: {len(measure_vars)}")

# Stap 4: Zet om naar long format met voortgangsteller
processed_data = []
for _, row in tqdm(df.iterrows(), total=len(df), desc="Data omzetten naar long format"):
    for measure in measure_vars:
        value = row[measure]
        if pd.notna(value):  # Alleen niet-NaN waarden verwerken
            processed_data.append({
                'Bedrijfstypen': row['Bedrijfstypen'],
                'RegioS': row['RegioS'],
                'Perioden': row['Perioden'],
                'Category': measure,
                'Value': value,
                'Year': int(row['Perioden'][:4]),
                'Unit': 'unknown'  # Placeholder; kan worden uitgebreid met metadata
            })

df_long = pd.DataFrame(processed_data)
print(f"Data omgezet naar long format: {len(df_long)} rijen verwerkt.")

# Stap 5: Controleer of er data is
if df_long.empty:
    print("Geen data omgezet naar long format. Controleer de inputdata.")
    exit(1)

# Stap 6: Sla op als CSV
output_file = 'cbs_80783ned_structured.csv'
df_long.to_csv(output_file, index=False)

print(f"Gestructureerde CSV succesvol aangemaakt: {output_file}")
print("Kolommen in output:", df_long.columns.tolist())
print(f"Totaal aantal rijen in CSV: {len(df_long)}")
print(f"Aantal unieke jaren: {df_long['Year'].nunique()}")
print(f"Aantal unieke provincies: {df_long['RegioS'].nunique()}")
print(f"Aantal unieke categorieën: {df_long['Category'].nunique()}")