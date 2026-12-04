"""
TRUTHLINE // 하이브리드 정량 팩트 + FALSIFICATION(가설 기각 조건) 자동 감시 + 무료 Gemini 브리핑 & 텔레그램 오토파일럿
- 매수 논리보다 이 가설이 틀릴 조건(Falsification)을 먼저 점검합니다. ("Set the Line.")
- GEMINI_API_KEY 설정 시 gemini-2.5-flash 무료 티어 활용 / 미설정·한도 초과 시 100% 결정론적 룰 엔진 폴백
"""

from __future__ import annotations

import json
import os
from typing import Any

import requests

from common import CONFIG_DIR, DATA_DIR, load_json, safe_float, save_json, utc_now_iso

BRIEFING_OUT_FILE = DATA_DIR / "daily_briefing.json"


def _call_gemini_free(prompt: str, json_mode: bool = False) -> str | None:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        return None
    env_model = (os.getenv("GEMINI_MODEL") or "").strip()
    candidates = [m for m in [env_model, "gemini-flash-latest", "gemini-flash-lite-latest"] if m]
    body: dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 1200},
    }
    if json_mode:
        body["generationConfig"]["responseMimeType"] = "application/json"
    for model in candidates:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        try:
            r = requests.post(url, json=body, timeout=30)
            if r.status_code != 200:
                continue
            data = r.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except Exception:
            continue
    return None


