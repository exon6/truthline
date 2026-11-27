"""
TRUTHLINE // 글로벌 거시경제 레짐 + 미국 국채 수익률 곡선 + 주간 캘린더 엔진
100% 무료 소스:
  - FRED 공식 API (FRED_API_KEY 선택사항) OR 무키 공개 CSV(fredgraph.csv) 자동 폴백
  - VIX / DXY: yfinance
  - 주간 거시경제 캘린더: ForexFactory 공개 주간 JSON 피드
  - 커버 50종목 실적 발표 일정: yfinance earnings_dates
"""

from __future__ import annotations

import io
import os
from datetime import date, datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
try:
    import yfinance as yf
except ImportError:
    yf = None  # type: ignore

from common import (
    DATA_DIR,
    get_fred_session,
    get_web_session,
    load_universe,
    safe_float,
    safe_round,
    save_json,
    utc_now_iso,
)

MACRO_OUT_FILE = DATA_DIR / "macro.json"
CALENDAR_OUT_FILE = DATA_DIR / "calendar.json"

FRED_SERIES = {
    "CPIAUCSL":     {"name": "US CPI (All Urban)",     "unit": "Index", "yoy": True},
    "PCEPILFE":     {"name": "Core PCE Price Index",   "unit": "Index", "yoy": True},
    "UNRATE":       {"name": "US Unemployment Rate",   "unit": "%",     "yoy": False},
    "PAYEMS":       {"name": "Nonfarm Payrolls",       "unit": "K",     "yoy": True},
    "INDPRO":       {"name": "Industrial Production",  "unit": "Index", "yoy": True},
    "UMCSENT":      {"name": "U.Mich Consumer Sent.",  "unit": "Index", "yoy": False},
    "FEDFUNDS":     {"name": "Fed Funds Effective",    "unit": "%",     "yoy": False},
    "DGS3MO":       {"name": "US 3M Treasury",         "unit": "%",     "yoy": False},
    "DGS1":         {"name": "US 1Y Treasury",         "unit": "%",     "yoy": False},
    "DGS2":         {"name": "US 2Y Treasury",         "unit": "%",     "yoy": False},
    "DGS5":         {"name": "US 5Y Treasury",         "unit": "%",     "yoy": False},
    "DGS10":        {"name": "US 10Y Treasury",        "unit": "%",     "yoy": False},
    "DGS30":        {"name": "US 30Y Treasury",        "unit": "%",     "yoy": False},
    "T10Y2Y":       {"name": "10Y-2Y Yield Spread",    "unit": "%",     "yoy": False},
    "BAMLH0A0HYM2": {"name": "US High Yield OAS",      "unit": "%",     "yoy": False},
    "WALCL":        {"name": "Fed Balance Sheet",      "unit": "$M",    "yoy": True},
    "M2SL":         {"name": "US M2 Money Supply",     "unit": "$B",    "yoy": True},
}

REGIME_PLAYBOOK = {
    "GOLDILOCKS": {
        "label_ko": "골디락스 (성장↑ · 물가↓)",
        "summary_ko": "실질 성장 모멘텀이 견조하고 인플레이션 압력이 완화되는 위험자산 최적 환경.",
        "overweight": ["Semiconductors", "Software", "Mega Cap", "Consumer Discretionary"],
        "underweight": ["Utilities", "Consumer Staples", "Cash"],
    },
    "REFLATION": {
        "label_ko": "리플레이션 (성장↑ · 물가↑)",
        "summary_ko": "경기 확장과 함께 물가·금리가 동반 상승하는 국면. 가격 결정력 및 실물 자산 우위.",
        "overweight": ["Energy", "Industrials", "Financials", "Semiconductors"],
        "underweight": ["Long-Duration Bonds", "Real Estate", "High-Multiple Unprofitable Tech"],
    },
    "STAGFLATION": {
        "label_ko": "스태그플레이션 (성장↓ · 물가↑)",
        "summary_ko": "경기 둔화에도 물가가 끈적하게 유지되는 난이도 최상 국면. 현금흐름 방어와 에너지·헬스케어 선호.",
        "overweight": ["Energy", "Healthcare", "Consumer Staples", "Short-Term T-Bills"],
        "underweight": ["Consumer Discretionary", "Small Cap", "Fintech & Crypto"],
    },
    "DEFLATION_SLOWDOWN": {
        "label_ko": "경기 둔화 / 디스인플레이션 (성장↓ · 물가↓)",
        "summary_ko": "성장 둔화와 물가 하락이 동반되며 금리 인하 기대가 커지는 국면. 국채·퀄리티 대형주 방어력 부각.",
        "overweight": ["Healthcare", "Quality Mega Cap", "Long-Duration Treasuries", "Utilities"],
        "underweight": ["Energy", "Industrials", "Financials"],
    },
}


