"""
TRUTHLINE // 1시그마(±1σ) 주간 밴드, 감마 익스포저(GEX), 30분봉 & 기술적 지표 엔진
데이터 소스 (100% 무료):
  1) 주가/30분봉/옵션체인 1차: yfinance
  2) 옵션체인 2차 폴백: CBOE 공개 지연 옵션 JSON (cdn.cboe.com)
"""

from __future__ import annotations

import argparse
import math
import time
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
    bs_gamma,
    bs_implied_vol,
    get_web_session,
    load_json,
    load_universe,
    safe_float,
    safe_round,
    save_json,
    utc_now_iso,
)

ANCHOR_FILE = DATA_DIR / "monthly_opex_anchors.json"
OPTIONS_OUT_FILE = DATA_DIR / "options_sigma_raw.json"

LEVERAGE_MAP = [
    {"base": "QQQ",  "bull": "TQQQ", "bear": "SQQQ", "factor": 3},
    {"base": "SPY",  "bull": "UPRO", "bear": "SPXU", "factor": 3},
    {"base": "SOXX", "bull": "SOXL", "bear": "SOXS", "factor": 3},
    {"base": "NVDA", "bull": "NVDL", "bear": "NVDQ", "factor": 2},
    {"base": "TSLA", "bull": "TSLL", "bear": "TSLQ", "factor": 2},
]


def _compute_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1 / period, min_periods=period, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / period, min_periods=period, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    return 100.0 - (100.0 / (1.0 + rs))


def _detect_rsi_divergence(close: pd.Series, rsi: pd.Series, lookback: int = 20) -> str:
    if len(close) < lookback + 5 or rsi.isna().tail(lookback).any():
        return "NONE"
    c_win = close.tail(lookback).values
    r_win = rsi.tail(lookback).values
    mid = lookback // 2
    p1_low_idx, p2_low_idx = int(np.argmin(c_win[:mid])), mid + int(np.argmin(c_win[mid:]))
    if c_win[p2_low_idx] < c_win[p1_low_idx] * 0.99 and r_win[p2_low_idx] > r_win[p1_low_idx] + 3.0 and r_win[-1] < 45:
        return "BULLISH_DIV"
    p1_hi_idx, p2_hi_idx = int(np.argmax(c_win[:mid])), mid + int(np.argmax(c_win[mid:]))
    if c_win[p2_hi_idx] > c_win[p1_hi_idx] * 1.01 and r_win[p2_hi_idx] < r_win[p1_hi_idx] - 3.0 and r_win[-1] > 55:
        return "BEARISH_DIV"
    return "NONE"


def _compute_chart_score(price: float, hist: pd.DataFrame) -> dict[str, Any]:
    close = hist["Close"].dropna()
    if len(close) < 20:
        return {"chart_score": 50, "rsi14": None, "rsi_divergence": "NONE", "ma5": None, "ma20": None, "ma50": None, "ma200": None}
    ma5 = float(close.tail(5).mean())
    ma20 = float(close.tail(20).mean())
    ma50 = float(close.tail(50).mean()) if len(close) >= 50 else ma20
    ma200 = float(close.tail(200).mean()) if len(close) >= 200 else ma50
    rsi_series = _compute_rsi(close, 14)
    rsi14 = safe_float(rsi_series.iloc[-1])
    rsi_div = _detect_rsi_divergence(close, rsi_series)

    score = 0
    if price > ma5:
        score += 20
    if price > ma20:
        score += 25
    if price > ma50:
        score += 25
    if price > ma200:
        score += 20
    if ma20 > ma50:
        score += 10

    return {
        "chart_score": score,
        "rsi14": safe_round(rsi14, 1),
        "rsi_divergence": rsi_div,
        "ma5": safe_round(ma5, 2),
        "ma20": safe_round(ma20, 2),
        "ma50": safe_round(ma50, 2),
        "ma200": safe_round(ma200, 2),
        "below_ma20_2d": bool(len(close) >= 2 and close.iloc[-1] < ma20 and close.iloc[-2] < ma20),
    }


def _compute_weekly_band_recap(hist: pd.DataFrame) -> list[dict[str, Any]]:
    """최근 6주간 실현변동성(HV20) 추정 1σ 밴드 이탈 후 차주 수익률 리캡."""
    close = hist["Close"].dropna()
    if len(close) < 60:
        return []
    df = pd.DataFrame({"close": close})
    df["ret"] = df["close"].pct_change()
    df["hv20"] = df["ret"].rolling(20).std() * math.sqrt(252)
    weekly = df.resample("W-FRI").last().dropna()
    if len(weekly) < 6:
        return []

    recap = []
    rows = weekly.tail(7)
    for i in range(1, len(rows) - 1):
        prev_close = float(rows["close"].iloc[i - 1])
        prev_hv = float(rows["hv20"].iloc[i - 1])
        curr_close = float(rows["close"].iloc[i])
        next_close = float(rows["close"].iloc[i + 1])
        move_1s = prev_close * max(prev_hv, 0.12) * math.sqrt(5.0 / 252.0)
        z = (curr_close - prev_close) / move_1s if move_1s > 0 else 0.0
        next_ret = (next_close / curr_close - 1.0) * 100.0
        recap.append({
            "week_end": rows.index[i].strftime("%Y-%m-%d"),
            "anchor": round(prev_close, 2),
            "upper_1s": round(prev_close + move_1s, 2),
            "lower_1s": round(prev_close - move_1s, 2),
            "close": round(curr_close, 2),
            "close_z": round(z, 2),
            "next_week_ret_pct": round(next_ret, 2),
        })
    return recap[-4:]


def _fetch_cboe_fallback_chain(ticker: str, web_sess) -> list[dict[str, Any]]:
    """yfinance 옵션체인이 비어있을 때 CBOE 공개 지연 옵션 API 폴백."""
    urls = [
        f"https://cdn.cboe.com/api/global/delayed_quotes/options/{ticker}.json",
        f"https://cdn.cboe.com/api/global/delayed_quotes/options/_{ticker}.json",
    ]
    for url in urls:
        try:
            r = web_sess.get(url, timeout=12)
            if r.status_code != 200:
                continue
            payload = r.json()
            opts = payload.get("data", {}).get("options", [])
            if not opts:
                continue
            parsed = []
            for o in opts:
                sym = o.get("option", "")
                # OCC format: TICKER + YYMMDD + C/P + 8-digit strike*1000
                if len(sym) < 15:
                    continue
                tail = sym[-15:]
                exp_str = f"20{tail[0:2]}-{tail[2:4]}-{tail[4:6]}"
                opt_type = "call" if tail[6] == "C" else "put"
                strike = int(tail[7:]) / 1000.0
                parsed.append({
                    "expiration": exp_str,
                    "type": opt_type,
                    "strike": strike,
                    "oi": safe_float(o.get("open_interest"), 0.0) or 0.0,
                    "volume": safe_float(o.get("volume"), 0.0) or 0.0,
                    "iv": safe_float(o.get("iv"), 0.0) or 0.0,
                    "gamma": safe_float(o.get("gamma")),
                    "bid": safe_float(o.get("bid"), 0.0) or 0.0,
                    "ask": safe_float(o.get("ask"), 0.0) or 0.0,
                    "last": safe_float(o.get("last_trade_price"), 0.0) or 0.0,
                })
            if parsed:
                return parsed
        except Exception:
            continue
    return []


