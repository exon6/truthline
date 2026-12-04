"""
TRUTHLINE v16.0 // Phase 1 뉴스·속보 PICK 엔진 & 경량 피드 수집기 (100% 무료 API)
생성 파일:
  1) data/futures_macro.json  — 선물(ES/NQ)·원자재(금/유가/구리/천연가스)·환율(KRW/JPY/DXY)·국채(10Y)·크립토(BTC/ETH)
  2) data/news_feed.json      — 무료 금융 RSS + SEC EDGAR 8-K 20+ 소스 대량 수집,
                                회사명(영문/한글)·CIK → 티커 자동 태깅,
                                중요도 스코어링 → SaveTicker형 중요 PICK 선별 + 한글 번역·1줄 임팩트 요약
                                (GEMINI_API_KEY 설정 시 gemini-2.5-flash 무료 티어 1회 배치 호출 / 미설정·초과 시 결정론적 룰 폴백)
  3) data/insider_feed.json   — 기존 data/sec_fundamentals_raw.json에서 전 종목 Form 4 통합 최신 거래 집계 (추가 API 0건)

CLI 옵션:
  python scripts/fetch_finviz_feeds.py              # 전체 실행 (선물 + 뉴스/PICK + 내부자 집계)
  python scripts/fetch_finviz_feeds.py --fast       # 경량 크론용 (선물 + 뉴스/PICK만 초고속 실행)
  python scripts/fetch_finviz_feeds.py --news-only  # 뉴스/PICK/SEC 8-K만 실행
  python scripts/fetch_finviz_feeds.py --futures-only
  python scripts/fetch_finviz_feeds.py --no-gemini  # Gemini API 호출 생략(룰 폴백 강제 테스트)
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from common import CONFIG_DIR, DATA_DIR, load_json, load_sec_ticker_to_cik_map, save_json, utc_now_iso

KST = timezone(timedelta(hours=9))

# ---------------------------------------------------------------------------
# 1. 무료 검증 완료 RSS + SEC EDGAR 8-K 소스 (22+ 무료 공개 피드)
#    (유료 매체 본문 스크래핑 금지 — 공식 공개 RSS 제목/요약 및 SEC 공시만 수집)
# ---------------------------------------------------------------------------
RSS_SOURCES: list[dict[str, Any]] = [
    {"name": "CNBC Markets", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664", "default_cat": "market", "weight": 15, "limit": 24},
    {"name": "CNBC Tech", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910", "default_cat": "market", "weight": 15, "limit": 22},
    {"name": "CNBC Earnings", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135", "default_cat": "earnings", "weight": 16, "limit": 20},
    {"name": "CNBC Economy", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258", "default_cat": "macro", "weight": 16, "limit": 20},
    {"name": "CNBC Investing", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069", "default_cat": "market", "weight": 13, "limit": 18},
    {"name": "CNBC World", "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362", "default_cat": "macro", "weight": 13, "limit": 14},
    {"name": "Yahoo Core", "url": "https://feeds.finance.yahoo.com/rss/2.0/headline?s=SPY,QQQ,NVDA,AAPL,MSFT,AMZN,META,GOOGL,TSLA,AVGO,AMD,PLTR&region=US&lang=en-US", "default_cat": "market", "weight": 15, "limit": 24},
    {"name": "Yahoo Leaders", "url": "https://feeds.finance.yahoo.com/rss/2.0/headline?s=TSM,ORCL,NFLX,LLY,JPM,V,MA,UNH,XOM,COST,ASML,MU,INTC,COIN&region=US&lang=en-US", "default_cat": "market", "weight": 14, "limit": 24},
    {"name": "MarketWatch Top", "url": "https://feeds.content.dowjones.io/public/rss/mw_topstories", "default_cat": "market", "weight": 15, "limit": 15},
    {"name": "MarketWatch Pulse", "url": "https://feeds.content.dowjones.io/public/rss/mw_marketpulse", "default_cat": "market", "weight": 14, "limit": 25},
    {"name": "MarketWatch Realtime", "url": "https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines", "default_cat": "market", "weight": 15, "limit": 15},
    {"name": "MarketWatch Bulletins", "url": "https://feeds.content.dowjones.io/public/rss/mw_bulletins", "default_cat": "macro", "weight": 16, "limit": 12},
    {"name": "Seeking Alpha", "url": "https://seekingalpha.com/market_currents.xml", "default_cat": "market", "weight": 14, "limit": 15},
    {"name": "Nasdaq Markets", "url": "https://www.nasdaq.com/feed/rssoutbound?category=Markets", "default_cat": "market", "weight": 11, "limit": 15},
    {"name": "Nasdaq Stocks", "url": "https://www.nasdaq.com/feed/rssoutbound?category=Stocks", "default_cat": "market", "weight": 11, "limit": 15},
    {"name": "Nasdaq Earnings", "url": "https://www.nasdaq.com/feed/rssoutbound?category=Earnings", "default_cat": "earnings", "weight": 12, "limit": 15},
    {"name": "Nasdaq Tech", "url": "https://www.nasdaq.com/feed/rssoutbound?category=Technology", "default_cat": "market", "weight": 11, "limit": 15},
    {"name": "Fed Press", "url": "https://www.federalreserve.gov/feeds/press_all.xml", "default_cat": "macro", "weight": 18, "limit": 15},
    {"name": "Investing.com", "url": "https://www.investing.com/rss/news_25.rss", "default_cat": "market", "weight": 12, "limit": 12},
    {"name": "WSJ Markets", "url": "https://feeds.a.dj.com/rss/RSSMarketsMain.xml", "default_cat": "market", "weight": 15, "limit": 18},
    {"name": "WSJ Tech", "url": "https://feeds.a.dj.com/rss/RSSWSJD.xml", "default_cat": "market", "weight": 14, "limit": 15},
]

# Google News는 속도 제한(429) 방지를 위해 순차 간격을 두고 2개 핵심 피드만 수집
GOOGLE_NEWS_SOURCES: list[dict[str, Any]] = [
    {
        "name": "Google News Analyst",
        "url": "https://news.google.com/rss/search?q=(%22price+target%22+OR+upgraded+OR+downgraded+OR+%22initiates+coverage%22)+stock+when:2d&hl=en-US&gl=US&ceid=US:en",
        "default_cat": "analyst",
        "weight": 13,
        "limit": 30,
    },
    {
        "name": "Google News US Market",
        "url": "https://news.google.com/rss/search?q=(Nvidia+OR+Tesla+OR+Apple+OR+Microsoft+OR+Broadcom+OR+TSMC+OR+FOMC+OR+CPI)+stock+when:2d&hl=en-US&gl=US&ceid=US:en",
        "default_cat": "market",
        "weight": 12,
        "limit": 30,
    },
]

SEC_8K_ATOM_URL = (
    "https://www.sec.gov/cgi-bin/browse-edgar"
    "?action=getcurrent&type=8-K&company=&dateb=&owner=include&start=0&count=100&output=atom"
)

# ---------------------------------------------------------------------------
# 2. 회사명·브랜드·한글명 → 티커 매핑 사전 (기존 tickers: [] 누락 해소)
# ---------------------------------------------------------------------------
BRAND_ALIAS_TO_TICKER: dict[str, str] = {
    # MegaCap & AI / Semis
    "nvidia": "NVDA", "geforce": "NVDA", "blackwell": "NVDA", "jensen huang": "NVDA", "엔비디아": "NVDA",
    "apple": "AAPL", "iphone": "AAPL", "ipad": "AAPL", "macbook": "AAPL", "tim cook": "AAPL", "애플": "AAPL",
    "microsoft": "MSFT", "azure": "MSFT", "satya nadella": "MSFT", "마이크로소프트": "MSFT",
    "alphabet": "GOOGL", "google": "GOOGL", "youtube": "GOOGL", "waymo": "GOOGL", "deepmind": "GOOGL", "sundar pichai": "GOOGL", "구글": "GOOGL", "알파벳": "GOOGL",
    "amazon": "AMZN", "aws": "AMZN", "andy jassy": "AMZN", "아마존": "AMZN",
    "meta platforms": "META", "facebook": "META", "instagram": "META", "whatsapp": "META", "zuckerberg": "META", "메타": "META",
    "tesla": "TSLA", "cybertruck": "TSLA", "robotaxi": "TSLA", "elon musk": "TSLA", "테슬라": "TSLA",
    "broadcom": "AVGO", "hock tan": "AVGO", "브로드컴": "AVGO",
    "tsmc": "TSM", "taiwan semiconductor": "TSM", "대만반도체": "TSM",
    "advanced micro devices": "AMD", "lisa su": "AMD",
    "intel": "INTC", "인텔": "INTC",
    "micron": "MU", "마이크론": "MU",
    "qualcomm": "QCOM", "snapdragon": "QCOM", "퀄컴": "QCOM",
    "asml": "ASML", "applied materials": "AMAT", "lam research": "LRCX", "kla corp": "KLAC",
    "marvell": "MRVL", "arm holdings": "ARM", "super micro": "SMCI", "supermicro": "SMCI",
    "texas instruments": "TXN", "analog devices": "ADI", "nxp semiconductors": "NXPI", "onsemi": "ON",
    # Cloud / Software / Cyber / Consumer Tech
    "palantir": "PLTR", "alex karp": "PLTR", "팔란티어": "PLTR",
    "oracle": "ORCL", "larry ellison": "ORCL", "오라클": "ORCL",
    "netflix": "NFLX", "넷플릭스": "NFLX",
    "salesforce": "CRM", "marc benioff": "CRM", "세일즈포스": "CRM",
    "adobe": "ADBE", "photoshop": "ADBE", "어도비": "ADBE",
    "cisco": "CSCO", "시스코": "CSCO",
    "crowdstrike": "CRWD", "palo alto networks": "PANW", "fortinet": "FTNT", "zscaler": "ZS",
    "snowflake": "SNOW", "datadog": "DDOG", "cloudflare": "NET", "servicenow": "NOW",
    "workday": "WDAY", "intuit": "INTU", "autodesk": "ADSK", "synopsys": "SNPS", "cadence": "CDNS",
    "shopify": "SHOP", "uber": "UBER", "airbnb": "ABNB", "doordash": "DASH", "booking holdings": "BKNG",
    "applovin": "APP", "trade desk": "TTD", "mercadolibre": "MELI", "pdd holdings": "PDD", "alibaba": "BABA",
    "coinbase": "COIN", "robinhood": "HOOD", "microstrategy": "MSTR", "michael saylor": "MSTR", "sofi": "SOFI",
    "paypal": "PYPL", "visa": "V", "mastercard": "MA", "american express": "AXP",
    # Healthcare / Bio
    "eli lilly": "LLY", "mounjaro": "LLY", "zepbound": "LLY", "일라이릴리": "LLY",
    "unitedhealth": "UNH", "abbvie": "ABBV", "pfizer": "PFE", "merck": "MRK",
    "johnson & johnson": "JNJ", "amgen": "AMGN", "gilead": "GILD", "regeneron": "REGN",
    "vertex pharma": "VRTX", "intuitive surgical": "ISRG", "astrazeneca": "AZN", "biogen": "BIIB",
    "thermo fisher": "TMO", "danaher": "DHR", "abbott labs": "ABT", "medtronic": "MDT", "hims & hers": "HIMS",
    # Financials
    "berkshire hathaway": "BRK-B", "berkshire": "BRK-B", "warren buffett": "BRK-B", "buffett": "BRK-B", "버크셔": "BRK-B",
    "jpmorgan": "JPM", "jp morgan": "JPM", "jamie dimon": "JPM", "제이피모건": "JPM",
    "goldman sachs": "GS", "골드만삭스": "GS",
    "morgan stanley": "MS", "모건스탠리": "MS",
    "bank of america": "BAC", "bofa": "BAC", "wells fargo": "WFC", "citigroup": "C", "citibank": "C",
    "blackrock": "BLK", "larry fink": "BLK", "charles schwab": "SCHW", "s&p global": "SPGI",
    # Consumer / Retail / Industrial / Energy / Defense / Power
    "walmart": "WMT", "월마트": "WMT",
    "costco": "COST", "코스트코": "COST",
    "home depot": "HD", "lowe's": "LOW", "target corp": "TGT",
    "disney": "DIS", "walt disney": "DIS", "디즈니": "DIS",
    "starbucks": "SBUX", "mcdonald's": "MCD", "mcdonalds": "MCD", "chipotle": "CMG",
    "coca-cola": "KO", "pepsico": "PEP", "procter & gamble": "PG", "nike": "NKE", "lululemon": "LULU",
    "exxon": "XOM", "exxonmobil": "XOM", "chevron": "CVX", "conocophillips": "COP", "schlumberger": "SLB",
    "boeing": "BA", "보잉": "BA",
    "ge aerospace": "GE", "general electric": "GE", "caterpillar": "CAT", "honeywell": "HON",
    "lockheed martin": "LMT", "rtx corp": "RTX", "raytheon": "RTX", "northrop grumman": "NOC",
    "deere": "DE", "john deere": "DE", "union pacific": "UNP", "ups": "UPS", "fedex": "FDX",
    "general motors": "GM", "ford motor": "F",
    "constellation energy": "CEG", "vistra": "VST", "nextera energy": "NEE", "oklo": "OKLO",
    "ionq": "IONQ", "rocket lab": "RKLB", "axon enterprise": "AXON",
    # Benchmarks & Crypto
    "s&p 500": "SPY", "s&p500": "SPY",
    "nasdaq 100": "QQQ", "nasdaq-100": "QQQ", "nasdaq composite": "QQQ",
    "russell 2000": "IWM",
    "semiconductor": "SOXX", "chipmakers": "SOXX", "chip stocks": "SOXX",
    "bitcoin": "BTC-USD", "비트코인": "BTC-USD",
    "ethereum": "ETH-USD", "이더리움": "ETH-USD",
}

KO_PRIMARY_NAMES: dict[str, str] = {
    "NVDA": "엔비디아", "AAPL": "애플", "MSFT": "마이크로소프트", "GOOGL": "알파벳(구글)",
    "AMZN": "아마존", "META": "메타", "TSLA": "테슬라", "AVGO": "브로드컴", "TSM": "TSMC",
    "AMD": "AMD", "INTC": "인텔", "MU": "마이크론", "QCOM": "퀄컴", "ASML": "ASML",
    "AMAT": "어플라이드머티어리얼즈", "LRCX": "램리서치", "KLAC": "KLA", "MRVL": "마벨", "TXN": "텍사스인스트루먼트",
    "ADI": "아날로그디바이스", "ARM": "ARM", "SMCI": "슈퍼마이크로", "APP": "앱러빈", "TTD": "트레이드데스크",
    "PLTR": "팔란티어", "ORCL": "오라클", "NFLX": "넷플릭스", "CRM": "세일즈포스",
    "ADBE": "어도비", "CSCO": "시스코", "CRWD": "크라우드스트라이크", "PANW": "팔로알토",
    "SNOW": "스노우플레이크", "NET": "클라우드플레어", "SHOP": "쇼피파이", "UBER": "우버",
    "COIN": "코인베이스", "HOOD": "로빈후드", "MSTR": "스트래티지", "LLY": "일라이릴리",
    "UNH": "유나이티드헬스", "ABBV": "애브비", "PFE": "화이자", "MRK": "머크", "JNJ": "존슨앤존슨", "AMGN": "암젠",
    "BRK-B": "버크셔해서웨이", "JPM": "JP모건", "GS": "골드만삭스", "MS": "모건스탠리",
    "BAC": "뱅크오브아메리카", "WFC": "웰스파고", "BLK": "블랙록", "V": "비자", "MA": "마스터카드",
    "WMT": "월마트", "COST": "코스트코", "HD": "홈디포", "DIS": "디즈니", "SBUX": "스타벅스",
    "MCD": "맥도날드", "KO": "코카콜라", "PEP": "펩시코", "NKE": "나이키", "XOM": "엑슨모빌",
    "CVX": "셰브론", "BA": "보잉", "GE": "GE에어로스페이스", "CAT": "캐터필러", "LMT": "록히드마틴",
    "CEG": "컨스텔레이션에너지", "OKLO": "오클로", "IONQ": "아이온큐", "RKLB": "로켓랩",
    "SPY": "S&P 500", "QQQ": "나스닥 100", "IWM": "러셀 2000", "SOXX": "반도체 ETF",
    "BTC-USD": "비트코인", "ETH-USD": "이더리움",
}

CORE_PRIORITY_TICKERS: set[str] = {
    "NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "TSLA", "AVGO", "TSM", "AMD",
    "INTC", "MU", "PLTR", "ORCL", "NFLX", "LLY", "JPM", "GS", "BRK-B", "WMT",
    "COST", "XOM", "BA", "UNH", "COIN", "MSTR", "SPY", "QQQ", "SOXX", "BTC-USD",
}

# 대문자 일반 영단어/금융 약어가 티커로 오탐되지 않도록 차단
UPPERCASE_STOPWORDS: set[str] = {
    "THE", "AND", "FOR", "WITH", "FROM", "THAT", "THIS", "WILL", "HAVE", "ARE", "HAS", "NOT", "BUT",
    "YOU", "ALL", "CAN", "HER", "HIS", "WAS", "ONE", "OUR", "OUT", "DAY", "GET", "CEO", "CFO", "CTO",
    "COO", "CIO", "IPO", "SEC", "FED", "GDP", "CPI", "PCE", "PPI", "PMI", "USA", "USD", "EUR", "JPY",
    "KRW", "GBP", "CNY", "ETF", "EPS", "NEW", "NOW", "TOP", "BIG", "LOW", "HIGH", "BUY", "SELL", "HOLD",
    "AI", "EV", "IT", "HR", "PR", "TV", "PC", "UK", "EU", "UN", "US", "IMF", "ECB", "BOJ", "FDA", "DOJ",
    "FTC", "IRS", "OPEC", "FOMC", "NYSE", "DOW", "VIX", "DXY", "WTI", "YOY", "QOQ", "MOM", "YTD", "MTD",
    "ATH", "ATL", "EST", "PST", "EDT", "PDT", "UTC", "KST", "AM", "PM", "ET", "PT", "Q1", "Q2", "Q3", "Q4",
    "ON", "IN", "IS", "TO", "OF", "AT", "BY", "AS", "OR", "AN", "IF", "SO", "NO", "UP", "GO", "DO", "BE",
    "WE", "HE", "ME", "MY", "KEY", "CAR", "CAT", "MAN", "MAY", "OLD", "PAY", "RUN", "SAY", "SEE", "SET",
    "TRY", "TWO", "WAR", "WAY", "WHO", "WHY", "WIN", "YES", "LIVE", "FAST", "BEST", "GOOD", "WELL", "REAL",
    "NEXT", "OPEN", "PLAY", "LOVE", "CASH", "COST", "TECH", "CHIP", "RATE", "BOND", "GOLD", "BANK", "FUND",
    "AUTO", "DRUG", "DEAL", "TALK", "PLAN", "RISK", "DATA", "NEWS", "WALL", "MAIN", "HERE", "MORE", "MOST",
    "SOME", "SUCH", "THAN", "THEM", "THEN", "THEY", "VERY", "WHAT", "WHEN", "INTO", "OVER", "DOWN", "BACK",
    "JUST", "LIKE", "MAKE", "MUCH", "ONLY", "TAKE", "TIME", "YEAR", "WEEK", "DAYS", "MOVE", "DROP", "JUMP",
    "FALL", "RISE", "GAIN", "LOSS", "BEAT", "MISS", "BULL", "BEAR", "LONG", "PUTS", "CALL", "BOOM", "BUST",
    "CUTS", "HIKE", "JOBS", "DEBT", "GRID", "CORP", "INC", "LTD", "CO", "FREE", "FULL", "SAFE", "TRUE",
    "EVER", "EVEN", "HUGE", "NEAR", "PEAK", "WAVE", "STAR", "CORE", "EDGE", "LINE", "LINK", "LIFE", "WORK",
    "HOME", "WAIT", "EYES", "SEES", "SAYS", "SHOW", "LOOK", "FIND", "KEEP", "NEED", "WANT", "HELP", "TURN",
    "HOLD", "PAID", "DEBT", "RATE", "BETS", "PLUS", "ZERO", "FIVE", "FOUR", "NINE", "ZERO", "ALSO", "BOTH",
    "EACH", "MANY", "NEXT", "LAST", "PAST", "SOON", "LATE", "HARD", "EASY", "WIDE", "DEEP", "WEAK", "FIRM",
    "FLAT", "SLIP", "SOAR", "SINK", "FADE", "STAY", "STOP", "PUSH", "PULL", "LEAD", "LAGS", "HITS", "TOPS",
    "ADDS", "ENDS", "PAYS", "RUNS", "SITS", "WINS", "BIDS", "AIMS", "EYED", "HELD", "MADE", "SAID", "SOLD",
    "TOLD", "WENT", "CAME", "GAVE", "TOOK", "SEEN", "BEEN", "DONE", "GONE", "HEAD", "HAND", "FACE", "PART",
    "SIDE", "CASE", "FACT", "IDEA", "STEP", "TERM", "RATE", "AREA", "CITY", "EAST", "WEST", "ROAD", "PARK",
    "ROOM", "DOOR", "FOOD", "FUEL", "FIRE", "WIND", "COLD", "WARM", "HEAT", "DARK", "BLUE", "GRAY", "PINK",
    "POST", "FORM", "LIST", "NOTE", "TEXT", "WORD", "NAME", "SIGN", "MARK", "VIEW", "VOTE", "RULE", "LAWS",
    "BILL", "BOND", "LOAN", "RENT", "SALE", "FEES", "TAX", "OIL", "GAS", "AIR", "SEA", "SKY", "SUN", "ICE",
    "BIG", "FEW", "HOW", "ITS", "LET", "LOT", "OFF", "OWN", "PER", "PRE", "PRO", "RAW", "RED", "SIX", "TEN",
    "TOO", "USE", "VIA", "YET", "META", "VISA", "UBER", "FORD", "SNAP", "ZOOM", "POOL", "BALL", "DECK", "KEYS",
    "WELL", "DOCS", "CARS", "APPS", "NETS", "PINS", "HUBS", "BILL", "MIND", "KIND", "MARS", "HIMS", "TACO",
}

# 회사명 자동 생성 시 일반 단어로 오탐될 수 있는 짧은 alias 차단
AMBIGUOUS_NAME_ALIASES: set[str] = {
    "target", "block", "match", "snap", "zoom", "unity", "tower", "coach", "crown", "dollar", "express",
    "diamond", "monster", "best", "fast", "love", "hope", "true", "next", "now", "all", "one", "key",
    "see", "low", "high", "realty", "equity", "global", "general", "american", "national", "first",
    "capital", "energy", "health", "water", "waste", "power", "steel", "paper", "southern", "united",
    "delta", "western", "northern", "eastern", "central", "federal", "public", "republic", "citizens",
    "progressive", "travelers", "discover", "principal", "prudential", "everest", "pinnacle", "premier",
    "standard", "universal", "international", "consolidated", "integrated", "advanced", "applied",
    "analog", "micro", "digital", "mobile", "active", "direct", "select", "value", "growth", "income",
    "market", "markets", "stock", "stocks", "fund", "funds", "trust", "group", "holdings", "partners",
    "services", "systems", "solutions", "industries", "products", "materials", "resources", "financial",
    "bank", "banks", "insurance", "medical", "pharma", "therapeutics", "biosciences", "technologies",
    "communications", "entertainment", "properties", "ventures", "brands", "retail", "stores", "foods",
    "motors", "airlines", "rail", "shipping", "mining", "metals", "chemicals", "builders", "homes",
    "live", "pool", "ball", "deck", "keys", "well", "core", "edge", "peak", "wave", "star", "link",
    "line", "life", "work", "play", "open", "good", "cash", "cost", "free", "safe", "iron", "gold",
    "silver", "copper", "oil", "gas", "coal", "solar", "wind", "grid", "cloud", "cyber", "smart",
    "meta", "visa", "ford", "uber", "shell", "total", "abbott", "marshall", "martin", "henry", "charles",
    "ross", "kimco", "dover", "masco", "eaton", "linde", "trane", "corning", "moody", "biogen",
    "nasdaq", "intercontinental", "cboe", "cme",
}

SEC_8K_ITEM_KO: dict[str, tuple[str, str]] = {
    "1.01": ("중요 계약 체결", "bullish"),
    "1.02": ("중요 계약 종료", "bearish"),
    "1.03": ("파산·법정관리", "bearish"),
    "1.05": ("사이버보안 중대 사고", "bearish"),
    "2.01": ("자산·기업 인수/매각 완료", "neutral"),
    "2.02": ("분기/연간 실적 공시", "neutral"),
    "2.03": ("직접 재무의무/차입 발생", "neutral"),
    "2.05": ("구조조정·비용 발생", "bearish"),
    "2.06": ("자산 손상차손 인식", "bearish"),
    "3.01": ("상장유지/상장폐지 통지", "bearish"),
    "3.02": ("미등록 주식 발행(희석)", "bearish"),
    "4.01": ("감사인 변경", "neutral"),
    "4.02": ("재무제표 신뢰성 철회/재작성", "bearish"),
    "5.01": ("경영권 변동", "neutral"),
    "5.02": ("핵심 경영진·이사회 변동", "neutral"),
    "5.03": ("정관·내규 변경", "neutral"),
    "5.07": ("주주총회 표결 결과", "neutral"),
    "7.01": ("공정공시(Reg FD)", "neutral"),
    "8.01": ("기타 주요 경영사항", "neutral"),
    "9.01": ("재무제표 및 부속서류", "neutral"),
}


# ---------------------------------------------------------------------------
# 3. 선물 · 원자재 · 환율 · 금리 · 크립토 12종 (기존 기능 100% 보존)
# ---------------------------------------------------------------------------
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


# ---------------------------------------------------------------------------
# 4. 뉴스·속보 수집 + 티커 자동 매칭 + 중요도 스코어링 + SaveTicker형 PICK 번역
# ---------------------------------------------------------------------------
def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    txt = html.unescape(raw)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def _parse_pub_datetime(raw: str) -> datetime | None:
    if not raw:
        return None
    s = raw.strip()
    try:
        dt = parsedate_to_datetime(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    try:
        s2 = s.replace("Z", "+00:00")
        dt = datetime.fromisoformat(s2)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _normalize_title_key(title: str) -> str:
    s = title.lower()
    # Google News 끝에 붙는 " - Source Name" 제거 후 중복 키 산출
    s = re.sub(r"\s+[-|]\s+[a-z0-9 .&'’]+$", "", s)
    s = re.sub(r"[^a-z0-9가-힣]+", "", s)
    return s[:72]


def _build_universe_index() -> tuple[set[str], dict[str, float], dict[str, str], dict[str, str]]:
    """
    market_snapshot.json & universe.json으로부터:
      - known_tickers: 보유 유니버스 티커 집합
      - ticker_mcap: 시가총액(M) 맵
      - phrase_to_ticker: 회사명/브랜드명/한글명(소문자) -> 티커 맵
      - cik_to_ticker: 10자리 CIK -> 티커 맵 (SEC 8-K 매칭용)
    """
    known_tickers: set[str] = set()
    ticker_mcap: dict[str, float] = {}
    phrase_to_ticker: dict[str, str] = {}
    cik_to_ticker: dict[str, str] = {}

    snap = load_json(DATA_DIR / "market_snapshot.json", {}) or {}
    snap_tickers = snap.get("tickers") or []
    uni_items = load_json(CONFIG_DIR / "universe.json", []) or []

    suffix_re = re.compile(
        r"\b(inc\.?|incorporated|corp\.?|corporation|co\.?|company|ltd\.?|limited|plc|n\.v\.|s\.a\.|ag|se|"
        r"holdings?|group|class\s+[abc]|common\s+stock|ordinary\s+shares?|depositary\s+shares?|"
        r"etf|trust|fund|the)\b",
        re.IGNORECASE,
    )

    def register_item(tk: str, name: str, mcap: float | None = None, cik: str | None = None) -> None:
        if not tk:
            return
        tk = tk.upper()
        known_tickers.add(tk)
        if mcap is not None:
            ticker_mcap[tk] = max(ticker_mcap.get(tk, 0.0), float(mcap))
        if cik:
            cik_to_ticker[str(cik).zfill(10)] = tk
        if not name:
            return
        clean = re.sub(r"\([^)]*\)", " ", name)
        clean = clean.replace(",", " ").replace("’", "'").strip()
        full_low = re.sub(r"\s+", " ", clean).strip().lower()
        if len(full_low) >= 5 and full_low not in AMBIGUOUS_NAME_ALIASES:
            phrase_to_ticker.setdefault(full_low, tk)
        stripped = suffix_re.sub(" ", clean)
        stripped = re.sub(r"[^A-Za-z0-9&' .-]+", " ", stripped)
        stripped = re.sub(r"\s+", " ", stripped).strip(" .-").lower()
        if len(stripped) >= 5 and stripped not in AMBIGUOUS_NAME_ALIASES:
            # 단일 단어면서 모호 단어면 스킵, 2단어 이상이거나 6글자 이상 고유명사면 등록
            words = stripped.split()
            if len(words) >= 2 or len(stripped) >= 6:
                phrase_to_ticker.setdefault(stripped, tk)

    for row in snap_tickers:
        register_item(
            str(row.get("ticker", "")),
            str(row.get("name", "")),
            row.get("market_cap_m"),
            row.get("cik"),
        )
    for row in uni_items:
        register_item(
            str(row.get("ticker", "")),
            str(row.get("name", "")),
            None,
            row.get("cik"),
        )

    # 고신뢰 브랜드/제품/한글 매핑은 항상 최우선 덮어쓰기 (보유 티커인 경우 우선, 핵심 지수/크립토 포함)
    for alias, tk in BRAND_ALIAS_TO_TICKER.items():
        if tk in known_tickers or tk in {"SPY", "QQQ", "IWM", "SOXX", "BTC-USD", "ETH-USD"}:
            phrase_to_ticker[alias.lower()] = tk

    # SEC 공식 CIK 맵도 로드 (캐시 우선, 없으면 1회 다운로드)
    try:
        sec_map = load_sec_ticker_to_cik_map()
        for tk, cik10 in sec_map.items():
            tk_u = tk.upper()
            if tk_u in known_tickers:
                cik_to_ticker[cik10] = tk_u
            elif cik10 not in cik_to_ticker:
                cik_to_ticker[cik10] = tk_u
    except Exception:
        pass

    return known_tickers, ticker_mcap, phrase_to_ticker, cik_to_ticker


class TickerMatcher:
    def __init__(self, known_tickers: set[str], phrase_to_ticker: dict[str, str]):
        self.known_tickers = known_tickers
        self.phrase_to_ticker = phrase_to_ticker
        self.paren_re = re.compile(
            r"(?:\((?:NASDAQ|NYSE|AMEX|NYSEARCA|BATS|OTC)?\s*:?\s*([A-Z]{1,5}(?:-[A-Z])?)\)|\$([A-Z]{1,5}))"
        )
        self.upper_re = re.compile(r"\b([A-Z]{2,5})\b")
        # 긴 구문부터 매칭하도록 정렬하고 단일 통합 정규식 컴파일
        sorted_phrases = sorted(phrase_to_ticker.keys(), key=len, reverse=True)
        escaped = [re.escape(p) for p in sorted_phrases if len(p) >= 2]
        # 영문 단어 경계 및 한글 대응
        self.phrase_re = re.compile(
            r"(?<![A-Za-z0-9])(" + "|".join(escaped) + r")(?![A-Za-z0-9])",
            re.IGNORECASE,
        ) if escaped else None

    def match(self, title: str, summary: str = "") -> list[str]:
        found: list[str] = []

        def add(tk: str) -> None:
            if tk and tk not in found:
                found.append(tk)

        # 1) 괄호·달러 기호 명시 티커: (NVDA), (NASDAQ: AAPL), $TSLA
        for m in self.paren_re.finditer(title + " " + summary[:260]):
            cand = (m.group(1) or m.group(2) or "").upper()
            if cand in self.known_tickers:
                add(cand)

        # 2) 회사명·브랜드·한글명 매칭 (제목 우선, 이후 요약 앞부분)
        if self.phrase_re is not None:
            for chunk in (title, summary[:240]):
                if not chunk:
                    continue
                for m in self.phrase_re.finditer(chunk):
                    key = m.group(1).lower()
                    tk = self.phrase_to_ticker.get(key)
                    if tk:
                        add(tk)

        # 3) 제목 내 대문자 티커 토큰 매칭 (엄격한 불용어 필터 적용)
        for tok in self.upper_re.findall(title):
            if tok in self.known_tickers and tok not in UPPERCASE_STOPWORDS:
                add(tok)

        return found[:6]


def _classify_category(title: str, summary: str, default_cat: str) -> str:
    if default_cat == "sec_8k":
        return "sec_8k"
    low = (title + " " + summary[:220]).lower()
    if any(k in low for k in (
        "price target", "upgraded", "downgraded", "upgrade ", "downgrade ", "initiates coverage",
        "initiated at", "raises pt", "cuts pt", "lowers pt", "reiterates buy", "reiterates outperform",
        "overweight", "underweight", "analyst rating", "wall street analyst", "target raised", "target cut",
    )):
        return "analyst"
    if any(k in low for k in (
        "earnings", "eps ", "revenue beat", "revenue miss", "quarterly results", "guidance",
        "beats estimates", "misses estimates", "tops estimates", "fiscal q", "q1 results",
        "q2 results", "q3 results", "q4 results", "profit jumps", "profit surges", "profit falls",
    )):
        return "earnings"
    if default_cat == "macro" or any(k in low for k in (
        "federal reserve", "fomc", "powell", "kevin warsh", "interest rate", "rate cut", "rate hike",
        "inflation", "cpi ", "pce ", "ppi ", "payrolls", "jobs report", "unemployment", "recession",
        "treasury yield", "10-year yield", "tariff", "trade war", "gdp ", "central bank", "ecb ", "boj ",
        "opec", "crude oil", "bond yield", "shutdown",
    )):
        return "macro"
    return default_cat or "market"


def _classify_sentiment(title: str, summary: str) -> tuple[str, str]:
    low = (title + " " + summary[:200]).lower()
    bull_kw = (
        "surge", "soar", "jump", "rally", "bull run", "beats", "beat estimates", "tops estimates",
        "raises guidance", "raises outlook", "upgrade", "upgraded", "raises price target", "target raised",
        "record high", "all-time high", "breakout", "approved", "fda approval", "partnership",
        "buyback", "dividend hike", "strong demand", "outperform", "overweight", "accelerates",
        "better than expected", "boom", "gains", "climbs", "rebounds", "wins deal", "contract win",
    )
    bear_kw = (
        "plunge", "tumble", "slump", "crash", "drops", "falls", "slides", "sinks", "sell-off", "selloff",
        "misses", "miss estimates", "below estimates", "cuts guidance", "lowers outlook", "downgrade",
        "downgraded", "cuts price target", "target cut", "correction", "bear market", "recession",
        "lawsuit", "antitrust", "probe", "investigation", "recall", "delay", "layoff", "layoffs",
        "tariff", "sanction", "warning", "weak demand", "delisting", "bankruptcy", "default",
        "whiplash", "expose risks", "buyer beware", "downturn", "slashed", "plummets", "tanks",
    )
    b_score = sum(1 for k in bull_kw if k in low)
    r_score = sum(1 for k in bear_kw if k in low)
    if b_score > r_score:
        return "bullish", "호재"
    if r_score > b_score:
        return "bearish", "악재"
    return "neutral", "중립"


def _deterministic_ko_brief(item: dict[str, Any]) -> tuple[str, str]:
    """
    GEMINI_API_KEY 미설정/한도초과 시 100% 결정론적 한국어 속보 제목·1줄 임팩트 요약 생성.
    영문 원제를 무조건 감추지 않고, 핵심 주체·이벤트·시장 임팩트를 한글로 즉시 파악하게 구성한다.
    """
    title = item.get("title", "")
    cat = item.get("category", "market")
    sent_ko = item.get("sentiment_ko", "중립")
    tickers = item.get("tickers") or []
    src = item.get("source", "")
    low = title.lower()

    # SEC 8-K 공시는 이미 구조화된 한글 제목/요약이 있을 수 있음
    if cat == "sec_8k" and item.get("title_ko"):
        return item["title_ko"], item.get("summary_ko", "")

    # 주요 주체 라벨 (최대 2개)
    entity_labels = []
    for tk in tickers[:2]:
        ko = KO_PRIMARY_NAMES.get(tk)
        entity_labels.append(f"{ko}({tk})" if ko and ko != tk else tk)
    entity_str = " · ".join(entity_labels)

    # 핵심 이벤트 패턴 감지 (구체적 방향성 우선 → 일반 패턴)
    has_up_call = any(k in low for k in ("upgraded", "upgrade ", "target raised", "raises price target", "boosts price target", "outperform", "overweight"))
    has_dn_call = any(k in low for k in ("downgraded", "downgrade ", "target cut", "cuts price target", "price target cut", "price target cuts", "underperform", "underweight"))
    if has_up_call and has_dn_call:
        ev_tag = "월가 애널리스트 투자의견·목표가 혼조 변동"
        ev_impact = "상향·하향 의견이 교차하며 종목별 차별화 수급과 밸류에이션 재평가 진행"
        nums = re.findall(r"(?:\$\d+(?:\.\d+)?[BMKT]?|\d+(?:\.\d+)?%)", title)
        num_note = f" ({', '.join(nums[:2])})" if nums else ""
        title_ko = f"[{entity_str}] {ev_tag}{num_note}" if entity_str else f"[월가 의견] {ev_tag}{num_note}"
        summary_ko = f"{entity_str + ' 관련 ' if entity_str else ''}{sent_ko} 이슈: {ev_impact}."
        return title_ko, summary_ko

    event_rules: list[tuple[tuple[str, ...], str, str]] = [
        (("rate cut", "rate hike", "fomc", "federal reserve", "powell", "warsh"), "연준(Fed) 금리·통화정책 시그널", "금리 경로와 할인율 변화에 따라 빅테크·국채금리 변동성 확대 가능성"),
        (("cpi", "pce", "inflation", "ppi"), "미국 인플레이션 지표 이슈", "물가 흐름이 연준 금리 인하 시점과 시장 밸류에이션에 직접 영향"),
        (("tariff", "trade war", "sanction", "export curb", "export control", "washington's crosshairs", "washington’s crosshairs"), "관세·수출규제 및 정책 변수", "글로벌 공급망·반도체·제조 섹터 마진 및 투자심리 점검 필요"),
        (("price target cut", "price target cuts", "cuts price target", "lowers price target", "slashes price target", "target cut", "downgraded", "downgrade ", "underweight", "underperform"), "월가 애널리스트 목표가·의견 하향", "기관 눈높이 하향으로 단기 차익실현 및 지지선 방어 여부 확인 필요"),
        (("raises price target", "price target raised", "target raised", "boosts price target", "lifts price target", "upgraded", "upgrade ", "overweight", "outperform"), "월가 애널리스트 목표가·의견 상향", "기관 컨센서스 상향에 따른 단기 수급 개선 및 밸류 리레이팅 촉매"),
        (("price target", "initiates coverage", "initiated at", "analyst"), "월가 애널리스트 목표가·커버리지 업데이트", "기관 목표가·밸류에이션 재평가에 따른 수급 변화 주시"),
        (("misses estimates", "cuts guidance", "lowers outlook", "profit falls", "revenue miss", "below estimates"), "실적 부진·가이던스 하향 경계", "가이던스 둔화에 따른 밸류에이션 재조정 및 기각 조건 점검 필요"),
        (("beats estimates", "tops estimates", "revenue beat", "profit jumps", "profit surges", "raises guidance", "raised outlook"), "실적 서프라이즈·가이던스 상향", "실적 발표 직후 수급 기준선(A2) 형성 및 포스트 어닝 드리프트 주목"),
        (("earnings", "quarterly results", "guidance", "outlook"), "실적 발표·가이던스 프리뷰", "실적 전후 변동성 확대 구간으로 예상범위(A1)와 컨센서스 대비 결과 주목"),
        (("recession", "correction", "bear market", "sell-off", "selloff", "plunge", "tumble"), "시장 조정·변동성 리스크 점검", "지수 추세 및 리스크 자산 비중·헤지 기준선 재점검 구간"),
        (("bull run", "record high", "all-time high", "rally", "surge", "soar"), "강세장·모멘텀 확대", "위험선호 심리 개선 속 주도 섹터 자금 유입 지속 여부 주목"),
        (("ai chip", "ai chips", "blackwell", "semiconductor", "foundry", "data center", "openai"), "AI 반도체·인프라 공급망 속보", "AI CAPEX 사이클과 반도체 주도주 밸류체인 전반에 파급 영향"),
        (("acquire", "acquisition", "merger", "buyout", "takeover", "deal", "partnership"), "M&A·전략적 제휴 및 대형 계약", "사업 시너지 및 매출 성장성 확대 기대감 반영 여부 확인"),
        (("ipo", "listing", "spinoff"), "IPO·상장 및 기업 분할 이슈", "관련 섹터 밸류에이션 비교 및 신규 자금 수급 이동 주목"),
        (("fda", "clinical", "trial", "drug"), "FDA 승인·임상 및 바이오 촉매", "파이프라인 상업화 가시성에 따라 주가 변동성 크게 확대 가능"),
        (("antitrust", "lawsuit", "doj", "ftc", "sec ", "probe", "investigation"), "반독점·규제 당국 조사 리스크", "규제 불확실성에 따른 밸류에이션 할인 및 단기 변동성 경계"),
        (("yield", "treasury", "credit", "bond"), "채권금리·신용스프레드 변동", "국채금리·크레딧 스프레드 변화가 주식 위험프리미엄에 직접 작용"),
        (("oil", "opec", "energy", "gold", "copper"), "원자재·에너지 가격 변동", "인플레이션 기대 및 에너지·소재 섹터 이익 전망에 연동"),
        (("bitcoin", "crypto", "ethereum", "etf"), "크립토·디지털자산 수급 속보", "위험자산 유동성 지표 및 관련 테마주 변동성 확대 주목"),
    ]

    ev_tag = "미국 증시 주요 속보"
    ev_impact = f"{src} 보도 기반 핵심 시장 이슈 — 관련 종목 추세 및 기준선 점검 필요"
    for kws, tag, impact in event_rules:
        if any(k in low for k in kws):
            ev_tag = tag
            ev_impact = impact
            break

    # 원문에서 핵심 숫자/퍼센트/달러 추출해 맥락 보강
    nums = re.findall(r"(?:\$\d+(?:\.\d+)?[BMKT]?|\d+(?:\.\d+)?%)", title)
    num_note = f" ({', '.join(nums[:2])})" if nums else ""

    if entity_str:
        title_ko = f"[{entity_str}] {ev_tag}{num_note}"
        summary_ko = f"{entity_str} 관련 {sent_ko} 이슈: {ev_impact}."
    else:
        cat_prefix = {"macro": "거시·연준", "earnings": "실적", "analyst": "월가 의견", "sec_8k": "공시"}.get(cat, "시황")
        title_ko = f"[{cat_prefix}] {ev_tag}{num_note}"
        summary_ko = f"{sent_ko} 시그널({src}): {ev_impact}."

    return title_ko, summary_ko


def _discover_gemini_flash_models(api_key: str) -> list[str]:
    """Query Google AI Studio /v1beta/models to dynamically discover active Flash models."""
    try:
        resp = requests.get(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}",
            timeout=10,
        )
        if resp.status_code != 200:
            return []
        models = resp.json().get("models") or []
        bad_tokens = ("image", "tts", "audio", "live", "embedding", "robotics", "computer-use", "customtools")
        found: list[str] = []
        for m in models:
            methods = m.get("supportedGenerationMethods") or []
            if "generateContent" not in methods:
                continue
            name = str(m.get("name") or "").replace("models/", "").strip()
            low = name.lower()
            if "flash" not in low or any(bt in low for bt in bad_tokens):
                continue
            found.append(name)

        def _rank(m_name: str) -> tuple[int, int, str]:
            low = m_name.lower()
            is_latest = 1 if "latest" in low else 0
            is_stable = 0 if ("preview" in low or "exp" in low) else 1
            return (is_latest, is_stable, m_name)

        return sorted(set(found), key=_rank, reverse=True)
    except Exception:
        return []


def _translate_picks_with_gemini(picks: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], str]:
    """
    GEMINI_API_KEY가 설정된 경우 최신 무료 Flash 티어(gemini-flash-latest + 자동 탐지)를
    단 1회 배치 JSON 호출해 자연스러운 한국어 제목 + 1줄 임팩트 요약 + 감성/중요도를 생성한다.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or not picks:
        return picks, "rule-fallback"

    env_model = os.getenv("GEMINI_MODEL", "").strip()
    candidate_models: list[str] = []
    for m in [env_model, "gemini-flash-latest", "gemini-flash-lite-latest"]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    compact_inputs = []
    for idx, it in enumerate(picks):
        compact_inputs.append({
            "idx": idx,
            "source": it.get("source", ""),
            "category": it.get("category", "market"),
            "tickers": it.get("tickers", [])[:4],
            "title": it.get("title", "")[:220],
            "snippet": (it.get("summary_en") or "")[:180],
        })

    prompt = (
        "당신은 한국 미국주식 투자자용 속보 포털 TRUTHLINE의 수석 금융 속보 에디터입니다(SaveTicker 스타일).\n"
        "아래 영문 금융 뉴스/공시 목록을 투자자가 3초 안에 핵심을 파악할 수 있도록 JSON 배열로 번역·요약하세요.\n"
        "규칙:\n"
        "1. 반환 형식은 반드시 JSON 배열이며, 입력 idx와 1:1 매칭되는 객체만 포함하세요.\n"
        "2. 각 객체 필드:\n"
        '   - "idx": 정수\n'
        '   - "title_ko": 45자 이내 자연스럽고 간결한 한국어 속보 제목 (직역 금지, 수치·기업명 보존)\n'
        '   - "summary_ko": 75자 이내 투자자 관점 핵심 1줄 임팩트 요약 (왜 주가/시장에 중요한지 명확히)\n'
        '   - "sentiment": "bullish" | "bearish" | "neutral"\n'
        '   - "category": "macro" | "earnings" | "analyst" | "sec_8k" | "market"\n'
        '   - "importance": 3 | 4 | 5 (5=시장 전체를 흔드는 특급 속보, 4=주요 대형주/실적/목표가 변동, 3=주목할 이슈)\n'
        "3. 과장·추측 금지, 원문 팩트만 사용.\n\n"
        f"입력 목록:\n{json.dumps(compact_inputs, ensure_ascii=False)}"
    )

    body: dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 4096,
            "responseMimeType": "application/json",
        },
    }

    tried: set[str] = set()
    discovered = False
    queue = list(candidate_models)
    while queue:
        model = queue.pop(0)
        if not model or model in tried:
            continue
        tried.add(model)
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        try:
            resp = requests.post(url, json=body, timeout=35)
            if resp.status_code != 200:
                snippet = (resp.text or "").replace("\n", " ")[:140]
                print(f"  [WARN] Gemini ({model}) HTTP {resp.status_code} ({snippet}) — trying next fallback.")
                if not discovered:
                    discovered = True
                    for dm in _discover_gemini_flash_models(api_key):
                        if dm not in tried and dm not in queue:
                            queue.append(dm)
                continue
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw_text)
            if isinstance(parsed, dict) and "items" in parsed:
                parsed = parsed["items"]
            if not isinstance(parsed, list):
                continue

            sent_map = {"bullish": "호재", "bearish": "악재", "neutral": "중립"}
            applied = 0
            for row in parsed:
                if not isinstance(row, dict):
                    continue
                idx = row.get("idx")
                if not isinstance(idx, int) or idx < 0 or idx >= len(picks):
                    continue
                t_ko = str(row.get("title_ko") or "").strip()
                s_ko = str(row.get("summary_ko") or "").strip()
                sent = str(row.get("sentiment") or "").lower().strip()
                cat = str(row.get("category") or "").lower().strip()
                imp = row.get("importance")
                if t_ko:
                    picks[idx]["title_ko"] = t_ko
                    picks[idx]["ai_translated"] = True
                    applied += 1
                if s_ko:
                    picks[idx]["summary_ko"] = s_ko
                if sent in sent_map:
                    picks[idx]["sentiment"] = sent
                    picks[idx]["sentiment_ko"] = sent_map[sent]
                if cat in {"macro", "earnings", "analyst", "sec_8k", "market"} and picks[idx].get("category") != "sec_8k":
                    picks[idx]["category"] = cat
                if isinstance(imp, int) and 3 <= imp <= 5:
                    picks[idx]["importance"] = imp

            if applied > 0:
                print(f"[Finviz Feeds] Gemini ({model}) translated {applied}/{len(picks)} PICK items.")
                return picks, model
        except Exception as exc:
            print(f"  [WARN] Gemini ({model}) failed ({exc}) — trying next fallback.")
    return picks, "rule-fallback"


