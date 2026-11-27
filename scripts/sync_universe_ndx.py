"""
TRUTHLINE // 나스닥 100 구성종목 자동 동기화 유틸리티
매년 12월 나스닥 100 정기 리밸런싱 또는 수시 편입/편출 시 실행:
  python scripts/sync_universe_ndx.py
- Wikipedia 나스닥 100 구성종목 표에서 최신 티커/기업명/섹터를 가져와
  config/custom_watchlist.json (고거래량 ETF + 비나스닥100 고거래량 + 제외 종목)과 자동 병합
- SEC 공식 company_tickers.json으로 CIK 자동 매핑 후 config/universe.json 갱신
"""

from __future__ import annotations

import io
from typing import Any

import pandas as pd

from common import (
    CONFIG_DIR,
    get_sec_session,
    get_web_session,
    load_json,
    load_sec_ticker_to_cik_map,
    resolve_cik,
    save_json,
)

GICS_TO_DAMODARAN = {
    "Information Technology": ("Software", "Software"),
    "Communication Services": ("Communication", "Entertainment"),
    "Consumer Discretionary": ("Consumer", "Consumer Retail"),
    "Consumer Staples": ("Consumer Staples", "Consumer Retail"),
    "Health Care": ("Healthcare", "Healthcare"),
    "Industrials": ("Industrials", "Industrials"),
    "Energy": ("Energy", "Energy"),
    "Utilities": ("Utilities", "Energy"),
    "Materials": ("Materials", "Industrials"),
    "Financials": ("Financials", "Financials"),
    "Real Estate": ("Real Estate", "Software"),
}


def sync_nasdaq100() -> list[dict[str, Any]]:
    existing = {r["ticker"]: r for r in load_json(CONFIG_DIR / "universe.json", [])}
    custom = load_json(CONFIG_DIR / "custom_watchlist.json", {})
    exclude = set(custom.get("exclude_tickers", ["BRK-B", "GOOG"]))

    web_sess = get_web_session()
    sec_sess = get_sec_session()
    sec_map = load_sec_ticker_to_cik_map(sec_sess, force_refresh=True)

    r = web_sess.get("https://en.wikipedia.org/wiki/Nasdaq-100", timeout=20)
    r.raise_for_status()
    tables = pd.read_html(io.StringIO(r.text))

    ndx_df = None
    for tbl in tables:
        cols = {str(c).strip().lower() for c in tbl.columns}
        if ("ticker" in cols or "symbol" in cols) and len(tbl) >= 95:
            ndx_df = tbl
            break
    if ndx_df is None:
        raise RuntimeError("Could not locate Nasdaq-100 constituents table on Wikipedia.")

    t_col = next(c for c in ndx_df.columns if str(c).strip().lower() in ("ticker", "symbol"))
    c_col = next((c for c in ndx_df.columns if "company" in str(c).lower()), ndx_df.columns[0])
    s_col = next((c for c in ndx_df.columns if "sector" in str(c).lower() or "industry" in str(c).lower()), None)

    merged: list[dict[str, Any]] = []
    seen: set[str] = set()

    # 1) High-volume ETFs first
    for etf in custom.get("etfs", []):
        tk = etf["ticker"].upper()
        if tk not in seen and tk not in exclude:
            seen.add(tk)
            merged.append(etf)

    # 2) Live Nasdaq-100 constituents
    ndx_count = 0
    for _, row in ndx_df.iterrows():
        tk = str(row[t_col]).strip().upper().replace(".", "-")
        if not tk or tk in seen or tk in exclude:
            continue
        seen.add(tk)
        ndx_count += 1
        if tk in existing:
            item = dict(existing[tk])
            item["index_group"] = "NASDAQ100"
            item["cik"] = resolve_cik(tk, item.get("cik"), sec_map)
        else:
            raw_sec = str(row[s_col]).strip() if s_col is not None else "Information Technology"
            sec_label, dam_ind = GICS_TO_DAMODARAN.get(raw_sec, ("Technology", "Software"))
            item = {
                "ticker": tk,
                "name": str(row[c_col]).strip(),
                "type": "Equity",
                "index_group": "NASDAQ100",
                "sector": sec_label,
                "theme": raw_sec,
                "damodaran_industry": dam_ind,
                "cik": resolve_cik(tk, None, sec_map),
            }
        merged.append(item)

    # 3) Non-NDX high-volume custom equities (SPCX, ANT, TSM, ORCL, etc.)
    non_ndx_count = 0
    for row in custom.get("non_ndx_highvol", []):
        tk = row["ticker"].upper()
        if tk in seen or tk in exclude:
            continue
        seen.add(tk)
        non_ndx_count += 1
        item = dict(row)
        item["cik"] = resolve_cik(tk, item.get("cik"), sec_map)
        merged.append(item)

    save_json(CONFIG_DIR / "universe.json", merged, indent=2)
    print(f"[Sync NDX] Updated config/universe.json -> total={len(merged)} (ETFs={len(custom.get('etfs', []))}, NDX={ndx_count}, Non-NDX={non_ndx_count})")
    return merged


if __name__ == "__main__":
    sync_nasdaq100()