def evaluate_falsification(dossier: dict[str, Any], rules_cfg: dict[str, Any] | None = None) -> dict[str, Any]:
    """
    TRUTHLINE 핵심 시그니처: FALSIFICATION · 가설 기각 조건 자동 정량 감시 엔진.
    5대 객관적 기각 조건(GEX 붕괴, 추세 이탈, 밸류/변동성 과열, 내부자 대량매도, 펀더멘털 역성장)을
    매일 자동 판정해 INTACT / WARNING / TRIGGERED 상태와 체크리스트를 반환한다.
    """
    cfg = rules_cfg or load_json(CONFIG_DIR / "falsification_rules.json", {})
    th = cfg.get("global_thresholds", {})
    custom_map = cfg.get("custom_theses", {})

    sym = dossier.get("ticker", "")
    price = float(dossier.get("price") or 0.0)
    sg = dossier.get("sigma_gex") or {}
    tech = dossier.get("technicals") or {}
    val = dossier.get("valuation") or {}
    ins = (dossier.get("insiders") or {}).get("summary_90d") or {}
    annuals = (dossier.get("financials") or {}).get("annual") or []
    latest_fin = annuals[-1] if annuals else {}

    conditions: list[dict[str, str]] = []

    # Rule 1: GEX Floor Breach in Short Gamma
    gex_s1 = sg.get("gex_s1")
    gamma_reg = sg.get("gamma_regime", "LONG_GAMMA")
    if gex_s1 and price > 0:
        if price < gex_s1 and gamma_reg == "SHORT_GAMMA":
            st = "TRIGGERED"
        elif price < gex_s1 or (gamma_reg == "SHORT_GAMMA" and price <= gex_s1 * 1.02):
            st = "WARN"
        else:
            st = "PASS"
        conditions.append({
            "code": "GEX_FLOOR_BREACH",
            "label": "옵션 GEX 핵심 지지선(S1) 방어",
            "threshold": f"S1 ${gex_s1} 유지 (숏감마 하회 시 기각)",
            "current": f"현재가 ${price} · {gamma_reg}",
            "state": st,
        })

    # Rule 2: Trend Breakdown (20-day MA 2-day breach + weak chart score)
    below_20_2d = bool(tech.get("below_ma20_2d"))
    c_score = tech.get("chart_score")
    min_cs = int(th.get("min_chart_score_breakdown", 40))
    if c_score is not None:
        if below_20_2d and c_score <= min_cs:
            st = "TRIGGERED"
        elif below_20_2d or c_score <= min_cs:
            st = "WARN"
        else:
            st = "PASS"
        conditions.append({
            "code": "TREND_BREAKDOWN",
            "label": "단기 추세선(20일선·정배열) 유지",
            "threshold": f"20일선 2거래일 이탈 & 차트점수 ≤{min_cs}",
            "current": f"차트점수 {c_score}/100 · 20일선 2일하회 {'예' if below_20_2d else '아니오'}",
            "state": st,
        })

    # Rule 3: Valuation / 1σ Stretch
    mos = val.get("margin_of_safety_pct")
    iv_lbl = f"${val.get('intrinsic_value')}" if val.get("intrinsic_value") else "상단"
    z = float(sg.get("z_score") or 0.0)
    max_overval = float(th.get("max_overvaluation_mos_pct", -25.0))
    max_z = float(th.get("max_z_score_stretch", 1.8))
    if mos is not None:
        if mos <= max_overval and z >= 1.0:
            st = "TRIGGERED"
        elif mos <= max_overval or z >= max_z:
            st = "WARN"
        else:
            st = "PASS"
        conditions.append({
            "code": "VALUATION_STRETCH",
            "label": "안전마진 및 단기 변동성 기준선",
            "threshold": f"안전마진 ≤{max_overval:.0f}% 또는 Z ≥+{max_z:.1f}σ",
            "current": f"안전마진 {mos:+.1f}% · {z:+.2f}σ",
            "state": st,
        })
    else:
        st = "TRIGGERED" if abs(z) >= 2.0 else ("WARN" if abs(z) >= 1.5 else "PASS")
        conditions.append({
            "code": "BAND_EXTREME",
            "label": "주간 옵션 변동성 밴드 극단 이탈",
            "threshold": "|Z-Score| ≥ 2.0σ 극단 구간",
            "current": f"{z:+.2f}σ ({sg.get('band_status', 'NORMAL')})",
            "state": st,
        })

    # Rule 4: Fundamental Growth Erosion (Equities only)
    rev_yoy = latest_fin.get("revenue_yoy_pct")
    if rev_yoy is not None:
        min_rev = float(th.get("min_revenue_yoy_pct", 0.0))
        op_m = latest_fin.get("op_margin_pct")
        if rev_yoy < min_rev and (op_m is not None and op_m < 10.0):
            st = "TRIGGERED"
        elif rev_yoy < min_rev:
            st = "WARN"
        else:
            st = "PASS"
        conditions.append({
            "code": "FUNDAMENTAL_EROSION",
            "label": "펀더멘털 매출 성장성(YoY)",
            "threshold": f"연간 매출 YoY < {min_rev:.0f}% 역성장",
            "current": f"매출 YoY {rev_yoy:+.1f}% · 영업이익률 {op_m if op_m is not None else '-'}%",
            "state": st,
        })

    # Rule 5: Heavy Insider Selling (Equities with Form 4)
    if ins and (ins.get("sell_usd") or ins.get("buy_usd")):
        net_usd = float(ins.get("net_usd") or 0.0)
        buy_cnt = int(ins.get("buy_count") or 0)
        sell_limit = float(th.get("heavy_insider_sell_usd", 50_000_000))
        if net_usd <= -sell_limit and buy_cnt == 0:
            st = "WARN"
        else:
            st = "PASS"
        conditions.append({
            "code": "INSIDER_FLOW",
            "label": "내부자(Form 4) 90일 수급 균형",
            "threshold": f"순매도 ${sell_limit/1e6:.0f}M 초과 & 매수 0건 시 주의",
            "current": f"90일 순매매 ${net_usd/1e6:+.1f}M (매수 {buy_cnt}건)",
            "state": st,
        })

    trig_cnt = sum(1 for c in conditions if c["state"] == "TRIGGERED")
    warn_cnt = sum(1 for c in conditions if c["state"] == "WARN")
    if trig_cnt >= 1:
        status = "TRIGGERED"
        line_summary = f"기각 조건 {trig_cnt}건 발동 — 매수 가설을 원점에서 재점검하고 기준선을 재설정해야 합니다."
    elif warn_cnt >= 2:
        status = "WARNING"
        line_summary = f"주의 경보 {warn_cnt}건 누적 — 추가 이탈 시 포지션 축소 또는 가설 폐기 검토 구간."
    elif warn_cnt == 1:
        status = "WARNING"
        line_summary = "단일 주의 조건 감지 — 핵심 기준선(S1·20일선·안전마진) 방어 여부 추적 필요."
    else:
        status = "INTACT"
        line_summary = "모든 정량 기각 조건 미발동 — 기존 기준선(Line) 유효 구간."

    custom = custom_map.get(sym, {})
    return {
        "status": status,
        "triggered_count": trig_cnt,
        "warning_count": warn_cnt,
        "line_summary": line_summary,
        "conditions": conditions,
        "custom_thesis": custom.get("thesis"),
        "custom_invalidators": custom.get("invalidators", []),
    }


