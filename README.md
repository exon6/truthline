# TRUTHLINE v8 — 키네틱 퀀트 홈 히어로 · AI 리서치 통합 · 포트폴리오 사이드바 터미널

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v8 핵심 업그레이드
1. **Tab 01 — 60fps 키네틱 홈 히어로 & 12종 시장 인디케이터 · 1σ 모니터:**
   - 60fps 인터랙티브 HTML5 Canvas(`#tlHeroCanvas`: 3D 원근 퀀트 그리드, 마우스 반응형 4중 조화 시그널 파형, 크림슨 Truthline 레이저 축·이동 시그널 노드, 별자리 파티클), 4대 글래스모피즘 지표 타일, 무한 스크롤 라이브 티커 테이프(Marquee), `▲ 히어로 접기`(`localStorage` 유지 및 접기/타 탭 이동 시 `requestAnimationFrame` 완전 일시정지)
   - 반원형 0~100점 시장 인디케이터 12종 + **`핵심 4종만 보기 / 전체 12종 펼치기`** 원클릭 토글 + `⚙ 표시 설정` 커스터마이저(`config/indicators.json` 복사)
   - 다크(`#080B10`/`#111722`/`#F2F5FA`/`#A6B4C8`) · 라이트(`#F6F5F1`/`#FFFFFF`/`#11151B`) 고시인성 토큰, 표 지브라 스트라이프·`sticky` 헤더·행 호버 크림슨 바, 4대 벤치마크(`SPY · QQQ · SOXX · BTC-USD(IBIT 프록시)`), 139종목 통합 스크리너 (`/` 단축키 검색)
2. **Tab 02 — 종목 리서치 (AI 리서치 통합, `#quote/{TICKER}/{tab}`):**
   - 좌측 `248px` 고정 사이드바(곡선형 5축 스노우플레이크 · 시가총액 · 번호형 수직 메뉴, 모바일 자동 상단 전환) + `+ 포트폴리오 추가` / `관심종목` / `Obsidian YAML 복사`
   - 7-탭 풀페이지 종목 리서치 워크스페이스:
     1) **종목개요** (`5D/1M/3M/6M/1Y` 가격 차트 + MA20/50 + ±1σ/GEX 오버레이, 12대 핵심 지표, RISK ANALYSIS & REWARDS, Last Earnings Call, Fair Value Distribution 히스토그램)
     2) **밸류에이션 (DCF)** (다모다란 2단계 FCFF 실시간 슬라이더, 풋볼 필드 차트, 5년 추정, 5×5 민감도 매트릭스, 업종 멀티플)
     3) **내러티브 · FALSIFICATION** (종합 논리, Bull/Bear, 5대 정량 가설 기각 조건 자동 감시 + 커스텀 가설/기각 메모 저장)
     4) **재무제표 (IS·BS·CF)** (연간/분기 전환 + 손익계산서·재무상태표·현금흐름표·비율 + SEC EDGAR XBRL)
     5) **IR 자료실 · 어닝콜** (SEC 10-K/10-Q/8-K/20-F 원문 링크, 월가 추정치, `notes/transcripts/{TICKER}.md` 연동)
     6) **내부자 거래 · 13F** (Form 4 90일 수급 바, 15대 슈퍼인베스터 13F-HR 추적)
     7) **옵션 · 1σ · GEX** (5일 30분봉 캔들/라인 + 호버 OHLCV, 행사가별 GEX 분포, 4주 밴드 리캡, RSI 다이버전스)
3. **Tab 03 — 글로벌 거시경제 · 13F 거장 보드:**
   - 성장 × 인플레이션 4분면 궤적, 미국 국채 수익률 곡선(현재 vs 3개월 전), 연준 기준금리(`FEDFUNDS`) 포함 핵심 FRED 지표 8종 스파크라인, KST/ET 주간 캘린더, 15대 슈퍼인베스터 13F-HR 분기 매매
4. **Tab 04 — My Truthline · 리스크 (2단 278px 고정 사이드바):**
   - 좌측 `278px` 고정 사이드바(`.port-sidebar`: 총 평가액 · 1D/총 수익률 · 168px 곡선형 Portfolio Snowflake · `! Risk` / `★ Reward` · 6개 수직 서브탭 메뉴 · 단축 액션 버튼)
   - 우측 메인 스테이지는 서브탭(`01 · Holdings` ~ `06 · Updates`) 전환 시 항상 최상단부터 즉시 노출되며, `Value Over Time / Performance Vs Market` 스택 차트는 `01 · Holdings` 내부에서 **`▲ 차트 접기 / ▼ 차트 펼치기`** 지원 + 우측 인스펙터 드로어(`Overview/Holding/Falsification` · `My Notes`)

## 로컬 실행 명령어 (Windows PowerShell)
```powershell
# 1) 오프라인 단위 테스트 11종
.\run_local.ps1 -Mode test

# 2) 무료 공개 API 빠른 수집 (4대 벤치마크 + 대표 4개 주식)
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
