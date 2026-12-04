#!/usr/bin/env python3
"""
TRUTHLINE v16.3 Static SEO Prerender Generator (Zero-Dependency Stdlib Only)

Generates per-ticker static landing pages at `<out>/s/<TICKER>/index.html`
for the Top 100 tickers (all AI Deep Research tickers + largest market-cap tickers),
plus an expanded `<out>/sitemap.xml` and `<out>/data/seo_tickers.json`.

Why:
- GitHub Pages SPAs using `#quote/NVDA/summary` cannot be individually indexed by
  Google/Naver crawlers or produce stock-specific KakaoTalk/X OpenGraph previews.
- Serving lightweight static HTML at `/truthline/s/NVDA/` gives crawlers and social
  link scrapers rich Korean/English metadata & real live stats while immediately
  redirecting human browsers to `../../#quote/NVDA/summary`.
"""
from __future__ import annotations

import argparse
import html
import json
from pathlib import Path
from urllib.parse import quote

BASE_URL = "https://exon6.github.io/truthline"
OG_IMAGE = f"{BASE_URL}/assets/png/truthline-og-1200x630.png"

KO_NAMES: dict[str, str] = {
    "NVDA": "엔비디아",
    "AAPL": "애플",
    "MSFT": "마이크로소프트",
    "AMZN": "아마존",
    "GOOGL": "알파벳(구글)",
    "GOOG": "알파벳 C",
    "META": "메타",
    "TSLA": "테슬라",
    "AVGO": "브로드컴",
    "TSM": "TSMC",
    "BRK-B": "버크셔 해서웨이",
    "LLY": "일라이 릴리",
    "WMT": "월마트",
    "JPM": "JP모건",
    "V": "비자",
    "MA": "마스터카드",
    "XOM": "엑슨모빌",
    "UNH": "유나이티드헬스",
    "ORCL": "오라클",
    "COST": "코스트코",
    "HD": "홈디포",
    "PG": "프록터앤드갬블",
    "NFLX": "넷플릭스",
    "JNJ": "존슨앤드존슨",
    "BAC": "뱅크오브아메리카",
    "ABBV": "애브비",
    "CRM": "세일즈포스",
    "CVX": "셰브론",
    "KO": "코카콜라",
    "MRK": "머크",
    "AMD": "AMD",
    "MU": "마이크론",
    "PLTR": "팔란티어",
    "COIN": "코인베이스",
    "MSTR": "스트래티지",
    "INTC": "인텔",
    "QCOM": "퀄컴",
    "TXN": "텍사스 인스트루먼트",
    "AMAT": "어플라이드 머티어리얼즈",
    "LRCX": "램리서치",
    "KLAC": "KLA",
    "ASML": "ASML",
    "ARM": "ARM",
    "ANET": "아리스타 네트웍스",
    "NOW": "서비스나우",
    "PANW": "팔로알토 네트웍스",
    "CRWD": "크라우드스트라이크",
    "UBER": "우버",
    "ABNB": "에어비앤비",
    "APP": "앱러빈",
    "SOFI": "소파이",
    "IONQ": "아이온큐",
    "SMR": "뉴스케일파워",
    "VRT": "버티브",
    "VST": "비스트라",
    "CEG": "컨스텔레이션 에너지",
    "GEV": "GE 버노바",
    "IBM": "IBM",
    "GS": "골드만삭스",
    "MS": "모건스탠리",
    "BLK": "블랙록",
    "CAT": "캐터필러",
    "GE": "GE 에어로스페이스",
    "RTX": "RTX",
    "LMT": "록히드마틴",
    "BA": "보잉",
    "DIS": "디즈니",
    "NKE": "나이키",
    "SBUX": "스타벅스",
    "MCD": "맥도날드",
    "PEP": "펩시코",
    "PM": "필립모리스",
    "TMUS": "티모바일",
    "VZ": "버라이즌",
    "T": "AT&T",
    "NEE": "넥스트에라 에너지",
    "BTC-USD": "비트코인",
    "SPY": "S&P 500 ETF (SPY)",
    "QQQ": "나스닥 100 ETF (QQQ)",
}


def fmt_px(v: object) -> str:
    try:
        n = float(v)  # type: ignore[arg-type]
        return f"${n:,.2f}"
    except (TypeError, ValueError):
        return "—"


def fmt_pct(v: object) -> str:
    try:
        n = float(v)  # type: ignore[arg-type]
        return f"{'+' if n >= 0 else ''}{n:.2f}%"
    except (TypeError, ValueError):
        return "—"