def _extract_option_rows(yf_ticker: yf.Ticker, ticker_sym: str, spot: float, web_sess) -> tuple[list[dict[str, Any]], list[str]]:
    """향후 45일 이내 만기 옵션(최대 4개 만기) 추출 — 주간 + 구조적 GEX 동시 산출."""
    rows: list[dict[str, Any]] = []
    today = date.today()
    exps_used: list[str] = []

    try:
        exps = list(yf_ticker.options or [])
    except Exception:
        exps = []

    # Filter future expirations within 45 DTE (keep at least 1 if only monthly exists)
    valid_exps = []
    for e in exps:
        try:
            d = datetime.strptime(e, "%Y-%m-%d").date()
            dte = (d - today).days
            if 0 <= dte <= 45:
                valid_exps.append((e, dte))
        except Exception:
            continue
    if not valid_exps and exps:
        try:
            d = datetime.strptime(exps[0], "%Y-%m-%d").date()
            valid_exps.append((exps[0], max(1, (d - today).days)))
        except Exception:
            pass

    for exp_str, dte in valid_exps[:4]:
        try:
            chain = yf_ticker.option_chain(exp_str)
            exps_used.append(exp_str)
            for opt_type, df in (("call", chain.calls), ("put", chain.puts)):
                if df is None or df.empty:
                    continue
                # Filter within ±28% of spot to keep GEX sharp and lightweight
                sub = df[(df["strike"] >= spot * 0.72) & (df["strike"] <= spot * 1.28)]
                for _, r in sub.iterrows():
                    oi = safe_float(r.get("openInterest"), 0.0) or 0.0
                    vol = safe_float(r.get("volume"), 0.0) or 0.0
                    iv = safe_float(r.get("impliedVolatility"), 0.0) or 0.0
                    bid = safe_float(r.get("bid"), 0.0) or 0.0
                    ask = safe_float(r.get("ask"), 0.0) or 0.0
                    last = safe_float(r.get("lastPrice"), 0.0) or 0.0
                    rows.append({
                        "expiration": exp_str,
                        "dte": max(1, dte),
                        "type": opt_type,
                        "strike": float(r["strike"]),
                        "oi": oi,
                        "volume": vol,
                        "iv": iv,
                        "gamma": None,
                        "bid": bid,
                        "ask": ask,
                        "last": last,
                    })
        except Exception:
            continue

    if not rows:
        cboe_rows = _fetch_cboe_fallback_chain(ticker_sym, web_sess)
        for cr in cboe_rows:
            try:
                d = datetime.strptime(cr["expiration"], "%Y-%m-%d").date()
                dte = (d - today).days
                if 0 <= dte <= 45 and spot * 0.72 <= cr["strike"] <= spot * 1.28:
                    cr["dte"] = max(1, dte)
                    rows.append(cr)
            except Exception:
                continue
        exps_used = sorted({r["expiration"] for r in rows})[:4]

    return rows, exps_used


def scale_option_rows_for_proxy(
    proxy_rows: list[dict[str, Any]],
    spot: float,
    proxy_spot: float,
) -> list[dict[str, Any]]:
    """
    현물 암호화폐(BTC-USD) 등에 직접 옵션체인이 없을 때 ETF 옵션 프록시(IBIT)를 매핑.
    - 행사가 및 프리미엄을 scale = spot / proxy_spot 으로 환산하여 현물 가격대(USD)로 표기
    - OI는 1/scale 로 정규화하여 실제 달러 GEX 크기(net_gex_m)가 100% 보존되도록 보정
    """
    if not proxy_rows or spot <= 0 or proxy_spot <= 0:
        return []
    scale = spot / proxy_spot
    strike_decimals = 0 if spot >= 1000 else 2
    scaled: list[dict[str, Any]] = []
    for r in proxy_rows:
        item = dict(r)
        item["strike"] = round(float(r["strike"]) * scale, strike_decimals)
        item["oi"] = float(r.get("oi", 0.0)) / scale
        item["bid"] = float(r.get("bid", 0.0)) * scale
        item["ask"] = float(r.get("ask", 0.0)) * scale
        item["last"] = float(r.get("last", 0.0)) * scale
        if r.get("gamma") is not None:
            item["gamma"] = float(r["gamma"]) / scale
        scaled.append(item)
    return scaled




def third_friday_of_month(year: int, month: int) -> date:
    """해당 연/월의 셋째 주 금요일(미국 월간 표준 옵션 만기일 Monthly OpEx) 반환."""
    first_day = date(year, month, 1)
    # Monday=0 .. Friday=4
    days_to_fri = (4 - first_day.weekday()) % 7
    first_friday = 1 + days_to_fri
    return date(year, month, first_friday + 14)


def latest_monthly_opex_date(ref_date: date | None = None) -> date:
    """
    기준일(ref_date) 이전 가장 최근 완료된 월간 OpEx(셋째 주 금요일) 날짜를 반환.
    - 오늘이 이번 달 3번째 금요일보다 전이거나 당일이면 직전 달 3번째 금요일 사용
    - 오늘이 이번 달 3번째 금요일 다음 날(토요일) 이후면 이번 달 3번째 금요일 사용
    """
    d = ref_date or date.today()
    opex_this = third_friday_of_month(d.year, d.month)
    if d > opex_this:
        return opex_this
    prev_y, prev_m = (d.year - 1, 12) if d.month == 1 else (d.year, d.month - 1)
    return third_friday_of_month(prev_y, prev_m)


def compute_tl_range(z_score: float) -> tuple[int, str]:
    """
    TRUTHLINE 고도계/온도계 스케일 (TL-Range 0~100):
      - 하단 예상폭(-1σ 월간) = 0
      - 월간 OpEx 앵커 기준선 = 50
      - 상단 예상폭(+1σ 월간) = 100
    """
    tl_range = int(round(50.0 + float(z_score) * 50.0))
    if tl_range < 0:
        zone = "LOWER_BREACH"
    elif tl_range <= 20:
        zone = "FLOOR_ZONE"
    elif tl_range <= 80:
        zone = "CRUISE"
    elif tl_range <= 100:
        zone = "CEILING_ZONE"
    else:
        zone = "OVERHEAT"
    return tl_range, zone


