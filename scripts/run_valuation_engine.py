"""
TRUTHLINE // 다모다란(Aswath Damodaran) 2단계 FCFF 내재가치 & 상대가치 엔진
- SEC 재무제표 + FRED 무위험이자율(10Y) + NYU Stern 업종 벤치마크 결합
- 합성 신용등급 기반 부채비용(Kd), 자동 WACC, 5년 FCFF 추정, 5x5 민감도 매트릭스 산출
- 프론트엔드 슬라이더에서 즉시 재계산할 수 있도록 기본 입력 파라미터(defaults) 함께 저장
"""

from __future__ import annotations

import math

from typing import Any

import numpy as np

from common import (
    CONFIG_DIR,
    DATA_DIR,
    load_json,
    load_universe,
    safe_float,
    safe_round,
    save_json,
    utc_now_iso,
)

VALUATION_OUT_FILE = DATA_DIR / "valuation_raw.json"


def _synthetic_credit_spread(icr: float | None, spreads_table: list[dict[str, Any]]) -> tuple[str, float]:
    if icr is None:
        return "A", 0.0120
    for row in spreads_table:
        if icr >= row["min_icr"]:
            return row["rating"], float(row["spread"])
    return "CCC", 0.0850


def compute_damodaran_fcff(
    price: float,
    shares_m: float,
    base_rev_m: float,
    base_ebit_m: float,
    cash_m: float,
    debt_m: float,
    rev_growth_5y: float,
    target_op_margin: float,
    sales_to_capital: float,
    wacc: float,
    terminal_growth: float,
    tax_rate: float = 0.21,
    terminal_roic: float = 0.16,
) -> dict[str, Any]:
    """투명한 2단계 FCFF 모델 (프론트엔드 JS와 100% 동일한 수식 계약)."""
    if shares_m <= 0 or base_rev_m <= 0 or wacc <= terminal_growth + 0.005:
        return {"valid": False, "intrinsic_value": None, "margin_of_safety_pct": None}

    cur_margin = max(-0.20, min(0.70, base_ebit_m / base_rev_m))
    revs = []
    ebits = []
    fcffs = []
    pv_fcffs = []

    prev_rev = base_rev_m
    for yr in range(1, 6):
        # Linear fade of growth & margin toward target by year 5
        fade = yr / 5.0
        g_yr = rev_growth_5y * (1.0 - 0.30 * fade) + terminal_growth * (0.30 * fade)
        rev = prev_rev * (1.0 + g_yr)
        margin = cur_margin + (target_op_margin - cur_margin) * fade
        ebit = rev * margin
        nopat = ebit * (1.0 - tax_rate)
        reinvestment = max(0.0, (rev - prev_rev) / max(sales_to_capital, 0.5))
        fcff = nopat - reinvestment
        pv = fcff / ((1.0 + wacc) ** yr)

        revs.append(round(rev, 1))
        ebits.append(round(ebit, 1))
        fcffs.append(round(fcff, 1))
        pv_fcffs.append(pv)
        prev_rev = rev

    # Terminal Year (Year 6)
    rev_6 = prev_rev * (1.0 + terminal_growth)
    nopat_6 = rev_6 * target_op_margin * (1.0 - tax_rate)
    reinv_rate_term = min(0.75, max(0.0, terminal_growth / max(terminal_roic, wacc)))
    fcff_6 = nopat_6 * (1.0 - reinv_rate_term)
    terminal_value = fcff_6 / (wacc - terminal_growth)
    pv_terminal = terminal_value / ((1.0 + wacc) ** 5)

    enterprise_val_m = sum(pv_fcffs) + pv_terminal
    equity_val_m = max(0.0, enterprise_val_m + cash_m - debt_m)
    intrinsic_per_share = equity_val_m / shares_m
    mos_pct = ((intrinsic_per_share / price) - 1.0) * 100.0 if price > 0 else 0.0

    return {
        "valid": True,
        "intrinsic_value": round(intrinsic_per_share, 2),
        "margin_of_safety_pct": round(mos_pct, 1),
        "enterprise_value_m": round(enterprise_val_m, 1),
        "equity_value_m": round(equity_val_m, 1),
        "pv_stage1_m": round(sum(pv_fcffs), 1),
        "pv_terminal_m": round(pv_terminal, 1),
        "projections": [
            {"year": f"Y+{i+1}", "revenue_m": revs[i], "ebit_m": ebits[i], "fcff_m": fcffs[i]}
            for i in range(5)
        ],
    }