def _rule_based_market_briefing(facts: dict[str, Any]) -> dict[str, Any]:
    s = facts["stats"]
    regime = facts["macro_regime"]
    confluences = facts["sigma_gex_confluences"]
    val_oversold = facts["value_oversold_picks"]
    falsif_alerts = facts.get("falsification_alerts", [])

    headline = (
        f"{s['total']}개 커버리지 평균 {s['avg_z_score']:+.2f}σ · 1σ 내부 {s['inside_1s_pct']}% · "
        f"거시 레짐 {regime['label_ko']}"
    )
    bullets = [
        f"시장 분포: 전체 {s['total']}종목 중 ±1σ 내부 {s['inside_1s']}개({s['inside_1s_pct']}%), +1σ 이상 과열 {s['overheated_1s']}개, -1σ 이하 과매도 {s['oversold_1s']}개.",
        "4대 벤치마크 감마: " + ", ".join(
            f"{b['ticker']} {b['z_score']:+.2f}σ ({b['gamma_regime']}, S1 ${b['gex_s1']} / R1 ${b['gex_r1']})"
            for b in facts["benchmarks"]
        ) + ".",
        "1σ 하단 + GEX 지지 중첩: " + (
            ", ".join(f"{c['ticker']}(${c['price']}, S1 ${c['gex_s1']})" for c in confluences[:5])
            if confluences else "금일 중첩 종목 없음."
        ),
        "펀더멘털 저평가 + 옵션 과매도 교차: " + (
            ", ".join(f"{v['ticker']}(안전마진 {v['mos_pct']:+.1f}%, {v['z_score']:+.2f}σ)" for v in val_oversold[:5])
            if val_oversold else "금일 교차 조건 충족 종목 없음."
        ),
        "FALSIFICATION 기각 경보 발동: " + (
            ", ".join(f"{f['ticker']}({f['triggered_count']}건)" for f in falsif_alerts[:6])
            if falsif_alerts else "금일 기각 조건 발동 종목 없음."
        ),
    ]
    return {
        "engine": "deterministic-rule-engine",
        "headline": headline,
        "summary_bullets": bullets,
        "risk_note": "매수 논리보다 이 가설이 틀릴 조건을 먼저 점검합니다. 숫자가 바뀌면 기준선도 바꿉니다.",
    }




