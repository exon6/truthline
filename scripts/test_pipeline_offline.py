"""
TRUTHLINE // 오프라인 단위 테스트 (네트워크 없이 수학·파서·계약 무결성 검증)
"""

import json
import sys
from pathlib import Path
import pandas as pd
_ME = "ME" if tuple(int(x) for x in pd.__version__.split(".")[:2]) >= (2, 2) else "M"

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import bs_gamma, bs_implied_vol, load_universe, resolve_cik
from fetch_options_sigma import compute_sigma_and_gex, scale_option_rows_for_proxy, third_friday_of_month, latest_monthly_opex_date, compute_tl_range
from fetch_sec_fundamentals import parse_company_financials, parse_form4_xml, _parse_13f_infotable
from run_valuation_engine import compute_truthline_target, compute_damodaran_fcff
from fetch_macro_fred import compute_macro_regime, compute_vix_buy_sell_indicator, compute_credit_liquidity_indicator, compute_extended_market_indicators, compute_soxx_us10y_indicator
from generate_ai_narrative import build_ticker_narrative, evaluate_falsification, build_timeline_narrative, build_watchpoints
from build_all import compute_snowflake_scores, compute_truthline_symbol_state
from backtest_truthline_target import generate_offline_panel, evaluate_weights, optimize_weights_simplex


