"""Convert the confirmed Excel master sheet to D1-compatible SQL inserts.
Run: python scripts/export_d1.py /path/to/Steam_PowerBI專用對齊資料集.xlsx
"""
import sys, sqlite3, pandas as pd
from pathlib import Path
src=Path(sys.argv[1] if len(sys.argv)>1 else 'Steam_PowerBI專用對齊資料集.xlsx')
out=Path('games_import.sql')
df=pd.read_excel(src,sheet_name='Steam_PBI_主資料表')
cols=['AppID','Name','Release_Date','Release_Year','Estimated_Owners','Est_Owners_Mid','Est_Revenue','Peak_CCU','Price','Price_Tier','Monetization_Model','Discount','Windows','Mac','Linux','Platform_Count','Positive','Negative','Total_Reviews','Positive_Rate','Negative_Rate','Studio_Tier','Primary_Genre','Genres','Has_AI','Developers','Publishers']
def val(x):
 if pd.isna(x): return 'NULL'
 if isinstance(x,(bool,)): return '1' if x else '0'
 if hasattr(x,'item'): x=x.item()
 if isinstance(x,str): return "'"+x.replace("'","''")+"'"
 return str(x)
with out.open('w',encoding='utf-8') as f:
 f.write('BEGIN TRANSACTION;\n')
 for start in range(0,len(df),100):
  chunk=df.iloc[start:start+100]
  f.write('INSERT INTO games ('+','.join(cols)+') VALUES\n')
  rows=[]
  for row in chunk[cols].itertuples(index=False,name=None):
   vals=[]
   for c,x in zip(cols,row):
    if c in ['Windows','Mac','Linux']: x=bool(x) if not pd.isna(x) else None
    vals.append(val(x))
   rows.append('('+','.join(vals)+')')
  f.write(',\n'.join(rows)+';\n')
 f.write('COMMIT;\n')
print(f'Exported {len(df):,} rows to {out}')
