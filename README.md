# TRUTHLINE v7 — Simply Wall St Portfolio + Valley AI 7-Tab Stock Report + 12 Market Indicators

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v7 핵심 구성
1. **Tab 01 — 12종 시장 인디케이터 + 1σ · GEX 모니터:**
   - 반원형 0~100점 시장 인디케이터 12종 (`BUY & SELL Indicator`, `FEAR & GREED`, `RATES & BOND VOL`, `CREDIT & LIQUIDITY`, `RECESSION & SAHM`, `DOLLAR & GOLD`, `SEMI LEADERSHIP`, `BTC LIQUIDITY PULSE`, `BREADTH & 1σ REGIME`, `GAMMA & VALUE PULSE`, `SMART MONEY FLOW`, `LINE INTEGRITY INDEX`) — 100% 무료 API 산출
   - 카테고리 필터, 산출 근거 모달, `⚙ 인디케이터 표시 설정` (브라우저 `localStorage` 저장 및 `config/indicators.json` JSON 복사)
   - 4대 벤치마크(`SPY`, `QQQ`, `SOXX`, `BTC-USD(IBIT 프록시)`), 오늘의 시그널 보드, KST/ET 주간 캘린더, 139종목 통합 스크리너 (`/` 단축키 검색)
2. **Tab 02 — 종목 리서치 풀페이지 워크스페이스 (`#quote/{TICKER}/{tab}`):**
   - Simply Wall St 스타일 좌측 고정 사이드바 (`248px` 곡선 스노우플레이크 · 시가총액 · 번호형 수직 네비게이션, 모바일 자동 상단 전환) + `+ 포트폴리오 추가` / `관심종목` / `Obsidian YAML 복사`
   - Valley AI 통합 7개 서브탭:
     1) **종목개요** (`5D/1M/3M/6M/1Y` 가격 차트 + MA20/50 + ±1σ/GEX 오버레이, 12대 핵심 지표, RISK ANALYSIS & REWARDS, Last Earnings Call, Fair Value Distribution 히스토그램)
     2) **밸류에이션 (DCF)** (다모다란 2단계 FCFF 실시간 슬라이더, 풋볼 필드 차트, 5년 추정, 5×5 민감도 매트릭스, 업종 멀티플)
     3) **내러티브 · FALSIFICATION** (종합 논리, Bull/Bear, 5대 정량 가설 기각 조건 감시 + 커스텀 가설/기각 조건 저장)
     4) **재무제표 (IS·BS·CF)** (연간/분기 전환 + 손익계산서·재무상태표·현금흐름표·비율 + SEC EDGAR XBRL)
     5) **IR 자료실 · 어닝콜** (SEC 10-K/10-Q/8-K/20-F 원문 링크, 월가 추정치, `notes/transcripts/{TICKER}.md` 연동)
     6) **내부자 거래 · 13F** (Form 4 90일 매수/매도 비율, 15대 슈퍼인베스터 13F-HR 추적)
     7) **옵션 · 1σ · GEX** (5일 30분봉 캔들/라인 + 호버 OHLCV, 행사가별 GEX 분포, 4주 밴드 리캡, RSI 다이버전스)
3. **Tab 03 — 글로벌 거시경제 · 13F 거장 보드:**
   - 성장 × 인플레이션 4분면 궤적, 미국 국채 수익률 곡선(현재 vs 3개월 전), 연준 기준금리(`FEDFUNDS`) 포함 핵심 FRED 지표 8종 스파크라인, 15대 슈퍼인베스터 13F-HR 분기 매매
4. **Tab 04 — My Truthline 포트폴리오 대시보드 (Simply Wall St 충실 구현):**
   - 2단 히어로 (`Value Over Time` Stacked/Combined 면적 차트 + `Cost basis` 기준선 / `Performance Vs Market` vs SPY·QQQ + `1M/3M/YTD/1Y/All` + 우측 곡선 Portfolio Snowflake & `! Risk` / `★ Reward`)
   - 5종 수익 분해 카드, 카드-로우 Holdings 리스트 + 우측 고정 인스펙터 드로어(`Overview/Holding/Falsification` & `My Notes`)
   - Analysis(종목·섹터 도넛, 5축 스노우플레이크 바, 52주 날짜 정렬 상관계수 히트맵, MDD·Sharpe·Beta), Valuations, 12개월 Dividends 캘린더, 헤지 계산기·Obsidian YAML, Updates 경보 피드

## 로컬 실행 명령어 (Windows PowerShell)
```powershell
# 1) 오프라인 단위 테스트 11종
.\run_local.ps1 -Mode test

# 2) 무료 공개 API 빠른 검증 (4대 벤치마크 + 대표 4개 주식)
.\run_local.ps1 -Mode quick

# 3) 로컬 LIVE JSON 프리뷰 서버 (web/ + data/ 동일 루트 서빙)
.\run_local.ps1 -Mode serve -Port 8765

# 4) 일간 / 주간 전체(139종목) 배치 실행
.\run_local.ps1 -Mode daily
.\run_local.ps1 -Mode weekly
```

## GitHub Actions & Secrets (100% 무료 티어)
- `SEC_USER_AGENT` (권장): `TRUTHLINE-JM your-email@example.com`
- `FRED_API_KEY` (선택): 미설정 시 FRED 공개 CSV(`fredgraph.csv`) 자동 폴백
- `GEMINI_API_KEY` (선택): 미설정 시 결정론적 룰 엔진 자동 폴백
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` (선택): 미설정 시 조용히 스킵