def _extract_earnings_or_quarter_anchor(
    yf_ticker,
    hist_daily: pd.DataFrame,
    is_equity: bool,
) -> dict[str, Any]:
    """
    듀얼 앵커 #2:
      - 개별주(Equity): 직전 분기 실적 발표 직후 정규장 종가 (실적 기준선 / Earnings Anchor)
      - ETF·크립토: 최근 63거래일(약 1분기) 시작 종가 (분기 기준선 / Quarter Anchor)
    """
    close = hist_daily["Close"].dropna()
    if close.empty:
        return {
            "earnings_anchor_price": None,
            "earnings_anchor_date": None,
            "earnings_drift_pct": None,
            "earnings_anchor_label": "실적 기준선" if is_equity else "분기 기준선",
        }
    spot = float(close.iloc[-1])
    today = date.today()

    if is_equity and yf_ticker is not None:
        try:
            ed = yf_ticker.earnings_dates
            if ed is not None and not ed.empty:
                past_dates = []
                for ts in ed.index:
                    dt_d = ts.date() if hasattr(ts, "date") else None
                    if dt_d and dt_d <= today and (today - dt_d).days <= 135:
                        past_dates.append(dt_d)
                if past_dates:
                    last_earn = max(past_dates)
                    # First trading session on or after earnings release
                    after_s = close[close.index.date >= last_earn]
                    if not after_s.empty:
                        e_px = float(after_s.iloc[0])
                        e_dt = after_s.index[0].strftime("%Y-%m-%d")
                        drift = ((spot / e_px) - 1.0) * 100.0 if e_px > 0 else 0.0
                        return {
                            "earnings_anchor_price": round(e_px, 2),
                            "earnings_anchor_date": e_dt,
                            "earnings_drift_pct": round(drift, 2),
                            "earnings_anchor_label": "직전 실적 기준선",
                        }
        except Exception:
            pass

    # Fallback (ETFs, Crypto, or missing earnings_dates): 63 trading days (~1 quarter) ago close
    idx_q = max(0, len(close) - 63)
    q_px = float(close.iloc[idx_q])
    q_dt = close.index[idx_q].strftime("%Y-%m-%d")
    q_drift = ((spot / q_px) - 1.0) * 100.0 if q_px > 0 else 0.0
    return {
        "earnings_anchor_price": round(q_px, 2),
        "earnings_anchor_date": q_dt,
        "earnings_drift_pct": round(q_drift, 2),
        "earnings_anchor_label": "분기 기준선 (63D)",
    }


def compute_sigma_and_gex(
    spot: float,
    anchor_price: float,
    option_rows: list[dict[str, Any]],
    rf_rate: float = 0.0425,
    hv20_fallback: float = 0.25,
    option_source: str = "DIRECT",
    is_crypto: bool = False,
) -> dict[str, Any]:
    """
    핵심 정량 엔진:
      1) ATM 내재변동성(IV) 기반 주간 ±1σ 예상 범위 & Z-Score
      2) 행사가별 Call/Put Net GEX, S1/S2 지지, R1/R2 저항, Zero Gamma, 최강 감마 비중
      3) 1σ 하단 + GEX 지지 중첩(Purple Confluence) 시그널
    """
    today_exps = sorted({r["expiration"] for r in option_rows})
    front_exp = today_exps[0] if today_exps else None
    front_rows = [r for r in option_rows if r["expiration"] == front_exp] if front_exp else []
    front_dte = front_rows[0]["dte"] if front_rows else 7
    is_monthly_fallback = front_dte > 11

    # 1. Estimate Front ATM IV (median of closest call & put strikes around spot)
    atm_ivs = []
    if front_rows:
        front_sorted = sorted(front_rows, key=lambda x: abs(x["strike"] - spot))[:6]
        t_front = max(front_dte, 1) / 365.0
        for r in front_sorted:
            iv = r["iv"]
            if iv <= 0.02 or iv > 3.5:
                mid_px = 0.5 * (r["bid"] + r["ask"]) if (r["bid"] > 0 and r["ask"] > 0) else r["last"]
                solved = bs_implied_vol(mid_px, spot, r["strike"], t_front, rf_rate, r["type"])
                if solved and 0.03 <= solved <= 3.0:
                    iv = solved
            if 0.03 <= iv <= 3.0:
                atm_ivs.append(iv)

    atm_iv = float(np.median(atm_ivs)) if atm_ivs else max(hv20_fallback, 0.15)
    # Monthly OpEx 1-sigma move = OpEx_Anchor * ATM_IV * sqrt(21/252) (Crypto: sqrt(30/365))
    time_factor = math.sqrt(30.0 / 365.0) if is_crypto else math.sqrt(21.0 / 252.0)
    move_1s = anchor_price * atm_iv * time_factor
    upper_1s = anchor_price + move_1s
    lower_1s = max(0.01, anchor_price - move_1s)
    upper_2s = anchor_price + 2.0 * move_1s
    lower_2s = max(0.01, anchor_price - 2.0 * move_1s)
    band_width_pct = (move_1s / anchor_price) * 100.0 if anchor_price > 0 else 0.0
    z_score = (spot - anchor_price) / move_1s if move_1s > 0 else 0.0

    tl_range, tl_range_zone = compute_tl_range(z_score)
    if z_score >= 1.5:
        band_status = "OVERHEATED"
    elif z_score >= 1.0:
        band_status = "+1σ"
    elif z_score <= -1.5:
        band_status = "OVERSOLD"
    elif z_score <= -1.0:
        band_status = "-1σ"
    else:
        band_status = "NORMAL"

    # 2. Strike-by-strike GEX calculation (Structural: all loaded exps up to 45 DTE; Weekly: front exp)
    strike_gex_struct: dict[float, float] = {}
    strike_gex_weekly: dict[float, float] = {}
    total_call_oi = 0.0
    total_put_oi = 0.0
    total_call_vol = 0.0
    total_put_vol = 0.0

    for r in option_rows:
        oi = r["oi"]
        vol = r["volume"]
        if r["type"] == "call":
            total_call_oi += oi
            total_call_vol += vol
        else:
            total_put_oi += oi
            total_put_vol += vol
        if oi <= 0:
            continue

        iv = r["iv"] if (0.03 <= r["iv"] <= 3.0) else atm_iv
        t_yr = max(r["dte"], 1) / 365.0
        gamma = r["gamma"] if (r["gamma"] is not None and r["gamma"] > 0) else bs_gamma(spot, r["strike"], t_yr, rf_rate, iv)
        # Dealer assumption: Long Call OI (+GEX dampens vol), Short Put OI (-GEX amplifies vol)
        gex_dollars = oi * gamma * 100.0 * (spot ** 2) * 0.01
        signed_gex = gex_dollars if r["type"] == "call" else -gex_dollars

        k = round(r["strike"], 2)
        strike_gex_struct[k] = strike_gex_struct.get(k, 0.0) + signed_gex
        if r["expiration"] == front_exp:
            strike_gex_weekly[k] = strike_gex_weekly.get(k, 0.0) + signed_gex

    total_net_gex = sum(strike_gex_struct.values())
    gamma_regime = "LONG_GAMMA" if total_net_gex >= 0 else "SHORT_GAMMA"

    # Extract Call Walls (R1, R2: strongest positive GEX at/above spot) & Put Walls (S1, S2: strongest negative GEX at/below spot)
    pos_above = sorted([(k, v) for k, v in strike_gex_struct.items() if k >= spot * 0.99 and v > 0], key=lambda x: x[1], reverse=True)
    neg_below = sorted([(k, v) for k, v in strike_gex_struct.items() if k <= spot * 1.01 and v < 0], key=lambda x: abs(x[1]), reverse=True)
    pos_below = sorted([(k, v) for k, v in strike_gex_struct.items() if k <= spot * 1.00 and v > 0], key=lambda x: x[1], reverse=True)

    r1 = pos_above[0][0] if len(pos_above) >= 1 else round(upper_1s, 2)
    r2 = pos_above[1][0] if len(pos_above) >= 2 else round(upper_2s, 2)
    # Support wall can be largest put wall (put support / acceleration floor) or strongest positive gamma shelf below spot
    s1 = neg_below[0][0] if len(neg_below) >= 1 else (pos_below[0][0] if pos_below else round(lower_1s, 2))
    s2 = neg_below[1][0] if len(neg_below) >= 2 else round(lower_2s, 2)

    # Zero Gamma (Gamma Flip): strike where cumulative Net GEX crosses zero near spot
    sorted_strikes = sorted(strike_gex_struct.items(), key=lambda x: x[0])
    zero_gamma = round(spot, 2)
    cum = 0.0
    prev_k, prev_cum = None, None
    for k, v in sorted_strikes:
        cum += v
        if prev_cum is not None and ((prev_cum < 0 <= cum) or (prev_cum > 0 >= cum)):
            if abs(k - spot) < abs(zero_gamma - spot) or zero_gamma == round(spot, 2):
                zero_gamma = round(0.5 * (prev_k + k), 2)
        prev_k, prev_cum = k, cum

    # Dominant Option Support Share % ("오늘의 카드" 핵심 지표)
    abs_total_gex = sum(abs(v) for v in strike_gex_struct.values())
    s1_abs_gex = abs(strike_gex_struct.get(s1, 0.0))
    support_gex_share_pct = (s1_abs_gex / abs_total_gex * 100.0) if abs_total_gex > 0 else 0.0

    # 1σ Floor + GEX Support Confluence (Purple Signal: within 2.5% of each other)
    sigma_gex_confluence = abs(s1 - lower_1s) / spot <= 0.025 if spot > 0 else False

    # Weekly + Structural Gamma Overlap Flag (Sigma Lab Star Marker)
    weekly_top_s = sorted([(k, v) for k, v in strike_gex_weekly.items() if k <= spot * 1.01], key=lambda x: abs(x[1]), reverse=True)
    weekly_struct_overlap = bool(weekly_top_s and abs(weekly_top_s[0][0] - s1) / spot <= 0.015)

    # Compact strike profile (top 18 strikes nearest spot for bar chart)
    near_strikes = sorted(strike_gex_struct.items(), key=lambda x: abs(x[0] - spot))[:18]
    near_strikes = sorted(near_strikes, key=lambda x: x[0])
    gex_profile = [
        {
            "strike": k,
            "net_gex_m": round(v / 1e6, 3),
            "weekly_gex_m": round(strike_gex_weekly.get(k, 0.0) / 1e6, 3),
        }
        for k, v in near_strikes
    ]

    pc_oi_ratio = (total_put_oi / total_call_oi) if total_call_oi > 0 else None
    pc_vol_ratio = (total_put_vol / total_call_vol) if total_call_vol > 0 else None

    return {
        "option_source": option_source,
        "anchor_price": round(anchor_price, 2),
        "atm_iv_pct": round(atm_iv * 100.0, 2),
        "front_expiration": front_exp,
        "front_dte": front_dte,
        "is_monthly_fallback": is_monthly_fallback,
        "expected_move_usd": round(move_1s, 2),
        "band_width_pct": round(band_width_pct, 2),
        "upper_1s": round(upper_1s, 2),
        "lower_1s": round(lower_1s, 2),
        "upper_2s": round(upper_2s, 2),
        "lower_2s": round(lower_2s, 2),
        "z_score": round(z_score, 2),
        "tl_range": tl_range,
        "tl_range_zone": tl_range_zone,
        "anchor_cycle": "MONTHLY_OPEX",
        "band_status": band_status,
        "net_gex_m": round(total_net_gex / 1e6, 2),
        "gamma_regime": gamma_regime,
        "zero_gamma": zero_gamma,
        "gex_s1": s1,
        "gex_s2": s2,
        "gex_r1": r1,
        "gex_r2": r2,
        "support_gex_share_pct": round(support_gex_share_pct, 1),
        "sigma_gex_confluence": sigma_gex_confluence,
        "weekly_struct_overlap": weekly_struct_overlap,
        "pc_oi_ratio": safe_round(pc_oi_ratio, 2),
        "pc_vol_ratio": safe_round(pc_vol_ratio, 2),
        "gex_profile": gex_profile,
    }


