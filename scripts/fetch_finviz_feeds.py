"""
TRUTHLINE v15.18 // Finviz Phase 3 경량 통합 피드 수집기 (100% 무료 API)
생성 파일:
  1) data/futures_macro.json  — 선물(ES/NQ)·원자재(금/유가/구리)·환율(USD/KRW, USD/JPY, DXY)·국채(10Y)·크립토(BTC/ETH)
  2) data/news_feed.json      — 무료 RSS(Yahoo Finance / CNBC / MarketWatch) 뉴스 + 139종목 자동 티커 태깅
  3) data/insider_feed.json   — 기존 data/sec_fundamentals_raw.json에서 전 종목 Form 4 통합 최신 거래 집계 (추가 API 0건)
"""

from __future__ import annotations

import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def save_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


def fetch_futures_forex_crypto() -> dict[str, Any]:
    """yfinance로 글로벌 선물·원자재·환율·금리·크립토 12종 시세 및 20일 스파크라인 수집."""
    specs = [
        ("지수 선물", "ES=F", "S&P 500 선물", "$"),
        ("지수 선물", "NQ=F", "나스닥 100 선물", "$"),
        ("원자재", "GC=F", "금 선물 (Gold)", "$"),
        ("원자재", "CL=F", "WTI 원유", "$"),
        ("원자재", "HG=F", "구리 (Copper)", "$"),
        ("원자재", "NG=F", "천연가스", "$"),
        ("환율", "KRW=X", "USD / KRW", "₩"),
        ("환율", "JPY=X", "USD / JPY", "¥"),
        ("달러", "DX-Y.NYB", "달러 인덱스 (DXY)", ""),
        ("금리", "^TNX", "미국채 10년물 (%)", ""),
        ("크립토", "BTC-USD", "비트코인 (BTC)", "$"),
        ("크립토", "ETH-USD", "이더리움 (ETH)", "$"),
    ]
    assets = []
    try:
        import yfinance as yf
    except Exception as exc:
        print(f"[Finviz Feeds] yfinance not installed: {exc}")
        return {"generated_at": utc_now_iso(), "assets": []}

    symbols = [s[1] for s in specs]
    try:
        df = yf.download(symbols, period="1mo", interval="1d", group_by="ticker", progress=False, threads=True)
    except Exception as exc:
        print(f"[Finviz Feeds] yf.download error: {exc}")
        df = None

    for grp, sym, name, pfx in specs:
        try:
            closes = []
            if df is not None and sym in df:
                col = df[sym]["Close"].dropna()
                closes = [float(x) for x in col.tolist() if x == x]
            if len(closes) < 2:
                hist = yf.Ticker(sym).history(period="1mo")
                if hist is not None and not hist.empty and "Close" in hist:
                    closes = [float(x) for x in hist["Close"].dropna().tolist()]
            if not closes:
                continue
            last_px = closes[-1]
            prev_px = closes[-2] if len(closes) >= 2 else last_px
            chg_pct = ((last_px / prev_px) - 1.0) * 100.0 if prev_px > 0 else 0.0
            if sym == "^TNX":
                # Yahoo ^TNX is already in % (e.g. 4.35)
                disp_px = f"{last_px:.2f}%"
            elif pfx == "₩":
                disp_px = f"₩{last_px:,.1f}"
            elif pfx == "¥":
                disp_px = f"¥{last_px:,.2f}"
            elif pfx == "$":
                disp_px = f"${last_px:,.0f}" if last_px >= 1000 else f"${last_px:,.2f}"
            else:
                disp_px = f"{last_px:,.2f}"

            assets.append({
                "group": grp,
                "symbol": sym.replace("=F", "").replace("=X", "").replace("-USD", "").replace("DX-Y.NYB", "DXY").replace("^TNX", "US10Y"),
                "raw_symbol": sym,
                "name": name,
                "price": disp_px,
                "price_num": round(last_px, 4),
                "change_pct": round(chg_pct, 2),
                "spark": [round(x, 4) for x in closes[-20:]],
            })
        except Exception as exc:
            print(f"  [WARN] futures skip {sym}: {exc}")

    payload = {"generated_at": utc_now_iso(), "count": len(assets), "assets": assets}
    save_json(DATA_DIR / "futures_macro.json", payload)
    print(f"[Finviz Feeds] Saved {len(assets)} global futures/forex/crypto assets.")
    return payload


