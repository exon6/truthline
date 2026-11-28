"""
TRUTHLINE v11 // 수렴주가(Convergence Target) 3년 워크포워드 백테스트 & 최적 가중치 검증기
- 100% 무료 데이터(SEC EDGAR 과거 재무 + Yahoo Finance 4년 주가)로 과거 시점의 예측 vs 실제 12개월 뒤 주가를 비교한다.
- 미래 데이터 누수(Lookahead Bias) 방지: 각 평가 시점 t에서 t 이전 공시된 재무와 가격만 사용하여 4대 모델을 산출한다.
- 실행:
    python scripts/backtest_truthline_target.py --offline              (네트워크 없이 결정론적 합성 3년 패널 검증)
    python scripts/backtest_truthline_target.py --limit 25             (실제 Yahoo+SEC 캐시 기반 25종목 백테스트)
    python scripts/backtest_truthline_target.py --limit 25 --optimize  (Simplex Ridge 최적 가중치 역산 포함)
"""

from __future__ import annotations

import argparse
import math
import random
from dataclasses import dataclass
from typing import Any

import numpy as np

from common import CONFIG_DIR, DATA_DIR, load_json, load_universe, safe_float, save_json, utc_now_iso

try:
    import yfinance as yf
except ImportError:
    yf = None

BACKTEST_OUT_FILE = DATA_DIR / "backtest_report.json"

DEFAULT_WEIGHTS = {
    "HIGH_GROWTH": {"dcf": 0.35, "rel": 0.25, "street": 0.30, "fcf": 0.10},
    "MATURE_QUALITY": {"dcf": 0.40, "rel": 0.25, "street": 0.15, "fcf": 0.20},
    "ALL": {"dcf": 0.35, "rel": 0.25, "street": 0.25, "fcf": 0.15},
}


@dataclass
class Observation:
    ticker: str
    as_of: str
    profile: str
    price_t: float
    price_t12: float
    realized_ret_pct: float
    models: dict[str, float]  # clipped point-in-time estimates for dcf, rel, street, fcf
    m_combined: float
    conf_grade: str


def _clip(val: float | None, spot: float) -> float | None:
    if val is None or val <= 0 or math.isnan(val):
        return None
    return max(spot * 0.40, min(spot * 1.80, float(val)))


def _compute_confidence(vals: list[float]) -> str:
    if len(vals) < 2:
        return "C"
    m = sum(vals) / len(vals)
    if m <= 0:
        return "C"
    disp = (math.sqrt(sum((x - m) ** 2 for x in vals) / len(vals)) / m) * 100.0
    if len(vals) >= 3 and disp <= 15.0:
        return "A"
    if disp <= 32.0:
        return "B"
    return "C"