def _get_or_update_anchor(ticker: str, hist_daily: pd.DataFrame, anchors_cache: dict[str, Any], force_anchor: bool) -> tuple[float, str, str]:
    """
    듀얼 앵커 #1 (월간 OpEx 앵커):
    매월 셋째 주 금요일(미국 표준 월간 옵션 만기일) 종가를 기준선(TL-Range 50)으로 고정한다.
    """
    close = hist_daily["Close"].dropna()
    if close.empty:
        return 0.0, date.today().isoformat(), "OPEX"
    opex_dt = latest_monthly_opex_date()
    opex_cycle = opex_dt.strftime("%Y-%m")

    cached = anchors_cache.get(ticker)
    if not force_anchor and cached and cached.get("opex_cycle") == opex_cycle and cached.get("anchor_price"):
        return float(cached["anchor_price"]), str(cached.get("opex_date", opex_dt.isoformat())), opex_cycle

    # Close on or immediately preceding 3rd Friday (handles holidays like Good Friday cleanly)
    upto_opex = close[close.index.date <= opex_dt]
    if not upto_opex.empty:
        anchor_px = float(upto_opex.iloc[-1])
        actual_dt = upto_opex.index[-1].strftime("%Y-%m-%d")
    else:
        anchor_px = float(close.iloc[0])
        actual_dt = close.index[0].strftime("%Y-%m-%d")

    anchors_cache[ticker] = {
        "opex_cycle": opex_cycle,
        "opex_date": actual_dt,
        "anchor_price": round(anchor_px, 4),
        "updated_at": utc_now_iso(),
    }
    return anchor_px, actual_dt, opex_cycle


