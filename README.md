# TRUTHLINE v10 — Orderblock Terminal Edition

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v10 핵심 업그레이드 (85% Orderblock + 15% TRUTHLINE)
1. **오더블록 디자인 시스템 & 듀얼 테마·마켓 컬러:**
   - **Strict Zero-Radius (`0px`) · Zero-Shadow · `1px` 공유 헤어라인 격자(`.ob-grid`)** 및 `Space Grotesk`(Display) + `JetBrains Mono`(Numerics) + `Pretendard`(KR) 서체 위계
   - **`OBSIDIAN CARBON` / `PAPER LEDGER`** 듀얼 테마 & **`US / INST` / `KR`** 듀얼 마켓 컬러 실시간 전환 (`#00D67D`/`#047847` 진한 초록 · `#F03E42`/`#C81E22` 진한 빨강 · `#2589FF`/`#0B5ED7` 진한 파랑, 전 탭 Canvas/SVG 동적 변수 동기화)
2. **메인 히어로 우측 4-박스 전환 (`4대 벤치마크` ↔ `4대 인디케이터`):**
   - `SPY · QQQ · SOXX · BTC-USD(PROXY:IBIT)` 4대 벤치마크(미니 영역 차트 · 주간 `±2σ` 바 · `LONG GAMMA`/`SHORT GAMMA`)와 4대 정예 인디케이터 요약 카드를 `localStorage` 유지하며 원클릭 전환
   - 키네틱 Canvas(원근 그리드 · S/R 존 · 크림슨 레이저 웨이브) 및 `LIVE TAPE` 마퀴(접기/타 탭 이동 시 `requestAnimationFrame` 완전 일시정지)
3. **정예 4종 시장 인디케이터 (4열 1줄 `.ob-grid-4` 고정):**
   - `BUY & SELL Indicator` (`VIX` + SPY 1년 음영 모달), `FEAR & GREED INDEX`, `CREDIT & LIQUIDITY`, `SOXX × US 10Y Yield` (20D `corr`/`β` + SOXX 1년 음영 모달)
4. **Bruls Squarified Zero-Overflow 히트맵:**
   - 실제 픽셀 기반 **Bruls Squarified 알고리즘** + 픽셀 크기별 Zero-Overflow 라벨 규칙(`≥64×44` 2줄 / `≥38×22` 티커 1줄 / 미만 순수 컬러 타일 + 고정 플로팅 툴팁) + 섹터 헤더 클릭 시 **`100%` 단독 줌인** & `전체 리셋 ←` + 고채도 US/KR 컬러 스케일 + `ResizeObserver` 반응형 리렌더링
5. **5개 풀페이지 워크스페이스 오더블록 통일:**
   - Tab 01(`1σ 모니터`), Tab 02(`종목 리서치 (AI 리서치 통합)` 7-탭 · 시계열 내러티브 · 관전 포인트 SVG · 현실화 DCF 3단 프리셋), Tab 03(`글로벌 거시 · 13F 거장`), Tab 04(`My Truthline · 리스크` 278px 좌측 고정 사이드바), Tab 05(`05 가이드`)

## 로컬 실행 명령어 (Windows PowerShell)
```powershell
# 1) 오프라인 단위 테스트 13종
.\run_local.ps1 -Mode test

# 2) 무료 공개 API 빠른 수집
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