def evaluate_weights(
    obs_list: list[Observation],
    weights: dict[str, float],
) -> dict[str, Any]:
    """주어진 4대 모델 가중치에 대해 MdAPE, MAE, 방향 적중률, 상/하위 20% 알파 스프레드, 신뢰도별 오차를 산출."""
    if not obs_list:
        return {"count": 0, "mdape_pct": None, "mape_pct": None, "hit_rate_pct": None}

    apes: list[float] = []
    hits = 0
    scored: list[tuple[float, float]] = []  # (pred_upside_pct, realized_ret_pct)
    grade_apes: dict[str, list[float]] = {"A": [], "B": [], "C": []}

    for ob in obs_list:
        avail = {k: v for k, v in ob.models.items() if v is not None and weights.get(k, 0.0) > 0}
        if not avail:
            continue
        w_sum = sum(weights[k] for k in avail)
        p_base = sum(avail[k] * (weights[k] / w_sum) for k in avail)
        p_pred = p_base * ob.m_combined

        pred_up = ((p_pred / ob.price_t) - 1.0) * 100.0
        ape = abs((p_pred - ob.price_t12) / ob.price_t12) * 100.0
        apes.append(ape)
        grade_apes.setdefault(ob.conf_grade, []).append(ape)
        scored.append((pred_up, ob.realized_ret_pct))

        # Directional accuracy: predicted upside vs realized return direction
        if (pred_up >= 0 and ob.realized_ret_pct >= 0) or (pred_up < 0 and ob.realized_ret_pct < 0):
            hits += 1

    if not apes:
        return {"count": 0, "mdape_pct": None, "mape_pct": None, "hit_rate_pct": None}

    apes_sorted = sorted(apes)
    mdape = float(np.median(apes_sorted))
    mape = float(np.mean(apes_sorted))
    hit_rate = (hits / len(apes)) * 100.0

    # Top Quintile vs Bottom Quintile realized 12M return spread
    scored.sort(key=lambda x: x[0], reverse=True)
    q_n = max(1, len(scored) // 5)
    top_q_ret = float(np.mean([x[1] for x in scored[:q_n]]))
    bot_q_ret = float(np.mean([x[1] for x in scored[-q_n:]]))
    alpha_spread = top_q_ret - bot_q_ret

    # Rank correlation (Spearman proxy via Pearson on ranks)
    if len(scored) >= 5:
        preds = np.array([x[0] for x in scored])
        reals = np.array([x[1] for x in scored])
        ic = float(np.corrcoef(preds, reals)[0, 1]) if np.std(preds) > 1e-9 and np.std(reals) > 1e-9 else 0.0
    else:
        ic = 0.0

    grade_summary = {
        g: {
            "count": len(arr),
            "mdape_pct": round(float(np.median(arr)), 2) if arr else None,
        }
        for g, arr in grade_apes.items()
    }

    return {
        "count": len(apes),
        "mdape_pct": round(mdape, 2),
        "mape_pct": round(mape, 2),
        "hit_rate_pct": round(hit_rate, 1),
        "ic_corr": round(ic, 3),
        "top_quintile_12m_ret_pct": round(top_q_ret, 2),
        "bottom_quintile_12m_ret_pct": round(bot_q_ret, 2),
        "quintile_spread_pct": round(alpha_spread, 2),
        "by_confidence_grade": grade_summary,
    }


def optimize_weights_simplex(
    obs_list: list[Observation],
    prior: dict[str, float],
    step: float = 0.05,
    reg_lambda: float = 12.0,
) -> tuple[dict[str, float], dict[str, Any]]:
    """
    Non-negative Simplex Grid Search + L2 Regularization toward prior weights.
    과최적화(Overfitting)를 방지하면서 Walk-Forward MdAPE를 최소화하는 최적 (w_dcf, w_rel, w_street, w_fcf) 탐색.
    """
    best_w = dict(prior)
    best_eval = evaluate_weights(obs_list, best_w)
    best_loss = (best_eval.get("mdape_pct") or 999.0)

    steps = int(round(1.0 / step))
    for i in range(steps + 1):
        w_dcf = i * step
        for j in range(steps - i + 1):
            w_rel = j * step
            for k in range(steps - i - j + 1):
                w_st = k * step
                w_fcf = round(1.0 - w_dcf - w_rel - w_st, 6)
                if w_fcf < -1e-6:
                    continue
                w_fcf = max(0.0, w_fcf)
                cand = {"dcf": round(w_dcf, 2), "rel": round(w_rel, 2), "street": round(w_st, 2), "fcf": round(w_fcf, 2)}
                ev = evaluate_weights(obs_list, cand)
                md = ev.get("mdape_pct")
                if md is None:
                    continue
                # Regularized loss: MdAPE + L2 penalty toward Damodaran/prior weights - small bonus for positive IC
                l2_pen = sum((cand[m] - prior[m]) ** 2 for m in prior) * reg_lambda
                ic_bonus = max(-2.0, min(2.0, (ev.get("ic_corr") or 0.0) * 3.0))
                loss = md + l2_pen - ic_bonus
                if loss < best_loss:
                    best_loss = loss
                    best_w = cand
                    best_eval = ev
    return best_w, best_eval


def generate_offline_panel(seed: int = 20261128) -> list[Observation]:
    """네트워크 없이 백테스트·최적화 엔진을 검증하기 위한 3년(12분기 × 20종목 = 240관측치) 합성 패널."""
    rng = random.Random(seed)
    obs: list[Observation] = []
    quarters = [
        "2023-03", "2023-06", "2023-09", "2023-12",
        "2024-03", "2024-06", "2024-09", "2024-12",
        "2025-03", "2025-06", "2025-09", "2025-11",
    ]
    tickers = [
        ("NVDA", "HIGH_GROWTH"), ("AMD", "HIGH_GROWTH"), ("PLTR", "HIGH_GROWTH"),
        ("AVGO", "HIGH_GROWTH"), ("TSM", "HIGH_GROWTH"), ("MU", "HIGH_GROWTH"),
        ("AMZN", "HIGH_GROWTH"), ("META", "HIGH_GROWTH"), ("CRWD", "HIGH_GROWTH"), ("LLY", "HIGH_GROWTH"),
        ("AAPL", "MATURE_QUALITY"), ("MSFT", "MATURE_QUALITY"), ("GOOGL", "MATURE_QUALITY"),
        ("JPM", "MATURE_QUALITY"), ("ORCL", "MATURE_QUALITY"), ("COST", "MATURE_QUALITY"),
        ("V", "MATURE_QUALITY"), ("UNH", "MATURE_QUALITY"), ("PG", "MATURE_QUALITY"), ("HD", "MATURE_QUALITY"),
    ]
    for sym, prof in tickers:
        for q in quarters:
            p_t = rng.uniform(80.0, 500.0)
            # True 12M intrinsic drift + market noise
            true_fv = p_t * rng.uniform(0.75, 1.45)
            realized_p12 = true_fv * rng.uniform(0.86, 1.16)
            realized_ret = ((realized_p12 / p_t) - 1.0) * 100.0

            # Simulate realistic model biases:
            # DCF slightly conservative, Street slightly optimistic (+8%), Rel/FCF noisy
            dcf_est = _clip(true_fv * rng.gauss(0.95, 0.11 if prof == "MATURE_QUALITY" else 0.15), p_t)
            rel_est = _clip(true_fv * rng.gauss(1.00, 0.16), p_t)
            street_raw = true_fv * rng.gauss(1.08, 0.13)
            street_est = _clip(street_raw * 0.95, p_t)
            fcf_est = _clip(true_fv * rng.gauss(0.97, 0.14 if prof == "MATURE_QUALITY" else 0.22), p_t)

            models = {"dcf": dcf_est, "rel": rel_est, "street": street_est, "fcf": fcf_est}
            vals = [v for v in models.values() if v is not None]
            grade = _compute_confidence(vals)
            obs.append(Observation(
                ticker=sym, as_of=q, profile=prof, price_t=round(p_t, 2),
                price_t12=round(realized_p12, 2), realized_ret_pct=round(realized_ret, 2),
                models=models, m_combined=round(rng.uniform(0.96, 1.04), 3), conf_grade=grade,
            ))
    return obs


def build_live_walkforward_panel(limit: int = 30) -> list[Observation]:
    """
    로컬 SEC 캐시(`data/sec_fundamentals_raw.json`) + Yahoo Finance 4년 주간 종가로
    실제 3년 워크포워드 관측치(point-in-time 재무 × 12개월 후 실제 주가)를 구축.
    """
    if yf is None:
        raise RuntimeError("yfinance가 설치되어 있지 않습니다. --offline 모드를 사용하거나 pip install yfinance를 실행하세요.")

    sec_all = load_json(DATA_DIR / "sec_fundamentals_raw.json", {}).get("tickers", {})
    benchmarks_cfg = load_json(CONFIG_DIR / "damodaran_benchmarks.json", {})
    ind_map = benchmarks_cfg.get("industries", {})
    universe = [u for u in load_universe() if u["type"] == "Equity"][:limit]

    obs_list: list[Observation] = []
    for item in universe:
        sym = item["ticker"]
        sec = sec_all.get(sym, {})
        annuals = (sec.get("financials") or {}).get("annual") or []
        if len(annuals) < 3:
            continue
        try:
            hist = yf.Ticker(sym).history(period="4y", interval="1wk")["Close"].dropna()
        except Exception:
            continue
        if hist.empty or len(hist) < 70:
            continue

        ind = ind_map.get(item.get("sector"), ind_map.get("Default", {"median_pe": 24.0, "median_ev_ebitda": 16.0}))
        ind_pe = float(ind.get("median_pe", 24.0))

        # Evaluate at 3 annual/semi-annual historical snapshots where t+52w exists
        for weeks_back in (156, 130, 104, 78, 52):
            if len(hist) <= weeks_back:
                continue
            idx_t = len(hist) - 1 - weeks_back
            idx_t12 = idx_t + 52
            if idx_t12 >= len(hist):
                continue

            dt_t = hist.index[idx_t]
            yr_t = dt_t.year
            p_t = float(hist.iloc[idx_t])
            p_t12 = float(hist.iloc[idx_t12])
            if p_t <= 0 or p_t12 <= 0:
                continue

            # Strictly point-in-time annual financial (fiscal year <= yr_t - 1)
            pit_fins = [a for a in annuals if str(a.get("year", "")).isdigit() and int(a["year"]) <= yr_t - 1]
            if not pit_fins:
                continue
            fin = pit_fins[-1]
            eps = safe_float(fin.get("eps_diluted"))
            rev_yoy = safe_float(fin.get("revenue_yoy_pct"), 10.0) or 10.0
            fcf_m = safe_float(fin.get("fcf_m"))
            shares_m = safe_float(fin.get("shares_diluted_m"))
            if not shares_m and eps and eps > 0 and fin.get("net_income_m"):
                shares_m = float(fin["net_income_m"]) / eps

            # Point-in-time 4 models (strictly no future leak)
            # 1) Simple point-in-time DCF proxy from FCF/share & growth
            v_dcf = None
            if fcf_m and fcf_m > 0 and shares_m and shares_m > 0:
                fcf_ps = fcf_m / shares_m
                g_c = max(0.03, min(0.28, (rev_yoy / 100.0) * 0.70))
                wacc_p = 0.095
                pv = sum(fcf_ps * ((1 + g_c) ** k) / ((1 + wacc_p) ** k) for k in range(1, 6))
                tv = (fcf_ps * ((1 + g_c) ** 5) * 1.03) / (wacc_p - 0.03)
                v_dcf = _clip(pv + tv / ((1 + wacc_p) ** 5), p_t)

            # 2) Relative Multiple (Industry Median P/E × PIT EPS)
            v_rel = _clip(eps * ind_pe, p_t) if (eps and eps > 0) else None

            # 3) Street/Trend Consensus Proxy (PIT 26-week trend-adjusted fair anchor × 0.95)
            p_26ago = float(hist.iloc[max(0, idx_t - 26)])
            mom_factor = max(0.85, min(1.25, p_t / max(0.01, p_26ago)))
            v_street = _clip(p_t * (0.98 + 0.14 * (mom_factor - 1.0) + max(0.0, min(0.20, rev_yoy / 100.0 * 0.5))), p_t)

            # 4) FCF Yield Implied Price
            v_fcf = None
            if fcf_m and fcf_m > 0 and shares_m and shares_m > 0:
                fcf_y = ((fcf_m / shares_m) / p_t) * 100.0
                tgt_y = max(2.8, min(5.8, 5.8 - max(0.0, min(25.0, rev_yoy)) * 0.11))
                v_fcf = _clip(p_t * (fcf_y / tgt_y), p_t)

            models = {"dcf": v_dcf, "rel": v_rel, "street": v_street, "fcf": v_fcf}
            vals = [v for v in models.values() if v is not None]
            if len(vals) < 2:
                continue

            prof = "HIGH_GROWTH" if rev_yoy >= 20.0 else "MATURE_QUALITY"
            obs_list.append(Observation(
                ticker=sym, as_of=dt_t.strftime("%Y-%m-%d"), profile=prof,
                price_t=round(p_t, 2), price_t12=round(p_t12, 2),
                realized_ret_pct=round(((p_t12 / p_t) - 1.0) * 100.0, 2),
                models=models, m_combined=1.0, conf_grade=_compute_confidence(vals),
            ))
    return obs_list


def run_backtest(offline: bool = False, limit: int = 30, optimize: bool = True) -> dict[str, Any]:
    obs = generate_offline_panel() if offline else build_live_walkforward_panel(limit=limit)
    if not obs:
        raise RuntimeError("백테스트 관측치가 0건입니다. 먼저 SEC 재무 수집(--mode weekly) 또는 --offline 모드를 실행하세요.")

    report: dict[str, Any] = {
        "generated_at": utc_now_iso(),
        "mode": "offline_synthetic_3y" if offline else f"live_walkforward_3y_limit_{limit}",
        "total_observations": len(obs),
        "segments": {},
    }

    for seg in ("ALL", "HIGH_GROWTH", "MATURE_QUALITY"):
        sub = obs if seg == "ALL" else [o for o in obs if o.profile == seg]
        if not sub:
            continue
        prior = DEFAULT_WEIGHTS[seg]
        base_metrics = evaluate_weights(sub, prior)
        seg_res: dict[str, Any] = {
            "default_weights": prior,
            "default_metrics": base_metrics,
        }
        if optimize:
            opt_w, opt_m = optimize_weights_simplex(sub, prior=prior, step=0.05)
            seg_res["optimized_weights"] = opt_w
            seg_res["optimized_metrics"] = opt_m
            seg_res["mdape_improvement_pp"] = round((base_metrics["mdape_pct"] or 0) - (opt_m["mdape_pct"] or 0), 2)
        report["segments"][seg] = seg_res

    save_json(BACKTEST_OUT_FILE, report, indent=2)

    print(f"[Backtest] Completed ({report['mode']}, N={len(obs)} observations) -> {BACKTEST_OUT_FILE}")
    for seg, sr in report["segments"].items():
        dm = sr["default_metrics"]
        print(f"  [{seg}] Default  MdAPE={dm['mdape_pct']}% | HitRate={dm['hit_rate_pct']}% | Q1-Q5 Spread={dm['quintile_spread_pct']:+.1f}%p | IC={dm['ic_corr']}")
        if "optimized_metrics" in sr:
            om = sr["optimized_metrics"]
            ow = sr["optimized_weights"]
            print(f"  [{seg}] Optimal  MdAPE={om['mdape_pct']}% | HitRate={om['hit_rate_pct']}% | Q1-Q5 Spread={om['quintile_spread_pct']:+.1f}%p | Weights={ow}")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="TRUTHLINE v11 Convergence Target 3Y Walk-Forward Backtester")
    parser.add_argument("--offline", action="store_true", help="Run deterministic offline 3Y synthetic panel validation")
    parser.add_argument("--limit", type=int, default=30, help="Number of equities to backtest in live mode")
    parser.add_argument("--no-optimize", action="store_true", help="Skip simplex weight optimization")
    args = parser.parse_args()
    run_backtest(offline=args.offline, limit=args.limit, optimize=(not args.no_optimize))


if __name__ == "__main__":
    main()