def fetch_fred_series(series_id: str, fred_sess, fred_api_key: str | None = None) -> pd.Series:
    """FRED API 키가 있으면 공식 JSON API, 없으면 공개 CSV 엔드포인트로 자동 수집."""
    obs_start = (date.today() - timedelta(days=365 * 4 + 30)).isoformat()
    if fred_api_key:
        url = (
            f"https://api.stlouisfed.org/fred/series/observations"
            f"?series_id={series_id}&api_key={fred_api_key}&file_type=json&sort_order=asc"
            f"&observation_start={obs_start}"
        )
        r = fred_sess.get(url, timeout=15)
        if r.status_code == 200:
            obs = r.json().get("observations", [])
            dates, vals = [], []
            for o in obs:
                v = safe_float(o.get("value"))
                if v is not None:
                    dates.append(pd.Timestamp(o["date"]))
                    vals.append(v)
            if dates:
                return pd.Series(vals, index=pd.DatetimeIndex(dates)).sort_index()

    # Zero-key free fallback via public FRED CSV download (scoped to 4Y via cosd for fast response)
    csv_url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}&cosd={obs_start}"
    r = fred_sess.get(csv_url, timeout=12)
    if r.status_code != 200:
        return pd.Series(dtype=float)
    df = pd.read_csv(io.StringIO(r.text))
    if df.shape[1] < 2:
        return pd.Series(dtype=float)
    df.columns = ["date", "val"]
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df["val"] = pd.to_numeric(df["val"], errors="coerce")
    df = df.dropna().set_index("date").sort_index()
    cutoff = pd.Timestamp(date.today() - timedelta(days=365 * 4))
    return df.loc[df.index >= cutoff, "val"]