def fmt_mcap(m: object) -> str:
    try:
        n = float(m)  # type: ignore[arg-type]
        if n >= 1_000_000:
            return f"${n / 1_000_000:.2f}T"
        if n >= 1_000:
            return f"${n / 1_000:.1f}B"
        return f"${n:.0f}M"
    except (TypeError, ValueError):
        return "—"


def select_top_tickers(tickers: list[dict], limit: int) -> list[dict]:
    deep = [t for t in tickers if t.get("has_deep_research")]
    deep_syms = {str(t.get("ticker", "")).upper() for t in deep}
    rest = [t for t in tickers if str(t.get("ticker", "")).upper() not in deep_syms]
    rest.sort(key=lambda t: float(t.get("market_cap_m") or 0), reverse=True)
    deep.sort(key=lambda t: float(t.get("market_cap_m") or 0), reverse=True)
    return (deep + rest)[:limit]


def build_ticker_html(row: dict, as_of_date: str) -> str:
    sym = str(row.get("ticker") or "").upper()
    name = str(row.get("name") or sym)
    ko = KO_NAMES.get(sym, "")
    disp = f"{ko} ({sym})" if ko else f"{name} ({sym})"
    sector = str(row.get("sector") or "US Equity")
    px = fmt_px(row.get("price"))
    chg = fmt_pct(row.get("change_pct"))
    mcap = fmt_mcap(row.get("market_cap_m"))
    tgt = fmt_px(row.get("target_mean")) if row.get("target_mean") else "—"
    tl_tgt = fmt_px(row.get("truthline_target")) if row.get("truthline_target") else "—"
    sf = f"{float(row['short_float_pct']):.2f}%" if row.get("short_float_pct") is not None else "—"
    next_e = str(row.get("next_earnings_date") or "—")
    sig_lbl = str(row.get("tl_state_label") or "분석 중")
    deep_tag = " · AI 교차분석 심층 리서치 포함" if row.get("has_deep_research") else ""

    title = f"{disp} 주가 {px} ({chg}) · 적정주가·듀얼 앵커·속보 | TRUTHLINE"
    desc = (
        f"{disp} 현재가 {px} ({chg}), 시가총액 {mcap}, 월가 목표가 {tgt}, "
        f"TRUTHLINE 수렴주가 {tl_tgt}, 공매도 비율 {sf}, 차기 실적일 {next_e}{deep_tag}. "
        f"실시간 TradingView 차트·듀얼 앵커·다모다란 DCF·13F 수급을 무료로 확인하세요."
    )
    canonical = f"{BASE_URL}/s/{quote(sym)}/"
    target_hash = f"../../#quote/{quote(sym)}/summary"

    ld_json = json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": desc,
            "url": canonical,
            "dateModified": as_of_date,
            "inLanguage": "ko-KR",
            "isPartOf": {"@type": "WebSite", "name": "TRUTHLINE", "url": f"{BASE_URL}/"},
        },
        ensure_ascii=False,
    )

    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(desc)}" />
  <meta name="theme-color" content="#0B0F1C" />
  <link rel="canonical" href="{html.escape(canonical)}" />
  <meta property="og:type" content="article" />
  <meta property="og:locale" content="ko_KR" />
  <meta property="og:site_name" content="TRUTHLINE" />
  <meta property="og:title" content="{html.escape(title)}" />
  <meta property="og:description" content="{html.escape(desc)}" />
  <meta property="og:url" content="{html.escape(canonical)}" />
  <meta property="og:image" content="{OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{html.escape(title)}" />
  <meta name="twitter:description" content="{html.escape(desc)}" />
  <meta name="twitter:image" content="{OG_IMAGE}" />
  <script type="application/ld+json">{ld_json}</script>
  <script>
    (function () {{
      var ua = (navigator.userAgent || '').toLowerCase();
      var isBot = /(bot|crawl|spider|slurp|yeti|kakaotalk-scrap|facebookexternalhit|twitterbot|discordbot|telegrambot|bingpreview)/.test(ua);
      if (!isBot) {{
        window.location.replace({json.dumps(target_hash)});
      }}
    }})();
  </script>
  <style>
    body {{ margin:0; font-family:-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif; background:#070A14; color:#F8FAFC; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }}
    .box {{ max-width:640px; width:100%; background:#0F1528; border:1px solid rgba(167,139,250,0.35); border-radius:18px; padding:28px; box-shadow:0 20px 50px rgba(0,0,0,0.45); }}
    .kicker {{ font-size:11px; letter-spacing:0.12em; color:#A78BFA; font-weight:700; }}
    h1 {{ margin:8px 0 6px; font-size:24px; }}
    .meta {{ color:#94A3B8; font-size:13px; margin-bottom:18px; }}
    .grid {{ display:grid; grid-template-columns:repeat(2,1fr); gap:10px; margin-bottom:20px; }}
    .kv {{ background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:10px 12px; }}
    .k {{ font-size:11px; color:#94A3B8; }}
    .v {{ font-size:15px; font-weight:700; margin-top:3px; }}
    .cta {{ display:inline-block; background:linear-gradient(135deg,#7C3AED,#3B82F6); color:#fff; text-decoration:none; font-weight:700; padding:12px 20px; border-radius:12px; font-size:14px; }}
    .foot {{ margin-top:16px; font-size:11px; color:#64748B; }}
  </style>
</head>
<body>
  <main class="box">
    <div class="kicker">TRUTHLINE v16 · US EQUITY RESEARCH</div>
    <h1>{html.escape(disp)}</h1>
    <div class="meta">{html.escape(name)} · {html.escape(sector)} · 기준일 {html.escape(as_of_date)}</div>
    <div class="grid">
      <div class="kv"><div class="k">현재가 / 등락</div><div class="v">{html.escape(px)} ({html.escape(chg)})</div></div>
      <div class="kv"><div class="k">시가총액 / 상태</div><div class="v">{html.escape(mcap)} · {html.escape(sig_lbl)}</div></div>
      <div class="kv"><div class="k">TRUTHLINE 수렴주가</div><div class="v">{html.escape(tl_tgt)}</div></div>
      <div class="kv"><div class="k">월가 평균 목표가</div><div class="v">{html.escape(tgt)}</div></div>
      <div class="kv"><div class="k">공매도 비율 (Short Float)</div><div class="v">{html.escape(sf)}</div></div>
      <div class="kv"><div class="k">차기 실적 발표 예정일</div><div class="v">{html.escape(next_e)}</div></div>
    </div>
    <a class="cta" href="{html.escape(target_hash)}">{html.escape(sym)} 실시간 TradingView 차트 · 7-탭 리서치 열기 →</a>
    <div class="foot">TRUTHLINE 무료 미국주식 속보·PICK · 리서치 포털 (투자 권유 아님)</div>
  </main>
</body>
</html>
"""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--snapshot", default="data/market_snapshot.json")
    ap.add_argument("--out", default="_site")
    ap.add_argument("--limit", type=int, default=100)
    args = ap.parse_args()

    snap_path = Path(args.snapshot)
    out_dir = Path(args.out)
    if not snap_path.exists():
        print(f"[SEO] Snapshot not found at {snap_path}, skipping prerender.")
        return

    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    tickers = snap.get("tickers") or []
    as_of = str(snap.get("generated_at") or "2026-12-05")[:10]
    selected = select_top_tickers(tickers, args.limit)

    seo_syms: list[str] = []
    for row in selected:
        sym = str(row.get("ticker") or "").upper().strip()
        if not sym or "/" in sym or "\\" in sym:
            continue
        page_dir = out_dir / "s" / sym
        page_dir.mkdir(parents=True, exist_ok=True)
        (page_dir / "index.html").write_text(build_ticker_html(row, as_of), encoding="utf-8")
        seo_syms.append(sym)

    # Save manifest so client share button knows which stocks have /s/<SYM>/ preview cards
    data_out = out_dir / "data"
    data_out.mkdir(parents=True, exist_ok=True)
    (data_out / "seo_tickers.json").write_text(
        json.dumps(seo_syms, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Build expanded sitemap.xml (root + 100 individual stock SEO landing pages)
    urls = [
        f"  <url>\n    <loc>{BASE_URL}/</loc>\n    <lastmod>{as_of}</lastmod>\n    <changefreq>hourly</changefreq>\n    <priority>1.0</priority>\n  </url>"
    ]
    for sym in seo_syms:
        urls.append(
            f"  <url>\n    <loc>{BASE_URL}/s/{quote(sym)}/</loc>\n    <lastmod>{as_of}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>"
        )
    sitemap_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls)
        + "\n</urlset>\n"
    )
    (out_dir / "sitemap.xml").write_text(sitemap_xml, encoding="utf-8")
    print(f"[SEO] Generated {len(seo_syms)} static stock pages + sitemap.xml ({len(urls)} URLs) in {out_dir}")


if __name__ == "__main__":
    main()