def run_tests() -> None:
    # 1. Universe v2 integrity (ETFs + Full Nasdaq-100 + Non-NDX High-Vol)
    u = load_universe()
    tickers = {x["ticker"] for x in u}
    assert len(u) >= 130, f"Expected >=130 tickers, got {len(u)}"
    assert len(tickers) == len(u), "Duplicate tickers detected"
    for must_have in ("SPY", "QQQ", "SOXX", "BTC-USD", "TQQQ", "SOXL", "SMH", "NVDA", "AAPL", "SPCX", "ANT", "TSM", "ORCL"):
        assert must_have in tickers, f"Missing required ticker: {must_have}"
    for must_exclude in ("BRK-B", "DIA", "XLK", "XLV"):
        assert must_exclude not in tickers, f"Excluded ticker still present: {must_exclude}"
    assert resolve_cik("AAPL", None, {"AAPL": "0000320193"}) == "0000320193"

    # 2. Black-Scholes Gamma & IV solver round-trip
    g = bs_gamma(spot=100.0, strike=100.0, t_years=7 / 365.0, r=0.0425, iv=0.30)
    assert 0.05 < g < 0.15, f"Unexpected ATM gamma: {g}"
    solved_iv = bs_implied_vol(market_price=3.20, spot=100.0, strike=100.0, t_years=30 / 365.0, r=0.0425, option_type="call")
    assert solved_iv is not None and 0.20 < solved_iv < 0.35, f"Unexpected solved IV: {solved_iv}"

    # 3. Monthly OpEx Expected Move (TL-Range 0~100) & GEX engine (Confluence test)
    mock_opts = [
        {"expiration": "2026-12-18", "dte": 21, "type": "call", "strike": 100.0, "oi": 5000, "volume": 1200, "iv": 0.35, "gamma": None, "bid": 3.5, "ask": 3.6, "last": 3.55},
        {"expiration": "2026-12-18", "dte": 21, "type": "put",  "strike": 100.0, "oi": 4000, "volume": 1000, "iv": 0.35, "gamma": None, "bid": 3.4, "ask": 3.5, "last": 3.45},
        {"expiration": "2026-12-18", "dte": 21, "type": "call", "strike": 110.0, "oi": 9000, "volume": 2000, "iv": 0.34, "gamma": None, "bid": 1.1, "ask": 1.2, "last": 1.15},
        {"expiration": "2026-12-18", "dte": 21, "type": "put",  "strike": 90.0,  "oi": 15000,"volume": 3500, "iv": 0.36, "gamma": None, "bid": 1.2, "ask": 1.3, "last": 1.25},
    ]
    sg = compute_sigma_and_gex(spot=92.0, anchor_price=100.0, option_rows=mock_opts, rf_rate=0.0425)
    assert sg["gex_s1"] == 90.0, f"Expected S1=90.0, got {sg['gex_s1']}"
    assert sg["gex_r1"] == 110.0, f"Expected R1=110.0, got {sg['gex_r1']}"
    assert sg["sigma_gex_confluence"] is True, f"Expected OpEx+GEX confluence at ~89.9 vs 90.0, got {sg}"
    assert sg["tl_range"] <= 15 and sg["z_score"] < -0.7

    # 4. Damodaran 2-Stage FCFF valuation sanity
    dcf = compute_damodaran_fcff(
        price=150.0, shares_m=1000.0, base_rev_m=100000.0, base_ebit_m=30000.0,
        cash_m=20000.0, debt_m=10000.0, rev_growth_5y=0.12, target_op_margin=0.30,
        sales_to_capital=2.0, wacc=0.09, terminal_growth=0.03, tax_rate=0.21, terminal_roic=0.18
    )
    assert dcf["valid"] is True and dcf["intrinsic_value"] > 200.0, f"Unexpected DCF output: {dcf}"
    assert len(dcf["projections"]) == 5

    # 5. SEC Form 4 & 13F XML parsers
    sample_f4 = """<ownershipDocument>
      <reportingOwner>
        <reportingOwnerId><rptOwnerName>COOK TIMOTHY D</rptOwnerName></reportingOwnerId>
        <reportingOwnerRelationship><officerTitle>CEO</officerTitle></reportingOwnerRelationship>
      </reportingOwner>
      <nonDerivativeTable><nonDerivativeTransaction>
        <transactionDate><value>2026-11-10</value></transactionDate>
        <transactionCoding><transactionCode>P</transactionCode></transactionCoding>
        <transactionAmounts>
          <transactionShares><value>10000</value></transactionShares>
          <transactionPricePerShare><value>220.50</value></transactionPricePerShare>
        </transactionAmounts>
      </nonDerivativeTransaction></nonDerivativeTable>
    </ownershipDocument>"""
    txns = parse_form4_xml(sample_f4)
    assert len(txns) == 1 and txns[0]["action"] == "BUY" and txns[0]["value_usd"] == 2205000.0

    sample_13f = """<informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">
      <infoTable><nameOfIssuer>APPLE INC</nameOfIssuer><value>500000</value><shrsOrPrnAmt><sshPrnamt>2000000</sshPrnamt></shrsOrPrnAmt></infoTable>
    </informationTable>"""
    h13f = _parse_13f_infotable(sample_13f)
    assert "APPLE" in h13f and h13f["APPLE"]["value_k"] == 500000.0

    # 6. Macro Regime 4-Quadrant Engine
    idx = pd.date_range("2023-01-31", periods=36, freq=_ME)
    series_map = {
        "INDPRO": pd.Series([100 + i * 0.5 for i in range(36)], index=idx),
        "PAYEMS": pd.Series([150000 + i * 250 for i in range(36)], index=idx),
        "UNRATE": pd.Series([4.0 - i * 0.01 for i in range(36)], index=idx),
        "CPIAUCSL": pd.Series([300 + i * 0.3 for i in range(36)], index=idx),
        "PCEPILFE": pd.Series([120 + i * 0.1 for i in range(36)], index=idx),
    }
    reg = compute_macro_regime(series_map)
    assert reg["current_regime"] in ("GOLDILOCKS", "REFLATION", "STAGFLATION", "DEFLATION_SLOWDOWN")
    assert len(reg["trajectory_4m"]) == 4

    # 7. Deterministic AI Narrative fallback
    nar = build_ticker_narrative({
        "ticker": "NVDA", "price": 140.0, "sigma_gex": sg,
        "valuation": {"intrinsic_value": 180.0, "margin_of_safety_pct": 28.6, "verdict": "UNDERVALUED"},
        "technicals": {"chart_score": 85, "below_ma20_2d": False},
        "insiders": {"summary_90d": {"cluster_buy_signal": True, "net_usd": 500000}},
        "superinvestors": [{"fund": "Duquesne Family Office", "action": "ADDED"}],
    }, use_llm=False)
    assert "NVDA" in nar["verdict_summary"] and len(nar["bull_case"]) >= 3

    # 8. BTC-USD via IBIT option proxy scaling invariance test
    ibit_spot = 55.0
    btc_spot = 93500.0  # exact 1700x scale
    ibit_opts = [
        {"expiration": "2026-12-04", "dte": 7, "type": "call", "strike": 58.0, "oi": 20000, "volume": 5000, "iv": 0.55, "gamma": None, "bid": 1.1, "ask": 1.2, "last": 1.15},
        {"expiration": "2026-12-04", "dte": 7, "type": "put",  "strike": 52.0, "oi": 25000, "volume": 6000, "iv": 0.57, "gamma": None, "bid": 1.0, "ask": 1.1, "last": 1.05},
    ]
    sg_ibit = compute_sigma_and_gex(spot=ibit_spot, anchor_price=55.0, option_rows=ibit_opts, rf_rate=0.0425)
    scaled_btc_opts = scale_option_rows_for_proxy(ibit_opts, spot=btc_spot, proxy_spot=ibit_spot)
    sg_btc = compute_sigma_and_gex(spot=btc_spot, anchor_price=93500.0, option_rows=scaled_btc_opts, rf_rate=0.0425, option_source="PROXY:IBIT", is_crypto=True)
    assert sg_btc["option_source"] == "PROXY:IBIT"
    assert abs(sg_btc["net_gex_m"] - sg_ibit["net_gex_m"]) < 0.05, f"GEX invariance broken: {sg_btc['net_gex_m']} vs {sg_ibit['net_gex_m']}"
    assert sg_btc["gex_r1"] == 98600.0 and sg_btc["gex_s1"] == 88400.0, f"Unexpected BTC walls: {sg_btc['gex_s1']} / {sg_btc['gex_r1']}"
    assert abs(sg_btc["atm_iv_pct"] - sg_ibit["atm_iv_pct"]) < 0.1

    # 9. FALSIFICATION automated rule trigger engine
    f_res = evaluate_falsification({
        "ticker": "NVDA",
        "price": 120.0,
        "sigma_gex": {"gex_s1": 125.0, "gamma_regime": "SHORT_GAMMA", "z_score": -1.4, "band_status": "-1σ"},
        "technicals": {"below_ma20_2d": True, "chart_score": 25},
        "valuation": {"margin_of_safety_pct": 18.0},
        "financials": {"annual": [{"revenue_yoy_pct": 42.0, "op_margin_pct": 58.0}]},
        "insiders": {"summary_90d": {"buy_usd": 0, "sell_usd": 10000000, "net_usd": -10000000, "buy_count": 0}},
    })
    assert f_res["status"] == "TRIGGERED" and f_res["triggered_count"] == 2, f"Expected 2 triggers, got {f_res}"
    assert f_res["custom_thesis"] is not None

    # 10. VIX BUY & SELL Indicator (exact photo spec) + Credit & Liquidity Indicator
    d_idx = pd.date_range("2025-01-01", periods=120, freq="B")
    vix_s = pd.Series([16.0 + (i % 12) for i in range(119)] + [25.50], index=d_idx)
    vix3m_s = pd.Series([18.0] * 119 + [24.75], index=d_idx)
    spy_s = pd.Series([500.0 + i * 0.8 for i in range(120)], index=d_idx)
    vi = compute_vix_buy_sell_indicator(vix_s, vix3m_s, spy_s, vix_pc_ratio=1.00)
    assert vi["signal"] == "BUY" and vi["score"] >= 85 and vi["confirm_text"] == "확인 2/2", f"Unexpected VIX ind: {vi}"
    ci = compute_credit_liquidity_indicator({"BAMLH0A0HYM2": {"latest": 2.9}, "T10Y2Y": {"latest": 0.15}, "M2SL": {"yoy_pct": 3.2}})
    assert ci["signal"] == "BUY" and ci["score"] >= 70, f"Unexpected Credit ind: {ci}"

    # 11. Extended 6 Free Market Indicators + 5-Axis Snowflake Score Engine
    ext6 = compute_extended_market_indicators(
        {"DGS10": pd.Series([4.1]*100 + [4.25]*20, index=d_idx), "DGS3MO": pd.Series([4.4]*120, index=d_idx), "UNRATE": pd.Series([3.9]*108 + [4.1]*12, index=d_idx)},
        {"BAMLH0A0HYM2": {"latest": 2.95}},
        vix_s, spy_s, spy_s, spy_s * 1.1, pd.Series([95.0]*120, index=d_idx),
        pd.Series([80000.0 + i*100 for i in range(120)], index=d_idx),
        pd.Series([104.0]*120, index=d_idx), pd.Series([2600.0]*120, index=d_idx),
    )
    assert len(ext6) == 6, f"Expected 6 extended indicators, got {len(ext6)}"
    sf = compute_snowflake_scores("Equity", {"margin_of_safety_pct": 22.0, "multiples": {"pe": 20, "industry_median_pe": 28}}, {"analyst_upside_pct": 18.0, "dividend_yield_pct": 1.6, "estimates": [{"eps_growth_pct": 18, "rev_growth_pct": 14}]}, [{"revenue_yoy_pct": 16, "roic_pct": 25, "op_margin_pct": 28, "net_debt_m": -5000, "fcf_m": 12000}])
    assert sf["total"] >= 22 and 0 <= sf["value"] <= 6, f"Unexpected snowflake: {sf}"

    # 12. SOXX x US10Y Regime Indicator + Timeline Narrative + Causal Watchpoints
    soxx_s = pd.Series([220.0 + i * 0.4 for i in range(120)], index=d_idx)
    y10_s = pd.Series([4.0 + (i % 15) * 0.03 for i in range(120)], index=d_idx)
    sx = compute_soxx_us10y_indicator(soxx_s, y10_s)
    assert sx["id"] == "soxx_us10y" and len(sx["chart_series"]) >= 10, f"Unexpected SOXXx10Y: {sx}"
    mock_daily = [{"d": (pd.Timestamp("2026-01-01") + pd.Timedelta(days=i)).strftime("%Y-%m-%d"), "c": 100.0 + i * 0.5} for i in range(60)]
    tn = build_timeline_narrative({"ticker": "NVDA", "price": 149.3, "daily_1y": mock_daily, "ir_filings": [{"form": "10-Q", "date": "2026-02-10", "description": "Q3 Report"}], "valuation": {"intrinsic_value": 195.0, "wacc_breakdown": {"beta": 1.38}}, "analyst": {"target_mean": 180.0}}, spy_daily=mock_daily)
    assert len(tn["phases"]) == 5 and tn["future_scenario"]["bull_target"] > 149.3
    wps = build_watchpoints({"ticker": "NVDA", "name": "NVIDIA", "sigma_gex": {"anchor_price": 150, "band_width_pct": 6.0, "gamma_regime": "LONG_GAMMA", "z_score": -1.1, "gex_s1": 140, "gex_r1": 160, "lower_1s": 141, "zero_gamma": 145}, "valuation": {"intrinsic_value": 195, "margin_of_safety_pct": 25.0}, "financials": {"annual": [{"revenue_yoy_pct": 58.0, "op_margin_pct": 62.0}]}})
    assert len(wps) == 2 and len(wps[0]["nodes"]) == 3 and len(wps[0]["checklist"]) >= 2

    # 13. TRUTHLINE v11 Convergence Target Engine (4-model ensemble + 3 multipliers + Confidence + STRONG_LINE_LOCK)
    t_nvda = compute_truthline_target(
        price=149.3, row_type="Equity",
        val={"intrinsic_value": 182.75, "multiples": {"pe": 38.2, "industry_median_pe": 32.0, "ev_ebitda": 31.4, "industry_median_ev_ebitda": 24.0, "fcf_yield_pct": 2.8}},
        analyst={"target_median": 178.0, "target_mean": 178.0},
        annuals=[{"revenue_yoy_pct": 58.2, "fcf_m": 45000.0}],
        macro={"us10y_yield": 4.25, "indicators": {"BAMLH0A0HYM2": {"latest": 2.92}}, "regime": {"current_regime": "GOLDILOCKS"}},
        snowflake={"past": 6, "health": 5},
        insiders_90d={"cluster_buy_signal": False},
        guru_count=3,
        falsif_status="INTACT",
        sigma_gex={"z_score": -1.18, "sigma_gex_confluence": True},
    )
    assert t_nvda is not None and t_nvda["target_price"] > 149.3 and t_nvda["profile_type"] == "HIGH_GROWTH"
    assert t_nvda["confidence_grade"] in ("A", "B") and t_nvda["multipliers"]["falsif"] == 1.00

    # Test Falsification TRIGGERED 0.80x haircut & ETF returning None
    t_trig = compute_truthline_target(
        price=100.0, row_type="Equity",
        val={"intrinsic_value": 120.0, "multiples": {"pe": 20.0, "industry_median_pe": 24.0, "fcf_yield_pct": 4.0}},
        analyst={"target_median": 125.0},
        annuals=[{"revenue_yoy_pct": 8.0, "fcf_m": 2000.0}],
        macro={"us10y_yield": 4.25, "indicators": {"BAMLH0A0HYM2": {"latest": 3.0}}, "regime": {"current_regime": "GOLDILOCKS"}},
        snowflake={"past": 3, "health": 3},
        insiders_90d={}, guru_count=0, falsif_status="TRIGGERED",
        sigma_gex={"z_score": -1.5, "sigma_gex_confluence": True},
    )
    assert t_trig["multipliers"]["falsif"] == 0.80 and t_trig["tactical_signal"] == "FALSIFIED"
    assert compute_truthline_target(500.0, "ETF", None, None, [], None, None, None, 0, "INTACT", {}) is None

    # 14. 3-Year Walk-Forward Backtest & Simplex Weight Optimizer
    bt_obs = generate_offline_panel(seed=42)
    assert len(bt_obs) == 240, f"Expected 240 panel observations, got {len(bt_obs)}"
    base_bt = evaluate_weights(bt_obs, {"dcf": 0.35, "rel": 0.25, "street": 0.25, "fcf": 0.15})
    assert base_bt["count"] == 240 and base_bt["hit_rate_pct"] >= 65.0 and base_bt["quintile_spread_pct"] > 10.0, f"Unexpected BT: {base_bt}"
    opt_w, opt_bt = optimize_weights_simplex(bt_obs, {"dcf": 0.35, "rel": 0.25, "street": 0.25, "fcf": 0.15}, step=0.10)
    assert abs(sum(opt_w.values()) - 1.0) < 1e-6 and opt_bt["mdape_pct"] <= base_bt["mdape_pct"] + 0.5

    # 15. TRUTHLINE v12 Dual Anchor (Monthly OpEx 3rd Friday) + TL-Range (0~100) + ◉◎○✕ Symbol System
    assert third_friday_of_month(2026, 11) == pd.Timestamp("2026-11-20").date()
    assert latest_monthly_opex_date(pd.Timestamp("2026-11-28").date()) == pd.Timestamp("2026-11-20").date()
    assert latest_monthly_opex_date(pd.Timestamp("2026-11-18").date()) == pd.Timestamp("2026-10-16").date()
    r_mid, z_mid = compute_tl_range(0.0)
    r_lo, z_lo = compute_tl_range(-1.2)
    r_hi, z_hi = compute_tl_range(1.3)
    assert r_mid == 50 and z_mid == "CRUISE"
    assert r_lo == -10 and z_lo == "LOWER_BREACH"
    assert r_hi == 115 and z_hi == "OVERHEAT"
    assert compute_truthline_symbol_state("Equity", 12, "INTACT", True, {"upside_pct": 22.0})["symbol"] == "◉"
    assert compute_truthline_symbol_state("Equity", 55, "INTACT", False, {"upside_pct": 5.0})["symbol"] == "◎"
    assert compute_truthline_symbol_state("Equity", 112, "INTACT", False, {"upside_pct": 5.0})["symbol"] == "○"
    assert compute_truthline_symbol_state("Equity", 10, "TRIGGERED", True, {"upside_pct": 30.0})["symbol"] == "✕"

    print("ALL 15 OFFLINE VERIFICATION TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
