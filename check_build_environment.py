#!/usr/bin/env python3
"""Check the local Node/npm setup and npm registry DNS reachability."""
from __future__ import annotations
import shutil
import socket
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def version(command: str) -> str:
    exe = shutil.which(command)
    if not exe:
        return "未找到"
    try:
        p = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=10)
        return (p.stdout or p.stderr).strip() or f"exit={p.returncode}"
    except Exception as exc:
        return str(exc)

def main() -> int:
    print("Steam Dashboard 建置環境檢查")
    print("=" * 36)
    print("Node.js:", version("node"))
    print("npm:", version("npm"))
    print("package.json:", "存在" if (ROOT / "package.json").is_file() else "不存在")
    print("node_modules:", "已存在" if (ROOT / "node_modules").is_dir() else "尚未安裝")
    try:
        ips = sorted({x[4][0] for x in socket.getaddrinfo("registry.npmjs.org", 443, type=socket.SOCK_STREAM)})
        print("npm registry DNS: 通過", ", ".join(ips[:3]))
    except OSError as exc:
        print("npm registry DNS: 失敗", repr(exc))
        print("請檢查網路、DNS、代理伺服器或防火牆，再重試 npm install。")
        return 2
    print("環境檢查完成；這不代表 Vite build 已成功。請另行執行 npm install 與 npm run build。")
    return 0

if __name__ == "__main__":
    sys.exit(main())