def _extract_analyst_and_dividend(
    yf_ticker,
    spot: float,
    is_equity: bool,
    info: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    100% 무료 yfinance 애널리스트 컨센서스(목표가·투자의견·실적추정·목표가 변동) & 배당 수익률 수집.
    개별 엔드포인트 실패 시에도 파이프라인 중단 없이 안전하게 빈 필드로 폴백.
    """
    out: dict[str, Any] = {
        "target_low": None,
        "target_mean": None,
        "target_median": None,
        "target_high": None,
        "analyst_upside_pct": None,
        "consensus_rating": None,
        "recommendations": {"strong_buy": 0, "buy": 0, "hold": 0, "sell": 0, "strong_sell": 0, "total": 0},
        "estimates": [],
        "upgrades_downgrades": [],
        "dividend_yield_pct": 0.0,
        "dividend_rate_usd": 0.0,
    }
    if yf_ticker is None:
        return out

    # Dividend info (reuses pre-fetched info dict to avoid duplicate HTTP calls)
    try:
        inf = info if info is not None else (yf_ticker.info or {})
        dy = safe_float(inf.get("dividendYield"))
        dr = safe_float(inf.get("dividendRate")) or safe_float(inf.get("trailingAnnualDividendRate"))
        if dy is not None:
            out["dividend_yield_pct"] = round(dy * 100.0 if dy < 0.25 else dy, 2)
        elif dr is not None and spot > 0:
            out["dividend_yield_pct"] = round((dr / spot) * 100.0, 2)
        if dr is not None:
            out["dividend_rate_usd"] = round(dr, 2)
        elif out["dividend_yield_pct"] > 0 and spot > 0:
            out["dividend_rate_usd"] = round(spot * (out["dividend_yield_pct"] / 100.0), 2)
    except Exception:
        pass

    if not is_equity:
        return out

    # Analyst Price Targets
    try:
        apt = yf_ticker.analyst_price_targets
        if isinstance(apt, dict):
            t_low = safe_float(apt.get("low"))
            t_mean = safe_float(apt.get("mean"))
            t_med = safe_float(apt.get("median"))
            t_high = safe_float(apt.get("high"))
            out["target_low"] = safe_round(t_low, 2)
            out["target_mean"] = safe_round(t_mean, 2)
            out["target_median"] = safe_round(t_med, 2)
            out["target_high"] = safe_round(t_high, 2)
            if t_mean and spot > 0:
                out["analyst_upside_pct"] = round(((t_mean / spot) - 1.0) * 100.0, 1)
    except Exception:
        pass

    # Recommendations Summary (Current Month row 0)
    try:
        rec = yf_ticker.recommendations_summary
        if rec is not None and not rec.empty:
            r0 = rec.iloc[0]
            sb = int(safe_float(r0.get("strongBuy"), 0) or 0)
            b = int(safe_float(r0.get("buy"), 0) or 0)
            h = int(safe_float(r0.get("hold"), 0) or 0)
            s = int(safe_float(r0.get("sell"), 0) or 0)
            ss = int(safe_float(r0.get("strongSell"), 0) or 0)
            tot = sb + b + h + s + ss
            out["recommendations"] = {
                "strong_buy": sb, "buy": b, "hold": h, "sell": s, "strong_sell": ss, "total": tot
            }
            if tot > 0:
                score = (sb * 5 + b * 4 + h * 3 + s * 2 + ss * 1) / tot
                if score >= 4.2:
                    out["consensus_rating"] = "STRONG BUY"
                elif score >= 3.5:
                    out["consensus_rating"] = "BUY"
                elif score >= 2.6:
                    out["consensus_rating"] = "HOLD"
                else:
                    out["consensus_rating"] = "SELL"
    except Exception:
        pass

    # Forward EPS & Revenue Estimates
    try:
        ee = yf_ticker.earnings_estimate
        re_df = yf_ticker.revenue_estimate
        if ee is not None and not ee.empty:
            for period_key in list(ee.index)[:4]:
                row_e = ee.loc[period_key]
                eps_avg = safe_round(row_e.get("avg"), 2)
                eps_g = safe_float(row_e.get("growth"))
                rev_avg_m = None
                rev_g = None
                if re_df is not None and not re_df.empty and period_key in re_df.index:
                    row_r = re_df.loc[period_key]
                    ra = safe_float(row_r.get("avg"))
                    rev_avg_m = round(ra / 1e6, 1) if ra else None
                    rev_g = safe_float(row_r.get("growth"))
                out["estimates"].append({
                    "period": str(period_key),
                    "eps_avg": eps_avg,
                    "eps_growth_pct": round(eps_g * 100.0, 1) if eps_g is not None else None,
                    "rev_avg_m": rev_avg_m,
                    "rev_growth_pct": round(rev_g * 100.0, 1) if rev_g is not None else None,
                })
    except Exception:
        pass

    # Recent Analyst Upgrades / Downgrades & Price Target Actions (Finviz/MarketWatch parity)
    try:
        ud = yf_ticker.upgrades_downgrades
        if ud is not None and not ud.empty:
            act_map = {"up": "상향", "down": "하향", "init": "신규", "reit": "유지", "main": "유지"}
            for ts, row in ud.head(12).iterrows():
                dt_str = ts.strftime("%Y-%m-%d") if hasattr(ts, "strftime") else str(ts)[:10]
                act = str(row.get("Action") or "").lower().strip()
                pt_cur = safe_float(row.get("currentPriceTarget"))
                pt_pri = safe_float(row.get("priorPriceTarget"))
                if pt_cur is not None and pt_cur <= 0:
                    pt_cur = None
                if pt_pri is not None and pt_pri <= 0:
                    pt_pri = None
                out["upgrades_downgrades"].append({
                    "date": dt_str,
                    "firm": str(row.get("Firm") or "").strip(),
                    "action": act or "main",
                    "action_ko": act_map.get(act, "유지"),
                    "from_grade": str(row.get("FromGrade") or "").strip(),
                    "to_grade": str(row.get("ToGrade") or "").strip(),
                    "pt_action": str(row.get("priceTargetAction") or "").strip(),
                    "pt_current": safe_round(pt_cur, 2),
                    "pt_prior": safe_round(pt_pri, 2),
                })
    except Exception:
        pass

    return out


def _compute_ohlcv_finviz_stats(spot: float, hist_1y: pd.DataFrame, tech: dict[str, Any]) -> dict[str, Any]:
    """1년 일봉 OHLCV에서 Finviz급 수익률(W/M/Q/Half/Y/YTD)·ATR14·변동성·거래량·52주/이평 괴리 산출."""
    out: dict[str, Any] = {}
    if hist_1y is None or hist_1y.empty:
        return out
    close = hist_1y["Close"].dropna()
    high = hist_1y["High"].dropna()
    low = hist_1y["Low"].dropna()
    vol = hist_1y["Volume"].dropna() if "Volume" in hist_1y else pd.Series(dtype=float)
    if close.empty or spot <= 0:
        return out

    def pct_since(n_bars: int) -> float | None:
        if len(close) <= n_bars:
            return None
        base = float(close.iloc[-(n_bars + 1)])
        return round(((spot / base) - 1.0) * 100.0, 2) if base > 0 else None

    out["perf_w_pct"] = pct_since(5)
    out["perf_m_pct"] = pct_since(21)
    out["perf_q_pct"] = pct_since(63)
    out["perf_half_pct"] = pct_since(126)
    out["perf_y_pct"] = pct_since(min(251, len(close) - 1)) if len(close) >= 200 else None

    # YTD performance (since first bar of current calendar year)
    try:
        cur_yr = close.index[-1].year
        yr_bars = close[close.index.year == cur_yr]
        prev_yr_bars = close[close.index.year < cur_yr]
        ytd_base = float(prev_yr_bars.iloc[-1]) if not prev_yr_bars.empty else (float(yr_bars.iloc[0]) if not yr_bars.empty else None)
        if ytd_base and ytd_base > 0:
            out["perf_ytd_pct"] = round(((spot / ytd_base) - 1.0) * 100.0, 2)
    except Exception:
        pass

    # SMA20 / SMA50 / SMA200 distance %
    for k_ma, k_out in (("ma20", "sma20_gap_pct"), ("ma50", "sma50_gap_pct"), ("ma200", "sma200_gap_pct")):
        mv = safe_float(tech.get(k_ma))
        if mv and mv > 0:
            out[k_out] = round(((spot / mv) - 1.0) * 100.0, 2)

    # 52W High / Low distance
    if not high.empty and not low.empty:
        h52 = float(high.tail(252).max())
        l52 = float(low.tail(252).min())
        out["high_52w"] = round(h52, 2)
        out["low_52w"] = round(l52, 2)
        if h52 > 0:
            dist_h = ((spot / h52) - 1.0) * 100.0
            out["dist_52w_high_pct"] = round(dist_h, 2)
            out["is_52w_high"] = bool(dist_h >= -2.5)
        if l52 > 0:
            dist_l = ((spot / l52) - 1.0) * 100.0
            out["dist_52w_low_pct"] = round(dist_l, 2)
            out["is_52w_low"] = bool(dist_l <= 4.0)

    # ATR(14) & Finviz Volatility W / M (average daily intraday range %)
    try:
        df_hlc = hist_1y[["High", "Low", "Close"]].dropna()
        if len(df_hlc) >= 15:
            prev_c = df_hlc["Close"].shift(1)
            tr = pd.concat([
                (df_hlc["High"] - df_hlc["Low"]).abs(),
                (df_hlc["High"] - prev_c).abs(),
                (df_hlc["Low"] - prev_c).abs(),
            ], axis=1).max(axis=1)
            atr14 = safe_float(tr.tail(14).mean())
            if atr14 is not None:
                out["atr14"] = round(atr14, 2)
                out["atr14_pct"] = round((atr14 / spot) * 100.0, 2)
        if len(df_hlc) >= 5:
            day_rng_pct = ((df_hlc["High"] - df_hlc["Low"]) / df_hlc["Close"].replace(0, np.nan)) * 100.0
            out["vol_w_pct"] = safe_round(day_rng_pct.tail(5).mean(), 2)
            out["vol_m_pct"] = safe_round(day_rng_pct.tail(21).mean(), 2) if len(df_hlc) >= 21 else out["vol_w_pct"]
    except Exception:
        pass

    # Volume, Avg Volume 10D/3M, Relative Volume
    if len(vol) >= 2:
        last_v = safe_float(vol.iloc[-1])
        avg10 = safe_float(vol.tail(10).mean())
        avg63 = safe_float(vol.tail(63).mean())
        out["volume"] = int(last_v) if last_v is not None else None
        out["avg_vol_10d"] = int(avg10) if avg10 is not None else None
        out["avg_vol_3m"] = int(avg63) if avg63 is not None else None
        base_v = avg63 or avg10
        if last_v and base_v and base_v > 0:
            out["rel_volume"] = round(last_v / base_v, 2)

    return out


def _extract_extended_info_stats(info: dict[str, Any], spot: float) -> dict[str, Any]:
    """yfinance t.info 1회 호출 결과에서 Finviz 70+ 핵심 통계 및 시간외(장전/장후) 시세 추출."""
    if not info:
        return {}

    def pct_from_ratio(val: Any) -> float | None:
        f = safe_float(val)
        if f is None:
            return None
        return round(f * 100.0, 2)

    cash_ps = safe_float(info.get("totalCashPerShare"))
    p_c = round(spot / cash_ps, 1) if (cash_ps and cash_ps > 0 and spot > 0) else None
    de_raw = safe_float(info.get("debtToEquity"))
    # Yahoo returns debtToEquity as percentage (e.g. 42.5 = 0.43x); normalize to ratio
    de_ratio = round(de_raw / 100.0, 2) if (de_raw is not None and abs(de_raw) > 5.0) else safe_round(de_raw, 2)

    pre_pct = safe_float(info.get("preMarketChangePercent"))
    post_pct = safe_float(info.get("postMarketChangePercent"))
    # yfinance sometimes gives decimal (0.015) or percent (1.5)
    if pre_pct is not None and abs(pre_pct) < 0.35:
        pre_pct = pre_pct * 100.0
    if post_pct is not None and abs(post_pct) < 0.35:
        post_pct = post_pct * 100.0

    return {
        "short_float_pct": pct_from_ratio(info.get("shortPercentOfFloat")),
        "short_ratio": safe_round(info.get("shortRatio"), 2),
        "shares_short": safe_float(info.get("sharesShort")),
        "insider_own_pct": pct_from_ratio(info.get("heldPercentInsiders")),
        "inst_own_pct": pct_from_ratio(info.get("heldPercentInstitutions")),
        "shares_out": safe_float(info.get("sharesOutstanding")),
        "shares_float": safe_float(info.get("floatShares")),
        "beta": safe_round(info.get("beta"), 2),
        "trailing_pe": safe_round(info.get("trailingPE"), 1),
        "forward_pe": safe_round(info.get("forwardPE"), 1),
        "peg": safe_round(info.get("pegRatio") or info.get("trailingPegRatio"), 2),
        "p_s": safe_round(info.get("priceToSalesTrailing12Months"), 2),
        "p_b": safe_round(info.get("priceToBook"), 2),
        "p_c": p_c,
        "ev_rev": safe_round(info.get("enterpriseToRevenue"), 2),
        "ev_ebitda_yf": safe_round(info.get("enterpriseToEbitda"), 1),
        "eps_ttm": safe_round(info.get("trailingEps"), 2),
        "eps_fwd": safe_round(info.get("forwardEps"), 2),
        "eps_growth_pct": pct_from_ratio(info.get("earningsGrowth")),
        "rev_growth_pct": pct_from_ratio(info.get("revenueGrowth")),
        "gross_margin_pct": pct_from_ratio(info.get("grossMargins")),
        "op_margin_pct_yf": pct_from_ratio(info.get("operatingMargins")),
        "profit_margin_pct_yf": pct_from_ratio(info.get("profitMargins")),
        "roe_pct_yf": pct_from_ratio(info.get("returnOnEquity")),
        "roa_pct": pct_from_ratio(info.get("returnOnAssets")),
        "current_ratio": safe_round(info.get("currentRatio"), 2),
        "quick_ratio": safe_round(info.get("quickRatio"), 2),
        "debt_to_eq": de_ratio,
        "payout_ratio_pct": pct_from_ratio(info.get("payoutRatio")),
        "book_per_share": safe_round(info.get("bookValue"), 2),
        "cash_per_share": safe_round(cash_ps, 2),
        "market_state": info.get("marketState"),
        "pre_market_price": safe_round(info.get("preMarketPrice"), 2),
        "pre_market_pct": safe_round(pre_pct, 2),
        "post_market_price": safe_round(info.get("postMarketPrice"), 2),
        "post_market_pct": safe_round(post_pct, 2),
    }


def _extract_earnings_surprises(yf_ticker, is_equity: bool) -> dict[str, Any]:
    """분기 EPS 서프라이즈(Beat/Miss 이력 최대 6분기) + 차기 실적 발표일·추정 EPS 수집."""
    out: dict[str, Any] = {
        "next_earnings_date": None,
        "next_eps_estimate": None,
        "history": [],
    }
    if not is_equity or yf_ticker is None:
        return out

    today = date.today()
    rows: list[dict[str, Any]] = []

    try:
        ed = yf_ticker.earnings_dates
        if ed is not None and not ed.empty:
            upcoming = []
            for ts, r in ed.iterrows():
                dt_d = ts.date() if hasattr(ts, "date") else None
                if not dt_d:
                    continue
                est = safe_float(r.get("EPS Estimate"))
                rep = safe_float(r.get("Reported EPS"))
                surp = safe_float(r.get("Surprise(%)"))
                if dt_d >= today and rep is None:
                    upcoming.append((dt_d, est))
                elif rep is not None:
                    if surp is None and est is not None and abs(est) > 1e-6:
                        surp = ((rep - est) / abs(est)) * 100.0
                    verdict = "BEAT" if (surp is not None and surp > 0.5) else ("MISS" if (surp is not None and surp < -0.5) else "MET")
                    rows.append({
                        "date": dt_d.isoformat(),
                        "eps_estimate": safe_round(est, 2),
                        "eps_actual": safe_round(rep, 2),
                        "surprise_pct": safe_round(surp, 2),
                        "verdict": verdict,
                    })
            if upcoming:
                upcoming.sort(key=lambda x: x[0])
                out["next_earnings_date"] = upcoming[0][0].isoformat()
                out["next_eps_estimate"] = safe_round(upcoming[0][1], 2)
    except Exception:
        pass

    # Fallback / supplement from earnings_history if earnings_dates had < 4 rows
    if len(rows) < 4:
        try:
            eh = yf_ticker.earnings_history
            if eh is not None and not eh.empty:
                seen_dates = {r["date"] for r in rows}
                for q_idx, r in eh.iterrows():
                    dt_str = q_idx.strftime("%Y-%m-%d") if hasattr(q_idx, "strftime") else str(q_idx)[:10]
                    if dt_str in seen_dates:
                        continue
                    est = safe_float(r.get("epsEstimate"))
                    rep = safe_float(r.get("epsActual"))
                    sp = safe_float(r.get("surprisePercent"))
                    if rep is None:
                        continue
                    surp_pct = round(sp * 100.0, 2) if sp is not None else (round(((rep - est) / abs(est)) * 100.0, 2) if (est and abs(est) > 1e-6) else None)
                    verdict = "BEAT" if (surp_pct is not None and surp_pct > 0.5) else ("MISS" if (surp_pct is not None and surp_pct < -0.5) else "MET")
                    rows.append({
                        "date": dt_str,
                        "eps_estimate": safe_round(est, 2),
                        "eps_actual": safe_round(rep, 2),
                        "surprise_pct": surp_pct,
                        "verdict": verdict,
                    })
        except Exception:
            pass

    rows.sort(key=lambda x: x["date"], reverse=True)
    out["history"] = rows[:6]
    return out


def _extract_ticker_news(yf_ticker) -> list[dict[str, Any]]:
    """yfinance t.news에서 개별 종목 최신 뉴스(최대 8건) 추출 (v0.2.54+ nested content 스키마 대응)."""
    if yf_ticker is None:
        return []
    kst = timezone(timedelta(hours=9))
    out: list[dict[str, Any]] = []
    try:
        raw = yf_ticker.news or []
        for entry in raw[:10]:
            if not isinstance(entry, dict):
                continue
            c = entry.get("content") if isinstance(entry.get("content"), dict) else entry
            title = str(c.get("title") or "").strip()
            if not title:
                continue
            url = ""
            for uk in ("canonicalUrl", "clickThroughUrl"):
                uobj = c.get(uk)
                if isinstance(uobj, dict) and uobj.get("url"):
                    url = str(uobj["url"]).strip()
                    break
            if not url:
                url = str(c.get("link") or c.get("previewUrl") or "").strip()
            if not url:
                continue

            prov = c.get("provider")
            source = str(prov.get("displayName") if isinstance(prov, dict) else (c.get("publisher") or "Yahoo Finance")).strip()

            pub_iso = ""
            pub_kst = ""
            pub_raw = c.get("pubDate") or c.get("displayTime")
            if isinstance(pub_raw, str) and pub_raw:
                try:
                    dt = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    pub_iso = dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                    pub_kst = dt.astimezone(kst).strftime("%m/%d %H:%M KST")
                except Exception:
                    pub_kst = pub_raw[:16]
            elif c.get("providerPublishTime"):
                try:
                    dt = datetime.fromtimestamp(int(c["providerPublishTime"]), tz=timezone.utc)
                    pub_iso = dt.strftime("%Y-%m-%dT%H:%M:%SZ")
                    pub_kst = dt.astimezone(kst).strftime("%m/%d %H:%M KST")
                except Exception:
                    pass

            out.append({
                "title": title,
                "source": source or "Yahoo Finance",
                "url": url,
                "published_iso": pub_iso,
                "published_kst": pub_kst,
                "summary": str(c.get("summary") or "")[:200],
            })
            if len(out) >= 8:
                break
    except Exception:
        pass
    return out


def run_options_sigma(
    limit: int | None = None,
    force_anchor: bool = False,
    only_tickers: list[str] | None = None,
) -> dict[str, Any]:
    universe = load_universe(limit=limit)
    merge_existing = bool(only_tickers)
    if only_tickers:
        wanted = {t.strip().upper() for t in only_tickers if t.strip()}
        universe = [u for u in universe if u["ticker"].upper() in wanted]

    anchors_cache = load_json(ANCHOR_FILE, {})
    macro_data = load_json(DATA_DIR / "macro.json", {})
    rf_rate = (safe_float(macro_data.get("us10y_yield"), 4.25) or 4.25) / 100.0
    web_sess = get_web_session()

    existing_payload = load_json(OPTIONS_OUT_FILE, {}) if merge_existing else {}
    results: dict[str, Any] = dict(existing_payload.get("tickers", {})) if merge_existing else {}
    errors: list[dict[str, str]] = []

    for idx, item in enumerate(universe, start=1):
        sym = item["ticker"]
        print(f"[Options/1σ {idx:02d}/{len(universe)}] Fetching {sym}...")
        try:
            t = yf.Ticker(sym)
            hist_1y = t.history(period="1y", interval="1d", auto_adjust=False)
            if hist_1y is None or hist_1y.empty:
                raise ValueError("Empty daily history")

            close_s = hist_1y["Close"].dropna()
            spot = float(close_s.iloc[-1])
            prev_close = float(close_s.iloc[-2]) if len(close_s) >= 2 else spot
            chg_pct = ((spot / prev_close) - 1.0) * 100.0 if prev_close > 0 else 0.0
            is_crypto = (item["type"] == "Crypto")
            ann_days = 365 if is_crypto else 252
            hv20 = float(close_s.pct_change().rolling(20).std().iloc[-1] * math.sqrt(ann_days)) if len(close_s) >= 21 else 0.28
            if math.isnan(hv20) or hv20 <= 0:
                hv20 = 0.28

            anchor_px, opex_date, opex_cycle = _get_or_update_anchor(sym, hist_1y, anchors_cache, force_anchor)

            # 5-Day 30m intraday candles
            hist_30m = t.history(period="5d", interval="30m", auto_adjust=False)
            intraday_30m = []
            if hist_30m is not None and not hist_30m.empty:
                for ts, row in hist_30m.tail(78).iterrows():
                    intraday_30m.append({
                        "t": ts.strftime("%Y-%m-%d %H:%M"),
                        "o": round(float(row["Open"]), 2),
                        "h": round(float(row["High"]), 2),
                        "l": round(float(row["Low"]), 2),
                        "c": round(float(row["Close"]), 2),
                        "v": int(row["Volume"]) if not pd.isna(row["Volume"]) else 0,
                    })

            # 1Y daily OHLCV (for Valley AI Summary 1M/3M/6M/1Y price chart) + 52W weekly closes
            daily_1y = []
            for ts, row in hist_1y.tail(252).iterrows():
                if pd.isna(row["Close"]):
                    continue
                daily_1y.append({
                    "d": ts.strftime("%Y-%m-%d"),
                    "o": round(float(row["Open"]), 2),
                    "h": round(float(row["High"]), 2),
                    "l": round(float(row["Low"]), 2),
                    "c": round(float(row["Close"]), 2),
                    "v": int(row["Volume"]) if not pd.isna(row["Volume"]) else 0,
                })
            weekly_series = close_s.resample("W-FRI").last().dropna().tail(52)
            yearly_weekly_closes = [
                {"d": dt.strftime("%Y-%m-%d"), "c": round(float(val), 2)}
                for dt, val in weekly_series.items()
            ]

            opt_proxy = item.get("option_proxy")
            option_source = sym
            if opt_proxy:
                try:
                    pt = yf.Ticker(opt_proxy)
                    ph = pt.history(period="5d", interval="1d", auto_adjust=False)
                    proxy_spot = float(ph["Close"].dropna().iloc[-1]) if (ph is not None and not ph.empty) else 0.0
                    proxy_rows, _ = _extract_option_rows(pt, opt_proxy, proxy_spot, web_sess) if proxy_spot > 0 else ([], [])
                    opt_rows = scale_option_rows_for_proxy(proxy_rows, spot, proxy_spot) if proxy_rows else []
                    option_source = f"PROXY:{opt_proxy}" if opt_rows else "HV20_FALLBACK"
                except Exception:
                    opt_rows = []
                    option_source = "HV20_FALLBACK"
            else:
                opt_rows, _ = _extract_option_rows(t, sym, spot, web_sess)
                option_source = sym if opt_rows else "HV20_FALLBACK"

            sigma_gex = compute_sigma_and_gex(
                spot,
                anchor_px,
                opt_rows,
                rf_rate=rf_rate,
                hv20_fallback=hv20,
                option_source=option_source,
                is_crypto=is_crypto,
            )
            earn_anchor = _extract_earnings_or_quarter_anchor(t, hist_1y, is_equity=(item["type"] == "Equity"))
            sigma_gex["opex_anchor_price"] = round(anchor_px, 2)
            sigma_gex["opex_anchor_date"] = opex_date
            sigma_gex["opex_cycle"] = opex_cycle
            sigma_gex.update(earn_anchor)
            tech = _compute_chart_score(spot, hist_1y)
            recap = _compute_weekly_band_recap(hist_1y)

            # Fast info for Market Cap / Beta / Volume
            fast_info = {}
            try:
                fi = t.fast_info
                fast_info = {
                    "market_cap": safe_float(getattr(fi, "market_cap", None)),
                    "shares": safe_float(getattr(fi, "shares", None)),
                    "last_volume": safe_float(getattr(fi, "last_volume", None)),
                    "year_high": safe_round(getattr(fi, "year_high", None), 2),
                    "year_low": safe_round(getattr(fi, "year_low", None), 2),
                }
            except Exception:
                pass

            # Single t.info fetch reused across dividend, company_profile, and Finviz 70+ stats
            inf: dict[str, Any] = {}
            try:
                inf = t.info or {}
            except Exception:
                inf = {}

            is_eq = (item["type"] == "Equity")
            analyst_div = _extract_analyst_and_dividend(t, spot, is_equity=is_eq, info=inf)
            earnings_surprises = _extract_earnings_surprises(t, is_equity=is_eq)
            ticker_news = _extract_ticker_news(t)

            finviz_stats = _compute_ohlcv_finviz_stats(spot, hist_1y, tech)
            finviz_stats.update(_extract_extended_info_stats(inf, spot))
            if earnings_surprises.get("next_earnings_date"):
                finviz_stats["next_earnings_date"] = earnings_surprises["next_earnings_date"]
                finviz_stats["next_eps_estimate"] = earnings_surprises.get("next_eps_estimate")

            company_profile = {
                "industry": inf.get("industry") or item["theme"],
                "website": inf.get("website"),
                "country": inf.get("country") or "United States",
                "employees": inf.get("fullTimeEmployees"),
                "summary": (inf.get("longBusinessSummary") or "")[:480],
                "forward_pe": safe_round(inf.get("forwardPE"), 1),
                "price_to_book": safe_round(inf.get("priceToBook"), 2),
                "beta": safe_round(inf.get("beta"), 2),
                "short_ratio": safe_round(inf.get("shortRatio"), 2),
            }

            results[sym] = {
                "company_profile": company_profile,
                "finviz_stats": finviz_stats,
                "earnings_surprises": earnings_surprises,
                "news": ticker_news,
                "daily_1y": daily_1y,
                "ticker": sym,
                "name": item["name"],
                "type": item["type"],
                "sector": item["sector"],
                "theme": item["theme"],
                "price": round(spot, 2),
                "prev_close": round(prev_close, 2),
                "change_pct": round(chg_pct, 2),
                "hv20_pct": round(hv20 * 100.0, 2),
                "fast_info": fast_info,
                "analyst": analyst_div,
                "sigma_gex": sigma_gex,
                "technicals": tech,
                "band_recap": recap,
                "intraday_30m": intraday_30m,
                "yearly_weekly_closes": yearly_weekly_closes,
                "updated_at": utc_now_iso(),
            }
        except Exception as exc:
            print(f"  [WARN] {sym} failed: {exc}")
            errors.append({"ticker": sym, "error": str(exc)})
        time.sleep(0.25)

    # Leveraged ETF reference closes for calculator
    leverage_prices = []
    for pair in LEVERAGE_MAP:
        entry = dict(pair)
        for role in ("base", "bull", "bear"):
            tk = pair[role]
            if tk in results:
                entry[f"{role}_price"] = results[tk]["price"]
            else:
                try:
                    h = yf.Ticker(tk).history(period="5d")
                    entry[f"{role}_price"] = round(float(h["Close"].dropna().iloc[-1]), 2) if not h.empty else None
                except Exception:
                    entry[f"{role}_price"] = None
        leverage_prices.append(entry)

    save_json(ANCHOR_FILE, anchors_cache)
    payload = {
        "generated_at": utc_now_iso(),
        "count": len(results),
        "leverage_pairs": leverage_prices,
        "tickers": results,
        "errors": errors,
    }
    save_json(OPTIONS_OUT_FILE, payload)
    print(f"[Options/1σ] Saved {len(results)} tickers to {OPTIONS_OUT_FILE}")
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--force-anchor", action="store_true")
    parser.add_argument("--tickers", type=str, default="", help="쉼표 구분 특정 티커만 갱신 후 기존 options_sigma_raw.json에 병합")
    args = parser.parse_args()
    only = [x.strip().upper() for x in args.tickers.split(",") if x.strip()] if args.tickers else None
    run_options_sigma(limit=args.limit, force_anchor=args.force_anchor, only_tickers=only)