def compute_macro_regime(series_map: dict[str, pd.Series]) -> dict[str, Any]:
    """성장(INDPRO YoY + PAYEMS YoY - UNRATE 3M 변화) × 인플레(CPI YoY + Core PCE YoY) 4분면 궤적 산출."""
    def monthly_yoy(s: pd.Series) -> pd.Series:
        if s is None or s.empty:
            return pd.Series(dtype=float)
        m = s.resample("ME").last().ffill()
        return m.pct_change(12) * 100.0

    def z_norm(s: pd.Series) -> pd.Series:
        if s is None or len(s.dropna()) < 6:
            return pd.Series(dtype=float)
        std = float(s.std())
        return (s - float(s.mean())) / (std if std > 1e-6 else 1.0)

    indpro_yoy = monthly_yoy(series_map.get("INDPRO"))
    payems_yoy = monthly_yoy(series_map.get("PAYEMS"))
    unrate_m = series_map.get("UNRATE", pd.Series(dtype=float)).resample("ME").last().ffill() if "UNRATE" in series_map and not series_map["UNRATE"].empty else pd.Series(dtype=float)
    unrate_inv = -(unrate_m.diff(3)) if not unrate_m.empty else pd.Series(dtype=float)

    cpi_yoy = monthly_yoy(series_map.get("CPIAUCSL"))
    pce_yoy = monthly_yoy(series_map.get("PCEPILFE"))

    growth_df = pd.concat([z_norm(indpro_yoy), z_norm(payems_yoy), z_norm(unrate_inv)], axis=1).dropna(how="all")
    infl_df = pd.concat([z_norm(cpi_yoy), z_norm(pce_yoy)], axis=1).dropna(how="all")

    growth_score = growth_df.mean(axis=1).dropna() if not growth_df.empty else pd.Series(dtype=float)
    infl_score = infl_df.mean(axis=1).dropna() if not infl_df.empty else pd.Series(dtype=float)

    common_idx = growth_score.index.intersection(infl_score.index)
    trajectory = []
    for dt in common_idx[-4:]:
        g = round(float(growth_score.loc[dt]), 2)
        inf = round(float(infl_score.loc[dt]), 2)
        trajectory.append({"month": dt.strftime("%Y-%m"), "growth_z": g, "inflation_z": inf})

    if trajectory:
        cur_g = trajectory[-1]["growth_z"]
        cur_i = trajectory[-1]["inflation_z"]
        if cur_g >= 0 and cur_i < 0:
            regime_key = "GOLDILOCKS"
        elif cur_g >= 0 and cur_i >= 0:
            regime_key = "REFLATION"
        elif cur_g < 0 and cur_i >= 0:
            regime_key = "STAGFLATION"
        else:
            regime_key = "DEFLATION_SLOWDOWN"
    else:
        regime_key = "GOLDILOCKS"
        cur_g, cur_i = 0.0, 0.0

    return {
        "current_regime": regime_key,
        "growth_z": cur_g,
        "inflation_z": cur_i,
        "trajectory_4m": trajectory,
        "playbook": REGIME_PLAYBOOK[regime_key],
    }


def _fetch_calendar(universe: list[dict[str, Any]], web_sess) -> dict[str, Any]:
    """ForexFactory 공개 주간 JSON 거시 캘린더 + yfinance 어닝 일정 결합."""
    macro_events = []
    for url in (
        "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
        "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
    ):
        try:
            r = web_sess.get(url, timeout=12)
            if r.status_code != 200:
                continue
            for ev in r.json():
                if ev.get("country") != "USD":
                    continue
                impact = ev.get("impact", "Low")
                if impact not in ("High", "Medium"):
                    continue
                macro_events.append({
                    "title": ev.get("title", ""),
                    "country": "US",
                    "date_iso": ev.get("date", ""),
                    "impact": impact.upper(),
                    "forecast": ev.get("forecast") or None,
                    "previous": ev.get("previous") or None,
                    "actual": ev.get("actual") or None,
                })
        except Exception:
            continue

    # Earnings dates for tracked equities (next 21 days)
    earnings_events = []
    today = date.today()
    horizon = today + timedelta(days=21)
    for item in universe:
        if item["type"] != "Equity":
            continue
        sym = item["ticker"]
        try:
            cal = yf.Ticker(sym).calendar
            if isinstance(cal, dict) and cal.get("Earnings Date"):
                ed_list = cal["Earnings Date"]
                ed = ed_list[0] if isinstance(ed_list, list) and ed_list else ed_list
                if isinstance(ed, datetime):
                    ed = ed.date()
                if isinstance(ed, date) and today - timedelta(days=3) <= ed <= horizon:
                    earnings_events.append({
                        "ticker": sym,
                        "name": item["name"],
                        "date": ed.isoformat(),
                        "eps_estimate": safe_round(cal.get("Earnings Average"), 2),
                        "rev_estimate_m": safe_round((safe_float(cal.get("Revenue Average")) or 0) / 1e6, 1) if cal.get("Revenue Average") else None,
                    })
        except Exception:
            continue

    earnings_events.sort(key=lambda x: x["date"])
    payload = {
        "generated_at": utc_now_iso(),
        "macro_events": macro_events[:40],
        "earnings_events": earnings_events,
    }
    save_json(CALENDAR_OUT_FILE, payload)
    return payload