def _fetch_single_rss(spec: dict[str, Any]) -> tuple[str, list[dict[str, Any]], str | None]:
    name = spec["name"]
    url = spec["url"]
    limit = int(spec.get("limit", 20))
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; TRUTHLINE-Research/1.0)",
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    }
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        raw_items = root.findall(".//item")[:limit]
        out: list[dict[str, Any]] = []
        for el in raw_items:
            title = _strip_html(el.findtext("title") or "")
            link = (el.findtext("link") or "").strip()
            pub_raw = (el.findtext("pubDate") or el.findtext("{http://purl.org/dc/elements/1.1/}date") or "").strip()
            desc = _strip_html(el.findtext("description") or "")
            if not title or not link:
                continue
            out.append({
                "source": name,
                "title": title,
                "url": link,
                "pub_raw": pub_raw,
                "summary_en": desc[:320],
                "default_cat": spec.get("default_cat", "market"),
                "source_weight": int(spec.get("weight", 12)),
            })
        return name, out, None
    except Exception as exc:
        return name, [], str(exc)


def _fetch_sec_8k_atom(known_tickers: set[str], cik_to_ticker: dict[str, str]) -> tuple[str, list[dict[str, Any]], str | None]:
    ua = os.getenv("SEC_USER_AGENT", "TRUTHLINE-Research-JM truthline.research@example.com")
    try:
        req = urllib.request.Request(SEC_8K_ATOM_URL, headers={"User-Agent": ua})
        with urllib.request.urlopen(req, timeout=12) as resp:
            xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        entries = root.findall("a:entry", ns)
        out: list[dict[str, Any]] = []
        cik_re = re.compile(r"\((\d{6,10})\)")
        item_re = re.compile(r"Item\s+(\d+\.\d+):\s*([^<\n]+)")

        for el in entries:
            raw_title = (el.findtext("a:title", "", ns) or "").strip()
            upd = (el.findtext("a:updated", "", ns) or "").strip()
            sum_html = el.findtext("a:summary", "", ns) or ""
            lk = el.find("a:link", ns)
            href = lk.attrib.get("href", "").strip() if lk is not None else ""
            if not raw_title or not href:
                continue

            # 예: "8-K - AES CORP (0000874761) (Filer)"
            m_cik = cik_re.search(raw_title)
            cik10 = m_cik.group(1).zfill(10) if m_cik else ""
            ticker = cik_to_ticker.get(cik10, "")
            in_universe = bool(ticker and ticker in known_tickers)

            comp_name = re.sub(r"^8-K(?:/A)?\s*-\s*", "", raw_title)
            comp_name = re.sub(r"\s*\(\d{6,10}\).*$", "", comp_name).strip()

            found_items = item_re.findall(sum_html)
            item_codes = [c for c, _ in found_items]
            # 9.01만 있는 부속서류는 덜 중요, 핵심 Item 우선 표시
            meaningful_codes = [c for c in item_codes if c != "9.01"] or item_codes
            ko_tags = [SEC_8K_ITEM_KO.get(c, (f"Item {c}", "neutral"))[0] for c in meaningful_codes[:2]]
            sent_list = [SEC_8K_ITEM_KO.get(c, ("", "neutral"))[1] for c in meaningful_codes]
            sent = "bearish" if "bearish" in sent_list else ("bullish" if "bullish" in sent_list else "neutral")
            sent_ko = {"bullish": "호재", "bearish": "악재", "neutral": "중립"}[sent]

            ko_name = KO_PRIMARY_NAMES.get(ticker, "")
            tk_disp = f"{ticker} ({ko_name})" if ticker and ko_name and ko_name != ticker else (f"{ticker} · {comp_name}" if ticker else comp_name)
            items_ko_str = " · ".join(ko_tags) if ko_tags else "수시 공시(8-K)"
            items_en_str = ", ".join(f"Item {c}: {desc.strip()}" for c, desc in found_items[:2])

            title_ko = f"[SEC 8-K] {tk_disp} — {items_ko_str}"
            summary_ko = (
                f"{'커버리지 보유 종목 ' if in_universe else ''}SEC 8-K 수시공시 접수: "
                f"{items_ko_str} ({', '.join('Item ' + c for c in meaningful_codes[:3]) or '8-K'})."
            )

            out.append({
                "source": "SEC EDGAR 8-K",
                "title": f"8-K {ticker or comp_name}: {items_en_str or raw_title}",
                "title_ko": title_ko,
                "summary_ko": summary_ko,
                "summary_en": _strip_html(sum_html)[:280],
                "url": href,
                "pub_raw": upd,
                "default_cat": "sec_8k",
                "source_weight": 19 if in_universe else 11,
                "preset_tickers": [ticker] if ticker else [],
                "in_universe": in_universe,
                "preset_sentiment": (sent, sent_ko),
                "sec_items": meaningful_codes[:4],
            })

        # 유니버스 포함 공시를 최상단으로 정렬
        out.sort(key=lambda x: (1 if x.get("in_universe") else 0, x.get("pub_raw", "")), reverse=True)
        return "SEC EDGAR 8-K", out[:45], None
    except Exception as exc:
        return "SEC EDGAR 8-K", [], str(exc)


