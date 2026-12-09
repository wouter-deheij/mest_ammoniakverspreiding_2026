import cbsodata
import pandas as pd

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

# Stap 2: Haal metadata op voor eenheden en beschrijvingen
meta = cbsodata.get_meta(table_id, 'TypedDataSet')
print("Metadata opgehaald voor eenheden en beschrijvingen.")

# Debug: Toon de eerste metadata entry om de structuur te inspecteren
if meta:
    print("Structuur van de eerste metadata entry:", meta[0])
else:
    print("Geen metadata beschikbaar.")

# Stap 3: Identificeer meetkolommen (categorieën)
id_vars = ['ID', 'Bedrijfstypen', 'RegioS', 'Perioden']
measure_vars = [col for col in df.columns if col not in id_vars]
print(f"Aantal categorieën gevonden: {len(measure_vars)}")

# Stap 4: Maak een DataFrame met categorieën en metadata
categories_data = []
for col in measure_vars:
    # Zoek bijbehorende metadata (gebruik 'Name' in plaats van 'Key')
    meta_row = next((row for row in meta if row.get('Name') == col), None)
    if meta_row:
        category_info = {
            'Category': col,
            'Title': meta_row.get('Title', ''),
            'Unit': meta_row.get('Unit', 'unknown'),
            'Description': meta_row.get('Description', '')
        }
    else:
        category_info = {
            'Category': col,
            'Title': '',
            'Unit': 'unknown',
            'Description': ''
        }
    categories_data.append(category_info)

categories_df = pd.DataFrame(categories_data)

# Stap 5: Sla op als CSV
output_file = 'cbs_80783ned_categories.csv'
categories_df.to_csv(output_file, index=False)

print(f"Categorieën CSV succesvol aangemaakt: {output_file}")
print("Kolommen in output:", categories_df.columns.tolist())
print(f"Totaal aantal categorieën: {len(categories_df)}")
print("\nVoorbeeld van de eerste paar categorieën:")
print(categories_df.head().to_string())