"""
TRUTHLINE // 다모다란(Aswath Damodaran) 2단계 FCFF 내재가치 & 상대가치 엔진
- SEC 재무제표 + FRED 무위험이자율(10Y) + NYU Stern 업종 벤치마크 결합
- 합성 신용등급 기반 부채비용(Kd), 자동 WACC, 5년 FCFF 추정, 5x5 민감도 매트릭스 산출
- 프론트엔드 슬라이더에서 즉시 재계산할 수 있도록 기본 입력 파라미터(defaults) 함께 저장
"""

from __future__ import annotations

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


def run_valuation_engine(limit: int | None = None, quick_sample: bool = False) -> dict[str, Any]:
    universe = load_universe(limit=limit, quick_sample=quick_sample)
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

        annual = sec.get("financials", {}).get("annual", [])
        if not annual:
            continue

        latest = annual[-1]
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
    save_json(VALUATION_OUT_FILE, payload, indent=None)
    print(f"[Valuation] Computed Damodaran 2-Stage FCFF for {len(results)} equities.")
    return payload


if __name__ == "__main__":
    run_valuation_engine()
