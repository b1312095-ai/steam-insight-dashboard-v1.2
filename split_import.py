
from pathlib import Path
import sqlite3

SOURCE = Path("games_import.sql")
SCHEMA = Path("migrations/0001_schema.sql")
OUTPUT = Path("scripts/import_batches")
BATCH_SIZE = 500

# 在記憶體建立臨時資料庫
conn = sqlite3.connect(":memory:")

try:
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))
    conn.executescript(SOURCE.read_text(encoding="utf-8"))

    total = conn.execute(
        "SELECT COUNT(*) FROM games"
    ).fetchone()[0]

    unique_ids = conn.execute(
        "SELECT COUNT(DISTINCT AppID) FROM games"
    ).fetchone()[0]

    if total != 30624 or unique_ids != total:
        raise ValueError(
            f"資料驗證失敗：總筆數 {total}，不同 AppID {unique_ids}"
        )

    OUTPUT.mkdir(parents=True, exist_ok=True)

    for old_file in OUTPUT.glob("batch_*.sql"):
        old_file.unlink()

    columns = [
        row[1]
        for row in conn.execute("PRAGMA table_info(games)")
    ]

    quoted_columns = ", ".join(
        '"' + col.replace('"', '""') + '"'
        for col in columns
    )

    cursor = conn.execute(
        f"SELECT {quoted_columns} FROM games ORDER BY AppID"
    )

    batch_no = 0
    exported = 0

    while True:
        records = cursor.fetchmany(BATCH_SIZE)
        if not records:
            break

        lines = []

        for record in records:
            values = []
            for value in record:
                if value is None:
                    values.append("NULL")
                elif isinstance(value, str):
                    values.append(
                        "'" + value.replace("'", "''") + "'"
                    )
                elif isinstance(value, (int, float)):
                    values.append(str(value))
                else:
                    raise TypeError(f"不支援的資料型態：{type(value)}")

            lines.append(
                f"INSERT INTO games ({quoted_columns}) VALUES "
                f"({', '.join(values)});"
            )

       

        batch_no += 1
        exported += len(records)

        path = OUTPUT / f"batch_{batch_no:03d}.sql"
        path.write_text("\n".join(lines), encoding="utf-8")

    if exported != total:
        raise ValueError(
            f"匯出筆數不一致：預期 {total}，實際 {exported}"
        )

    print(f"原始資料筆數：{total:,}")
    print(f"不同 AppID 數量：{unique_ids:,}")
    print(f"每批資料筆數：{BATCH_SIZE:,}")
    print(f"產生批次數量：{batch_no}")
    print(f"批次匯出總筆數：{exported:,}")
    print(f"輸出資料夾：{OUTPUT}")

finally:
    conn.close()