def run_macro_fred(limit: int | None = None, quick_sample: bool = False) -> tuple[dict[str, Any], dict[str, Any]]:
    fred_api_key = os.getenv("FRED_API_KEY") or None
    fred_sess = get_fred_session()
    web_sess = get_web_session()
    series_map: dict[str, pd.Series] = {}

    for sid in FRED_SERIES:
        print(f"[Macro/FRED] Fetching {sid}...")
        try:
            series_map[sid] = fetch_fred_series(sid, fred_sess, fred_api_key=fred_api_key)
        except Exception as exc:
            print(f"  [WARN] {sid} failed: {exc}")
            series_map[sid] = pd.Series(dtype=float)

    # Market volatility & dollar via yfinance
    market_proxies = {}
    for label, yf_sym in (("vix", "^VIX"), ("dxy", "DX-Y.NYB"), ("gold", "GC=F"), ("wti", "CL=F")):
        try:
            h = yf.Ticker(yf_sym).history(period="6mo")
            c = h["Close"].dropna()
            if not c.empty:
                market_proxies[label] = {
                    "latest": round(float(c.iloc[-1]), 2),
                    "prev": round(float(c.iloc[-2]), 2) if len(c) >= 2 else round(float(c.iloc[-1]), 2),
                    "sparkline": [round(float(x), 2) for x in c.tail(24).tolist()],
                }
        except Exception:
            pass

    # Build indicator summary cards
    indicators = {}
    for sid, meta in FRED_SERIES.items():
        s = series_map.get(sid)
        if s is None or s.empty:
            continue
        latest_val = float(s.iloc[-1])
        prev_val = float(s.iloc[-2]) if len(s) >= 2 else latest_val
        yoy_val = None
        if meta["yoy"]:
            m = s.resample("ME").last().ffill()
            if len(m) >= 13 and m.iloc[-13] != 0:
                yoy_val = round((float(m.iloc[-1]) / float(m.iloc[-13]) - 1.0) * 100.0, 2)
        spark = [round(float(x), 2) for x in s.resample("ME").last().dropna().tail(18).tolist()]
        indicators[sid] = {
            "name": meta["name"],
            "unit": meta["unit"],
            "as_of": s.index[-1].strftime("%Y-%m-%d"),
            "latest": round(latest_val, 2),
            "prev": round(prev_val, 2),
            "yoy_pct": yoy_val,
            "sparkline": spark,
        }

    # US Treasury Yield Curve (Current vs 3 Months Ago)
    tenors = [("3M", "DGS3MO"), ("1Y", "DGS1"), ("2Y", "DGS2"), ("5Y", "DGS5"), ("10Y", "DGS10"), ("30Y", "DGS30")]
    yield_curve = []
    cutoff_3m = pd.Timestamp(date.today() - timedelta(days=90))
    for label, sid in tenors:
        s = series_map.get(sid)
        if s is None or s.empty:
            continue
        cur = round(float(s.iloc[-1]), 2)
        past = s[s.index <= cutoff_3m]
        ago_3m = round(float(past.iloc[-1]), 2) if not past.empty else cur
        yield_curve.append({"tenor": label, "current": cur, "three_months_ago": ago_3m})

    us10y = indicators.get("DGS10", {}).get("latest", 4.25)
    regime = compute_macro_regime(series_map)

    macro_payload = {
        "generated_at": utc_now_iso(),
        "us10y_yield": us10y,
        "regime": regime,
        "yield_curve": yield_curve,
        "indicators": indicators,
        "market_proxies": market_proxies,
    }
    save_json(MACRO_OUT_FILE, macro_payload)
    print(f"[Macro] Saved macro regime ({regime['current_regime']}) to {MACRO_OUT_FILE}")

    universe = load_universe(limit=limit, quick_sample=quick_sample)
    cal_payload = _fetch_calendar(universe, web_sess)
    print(f"[Calendar] Saved {len(cal_payload['macro_events'])} macro & {len(cal_payload['earnings_events'])} earnings events.")
    return macro_payload, cal_payload


if __name__ == "__main__":
    run_macro_fred()
