"""
TRUTHLINE // 마스터 파이프라인 오케스트레이터 (v4 — 139 Tickers + Brand Kit + Analyst + Falsification + Portfolio Series)
실행 모드:
  - python scripts/build_all.py --mode daily          (장 마감 후 매일 1회)
  - python scripts/build_all.py --mode weekly         (매주 토요일: 주간 앵커 고정 + SEC 10년 재무/Form4/13F + 다모다란 DCF + 내러티브)
  - python scripts/build_all.py --mode quick --limit 8 (로컬 빠른 테스트용)
"""

from __future__ import annotations

import argparse
from typing import Any

from common import (
    CONFIG_DIR,
    ROOT,
    DATA_DIR,
    TICKERS_DIR,
    load_json,
    load_universe,
    save_json,
    utc_now_iso,
)
from fetch_macro_fred import run_macro_fred
from fetch_options_sigma import run_options_sigma
from fetch_sec_fundamentals import run_sec_fundamentals
from generate_ai_narrative import (
    build_ticker_narrative,
    build_timeline_narrative,
    build_watchpoints,
    evaluate_falsification,
    run_daily_briefing,
)
from run_valuation_engine import compute_truthline_target, run_valuation_engine

SNAPSHOT_FILE = DATA_DIR / "market_snapshot.json"
PORTFOLIO_SERIES_FILE = DATA_DIR / "portfolio_series.json"
BENCHMARK_TICKERS = ("SPY", "QQQ", "SOXX", "BTC-USD")



def compute_snowflake_scores(
    row_type: str,
    val: dict[str, Any] | None,
    analyst: dict[str, Any] | None,
    annuals: list[dict[str, Any]],
) -> dict[str, int]:
    """
    Simply Wall St 스타일 5축 스노우플레이크 점수 (각 축 0~6점, 합계 0~30점):
      - value: 다모다란 안전마진(MoS) + 업종 대비 PER/EV-EBITDA
      - future: 애널리스트 향후 매출/EPS 성장 추정치 + 목표가 상승여력
      - past: 최근 매출 YoY + ROIC + ROE + 영업이익률
      - health: 순부채/자본 건전성 + 유동비율 + FCF 양수 여부
      - dividend: 배당수익률 + FCF 배당 커버리지
    """
    if row_type != "Equity":
        return {"value": 3, "future": 3, "past": 4, "health": 5, "dividend": 2, "total": 17}

    val = val or {}
    analyst = analyst or {}
    latest = annuals[-1] if annuals else {}
    mult = val.get("multiples") or {}

    # 1. Value (0~6)
    v_sc = 2
    mos = val.get("margin_of_safety_pct")
    if mos is not None:
        if mos >= 25: v_sc += 3
        elif mos >= 10: v_sc += 2
        elif mos >= 0: v_sc += 1
        elif mos <= -20: v_sc -= 1
    pe, ind_pe = mult.get("pe"), mult.get("industry_median_pe")
    if pe and ind_pe and pe < ind_pe:
        v_sc += 1
    v_sc = max(0, min(6, v_sc))

    # 2. Future (0~6)
    f_sc = 2
    upside = analyst.get("analyst_upside_pct")
    if upside is not None:
        if upside >= 20: f_sc += 2
        elif upside >= 8: f_sc += 1
        elif upside <= -10: f_sc -= 1
    ests = analyst.get("estimates") or []
    if ests:
        eg = ests[-1].get("eps_growth_pct")
        rg = ests[-1].get("rev_growth_pct")
        if eg is not None and eg >= 15: f_sc += 1
        if rg is not None and rg >= 12: f_sc += 1
    f_sc = max(0, min(6, f_sc))

    # 3. Past (0~6)
    p_sc = 1
    if (latest.get("revenue_yoy_pct") or 0) >= 10: p_sc += 2
    elif (latest.get("revenue_yoy_pct") or 0) > 0: p_sc += 1
    if (latest.get("roic_pct") or 0) >= 20: p_sc += 2
    elif (latest.get("roic_pct") or 0) >= 12: p_sc += 1
    if (latest.get("op_margin_pct") or 0) >= 20: p_sc += 1
    p_sc = max(0, min(6, p_sc))

    # 4. Health (0~6)
    h_sc = 2
    net_debt = latest.get("net_debt_m")
    if net_debt is not None and net_debt <= 0: h_sc += 2
    elif net_debt is not None and (latest.get("ebit_m") or 1) > 0 and net_debt / max(1.0, latest.get("ebit_m") or 1.0) < 2.5: h_sc += 1
    ca, cl = latest.get("current_assets_m"), latest.get("current_liabilities_m")
    if ca and cl and cl > 0 and (ca / cl) >= 1.3: h_sc += 1
    if (latest.get("fcf_m") or 0) > 0: h_sc += 1
    h_sc = max(0, min(6, h_sc))

    # 5. Dividend (0~6)
    d_sc = 0
    dy = float(analyst.get("dividend_yield_pct") or 0.0)
    if dy >= 3.0: d_sc = 5
    elif dy >= 1.5: d_sc = 4
    elif dy >= 0.7: d_sc = 3
    elif dy >= 0.2: d_sc = 2
    elif dy > 0: d_sc = 1
    if dy > 0 and (latest.get("fcf_m") or 0) > 0:
        d_sc = min(6, d_sc + 1)

    return {"value": v_sc, "future": f_sc, "past": p_sc, "health": h_sc, "dividend": d_sc, "total": v_sc + f_sc + p_sc + h_sc + d_sc}




