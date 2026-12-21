"""Run a reproducible SQLite smoke test of the D1 schema + generated import SQL.
Usage: python scripts/test_local_import.py /path/to/Steam_PowerBI專用對齊資料集.xlsx
This validates the local import pipeline; it does not replace a real Cloudflare D1 test.
"""
from pathlib import Path
import math
import sqlite3
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'Steam_PowerBI專用對齊資料集.xlsx').resolve()
if not source.exists():
    raise SystemExit(f'找不到資料檔：{source}')

with tempfile.TemporaryDirectory(prefix='steam-d1-smoke-') as tmp:
    work = Path(tmp)
    subprocess.run(
        [sys.executable, str(ROOT / 'scripts' / 'export_d1.py'), str(source)],
        cwd=work, check=True,
    )
    db = sqlite3.connect(':memory:')
    db.executescript((ROOT / 'migrations' / '0001_schema.sql').read_text(encoding='utf-8'))
    db.executescript((work / 'games_import.sql').read_text(encoding='utf-8'))

    total, duplicates = db.execute('''
        SELECT COUNT(*), COUNT(*) - COUNT(DISTINCT AppID) FROM games
    ''').fetchone()
    recent = db.execute('''
        SELECT COUNT(*), AVG(Price), AVG(CASE WHEN Price > 0 THEN Price END),
               SUM(Positive) * 1.0 / NULLIF(SUM(Total_Reviews), 0),
               SUM(Total_Reviews), SUM(Est_Revenue)
        FROM games WHERE Release_Year BETWEEN 2016 AND 2025
    ''').fetchone()

    expected = {
        'all_rows': 30624,
        'recent_rows': 25585,
        'average_price': 5.82745397694,
        'paid_average_price': 6.76415071228,
        'weighted_positive_rate': 0.851014985619,
        'total_reviews': 96075844,
        'estimated_revenue': 59870457850.0,
    }
    actual = {
        'all_rows': total,
        'recent_rows': recent[0],
        'average_price': recent[1],
        'paid_average_price': recent[2],
        'weighted_positive_rate': recent[3],
        'total_reviews': recent[4],
        'estimated_revenue': recent[5],
    }
    assert duplicates == 0, f'AppID 重複：{duplicates}'
    for key, target in expected.items():
        value = actual[key]
        if isinstance(target, float):
            assert math.isclose(value, target, rel_tol=1e-10, abs_tol=1e-8), (key, value, target)
        else:
            assert value == target, (key, value, target)
        print(f'PASS | {key} | {value}')
    print('本機 SQLite 匯入冒煙測試全部通過；尚不代表 Cloudflare D1 已驗收。')
    db.close()