def fetch_rss_news(use_gemini: bool = True) -> dict[str, Any]:
    """
    22+ 무료 금융 RSS + SEC EDGAR 8-K 대량 수집
    -> 회사명(EN/KO)·CIK 기반 티커 자동 태깅
    -> 중요도 스코어링 + SaveTicker형 중요 PICK 선별 + 한글 번역·1줄 요약
    """
    known_tickers, ticker_mcap, phrase_to_ticker, cik_to_ticker = _build_universe_index()
    matcher = TickerMatcher(known_tickers, phrase_to_ticker)
    now_utc = datetime.now(timezone.utc)

    raw_records: list[dict[str, Any]] = []
    sources_summary: list[dict[str, Any]] = []

    # 1) 일반 RSS 21개 병렬 수집
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(_fetch_single_rss, spec) for spec in RSS_SOURCES]
        for fut in concurrent.futures.as_completed(futs):
            src_name, recs, err = fut.result()
            sources_summary.append({"name": src_name, "count": len(recs), "ok": err is None})
            if err:
                print(f"  [WARN] RSS skipped ({src_name}): {err}")
            else:
                raw_records.extend(recs)

    # 2) Google News 2개 정중한 간격(0.8초)으로 순차 수집 (429 방지)
    for idx, spec in enumerate(GOOGLE_NEWS_SOURCES):
        if idx > 0:
            time.sleep(0.8)
        src_name, recs, err = _fetch_single_rss(spec)
        sources_summary.append({"name": src_name, "count": len(recs), "ok": err is None})
        if err:
            print(f"  [WARN] RSS skipped ({src_name}): {err}")
        else:
            raw_records.extend(recs)

    # 3) SEC EDGAR 8-K 실시간 Atom 수집 (CIK -> 티커 직접 매칭)
    sec_name, sec_recs, sec_err = _fetch_sec_8k_atom(known_tickers, cik_to_ticker)
    sources_summary.append({"name": sec_name, "count": len(sec_recs), "ok": sec_err is None})
    if sec_err:
        print(f"  [WARN] SEC 8-K skipped: {sec_err}")
    else:
        raw_records.extend(sec_recs)

    # 4) 정규화, 중복 제거, 티커 매칭, 카테고리/감성 태깅
    dedup_map: dict[str, dict[str, Any]] = {}
    ticker_mention_counts: dict[str, int] = {}

    for rec in raw_records:
        title = rec.get("title", "").strip()
        url = rec.get("url", "").strip()
        if not title or not url:
            continue
        tkey = _normalize_title_key(title)
        if not tkey:
            continue

        dt_utc = _parse_pub_datetime(rec.get("pub_raw", ""))
        pub_iso = dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ") if dt_utc else ""
        pub_kst = dt_utc.astimezone(KST).strftime("%m/%d %H:%M KST") if dt_utc else (rec.get("pub_raw", "")[:16])
        pub_short = dt_utc.strftime("%a, %d %b %Y") if dt_utc else (rec.get("pub_raw", "")[:16])
        age_hours = max(0.0, (now_utc - dt_utc).total_seconds() / 3600.0) if dt_utc else 48.0

        # 너무 오래된(14일 초과) 기사는 제외 (Fed/CNBC 일부 아카이브 기사 정리)
        if dt_utc and age_hours > 24 * 14:
            continue

        matched_tickers: list[str] = list(rec.get("preset_tickers") or [])
        for tk in matcher.match(title, rec.get("summary_en", "")):
            if tk not in matched_tickers:
                matched_tickers.append(tk)
        matched_tickers = matched_tickers[:5]

        cat = _classify_category(title, rec.get("summary_en", ""), rec.get("default_cat", "market"))
        if rec.get("preset_sentiment"):
            sent, sent_ko = rec["preset_sentiment"]
        else:
            sent, sent_ko = _classify_sentiment(title, rec.get("summary_en", ""))

        item_id = hashlib.sha1(f"{url}|{title}".encode("utf-8")).hexdigest()[:12]
        item: dict[str, Any] = {
            "id": item_id,
            "source": rec.get("source", "NEWS"),
            "category": cat,
            "title": title,
            "title_ko": rec.get("title_ko", ""),
            "summary_ko": rec.get("summary_ko", ""),
            "summary_en": rec.get("summary_en", "")[:240],
            "sentiment": sent,
            "sentiment_ko": sent_ko,
            "url": url,
            "published": pub_short,
            "published_iso": pub_iso,
            "published_kst": pub_kst,
            "age_hours": round(age_hours, 1),
            "tickers": matched_tickers,
            "is_pick": False,
            "importance": 2,
            "score": 0,
            "ai_translated": False,
            "source_weight": int(rec.get("source_weight", 12)),
            "in_universe_sec": bool(rec.get("in_universe", False)),
        }
        if rec.get("sec_items"):
            item["sec_items"] = rec["sec_items"]

        # 중복 기사는 더 높은 소스 가중치 또는 더 많은 티커 매칭본 유지
        existing = dedup_map.get(tkey)
        if existing is None:
            dedup_map[tkey] = item
        else:
            if (item["source_weight"] + len(item["tickers"]) * 3) > (existing["source_weight"] + len(existing["tickers"]) * 3):
                # 기존 티커도 병합
                merged_tks = list(dict.fromkeys(item["tickers"] + existing["tickers"]))[:5]
                item["tickers"] = merged_tks
                dedup_map[tkey] = item
            else:
                existing["tickers"] = list(dict.fromkeys(existing["tickers"] + item["tickers"]))[:5]

    items = list(dedup_map.values())
    for it in items:
        for tk in it["tickers"]:
            ticker_mention_counts[tk] = ticker_mention_counts.get(tk, 0) + 1

    # 5) 중요도 정량 스코어링 (0~100)
    high_impact_kw = (
        "fomc", "federal reserve", "powell", "warsh", "cpi", "pce", "inflation", "tariff",
        "recession", "earnings", "guidance", "beats", "misses", "upgrade", "downgrade",
        "price target", "acquire", "acquisition", "merger", "antitrust", "fda", "openai",
        "blackwell", "ai chip", "surge", "plunge", "tumble", "rally", "correction", "record",
        "layoff", "buyback", "guidance", "outlook", "breaking", "sec ", "8-k", "delisting",
    )

    for it in items:
        age = float(it.get("age_hours", 48.0))
        recency_pts = 26 if age <= 6 else (22 if age <= 18 else (17 if age <= 36 else (11 if age <= 72 else 4)))
        src_pts = min(20, int(it.get("source_weight", 12)))

        low = (it["title"] + " " + it.get("summary_en", "")[:160]).lower()
        kw_hits = sum(1 for k in high_impact_kw if k in low)
        kw_pts = min(28, kw_hits * 7)
        if it["category"] in ("earnings", "analyst", "macro"):
            kw_pts = min(30, kw_pts + 5)

        tks = it["tickers"]
        tk_pts = 0
        if any(t in CORE_PRIORITY_TICKERS for t in tks):
            tk_pts = 22
        elif any(t in known_tickers for t in tks):
            max_mc = max((ticker_mcap.get(t, 0.0) for t in tks), default=0.0)
            tk_pts = 18 if max_mc >= 100_000 else 13
        elif tks:
            tk_pts = 6

        # SEC 8-K는 유니버스 보유 종목이 아니면 PICK에서 감점 (단 SEC 8-K 전용 탭에는 유지)
        if it["category"] == "sec_8k" and not it.get("in_universe_sec"):
            tk_pts = max(0, tk_pts - 10)
            src_pts = 8

        buzz_pts = min(8, sum(2 for t in tks if ticker_mention_counts.get(t, 0) >= 3))
        total_score = min(100, recency_pts + src_pts + kw_pts + tk_pts + buzz_pts)
        it["score"] = total_score
        it["importance"] = 5 if total_score >= 78 else (4 if total_score >= 64 else (3 if total_score >= 50 else 2))

    # 6) SaveTicker형 중요 PICK 선별 (상위 18건, 종목 편중 방지: 단일 티커 최대 3건)
    ranked_for_pick = sorted(
        items,
        key=lambda x: (
            x["score"],
            1 if x["tickers"] else 0,
            x.get("published_iso", ""),
        ),
        reverse=True,
    )
    picks: list[dict[str, Any]] = []
    pick_ticker_cap: dict[str, int] = {}
    pick_cat_counts: dict[str, int] = {}

    for it in ranked_for_pick:
        if len(picks) >= 18:
            break
        # 비커버리지 소형주 SEC 8-K는 일반 PICK 슬롯 점유 방지
        if it["category"] == "sec_8k" and not it.get("in_universe_sec"):
            continue
        primary_tk = it["tickers"][0] if it["tickers"] else ""
        if primary_tk and pick_ticker_cap.get(primary_tk, 0) >= 3:
            continue
        # 거시/실적/애널리스트 다양성 확보 (14건 이후 일반 market만 과다할 경우 skip)
        if len(picks) >= 14 and it["category"] == "market" and pick_cat_counts.get("market", 0) >= 10:
            continue
        it["is_pick"] = True
        picks.append(it)
        if primary_tk:
            pick_ticker_cap[primary_tk] = pick_ticker_cap.get(primary_tk, 0) + 1
        pick_cat_counts[it["category"]] = pick_cat_counts.get(it["category"], 0) + 1

    # 7) 모든 항목에 기본 결정론적 한국어 요약/제목 채우기 (SEC 8-K 및 일반 피드 모두 한글 지원)
    for it in items:
        if not it.get("title_ko") or not it.get("summary_ko"):
            t_ko, s_ko = _deterministic_ko_brief(it)
            it["title_ko"] = it.get("title_ko") or t_ko
            it["summary_ko"] = it.get("summary_ko") or s_ko

    # 8) GEMINI_API_KEY가 있으면 상위 PICK 18건에 고품질 자연어 한글 번역·요약 1회 배치 적용
    translation_engine = "rule-fallback"
    if use_gemini and picks:
        picks, translation_engine = _translate_picks_with_gemini(picks)

    # 내부 계산 전용 임시 필드 정리
    def clean_item(it: dict[str, Any]) -> dict[str, Any]:
        out = {
            "id": it["id"],
            "source": it["source"],
            "category": it["category"],
            "title": it["title"],
            "title_ko": it["title_ko"],
            "summary_ko": it["summary_ko"],
            "sentiment": it["sentiment"],
            "sentiment_ko": it["sentiment_ko"],
            "importance": it["importance"],
            "score": it["score"],
            "is_pick": it["is_pick"],
            "ai_translated": it["ai_translated"],
            "url": it["url"],
            "published": it["published"],
            "published_iso": it["published_iso"],
            "published_kst": it["published_kst"],
            "tickers": it["tickers"],
        }
        if it.get("sec_items"):
            out["sec_items"] = it["sec_items"]
        return out

    # 최신순 + 중요도 가중 정렬
    items_sorted = sorted(items, key=lambda x: (x.get("published_iso", ""), x["score"]), reverse=True)
    picks_sorted = sorted(picks, key=lambda x: (x["score"], x.get("published_iso", "")), reverse=True)
    sec_8k_list = [clean_item(x) for x in items_sorted if x["category"] == "sec_8k"][:40]
    analyst_list = [clean_item(x) for x in items_sorted if x["category"] == "analyst"][:40]

    # 핫 티커 랭킹 (보유 유니버스 기준 언급 빈도 상위 12개)
    hot_tickers = [
        {"ticker": tk, "ko_name": KO_PRIMARY_NAMES.get(tk, ""), "count": cnt}
        for tk, cnt in sorted(ticker_mention_counts.items(), key=lambda kv: kv[1], reverse=True)
        if tk in known_tickers
    ][:12]

    final_items = [clean_item(x) for x in items_sorted[:200]]
    final_picks = [clean_item(x) for x in picks_sorted]
    tagged_count = sum(1 for x in final_items if x["tickers"])
    active_sources = sum(1 for s in sources_summary if s["ok"] and s["count"] > 0)

    payload = {
        "generated_at": utc_now_iso(),
        "generated_kst": now_utc.astimezone(KST).strftime("%Y-%m-%d %H:%M KST"),
        "version": "16.0-phase1",
        "translation_engine": translation_engine,
        "count": len(final_items),
        "stats": {
            "total_collected": len(items),
            "items_saved": len(final_items),
            "picks_count": len(final_picks),
            "sec_8k_count": len(sec_8k_list),
            "analyst_count": len(analyst_list),
            "tagged_items": tagged_count,
            "tagged_ratio_pct": round((tagged_count / max(1, len(final_items))) * 100.0, 1),
            "active_sources": active_sources,
            "total_sources": len(sources_summary),
        },
        "hot_tickers": hot_tickers,
        "sources_summary": sorted(sources_summary, key=lambda x: (-x["count"], x["name"])),
        "picks": final_picks,
        "sec_8k": sec_8k_list,
        "analyst_moves": analyst_list,
        "items": final_items,
    }
    save_json(DATA_DIR / "news_feed.json", payload, indent=0)
    print(
        f"[Finviz Feeds] News v16 saved: {len(final_items)} items "
        f"(PICK {len(final_picks)}, SEC 8-K {len(sec_8k_list)}, Analyst {len(analyst_list)}, "
        f"Tagged {tagged_count}/{len(final_items)} = {payload['stats']['tagged_ratio_pct']}%, "
        f"Sources {active_sources}/{len(sources_summary)}, Engine={translation_engine})."
    )
    return payload