def build_timeline_narrative(dossier: dict[str, Any], spy_daily: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """
    시계열 내러티브 그래프 데이터 자동 생성 (100% 무료 시세 + SEC 공시 + 다모다란/월가 미래 팬):
      - 최근 1년(daily_1y)을 5개 국면(Phase 1..5)으로 분할
      - 각 국면별 주가 수익률, 베타 조정 지수(SPY) 요인, 시장 외 요인(Alpha) 자동 분해
      - 각 국면의 SEC 공시(10-K/10-Q/8-K) 및 변동성 이벤트를 매핑
      - 우측 미래 시나리오 팬(Bull / Base / Bear 12개월 타깃) 산출
    """
    sym = dossier.get("ticker", "")
    price = float(dossier.get("price") or 0.0)
    daily = dossier.get("daily_1y") or []
    ir = dossier.get("ir_filings") or []
    val = dossier.get("valuation") or {}
    an = dossier.get("analyst") or {}
    beta = float(((val.get("wacc_breakdown") or {}).get("beta")) or ((dossier.get("company_profile") or {}).get("beta")) or 1.15)

    spy_map = {r["d"]: r["c"] for r in (spy_daily or []) if r.get("d") and r.get("c")}
    phases: list[dict[str, Any]] = []
    series_out: list[dict[str, Any]] = []

    if len(daily) >= 20:
        # Downsample to ~75 points for sleek chart rendering while keeping exact start/end
        step = max(1, len(daily) // 75)
        sampled = daily[::step]
        if sampled[-1]["d"] != daily[-1]["d"]:
            sampled.append(daily[-1])

        base_px = float(sampled[0]["c"]) or 1.0
        base_spy = spy_map.get(sampled[0]["d"]) or (spy_daily[0]["c"] if spy_daily else None)
        for pt in sampled:
            sp = spy_map.get(pt["d"])
            beta_adj = None
            if sp and base_spy and base_spy > 0:
                spy_ret = (sp / base_spy) - 1.0
                beta_adj = round(base_px * (1.0 + spy_ret * beta), 2)
            series_out.append({"d": pt["d"], "c": round(float(pt["c"]), 2), "beta_idx": beta_adj})

        # Split into 5 chronological phases
        n = len(daily)
        chunk = max(4, n // 5)
        for p_idx in range(5):
            i0 = p_idx * chunk
            i1 = (n - 1) if p_idx == 4 else min(n - 1, (p_idx + 1) * chunk)
            if i0 >= i1:
                continue
            d0, d1 = daily[i0]["d"], daily[i1]["d"]
            c0, c1 = float(daily[i0]["c"]), float(daily[i1]["c"])
            p_ret = ((c1 / c0) - 1.0) * 100.0 if c0 > 0 else 0.0

            sp0, sp1 = spy_map.get(d0), spy_map.get(d1)
            mkt_factor = round((((sp1 / sp0) - 1.0) * beta) * 100.0, 1) if (sp0 and sp1 and sp0 > 0) else round(p_ret * 0.45, 1)
            alpha_factor = round(p_ret - mkt_factor, 1)

            # Match SEC filings inside this phase window
            rel_events = []
            for f in ir:
                fd = f.get("date", "")
                if d0 <= fd <= d1:
                    rel_events.append({
                        "date": fd,
                        "tag": f.get("form", "SEC"),
                        "title": f.get("description") or f"{sym} {f.get('form', '공시')} 제출",
                        "impact_pct": round(alpha_factor * 0.35, 1),
                        "detail": f"SEC EDGAR 공식 {f.get('form', '')} 공시 구간 — 시장 외 고유 요인 {alpha_factor:+.1f}%p 반영.",
                    })
            if not rel_events:
                rel_events.append({
                    "date": d1,
                    "tag": "모멘텀" if p_ret >= 0 else "조정",
                    "title": f"{sym} 구간 {p_idx + 1} 추세 {'확장' if p_ret >= 0 else '압박'} ({p_ret:+.1f}%)",
                    "impact_pct": round(p_ret, 1),
                    "detail": f"구간 내 시장(베타) 요인 {mkt_factor:+.1f}%p, 기업 고유(알파) 요인 {alpha_factor:+.1f}%p 분해 결과.",
                })

            if alpha_factor >= 8.0:
                short_title = "고유 모멘텀 · 실적 우위"
                insight = "시장 흐름을 상회하는 기업 고유 동력(Alpha)이 주가를 강하게 견인한 구간입니다."
            elif alpha_factor <= -8.0:
                short_title = "고유 리스크 · 밸류 조정"
                insight = "시장 대비 상대 약세가 뚜렷하며 펀더멘털 또는 멀티플 압박 요인을 점검할 구간입니다."
            elif p_ret >= 5.0:
                short_title = "시장 동조 · 추세 상승"
                insight = "거시 위험선호 개선과 함께 업종 전반의 상승 추세에 동조한 구간입니다."
            elif p_ret <= -5.0:
                short_title = "거시 압박 · 변동성 확대"
                insight = "금리·거시 변수에 연동되며 단기 하방 변동성이 확대된 조정 구간입니다."
            else:
                short_title = "박스권 횡보 · 에너지 응축"
                insight = "시장 및 고유 요인이 균형을 이루며 다음 방향성을 탐색한 횡보 구간입니다."

            phases.append({
                "id": p_idx + 1,
                "title": short_title,
                "start_date": d0,
                "end_date": d1,
                "start_px": round(c0, 2),
                "end_px": round(c1, 2),
                "return_pct": round(p_ret, 1),
                "market_factor_pct": mkt_factor,
                "alpha_factor_pct": alpha_factor,
                "insight": insight,
                "summary": f"{d0} ~ {d1} 기간 동안 {sym}은(는) {p_ret:+.1f}% 변동했습니다. 베타({beta:.2f}) 기반 시장 요인은 {mkt_factor:+.1f}%p, 시장 외 기업 고유 요인은 {alpha_factor:+.1f}%p로 분해됩니다.",
                "events": rel_events[:3],
            })

    # Future 12M Scenario Fan (Bull / Base / Bear)
    iv = safe_float(val.get("intrinsic_value"))
    t_mean = safe_float(an.get("target_mean"))
    t_high = safe_float(an.get("target_high"))
    t_low = safe_float(an.get("target_low"))
    base_tgt = round(0.5 * iv + 0.5 * t_mean, 2) if (iv and t_mean) else round(iv or t_mean or price * 1.12, 2)
    bull_tgt = round(max(t_high or 0, base_tgt * 1.22, price * 1.15), 2)
    bear_tgt = round(min(t_low or price * 0.82, base_tgt * 0.78, price * 0.88), 2)

    return {
        "beta_used": round(beta, 2),
        "series": series_out,
        "phases": phases,
        "future_scenario": {
            "horizon": "향후 12개월",
            "bear_target": bear_tgt,
            "base_target": base_tgt,
            "bull_target": bull_tgt,
            "bull_upside_pct": round((bull_tgt / price - 1.0) * 100.0, 1) if price > 0 else 0.0,
            "bear_downside_pct": round((bear_tgt / price - 1.0) * 100.0, 1) if price > 0 else 0.0,
        },
    }


def build_watchpoints(dossier: dict[str, Any]) -> list[dict[str, Any]]:
    """
    주요 관전 포인트 (인과 흐름도 + [강세]/[약세] 분기 트리 + 검증 체크리스트) 자동 생성.
    """
    sym = dossier.get("ticker", "")
    name = dossier.get("name", sym)
    sg = dossier.get("sigma_gex") or {}
    val = dossier.get("valuation") or {}
    ann = (dossier.get("financials") or {}).get("annual") or []
    latest = ann[-1] if ann else {}
    ir = dossier.get("ir_filings") or []
    rev_yoy = latest.get("revenue_yoy_pct")
    op_m = latest.get("op_margin_pct")
    mos = val.get("margin_of_safety_pct")
    iv_lbl = f"${val.get('intrinsic_value')}" if val.get("intrinsic_value") else "상단"

    dt1 = ir[1]["date"] if len(ir) >= 2 else "직전 분기"
    dt2 = ir[0]["date"] if len(ir) >= 1 else "최근 공시"
    ev1 = (ir[1].get("description") or f"{sym} 직전 실적 공시")[:24] if len(ir) >= 2 else f"{sym} 핵심 제품·실적 모멘텀"
    ev2 = (ir[0].get("description") or f"{sym} 최신 실적 반영")[:24] if len(ir) >= 1 else f"{sym} 마진 및 가이던스 점검"

    wp1 = {
        "question": f"Q. {name}({sym})의 성장과 수익성은 현재 밸류에이션을 정당화할 수 있는가?",
        "nodes": [
            {"date": dt1, "label": ev1},
            {"date": dt2, "label": ev2},
            {"date": "현재 검증 구간", "label": f"매출 {f'{rev_yoy:+.1f}%' if rev_yoy is not None else '추적중'} · OPM {f'{op_m:.1f}%' if op_m is not None else '—'} 지속 검증"},
        ],
        "bull_branch": {
            "tag": "[강세] 2026~2027년",
            "title": f"고마진·성장 유지 시 다모다란 내재가치({iv_lbl}) 리레이팅 지속",
        },
        "bear_branch": {
            "tag": "[약세] 2026~2027년",
            "title": "성장률 둔화 또는 CAPEX·비용 압박 시 멀티플 압축 및 기준선 하회",
        },
        "checklist": [
            f"차기 분기 실적에서 매출 성장률({f'{rev_yoy:+.1f}%' if rev_yoy is not None else '컨센서스'}) 둔화 여부를 점검합니다.",
            f"영업이익률({f'{op_m:.1f}%' if op_m is not None else '업종 평균'}) 방어 및 FCF 전환율 유지를 확인합니다.",
            f"다모다란 DCF 안전마진({f'{mos:+.1f}%' if mos is not None else 'N/A'})과 월가 목표가 괴리 축소 여부를 추적합니다.",
        ],
    }

    wp2 = {
        "question": f"Q. 단기 옵션 수급(1σ·GEX)과 차트 추세는 하방 기준선을 지켜내고 있는가?",
        "nodes": [
            {"date": "금요일 종가", "label": f"주간 앵커 ${sg.get('anchor_price', '—')} 확정"},
            {"date": "주간 옵션", "label": f"±1σ 폭 ±{sg.get('band_width_pct', '—')}% · {sg.get('gamma_regime', 'N/A')}"},
            {"date": "현재 위치", "label": f"Z-Score {sg.get('z_score', 0):+.2f}σ · GEX S1 ${sg.get('gex_s1', '—')} 테스트"},
        ],
        "bull_branch": {
            "tag": "[강세] 지지 방어",
            "title": f"GEX S1(${sg.get('gex_s1', '—')}) 지지 및 롱감마 안착 시 R1(${sg.get('gex_r1', '—')}) 향한 반등",
        },
        "bear_branch": {
            "tag": "[약세] 기준선 이탈",
            "title": f"숏감마 전환 + Zero Gamma(${sg.get('zero_gamma', '—')}) 이탈 시 FALSIFICATION 기각 경보",
        },
        "checklist": [
            f"주간 -1σ 하단(${sg.get('lower_1s', '—')})과 GEX S1(${sg.get('gex_s1', '—')}) 종가 방어 여부를 확인합니다.",
            "20일 이동평균선 2거래일 연속 하회 여부를 매일 체크합니다.",
        ],
    }
    return [wp1, wp2]


def build_ticker_narrative(dossier: dict[str, Any], use_llm: bool = False) -> dict[str, Any]:
    """개별 종목 내러티브(Bull/Bear/옵션×밸류×애널리스트 교차 해석) 생성."""
    sym = dossier["ticker"]
    sg = dossier.get("sigma_gex", {})
    val = dossier.get("valuation") or {}
    tech = dossier.get("technicals", {})
    analyst = dossier.get("analyst") or {}
    ins = (dossier.get("insiders") or {}).get("summary_90d", {})
    gurus = dossier.get("superinvestors") or []
    falsif = dossier.get("falsification") or {}

    z = sg.get("z_score", 0.0)
    mos = val.get("margin_of_safety_pct")
    iv_lbl = f"${val.get('intrinsic_value')}" if val.get("intrinsic_value") else "상단"
    iv = val.get("intrinsic_value")
    gamma_reg = sg.get("gamma_regime", "N/A")
    t_mean = analyst.get("target_mean")
    upside = analyst.get("analyst_upside_pct")

    bull_points = []
    bear_points = []

    if mos is not None and mos >= 15:
        bull_points.append(f"다모다란 2단계 FCFF 기준 내재가치 ${iv}로 현재가 대비 안전마진 {mos:+.1f}% 확보.")
    elif mos is not None and mos <= -15:
        bear_points.append(f"다모다란 DCF 내재가치(${iv}) 대비 {abs(mos):.1f}% 고평가 구간으로 밸류에이션 부담 존재.")

    if t_mean and upside is not None:
        if upside >= 15:
            bull_points.append(f"월가 컨센서스 평균 목표가 ${t_mean} (상승여력 {upside:+.1f}%, {analyst.get('consensus_rating', 'BUY')}).")
        elif upside <= -5:
            bear_points.append(f"월가 평균 목표가(${t_mean})를 상회({upside:+.1f}%)하여 단기 눈높이 부담.")

    if sg.get("sigma_gex_confluence"):
        bull_points.append(f"주간 -1σ 하단(${sg.get('lower_1s')})과 GEX 주요 지지(${sg.get('gex_s1')})가 중첩되어 하방 방어력 우수.")
    if z <= -1.0:
        bull_points.append(f"현재 {z:+.2f}σ로 옵션 내재변동성 기준 통계적 과매도 구간 진입.")
    elif z >= 1.5:
        bear_points.append(f"현재 {z:+.2f}σ로 단기 과열 구간 진입 — 추격 매수 리스크 확대.")

    if gamma_reg == "LONG_GAMMA":
        bull_points.append("딜러 롱감마(Long Gamma) 구간으로 일간 변동성 억제 및 지지선 방어 유리.")
    elif gamma_reg == "SHORT_GAMMA":
        bear_points.append(f"딜러 숏감마(Short Gamma) 구간 — 제로감마(${sg.get('zero_gamma')}) 하회 시 변동성 증폭 주의.")

    if tech.get("below_ma20_2d"):
        bear_points.append("20일 이동평균선 2거래일 연속 하회로 단기 차트 모멘텀 약화.")
    elif (tech.get("chart_score") or 0) >= 80:
        bull_points.append(f"이평선 정배열 강세(차트 점수 {tech.get('chart_score')}/100).")

    if ins.get("cluster_buy_signal"):
        bull_points.append(f"최근 90일 내부자 클러스터 매수 포착(순매수 ${ins.get('net_usd', 0):,.0f}).")
    if gurus:
        active_gurus = [f"{g['fund']}({g['action']})" for g in gurus[:3]]
        bull_points.append("13F 거장 보유 확인: " + ", ".join(active_gurus) + ".")

    verdict_line = f"{sym}은(는) 옵션 {z:+.2f}σ({gamma_reg}) · 기각상태 {falsif.get('status', 'INTACT')}이며, " + (
        f"펀더멘털 내재가치 대비 {mos:+.1f}% 괴리({val.get('verdict', 'FAIR')}) 상태입니다."
        if mos is not None else "벤치마크 자산으로 수급 및 거시 레짐 관점의 모니터링이 적합합니다."
    )

    result = {
        "engine": "deterministic-rule-engine",
        "verdict_summary": verdict_line,
        "bull_case": bull_points or ["뚜렷한 정량 강세 시그널 대기 중."],
        "bear_case": bear_points or ["뚜렷한 정량 리스크 경고 없음."],
        "updated_at": utc_now_iso(),
    }

    if use_llm and os.getenv("GEMINI_API_KEY"):
        schema_hint = '{"verdict_summary": str, "bull_case": [str], "bear_case": [str]}'
        prompt = (
            "너는 TRUTHLINE(Set the Line.)의 독립 주식 리서치 분석가다. 아래 JSON 팩트만 근거로 한국어 JSON을 반환하라. "
            "절대 숫자를 지어내지 말고, '판단됩니다'를 반복하지 말며 간결하게 작성하라. "
            f"스키마: {schema_hint}.\n"
            + json.dumps({
                "ticker": sym,
                "price": dossier.get("price"),
                "sigma_gex": {k: sg.get(k) for k in ("z_score", "band_status", "gamma_regime", "gex_s1", "gex_r1", "sigma_gex_confluence")},
                "valuation": {k: val.get(k) for k in ("intrinsic_value", "margin_of_safety_pct", "verdict")} if val else None,
                "analyst": {k: analyst.get(k) for k in ("target_mean", "analyst_upside_pct", "consensus_rating")},
                "falsification_status": falsif.get("status"),
                "technicals": tech,
                "insiders_90d": ins,
                "gurus": gurus[:3],
            }, ensure_ascii=False)
        )
        raw = _call_gemini_free(prompt, json_mode=True)
        if raw:
            try:
                parsed = json.loads(raw)
                if parsed.get("verdict_summary"):
                    result.update({
                        "engine": os.getenv("GEMINI_MODEL", "gemini-flash-latest"),
                        "verdict_summary": parsed["verdict_summary"],
                        "bull_case": parsed.get("bull_case", result["bull_case"])[:4],
                        "bear_case": parsed.get("bear_case", result["bear_case"])[:4],
                    })
            except Exception:
                pass
    return result


def _push_telegram(text: str) -> None:
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    chat_id = os.getenv("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        return
    try:
        requests.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat_id, "text": text, "disable_web_page_preview": True},
            timeout=12,
        )
        print("[Telegram] Daily autopilot alert sent.")
    except Exception as exc:
        print(f"  [WARN] Telegram push failed: {exc}")


def run_daily_briefing(snapshot: dict[str, Any], macro: dict[str, Any]) -> dict[str, Any]:
    rows = snapshot.get("tickers", [])
    z_vals = [r["z_score"] for r in rows if r.get("z_score") is not None]
    inside_1s = sum(1 for z in z_vals if -1.0 <= z <= 1.0)
    overheated = sum(1 for z in z_vals if z > 1.0)
    oversold = sum(1 for z in z_vals if z < -1.0)

    facts = {
        "as_of": snapshot.get("generated_at"),
        "stats": {
            "total": len(rows),
            "avg_z_score": round(sum(z_vals) / len(z_vals), 2) if z_vals else 0.0,
            "inside_1s": inside_1s,
            "inside_1s_pct": round(inside_1s / len(z_vals) * 100.0, 1) if z_vals else 0.0,
            "overheated_1s": overheated,
            "oversold_1s": oversold,
        },
        "macro_regime": {
            "key": macro.get("regime", {}).get("current_regime", "GOLDILOCKS"),
            "label_ko": macro.get("regime", {}).get("playbook", {}).get("label_ko", ""),
            "us10y": macro.get("us10y_yield"),
        },
        "benchmarks": snapshot.get("benchmarks", []),
        "sigma_gex_confluences": snapshot.get("todays_cards", {}).get("sigma_gex_confluence", []),
        "value_oversold_picks": snapshot.get("todays_cards", {}).get("value_oversold", []),
        "falsification_alerts": snapshot.get("todays_cards", {}).get("falsification_alerts", []),
        "insider_cluster_buys": snapshot.get("todays_cards", {}).get("insider_cluster_buys", []),
    }

    briefing = _rule_based_market_briefing(facts)

    if os.getenv("GEMINI_API_KEY"):
        schema_hint = '{"headline": str, "summary_bullets": [str, str, str, str, str], "risk_note": str}'
        prompt = (
            "너는 TRUTHLINE(MACRO · FUNDAMENTALS · VALUATION | Set the Line.)의 수석 퀀트 에디터다. "
            "아래 확정된 정량 팩트 JSON만 근거로 한국어 장 마감 브리핑 JSON을 작성하라. "
            "과장된 형용사와 '판단됩니다' 반복을 피하고 핵심 수치 중심으로 간결하게 써라. "
            f"스키마: {schema_hint}.\n"
            + json.dumps(facts, ensure_ascii=False)
        )
        raw = _call_gemini_free(prompt, json_mode=True)
        if raw:
            try:
                parsed = json.loads(raw)
                if parsed.get("headline") and parsed.get("summary_bullets"):
                    briefing = {
                        "engine": os.getenv("GEMINI_MODEL", "gemini-flash-latest"),
                        "headline": parsed["headline"],
                        "summary_bullets": parsed["summary_bullets"][:5],
                        "risk_note": parsed.get("risk_note", briefing["risk_note"]),
                    }
            except Exception:
                pass

    payload = {
        "generated_at": utc_now_iso(),
        "facts": facts,
        "briefing": briefing,
    }
    save_json(BRIEFING_OUT_FILE, payload)
    print(f"[AI Briefing] Generated via {briefing['engine']} -> {BRIEFING_OUT_FILE}")

    tg_lines = [
        f"[TRUTHLINE // Set the Line.] {briefing['headline']}",
        "",
        *[f"- {b}" for b in briefing["summary_bullets"]],
    ]
    _push_telegram("\n".join(tg_lines))
    return payload
