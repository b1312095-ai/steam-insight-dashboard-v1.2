"""Validate the Steam master workbook before importing it into Cloudflare D1.
Run: python scripts/validate_dataset.py /path/to/Steam_PowerBI專用對齊資料集.xlsx
"""
from pathlib import Path
import sys
import pandas as pd

src = Path(sys.argv[1] if len(sys.argv) > 1 else 'Steam_PowerBI專用對齊資料集.xlsx')
if not src.exists():
    raise SystemExit(f'找不到資料檔：{src}')

df = pd.read_excel(src, sheet_name='Steam_PBI_主資料表')
required = [
    'AppID','Name','Release_Year','Est_Owners_Mid','Est_Revenue','Price',
    'Price_Tier','Monetization_Model','Windows','Mac','Linux','Positive',
    'Negative','Total_Reviews','Positive_Rate','Discount','Studio_Tier','Primary_Genre'
]
missing = [c for c in required if c not in df.columns]
if missing:
    raise SystemExit('缺少必要欄位：' + ', '.join(missing))

checks = []
def check(name, bad_count, detail=''):
    checks.append((name, int(bad_count), detail))

check('AppID 唯一且不為空', df['AppID'].isna().sum() + df['AppID'].duplicated().sum())
check('遊戲名稱不為空', df['Name'].isna().sum())
check('價格不得為負數', (df['Price'].dropna() < 0).sum())
check('總評論數公式', (df['Total_Reviews'] != df['Positive'].fillna(0) + df['Negative'].fillna(0)).sum())
valid_reviews = df['Total_Reviews'].fillna(0) > 0
rate_expected = df.loc[valid_reviews, 'Positive'] / df.loc[valid_reviews, 'Total_Reviews']
rate_diff = (df.loc[valid_reviews, 'Positive_Rate'] - rate_expected).abs()
check('好評率公式（容差 1e-8）', (rate_diff > 1e-8).sum() + df.loc[valid_reviews, 'Positive_Rate'].isna().sum())
valid_revenue = df['Price'].notna() & df['Est_Owners_Mid'].notna()
revenue_diff = (df.loc[valid_revenue, 'Est_Revenue'] - df.loc[valid_revenue, 'Price'] * df.loc[valid_revenue, 'Est_Owners_Mid']).abs()
check('預估營收公式（容差 0.01）', (revenue_diff > 0.01).sum() + df.loc[valid_revenue, 'Est_Revenue'].isna().sum())
check('折扣介於 0–100', ((df['Discount'].dropna() < 0) | (df['Discount'].dropna() > 100)).sum())
check('價格區間標籤完整', (~df['Price_Tier'].isin(['免費','$1-9','$10-29','$30-49','$50+'])).sum())
check('收費模型標籤完整', (~df['Monetization_Model'].isin(['免費 F2P','付費 Paid'])).sum())
check('工作室類型標籤完整', (~df['Studio_Tier'].isin(['獨立','非獨立'])).sum())
platform_values = {(1,0,0),(1,1,0),(1,0,1),(1,1,1),(0,1,0),(0,1,1),(0,0,1)}
platform_rows = df[['Windows','Mac','Linux']].dropna().astype(int)
unknown_platforms = sum(tuple(x) not in platform_values for x in platform_rows.to_numpy())
check('平台組合可辨識（不含缺值）', unknown_platforms)

print(f'資料檔：{src.name}')
print(f'主資料表：{len(df):,} 筆；欄位：{len(df.columns)}')
for name, bad, detail in checks:
    print(f"{'PASS' if bad == 0 else 'FAIL'} | {name} | 異常 {bad:,} 筆 {detail}")

recent = df[df['Release_Year'].between(2016, 2025)]
weighted_rate = recent['Positive'].sum() / recent['Total_Reviews'].sum() if recent['Total_Reviews'].sum() else 0
print('\n2016–2025 核對摘要')
print(f'遊戲數：{len(recent):,}')
print(f'全體平均價格（免費以 US$0 納入）：US${recent.Price.mean():.5f}')
print(f'付費遊戲平均價格：US${recent.loc[recent.Price > 0, "Price"].mean():.5f}')
print(f'加權好評率：{weighted_rate:.6%}')
print(f'遊戲平均好評率：{recent.Positive_Rate.mean():.6%}')
print(f'評論總數：{recent.Total_Reviews.sum():,}')
print(f'預估營收加總：US${recent.Est_Revenue.sum():,.0f}')

failed = [x for x in checks if x[1] > 0]
if failed:
    raise SystemExit(f'驗證失敗：{len(failed)} 項檢查未通過。')
print('\n全部資料品質檢查通過。')