def compute_truthline_target(
    price: float,
    row_type: str,
    val: dict[str, Any] | None,
    analyst: dict[str, Any] | None,
    annuals: list[dict[str, Any]],
    macro: dict[str, Any] | None,
    snowflake: dict[str, Any] | None,
    insiders_90d: dict[str, Any] | None,
    guru_count: int,
    falsif_status: str,
    sigma_gex: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """
    TRUTHLINE v11 수렴주가(12M Convergence Target) 2계층 앙상블 엔진:
      1단계: 4대 독립 밸류에이션(DCF · 상대멀티플 · 월가컨센서스×0.95 · FCF역산)
             기업 유형별 자동 가중치 + 극단값 Winsorizing([-60%, +80%])
      2단계: 3대 승수 보정 (M_macro × M_quality × M_falsif)
      3단계: 모델 간 분산 기반 신뢰도 등급 (A / B / C) 및 Bear~Bull 밴드
      4단계: 단기 수급(1σ · GEX 중첩) 결합 전술 시그널 (STRONG LINE LOCK 등)
    """
    if row_type != "Equity" or price <= 0 or not val:
        return None

    mult = val.get("multiples") or {}
    latest = annuals[-1] if annuals else {}
    analyst = analyst or {}
    macro = macro or {}
    snowflake = snowflake or {}
    insiders_90d = insiders_90d or {}
    sigma_gex = sigma_gex or {}

    # Helper: Winsorize extreme model outliers to [-60%, +80%] vs spot so one wild model never breaks the average
    def _clip_model(v: float | None) -> float | None:
        if v is None or v <= 0 or math.isnan(v):
            return None
        return max(price * 0.40, min(price * 1.80, float(v)))

    # --- Model 1: Damodaran 2-Stage FCFF DCF ---
    raw_dcf = safe_float(val.get("intrinsic_value"))
    v_dcf = _clip_model(raw_dcf)

    # --- Model 2: Relative Multiple Implied Price (Industry Median PE & EV/EBITDA or EV/Sales) ---
    rel_candidates: list[float] = []
    pe = safe_float(mult.get("pe"))
    ind_pe = safe_float(mult.get("industry_median_pe"))
    if pe and pe > 0 and ind_pe and ind_pe > 0:
        rel_candidates.append(price * (ind_pe / pe))

    ev_eb = safe_float(mult.get("ev_ebitda"))
    ind_ev_eb = safe_float(mult.get("industry_median_ev_ebitda"))
    if ev_eb and ev_eb > 0 and ind_ev_eb and ind_ev_eb > 0:
        rel_candidates.append(price * (ind_ev_eb / ev_eb))

    ev_s = safe_float(mult.get("ev_sales"))
    ind_ev_s = safe_float(mult.get("industry_median_ev_sales"))
    if not rel_candidates and ev_s and ev_s > 0 and ind_ev_s and ind_ev_s > 0:
        rel_candidates.append(price * (ind_ev_s / ev_s))

    raw_rel = (sum(rel_candidates) / len(rel_candidates)) if rel_candidates else None
    v_rel = _clip_model(raw_rel)

    # --- Model 3: Wall Street Consensus (Median/Mean × 0.95 optimism-bias correction) ---
    t_med = safe_float(analyst.get("target_median")) or safe_float(analyst.get("target_mean"))
    raw_street = (t_med * 0.95) if (t_med and t_med > 0) else None
    v_street = _clip_model(raw_street)

    # --- Model 4: FCF Yield Implied Value (Cash Flow Reality Anchor) ---
    us10y_pct = safe_float(macro.get("us10y_yield"), 4.25) or 4.25
    fcf_yield_pct = safe_float(mult.get("fcf_yield_pct"))
    rev_yoy = safe_float(latest.get("revenue_yoy_pct"), 10.0) or 10.0
    # Target FCF yield scales inversely with growth: high growth tolerates lower FCF yield (~3.0%), mature expects (~5.2%)
    target_fcf_y = max(2.6, min(6.0, (us10y_pct + 1.8) - max(0.0, min(25.0, rev_yoy)) * 0.12))
    raw_fcf = (price * (fcf_yield_pct / target_fcf_y)) if (fcf_yield_pct and fcf_yield_pct > 0.3) else None
    v_fcf = _clip_model(raw_fcf)

    # --- Company-Type Automatic Weighting ---
    fcf_m = safe_float(latest.get("fcf_m"))
    if (fcf_m is not None and fcf_m <= 0) or (pe is not None and pe <= 0):
        profile_type = "UNPROFITABLE_GROWTH"
        profile_label_ko = "초기·적자 성장형"
        base_w = {"dcf": 0.15, "rel": 0.45, "street": 0.40, "fcf": 0.00}
    elif rev_yoy >= 20.0 or (pe is not None and pe >= 38.0):
        profile_type = "HIGH_GROWTH"
        profile_label_ko = "고성장 테크형"
        base_w = {"dcf": 0.35, "rel": 0.25, "street": 0.30, "fcf": 0.10}
    else:
        profile_type = "MATURE_QUALITY"
        profile_label_ko = "성숙 우량형"
        base_w = {"dcf": 0.40, "rel": 0.25, "street": 0.15, "fcf": 0.20}

    model_vals = {"dcf": v_dcf, "rel": v_rel, "street": v_street, "fcf": v_fcf}
    avail = {k: v for k, v in model_vals.items() if v is not None and base_w[k] > 0}
    if not avail:
        return None

    w_sum = sum(base_w[k] for k in avail)
    eff_w = {k: (base_w[k] / w_sum) if k in avail else 0.0 for k in ("dcf", "rel", "street", "fcf")}
    p_base = sum(avail[k] * eff_w[k] for k in avail)

    # --- Step 2: 3 Multipliers (M_macro × M_quality × M_falsif) ---
    # 2a) Macro Multiplier (0.90 ~ 1.05) from HY OAS & SOXX x 10Y / Macro Regime
    hy_oas = safe_float(((macro.get("indicators") or {}).get("BAMLH0A0HYM2") or {}).get("latest"), 3.1) or 3.1
    m_macro = 1.00
    if hy_oas >= 5.0:
        m_macro -= 0.08
    elif hy_oas >= 4.2:
        m_macro -= 0.04
    elif hy_oas <= 3.2:
        m_macro += 0.02

    cur_reg = ((macro.get("regime") or {}).get("current_regime")) or "GOLDILOCKS"
    if cur_reg == "GOLDILOCKS":
        m_macro += 0.02
    elif cur_reg == "STAGFLATION":
        m_macro -= 0.05
    elif cur_reg == "SLOWDOWN":
        m_macro -= 0.02
    m_macro = round(max(0.90, min(1.05, m_macro)), 3)

    # 2b) Quality & Smart Money Multiplier (0.93 ~ 1.07)
    sf_past = float(snowflake.get("past", 3) or 3)
    sf_health = float(snowflake.get("health", 3) or 3)
    m_quality = 1.00 + ((sf_past + sf_health - 6.0) / 6.0) * 0.04
    if insiders_90d.get("cluster_buy_signal"):
        m_quality += 0.025
    if guru_count >= 2:
        m_quality += 0.015
    m_quality = round(max(0.93, min(1.07, m_quality)), 3)

    # 2c) FALSIFICATION Haircut Multiplier (TRUTHLINE Signature Safety Rule)
    f_map = {"INTACT": 1.00, "WARNING": 0.92, "TRIGGERED": 0.80}
    m_falsif = f_map.get(falsif_status or "INTACT", 1.00)

    target_price = round(p_base * m_macro * m_quality * m_falsif, 2)
    upside_pct = round(((target_price / price) - 1.0) * 100.0, 1)

    # --- Step 3: Dispersion & Confidence Grade (A / B / C) ---
    vals_list = list(avail.values())
    mean_v = sum(vals_list) / len(vals_list)
    if len(vals_list) >= 2 and mean_v > 0:
        std_v = math.sqrt(sum((x - mean_v) ** 2 for x in vals_list) / len(vals_list))
        disp_pct = round((std_v / mean_v) * 100.0, 1)
    else:
        disp_pct = 35.0

    if len(vals_list) >= 3 and disp_pct <= 15.0:
        conf_grade = "A"
    elif len(vals_list) >= 2 and disp_pct <= 32.0:
        conf_grade = "B"
    else:
        conf_grade = "C"

    band_spread = max(0.10, min(0.28, (disp_pct / 100.0) * 0.9 + 0.06))
    bear_target = round(target_price * (1.0 - band_spread), 2)
    bull_target = round(target_price * (1.0 + band_spread), 2)

    # --- Step 4: Tactical Lock-On Signal (Convergence + 1σ / GEX Confluence) ---
    z_score = float(sigma_gex.get("z_score") or 0.0)
    has_gex_conf = bool(sigma_gex.get("sigma_gex_confluence"))

    if falsif_status == "TRIGGERED":
        tactical_signal = "FALSIFIED"
    elif upside_pct >= 15.0 and (z_score <= -1.0 or has_gex_conf):
        tactical_signal = "STRONG_LINE_LOCK"
    elif upside_pct >= 15.0:
        tactical_signal = "ACCUMULATE"
    elif upside_pct <= -15.0:
        tactical_signal = "TRIM_OVERVALUED"
    else:
        tactical_signal = "HOLD_FAIR"

    return {
        "target_price": target_price,
        "bear_target": bear_target,
        "bull_target": bull_target,
        "base_ensemble_price": round(p_base, 2),
        "upside_pct": upside_pct,
        "confidence_grade": conf_grade,
        "model_dispersion_pct": disp_pct,
        "tactical_signal": tactical_signal,
        "profile_type": profile_type,
        "profile_label_ko": profile_label_ko,
        "models": {
            "dcf": safe_round(v_dcf, 2),
            "rel": safe_round(v_rel, 2),
            "street": safe_round(v_street, 2),
            "fcf": safe_round(v_fcf, 2),
        },
        "weights": {k: round(eff_w[k] * 100.0, 1) for k in ("dcf", "rel", "street", "fcf")},
        "multipliers": {
            "macro": m_macro,
            "quality": m_quality,
            "falsif": m_falsif,
            "combined": round(m_macro * m_quality * m_falsif, 3),
        },
    }


def run_valuation_engine(limit: int | None = None) -> dict[str, Any]:
    universe = load_universe(limit=limit)
    benchmarks = load_json(CONFIG_DIR / "damodaran_benchmarks.json", {})
    options_raw = load_json(DATA_DIR / "options_sigma_raw.json", {}).get("tickers", {})
    sec_raw = load_json(DATA_DIR / "sec_fundamentals_raw.json", {}).get("tickers", {})
    macro_data = load_json(DATA_DIR / "macro.json", {})

    meta = benchmarks.get("meta", {})
    rf = (safe_float(macro_data.get("us10y_yield"), meta.get("default_rf", 0.0425) * 100.0) or 4.25) / 100.0
    erp = float(meta.get("default_erp", 0.046))
    marginal_tax = float(meta.get("marginal_tax_rate", 0.21))
    term_g_cap = min(rf, float(meta.get("terminal_growth_cap", 0.035)))
    spreads_table = benchmarks.get("synthetic_credit_spreads", [])
    ind_map = benchmarks.get("industries", {})

    results: dict[str, Any] = {}

    for item in universe:
        sym = item["ticker"]
        if item["type"] != "Equity":
            continue
        opt = options_raw.get(sym)
        sec = sec_raw.get(sym)
        if not opt or not sec:
            continue

        fin_block = sec.get("financials", {})
        annual = fin_block.get("annual", [])
        quarterly = fin_block.get("quarterly", [])
        if not annual and not quarterly:
            continue

        latest = annual[-1] if annual else {}
        price = safe_float(opt.get("price"), 0.0) or 0.0
        rev_m = safe_float(latest.get("revenue_m"), 0.0) or 0.0
        ebit_m = safe_float(latest.get("ebit_m"), 0.0) or 0.0
        ni_m = safe_float(latest.get("net_income_m"), 0.0) or 0.0
        ebitda_m = safe_float(latest.get("ebitda_m"))
        fcf_m = safe_float(latest.get("fcf_m"))
        cash_m = safe_float(latest.get("cash_m"), 0.0) or 0.0
        debt_m = safe_float(latest.get("debt_m"), 0.0) or 0.0
        int_exp_m = safe_float(latest.get("interest_expense_m"))
        eff_tax = safe_float(latest.get("eff_tax_rate"), marginal_tax) or marginal_tax

        # Defensive Revenue Fallback: if latest annual row lacks revenue_m,
        # try TTM (sum of latest 4 quarters) first, then most recent valid annual row.
        if rev_m <= 0:
            q_revs = [safe_float(q.get("revenue_m")) for q in quarterly[-4:]]
            if len(q_revs) == 4 and all(x is not None and x > 0 for x in q_revs):
                rev_m = round(sum(q_revs), 1)
                if ebit_m == 0.0:
                    q_ebits = [safe_float(q.get("ebit_m")) for q in quarterly[-4:]]
                    if all(x is not None for x in q_ebits):
                        ebit_m = round(sum(q_ebits), 1)
            else:
                for prev_row in reversed(annual[:-1]):
                    pr = safe_float(prev_row.get("revenue_m"), 0.0) or 0.0
                    if pr > 0:
                        rev_m = pr
                        if ebit_m == 0.0:
                            ebit_m = safe_float(prev_row.get("ebit_m"), 0.0) or 0.0
                        if ni_m == 0.0:
                            ni_m = safe_float(prev_row.get("net_income_m"), 0.0) or 0.0
                        if fcf_m is None:
                            fcf_m = safe_float(prev_row.get("fcf_m"))
                        break

        shares_m = safe_float(latest.get("shares_m"))
        if not shares_m or shares_m <= 0:
            fi_shares = safe_float(opt.get("fast_info", {}).get("shares"))
            shares_m = (fi_shares / 1e6) if fi_shares else None
        if not shares_m or shares_m <= 0 or price <= 0 or rev_m <= 0:
            continue

        mcap_m = price * shares_m
        ev_m = mcap_m + debt_m - cash_m
        ind = ind_map.get(item.get("damodaran_industry", "Market"), ind_map.get("Market", {}))

        # Historical 3Y CAGR + Wall Street Forward Consensus Growth Blend (unclamped for elite compounders)
        rev_hist = [r["revenue_m"] for r in annual[-4:] if r.get("revenue_m") and r["revenue_m"] > 0]
        if len(rev_hist) >= 2:
            cagr = (rev_hist[-1] / rev_hist[0]) ** (1.0 / (len(rev_hist) - 1)) - 1.0
        else:
            cagr = 0.10
        est_list = (opt.get("analyst") or {}).get("estimates") or []
        fwd_rev_gs = [e["rev_growth_pct"] / 100.0 for e in est_list if e.get("rev_growth_pct") is not None]
        if fwd_rev_gs:
            blended_g = 0.50 * (cagr * 0.85) + 0.50 * (sum(fwd_rev_gs) / len(fwd_rev_gs))
        else:
            blended_g = cagr * 0.85
        rev_growth_5y = max(0.02, min(0.50, blended_g))

        # Realistic Margin Convergence: avoid over-penalizing dominant high-margin leaders (e.g. NVDA 60%+)
        cur_margin = ebit_m / rev_m if rev_m > 0 else 0.15
        ind_margin = float(ind.get("target_op_margin", 0.20))
        if cur_margin > ind_margin:
            target_margin = max(0.05, min(0.78, 0.80 * cur_margin + 0.20 * ind_margin))
        else:
            target_margin = max(0.05, min(0.78, 0.65 * cur_margin + 0.35 * ind_margin))

        # Levered Beta (Hamada equation) & WACC
        unlev_beta = float(ind.get("unlevered_beta", 1.0))
        d_to_e = debt_m / max(mcap_m, 1.0)
        lev_beta = max(0.60, min(2.10, unlev_beta * (1.0 + (1.0 - marginal_tax) * d_to_e)))
        ke = rf + lev_beta * erp

        icr = (ebit_m / int_exp_m) if (int_exp_m and int_exp_m > 0) else (12.0 if ebit_m > 0 else 1.5)
        syn_rating, credit_spread = _synthetic_credit_spread(icr, spreads_table)
        kd_pre = rf + credit_spread
        kd_after = kd_pre * (1.0 - marginal_tax)

        total_cap = mcap_m + debt_m
        w_e = mcap_m / total_cap if total_cap > 0 else 1.0
        w_d = debt_m / total_cap if total_cap > 0 else 0.0
        wacc = max(0.065, min(0.15, w_e * ke + w_d * kd_after))
        term_g = max(0.02, min(term_g_cap, wacc - 0.025))
        s2c = float(ind.get("sales_to_capital", 1.75))
        term_roic = max(wacc + 0.02, float(ind.get("target_roic", 0.16)))

        dcf = compute_damodaran_fcff(
            price=price,
            shares_m=shares_m,
            base_rev_m=rev_m,
            base_ebit_m=ebit_m,
            cash_m=cash_m,
            debt_m=debt_m,
            rev_growth_5y=rev_growth_5y,
            target_op_margin=target_margin,
            sales_to_capital=s2c,
            wacc=wacc,
            terminal_growth=term_g,
            tax_rate=eff_tax,
            terminal_roic=term_roic,
        )

        # 5x5 Sensitivity Matrix (WACC -1%..+1% vs Terminal Growth -0.5%..+0.5%)
        wacc_steps = [round(wacc + d, 4) for d in (-0.010, -0.005, 0.0, 0.005, 0.010)]
        tg_steps = [round(max(0.01, term_g + d), 4) for d in (-0.005, -0.0025, 0.0, 0.0025, 0.005)]
        matrix = []
        for w_s in wacc_steps:
            row_vals = []
            for tg_s in tg_steps:
                if w_s <= tg_s + 0.005:
                    row_vals.append(None)
                else:
                    res = compute_damodaran_fcff(
                        price, shares_m, rev_m, ebit_m, cash_m, debt_m,
                        rev_growth_5y, target_margin, s2c, w_s, tg_s, eff_tax, term_roic,
                    )
                    row_vals.append(res["intrinsic_value"])
            matrix.append({"wacc_pct": round(w_s * 100.0, 2), "values": row_vals})

        # Relative Multiples
        pe = (mcap_m / ni_m) if ni_m > 0 else None
        p_fcf = (mcap_m / fcf_m) if (fcf_m and fcf_m > 0) else None
        fcf_yield = (fcf_m / mcap_m * 100.0) if (fcf_m is not None and mcap_m > 0) else None
        ev_sales = (ev_m / rev_m) if rev_m > 0 else None
        ev_ebitda = (ev_m / ebitda_m) if (ebitda_m and ebitda_m > 0) else None

        mos = dcf.get("margin_of_safety_pct")
        verdict = "FAIR"
        if mos is not None:
            if mos >= 15.0:
                verdict = "UNDERVALUED"
            elif mos <= -15.0:
                verdict = "OVERVALUED"

        results[sym] = {
            "ticker": sym,
            "industry": item.get("damodaran_industry", "Market"),
            "market_cap_m": round(mcap_m, 1),
            "enterprise_value_m": round(ev_m, 1),
            "verdict": verdict,
            "intrinsic_value": dcf.get("intrinsic_value"),
            "margin_of_safety_pct": mos,
            "wacc_breakdown": {
                "rf_pct": round(rf * 100.0, 2),
                "erp_pct": round(erp * 100.0, 2),
                "beta": round(lev_beta, 2),
                "cost_of_equity_pct": round(ke * 100.0, 2),
                "synthetic_rating": syn_rating,
                "cost_of_debt_pretax_pct": round(kd_pre * 100.0, 2),
                "wacc_pct": round(wacc * 100.0, 2),
            },
            "inputs_default": {
                "current_op_margin_pct": round(cur_margin * 100.0, 2),
                "hist_cagr_pct": round(cagr * 100.0, 2),
                "base_rev_m": round(rev_m, 1),
                "base_ebit_m": round(ebit_m, 1),
                "cash_m": round(cash_m, 1),
                "debt_m": round(debt_m, 1),
                "shares_m": round(shares_m, 2),
                "rev_growth_5y_pct": round(rev_growth_5y * 100.0, 2),
                "target_op_margin_pct": round(target_margin * 100.0, 2),
                "sales_to_capital": round(s2c, 2),
                "wacc_pct": round(wacc * 100.0, 2),
                "terminal_growth_pct": round(term_g * 100.0, 2),
                "tax_rate_pct": round(eff_tax * 100.0, 1),
                "terminal_roic_pct": round(term_roic * 100.0, 1),
            },
            "projections": dcf.get("projections", []),
            "sensitivity": {
                "tg_headers_pct": [round(x * 100.0, 2) for x in tg_steps],
                "rows": matrix,
            },
            "multiples": {
                "pe": safe_round(pe, 1),
                "p_fcf": safe_round(p_fcf, 1),
                "fcf_yield_pct": safe_round(fcf_yield, 2),
                "ev_sales": safe_round(ev_sales, 2),
                "ev_ebitda": safe_round(ev_ebitda, 1),
                "industry_median_pe": ind.get("median_pe"),
                "industry_median_ev_ebitda": ind.get("median_ev_ebitda"),
                "industry_median_ev_sales": ind.get("median_ev_sales"),
            },
            "updated_at": utc_now_iso(),
        }

    payload = {
        "generated_at": utc_now_iso(),
        "rf_used_pct": round(rf * 100.0, 2),
        "count": len(results),
        "tickers": results,
    }
    save_json(VALUATION_OUT_FILE, payload)
    print(f"[Valuation] Computed Damodaran 2-Stage FCFF for {len(results)} equities.")
    return payload


if __name__ == "__main__":
    run_valuation_engine()