# ---------------------------------------------------------------------------
# 5. Form 4 통합 내부자 거래 피드 집계 (기존 기능 100% 보존)
# ---------------------------------------------------------------------------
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


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="TRUTHLINE v16 Free Feeds & SaveTicker-style News PICK Collector")
    ap.add_argument("--fast", action="store_true", help="경량 크론 모드 (선물 + 뉴스/PICK만 실행, Form 4 집계 생략)")
    ap.add_argument("--news-only", action="store_true", help="뉴스/PICK/SEC 8-K만 실행")
    ap.add_argument("--futures-only", action="store_true", help="글로벌 선물/환율/크립토만 실행")
    ap.add_argument("--no-gemini", action="store_true", help="Gemini 번역 비활성화 (결정론적 룰 폴백 테스트)")
    return ap.parse_args()


if __name__ == "__main__":
    args = parse_args()
    use_gemini = not args.no_gemini
    if args.news_only:
        fetch_rss_news(use_gemini=use_gemini)
    elif args.futures_only:
        fetch_futures_forex_crypto()
    elif args.fast:
        fetch_futures_forex_crypto()
        fetch_rss_news(use_gemini=use_gemini)
    else:
        fetch_futures_forex_crypto()
        fetch_rss_news(use_gemini=use_gemini)
        build_aggregated_insider_feed()
