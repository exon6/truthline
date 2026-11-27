"""
TRUTHLINE // 공통 유틸리티, Black-Scholes 옵션 수학, SEC Rate-Limiter
100% 무료 API 파이프라인 공통 모듈
"""

from __future__ import annotations

import json
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "data"
TICKERS_DIR = DATA_DIR / "tickers"
CACHE_DIR = ROOT / ".cache"

for _d in (DATA_DIR, TICKERS_DIR, CACHE_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def save_json(path: Path, payload: Any, indent: int | None = 2) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    if indent is None:
        text = json.dumps(payload, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    else:
        text = json.dumps(payload, indent=indent, ensure_ascii=False, allow_nan=False)
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


QUICK_SAMPLE_TICKERS = ("SPY", "QQQ", "SOXX", "BTC-USD", "NVDA", "AAPL", "MSFT", "AMZN")


def load_universe(limit: int | None = None, quick_sample: bool = False) -> list[dict[str, Any]]:
    items = load_json(CONFIG_DIR / "universe.json", [])
    if quick_sample and limit is None:
        by_tk = {it["ticker"]: it for it in items}
        picked = [by_tk[tk] for tk in QUICK_SAMPLE_TICKERS if tk in by_tk]
        if len(picked) < 8:
            seen = {it["ticker"] for it in picked}
            for it in items:
                if it["ticker"] not in seen:
                    picked.append(it)
                    seen.add(it["ticker"])
                if len(picked) >= 8:
                    break
        return picked
    return items[:limit] if limit else items


def safe_float(val: Any, default: float | None = None) -> float | None:
    try:
        if val is None:
            return default
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except Exception:
        return default


def safe_round(val: Any, ndigits: int = 2) -> float | None:
    f = safe_float(val)
    return round(f, ndigits) if f is not None else None


# ---------------------------------------------------------------------------
# Black-Scholes Option Math (Zero external scipy dependency)
# ---------------------------------------------------------------------------
_INV_SQRT_2PI = 1.0 / math.sqrt(2.0 * math.pi)


def norm_pdf(x: float) -> float:
    return _INV_SQRT_2PI * math.exp(-0.5 * x * x)


def norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def bs_d1_d2(spot: float, strike: float, t_years: float, r: float, iv: float) -> tuple[float, float] | None:
    if spot <= 0 or strike <= 0 or t_years <= 0 or iv <= 0:
        return None
    sqrt_t = math.sqrt(t_years)
    d1 = (math.log(spot / strike) + (r + 0.5 * iv * iv) * t_years) / (iv * sqrt_t)
    d2 = d1 - iv * sqrt_t
    return d1, d2


def bs_price(spot: float, strike: float, t_years: float, r: float, iv: float, option_type: str = "call") -> float:
    res = bs_d1_d2(spot, strike, t_years, r, iv)
    if res is None:
        return max(0.0, spot - strike) if option_type == "call" else max(0.0, strike - spot)
    d1, d2 = res
    disc = math.exp(-r * t_years)
    if option_type == "call":
        return spot * norm_cdf(d1) - strike * disc * norm_cdf(d2)
    return strike * disc * norm_cdf(-d2) - spot * norm_cdf(-d1)


def bs_gamma(spot: float, strike: float, t_years: float, r: float, iv: float) -> float:
    res = bs_d1_d2(spot, strike, t_years, r, iv)
    if res is None:
        return 0.0
    d1, _ = res
    denom = spot * iv * math.sqrt(t_years)
    if denom <= 1e-12:
        return 0.0
    return norm_pdf(d1) / denom


def bs_implied_vol(
    market_price: float,
    spot: float,
    strike: float,
    t_years: float,
    r: float = 0.0425,
    option_type: str = "call",
) -> float | None:
    """Bisection + Newton hybrid IV solver for options missing exchange IV."""
    if market_price <= 0 or spot <= 0 or strike <= 0 or t_years <= 0:
        return None
    intrinsic = max(0.0, spot - strike) if option_type == "call" else max(0.0, strike - spot)
    if market_price <= intrinsic + 1e-6:
        return None

    low, high = 0.01, 4.0
    for _ in range(45):
        mid = 0.5 * (low + high)
        est = bs_price(spot, strike, t_years, r, mid, option_type)
        if abs(est - market_price) < 1e-4:
            return mid
        if est > market_price:
            high = mid
        else:
            low = mid
    return 0.5 * (low + high)


# ---------------------------------------------------------------------------
# Rate-limited SEC EDGAR & General HTTP Session
# ---------------------------------------------------------------------------
class RateLimitedSession:
    def __init__(self, user_agent: str | None = None, min_interval: float = 0.14, retries: int = 2):
        self.session = requests.Session()
        headers = {"Accept-Encoding": "gzip, deflate"}
        if user_agent:
            headers["User-Agent"] = user_agent
        self.session.headers.update(headers)
        self.min_interval = min_interval
        self.retries = max(0, retries)
        self._last_ts = 0.0

    def get(self, url: str, timeout: int = 20, **kwargs: Any) -> requests.Response:
        last_exc: Exception | None = None
        for attempt in range(self.retries + 1):
            elapsed = time.monotonic() - self._last_ts
            if elapsed < self.min_interval:
                time.sleep(self.min_interval - elapsed)
            self._last_ts = time.monotonic()
            try:
                resp = self.session.get(url, timeout=timeout, **kwargs)
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < self.retries:
                    time.sleep(0.6 * (attempt + 1))
                    continue
                return resp
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < self.retries:
                    time.sleep(0.6 * (attempt + 1))
                    continue
                raise
        assert last_exc is not None
        raise last_exc


def get_sec_session() -> RateLimitedSession:
    """SEC requires a descriptive User-Agent with contact email (free, no key)."""
    ua = os.getenv("SEC_USER_AGENT", "TRUTHLINE-Research-JM truthline.research@example.com")
    return RateLimitedSession(user_agent=ua, min_interval=0.15, retries=2)


def get_web_session() -> RateLimitedSession:
    ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    return RateLimitedSession(user_agent=ua, min_interval=0.25, retries=2)


def get_fred_session() -> RateLimitedSession:
    """FRED public fredgraph.csv responds cleanly to standard python-requests UA (browser UA gets tarpitted)."""
    return RateLimitedSession(user_agent=None, min_interval=0.15, retries=2)


def load_sec_ticker_to_cik_map(sec_sess: RateLimitedSession | None = None, force_refresh: bool = False) -> dict[str, str]:
    """
    SEC 공식 무료 매핑 파일(company_tickers.json)을 내려받아
    TICKER -> 10자리 0-padded CIK 딕셔너리로 캐시 반환.
    """
    cache_file = CACHE_DIR / "sec_company_tickers.json"
    if not force_refresh and cache_file.exists():
        cached = load_json(cache_file, {})
        if isinstance(cached, dict) and len(cached) > 1000:
            return cached

    sess = sec_sess or get_sec_session()
    mapping: dict[str, str] = {}
    try:
        r = sess.get("https://www.sec.gov/files/company_tickers.json", timeout=20)
        if r.status_code == 200:
            raw = r.json()
            for entry in raw.values():
                tk = str(entry.get("ticker", "")).strip().upper()
                cik_val = entry.get("cik_str")
                if tk and cik_val is not None:
                    cik_pad = str(int(cik_val)).zfill(10)
                    mapping[tk] = cik_pad
                    if "-" in tk:
                        mapping[tk.replace("-", ".")] = cik_pad
                    if "." in tk:
                        mapping[tk.replace(".", "-")] = cik_pad
            if mapping:
                save_json(cache_file, mapping, indent=None)
    except Exception as exc:
        print(f"  [WARN] SEC company_tickers.json fetch failed: {exc}")
    return mapping


def resolve_cik(ticker: str, preset_cik: str | None, sec_map: dict[str, str]) -> str | None:
    if preset_cik:
        return str(preset_cik).zfill(10)
    t = ticker.strip().upper()
    return sec_map.get(t) or sec_map.get(t.replace("-", ".")) or sec_map.get(t.replace(".", "-"))
