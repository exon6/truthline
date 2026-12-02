"""
TRUTHLINE // 마스터 파이프라인 오케스트레이터 (v4 — 139 Tickers + Brand Kit + Analyst + Falsification + Portfolio Series)
실행 모드:
  - python scripts/build_all.py --mode daily          (장 마감 후 매일 1회)
  - python scripts/build_all.py --mode weekly         (매주 토요일: 주간 앵커 고정 + SEC 10년 재무/Form4/13F + 다모다란 DCF + 내러티브)
  - python scripts/build_all.py --mode quick --limit 8 (로컬 빠른 테스트용)
"""

from __future__ import annotations

import argparse
import re
from datetime import date
from pathlib import Path
from typing import Any

try:
    import yaml as _yaml
except ImportError:
    _yaml = None

from common import (
    CONFIG_DIR,
    ROOT,
    DATA_DIR,
    TICKERS_DIR,
    load_json,
    load_universe,
    safe_float,
    safe_round,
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
CALENDAR_FILE = DATA_DIR / "calendar.json"
NEWS_FEED_FILE = DATA_DIR / "news_feed.json"
MONETIZATION_SRC = CONFIG_DIR / "monetization.json"
MONETIZATION_OUT = DATA_DIR / "monetization.json"
RESEARCH_NOTES_DIR = ROOT / "notes" / "research"
BENCHMARK_TICKERS = ("SPY", "QQQ", "SOXX", "BTC-USD")


def _compute_finviz_stats_from_daily(
    price: float,
    daily_1y: list[dict[str, Any]],
    tech: dict[str, Any],
) -> dict[str, Any]:
    """
    기존 daily_1y OHLCV 리스트만으로 Finviz 핵심 기술·수익률·거래량 통계를 0원/0 API로 산출.
    (options_sigma_raw.json에 없는 기존 538종목도 즉시 100% 보강)
    """
    out: dict[str, Any] = {}
    if not daily_1y or price <= 0:
        return out

    closes = [float(b["c"]) for b in daily_1y if b.get("c") is not None and float(b["c"]) > 0]
    highs = [float(b["h"]) for b in daily_1y if b.get("h") is not None and float(b["h"]) > 0]
    lows = [float(b["l"]) for b in daily_1y if b.get("l") is not None and float(b["l"]) > 0]
    vols = [float(b["v"]) for b in daily_1y if b.get("v") is not None and float(b["v"]) >= 0]
    if not closes:
        return out

    def pct_since(n_bars: int) -> float | None:
        if len(closes) <= n_bars:
            return None
        base = closes[-(n_bars + 1)]
        return round(((price / base) - 1.0) * 100.0, 2) if base > 0 else None

    out["perf_w_pct"] = pct_since(5)
    out["perf_m_pct"] = pct_since(21)
    out["perf_q_pct"] = pct_since(63)
    out["perf_half_pct"] = pct_since(126)
    out["perf_y_pct"] = pct_since(min(251, len(closes) - 1)) if len(closes) >= 180 else None

    # YTD
    last_d = str(daily_1y[-1].get("d", ""))
    if len(last_d) >= 4 and last_d[:4].isdigit():
        yr = last_d[:4]
        prev_yr = [b for b in daily_1y if str(b.get("d", ""))[:4] < yr and b.get("c")]
        cur_yr = [b for b in daily_1y if str(b.get("d", ""))[:4] == yr and b.get("c")]
        ytd_base = float(prev_yr[-1]["c"]) if prev_yr else (float(cur_yr[0]["c"]) if cur_yr else None)
        if ytd_base and ytd_base > 0:
            out["perf_ytd_pct"] = round(((price / ytd_base) - 1.0) * 100.0, 2)

    for k_ma, k_out in (("ma20", "sma20_gap_pct"), ("ma50", "sma50_gap_pct"), ("ma200", "sma200_gap_pct")):
        mv = safe_float(tech.get(k_ma))
        if mv and mv > 0:
            out[k_out] = round(((price / mv) - 1.0) * 100.0, 2)

    if highs and lows:
        h52 = max(highs[-252:])
        l52 = min(lows[-252:])
        out["high_52w"] = round(h52, 2)
        out["low_52w"] = round(l52, 2)
        if h52 > 0:
            dh = ((price / h52) - 1.0) * 100.0
            out["dist_52w_high_pct"] = round(dh, 2)
            out["is_52w_high"] = bool(dh >= -2.5)
        if l52 > 0:
            dl = ((price / l52) - 1.0) * 100.0
            out["dist_52w_low_pct"] = round(dl, 2)
            out["is_52w_low"] = bool(dl <= 4.0)

    # ATR(14) & Volatility W/M
    if len(daily_1y) >= 15:
        trs = []
        for i in range(max(1, len(daily_1y) - 14), len(daily_1y)):
            h = safe_float(daily_1y[i].get("h"))
            l = safe_float(daily_1y[i].get("l"))
            pc = safe_float(daily_1y[i - 1].get("c"))
            if h is not None and l is not None and pc is not None:
                trs.append(max(abs(h - l), abs(h - pc), abs(l - pc)))
        if trs:
            atr14 = sum(trs) / len(trs)
            out["atr14"] = round(atr14, 2)
            out["atr14_pct"] = round((atr14 / price) * 100.0, 2)

    rngs = []
    for b in daily_1y[-21:]:
        h, l, c = safe_float(b.get("h")), safe_float(b.get("l")), safe_float(b.get("c"))
        if h is not None and l is not None and c and c > 0:
            rngs.append(((h - l) / c) * 100.0)
    if rngs:
        out["vol_w_pct"] = round(sum(rngs[-5:]) / len(rngs[-5:]), 2)
        out["vol_m_pct"] = round(sum(rngs) / len(rngs), 2)

    if len(vols) >= 2:
        last_v = vols[-1]
        avg10 = sum(vols[-10:]) / len(vols[-10:])
        avg63 = sum(vols[-63:]) / len(vols[-63:])
        out["volume"] = int(last_v)
        out["avg_vol_10d"] = int(avg10)
        out["avg_vol_3m"] = int(avg63)
        base_v = avg63 if avg63 > 0 else avg10
        if base_v > 0:
            out["rel_volume"] = round(last_v / base_v, 2)

    return out


def _build_news_by_ticker() -> dict[str, list[dict[str, Any]]]:
    """data/news_feed.json에서 티커별 뉴스(한글 요약·감성 포함)를 역인덱싱."""
    feed = load_json(NEWS_FEED_FILE, {}) or {}
    by_tk: dict[str, list[dict[str, Any]]] = {}
    seen: dict[str, set[str]] = {}

    combined = (feed.get("picks") or []) + (feed.get("items") or [])
    for n in combined:
        tks = n.get("tickers") or []
        if not tks:
            continue
        title = str(n.get("title") or "").strip()
        if not title:
            continue
        key = re.sub(r"[^a-z0-9]+", "", title.lower())[:56]
        for tk in tks:
            tk_u = str(tk).upper()
            s = seen.setdefault(tk_u, set())
            if key in s:
                continue
            s.add(key)
            by_tk.setdefault(tk_u, []).append({
                "title": title,
                "title_ko": n.get("title_ko") or "",
                "summary_ko": n.get("summary_ko") or "",
                "sentiment": n.get("sentiment") or "neutral",
                "sentiment_ko": n.get("sentiment_ko") or "중립",
                "category": n.get("category") or "market",
                "is_pick": bool(n.get("is_pick")),
                "source": n.get("source") or "NEWS",
                "url": n.get("url") or "",
                "published_iso": n.get("published_iso") or "",
                "published_kst": n.get("published_kst") or n.get("published") or "",
            })
    return by_tk


def _merge_ticker_news(
    yf_news: list[dict[str, Any]],
    feed_news: list[dict[str, Any]],
    existing_news: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """글로벌 RSS 역매핑(한글 요약 포함) + yfinance 개별 뉴스 + 기존 저장 뉴스를 중복 제거 병합."""
    merged: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    def add_list(src_list: list[dict[str, Any]]) -> None:
        for n in src_list or []:
            if not isinstance(n, dict):
                continue
            title = str(n.get("title") or "").strip()
            url = str(n.get("url") or "").strip()
            if not title or not url:
                continue
            key = re.sub(r"[^a-z0-9]+", "", title.lower())[:56]
            if key in seen_keys:
                continue
            seen_keys.add(key)
            merged.append({
                "title": title,
                "title_ko": n.get("title_ko") or "",
                "summary_ko": n.get("summary_ko") or n.get("summary") or "",
                "sentiment": n.get("sentiment") or "neutral",
                "sentiment_ko": n.get("sentiment_ko") or "중립",
                "category": n.get("category") or "market",
                "is_pick": bool(n.get("is_pick")),
                "source": n.get("source") or "Yahoo Finance",
                "url": url,
                "published_iso": n.get("published_iso") or "",
                "published_kst": n.get("published_kst") or "",
            })

    # 한글 요약·PICK 우선, 이어서 Yahoo 개별 뉴스, 마지막 기존 캐시
    add_list(feed_news)
    add_list(yf_news)
    add_list(existing_news)
    merged.sort(key=lambda x: (1 if x.get("is_pick") else 0, x.get("published_iso") or ""), reverse=True)
    return merged[:15]


def parse_deep_research_note(sym: str) -> dict[str, Any] | None:
    """
    notes/research/{TICKER}.md (운영자 선별 외부 리서치 AI 교차분석·평균화 노트) 파서.
    YAML Frontmatter 스키마:
      title, sources, consensus_thesis, bull_case, bear_case,
      target_range (bear/base/bull), falsification_triggers, curated_by, updated_at
    + Markdown 본문
    """
    note_path = RESEARCH_NOTES_DIR / f"{sym.upper()}.md"
    if not note_path.exists():
        return None
    try:
        raw = note_path.read_text(encoding="utf-8").strip()
    except Exception:
        return None
    if not raw:
        return None

    meta: dict[str, Any] = {}
    body = raw
    m = re.match(r"^---\s*\r?\n(.*?)\r?\n---\s*(?:\r?\n(.*))?$", raw, flags=re.DOTALL)
    if m:
        fm_text = m.group(1)
        body = (m.group(2) or "").strip()
        if _yaml is not None:
            try:
                parsed = _yaml.safe_load(fm_text)
                if isinstance(parsed, dict):
                    meta = parsed
            except Exception:
                meta = {}
        else:
            # Pure-Python minimal key:value fallback if PyYAML is absent
            for line in fm_text.splitlines():
                if ":" in line and not line.startswith(" ") and not line.startswith("-"):
                    k, v = line.split(":", 1)
                    meta[k.strip()] = v.strip().strip('"').strip("'")

    def ensure_list(val: Any) -> list[Any]:
        if isinstance(val, list):
            return val
        if isinstance(val, str) and val.strip():
            return [val.strip()]
        return []

    tr_raw = meta.get("target_range")
    target_range: dict[str, float | None] = {"bear": None, "base": None, "bull": None}
    if isinstance(tr_raw, dict):
        target_range = {
            "bear": safe_round(tr_raw.get("bear"), 2),
            "base": safe_round(tr_raw.get("base"), 2),
            "bull": safe_round(tr_raw.get("bull"), 2),
        }

    sources_clean = []
    for s in ensure_list(meta.get("sources")):
        if isinstance(s, dict):
            sources_clean.append({
                "name": str(s.get("name") or "").strip(),
                "stance": str(s.get("stance") or "Neutral").strip(),
                "target": str(s.get("target") or "").strip(),
                "weight": str(s.get("weight") or "").strip(),
            })
        elif isinstance(s, str) and s.strip():
            sources_clean.append({"name": s.strip(), "stance": "Neutral", "target": "", "weight": ""})

    return {
        "ticker": sym.upper(),
        "title": str(meta.get("title") or f"{sym.upper()} AI 종합 심층 리서치").strip(),
        "consensus_thesis": str(meta.get("consensus_thesis") or "").strip(),
        "sources": sources_clean,
        "bull_case": [str(x).strip() for x in ensure_list(meta.get("bull_case")) if str(x).strip()],
        "bear_case": [str(x).strip() for x in ensure_list(meta.get("bear_case")) if str(x).strip()],
        "target_range": target_range,
        "falsification_triggers": [str(x).strip() for x in ensure_list(meta.get("falsification_triggers")) if str(x).strip()],
        "curated_by": str(meta.get("curated_by") or "JM · AI 교차분석").strip(),
        "updated_at": str(meta.get("updated_at") or "").strip(),
        "is_sample": bool(meta.get("is_sample", False)),
        "body_md": body,
    }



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
    news_by_ticker = _build_news_by_ticker()
    discovered_upcoming_earnings: dict[str, dict[str, Any]] = {}
    today_iso = date.today().isoformat()

    summary_rows: list[dict[str, Any]] = []
    benchmarks: list[dict[str, Any]] = []
    sigma_gex_confluences: list[dict[str, Any]] = []
    value_oversold: list[dict[str, Any]] = []
    falsification_alerts: list[dict[str, Any]] = []
    insider_cluster_buys: list[dict[str, Any]] = []
    strongest_supports: list[dict[str, Any]] = []
    strong_line_locks: list[dict[str, Any]] = []
    portfolio_series: dict[str, list[dict[str, Any]]] = {}

    spy_daily = (opt_tickers.get("SPY") or {}).get("daily_1y") or (load_json(TICKERS_DIR / "SPY.json", {}) or {}).get("daily_1y") or []

    for item in universe:
        sym = item["ticker"]
        existing_dossier = load_json(TICKERS_DIR / f"{sym}.json", {}) or {}
        opt = opt_tickers.get(sym)
        if not opt:
            # options_sigma_raw.json에 없는 기존 종목은 저장된 dossier를 무손실 폴백으로 재사용
            if existing_dossier and existing_dossier.get("price") is not None:
                opt = existing_dossier
            else:
                continue

        sec = sec_raw.get(sym) or {}
        val = val_raw.get(sym) if val_raw.get(sym) is not None else existing_dossier.get("valuation")
        sg = dict(opt.get("sigma_gex") or {})
        tech = dict(opt.get("technicals") or {})
        analyst = dict(opt.get("analyst") or {})
        if not analyst.get("upgrades_downgrades") and (existing_dossier.get("analyst") or {}).get("upgrades_downgrades"):
            analyst["upgrades_downgrades"] = existing_dossier["analyst"]["upgrades_downgrades"]
        ins_block = sec.get("insiders") or existing_dossier.get("insiders") or {"summary_90d": {}, "transactions": []}
        ins_summary = ins_block.get("summary_90d") or {}
        fin_block = sec.get("financials") or existing_dossier.get("financials") or {"annual": [], "quarterly": []}
        annuals = fin_block.get("annual") or []
        latest_fin = annuals[-1] if annuals else {}
        gurus = sec.get("superinvestors") if sec.get("superinvestors") is not None else (existing_dossier.get("superinvestors") or [])
        ir_filings = sec.get("ir_filings") if sec.get("ir_filings") is not None else (existing_dossier.get("ir_filings") or [])

        # Phase 2: OHLCV 기반 Finviz 통계(전 종목 100%) + Yahoo 확장 통계 병합
        daily_1y = opt.get("daily_1y") or []
        finviz_stats = _compute_finviz_stats_from_daily(float(opt["price"]), daily_1y, tech)
        for k, v in (existing_dossier.get("finviz_stats") or {}).items():
            if v is not None and finviz_stats.get(k) is None:
                finviz_stats[k] = v
        for k, v in (opt.get("finviz_stats") or {}).items():
            if v is not None:
                finviz_stats[k] = v

        # Phase 2: 분기 EPS 서프라이즈 + 차기 실적 발표일
        earnings_surprises = opt.get("earnings_surprises") or existing_dossier.get("earnings_surprises") or {
            "next_earnings_date": finviz_stats.get("next_earnings_date"),
            "next_eps_estimate": finviz_stats.get("next_eps_estimate"),
            "history": [],
        }
        next_ed = earnings_surprises.get("next_earnings_date") or finviz_stats.get("next_earnings_date")
        if next_ed and str(next_ed) >= today_iso:
            finviz_stats["next_earnings_date"] = str(next_ed)
            discovered_upcoming_earnings[sym] = {
                "ticker": sym,
                "name": item["name"],
                "date": str(next_ed),
                "eps_estimate": earnings_surprises.get("next_eps_estimate"),
                "rev_estimate_m": None,
            }

        # Phase 2: 종목별 뉴스 병합 (글로벌 한글 PICK/RSS 역매핑 + Yahoo 개별 뉴스)
        ticker_news = _merge_ticker_news(
            opt.get("news") or [],
            news_by_ticker.get(sym, []),
            existing_dossier.get("news") or [],
        )

        # Phase 2: 운영자 선별 외부 리서치 AI 교차분석 심층 노트 (notes/research/{SYM}.md)
        deep_research = parse_deep_research_note(sym)

        mos = val.get("margin_of_safety_pct") if val else None
        z_score = sg.get("z_score", 0.0)
        is_val_oversold = bool(mos is not None and mos >= 15.0 and z_score <= -1.0)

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
            "hv20_pct": opt.get("hv20_pct"),
            "fast_info": opt.get("fast_info", {}),
            "company_profile": opt.get("company_profile", {}),
            "finviz_stats": finviz_stats,
            "earnings_surprises": earnings_surprises,
            "news": ticker_news,
            "deep_research": deep_research,
            "daily_1y": daily_1y,
            "analyst": analyst,
            "sigma_gex": sg,
            "technicals": tech,
            "band_recap": opt.get("band_recap", []),
            "intraday_30m": opt.get("intraday_30m", []),
            "yearly_weekly_closes": opt.get("yearly_weekly_closes", []),
            "valuation": val,
            "financials": fin_block,
            "ir_filings": ir_filings,
            "insiders": ins_block,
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
            "pe": (val.get("multiples", {}).get("pe") if val else None) or finviz_stats.get("trailing_pe"),
            "ev_ebitda": (val.get("multiples", {}).get("ev_ebitda") if val else None) or finviz_stats.get("ev_ebitda_yf"),
            "fcf_yield_pct": val.get("multiples", {}).get("fcf_yield_pct") if val else None,
            "roic_pct": latest_fin.get("roic_pct"),
            "revenue_yoy_pct": latest_fin.get("revenue_yoy_pct") if latest_fin.get("revenue_yoy_pct") is not None else finviz_stats.get("rev_growth_pct"),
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
            # Phase 2 Finviz/MarketWatch Movers & Deep Research metadata
            "volume": finviz_stats.get("volume"),
            "avg_vol_3m": finviz_stats.get("avg_vol_3m"),
            "rel_volume": finviz_stats.get("rel_volume"),
            "dist_52w_high_pct": finviz_stats.get("dist_52w_high_pct"),
            "dist_52w_low_pct": finviz_stats.get("dist_52w_low_pct"),
            "is_52w_high": bool(finviz_stats.get("is_52w_high")),
            "is_52w_low": bool(finviz_stats.get("is_52w_low")),
            "perf_w_pct": finviz_stats.get("perf_w_pct"),
            "perf_m_pct": finviz_stats.get("perf_m_pct"),
            "perf_ytd_pct": finviz_stats.get("perf_ytd_pct"),
            "short_float_pct": finviz_stats.get("short_float_pct"),
            "pre_market_pct": finviz_stats.get("pre_market_pct"),
            "post_market_pct": finviz_stats.get("post_market_pct"),
            "next_earnings_date": finviz_stats.get("next_earnings_date"),
            "news_count": len(ticker_news),
            "has_deep_research": bool(deep_research),
            "deep_research_meta": {
                "title": deep_research["title"],
                "updated_at": deep_research["updated_at"],
                "sources_count": len(deep_research["sources"]),
                "target_base": (deep_research.get("target_range") or {}).get("base"),
            } if deep_research else None,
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

    prev_snap = load_json(SNAPSHOT_FILE, {}) or {}
    lev_pairs = options_raw.get("leverage_pairs") or prev_snap.get("leverage_pairs") or []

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
        "leverage_pairs": lev_pairs,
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
    # Enrich calendar.json with newly discovered upcoming earnings dates (deduped & sorted)
    if discovered_upcoming_earnings and CALENDAR_FILE.exists():
        cal_obj = load_json(CALENDAR_FILE, {}) or {}
        existing_earn = cal_obj.get("earnings_events") or []
        by_tk_cal = {str(e.get("ticker", "")).upper(): e for e in existing_earn if e.get("ticker")}
        for sym_k, ev in discovered_upcoming_earnings.items():
            prev = by_tk_cal.get(sym_k)
            if not prev or str(prev.get("date", "")) < today_iso:
                by_tk_cal[sym_k] = {
                    "ticker": sym_k,
                    "name": ev["name"],
                    "date": ev["date"],
                    "eps_estimate": ev.get("eps_estimate") if ev.get("eps_estimate") is not None else (prev.get("eps_estimate") if prev else None),
                    "rev_estimate_m": prev.get("rev_estimate_m") if prev else None,
                }
        merged_earn = sorted(by_tk_cal.values(), key=lambda x: str(x.get("date") or "9999-99-99"))
        cal_obj["earnings_events"] = merged_earn[:60]
        cal_obj["generated_at"] = utc_now_iso()
        save_json(CALENDAR_FILE, cal_obj, indent=2)

    save_json(SNAPSHOT_FILE, snapshot, indent=2)
    save_json(PORTFOLIO_SERIES_FILE, {"generated_at": utc_now_iso(), "series": portfolio_series}, indent=0)
    if MONETIZATION_SRC.exists():
        mon_cfg = load_json(MONETIZATION_SRC, None)
        if isinstance(mon_cfg, dict):
            save_json(MONETIZATION_OUT, mon_cfg, indent=2)
    deep_cnt = sum(1 for r in summary_rows if r.get("has_deep_research"))
    news_cov = sum(1 for r in summary_rows if (r.get("news_count") or 0) > 0)
    print(f"[Build] Master snapshot ({len(summary_rows)} tickers, {news_cov} with news, {deep_cnt} deep research) & portfolio_series.json saved.")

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