def compute_truthline_symbol_state(
    row_type: str,
    tl_range: int,
    falsif_status: str,
    sigma_gex_confluence: bool,
    tl_target: dict[str, Any] | None,
) -> dict[str, str]:
    """
    TRUTHLINE v12 고유 기호 체계 (안 B + 안 C 혼합):
      - ✕ FALSIFIED : 가설 기각 조건 발동 (매수 가설 정지)
      - ◉ LINE_LOCK : 3중 공명 락온 (수렴주가 저평가 ≥15% + TL-Range ≤20 또는 GEX 중첩 + 기각 미발동)
      - ○ DRIFT     : 상단 과열(TL-Range >100), 단순 하단 이탈(<0), 또는 수렴주가 고평가(≤-15%)
      - ◎ ON_LINE   : 월간 OpEx 기준선(0~100) 내 정상 순항
    """
    if falsif_status == "TRIGGERED":
        return {"symbol": "✕", "state": "FALSIFIED", "label_ko": "기각 발동"}

    up_pct = tl_target.get("upside_pct") if tl_target else None
    if row_type == "Equity":
        if up_pct is not None and up_pct >= 15.0 and (tl_range <= 20 or sigma_gex_confluence):
            return {"symbol": "◉", "state": "LINE_LOCK", "label_ko": "기준선 락온"}
    else:
        if tl_range <= 15 and sigma_gex_confluence:
            return {"symbol": "◉", "state": "LINE_LOCK", "label_ko": "수급 락온"}

    if tl_range > 100 or tl_range < 0 or (up_pct is not None and up_pct <= -15.0):
        lbl = "상단 과열" if tl_range > 100 else ("하단 이탈" if tl_range < 0 else "고평가 이탈")
        return {"symbol": "○", "state": "DRIFT", "label_ko": lbl}

    return {"symbol": "◎", "state": "ON_LINE", "label_ko": "기준선 순항"}


