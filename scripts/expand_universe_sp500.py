"""
TRUTHLINE v15.18 // Phase 4 커버리지 확장 유틸리티 (139종목 -> S&P 500 + NASDAQ 100 ~550종목)
사용법:
  1) 미리보기 (파일 덮어쓰기 안 함): python scripts/expand_universe_sp500.py --dry-run
  2) 실제 적용 (백업 자동 생성):   python scripts/expand_universe_sp500.py --apply
주의:
  - 기존 config/universe.json의 커스텀 종목(ETF·크립토·커스텀 테마)은 100% 그대로 보존합니다.
  - 새로 추가되는 S&P 500 종목은 GICS 섹터를 TRUTHLINE 섹터명과 자동 매핑합니다.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import shutil
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
UNIVERSE_PATH = ROOT_DIR / "config" / "universe.json"

GICS_TO_TL_SECTOR = {
    "Information Technology": "Software",
    "Communication Services": "Communication",
    "Consumer Discretionary": "Consumer",
    "Consumer Staples": "Consumer Staples",
    "Health Care": "Healthcare",
    "Financials": "Financials",
    "Industrials": "Industrials",
    "Energy": "Energy",
    "Materials": "Materials",
    "Real Estate": "Real Estate",
    "Utilities": "Utilities",
}

SP500_CSV_URL = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv"


def fetch_sp500_constituents() -> list[dict[str, str]]:
    req = urllib.request.Request(SP500_CSV_URL, headers={"User-Agent": "TRUTHLINE-Universe/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        text = resp.read().decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(text)))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="변경 수만 확인하고 저장하지 않음")
    parser.add_argument("--apply", action="store_true", help="config/universe.json에 실제 반영 (백업 생성)")
    args = parser.parse_args()

    if not UNIVERSE_PATH.exists():
        raise FileNotFoundError(f"Not found: {UNIVERSE_PATH}")

    raw = json.loads(UNIVERSE_PATH.read_text(encoding="utf-8"))
    is_list = isinstance(raw, list)
    existing: list[dict[str, Any]] = raw if is_list else raw.get("tickers", [])
    existing_syms = {str(x.get("ticker", "")).upper() for x in existing}

    sp500 = fetch_sp500_constituents()
    added: list[dict[str, Any]] = []
    for row in sp500:
        sym = (row.get("Symbol") or "").strip().upper().replace(".", "-")
        if not sym or sym in existing_syms:
            continue
        name = (row.get("Security") or sym).strip()
        gics = (row.get("GICS Sector") or "Industrials").strip()
        sub_ind = (row.get("GICS Sub-Industry") or gics).strip()
        tl_sector = "Semiconductors" if "Semiconductor" in sub_ind else GICS_TO_TL_SECTOR.get(gics, "Industrials")
        added.append({
            "ticker": sym,
            "name": name,
            "type": "Equity",
            "index_group": "SP500",
            "sector": tl_sector,
            "theme": sub_ind[:36],
            "damodaran_industry": "Market",
        })
        existing_syms.add(sym)

    print(f"[Universe] Existing: {len(existing)} | New S&P 500 to add: {len(added)} | Total: {len(existing) + len(added)}")
    if not args.apply:
        print("[Universe] Dry-run complete. Use --apply to update config/universe.json (backup will be created).")
        return

    backup = UNIVERSE_PATH.with_suffix(".backup.json")
    shutil.copy2(UNIVERSE_PATH, backup)
    merged = existing + added
    if is_list:
        UNIVERSE_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        raw["tickers"] = merged
        UNIVERSE_PATH.write_text(json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[Universe] Saved {len(merged)} symbols to {UNIVERSE_PATH} (backup: {backup.name}).")


if __name__ == "__main__":
    main()