def fetch_rss_news() -> dict[str, Any]:
    """무료 금융 RSS 피드 수집 + 보유 유니버스 티커 자동 매칭."""
    snap_path = DATA_DIR / "market_snapshot.json"
    known_tickers: set[str] = set()
    if snap_path.exists():
        try:
            snap = json.loads(snap_path.read_text(encoding="utf-8"))
            known_tickers = {t["ticker"] for t in snap.get("tickers", []) if t.get("ticker")}
        except Exception:
            pass

    rss_sources = [
        ("CNBC Markets", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664"),
        ("CNBC Tech", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910"),
        ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex"),
        ("MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
    ]
    items: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    token_re = re.compile(r"\b([A-Z]{2,5})\b")
    stop_words = {"THE", "AND", "FOR", "WITH", "FROM", "THAT", "THIS", "WILL", "HAVE", "ARE", "HAS", "NOT", "BUT", "YOU", "ALL", "CAN", "HER", "WAS", "ONE", "OUR", "OUT", "DAY", "GET", "CEO", "CFO", "IPO", "SEC", "FED", "GDP", "CPI", "USA", "USD", "ETF", "NEW", "NOW", "TOP", "BIG", "LOW", "HIGH", "BUY", "SELL", "HOLD", "AI"}

    for src_name, url in rss_sources:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TRUTHLINE-Research/1.0"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                xml_bytes = resp.read()
            root = ET.fromstring(xml_bytes)
            for el in root.findall(".//item")[:20]:
                title = (el.findtext("title") or "").strip()
                link = (el.findtext("link") or "").strip()
                pub = (el.findtext("pubDate") or "").strip()[:16]
                if not title or not link or title in seen_titles:
                    continue
                seen_titles.add(title)
                matched = []
                if known_tickers:
                    for tok in token_re.findall(title):
                        if tok in known_tickers and tok not in stop_words and tok not in matched:
                            matched.append(tok)
                items.append({
                    "source": src_name,
                    "title": title,
                    "url": link,
                    "published": pub,
                    "tickers": matched[:5],
                })
        except Exception as exc:
            print(f"  [WARN] RSS skipped ({src_name}): {exc}")

    payload = {"generated_at": utc_now_iso(), "count": len(items), "items": items[:60]}
    save_json(DATA_DIR / "news_feed.json", payload)
    print(f"[Finviz Feeds] Saved {len(payload['items'])} RSS news items.")
    return payload


def build_aggregated_insider_feed() -> dict[str, Any]:
    """기존 sec_fundamentals_raw.json의 Form 4 거래를 전 종목 통합 피드로 집계 (추가 API 0건)."""
    raw_path = DATA_DIR / "sec_fundamentals_raw.json"
    txns: list[dict[str, Any]] = []
    if raw_path.exists():
        try:
            raw = json.loads(raw_path.read_text(encoding="utf-8"))
            for sym, block in (raw.get("tickers") or {}).items():
                for tx in ((block.get("insiders") or {}).get("transactions") or []):
                    txns.append({
                        "ticker": sym,
                        "date": tx.get("date", ""),
                        "insider": tx.get("insider", "Unknown"),
                        "role": tx.get("role", ""),
                        "action": tx.get("action", ""),
                        "shares": tx.get("shares", 0),
                        "price": tx.get("price", 0),
                        "value_usd": tx.get("value_usd", 0),
                    })
        except Exception as exc:
            print(f"  [WARN] insider aggregate failed: {exc}")

    txns.sort(key=lambda x: (x.get("date", ""), abs(float(x.get("value_usd") or 0))), reverse=True)
    payload = {"generated_at": utc_now_iso(), "count": len(txns), "transactions": txns[:120]}
    save_json(DATA_DIR / "insider_feed.json", payload)
    print(f"[Finviz Feeds] Aggregated {len(payload['transactions'])} Form 4 transactions.")
    return payload


if __name__ == "__main__":
    fetch_futures_forex_crypto()
    fetch_rss_news()
    build_aggregated_insider_feed()