def assemble_frontend_contract(limit: int | None = None, refresh_narratives: bool = False) -> dict[str, Any]:
    """모든 원천 산출물을 프론트엔드 UI가 즉시 읽는 표준 JSON 계약(7종)으로 병합."""
    universe = load_universe(limit=limit)
    options_raw = load_json(DATA_DIR / "options_sigma_raw.json", {})
    sec_raw = load_json(DATA_DIR / "sec_fundamentals_raw.json", {}).get("tickers", {})
    val_raw = load_json(DATA_DIR / "valuation_raw.json", {}).get("tickers", {})
    macro = load_json(DATA_DIR / "macro.json", {})
    falsif_rules = load_json(CONFIG_DIR / "falsification_rules.json", {})
    opt_tickers = options_raw.get("tickers", {})

    summary_rows: list[dict[str, Any]] = []
    benchmarks: list[dict[str, Any]] = []
    sigma_gex_confluences: list[dict[str, Any]] = []
    value_oversold: list[dict[str, Any]] = []
    falsification_alerts: list[dict[str, Any]] = []
    insider_cluster_buys: list[dict[str, Any]] = []
    strongest_supports: list[dict[str, Any]] = []
    strong_line_locks: list[dict[str, Any]] = []
    portfolio_series: dict[str, list[dict[str, Any]]] = {}

    spy_daily = (opt_tickers.get("SPY") or {}).get("daily_1y") or []

    for item in universe:
        sym = item["ticker"]
        opt = opt_tickers.get(sym)
        if not opt:
            continue

        sec = sec_raw.get(sym, {})
        val = val_raw.get(sym)
        sg = opt.get("sigma_gex", {})
        tech = opt.get("technicals", {})
        analyst = opt.get("analyst", {})
        ins_summary = (sec.get("insiders") or {}).get("summary_90d", {})
        annuals = (sec.get("financials") or {}).get("annual", [])
        latest_fin = annuals[-1] if annuals else {}
        gurus = sec.get("superinvestors", [])

        mos = val.get("margin_of_safety_pct") if val else None
        z_score = sg.get("z_score", 0.0)
        is_val_oversold = bool(mos is not None and mos >= 15.0 and z_score <= -1.0)

        existing_dossier = load_json(TICKERS_DIR / f"{sym}.json", {})
        dossier: dict[str, Any] = {
            "ticker": sym,
            "name": item["name"],
            "type": item["type"],
            "index_group": item.get("index_group", "OTHER"),
            "sector": item["sector"],
            "theme": item["theme"],
            "price": opt["price"],
            "prev_close": opt["prev_close"],
            "change_pct": opt["change_pct"],
            "hv20_pct": opt["hv20_pct"],
            "fast_info": opt.get("fast_info", {}),
            "company_profile": opt.get("company_profile", {}),
            "daily_1y": opt.get("daily_1y", []),
            "analyst": analyst,
            "sigma_gex": sg,
            "technicals": tech,
            "band_recap": opt.get("band_recap", []),
            "intraday_30m": opt.get("intraday_30m", []),
            "yearly_weekly_closes": opt.get("yearly_weekly_closes", []),
            "valuation": val,
            "financials": sec.get("financials", {"annual": [], "quarterly": []}),
            "ir_filings": sec.get("ir_filings", []),
            "insiders": sec.get("insiders", {"summary_90d": {}, "transactions": []}),
            "superinvestors": gurus,
            "signals": {
                "sigma_gex_confluence": bool(sg.get("sigma_gex_confluence")),
                "value_oversold_confluence": is_val_oversold,
                "insider_cluster_buy": bool(ins_summary.get("cluster_buy_signal")),
                "rsi_divergence": tech.get("rsi_divergence", "NONE"),
            },
            "updated_at": utc_now_iso(),
        }

        # Evaluate FALSIFICATION · 가설 기각 조건 automatically every run
        falsif = evaluate_falsification(dossier, rules_cfg=falsif_rules)
        dossier["falsification"] = falsif
        snowflake = compute_snowflake_scores(item["type"], val, analyst, annuals)
        dossier["snowflake"] = snowflake
        tl_target = compute_truthline_target(
            price=opt["price"],
            row_type=item["type"],
            val=val,
            analyst=analyst,
            annuals=annuals,
            macro=macro,
            snowflake=snowflake,
            insiders_90d=ins_summary,
            guru_count=len(gurus),
            falsif_status=falsif["status"],
            sigma_gex=sg,
        )
        dossier["truthline_target"] = tl_target
        tl_range_val = sg.get("tl_range")
        if tl_range_val is None:
            tl_range_val = int(round(50.0 + float(z_score or 0.0) * 50.0))
            sg["tl_range"] = tl_range_val

        # If equity lacked yfinance earnings_dates, enrich Earnings Anchor from latest SEC 10-Q/10-K/8-K filing + daily_1y!
        if item["type"] == "Equity" and sg.get("earnings_anchor_label") != "직전 실적 기준선":
            ir_list = sec.get("ir_filings") or []
            daily_1y = opt.get("daily_1y") or []
            if ir_list and daily_1y:
                e_dt = ir_list[0].get("date", "")
                matched = [b for b in daily_1y if b.get("d", "") >= e_dt]
                if matched:
                    epx = float(matched[0]["c"])
                    sg["earnings_anchor_price"] = round(epx, 2)
                    sg["earnings_anchor_date"] = matched[0]["d"]
                    sg["earnings_drift_pct"] = round(((opt["price"] / epx) - 1.0) * 100.0, 2) if epx > 0 else 0.0
                    sg["earnings_anchor_label"] = f"직전 공시({ir_list[0].get('form', 'SEC')}) 기준선"

        tl_sym_obj = compute_truthline_symbol_state(
            row_type=item["type"],
            tl_range=tl_range_val,
            falsif_status=falsif["status"],
            sigma_gex_confluence=bool(sg.get("sigma_gex_confluence")),
            tl_target=tl_target,
        )
        dossier["tl_state_info"] = tl_sym_obj

        if refresh_narratives or not existing_dossier.get("narrative"):
            dossier["narrative"] = build_ticker_narrative(dossier, use_llm=refresh_narratives)
        else:
            dossier["narrative"] = existing_dossier["narrative"]
        dossier["timeline_narrative"] = build_timeline_narrative(dossier, spy_daily=spy_daily)
        dossier["watchpoints"] = build_watchpoints(dossier)

        tr_file = ROOT / "notes" / "transcripts" / f"{sym}.md"
        dossier["transcript_note"] = tr_file.read_text(encoding="utf-8") if tr_file.exists() else None
        save_json(TICKERS_DIR / f"{sym}.json", dossier, indent=2)

        if opt.get("yearly_weekly_closes"):
            portfolio_series[sym] = opt["yearly_weekly_closes"]

        row = {
            "ticker": sym,
            "name": item["name"],
            "type": item["type"],
            "index_group": item.get("index_group", "OTHER"),
            "sector": item["sector"],
            "theme": item["theme"],
            "price": opt["price"],
            "change_pct": opt["change_pct"],
            "market_cap_m": round(val["market_cap_m"], 1) if (val and val.get("market_cap_m")) else (round(opt["fast_info"]["market_cap"] / 1e6, 1) if (opt.get("fast_info", {}).get("market_cap")) else None),
            "anchor_price": sg.get("anchor_price"),
            "upper_1s": sg.get("upper_1s"),
            "lower_1s": sg.get("lower_1s"),
            "band_width_pct": sg.get("band_width_pct"),
            "z_score": z_score,
            "band_status": sg.get("band_status"),
            "option_source": sg.get("option_source"),
            "gamma_regime": sg.get("gamma_regime"),
            "net_gex_m": sg.get("net_gex_m"),
            "zero_gamma": sg.get("zero_gamma"),
            "gex_s1": sg.get("gex_s1"),
            "gex_r1": sg.get("gex_r1"),
            "support_gex_share_pct": sg.get("support_gex_share_pct"),
            "sigma_gex_confluence": bool(sg.get("sigma_gex_confluence")),
            "weekly_struct_overlap": bool(sg.get("weekly_struct_overlap")),
            "chart_score": tech.get("chart_score"),
            "rsi14": tech.get("rsi14"),
            "rsi_divergence": tech.get("rsi_divergence"),
            "intrinsic_value": val.get("intrinsic_value") if val else None,
            "margin_of_safety_pct": mos,
            "valuation_verdict": val.get("verdict") if val else None,
            "target_mean": analyst.get("target_mean"),
            "analyst_upside_pct": analyst.get("analyst_upside_pct"),
            "consensus_rating": analyst.get("consensus_rating"),
            "dividend_yield_pct": analyst.get("dividend_yield_pct", 0.0),
            "pe": val.get("multiples", {}).get("pe") if val else None,
            "ev_ebitda": val.get("multiples", {}).get("ev_ebitda") if val else None,
            "fcf_yield_pct": val.get("multiples", {}).get("fcf_yield_pct") if val else None,
            "roic_pct": latest_fin.get("roic_pct"),
            "revenue_yoy_pct": latest_fin.get("revenue_yoy_pct"),
            "insider_net_90d_usd": ins_summary.get("net_usd"),
            "insider_cluster_buy": bool(ins_summary.get("cluster_buy_signal")),
            "guru_count": len(gurus),
            "value_oversold_confluence": is_val_oversold,
            "falsification_status": falsif["status"],
            "falsification_triggers": falsif["triggered_count"],
            "snowflake": snowflake,
            "truthline_target": tl_target["target_price"] if tl_target else None,
            "truthline_upside_pct": tl_target["upside_pct"] if tl_target else None,
            "truthline_confidence": tl_target["confidence_grade"] if tl_target else None,
            "truthline_signal": tl_target["tactical_signal"] if tl_target else None,
            "tl_range": tl_range_val,
            "tl_range_zone": sg.get("tl_range_zone", "CRUISE"),
            "tl_symbol": tl_sym_obj["symbol"],
            "tl_state": tl_sym_obj["state"],
            "tl_state_label": tl_sym_obj["label_ko"],
            "opex_anchor_price": sg.get("opex_anchor_price", sg.get("anchor_price")),
            "opex_anchor_date": sg.get("opex_anchor_date"),
            "earnings_anchor_price": sg.get("earnings_anchor_price"),
            "earnings_anchor_date": sg.get("earnings_anchor_date"),
            "earnings_drift_pct": sg.get("earnings_drift_pct"),
            "earnings_anchor_label": sg.get("earnings_anchor_label"),
        }
        summary_rows.append(row)

        if sym in BENCHMARK_TICKERS:
            benchmarks.append({
                **row,
                "sparkline": [c["c"] for c in opt.get("intraday_30m", [])[-16:]],
            })
        if row["sigma_gex_confluence"]:
            sigma_gex_confluences.append({
                "ticker": sym, "price": row["price"], "z_score": z_score,
                "lower_1s": row["lower_1s"], "gex_s1": row["gex_s1"],
                "support_gex_share_pct": row["support_gex_share_pct"],
            })
        if tl_target and tl_target["tactical_signal"] == "STRONG_LINE_LOCK":
            strong_line_locks.append({
                "ticker": sym, "price": row["price"], "z_score": z_score,
                "target_price": tl_target["target_price"], "upside_pct": tl_target["upside_pct"],
                "confidence": tl_target["confidence_grade"],
            })
        if is_val_oversold:
            value_oversold.append({
                "ticker": sym, "price": row["price"], "z_score": z_score,
                "intrinsic_value": row["intrinsic_value"], "mos_pct": mos,
            })
        if falsif["status"] == "TRIGGERED":
            falsification_alerts.append({
                "ticker": sym, "price": row["price"], "z_score": z_score,
                "triggered_count": falsif["triggered_count"],
                "summary": falsif["line_summary"],
            })
        if row["insider_cluster_buy"]:
            insider_cluster_buys.append({
                "ticker": sym, "price": row["price"], "net_90d_usd": row["insider_net_90d_usd"],
            })
        if (row["support_gex_share_pct"] or 0) >= 15.0:
            strongest_supports.append({
                "ticker": sym, "price": row["price"], "gex_s1": row["gex_s1"],
                "support_gex_share_pct": row["support_gex_share_pct"],
            })

    benchmarks.sort(key=lambda b: BENCHMARK_TICKERS.index(b["ticker"]) if b["ticker"] in BENCHMARK_TICKERS else 99)
    summary_rows.sort(key=lambda r: abs(r["z_score"] or 0.0), reverse=True)
    strongest_supports.sort(key=lambda r: r["support_gex_share_pct"], reverse=True)
    value_oversold.sort(key=lambda r: r["mos_pct"], reverse=True)
    falsification_alerts.sort(key=lambda r: r["triggered_count"], reverse=True)

    sector_map: dict[str, list[float]] = {}
    for r in summary_rows:
        sector_map.setdefault(r["sector"], []).append(r["z_score"] or 0.0)
    sector_summary = [
        {
            "sector": sec_name,
            "count": len(zs),
            "median_z": round(sorted(zs)[len(zs) // 2], 2),
            "past_1s_count": sum(1 for z in zs if abs(z) >= 1.0),
        }
        for sec_name, zs in sorted(sector_map.items())
    ]

    # v10 Exact 4 Curated Market Indicators:
    # 1) BUY & SELL Indicator  2) FEAR & GREED INDEX  3) CREDIT & LIQUIDITY  4) SOXX x US 10Y Yield
    desired_order = ["vix_buy_sell", "fear_greed_composite", "credit_liquidity", "soxx_us10y"]
    base_map = {x.get("id"): x for x in (macro.get("market_indicators") or []) if x.get("id")}
    all_market_indicators = [base_map[i] for i in desired_order if i in base_map]

    snapshot = {
        "brand": {
            "name": "TRUTHLINE",
            "subtitle": "MACRO · FUNDAMENTALS · VALUATION",
            "slogan": "Set the Line.",
            "author": "by JM",
        },
        "generated_at": utc_now_iso(),
        "universe_count": len(summary_rows),
        "benchmarks": benchmarks,
        "market_indicators": all_market_indicators,
        "sector_summary": sector_summary,
        "leverage_pairs": options_raw.get("leverage_pairs", []),
        "todays_cards": {
            "strong_line_locks": sorted(strong_line_locks, key=lambda x: x["upside_pct"], reverse=True)[:10],
            "sigma_gex_confluence": sigma_gex_confluences[:10],
            "strongest_option_support": strongest_supports[:10],
            "value_oversold": value_oversold[:10],
            "falsification_alerts": falsification_alerts[:10],
            "insider_cluster_buys": insider_cluster_buys[:10],
        },
        "tickers": summary_rows,
    }
    save_json(SNAPSHOT_FILE, snapshot, indent=2)
    save_json(PORTFOLIO_SERIES_FILE, {"generated_at": utc_now_iso(), "series": portfolio_series}, indent=0)
    print(f"[Build] Master snapshot ({len(summary_rows)} tickers) & portfolio_series.json saved.")

    run_daily_briefing(snapshot, macro)
    return snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description="TRUTHLINE Free-API Data Pipeline v4")
    parser.add_argument("--mode", choices=["daily", "weekly", "quick", "assemble-only"], default="daily")
    parser.add_argument("--limit", type=int, default=None, help="Limit universe size for fast local test")
    args = parser.parse_args()

    limit = args.limit or (8 if args.mode == "quick" else None)

    if args.mode == "assemble-only":
        assemble_frontend_contract(limit=limit, refresh_narratives=False)
        return

    run_macro_fred(limit=limit)
    run_options_sigma(limit=limit, force_anchor=(args.mode == "weekly"))

    if args.mode in ("weekly", "quick"):
        run_sec_fundamentals(limit=limit, skip_13f=(args.mode == "quick"))

    run_valuation_engine(limit=limit)
    assemble_frontend_contract(limit=limit, refresh_narratives=(args.mode in ("weekly", "quick")))
    print("[TRUTHLINE] v4 Pipeline completed successfully.")


if __name__ == "__main__":
    main()
