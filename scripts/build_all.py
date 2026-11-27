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
    evaluate_falsification,
    run_daily_briefing,
)
from run_valuation_engine import run_valuation_engine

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


def assemble_frontend_contract(limit: int | None = None, refresh_narratives: bool = False, quick_sample: bool = False) -> dict[str, Any]:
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

        if refresh_narratives or not existing_dossier.get("narrative"):
            dossier["narrative"] = build_ticker_narrative(dossier, use_llm=refresh_narratives)
        else:
            dossier["narrative"] = existing_dossier["narrative"]

        tr_file = ROOT / "notes" / "transcripts" / f"{sym}.md"
        dossier["transcript_note"] = tr_file.read_text(encoding="utf-8") if tr_file.exists() else None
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
            "snowflake": snowflake,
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

    # Build 4 Market Indicators (2 from Macro/VIX + 2 from Universe Breadth/Gamma)
    base_indicators = list(macro.get("market_indicators") or [])
    n_tot = max(1, len(summary_rows))
    avg_z = sum((r["z_score"] or 0.0) for r in summary_rows) / n_tot
    above_ma20_cnt = sum(1 for r in summary_rows if (r.get("chart_score") or 0) >= 50)
    above_ma20_pct = round(above_ma20_cnt / n_tot * 100.0, 1)
    inside_1s_pct = round(sum(1 for r in summary_rows if abs(r.get("z_score") or 0.0) <= 1.0) / n_tot * 100.0, 1)
    # Contrarian breadth score: oversold & low breadth -> higher buy score; overheated -> lower
    breadth_score = int(round(max(5.0, min(96.0, 52.0 - avg_z * 26.0 + (50.0 - above_ma20_pct) * 0.45))))
    b_sig = "BUY" if breadth_score >= 65 else ("SELL" if breadth_score <= 35 else "NEUTRAL")
    z_sig = "BUY" if avg_z <= -0.5 else ("SELL" if avg_z >= 0.8 else "NEUTRAL")
    ma_sig = "BUY" if above_ma20_pct <= 40.0 else ("SELL" if above_ma20_pct >= 80.0 else "NEUTRAL")
    b_conf = int(z_sig == b_sig) + int(ma_sig == b_sig)

    breadth_indicator = {
        "id": "market_breadth_sigma",
        "category": "internals",
        "title": "BREADTH & 1σ REGIME",
        "subtitle": f"커버리지 {len(summary_rows)}종목 자체 집계 · 0~100점",
        "score": breadth_score,
        "signal": b_sig,
        "confirm_text": f"확인 {b_conf}/2",
        "left_label": "OVERHEATED",
        "right_label": "OVERSOLD",
        "zones": {"low_mark": "+0.8σ", "high_mark": "-0.5σ"},
        "metric_text": f"평균 {avg_z:+.2f}σ",
        "metric_delta_pct": None,
        "rows": [
            {"label": "추세 강세(점수≥50) 비중", "value": f"{above_ma20_pct:.1f}%", "status": ma_sig},
            {"label": "주간 ±1σ 내부 안착률", "value": f"{inside_1s_pct:.1f}%", "status": z_sig},
        ],
        "stat_note": f"커버리지 평균 -0.5σ 이하·추세 비중 40% 미만 동시 진입 시 단기 기술적 반등 확률 상승",
        "rationale": [
            f"전체 {len(summary_rows)}종목의 평균 주간 Z-Score는 {avg_z:+.2f}σ이며 ±1σ 내부 비중은 {inside_1s_pct:.1f}%입니다.",
            f"차트 추세 강세 종목 비율은 {above_ma20_pct:.1f}%({above_ma20_cnt}/{len(summary_rows)}개)입니다.",
        ],
    }

    eq_rows = [r for r in summary_rows if r["type"] == "Equity" and r.get("margin_of_safety_pct") is not None]
    underval_pct = round(sum(1 for r in eq_rows if r["margin_of_safety_pct"] >= 15.0) / max(1, len(eq_rows)) * 100.0, 1)
    long_g_bm = sum(1 for b in benchmarks if b.get("gamma_regime") == "LONG_GAMMA")
    g_sig = "BUY" if long_g_bm >= 3 else ("SELL" if long_g_bm <= 1 else "NEUTRAL")
    v_sig = "BUY" if underval_pct >= 35.0 else ("SELL" if underval_pct <= 15.0 else "NEUTRAL")
    gv_score = int(round(max(8.0, min(95.0, 35.0 + long_g_bm * 10.0 + underval_pct * 0.55))))
    gv_sig = "BUY" if gv_score >= 65 else ("SELL" if gv_score <= 35 else "NEUTRAL")
    gv_conf = int(g_sig == gv_sig) + int(v_sig == gv_sig)

    gamma_val_indicator = {
        "id": "gamma_valuation_pulse",
        "category": "internals",
        "title": "GAMMA & VALUE PULSE",
        "subtitle": "4대 벤치마크 GEX × 다모다란 저평가 · 0~100점",
        "score": gv_score,
        "signal": gv_sig,
        "confirm_text": f"확인 {gv_conf}/2",
        "left_label": "FRAGILE",
        "right_label": "SOLID",
        "zones": {"low_mark": "SHORT Γ", "high_mark": "LONG Γ"},
        "metric_text": f"롱감마 {long_g_bm}/4",
        "metric_delta_pct": None,
        "rows": [
            {"label": "벤치마크 GEX 레짐", "value": f"{long_g_bm}/4 LONG", "status": g_sig},
            {"label": "다모다란 저평가 비중", "value": f"{underval_pct:.1f}%", "status": v_sig},
        ],
        "stat_note": "롱감마(변동성 억제) + 다모다란 안전마진 ≥15% 종목 35% 이상 구간에서 위험대비 보상 우수",
        "rationale": [
            f"4대 벤치마크(SPY·QQQ·SOXX·BTC-USD) 중 {long_g_bm}개가 롱감마(변동성 완화) 레짐에 위치합니다.",
            f"밸류에이션 커버리지 주식 중 안전마진 +15% 이상 저평가 종목 비중은 {underval_pct:.1f}%입니다.",
        ],
    }

    # #11 SMART MONEY FLOW (Form 4 Insiders + 13F Superinvestors)
    cluster_cnt = len(insider_cluster_buys)
    pos_insider_cnt = sum(1 for r in summary_rows if (r.get("insider_net_90d_usd") or 0) > 0)
    guru_held_cnt = sum(1 for r in summary_rows if (r.get("guru_count") or 0) > 0)
    sm_score = int(round(max(15.0, min(95.0, 42.0 + cluster_cnt * 10.0 + pos_insider_cnt * 1.5 + min(25.0, guru_held_cnt * 0.8)))))
    sm_sig = "BUY" if sm_score >= 62 else ("SELL" if sm_score <= 38 else "NEUTRAL")
    cl_st = "BUY" if cluster_cnt >= 2 else "NEUTRAL"
    gh_st = "BUY" if guru_held_cnt >= 10 else "NEUTRAL"
    smart_money_indicator = {
        "id": "smart_money_flow",
        "category": "internals",
        "title": "SMART MONEY FLOW",
        "subtitle": "SEC Form 4 내부자 · 13F 거장 수급 집계",
        "score": sm_score,
        "signal": sm_sig,
        "confirm_text": f"확인 {int(cl_st == sm_sig) + int(gh_st == sm_sig)}/2",
        "left_label": "DISTRIB",
        "right_label": "ACCUM",
        "zones": {"low_mark": "매도우위", "high_mark": "클러스터"},
        "metric_text": f"클러스터 매수 {cluster_cnt}건",
        "metric_delta_pct": None,
        "rows": [
            {"label": "90일 내부자 순매수 종목", "value": f"{pos_insider_cnt}개", "status": cl_st},
            {"label": "13F 거장 보유 커버리지", "value": f"{guru_held_cnt}개", "status": gh_st},
        ],
        "stat_note": "임원 동반 장내 매수(클러스터)와 13F 거장 편입 종목 증가는 중기 바닥 신호로 작용",
        "rationale": [
            f"최근 90일 Form 4 기준 내부자 클러스터 매수 종목 {cluster_cnt}개, 순매수 종목 {pos_insider_cnt}개가 포착되었습니다.",
            f"15대 슈퍼인베스터 13F-HR에서 커버리지 내 {guru_held_cnt}개 종목 보유가 확인되었습니다.",
        ],
    }

    # #12 FALSIFICATION RISK INDEX (JM Signature Market Health)
    intact_pct = round(sum(1 for r in summary_rows if r.get("falsification_status") == "INTACT") / n_tot * 100.0, 1)
    trig_pct = round(len(falsification_alerts) / n_tot * 100.0, 1)
    short_g_pct = round(sum(1 for r in summary_rows if r.get("gamma_regime") == "SHORT_GAMMA") / n_tot * 100.0, 1)
    fi_score = int(round(max(5.0, min(98.0, intact_pct - trig_pct * 0.8))))
    fi_sig = "BUY" if fi_score >= 65 else ("SELL" if fi_score <= 40 else "NEUTRAL")
    tr_st = "BUY" if trig_pct <= 15.0 else ("SELL" if trig_pct >= 30.0 else "NEUTRAL")
    sg_st = "BUY" if short_g_pct <= 40.0 else ("SELL" if short_g_pct >= 60.0 else "NEUTRAL")
    falsif_indicator = {
        "id": "falsification_index",
        "category": "internals",
        "title": "LINE INTEGRITY INDEX",
        "subtitle": "TRUTHLINE 가설 유효율 · 숏감마 경고 비율",
        "score": fi_score,
        "signal": fi_sig,
        "confirm_text": f"확인 {int(tr_st == fi_sig) + int(sg_st == fi_sig)}/2",
        "left_label": "BROKEN",
        "right_label": "INTACT",
        "zones": {"low_mark": "기각≥30%", "high_mark": "유효≥70%"},
        "metric_text": f"기준선 유효 {intact_pct:.0f}%",
        "metric_delta_pct": None,
        "rows": [
            {"label": "가설 기각(TRIGGERED) 비중", "value": f"{trig_pct:.1f}%", "status": tr_st},
            {"label": "숏감마(변동성 증폭) 비중", "value": f"{short_g_pct:.1f}%", "status": sg_st},
        ],
        "stat_note": "커버리지 전반의 기준선 유효율 70% 이상 시 추세 추종 유리, 기각 30% 돌파 시 방어 전환",
        "rationale": [
            f"전체 커버리지 중 FALSIFICATION 유효(INTACT) 비율 {intact_pct:.1f}%, 기각 발동(TRIGGERED) {trig_pct:.1f}%입니다.",
            f"딜러 숏감마 구간 종목 비중은 {short_g_pct:.1f}%입니다.",
        ],
    }

    all_market_indicators = base_indicators + [breadth_indicator, gamma_val_indicator, smart_money_indicator, falsif_indicator]
    ind_cfg = load_json(CONFIG_DIR / "indicators.json", {}).get("indicators", [])
    if ind_cfg:
        order_map = {it["id"]: int(it.get("order", idx + 1)) for idx, it in enumerate(ind_cfg) if "id" in it}
        enabled_map = {it["id"]: bool(it.get("enabled", True)) for it in ind_cfg if "id" in it}
        all_market_indicators.sort(key=lambda x: order_map.get(x.get("id", ""), 999))
        for ind_item in all_market_indicators:
            ind_item["enabled"] = enabled_map.get(ind_item.get("id", ""), True)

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
    print(f"[Build] Master snapshot ({len(summary_rows)} tickers) & portfolio_series.json saved.")

    run_daily_briefing(snapshot, macro)
    return snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description="TRUTHLINE Free-API Data Pipeline v7")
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
    print("[TRUTHLINE] v7 Pipeline completed successfully.")


if __name__ == "__main__":
    main()
