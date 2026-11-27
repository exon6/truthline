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
    evaluate_falsification,
    run_daily_briefing,
)
from run_valuation_engine import run_valuation_engine

SNAPSHOT_FILE = DATA_DIR / "market_snapshot.json"
PORTFOLIO_SERIES_FILE = DATA_DIR / "portfolio_series.json"
BENCHMARK_TICKERS = ("SPY", "QQQ", "SOXX", "BTC-USD")


def assemble_frontend_contract(
    limit: int | None = None,
    refresh_narratives: bool = False,
    quick_sample: bool = False,
) -> dict[str, Any]:
    """모든 원천 산출물을 프론트엔드 UI가 즉시 읽는 표준 JSON 계약(7종)으로 병합."""
    universe = load_universe(limit=limit, quick_sample=quick_sample)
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
    portfolio_series: dict[str, list[dict[str, Any]]] = {}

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

        if refresh_narratives or not existing_dossier.get("narrative"):
            dossier["narrative"] = build_ticker_narrative(dossier, use_llm=refresh_narratives)
        else:
            dossier["narrative"] = existing_dossier["narrative"]

        save_json(TICKERS_DIR / f"{sym}.json", dossier, indent=None)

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
        "sector_summary": sector_summary,
        "leverage_pairs": options_raw.get("leverage_pairs", []),
        "todays_cards": {
            "sigma_gex_confluence": sigma_gex_confluences[:10],
            "strongest_option_support": strongest_supports[:10],
            "value_oversold": value_oversold[:10],
            "falsification_alerts": falsification_alerts[:10],
            "insider_cluster_buys": insider_cluster_buys[:10],
        },
        "tickers": summary_rows,
    }
    save_json(SNAPSHOT_FILE, snapshot, indent=2)
    save_json(PORTFOLIO_SERIES_FILE, {"generated_at": utc_now_iso(), "series": portfolio_series}, indent=None)
    super_file = DATA_DIR / "superinvestors.json"
    if not super_file.exists():
        save_json(super_file, {"generated_at": utc_now_iso(), "guru_count": 0, "gurus": []}, indent=2)
    print(f"[Build] Master snapshot ({len(summary_rows)} tickers) & portfolio_series.json saved.")

    run_daily_briefing(snapshot, macro)
    return snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description="TRUTHLINE Free-API Data Pipeline v4")
    parser.add_argument("--mode", choices=["daily", "weekly", "quick", "assemble-only"], default="daily")
    parser.add_argument("--limit", type=int, default=None, help="Limit universe size for fast local test")
    args = parser.parse_args()

    quick_sample = (args.mode == "quick" and args.limit is None)
    limit = args.limit

    if args.mode == "assemble-only":
        assemble_frontend_contract(limit=limit, refresh_narratives=False, quick_sample=quick_sample)
        return

    run_macro_fred(limit=limit, quick_sample=quick_sample)
    run_options_sigma(limit=limit, force_anchor=(args.mode == "weekly"), quick_sample=quick_sample)

    if args.mode in ("weekly", "quick"):
        run_sec_fundamentals(limit=limit, skip_13f=(args.mode == "quick"), quick_sample=quick_sample)

    run_valuation_engine(limit=limit, quick_sample=quick_sample)
    assemble_frontend_contract(limit=limit, refresh_narratives=(args.mode in ("weekly", "quick")), quick_sample=quick_sample)
    print("[TRUTHLINE] v4 Pipeline completed successfully.")


if __name__ == "__main__":
    main()
